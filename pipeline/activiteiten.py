"""Kameractiviteiten uit de open data van de Kamer: debatten, inbrengtermijnen, procedurevergaderingen, stemmingen en de toezeggingen
daarbij. Draait in fetch_tk.py; zie agent_docs/pipeline/activiteiten.md."""
import re
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import kamerstuk
from bron import bestandssoort, log, noot_tekst, odata, tk_link, wijzigingen
from selectie import CONFIG, ministerie_uit_functie, regex

ACTIVITEIT_SOORTEN = [
    "Commissiedebat", "Plenair debat", "Tweeminutendebat", "Wetgevingsoverleg",
    "Notaoverleg", "Rondetafelgesprek", "Technische briefing", "Hoorzitting",
    "Notaoverleg (wetgeving)", "Debat", "Dertigledendebat", "Interpellatie", "Gesprek",
]
# termijnen voor schriftelijke inbreng (Inbreng schriftelijk overleg, verslag, feitelijke vragen; de tijd is het einde
# van de termijn). Een eigen query met startswith: nog drie soorten in de of-lijst overschrijdt de limiet van 100 knopen.
INBRENG_FILTER = "startswith(Soort,'Inbreng')"

ACT_SELECT = "Id,Nummer,Soort,Onderwerp,Datum,Aanvangstijd,Eindtijd,Locatie,Status,Voortouwnaam,Voortouwafkorting,Besloten,Noot,Kamer"
# agendapunten met de te behandelen stukken, en deelnemers (voorzitter, Kamerleden, bewindspersonen)
ACT_EXPAND = (
    "Agendapunt($filter=Verwijderd eq false;$select=Volgorde,Onderwerp,GewijzigdOp,Noot;"
    "$expand=Zaak($select=Nummer,Soort,Onderwerp;"
    "$expand=Document($filter=Verwijderd eq false;$select=DocumentNummer,Soort,Datum,Onderwerp,Volgnummer;"
    "$expand=Kamerstukdossier($select=Nummer,Toevoeging),DocumentActor($select=ActorNaam,Functie,Relatie)))),"
    "ActiviteitActor($filter=Verwijderd eq false;$select=ActorNaam,ActorFractie,Functie,Relatie,Volgorde),"
    "Reservering($expand=Zaal($select=Naam))"
)


# De Kamer zet "VERPLAATST NAAR ..." of "GEANNULEERD" vaak uren of dagen eerder in het onderwerp dan in de Status
# (Verduurzaming Industrie, 9 dec 2026: 17 dec, titel al verplaatst naar 13 jan 2027, Status nog Gepland).
VERPLAATST = re.compile(r"\b(verplaatst|uitgesteld)\b", re.I)
GEANNULEERD = re.compile(r"\b(geannuleerd|omgezet)\b", re.I)


def agenda_gewijzigd(a):
    """Laatste wijziging van de agenda (JJJJ-MM-DD): het nieuwste GewijzigdOp van de agendapunten; kop "Agendapunten" op Agenda (Tobias, 11 dec 2026).
    shortcut: een geschrapt agendapunt (Verwijderd) telt niet mee; neem die mee als Tobias een schrapping mist."""
    return max((ap.get("GewijzigdOp") or "")[:10] for ap in a.get("Agendapunt") or [{}]) or None


def act_status(a):
    """Status van een activiteit; bij 'Gepland' telt een onderwerp met VERPLAATST of GEANNULEERD mee."""
    st, ond = a.get("Status"), a.get("Onderwerp") or ""
    if st != "Gepland":
        return st
    return "Geannuleerd" if GEANNULEERD.search(ond) else "Verplaatst" if VERPLAATST.search(ond) else st


def _act_query(filter_expr, max_pages=40):
    params = {"$filter": filter_expr, "$select": ACT_SELECT, "$expand": ACT_EXPAND, "$orderby": "Datum desc"}
    # terugval zonder agendapunten en deelnemers
    return odata("Activiteit", params, max_pages=max_pages, terugval={k: v for k, v in params.items() if k != "$expand"})


