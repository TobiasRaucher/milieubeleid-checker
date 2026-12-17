#!/usr/bin/env python3
"""
Haalt gestructureerde data op uit de open data van de Tweede Kamer (OData API)
en schrijft compacte JSON-bestanden naar data/tk/.

- Geen AI nodig, geen API-sleutel nodig.
- Wordt gedraaid door de GitHub Action (.github/workflows/update.yml),
  of lokaal:  python3 pipeline/fetch_tk.py

Wat er wordt opgehaald en waarom: pipeline/CLAUDE.md. In het kort, per actieve sector in pipeline/config.json:
  * zaken (wetsvoorstellen, moties, amendementen) uit vaste dossiers, op zoekterm, op trefwoord, bij een gevolgd
    wetsvoorstel of een gevolgde vergadering; daarna gaat eruit wat in data/niet-relevant.json staat
  * activiteiten van de gevolgde commissies, procedurevergaderingen, stemmingen en toezeggingen
  * stukken van ministeries en begrotingsstukken (pipeline/stukken.py), Eerste Kamer (eerstekamer.py),
    andere documentsoorten (documenten.py), teksten van moties en amendementen (teksten.py)

Eén stap opnieuw: python3 pipeline/fetch_tk.py --begrotingen | --teksten | --rapporten | --toezeggingen

Documentatie API: https://opendata.tweedekamer.nl
"""
import json
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import bron
import kamerstuk
import stukken
import teksten
from eerstekamer import eerste_kamer
from selectie import CONFIG, Sectoren, ministerie_uit_functie, regex
from bron import bestandssoort, log, noot_tekst, odata, tk_link
from stukken import vraag_of_antwoord
from documenten import amvbs, initiatiefnotas, petities, plenaire_dinsdagen, position_papers, verslagen

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "tk"

ZAAK_SOORTEN = ["Wetgeving", "Initiatiefwetgeving", "Motie", "Amendement"]
ACTIVITEIT_SOORTEN = [
    "Commissiedebat", "Plenair debat", "Tweeminutendebat", "Wetgevingsoverleg",
    "Notaoverleg", "Rondetafelgesprek", "Technische briefing", "Hoorzitting",
    "Notaoverleg (wetgeving)", "Debat", "Dertigledendebat", "Interpellatie", "Gesprek",
]
# termijnen voor schriftelijke inbreng (Inbreng schriftelijk overleg, verslag, feitelijke vragen; de tijd is het einde
# van de termijn). Een eigen query met startswith: nog drie soorten in de of-lijst overschrijdt de limiet van 100 knopen.
INBRENG_FILTER = "startswith(Soort,'Inbreng')"
FOUTEN = []


EXPAND_VOL = (
    "Document($filter=Verwijderd eq false;$select=Id,DocumentNummer,Soort,Datum,Volgnummer,ContentType),"
    "ZaakActor($filter=Verwijderd eq false),"
    "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
    "Besluit($filter=Verwijderd eq false;$expand=Stemming($filter=Verwijderd eq false),"
    "Agendapunt($select=Id;$expand=Activiteit($select=Datum,Soort,Onderwerp)))"
)
EXPAND_SIMPEL = (
    "Document($filter=Verwijderd eq false;$select=Id,DocumentNummer,Soort,Datum,Volgnummer,ContentType),"
    "ZaakActor($filter=Verwijderd eq false),"
    "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
    "Besluit($filter=Verwijderd eq false;$expand=Stemming($filter=Verwijderd eq false))"
)


def zaken(filter_expr):
    soort = " or ".join(f"Soort eq '{s}'" for s in ZAAK_SOORTEN)
    params = {"$filter": f"Verwijderd eq false and ({soort}) and ({filter_expr})", "$expand": EXPAND_VOL}
    return odata("Zaak", params, terugval={**params, "$expand": EXPAND_SIMPEL})


def zaken_op_id(ids, batch=15):  # meer geeft "node count limit" (HTTP 400)
    """Volledige zaken (met besluiten en stemmingen) voor een lijst Id's, in kleine porties."""
    ids = list(dict.fromkeys(ids))
    uit = []
    for i in range(0, len(ids), batch):
        deel = " or ".join(f"Id eq {x}" for x in ids[i:i + batch])
        params = {"$filter": f"Verwijderd eq false and ({deel})", "$expand": EXPAND_VOL}
        uit += odata("Zaak", params, terugval={**params, "$expand": EXPAND_SIMPEL})
    return uit


def uitslag(besluiten):
    """Leidt de uitkomst af uit de besluitteksten (laatste relevante besluit telt); besluiten zoals in zaken.json."""
    volgorde = []
    for b in besluiten:
        t = (b.get("tekst") or "").lower()
        for woord, label in [("aangenomen", "aangenomen"), ("verworpen", "verworpen"),
                             ("aangehouden", "aangehouden"), ("ingetrokken", "ingetrokken"),
                             ("vervallen", "vervallen")]:
            if t.startswith(woord) or f" {woord}" in t[:40]:
                volgorde.append((b.get("datum") or "", label))
                break
    if not volgorde:
        return "in behandeling"
    return sorted(volgorde)[-1][1]