def activiteiten(commissies, start, plenaire_termen):
    soort = " or ".join(f"Soort eq '{s}'" for s in ACTIVITEIT_SOORTEN)
    datum = f"(Datum ge {start}T00:00:00Z or (Status eq 'Gepland' and Datum eq null))"
    # per commissie en per zes termen: een langere of-lijst overschrijdt de limiet van 100 knopen (HTTP 400, 15 dec 2026)
    uit = []
    for c in commissies:
        voortouw = f"Voortouwafkorting eq '{c}'"
        uit += _act_query(f"Verwijderd eq false and ({soort}) and {voortouw} and {datum}")
        uit += _act_query(f"Verwijderd eq false and {INBRENG_FILTER} and {voortouw} and {datum}")
    # plenaire debatten hebben geen commissie als voortouw: zoek op termen in het onderwerp
    psoort = "startswith(Soort,'Plenair debat')"
    for i in range(0, len(plenaire_termen), 6):
        termen = " or ".join(f"contains(Onderwerp,'{t}')" for t in plenaire_termen[i:i + 6])
        uit += _act_query(f"Verwijderd eq false and ({psoort}) and ({termen}) and {datum}")
    uniek = {a["Id"]: a for a in uit}
    return [normaliseer_activiteit(a) for a in uniek.values()]


PV_EXPAND = (
    "Agendapunt($filter=Verwijderd eq false;$select=Volgorde,Onderwerp,GewijzigdOp,Noot;"
    "$expand=Besluit($filter=Verwijderd eq false;$select=BesluitTekst,Status),"
    "Zaak($select=Nummer,Soort;$expand=Document($filter=Verwijderd eq false;$select=DocumentNummer,Soort,Datum))),"
    "Document($filter=Verwijderd eq false and Soort eq 'Besluitenlijst procedurevergadering';$select=Id,DocumentNummer,ContentType)"
)


def komende_pv(a, cfg, vandaag):
    """Een procedurevergadering van een commissie in `komendAltijd` (config) op of na vandaag blijft staan, ook als de agenda
    nog geen punt over een gevolgde zaak heeft (de agenda van een komende vergadering is vaak nog niet gepubliceerd)."""
    return a.get("Voortouwafkorting") in cfg.get("komendAltijd", []) and (a.get("Datum") or "")[:10] >= vandaag


def algemeen_punt(ap, rx):
    """Een algemeen punt van een commissie (regeling van werkzaamheden, begrotingsstukken van de commissie zelf): blijft altijd staan, ook
    als de Kamer er een zaak aan hangt (bij de regeling een zaak van soort 'Verzoek bij commissie-regeling van werkzaamheden'). `rx`: algemenePunten uit config.json."""
    return any(z.get("Soort") == "Verzoek bij commissie-regeling van werkzaamheden" for z in ap.get("Zaak") or []) \
        or bool(rx and rx.search(ap.get("Onderwerp") or ""))


def punt_link(ap):
    """Link naar tweedekamer.nl van het eerste document van de eerste zaak met documenten; anders None. Geen `stukken`: dat veld
    zou moties aan een procedurevergadering hangen (`ingediendBij()`, `kamerstukkenVan()`)."""
    for z in ap.get("Zaak") or []:
        d = kies_doc(z.get("Document") or [])
        if d:
            return f"https://www.tweedekamer.nl/kamerstukken/detail?id={z.get('Nummer')}&did={d.get('DocumentNummer')}"
    return None


def procedurevergaderingen(com_sectoren, start, relevant, sect):
    """Procedurevergaderingen van de gevolgde commissies met het besluit per agendapunt (Tobias, 27 nov 2026).
    Een besluit met Status 'Voorstel' (geplande vergadering) heet op de site 'Voorstel'. Bij een brede commissie (alle behalve
    `allePunten` in config.json) alleen de punten over een zaak die de checker volgt (`relevant`) of met een trefwoord van een
    sector in het onderwerp, plus de algemene punten zonder zaak (regeling van werkzaamheden, stand van zaken wetgeving;
    Tobias, 11 dec 2026); een vergadering zonder punten over een zaak valt weg, behalve een komende van `komendAltijd` (config). `puntenTotaal`: alle punten van de agenda."""
    cfg = CONFIG.get("procedurevergaderingen") or {}
    rx_alg = regex(cfg.get("algemenePunten", []))
    voortouw = " or ".join(f"Voortouwafkorting eq '{c}'" for c in com_sectoren)
    rec = odata("Activiteit", {
        "$filter": f"Verwijderd eq false and Soort eq 'Procedurevergadering' and ({voortouw}) and Datum ge {start}T00:00:00Z",
        "$select": ACT_SELECT, "$expand": PV_EXPAND, "$orderby": "Datum desc"}, max_pages=20)
    uit = []
    vandaag = datetime.now(ZoneInfo("Europe/Amsterdam")).date().isoformat()
    for a in rec:
        if act_status(a) in ("Geannuleerd", "Verplaatst"):
            continue
        alles = a.get("Voortouwafkorting") in cfg.get("allePunten", [])
        punten, raak = [], False
        for ap in sorted(a.get("Agendapunt") or [], key=lambda x: x.get("Volgorde") or 0):
            zaken = [z["Nummer"] for z in ap.get("Zaak") or [] if z.get("Nummer")]
            teksten = []
            for b in ap.get("Besluit") or []:
                t = (b.get("BesluitTekst") or "").strip()
                if t and t not in teksten:
                    teksten.append(t)
            # algemene punten (zonder zaak, of volgens `algemenePunten`) blijven staan; een punt over een zaak alleen als de zaak gevolgd wordt of het onderwerp past
            inhoud = bool(zaken) and (alles or any(z in relevant for z in zaken) or bool(sect.op_trefwoord(sect.schoon(ap.get("Onderwerp") or ""))))
            if zaken and not (inhoud or algemeen_punt(ap, rx_alg)):
                continue
            raak = raak or inhoud  # alleen een punt over iets wat we volgen houdt de vergadering vast, geen algemeen punt
            voorstel = all(b.get("Status") == "Voorstel" for b in ap.get("Besluit") or [])
            punten.append({"volgorde": ap.get("Volgorde"), "onderwerp": ap.get("Onderwerp"), "noot": noot_tekst(ap.get("Noot")), "zaken": zaken,
                           "besluiten": teksten, "voorstel": voorstel, "stukken": [], "link": punt_link(ap)})
        if not raak and not alles and not komende_pv(a, cfg, vandaag):
            continue
        out = {k: a.get(k) for k in ["Id", "Nummer", "Soort", "Onderwerp", "Datum", "Aanvangstijd", "Eindtijd", "Locatie", "Status",
                                     "Voortouwnaam", "Voortouwafkorting", "Besloten", "Noot"]}
        doc = next(iter(a.get("Document") or []), None)
        link = tk_link(a.get("Nummer"), False)
        out.update({"agendapunten": punten, "puntenTotaal": len(a.get("Agendapunt") or []), "bewindspersonen": [], "voorzitter": None,
                    "agendaGewijzigd": agenda_gewijzigd(a),
                    "deelnemers": [], "zaal": a.get("Locatie"), "tkLink": link,
                    "sectoren": com_sectoren[a.get("Voortouwafkorting")],
                    "besluitenlijst": {"docId": doc["Id"], "id": doc.get("DocumentNummer"), "bestand": bestandssoort(doc.get("ContentType")),
                                       "titel": a.get("Onderwerp"), "link": link} if doc else None})
        uit.append(out)
    return uit


def inbreng_sectoren(a, bij_nummer):
    """Sectoren van een inbrengtermijn (OData-Activiteit met agendapunten en zaken): die van de gevolgde wetsvoorstellen
    ({zaaknummer: sectoren}) op de agenda; [] als de activiteit geen inbreng is of bij geen gevolgd wetsvoorstel hoort."""
    if not (a.get("Soort") or "").startswith("Inbreng"):
        return []
    nrs = {z.get("Nummer") for ap in a.get("Agendapunt") or [] for z in ap.get("Zaak") or []}
    return sorted({s for n in nrs for s in bij_nummer.get(n, [])})