def normaliseer_zaak(z, sector):
    besluiten = []
    for b in z.get("Besluit", []) or []:
        datum = None
        ap = b.get("Agendapunt") or {}
        act = ap.get("Activiteit") if isinstance(ap, dict) else None
        if isinstance(act, dict):
            datum = (act.get("Datum") or "")[:10] or None
        stemmen = []
        for s in b.get("Stemming", []) or []:
            if s.get("Vergissing"):
                continue
            stemmen.append({
                "fractie": s.get("ActorFractie") or s.get("ActorNaam"),
                "naam": s.get("ActorNaam"),
                "soort": s.get("Soort"),
                "zetels": s.get("FractieGrootte"),
            })
        besluiten.append({
            "soort": b.get("BesluitSoort"),
            "tekst": b.get("BesluitTekst"),
            "stemmingssoort": b.get("StemmingsSoort"),
            "datum": datum,
            "stemmen": stemmen,
        })
    # het document van de motie of het amendement zelf (D-nummer) voor de link naar tweedekamer.nl;
    # bij gewijzigde versies telt het nieuwste document
    soort = z.get("Soort") or ""
    docs = sorted((d for d in (z.get("Document") or []) if (d.get("Soort") or "").startswith(soort)),
                  key=lambda d: d.get("Datum") or "")
    dnr = docs[-1].get("DocumentNummer") if docs else None
    hoofd = docs[-1] if docs else {}
    pad = {"Motie": "moties", "Amendement": "amendementen"}.get(soort)
    link = (f"https://www.tweedekamer.nl/kamerstukken/{pad}/detail?id={z.get('Nummer')}&did={dnr}"
            if pad and dnr else None)
    stem_besluit = next((b for b in reversed(besluiten) if b["stemmen"]), None)
    telling = None
    if stem_besluit:
        # bij hoofdelijke stemmingen staat er één regel per Kamerlid: tel dan regels i.p.v. fractiegrootte
        hoofdelijk = "hoofdelijk" in (stem_besluit.get("stemmingssoort") or "").lower()
        w = (lambda s: 1) if hoofdelijk else (lambda s: s["zetels"] or 0)
        voor = sum(w(s) for s in stem_besluit["stemmen"] if s["soort"] == "Voor")
        tegen = sum(w(s) for s in stem_besluit["stemmen"] if s["soort"] == "Tegen")
        telling = {"voor": voor, "tegen": tegen, "datum": stem_besluit["datum"]}
    return {
        "id": z.get("Id"),
        "nummer": z.get("Nummer"),
        "soort": z.get("Soort"),
        "titel": z.get("Titel"),
        "onderwerp": z.get("Onderwerp"),
        "citeertitel": z.get("Citeertitel"),
        "gestartOp": (z.get("GestartOp") or "")[:10],
        "vergaderjaar": z.get("Vergaderjaar"),
        "afgedaan": z.get("Afgedaan"),
        "kabinetsappreciatie": z.get("Kabinetsappreciatie"),
        "behandelstatus": z.get("HuidigeBehandelstatus"),
        "dossiers": [
            {"nummer": k.get("Nummer"), "toevoeging": k.get("Toevoeging"), "titel": k.get("Titel")}
            for k in (z.get("Kamerstukdossier") or [])
        ],
        "indieners": [
            {"naam": a.get("ActorNaam"), "fractie": a.get("ActorFractie"), "relatie": a.get("Relatie")}
            for a in (z.get("ZaakActor") or [])
            if (a.get("Relatie") or "").lower() in ("indiener", "medeindiener", "eerste ondertekenaar", "mede ondertekenaar")
        ],
        # het ministerie van de bewindspersoon die indiende (wetsvoorstel "van KGG" in Net binnen); None bij Kamerleden
        "ministerie": next((m for m in (ministerie_uit_functie(a.get("Functie")) for a in (z.get("ZaakActor") or [])
                                         if (a.get("Relatie") or "").lower() == "indiener") if m), None),
        "besluiten": besluiten,
        "uitslag": uitslag(besluiten),
        "stemtelling": telling,
        "sectoren": [sector],
        "document": dnr,
        # voor de tekst en de documentweergave op de site (gegevensmagazijn: Document/<docId>/resource)
        "docId": hoofd.get("Id"),
        "bestand": bestandssoort(hoofd.get("ContentType")),
        "volgnummer": hoofd.get("Volgnummer") if hoofd.get("Volgnummer") not in (None, -1) else None,
        "tkLink": link,
        "link": f"https://berthub.eu/tkconv/zaak.html?nummer={z.get('Nummer')}",
    }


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


def toezeggingen(start, act_nummers):
    """Officiële toezeggingen (toezeggingenregister Tweede Kamer) bij gevolgde activiteiten."""
    cfg = CONFIG.get("toezeggingen", {})
    altijd = set(cfg.get("altijdMinisteries", ["Klimaat en Groene Groei"]))
    rec = odata("Toezegging", {"$filter": f"Verwijderd eq false and Aanmaakdatum ge {start}T00:00:00Z",
                               "$orderby": "Aanmaakdatum desc",
                               "$expand": "KamerbriefNakoming($select=DocumentNummer,Datum,Onderwerp,Verwijderd)"}, max_pages=100)
    uit = []
    for t in rec:
        if t.get("ActiviteitNummer") not in act_nummers and t.get("Ministerie") not in altijd:
            continue
        naam = " ".join(x for x in [t.get("Initialen"), t.get("Tussenvoegsel"), t.get("Achternaam")] if x)
        naam = re.sub(r",?\s*\b(LLM|LL\.M\.|MSc|MA|MBA|BSc|BA|PhD|MPA|MPhil|MBA)\b\.?,?", "", naam).strip(" ,")
        nak = t.get("DatumNakoming") or ""
        uit.append({
            "nummer": t.get("Nummer"), "tekst": (t.get("Tekst") or "").strip(), "status": t.get("Status"),
            "ministerie": t.get("Ministerie"), "bewindspersoon": naam, "functie": t.get("Functie"),
            "activiteit": t.get("ActiviteitNummer"), "datum": (t.get("Aanmaakdatum") or "")[:10],
            "nakoming": None if nak.startswith("0001") else nak[:10], "gewijzigd": (t.get("GewijzigdOp") or "")[:10],
            # brief waarmee de toezegging volgens het register is nagekomen
            "brieven": [{"id": b["DocumentNummer"], "datum": (b.get("Datum") or "")[:10], "onderwerp": (b.get("Onderwerp") or "").strip()}
                        for b in t.get("KamerbriefNakoming") or [] if not b.get("Verwijderd") and b.get("DocumentNummer")],
        })
    return uit