def inbreng_bij_wetten(alle_zaken, alle_act, start, batch=5):
    """Inbrengtermijnen (Inbreng verslag, schriftelijk overleg, feitelijke vragen) van gevolgde wetsvoorstellen bij elke commissie
    (sinds 15 dec 2026): activiteiten() haalt inbreng alleen op bij de gevolgde commissies, maar een wet kan bij een andere
    commissie in behandeling zijn (Omgevingswet, energieprojecten: BZK). Zoekt per groepje wetten de Inbreng-activiteiten met een
    agendapunt over die zaak (zelfde vraag als wet_debatten) en zet de nieuwe in alle_act met de sectoren van de wet."""
    wetten = [z for z in alle_zaken.values() if kamerstuk.is_wet(z["soort"]) and z.get("nummer")]
    nieuw = 0
    for i in range(0, len(wetten), batch):
        deel = wetten[i:i + batch]
        ids = " or ".join(f"z/Id eq {z['id']}" for z in deel)
        bij_nummer = {z["nummer"]: z["sectoren"] for z in deel}
        rec = _act_query(f"Verwijderd eq false and {INBRENG_FILTER} and Datum ge {start}T00:00:00Z "
                         f"and Agendapunt/any(a: a/Zaak/any(z: {ids}))", max_pages=5)
        for a in rec:
            sectoren = inbreng_sectoren(a, bij_nummer)
            if not sectoren:
                continue
            if a["Id"] in alle_act:
                alle_act[a["Id"]]["sectoren"] = sorted(set(alle_act[a["Id"]]["sectoren"]) | set(sectoren))
                continue
            n = normaliseer_activiteit(a)
            n["sectoren"] = sectoren
            alle_act[n["Id"]] = n
            nieuw += 1
    log(f"== {nieuw} inbrengtermijnen van gevolgde wetsvoorstellen bij andere commissies")


def besluiten_bij_stukken(stuk_lijst, pv):
    """Zet bij elk stuk de genomen besluiten van procedurevergaderingen over zijn zaak (geen voorstellen), oudste eerst."""
    per_zaak = {}
    for a in sorted(pv, key=lambda x: x.get("Datum") or ""):
        for p in a["agendapunten"]:
            if p["voorstel"] or not p["besluiten"]:
                continue
            for z in p["zaken"]:
                per_zaak.setdefault(z, []).append({"datum": (a.get("Datum") or "")[:10], "activiteit": a.get("Nummer"),
                                                   "commissie": a.get("Voortouwafkorting"), "teksten": p["besluiten"]})
    for x in stuk_lijst:
        if per_zaak.get(x.get("zaak")):
            x["besluiten"] = per_zaak[x["zaak"]]


def stemmingen(start):
    """{zaaknummer: {"datum", "tijd" (als bekend), "activiteit"}} uit de agendapunten van plenaire Stemmingen. Per zaak de eerstvolgende
    geplande stemming, en anders de laatst gehouden (een motie kan worden uitgesteld en opnieuw geagendeerd).
    "activiteit" is het nummer van die Stemmingen-activiteit (voor de link naar tweedekamer.nl)."""
    rec = odata("Activiteit", {
        "$filter": f"Verwijderd eq false and Soort eq 'Stemmingen' and Datum ge {start}T00:00:00Z and (Status eq 'Gepland' or Status eq 'Uitgevoerd')",
        "$select": "Nummer,Datum,Status",
        "$expand": "Agendapunt($filter=Verwijderd eq false;$select=Onderwerp;$expand=Zaak($select=Nummer))",
        "$orderby": "Datum desc",
    })
    vandaag = datetime.now(timezone.utc).date().isoformat()
    uit = {}
    for a in rec:
        dag = (a.get("Datum") or "")[:10]
        if not dag:
            continue
        tijd = a["Datum"][11:16]  # de Kamer geeft Nederlandse tijd; 00:00 is geen tijd
        for ap in a.get("Agendapunt") or []:
            for z in ap.get("Zaak") or []:
                n = z.get("Nummer")
                if not n:
                    continue
                if stemming_gaat_voor(dag, (uit.get(n) or {}).get("datum"), vandaag):
                    uit[n] = {"datum": dag, "activiteit": a.get("Nummer")}
                    if tijd and tijd != "00:00":
                        uit[n]["tijd"] = tijd
    return uit


def stemming_gaat_voor(dag, oud, vandaag):
    """Gaat een stemming op dag voor de stemming op oud (None: nog geen)? De eerstvolgende geplande gaat voor,
    en zonder geplande de laatst gehouden."""
    if oud is None:
        return True
    if dag >= vandaag:
        return oud < vandaag or dag < oud
    return oud < vandaag and dag > oud