LICHT_SELECT = "Id,Nummer,Soort,Titel,Citeertitel,Onderwerp,GestartOp"


def wetsvoorstellen(alle_zaken, sect):
    """Wetsvoorstellen vanaf wetgeving.startdatum (config) die over milieubeleid gaan:
    Kamerstuk in de config of in wetgeving.insluiten, voortouw bij een commissie uit wetgeving.altijdVoortouw,
    of een trefwoord van een sector in de (citeer)titel; nooit de Kamerstukken in wetgeving.uitsluiten.
    Geeft de Kamerstuknummers van alle gevolgde wetsvoorstellen terug."""
    cfg = CONFIG.get("wetgeving") or {}
    start = cfg.get("startdatum", CONFIG["startdatum"])
    uit = {str(x) for x in cfg.get("uitsluiten", [])}
    insluiten = {str(x["nummer"]): x.get("sector") for x in cfg.get("insluiten", [])}
    altijd = cfg.get("altijdVoortouw", {})
    # woorden die bij wetsvoorstellen niet als trefwoord tellen (bv. Bonaire: anders elke BES-wet)
    niet = regex(cfg.get("nietAlsTrefwoord", []))
    ruw = odata("Zaak", {
        "$filter": f"Verwijderd eq false and (Soort eq 'Wetgeving' or Soort eq 'Initiatiefwetgeving') and GestartOp ge {start}T00:00:00Z",
        "$select": LICHT_SELECT,
        "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),ZaakActor($filter=Relatie eq 'Voortouwcommissie';$select=ActorAfkorting)",
    }, max_pages=100)
    gekozen = {z["Id"]: sec for z in ruw if (sec := kies_wet(z, sect, uit, insluiten, altijd, niet))}
    # uitgesloten Kamerstukken ook weghalen als ze via een vast dossier of zoekterm binnenkwamen
    for nz in list(alle_zaken.values()):
        if kamerstuk.is_wet(nz["soort"]) and {str(d["nummer"]) for d in nz["dossiers"]} & uit:
            del alle_zaken[nz["id"]]
    nieuw = [i for i in gekozen if i not in alle_zaken]
    voeg_gekozen_toe(alle_zaken, {i: gekozen[i] for i in nieuw})
    wet_dossiers = {str(d["nummer"]) for nz in alle_zaken.values() if kamerstuk.is_wet(nz["soort"]) for d in nz["dossiers"]}
    log(f"== wetsvoorstellen: {len(gekozen)} vanaf {start} ({len(nieuw)} nieuw), {len(wet_dossiers)} Kamerstukken")
    return wet_dossiers


def kies_wet(z, sect, uit, insluiten, altijd, niet):
    """Sectoren van een wetsvoorstel (OData-Zaak), of [] als de checker het niet volgt (zie wetsvoorstellen)."""
    nrs = {str(k.get("Nummer")) for k in z.get("Kamerstukdossier") or []}
    if nrs & uit:
        return []
    voortouw = {a.get("ActorAfkorting") for a in z.get("ZaakActor") or []}
    sectoren = sect.op_dossier(nrs)
    sectoren += [insluiten[n] for n in nrs if insluiten.get(n)]
    sectoren += [altijd[v] for v in voortouw if v in altijd]
    if not sectoren:
        titel = f"{z.get('Titel') or ''} {z.get('Citeertitel') or ''}"
        sectoren = sect.op_trefwoord(niet.sub("", titel) if niet else titel)
    return list(dict.fromkeys(sectoren))


def voeg_gekozen_toe(alle_zaken, gekozen):
    """Haalt de gekozen zaken ({Id: sectoren}) volledig op en zet ze met hun sectoren in alle_zaken."""
    for z in zaken_op_id(list(gekozen)):
        nz = normaliseer_zaak(z, gekozen[z["Id"]][0])
        nz["sectoren"] = sorted(gekozen[z["Id"]])
        alle_zaken[nz["id"]] = nz


def breed_zoeken(alle_zaken, sect, wet_dossiers, start, act_sectoren=None):
    """Alle moties en amendementen vanaf de startdatum: binnen als het onderwerp een trefwoord van een sector heeft,
    als ze bij een gevolgd wetsvoorstel horen (amendementen en moties bij de behandeling), of als ze zijn ingediend
    tijdens een gevolgde activiteit (act_sectoren: activiteit-Id -> sectoren), bv. moties bij een wetgevingsoverleg
    over stikstof waarvan het onderwerp zelf geen trefwoord heeft."""
    act_sectoren = act_sectoren or {}
    uit = {str(x) for x in (CONFIG.get("wetgeving") or {}).get("uitsluiten", [])}
    ruw = odata("Zaak", {
        "$filter": f"Verwijderd eq false and (Soort eq 'Motie' or Soort eq 'Amendement') and GestartOp ge {start}T00:00:00Z",
        "$select": LICHT_SELECT,
        "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),"
                   "Agendapunt($filter=Verwijderd eq false;$select=Id;$expand=Activiteit($select=Id))",
    }, max_pages=200)
    via_act = 0
    bekend = set(alle_zaken)
    gekozen = {}
    for z in ruw:
        if z["Id"] in bekend:
            continue
        nrs = {str(k.get("Nummer")) for k in z.get("Kamerstukdossier") or []}
        if nrs & uit:
            continue
        sectoren = sect.op_trefwoord(sect.schoon(z.get("Onderwerp")))
        if not sectoren and nrs & wet_dossiers:
            # sector van het wetsvoorstel
            wet = next((nz for nz in alle_zaken.values() if kamerstuk.is_wet(nz["soort"])
                        and {str(d["nummer"]) for d in nz["dossiers"]} & nrs), None)
            sectoren = list(wet["sectoren"]) if wet else []
        if not sectoren:
            # ingediend tijdens een gevolgde vergadering
            for ap in z.get("Agendapunt") or []:
                sectoren += [c for c in act_sectoren.get((ap.get("Activiteit") or {}).get("Id"), []) if c not in sectoren]
            via_act += bool(sectoren)
        if sectoren:
            gekozen[z["Id"]] = sectoren
    voeg_gekozen_toe(alle_zaken, gekozen)
    log(f"== moties en amendementen: {len(ruw)} bekeken, {len(gekozen)} erbij ({via_act} via een gevolgde vergadering)")