def _stuk(doc, zaak):
    ks = (doc.get("Kamerstukdossier") or [None])[0]
    ks_nr = kamerstuk.label(ks, doc["Volgnummer"]) if ks and doc.get("Volgnummer") not in (None, -1) else None
    ondert = next((a for a in doc.get("DocumentActor") or [] if (a.get("Relatie") or "").lower().startswith("eerste")), None)
    return {
        "kamerstuk": ks_nr,
        "soort": doc.get("Soort"),
        "datum": (doc.get("Datum") or "")[:10] or None,
        "onderwerp": doc.get("Onderwerp"),
        "ondertekenaar": ondert.get("ActorNaam") if ondert else None,
        "functie": ondert.get("Functie") if ondert else None,
        "zaak": zaak.get("Nummer"),
        "document": doc.get("DocumentNummer"),
        "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak.get('Nummer')}&did={doc.get('DocumentNummer')}",
    }


def kies_doc(documenten):
    """Het document van een zaak dat telt: de brief zelf (zoals op tweedekamer.nl); anders het nieuwste stuk dat geen bijlage is; zonder documenten None."""
    brieven = [d for d in documenten if (d.get("Soort") or "").lower().startswith("brief")]
    if brieven:
        return brieven[0]
    rest = sorted([d for d in documenten if d.get("Soort") != "Bijlage"] or documenten, key=lambda d: d.get("Datum") or "", reverse=True)
    return rest[0] if rest else None


def normaliseer_activiteit(a):
    agendapunten = []
    for ap in sorted(a.get("Agendapunt") or [], key=lambda x: x.get("Volgorde") or 0):
        stukken = []
        for z in ap.get("Zaak") or []:
            d = kies_doc(z.get("Document") or [])
            if d:
                stukken.append(_stuk(d, z))
        agendapunten.append({"volgorde": ap.get("Volgorde"), "onderwerp": ap.get("Onderwerp"), "noot": noot_tekst(ap.get("Noot")), "stukken": stukken})
    actoren = sorted(a.get("ActiviteitActor") or [], key=lambda x: x.get("Volgorde") or 0)
    bewinds = [{"naam": x["ActorNaam"], "functie": x.get("Functie")} for x in actoren if "bewindspersoon" in (x.get("Relatie") or "").lower()]
    # organisaties (bv. een volgcommissie) zijn geen personen
    actoren = [x for x in actoren if x.get("ActorFractie") or x.get("Functie") or "bewindspersoon" in (x.get("Relatie") or "").lower()]
    # de feitelijke voorzitter staat soms als "Naam voorzitter" in de lijst; anders de commissievoorzitter
    vz = next((x for x in actoren if (x.get("ActorNaam") or "").lower().endswith(" voorzitter")), None) \
        or next((x for x in actoren if "voorzitter" in (x.get("Functie") or "").lower()), None)
    voorzitter = {"naam": re.sub(r"\s+voorzitter$", "", vz["ActorNaam"], flags=re.I), "fractie": vz.get("ActorFractie")} if vz else None
    deelnemers = [{"naam": x["ActorNaam"], "fractie": x.get("ActorFractie"), "functie": x.get("Functie")}
                  for x in actoren if "bewindspersoon" not in (x.get("Relatie") or "").lower() and x is not vz]
    plenair = (a.get("Soort") or "").startswith("Plenair") or "plenaire zaal" in (a.get("Locatie") or "").lower()
    # zaal: Locatie, anders de gereserveerde zaal, anders de plenaire zaal bij plenaire debatten (de TK-data laat het vaak leeg)
    reserveringen = a.get("Reservering") or []
    reserveringen = reserveringen if isinstance(reserveringen, list) else [reserveringen]
    zalen = []
    for r in reserveringen:
        z = r.get("Zaal") if isinstance(r, dict) else None
        for x in (z if isinstance(z, list) else [z]):
            if isinstance(x, dict) and x.get("Naam"):
                zalen.append(x["Naam"])
    zaal = a.get("Locatie") or next((z for z in zalen if z), None) or ("Plenaire zaal" if (a.get("Soort") or "").startswith("Plenair") else None)
    out = {k: a.get(k) for k in ["Id", "Nummer", "Soort", "Onderwerp", "Datum", "Aanvangstijd", "Eindtijd", "Locatie", "Status", "Voortouwnaam", "Voortouwafkorting", "Besloten", "Noot"]}
    out["Status"] = act_status(a)
    out.update({
        "agendapunten": agendapunten,
        "agendaGewijzigd": agenda_gewijzigd(a),
        "bewindspersonen": bewinds,
        # ministeries van de bewindspersonen en van de stukken op de agenda (filter Ministerie op Agenda)
        "ministeries": sorted({m for m in map(ministerie_uit_functie, [b["functie"] for b in bewinds]
                                              + [st.get("functie") for ap in agendapunten for st in ap["stukken"]]) if m}),
        "voorzitter": voorzitter,
        "deelnemers": deelnemers,
        "zaal": zaal,
        "tkLink": tk_link(a.get("Nummer"), plenair),
    })
    return out


MAANDEN = "januari februari maart april mei juni juli augustus september oktober november december".split()
_MND = "|".join(MAANDEN)
_JAAR = r"(?:\s+(?:van\s+)?(?P<j>20\d\d|volgend jaar|komend jaar|dit jaar))?"
# een termijn in de tekst van een toezegging: (patroon, laatste maand van die periode); groep "d" is de dag, "m" een maandnaam, "k" een kwartaal, "j" het jaar.
# De volgorde telt: "de zomer" hoort niet nog eens te tellen in "voor de zomer"
TERMIJNEN = [(re.compile(p.replace("JAAR", _JAAR), re.I), m) for p, m in [
    (r"\b(?P<k>eerste|tweede|derde|vierde|laatste|[1-4]e)\s+kwartaalJAAR", None),
    (r"\bq(?P<k>[1-4])\bJAAR", None),
    (rf"\b(?:voor|vóór|in|begin|half|medio|eind|per|uiterlijk|tegen)\s+(?:de\s+(?:maand|loop van)\s+)?(?:(?:begin|eind|half|medio|(?P<d>\d{{1,2}}))\s+)?(?P<m>{_MND})\bJAAR", None),
    (r"\b(?:voor|vóór)\s+(?:de|het)\s+zomer(?:reces)?\bJAAR", 7),
    (r"\bna\s+(?:de|het)\s+zomer(?:reces)?\bJAAR", 9),
    (r"\b(?:voor|vóór)\s+(?:de\s+)?(?:het\s+)?kerst(?:reces)?\bJAAR", 12),
    (r"\bna\s+(?:de\s+)?(?:het\s+)?kerst(?:reces)?\bJAAR", 1),
    (r"\b(?:in|dit|komend|volgend|het)\s+(?:het\s+)?voorjaar\bJAAR", 6),
    (r"\b(?:in|deze|komende|volgende|de)\s+(?:de\s+)?zomer\bJAAR", 9),
    (r"\b(?:in|dit|komend|volgend|het)\s+(?:het\s+|de\s+)?(?:najaar|herfst)\bJAAR", 12),
    (r"\b(?:voor\s+(?:het\s+)?)?(?:eind(?:e)?|afloop)\s+(?:van\s+)?(?:het\s+|dit\s+)?(?:kalender)?(?:jaar\b|(?P<j>20\d\d|volgend jaar))", 12),
    (r"\b(?:later|nog)\s+dit\s+jaar\b", 12),
    (r"\b(?:medio|half)\s+(?P<j>20\d\d|volgend jaar)", 7),
    (r"\beerste\s+helft\s+van\s+(?P<j>20\d\d|volgend jaar)", 6),
    (r"\b(?:voor|vóór|voorafgaand\s+aan|bij|in)\s+(?:de\s+behandeling\s+van\s+)?de\s+voorjaarsnotaJAAR", 6),
    (r"\b(?:voor|vóór|rond|bij|met|op|na)\s+prinsjesdagJAAR", 9),
    (r"\b(?:rond|richting)\s+(?:(?:de|het)\s+)?zomer(?:reces)?\bJAAR", 9),
    (r"\bbegin\s+(?P<j>20\d\d|volgend jaar|komend jaar)", 3),
    (r"\b(?:binnen|over)\s+(?:circa\s+|ongeveer\s+)?(?P<n>een|één|twee|drie|vier|vijf|zes|acht|\d{1,2})\s+(?P<e>half\s+jaar|jaar|weken|week|maanden|maand)\b", None),
]]
_TEL = {"eerste": 1, "tweede": 2, "derde": 3, "vierde": 4, "laatste": 4, "een": 1, "één": 1, "twee": 2, "drie": 3, "vier": 4, "vijf": 5, "zes": 6, "acht": 8}