def relevantiepoort(alle_zaken, stuk_lijst, verzoek_lijst, weg):
    """Items die niet over milieubeleid gaan (weg: sleutels uit data/niet-relevant.json) gaan eruit.
    Een Kamervraag en haar antwoord gaan samen."""
    zaken_uit = {i: z for i, z in alle_zaken.items() if f"zaak:{z['nummer']}" not in weg}
    weg_zaken = {s["zaak"] for s in stuk_lijst if f"stuk:{s['id']}" in weg and s.get("zaak") and vraag_of_antwoord(s["soort"])}
    stukken_uit = [s for s in stuk_lijst if f"stuk:{s['id']}" not in weg and s.get("zaak") not in weg_zaken]
    verzoeken_uit = [v for v in verzoek_lijst if f"verzoek:{v['id']}" not in weg]
    telling = {"zaken": len(alle_zaken) - len(zaken_uit), "stukken": len(stuk_lijst) - len(stukken_uit), "verzoeken": len(verzoek_lijst) - len(verzoeken_uit)}
    log(f"== niet relevant: {telling}")
    return zaken_uit, stukken_uit, verzoeken_uit, telling


_VERVANGT = re.compile(r"ter vervanging van (?:\w+ )?nr\.? ?(\d+)", re.I)


def markeer_vervangen(zaken_lijst):
    """Een amendement 'ter vervanging van nr. 13' vervangt nr. 13 in hetzelfde Kamerstuk, met toevoeging (alle begrotingen zijn 37020).
    Het nieuwe krijgt `vervangt` (zaaknummer van het oude; de enige plek met deze regel, de site leest het veld); het oude zonder
    uitslag krijgt 'vervangen': daar komt geen stemming meer over. Geeft het aantal vervangen amendementen terug."""
    am = [z for z in zaken_lijst if z["soort"] == "Amendement"]
    per_nr = {(kamerstuk.label(d), z.get("volgnummer")): z for z in am for d in z["dossiers"]}
    n = 0
    for z in am:
        m = _VERVANGT.search(z.get("onderwerp") or "")
        oud = m and next((o for d in z["dossiers"] if (o := per_nr.get((kamerstuk.label(d), int(m[1])))) and o is not z), None)
        if not oud:
            continue
        z["vervangt"] = oud["nummer"]
        if oud["uitslag"] == "in behandeling":
            oud["uitslag"] = "vervangen"
            n += 1
    return n


def wet_debatten(zaken_lijst, batch=5):
    """Plenaire debatten, wetgevings- en notaoverleggen per wetsvoorstel (alle datums en commissies) in z['debatten'],
    voor de fase op Wetgeving: activiteiten.json heeft alleen de huidige Kamerperiode en de gevolgde commissies."""
    wetten = [z for z in zaken_lijst if kamerstuk.is_wet(z["soort"])]
    for i in range(0, len(wetten), batch):
        deel = wetten[i:i + batch]
        ids = " or ".join(f"z/Id eq {z['id']}" for z in deel)
        rec = odata("Activiteit", {
            "$filter": f"Verwijderd eq false and Agendapunt/any(a: a/Zaak/any(z: {ids}))",
            "$select": "Nummer,Soort,Onderwerp,Datum,Status",
            "$expand": f"Agendapunt($select=Id;$expand=Zaak($select=Id;$filter={ids.replace('z/', '')}))"}, max_pages=5)
        for z in deel:
            z["debatten"] = sorted(({
                "Nummer": a["Nummer"], "Soort": a["Soort"], "Datum": a["Datum"], "Status": act_status(a),
                "tkLink": tk_link(a["Nummer"], a["Soort"].startswith("Plenair")),
            } for a in rec if a.get("Datum") and act_status(a) not in ("Geannuleerd", "Verplaatst")
                and re.match(r"Plenair debat|Wetgevingsoverleg|Notaoverleg", a.get("Soort") or "")
                and any(zz.get("Id") == z["id"] for ap in a.get("Agendapunt") or [] for zz in ap.get("Zaak") or [])),
                key=lambda a: a["Datum"])


def kies_ingediend_bij(agendapunten):
    """Bij welk debat een motie is ingediend, zoals de Kamer het zelf koppelt: alleen agendapunten "Moties ingediend ..."
    (niet "Opnieuw aanhouden moties" bij de Regeling van werkzaamheden). De vroegste activiteit die geen Stemmingen is, in
    de vorm van een activiteit (Nummer, Soort, Onderwerp, Datum, tkLink). Is er alleen een agendapunt bij de Stemmingen
    (een gewijzigde motie), dan de tekst daarvan ("Moties ingediend bij het tweeminutendebat ..."). Anders None."""
    punten = sorted((ap for ap in agendapunten if ap.get("Activiteit") and (ap.get("Onderwerp") or "").startswith("Moties ingediend")),
                    key=lambda ap: ap["Activiteit"].get("Datum") or "")
    for ap in punten:
        a = ap["Activiteit"]
        if a.get("Soort") != "Stemmingen":
            return {"Nummer": a.get("Nummer"), "Soort": a.get("Soort"), "Onderwerp": (a.get("Onderwerp") or "").strip(),
                    "Datum": a.get("Datum"), "tkLink": tk_link(a.get("Nummer"), (a.get("Soort") or "").startswith("Plenair"))}
    return {"tekst": punten[0]["Onderwerp"].strip()} if punten else None


def ingediend_bij(zaken_lijst, batch=15):
    """z['ingediendBij'] voor moties (kies_ingediend_bij; een amendement heeft zo'n agendapunt niet). Wat de vorige run al had
    blijft staan, behalve zaken van de laatste 14 dagen (zonder koppeling: 90 dagen): de Kamer koppelt soms pas later.
    Zo zijn het na de eerste keer een paar verzoeken per run."""
    try:
        oud = {z["id"]: z["ingediendBij"] for z in json.loads((OUT / "zaken.json").read_text(encoding="utf-8"))
               if "ingediendBij" in z and "nummer" not in (z["ingediendBij"] or {})}  # "nummer": de eerste vorm (2 dec 2026), opnieuw vragen
    except Exception:
        oud = {}
    grens = (date.today() - timedelta(days=14)).isoformat()
    grens_leeg = (date.today() - timedelta(days=90)).isoformat()  # zonder koppeling: nog drie maanden blijven vragen
    todo = []
    for z in zaken_lijst:
        if z["soort"] != "Motie":
            continue
        if z["id"] in oud:
            z["ingediendBij"] = oud[z["id"]]
        dag = z["gestartOp"] or ""
        if z["id"] not in oud or dag >= grens or (oud[z["id"]] is None and dag >= grens_leeg):
            todo.append(z)
    for i in range(0, len(todo), batch):
        deel = todo[i:i + batch]
        ids = " or ".join(f"Id eq {z['id']}" for z in deel)
        rec = {r["Id"]: r for r in odata("Zaak", {
            "$filter": f"Verwijderd eq false and ({ids})", "$select": "Id",
            "$expand": "Agendapunt($filter=Verwijderd eq false;$select=Onderwerp;$expand=Activiteit($select=Nummer,Soort,Onderwerp,Datum))"})}
        for z in deel:
            z["ingediendBij"] = kies_ingediend_bij((rec.get(z["id"]) or {}).get("Agendapunt") or [])
    origineel_debat(zaken_lijst)
    log(f"== ingediend bij: {len(todo)} opgehaald, {sum(1 for z in zaken_lijst if z.get('ingediendBij'))} moties met een debat")


# "(t.v.v. 37020-XIV-83)" in het onderwerp van een gewijzigde motie: dossier, toevoeging (kan ontbreken) en volgnummer van het origineel
TVV = re.compile(r"t\.v\.v\.\s*(\d+)-(?:([A-Za-z0-9]+)-)?(\d+)")


def origineel_debat(zaken_lijst):
    """Een gewijzigde motie heeft alleen een agendapunt bij de Stemmingen ({tekst}); het debat is dat van de motie die ze vervangt
    (t.v.v. in het onderwerp). Eerst onze eigen zaken, anders die motie bij de Kamer opvragen. Lukt het niet, dan blijft de tekst."""
    eigen = {(d["nummer"], d.get("toevoeging"), z.get("volgnummer")): z for z in zaken_lijst for d in z.get("dossiers") or []}
    for z in zaken_lijst:
        m = TVV.search(z.get("onderwerp") or "")
        if not m or "tekst" not in (z.get("ingediendBij") or {}):
            continue
        nr, toev, vnr = int(m[1]), m[2], int(m[3])
        b = (eigen.get((nr, toev, vnr)) or {}).get("ingediendBij")
        if not (b or {}).get("Nummer"):
            dos = f"k/Nummer eq {nr} and " + (f"k/Toevoeging eq '{toev}'" if toev else "k/Toevoeging eq null")
            b = next((kies_ingediend_bij(zk.get("Agendapunt") or []) for d in odata("Document", {
                "$filter": f"Verwijderd eq false and Volgnummer eq {vnr} and Kamerstukdossier/any(k: {dos})", "$select": "Id",
                "$expand": "Zaak($select=Id;$expand=Agendapunt($filter=Verwijderd eq false;$select=Onderwerp;$expand=Activiteit($select=Nummer,Soort,Onderwerp,Datum)))"})
                for zk in d.get("Zaak") or []), None)
        if (b or {}).get("Nummer"):
            z["ingediendBij"] = b


def wetstukken(nummers, batch=10):
    """Kamerstukken per wetsvoorstel ({Kamerstuknummer: [stukken op volgnummer]}): wetsvoorstel, memorie van toelichting,
    advies Raad van State, verslag, nota's, brieven. Moties en amendementen niet: die staan als zaak in zaken.json."""
    nummers = sorted(nummers)
    uit = {}
    for i in range(0, len(nummers), batch):
        deel = " or ".join(f"Kamerstukdossier/any(k: k/Nummer eq {n})" for n in nummers[i:i + batch])
        for d in odata("Document", {
                "$filter": f"Verwijderd eq false and ({deel})",
                "$select": "Id,DocumentNummer,Soort,Onderwerp,Datum,Volgnummer,ContentType",
                "$expand": "Kamerstukdossier($select=Nummer),Zaak($select=Nummer,Soort)"}, max_pages=20):
            if re.match(r"Motie|Amendement", d.get("Soort") or "") or d.get("Volgnummer") in (None, -1):
                continue
            zaken_ = d.get("Zaak") or []
            zaak = next((z for z in zaken_ if kamerstuk.is_wet(z.get("Soort"))), zaken_[0] if zaken_ else {})
            for k in d.get("Kamerstukdossier") or []:
                if str(k.get("Nummer")) not in nummers:
                    continue
                uit.setdefault(str(k["Nummer"]), []).append({
                    "volgnummer": d["Volgnummer"], "soort": d.get("Soort"),
                    "titel": re.sub(r"\s+", " ", d.get("Onderwerp") or d.get("Soort") or "").strip(),
                    "datum": (d.get("Datum") or "")[:10] or None, "document": d.get("DocumentNummer"),
                    "docId": d.get("Id"), "bestand": bestandssoort(d.get("ContentType")),
                    "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak.get('Nummer', '')}&did={d.get('DocumentNummer')}",
                })
    return {n: sorted(v, key=lambda x: x["volgnummer"]) for n, v in sorted(uit.items())}