def termijn(tekst, datum):
    """De termijn in de tekst van een toezegging: (laatste dag JJJJ-MM-DD, de woorden) of (None, None). Het register geeft er zelf geen.
    Altijd de laatste redelijke dag: "voor de zomer" is 31 juli, "na de zomer" 30 september, een maand of kwartaal de laatste dag.
    Zonder jaartal: de eerste keer na de toezegging. Staan er meer in, dan telt de laatste. Vage woorden ("op korte termijn") geven niets."""
    dag, uit, gehad = date.fromisoformat(datum), [], set()
    for rx, maand in TERMIJNEN:
        for m in rx.finditer(tekst):
            if gehad & set(range(*m.span())):
                continue
            gehad |= set(range(*m.span()))
            g = m.groupdict()
            if g.get("n"):
                n = _TEL.get(g["n"].lower()) or int(g["n"])
                uit.append((dag + timedelta(days=n * {"w": 7, "m": 31, "h": 183, "j": 366}[g["e"][0].lower()]), m[0]))
                continue
            mnd = maand or (MAANDEN.index(g["m"].lower()) + 1 if g.get("m") else 3 * (_TEL.get(g["k"].lower()) or int(g["k"][0])))
            j = (g.get("j") or "").lower()
            volgend = j in ("volgend jaar", "komend jaar") or re.search(r"\bvolgend\s", m[0], re.I)
            jaar = int(j) if j.isdigit() else dag.year + 1 if volgend else dag.year + (mnd < dag.month and j != "dit jaar")
            eind = date(jaar + mnd // 12, mnd % 12 + 1, 1) - timedelta(days=1)
            uit.append((eind.replace(day=min(int(g.get("d") or eind.day), eind.day)), m[0]))
    if not uit:
        return None, None
    d, woorden = max(uit)
    return d.isoformat(), " ".join(woorden.split())


def toezeggingen(start, act_nummers):
    """Officiële toezeggingen (toezeggingenregister Tweede Kamer) bij gevolgde activiteiten."""
    cfg = CONFIG.get("toezeggingen", {})
    altijd = set(cfg.get("altijdMinisteries", ["Klimaat en Groene Groei"]))
    rec = wijzigingen("Toezegging", {"$filter": f"Verwijderd eq false and Aanmaakdatum ge {start}T00:00:00Z",
                               "$orderby": "Aanmaakdatum desc",
                               "$expand": "KamerbriefNakoming($select=DocumentNummer,Datum,Onderwerp,Verwijderd),"
                                          "ToegezegdAan($expand=Persoon($select=Initialen,Tussenvoegsel,Achternaam),Fractie($select=Afkorting))"}, "Aanmaakdatum")
    uit = []
    for t in rec:
        if t.get("ActiviteitNummer") not in act_nummers and t.get("Ministerie") not in altijd:
            continue
        naam = " ".join(x for x in [t.get("Initialen"), t.get("Tussenvoegsel"), t.get("Achternaam")] if x)
        naam = re.sub(r",?\s*\b(LLM|LL\.M\.|MSc|MA|MBA|BSc|BA|PhD|MPA|MPhil|MBA)\b\.?,?", "", naam).strip(" ,")
        nak = t.get("DatumNakoming") or ""
        tekst, dag = (t.get("Tekst") or "").strip(), (t.get("Aanmaakdatum") or "")[:10]
        uiterlijk, woorden = termijn(tekst, dag)
        uit.append({
            "nummer": t.get("Nummer"), "tekst": tekst, "status": t.get("Status"),
            "ministerie": t.get("Ministerie"), "bewindspersoon": naam, "functie": t.get("Functie"),
            "activiteit": t.get("ActiviteitNummer"), "datum": dag,
            "termijn": uiterlijk, "termijnTekst": woorden,
            "aan": [{"naam": " ".join(x for x in [p.get("Initialen"), p.get("Tussenvoegsel"), p.get("Achternaam")] if x), "fractie": (a.get("Fractie") or {}).get("Afkorting")}
                    for a in t.get("ToegezegdAan") or [] if (p := a.get("Persoon") or {})],
            "nakoming": None if nak.startswith("0001") else nak[:10], "gewijzigd": (t.get("GewijzigdOp") or "")[:10],
            # brief waarmee de toezegging volgens het register is nagekomen
            "brieven": [{"id": b["DocumentNummer"], "datum": (b.get("Datum") or "")[:10], "onderwerp": (b.get("Onderwerp") or "").strip()}
                        for b in t.get("KamerbriefNakoming") or [] if not b.get("Verwijderd") and b.get("DocumentNummer")],
        })
    return uit