def stap(naam, fn, *args, anders=None):
    """Eén stap van de run. Een fout komt in meta.json (status "gedeeltelijk") en de run gaat door met anders."""
    try:
        return fn(*args)
    except Exception as e:
        FOUTEN.append(f"{naam}: {e}")
        log(f"    FOUT {naam}: {e}")
        return anders


def bewaar(bestand, naam, fn, *args):
    """Een stap die één bestand in data/tk maakt. Mislukt hij of geeft hij niets, dan blijft de data van de vorige run staan.
    Geeft het aantal items in het bestand (voor meta.json)."""
    return schrijf(bestand, stap(naam, fn, *args, anders=[]))


def vorige(naam):
    """data/tk/<naam> van de vorige run; [] als het bestand ontbreekt of kapot is."""
    try:
        return json.loads((OUT / naam).read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def schrijf(naam, data, leeg=False, **opties):
    """data/tk/<naam>. Een lege lijst schrijft niets (leeg=False): dan blijft de data van de vorige run staan.
    Geeft het aantal items dat nu in het bestand staat (voor meta.json, ook als de vorige data bleef staan)."""
    pad = OUT / naam
    if data or leeg:
        pad.write_text(json.dumps(data, ensure_ascii=False, indent=1, **opties), encoding="utf-8")
        return len(data)
    return len(vorige(naam))


def alleen_gevolgd(stem_data, zaken):
    """Stemmingsdatums alleen van de moties, amendementen en wetsvoorstellen die de checker volgt."""
    gevolgd = {z["nummer"] for z in zaken}
    return {n: d for n, d in stem_data.items() if n in gevolgd} if stem_data else stem_data


def alleen_begrotingen():
    lijst = stukken.begrotingsstukken()
    schrijf("begrotingen.json", lijst, leeg=True)
    log(f"Klaar: {len(lijst)} begrotingsstukken")


def met_sector(alle, item, code, sleutel="id"):
    """Zet item in alle; stond het er al (via een andere sector, dossier of zoekterm), dan krijgt het bestaande item de sector erbij."""
    bestaand = alle.get(item[sleutel])
    if bestaand:
        bestaand["sectoren"] = sorted(set(bestaand["sectoren"]) | {code})
    else:
        alle[item[sleutel]] = item


def zaken_van_sector(code, s, sect, start, alle_zaken, alle_act):
    """Zaken per kamerstukdossier en zoekterm, en de activiteiten van één sector."""
    def dossier(d):
        n, tv = d["nummer"], d.get("toevoeging")
        # wetsvoorstellen altijd; moties/amendementen vanaf startdatum
        kfilter = f"k/Nummer eq {n}" + (f" and k/Toevoeging eq '{tv}'" if tv else "")
        rec = zaken(f"Kamerstukdossier/any(k: {kfilter}) and "
                    f"((Soort eq 'Wetgeving' or Soort eq 'Initiatiefwetgeving') or GestartOp ge {start}T00:00:00Z)")
        rx_sector = sect.rx[code]
        for z in rec:
            # brede dossiers (Raad VTE: ook telecom; begrotingen): moties en amendementen alleen met een trefwoord
            if d.get("breed") and z.get("Soort") in ("Motie", "Amendement") and not (rx_sector and rx_sector.search(sect.schoon(z.get("Onderwerp")))):
                continue
            met_sector(alle_zaken, normaliseer_zaak(z, code), code)
        log(f"    {len(rec)} zaken")

    def zoekterm(term):
        t = term.replace("'", "''")
        rec = zaken(f"GestartOp ge {start}T00:00:00Z and (contains(Onderwerp,'{t}'))")
        for z in rec:
            nz = normaliseer_zaak(z, code)
            nz["zoekterm"] = term
            met_sector(alle_zaken, nz, code)
        log(f"    {len(rec)} zaken")

    def acts():
        rec = activiteiten(s["commissies"], start, s.get("plenaireZoektermen", []))
        rx = regex(s.get("activiteitTrefwoorden", []))
        if rx:
            rec = [a for a in rec if rx.search(a.get("Onderwerp") or "")]  # alleen het onderwerp: agendapunten van brede debatten maken het te ruim
        for a in rec:
            a["sectoren"] = [code]
            met_sector(alle_act, a, code, sleutel="Id")
        log(f"  {len(rec)} activiteiten")

    log(f"== Sector {s['naam']}")
    fouten_voor = len(FOUTEN)
    for d in s["kamerstukdossiers"]:  # 1. zaken per kamerstukdossier
        log(f"  dossier {kamerstuk.label(d)} ({d['label']})")
        stap(f"dossier {d['nummer']}", dossier, d)
    for term in s["zoektermen"]:  # 2. zaken op zoekterm
        log(f"  zoekterm '{term}'")
        stap(f"zoekterm {term}", zoekterm, term)
    # mislukt er iets, dan blijven de items van deze sector uit de vorige run staan (17 dec 2026: anders verdwenen ze een uur van de site)
    herstel = lambda naam, alle, sleutel: [met_sector(alle, x, code, sleutel) for x in vorige(naam) if code in (x.get("sectoren") or [])]
    if len(FOUTEN) > fouten_voor:
        herstel("zaken.json", alle_zaken, "id")
    if stap(f"activiteiten {code}", acts, anders=False) is False:  # 3. activiteiten
        herstel("activiteiten.json", alle_act, "Id")


def main():
    start = CONFIG["startdatum"]
    alle_zaken, alle_act = {}, {}
    sect = Sectoren(CONFIG)
    for code, s in CONFIG["sectoren"].items():
        if s.get("actief"):
            zaken_van_sector(code, s, sect, start, alle_zaken, alle_act)

    # 4. wetsvoorstellen vanaf wetgeving.startdatum, en moties/amendementen buiten de vaste dossiers
    def wetten_en_breed():
        wet_dossiers = wetsvoorstellen(alle_zaken, sect)
        via = CONFIG.get("motiesViaVergadering") or {}
        rx_niet = regex(via.get("uitsluiten", []))
        act_sectoren = {a.get("Id"): a.get("sectoren", []) for a in alle_act.values()
                        if a.get("Soort") in via.get("soorten", [])
                        and not (rx_niet and rx_niet.search(a.get("Onderwerp") or ""))}
        breed_zoeken(alle_zaken, sect, wet_dossiers, start, act_sectoren)
    stap("wetgeving/brede zoektocht", wetten_en_breed)
    stap("inbreng bij wetsvoorstellen", inbreng_bij_wetten, alle_zaken, alle_act, start)

    # 5. stukken van ministeries; uitstelberichten bij Kamervragen (mislukt dat, dan die van de vorige run)
    stuk_lijst = stap("stukken", stukken.stukken, start, anders=[])
    log(f"== {len(stuk_lijst)} stukken (brieven, vragen, antwoorden)")
    uitstel = stap("uitstel Kamervragen", stukken.uitstellen, start)
    if uitstel is None:
        uitstel = {x["zaak"]: x["uitstel"] for x in vorige("stukken.json") if x.get("uitstel")}
    stukken.voeg_uitstel_toe(stuk_lijst, uitstel)
    # 5b. commissieverzoeken (in de tabel Kamervragen); 6. toezeggingen; 6b. stemmingsdatum; 6c. begrotingsstukken
    verzoek_lijst = stap("commissieverzoeken", stukken.commissieverzoeken, start, sect, anders=[])
    tz_lijst = stap("toezeggingen", toezeggingen, start, {a.get("Nummer") for a in alle_act.values()}, anders=[])
    stem_data = stap("stemmingen", stemmingen, start)
    begr = stap("begrotingen", stukken.begrotingsstukken, anders=[])
    log(f"== {len(verzoek_lijst)} commissieverzoeken, {len(tz_lijst)} toezeggingen, "
        f"stemmingsdatum voor {len(stem_data or {})} zaken, {len(begr)} begrotingsstukken")

    # 7. wat met de hand als niet relevant is beoordeeld, gaat eruit; ontbreekt het bestand, dan staat dat in meta.fouten (alarm)
    weg = stap("niet relevant", lambda: set(json.loads((ROOT / "data" / "niet-relevant.json").read_text(encoding="utf-8"))["sleutels"]), anders=set())
    alle_zaken, stuk_lijst, verzoek_lijst, uitgesloten = relevantiepoort(alle_zaken, stuk_lijst, verzoek_lijst, weg)
    stem_data = alleen_gevolgd(stem_data, alle_zaken.values())

    # 8. procedurevergaderingen met besluiten (na de relevantiepoort: alleen punten over gevolgde zaken);
    # de besluiten ook bij de Kamerbrieven en Kamervragen
    def procedure():
        relevant = ({x["zaak"] for x in stuk_lijst} | {x["zaak"] for x in verzoek_lijst}
                    | {z["nummer"] for z in alle_zaken.values()})
        zonder = set((CONFIG.get("procedurevergaderingen") or {}).get("uitsluiten", []))
        pv = procedurevergaderingen({c: s for c, s in sect.commissies.items() if c not in zonder}, start, relevant, sect)
        for a in pv:
            alle_act[a["Id"]] = a
        besluiten_bij_stukken(stuk_lijst, pv)
        log(f"== {len(pv)} procedurevergaderingen")
    stap("procedurevergaderingen", procedure)

    OUT.mkdir(parents=True, exist_ok=True)
    zaken_lijst = sorted(alle_zaken.values(), key=lambda z: z["gestartOp"] or "", reverse=True)
    log(f"== {markeer_vervangen(zaken_lijst)} amendementen vervangen door een gewijzigde versie")
    stap("debatten bij wetsvoorstellen", wet_debatten, zaken_lijst)
    stap("ingediend bij", ingediend_bij, zaken_lijst)
    act_lijst = sorted(alle_act.values(), key=lambda a: a.get("Datum") or "", reverse=True)
    if not zaken_lijst and not act_lijst and FOUTEN:
        log("Niets opgehaald en wel fouten: bestaande data blijft staan.")
        schrijf("meta.json", {"laatstePoging": datetime.now(timezone.utc).isoformat(timespec="seconds"), "status": "mislukt", "fouten": FOUTEN})
        sys.exit(1)
    n = {"aantalZaken": schrijf("zaken.json", zaken_lijst, leeg=not FOUTEN), "aantalActiviteiten": schrijf("activiteiten.json", act_lijst)}
    if not act_lijst:
        log("Geen activiteiten opgehaald: bestaande activiteiten.json blijft staan.")

    # 9. Eerste Kamer: brieven en verslagen bij de stukken, Eerste Kamer-fase bij de wetsvoorstellen
    wet_nrs = {str(d["nummer"]) for z in zaken_lijst if kamerstuk.is_wet(z["soort"]) for d in z["dossiers"]}
    aangenomen = {str(d["nummer"]) for z in zaken_lijst if kamerstuk.is_wet(z["soort"]) and z.get("uitslag") == "aangenomen" for d in z["dossiers"]}
    ek_stukken, ek_wet = stap("Eerste Kamer", eerste_kamer, start, wet_nrs, aangenomen, sect, CONFIG, anders=([], {}))
    if stuk_lijst:  # zonder Kamerbrieven blijft stukken.json van de vorige run staan, met de Eerste Kamer-stukken van toen
        stuk_lijst = sorted(stuk_lijst + ek_stukken, key=lambda x: x["datum"] or "", reverse=True)
        stap("rapporten", stukken.rapporten_uit_inhoud, stuk_lijst, OUT / "rapportcheck.json")
    log(f"== Eerste Kamer: {len(ek_stukken)} stukken, {len(ek_wet)} wetsvoorstellen met Eerste Kamer-stukken")
    n["aantalStukken"] = schrijf("stukken.json", stuk_lijst)
    n["aantalVerzoeken"] = schrijf("verzoeken.json", verzoek_lijst)
    schrijf("stemmingen.json", stem_data, sort_keys=True)
    schrijf("begrotingen.json", begr)

    # 10. Kamerstukken per gevolgd wetsvoorstel (Wetgeving, uitgeklapte rij), met de Eerste Kamer-stukken achteraan
    def kamerstukken():
        ws = wetstukken(wet_nrs)
        for nr, lijst in ek_wet.items():
            ws.setdefault(nr, []).extend(lijst)
        schrijf("wetstukken.json", ws)
        log(f"== Kamerstukken voor {len(ws)} wetsvoorstellen")
    stap("wetstukken", kamerstukken)
    # 11. de tekst van moties en amendementen (data/tk/teksten.json; zie pipeline/teksten.py)
    teksten_telling = stap("teksten", teksten.bijwerken, zaken_lijst, bool(FOUTEN))
    n["aantalToezeggingen"] = schrijf("toezeggingen.json", tz_lijst)
    # 12. position papers bij gevolgde rondetafelgesprekken (Inbreng; data/tk/positionpapers.json)
    n["aantalPositionPapers"] = bewaar("positionpapers.json", "position papers", position_papers, start, act_lijst)
    # 13. verslagen van commissiedebatten, wetgevingsoverleggen en notaoverleggen (data/tk/verslagen.json)
    n["aantalVerslagen"] = bewaar("verslagen.json", "verslagen", verslagen, start, act_lijst)
    # 14. initiatiefnota's (data/tk/initiatiefnotas.json; zonder items blijft het bestand weg of staan zoals het was)
    n["aantalInitiatiefnotas"] = bewaar("initiatiefnotas.json", "initiatiefnota's", initiatiefnotas, start, act_lijst)
    # 15. AMvB's uit het Staatsblad (data/tk/amvbs.json)
    n["aantalAmvbs"] = bewaar("amvbs.json", "AMvB's", amvbs, start, sect)
    # 16. petitie-aanbiedingen (data/tk/petities.json)
    n["aantalPetities"] = bewaar("petities.json", "petities", petities, start)
    # 17. de dinsdagen in de plenaire zaal (data/tk/plenair.json); oud: de video's van de vorige run
    bewaar("plenair.json", "plenair", plenaire_dinsdagen, start, vorige("plenair.json"))
    FOUTEN.extend(f"afgekapt na {p} pagina's, er is meer: {v}" for v, p in bron.AFGEKAPT)
    # aantallen: wat nu in de bestanden staat; een mislukte stap laat de vorige data staan en staat in fouten
    schrijf("meta.json", {
        "bijgewerkt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "status": "ok" if not FOUTEN else "gedeeltelijk",
        **n,
        "uitgesloten": uitgesloten,
        "teksten": teksten_telling,
        "fouten": FOUTEN,
        "bron": "Tweede Kamer open data (gegevensmagazijn.tweedekamer.nl); Eerste Kamer en Staatsblad via officielebekendmakingen.nl",
    })
    log(f"Klaar: {len(zaken_lijst)} zaken, {len(act_lijst)} activiteiten, {len(FOUTEN)} fouten")


def alleen_toezeggingen():
    acts = json.loads((OUT / "activiteiten.json").read_text(encoding="utf-8"))
    tz = toezeggingen(CONFIG["startdatum"], {a.get("Nummer") for a in acts})
    schrijf("toezeggingen.json", tz, leeg=True)
    meta = json.loads((OUT / "meta.json").read_text(encoding="utf-8"))
    meta["aantalToezeggingen"] = len(tz)
    schrijf("meta.json", meta)
    log(f"Klaar: {len(tz)} toezeggingen")


def alleen_rapporten():
    lijst = json.loads((OUT / "stukken.json").read_text(encoding="utf-8"))
    stukken.rapporten_uit_inhoud(lijst, OUT / "rapportcheck.json")
    schrijf("stukken.json", lijst, leeg=True)


if __name__ == "__main__":
    if "--toezeggingen" in sys.argv:
        alleen_toezeggingen()
    elif "--rapporten" in sys.argv:
        alleen_rapporten()
    elif "--begrotingen" in sys.argv:
        alleen_begrotingen()
    elif "--teksten" in sys.argv:
        teksten.bijwerken(json.loads((OUT / "zaken.json").read_text(encoding="utf-8")))
    else:
        main()
