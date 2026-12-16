#!/usr/bin/env python3
"""
Haalt gestructureerde data op uit de open data van de Tweede Kamer (OData API)
en schrijft compacte JSON-bestanden naar data/tk/.

- Geen AI nodig, geen API-sleutel nodig.
- Wordt gedraaid door de GitHub Action (.github/workflows/update.yml),
  of lokaal:  python3 pipeline/fetch_tk.py

Wat er wordt opgehaald (per actieve sector in pipeline/config.json):
  * zaken (wetsvoorstellen, moties, amendementen) uit de opgegeven kamerstukdossiers
    (brede dossiers met "breed": true alleen moties en amendementen met een trefwoord)
  * zaken waarvan het onderwerp een zoekterm bevat
  * wetsvoorstellen vanaf wetgeving.startdatum (2019) die over milieubeleid gaan (zie "wetgeving" in config.json)
  * alle moties en amendementen vanaf de startdatum met een trefwoord van een sector in het onderwerp,
    of bij een gevolgd wetsvoorstel, of ingediend tijdens een gevolgde vergadering
  * daarna gaan items die met de hand als niet relevant zijn beoordeeld eruit (data/niet-relevant.json)
  * activiteiten (debatten, rondetafelgesprekken, briefings) van de opgegeven commissies
    (bij sectoren met activiteitTrefwoorden alleen activiteiten waarvan het onderwerp een
    trefwoord bevat)
  * stukken van ministeries (Kamerbrieven, antwoorden op Kamervragen) die volgens
    stukDossiers/trefwoorden bij een sector horen; zie "stukken" in config.json
  * uitstelberichten bij Kamervragen (veld "uitstel" bij de vraag) en commissieverzoeken (zie "verzoeken" in config.json)
  * toezeggingen uit het toezeggingenregister van de Kamer die bij een gevolgde activiteit horen
    (plus alle toezeggingen van de ministeries in toezeggingen.altijdMinisteries)

  * begrotingsstukken voor de tab Kerndocumenten (data/tk/begrotingen.json; zie "kerndocumenten" in config.json)

Alleen de begrotingsstukken bijwerken:
  python3 pipeline/fetch_tk.py --begrotingen

Alleen de tekst van moties en amendementen bijwerken (data/tk/teksten.json, op basis van zaken.json):
  python3 pipeline/fetch_tk.py --teksten
Alleen rapporten herkennen aan de inhoud van de bijlagen (op basis van stukken.json):
  python3 pipeline/fetch_tk.py --rapporten

Alleen de toezeggingen bijwerken (op basis van de bestaande activiteiten.json):
  python3 pipeline/fetch_tk.py --toezeggingen

Documentatie API: https://opendata.tweedekamer.nl
"""
import html as html_lib
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import bron
import kamerstuk
import teksten
from eerstekamer import eerste_kamer, sru
from selectie import Sectoren, regex
from bron import odata

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "tk"
CONFIG = json.loads((ROOT / "pipeline" / "config.json").read_text(encoding="utf-8"))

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


def tk_link(nummer, plenair):
    """De pagina van een Kameractiviteit op tweedekamer.nl."""
    pad = "plenaire_vergaderingen/details/activiteit" if plenair else "commissievergaderingen/details"
    return f"https://www.tweedekamer.nl/debat_en_vergadering/{pad}?id={nummer}"


def log(*a):
    print(*a, file=sys.stderr, flush=True)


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
        "besluiten": [{k: v for k, v in b.items()} for b in besluiten],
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


def noot_tekst(html):
    """Noot van een agendapunt (html, bv. het programma van een rondetafelgesprek met sprekers per blok) als platte tekst met regels;
    op de site onder het punt (Tobias, 13 dec 2026)."""
    t = re.sub(r"<\s*(br|/p|/li|/div|/h\d)\s*/?>", "\n", html or "", flags=re.I)
    t = re.sub(r"<\s*li[^>]*>", "\n- ", t, flags=re.I)
    t = html_lib.unescape(re.sub(r"<[^>]+>", "", t)).replace("\xa0", " ")
    regels = [re.sub(r"[ \t]+", " ", r).strip() for r in t.splitlines()]
    return "\n".join(r for r in regels if r) or None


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


STUK_EXPAND = ("DocumentActor($select=ActorNaam,ActorFractie,Functie,Relatie),"
               "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
               "Zaak($select=Nummer,Soort;$expand=ZaakActor($select=ActorNaam,Functie,Relatie)),"
               "BijlageDocument($select=Id,DocumentNummer,Onderwerp,Titel,ContentType,Verwijderd)")

BESTANDSSOORT = {"application/pdf": "PDF", "application/msword": "DOC",
                 "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
                 "application/vnd.ms-excel": "XLS",
                 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX"}


def bestandssoort(content_type):
    return BESTANDSSOORT.get((content_type or "").split(";")[0].strip())


RAPPORT = CONFIG.get("rapporten") or {}
RAPPORT_RE = re.compile(RAPPORT.get("titel") or r"(?!)", re.I)
RAPPORT_INHOUD_RE = re.compile(RAPPORT.get("inhoud") or r"(?!)", re.I)
RAPPORT_INHOUD_NIET = [re.compile(p, re.I) for p in RAPPORT.get("uitsluitenInhoud") or []]
RAPPORT_NIET = [re.compile(p, re.I) for p in RAPPORT.get("uitsluiten") or []]


def is_rapport(titel):
    """Kandidaat voor de pagina Rapporten (config.json, rapporten); Claude beoordeelt ze in data/rapporten.json."""
    return bool(RAPPORT_RE.search(titel)) and not any(p.search(titel) for p in RAPPORT_NIET)


def bijlagen(d):
    """Bijlagen bij een Kamerbrief of antwoord (beslisnota, rapporten, analyses), met een downloadlink."""
    uit = []
    for b in d.get("BijlageDocument") or []:
        if b.get("Verwijderd") or not b.get("DocumentNummer"):
            continue
        uit.append({"id": b["DocumentNummer"],
                    "titel": re.sub(r"\s+", " ", (b.get("Onderwerp") or b.get("Titel") or "Bijlage")).strip(),
                    "bestand": bestandssoort(b.get("ContentType")),
                    "docId": b.get("Id"),
                    "link": f"https://www.tweedekamer.nl/downloads/document?id={b['DocumentNummer']}"})
        if is_rapport(uit[-1]["titel"]):
            uit[-1]["rapport"] = True
    return sorted(uit, key=bijlage_volgorde)


def bijlage_volgorde(b):
    """Beslisnota's eerst (ook in bijlagenBlok() in app.js), dan rapporten."""
    return ("beslisnota" not in b["titel"].lower(), not b.get("rapport"), b["titel"].lower())


def is_rapport_inhoud(tekst):
    return bool(RAPPORT_INHOUD_RE.search(re.sub(r"\s+", " ", tekst)[:3500]))


def lees_rapport(b):
    """Is deze pdf volgens de eerste vier pagina's een rapport? None: niet op te halen, volgende run opnieuw."""
    data = bron.ophalen(bron.RESOURCE.format(b["docId"]))
    if not data:
        return None
    try:
        paginas = bron.pdf_paginas(data)
        return len(paginas) >= RAPPORT["minPaginas"] and is_rapport_inhoud("\n".join(p[:1500] for p in paginas[:4]))
    except Exception:  # kapotte of beveiligde pdf: niet elke run opnieuw proberen
        return False


def rapporten_uit_inhoud(stuk_lijst):
    """Zet rapport: true bij pdf-bijlagen die volgens de inhoud een rapport zijn. Elke pdf wordt één keer gelezen
    (data/tk/rapportcheck.json); na een wijziging van het patroon in config.json opnieuw."""
    import pypdf  # noqa: F401  zonder pypdf: hier stoppen, zodat er niets ten onrechte als gelezen telt
    pad, regel = OUT / "rapportcheck.json", [RAPPORT["inhoud"], RAPPORT["minPaginas"]]
    cache = json.loads(pad.read_text(encoding="utf-8")) if pad.exists() else {}
    gelezen = cache["gelezen"] if cache.get("regel") == regel else {}
    kandidaten = [b for s in stuk_lijst for b in s.get("bijlagen") or []
                  if b.get("bestand") == "PDF" and b.get("docId") and not is_rapport(b["titel"])
                  and not any(p.search(b["titel"]) for p in RAPPORT_NIET + RAPPORT_INHOUD_NIET)]
    nieuw = list({b["id"]: b for b in kandidaten if b["id"] not in gelezen}.values())
    with ThreadPoolExecutor(8) as ex:
        uitkomst = ex.map(lees_rapport, nieuw)
        gelezen.update({b["id"]: u for b, u in zip(nieuw, uitkomst) if u is not None})
    for b in kandidaten:
        if gelezen.get(b["id"]):
            b["rapport"] = True
    for s in stuk_lijst:
        if s.get("bijlagen"):
            s["bijlagen"].sort(key=bijlage_volgorde)
    houd = {b["id"] for b in kandidaten}
    gelezen = {k: v for k, v in sorted(gelezen.items()) if k in houd}
    pad.write_text(json.dumps({"regel": regel, "gelezen": gelezen}, ensure_ascii=False, indent=1), encoding="utf-8")
    log(f"== {sum(gelezen.values())} rapporten herkend aan de inhoud, {len(nieuw)} pdf's gelezen")


def ministerie_uit_functie(functie):
    """"minister van Klimaat en Groene Groei" -> "Klimaat en Groene Groei"; de minister-president -> Algemene Zaken;
    geen bewindspersoon (Tweede Kamerlid, griffier, commissievoorzitter) -> None."""
    f = (functie or "").strip()
    if re.match(r"minister-president", f, re.I):
        return "Algemene Zaken"
    m = re.match(r"(?:minister|staatssecretaris)(?: van staat)? (van|voor) (.+)$", f, re.I)
    if not m:
        return None
    naam = re.sub(r"^(de|het) ", "", m[2], flags=re.I)
    # "minister voor X" is een portefeuille binnen een ministerie (config.json, "portefeuilles"); onbekend: de portefeuille zelf
    return (CONFIG.get("portefeuilles") or {}).get(naam, naam) if m[1].lower() == "voor" else naam


def stukken(start):
    cfg = CONFIG.get("stukken") or {}
    soort = " or ".join(f"Soort eq '{s}'" for s in cfg.get("soorten", ["Brief regering"]))
    params = {"$filter": f"Verwijderd eq false and ({soort}) and Datum ge {start}T00:00:00Z",
              "$select": "Id,Soort,DocumentNummer,Titel,Onderwerp,Datum,Volgnummer,ContentType",
              "$expand": STUK_EXPAND, "$orderby": "Datum desc"}
    ruw = odata("Document", params, max_pages=200)
    # brede dossiers (stukken.bredeDossiers, bv. 21501-33, Raad VTE: ook telecom) tellen alleen samen met een trefwoord
    sect = Sectoren(CONFIG, stukken=True)
    uit = regex(cfg.get("uitsluiten", []))
    kandidaten = [x for x in (stuk_uit_document(d, sect, uit, cfg.get("altijdMinisteries", {})) for d in ruw) if x]
    return [x for x in koppel_vraag_antwoord(kandidaten) if x["sectoren"]]


VRAAG_SOORTEN = ("Schriftelijke vragen", "Mondelinge vragen")


def vraag_of_antwoord(soort):
    return soort in VRAAG_SOORTEN or (soort or "").startswith("Antwoord")


def stuk_uit_document(d, sect, uit, altijd):
    """Een Kamerbrief of Kamervraag uit een OData-Document, of None (uitgesloten, of een brief die niet van een bewindspersoon is)."""
    onderwerp = d.get("Onderwerp") or ""
    if uit and uit.search(onderwerp):
        return None
    soort = d.get("Soort")
    vraag = soort in VRAAG_SOORTEN
    actoren = d.get("DocumentActor") or []
    eerste = next((a for a in actoren if (a.get("Relatie") or "").lower().startswith("eerste")), None)
    zaak_obj = next(iter(d.get("Zaak") or []), {}) or {}
    zaak = zaak_obj.get("Nummer")
    indieners, ministeries = [], []
    if vraag:
        # Kamervragen: gesteld door Kamerleden, gericht aan bewindspersonen (uit de zaak)
        for a in sorted(actoren, key=lambda a: 0 if (a.get("Relatie") or "").lower().startswith("eerste") else 1):
            if a.get("ActorNaam"):
                indieners.append({"naam": a.get("ActorNaam"), "fractie": a.get("ActorFractie"), "relatie": a.get("Relatie")})
        gericht = [a for a in zaak_obj.get("ZaakActor") or [] if (a.get("Relatie") or "") == "Gericht aan"]
        ministeries = [m for m in dict.fromkeys(ministerie_uit_functie(a.get("Functie")) for a in gericht) if m]
        ministerie = ministeries[0] if ministeries else None
        functie = (gericht[0].get("Functie") if gericht else None) or ""
        ondertekenaar = gericht[0].get("ActorNaam") if gericht else None
    else:
        if (soort or "").startswith("Verslag"):
            # feitelijke vragen en schriftelijk overleg: de commissie ondertekent, de bewindspersoon die de zaak indiende antwoordt;
            # bij een schriftelijk overleg kan de bewindspersoon ook als "Gericht aan" bij de zaak staan
            bij_zaak = zaak_obj.get("ZaakActor") or []
            eerste = next((a for a in bij_zaak if a.get("Relatie") == "Indiener"), None) \
                or next((a for a in bij_zaak if re.match(r"(minister|staatssecretaris)", a.get("Functie") or "", re.I)), None)
        functie = (eerste or {}).get("Functie") or ""
        if not re.match(r"(minister|staatssecretaris)", functie, re.I):
            return None  # bv. een commissievoorzitter
        ministerie = ministerie_uit_functie(functie)
        ondertekenaar = (eerste or {}).get("ActorNaam")
    dossiers = [{"nummer": k.get("Nummer"), "toevoeging": k.get("Toevoeging"), "titel": k.get("Titel")} for k in d.get("Kamerstukdossier") or []]
    tekst = sect.schoon(f"{d.get('Titel') or ''} {onderwerp}")
    sectoren = sect.met_ministeries(sect.voor(kamerstuk.sleutels(dossiers), tekst), ministeries or [ministerie], altijd)
    ks = dossiers[0] if dossiers else None
    if (soort or "").startswith("Verslag houdende"):
        # het onderwerp is meestal alleen "Verslag houdende een lijst van vragen en antwoorden" (of "37060-J Verslag ... inzake X"): zeg waarover
        over = ks["titel"] if ks and ks.get("titel") else re.sub(r"^.*?\binzake\s+", "", onderwerp, count=1, flags=re.I) if re.search(r"\binzake\b", onderwerp, re.I) else None
        if over:
            onderwerp = "Vragen en antwoorden over " + over[:1].lower() + over[1:].strip()
    elif soort == "Verslag van een schriftelijk overleg":
        # "Verslag van een schriftelijk overleg over de geannoteerde agenda ...": het soortlabel zegt al wat het is
        kaal = re.sub(r"^.*?Verslag van een schriftelijk overleg\s+(over|inzake|met)\s+", "", onderwerp, count=1, flags=re.I).strip()
        onderwerp = kaal[:1].upper() + kaal[1:] if kaal else onderwerp
    ks_nr = kamerstuk.label(ks, d["Volgnummer"]) if ks and d.get("Volgnummer") not in (None, -1) else None
    pad = {"Brief regering": "brieven_regering/"}.get(soort, "kamervragen/" if vraag_of_antwoord(soort) else "")
    item = {
        "id": d.get("DocumentNummer"),
        "docId": d.get("Id"),
        "bestand": bestandssoort(d.get("ContentType")),
        "soort": soort,
        "datum": (d.get("Datum") or "")[:10] or None,
        "titel": d.get("Titel"),
        "onderwerp": onderwerp,
        "zaak": zaak,
        "ministerie": ministerie,
        "ondertekenaar": ondertekenaar,
        "functie": functie or None,
        "kamerstuk": ks_nr,
        "dossiers": dossiers,
        "sectoren": sectoren,
        "link": (f"https://www.tweedekamer.nl/kamerstukken/{pad}detail?id={zaak}&did={d.get('DocumentNummer')}" if zaak
                 else f"https://www.tweedekamer.nl/kamerstukken/detail?did={d.get('DocumentNummer')}"),
    }
    if vraag:
        item["ministeries"] = ministeries
        item["indieners"] = indieners
    bl = bijlagen(d)
    if bl:
        item["bijlagen"] = bl
    return item


def koppel_vraag_antwoord(kandidaten):
    """Vraag en antwoord horen bij dezelfde zaak: valt een van beide in een sector, dan komt het paar er samen in."""
    per_zaak = {}
    for x in kandidaten:
        if x["zaak"] and vraag_of_antwoord(x["soort"]):
            per_zaak.setdefault(x["zaak"], []).append(x)
    for groep in per_zaak.values():
        samen = list(dict.fromkeys(c for x in groep for c in x["sectoren"]))
        for x in groep:
            x["sectoren"] = samen
    return kandidaten


def oude_uitstellen():
    """Uitstelberichten uit de vorige run: {zaak: [bericht]}."""
    try:
        oud = json.loads((OUT / "stukken.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    return {x["zaak"]: x["uitstel"] for x in oud if x.get("uitstel")}


def uitstellen(start):
    """Mededelingen over uitstel van het antwoord op Kamervragen: {zaak: [bericht]}, oudste eerst."""
    rec = odata("Document", {"$filter": f"Verwijderd eq false and Soort eq 'Mededeling (uitstel antwoord)' and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Datum,ContentType", "$expand": "Zaak($select=Nummer)", "$orderby": "Datum"}, max_pages=200)
    uit = {}
    for d in rec:
        for z in d.get("Zaak") or []:
            uit.setdefault(z["Nummer"], []).append({
                "id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": (d.get("Datum") or "")[:10],
                "link": f"https://www.tweedekamer.nl/kamerstukken/kamervragen/detail?id={z['Nummer']}&did={d['DocumentNummer']}"})
    return uit


def is_verzoek(onderwerp):
    """Inhoudelijk verzoek van een commissie, geen procedurele brief (config.json, verzoeken)."""
    cfg = CONFIG["verzoeken"]
    uit = regex(cfg["uitsluiten"])
    return bool(regex(cfg["insluiten"]).search(onderwerp)) and not (uit and uit.search(onderwerp))


def verzoek_antwoorden(zaken_, datum):
    """Kamerbrieven die de Kamer aan het verzoek koppelt: zelfde dag of later, geen uitstelbericht."""
    per = {}
    for z in zaken_:
        for g in (z.get("GerelateerdNaar") or []) + (z.get("GerelateerdVanuit") or []):
            gd = (g.get("GestartOp") or "")[:10]
            if not g.get("Verwijderd") and g.get("Soort") == "Brief regering" and gd >= datum and not re.match(r"uitstel\b", g.get("Onderwerp") or "", re.I):
                # zonder documentnummer geeft de Kamer "Pagina niet gevonden"
                did = next((x["DocumentNummer"] for x in g.get("Document") or [] if x.get("Soort") == "Brief regering"), None)
                per[g["Nummer"]] = {"zaak": g["Nummer"], "datum": gd, "onderwerp": g.get("Onderwerp"),
                                    "link": (f"https://www.tweedekamer.nl/kamerstukken/brieven_regering/detail?id={g['Nummer']}&did={did}" if did
                                             else f"https://www.tweedekamer.nl/zoeken?q={g['Nummer']}")}
    return sorted(per.values(), key=lambda x: x["datum"])


def commissieverzoeken(start, sect):
    """Brieven waarin een Kamercommissie een bewindspersoon om een reactie of informatie vraagt."""
    soort = " or ".join(f"Soort eq '{x}'" for x in CONFIG["verzoeken"]["soorten"])
    rel = "$select=Nummer,Soort,Onderwerp,GestartOp,Verwijderd;$expand=Document($filter=Verwijderd eq false;$select=DocumentNummer,Soort)"
    rec = odata("Document", {"$filter": f"Verwijderd eq false and ({soort}) and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Onderwerp,Datum,ContentType", "$orderby": "Datum",
                             "$expand": f"Zaak($select=Nummer,Soort;$expand=ZaakActor($select=ActorNaam,Functie,Relatie),GerelateerdNaar({rel}),GerelateerdVanuit({rel}))"},
                max_pages=200)
    altijd = (CONFIG.get("stukken") or {}).get("altijdMinisteries", {})
    uit, gezien = [], set()
    for d in rec:
        onderwerp = re.sub(r"\s+", " ", d.get("Onderwerp") or "").strip()
        eigen = [z for z in d.get("Zaak") or [] if z.get("Soort") == "Brief commissie"]
        if not eigen or not is_verzoek(onderwerp):
            continue
        actoren = [a for z in eigen for a in z.get("ZaakActor") or []]
        gericht = [a for a in actoren if a.get("Relatie") == "Gericht aan"]
        ministeries = [m for m in dict.fromkeys(ministerie_uit_functie(a.get("Functie")) for a in gericht) if m]
        sectoren = sect.met_ministeries(sect.op_trefwoord(sect.schoon(onderwerp)), ministeries, altijd)
        # een tweede brief bij dezelfde zaak is dezelfde rij
        zaak = eigen[0]["Nummer"]
        if not gericht or not sectoren or zaak in gezien:
            continue
        gezien.add(zaak)
        datum = (d.get("Datum") or "")[:10]
        uit.append({
            "id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": datum,
            "onderwerp": onderwerp, "zaak": zaak,
            "commissie": next((a["ActorNaam"] for a in actoren if a.get("Relatie") == "Voortouwcommissie"), None),
            "gerichtAan": list(dict.fromkeys(a["ActorNaam"] for a in gericht if a.get("ActorNaam"))), "ministeries": ministeries, "sectoren": sectoren,
            "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak}&did={d['DocumentNummer']}",
            "antwoorden": verzoek_antwoorden(eigen, datum),
        })
    return uit[::-1]


MAANDEN_NL = "januari februari maart april mei juni juli augustus september oktober november december".split()
_PP = re.compile(r"^Position paper (?:van )?(?P<org>.+?) (?:t\.?b\.?v\.?|ten behoeve van|voor) (?:het |de )?(?P<rest>.+)$", re.I)
_PP_DATUM = re.compile(r"(\d{1,2}) (" + "|".join(MAANDEN_NL) + r") (\d{4})", re.I)
_PP_SOORTEN = ("Rondetafelgesprek", "Hoorzitting", "Technische briefing", "Gesprek")


def datum_uit_tekst(tekst):
    """Eerste Nederlandse datum in een tekst ("d.d. 11 maart 2026") als "2026-03-11"; anders None."""
    d = _PP_DATUM.search(tekst or "")
    return f"{d.group(3)}-{MAANDEN_NL.index(d.group(2).lower()) + 1:02d}-{int(d.group(1)):02d}" if d else None


def per_dag_van(act_lijst, soorten):
    """Activiteiten van de gegeven soorten (met datum) per dag: {"2026-03-11": [activiteit, ...]}."""
    per_dag = {}
    for a in act_lijst:
        if a.get("Soort") in soorten and a.get("Datum"):
            per_dag.setdefault(a["Datum"][:10], []).append(a)
    return per_dag


def kies_activiteit(kandidaten, tekst, stop=(), nul_ok=False, stop_ook_act=False):
    """De activiteit met de meeste woorden (4+ letters, zonder stopwoorden `stop`) gemeen met de tekst; de eerste bij gelijke stand.
    Minstens twee woorden gemeen (of alle, bij een onderwerp van minder woorden); nul gemeen telt alleen met `nul_ok`.
    `stop_ook_act`: de stopwoorden gaan ook uit het onderwerp van de activiteit. Niets passends: None."""
    wd = lambda t, stoppen: set(re.findall(r"\w{4,}", (t or "").lower())) - (set(stop) if stoppen else set())
    woorden = wd(tekst, True)
    score = [(len(woorden & wd(a.get("Onderwerp"), stop_ook_act)), len(wd(a.get("Onderwerp"), stop_ook_act)), a) for a in kandidaten]
    top = max((n for n, _, _ in score), default=0)
    return next((a for n, k, a in score if n == top and n >= min(2, k) and (n or nul_ok)), None)


def pp_koppel(onderwerp, per_dag):
    """Organisatie en gesprek bij een position paper uit de titel ("Position paper HTM t.b.v. rondetafelgesprek X d.d. 11 maart 2026").
    Het gesprek: een gevolgde activiteit op die dag (rondetafelgesprek, hoorzitting, briefing) met de meeste woorden gemeen; anders None."""
    m = _PP.match(onderwerp)
    dag = datum_uit_tekst(onderwerp)
    if not m or not dag:
        return None, None
    rest = m.group("rest").lower()
    soort = next((sl for w, sl in (("rondetafel", "Rondetafelgesprek"), ("hoorzitting", "Hoorzitting"), ("briefing", "Technische briefing"), ("gesprek", "Gesprek")) if w in rest), None)
    # zelfde soort gesprek, en minstens twee woorden van het onderwerp gemeen (of alle, bij een onderwerp van één woord)
    kand = [a for a in per_dag.get(dag, []) if a.get("Soort") == soort]
    return m.group("org").strip(), kies_activiteit(kand, rest, ("rondetafelgesprek", "hoorzitting", "technische", "briefing", "gesprek", "over", "inzake"))


def pp_afzender(naam):
    """Organisatie en persoon uit de afzender van een position paper: "J. Jansen (TNO)" en "J. Jansen, TNO" worden TNO met J. Jansen;
    een naam met voorletters zonder organisatie is een persoon ("L. de Kroon"); anders is het een organisatie ("FNV Spoor")."""
    m = re.match(r"^(?:dhr\.?|mevr\.?|prof\.?|dr\.?|ir\.?|\s)*(.+?)\s*(?:\((.+)\)|,\s*(.+))$", naam)
    if m and (m.group(2) or m.group(3)):
        return (m.group(2) or m.group(3)).strip(), m.group(1).strip()
    return (None, naam) if re.match(r"^(?:[A-Z]\.\s?)+\s*\S", naam) else (naam, None)


def position_papers(start, act_lijst):
    """Position papers bij de rondetafelgesprekken, hoorzittingen en briefings die de checker volgt (sinds 12 dec 2026)."""
    per_dag = per_dag_van(act_lijst, _PP_SOORTEN)
    rec = odata("Document", {"$filter": f"Verwijderd eq false and Soort eq 'Position paper' and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Onderwerp,Datum,ContentType", "$orderby": "Datum desc,Id",
                             "$expand": "Zaak($select=Nummer)"}, max_pages=40)
    uit, los = [], 0
    for d in rec:
        onderwerp = re.sub(r"\s+", " ", d.get("Onderwerp") or "").strip()
        org, act = pp_koppel(onderwerp, per_dag)
        if not act:
            los += 1
            continue
        zaak = next((z.get("Nummer") for z in d.get("Zaak") or []), None)
        organisatie, persoon = pp_afzender(org)
        uit.append({"id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": (d.get("Datum") or "")[:10],
                    "organisatie": organisatie, "persoon": persoon, "onderwerp": onderwerp, "zaak": zaak, "activiteit": act["Nummer"],
                    "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak}&did={d['DocumentNummer']}" if zaak else None})
    log(f"== {len(uit)} position papers bij gevolgde gesprekken ({los} bij andere)")
    return uit


_VERSLAG_SOORTEN = {"commissiedebat": "Commissiedebat", "wetgevingsoverleg": "Wetgevingsoverleg", "notaoverleg": "Notaoverleg"}
_VERSLAG = re.compile(r"^Verslag van een (commissiedebat|wetgevingsoverleg|notaoverleg), gehouden op (.+?)(?:, over (?P<over>.+))?$", re.I)


def verslag_koppel(onderwerp, per_dag):
    """Dag en activiteit bij een verslag ("Verslag van een commissiedebat, gehouden op 27 november 2025, over X (herdruk)").
    De activiteit: dezelfde dag en soort; zijn het er meer, dan die met de meeste woorden van het onderwerp gemeen (minstens twee); anders None."""
    m = _VERSLAG.match(onderwerp)
    dag = datum_uit_tekst(onderwerp)
    if not m or not dag:
        return None, None
    soort = _VERSLAG_SOORTEN[m.group(1).lower()]
    kand = [a for a in per_dag.get(dag, []) if a.get("Soort") == soort]
    # één kandidaat op die dag en soort volstaat, ook zonder woorden gemeen
    return dag, kand[0] if len(kand) == 1 else kies_activiteit(kand, m.group("over"), ("herdruk",), nul_ok=True, stop_ook_act=True)


def verslagen(start, act_lijst):
    """Officiële verslagen van gevolgde commissiedebatten, wetgevingsoverleggen en notaoverleggen (sinds 12 dec 2026).
    Een herdruk vervangt het eerdere verslag van dezelfde activiteit."""
    per_dag = per_dag_van(act_lijst, _VERSLAG_SOORTEN.values())
    soorten = " or ".join(f"Soort eq 'Verslag van een {s}'" for s in _VERSLAG_SOORTEN)
    rec = odata("Document", {"$filter": f"Verwijderd eq false and ({soorten}) and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Onderwerp,Datum,ContentType", "$orderby": "Datum desc,Id",
                             "$expand": "Zaak($select=Nummer)"}, max_pages=20)
    uit, gezien, los = [], set(), 0
    for d in rec:
        onderwerp = re.sub(r"\s+", " ", d.get("Onderwerp") or "").strip()
        dag, act = verslag_koppel(onderwerp, per_dag)
        if not act:
            los += 1
            continue
        if act["Nummer"] in gezien:  # nieuwste eerst: een herdruk gaat voor
            continue
        gezien.add(act["Nummer"])
        zaak = next((z.get("Nummer") for z in d.get("Zaak") or []), None)
        uit.append({"id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": (d.get("Datum") or "")[:10],
                    "gehouden": dag, "onderwerp": onderwerp, "zaak": zaak, "activiteit": act["Nummer"],
                    "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak}&did={d['DocumentNummer']}" if zaak else None})
    log(f"== {len(uit)} verslagen bij gevolgde debatten en overleggen ({los} bij andere)")
    return uit


def initiatiefnotas(start, act_lijst):
    """Initiatiefnota's van Kamerleden (zaken van de soort Initiatiefnota) met een sector, met indieners, hoofddocument en
    de vergaderingen waar een stuk bij de zaak op de agenda staat (notaoverleg; sinds 12 dec 2026). Selectie als bij stukken."""
    sect = Sectoren(CONFIG, stukken=True)
    rec = odata("Zaak", {"$filter": f"Verwijderd eq false and Soort eq 'Initiatiefnota' and GestartOp ge {start}T00:00:00Z",
                         "$select": "Id,Nummer,Soort,Onderwerp,GestartOp", "$orderby": "GestartOp desc",
                         "$expand": "ZaakActor($filter=Verwijderd eq false;$select=ActorNaam,ActorFractie,Relatie),"
                                    "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
                                    "Document($filter=Verwijderd eq false;$select=Id,DocumentNummer,Soort,Onderwerp,Datum,ContentType)"},
               max_pages=20)
    per_zaak = {}
    for a in act_lijst:
        for ap in a.get("agendapunten") or []:
            for st in ap.get("stukken") or []:
                if st.get("zaak"):
                    per_zaak.setdefault(st["zaak"], {})[a["Nummer"]] = a.get("Datum") or ""
    uit = []
    for z in rec:
        onderwerp = re.sub(r"\s+", " ", z.get("Onderwerp") or "").strip()
        dossiers = [{"nummer": k.get("Nummer"), "toevoeging": k.get("Toevoeging"), "titel": k.get("Titel")} for k in z.get("Kamerstukdossier") or []]
        sectoren = sect.voor(kamerstuk.sleutels(dossiers), sect.schoon(onderwerp))
        if not sectoren:
            continue
        indieners = [{"naam": a["ActorNaam"], "fractie": a.get("ActorFractie")}
                     for r in ("Indiener", "Medeindiener") for a in z.get("ZaakActor") or []
                     if a.get("Relatie") == r and a.get("ActorNaam")]
        doc = next((d for d in z.get("Document") or [] if "initiatiefnota" in (d.get("Soort") or "").lower()), None)
        uit.append({
            "id": z["Nummer"], "datum": (z.get("GestartOp") or "")[:10], "onderwerp": onderwerp, "indieners": indieners,
            "kamerstuk": kamerstuk.label(dossiers[0]) if dossiers else None, "dossiers": dossiers, "sectoren": sectoren,
            "document": {"id": doc["DocumentNummer"], "docId": doc["Id"], "bestand": bestandssoort(doc.get("ContentType")), "datum": (doc.get("Datum") or "")[:10]} if doc else None,
            "activiteiten": [n for n, _ in sorted(per_zaak.get(z["Nummer"], {}).items(), key=lambda t: t[1])],
            "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={z['Nummer']}" + (f"&did={doc['DocumentNummer']}" if doc else ""),
        })
    log(f"== {len(uit)} initiatiefnota's over milieu (van {len(rec)})")
    return uit


_AMVB = re.compile(r"^Besluit van \d{1,2} \w+ \d{4},?\s*(?:houdende |tot )?", re.I)
_AMVB_BESLUIT = re.compile(r"wijziging van (?:het |de )?((?:Besluit|Omgevingsbesluit)\b.*?)(?= en (?:van )?(?:het |de )?(?:Besluit|Omgevingsbesluit)| in verband| vanwege| ter | inzake|,|\(|\[|$)", re.I)


def amvb_delen(titel):
    """Onderwerp en gewijzigd besluit uit de titel van een AMvB in het Staatsblad: "Besluit van 17 november 2026 tot wijziging van het
    Besluit X in verband met Y [KetenID ...]" geeft ("wijziging van het Besluit X in verband met Y", "Besluit X")."""
    onderwerp = _AMVB.sub("", re.sub(r"\s*\[KetenID [^\]]*\]\s*$", "", titel)).strip()
    m = _AMVB_BESLUIT.search(onderwerp)
    return onderwerp, m[1].strip() if m else None


def amvbs(start, sect):
    """AMvB's (Staatsblad, titel begint met "Besluit van") vanaf de startdatum met een trefwoord van een sector in de titel
    (sinds 12 dec 2026). Wetten ("Wet van"), koninklijke besluiten en andere rubrieken tellen niet."""
    uit = []
    for r in sru(f"w.publicatienaam==Staatsblad AND dt.date>={start}"):
        if not r["titel"].startswith("Besluit van"):
            continue
        sectoren = sect.op_trefwoord(sect.schoon(r["titel"]))
        if sectoren:
            onderwerp, besluit = amvb_delen(r["titel"])
            uit.append({"id": r["id"], "datum": r["datum"], "titel": r["titel"], "onderwerp": onderwerp, "besluit": besluit,
                        "sectoren": sectoren, "link": r["url"] or None})
    log(f"== {len(uit)} AMvB's over milieu")
    return sorted(uit, key=lambda x: x["datum"] or "", reverse=True)


_PETITIE_CITAAT = re.compile(r"^[\"'\u2018\u201c](.+?)[\"'\u2019\u201d]\s*(?:(?:namens (?:de |het )?|door )(.+))?$")


def petitie_delen(onderwerp):
    """Titel en organisatie uit het onderwerp van een petitie-aanbieding: "Petitie WISE inzake X" (WISE, X), "Petitie 'X' door Y met Z" (Y, X),
    "Petitie 'X' namens de Y", "Petitie over X door Y". Zonder organisatie in de tekst (of "door een alliantie van ...") is die None."""
    t = re.sub(r"^Petitie\s+", "", re.sub(r"\s+", " ", onderwerp).strip(), flags=re.I)
    if m := _PETITIE_CITAAT.match(t):
        titel, org = m[1], m[2]
    elif m := re.match(r"^over (.+?) (?:door|namens (?:de |het )?)(.+)$", t, re.I):
        titel, org = m[1], m[2]
    elif m := re.match(r"^(.+?) inzake (.+)$", t, re.I):
        org, titel = m[1], m[2]
    else:
        titel, org = re.sub(r"^over ", "", t), None
    org = re.sub(r" met .*$", "", org or "").strip()
    return titel.strip(), None if not org or org.lower().startswith("een ") else org


def petities(start):
    """Petitie-aanbiedingen (activiteiten van soort Petitie) vanaf de startdatum met een trefwoord van een sector in het onderwerp of
    een gevolgde commissie als voortouw (sinds 12 dec 2026)."""
    sect = Sectoren(CONFIG)
    niet = set((CONFIG.get("petities") or {}).get("nietOpCommissie", []))
    rec = odata("Activiteit", {"$filter": f"Verwijderd eq false and Soort eq 'Petitie' and Datum ge {start}T00:00:00Z",
                               "$select": "Nummer,Onderwerp,Datum,Status,Voortouwnaam,Voortouwafkorting", "$orderby": "Datum desc"}, max_pages=20)
    uit = []
    for a in rec:
        onderwerp = re.sub(r"\s+", " ", a.get("Onderwerp") or "").strip()
        # commissies die er alleen voor enkele vergaderingen in staan (BZK, DEF) tellen hier niet: niet al hun petities (15 dec 2026)
        if not (sect.op_trefwoord(sect.schoon(onderwerp)) or (a.get("Voortouwafkorting") in sect.commissies and a.get("Voortouwafkorting") not in niet)):
            continue
        titel, organisatie = petitie_delen(onderwerp)
        uit.append({"id": a["Nummer"], "datum": (a.get("Datum") or "")[:10], "titel": titel, "organisatie": organisatie, "onderwerp": onderwerp,
                    "commissie": a.get("Voortouwnaam"), "status": a.get("Status"), "link": tk_link(a["Nummer"], False)})
    log(f"== {len(uit)} petities over milieu (van {len(rec)})")
    return uit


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


def _act_past(a, rx):
    # alleen het onderwerp: agendapunten van brede debatten maken de selectie te ruim
    return bool(rx.search(a.get("Onderwerp") or ""))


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


def _dossiers(filter_expr, top=60):
    return odata("Kamerstukdossier", {
        "$filter": f"Verwijderd eq false and {filter_expr}", "$select": "Nummer,Toevoeging,Titel",
        "$orderby": "Nummer desc", "$top": str(top)}, max_pages=1)


def _hoofdnaam(titel):
    """'Vaststelling van de begrotingsstaten van het Ministerie van Klimaat en Groene Groei (XXIII) voor het jaar 2027'
    -> 'Klimaat en Groene Groei'; ook fondsen ('het Klimaat- en Energiefonds')."""
    m = re.search(r"(?:begrotingsstaa?t(?:en)?|slotwet(?: van)?) (?:van )?(?:het |de )?(?:Ministerie van )?(.+?)(?: en het [A-Z][\w-]*fonds)?(?: \(| voor het jaar| \d{4}|$)", titel or "")
    naam = (m.group(1) if m else titel or "").strip()
    return naam[:1].upper() + naam[1:]


def begrotingsstukken():
    """Miljoenennota, begrotingen per hoofdstuk (twee jaren), Belastingplan, Voorjaars- en Najaarsnota en de jaarverslagen,
    met per Kamerstukdossier het hoofddocument (memorie van toelichting, nota of jaarverslag)."""
    hoofdstukken = CONFIG.get("kerndocumenten", {}).get("hoofdstukken", [])
    jaar = date.today().year
    gekozen = []  # (soort, jaar, dossier)
    # begrotingen: de twee nieuwste begrotingsjaren die er al zijn
    jaren = [j for j in (jaar + 1, jaar, jaar - 1) if _dossiers(f"startswith(Titel,'Vaststelling van de begrotingssta') and contains(Titel,'voor het jaar {j}')", 1)][:2]
    for j in jaren:
        rec = _dossiers(f"startswith(Titel,'Vaststelling van de begrotingssta') and contains(Titel,'voor het jaar {j}')")
        for d in rec:
            if d.get("Toevoeging") in hoofdstukken:
                gekozen.append(("begroting", j, d))
        if rec:  # Miljoenennota: zelfde nummer, zonder toevoeging
            gekozen += [("miljoenennota", j, d) for d in _dossiers(f"Nummer eq {rec[0]['Nummer']} and Toevoeging eq null", 1)]
    for soort, prefix in (("belastingplan", "contains(Titel,'(Belastingplan 20')"), ("voorjaarsnota", "startswith(Titel,'Voorjaarsnota')"),
                          ("najaarsnota", "startswith(Titel,'Najaarsnota')")):
        for d in _dossiers(prefix, 2):
            m = re.search(r"(20\d\d)", d.get("Titel") or "")
            gekozen.append((soort, int(m.group(1)) if m else None, d))
    for d in _dossiers("startswith(Titel,'Financieel Jaarverslag van het Rijk') or startswith(Titel,'Financieel jaarverslag van het Rijk')", 1):
        m = re.search(r"(20\d\d)", d.get("Titel") or "")
        j = int(m.group(1)) if m else None
        gekozen.append(("jaarverslag-rijk", j, d))
        for h in _dossiers(f"Nummer eq {d['Nummer']} and Toevoeging ne null"):
            if h.get("Toevoeging") in hoofdstukken:
                gekozen.append(("jaarverslag", j, h))

    # hoofddocumenten: één query per Kamerstuknummer (alle toevoegingen samen)
    docs = {}
    for n in sorted({d["Nummer"] for _, _, d in gekozen}):
        for doc in odata("Document", {
                "$filter": f"Verwijderd eq false and Kamerstukdossier/any(k: k/Nummer eq {n}) and Volgnummer le 3",
                "$select": "Id,DocumentNummer,Soort,Onderwerp,Datum,Volgnummer,ContentType",
                "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),Zaak($select=Nummer)"}, max_pages=3):
            for k in doc.get("Kamerstukdossier") or []:
                docs.setdefault((k.get("Nummer"), k.get("Toevoeging")), []).append(doc)

    def hoofddoc(lijst):
        for s in ("Memorie van toelichting", "Jaarverslag"):
            for d in sorted(lijst, key=lambda x: x.get("Volgnummer") or 9):
                if d.get("Soort") == s and not re.match(r"Bijlage", d.get("Onderwerp") or ""):
                    return d
        return next((d for d in sorted(lijst, key=lambda x: x.get("Volgnummer") or 9) if d.get("Soort") not in ("Koninklijke boodschap", "Voorstel van wet")), None)

    uit = []
    for soort, j, d in gekozen:
        lijst = docs.get((d["Nummer"], d.get("Toevoeging")), [])
        hd = hoofddoc(lijst)
        if not hd:
            continue  # dossier bestaat, maar het stuk is nog niet verschenen
        rk = next((x for x in lijst if x.get("Soort") == "Brief Algemene Rekenkamer"), None)
        uit.append({
            "soort": soort, "jaar": j, "hoofdstuk": d.get("Toevoeging"),
            "naam": _hoofdnaam(d.get("Titel")) if soort in ("begroting", "jaarverslag") else None,
            "nummer": d["Nummer"], "titel": (d.get("Titel") or "").strip(),
            "document": hd["DocumentNummer"], "documentSoort": hd.get("Soort"), "datum": (hd.get("Datum") or "")[:10] or None,
            # zaak, docId en bestand: voor de pagina op tweedekamer.nl (kamerstukken/detail?id=<zaak>&did=<D>) en de documentweergave
            "zaak": next((z.get("Nummer") for z in hd.get("Zaak") or [] if z.get("Nummer")), None),
            "docId": hd.get("Id"), "bestand": bestandssoort(hd.get("ContentType")),
            "rekenkamer": rk["DocumentNummer"] if rk else None,
        })
    return uit


_VERVANGT = re.compile(r"ter vervanging van (?:\w+ )?nr\.? ?(\d+)", re.I)


def markeer_vervangen(zaken_lijst):
    """Een amendement 'ter vervanging van nr. 13' maakt nr. 13 in hetzelfde Kamerstuk overbodig: daar komt geen stemming
    meer over, dus uitslag 'vervangen' in plaats van 'in behandeling'. Geeft het aantal terug."""
    per_nr = {(d["nummer"], z.get("volgnummer")): z for z in zaken_lijst if z["soort"] == "Amendement" for d in z["dossiers"]}
    n = 0
    for z in zaken_lijst:
        m = z["soort"] == "Amendement" and _VERVANGT.search(z.get("onderwerp") or "")
        for d in z["dossiers"] if m else []:
            oud = per_nr.get((d["nummer"], int(m.group(1))))
            if oud and oud is not z and oud["uitslag"] == "in behandeling":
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


def schrijf(naam, data, leeg=False, **opties):
    """data/tk/<naam>. Een lege lijst schrijft niets (leeg=False): dan blijft de data van de vorige run staan.
    Geeft het aantal items dat nu in het bestand staat (voor meta.json, ook als de vorige data bleef staan)."""
    pad = OUT / naam
    if data or leeg:
        pad.write_text(json.dumps(data, ensure_ascii=False, indent=1, **opties), encoding="utf-8")
        return len(data)
    try:
        return len(json.loads(pad.read_text(encoding="utf-8")))
    except (FileNotFoundError, json.JSONDecodeError):
        return 0


def voeg_uitstel_toe(stuk_lijst, uitstel):
    """Uitstelberichten ({zaak: [...]}) bij de Kamervragen waar ze bij horen."""
    for x in stuk_lijst:
        if x["soort"] == "Schriftelijke vragen" and uitstel.get(x["zaak"]):
            x["uitstel"] = uitstel[x["zaak"]]


def alleen_gevolgd(stem_data, zaken):
    """Stemmingsdatums alleen van de moties, amendementen en wetsvoorstellen die de checker volgt."""
    gevolgd = {z["nummer"] for z in zaken}
    return {n: d for n, d in stem_data.items() if n in gevolgd} if stem_data else stem_data


PLENAIRE_DELEN = ("Vragenuur", "Stemmingen", "Regeling van werkzaamheden")


def kies_video(debatten, soort, tijd):
    """Adres op Debat Direct van het plenaire onderdeel `soort`: zaal en soort kloppen en de naam is niet de aankondiging voor de
    stemmingen ("Regeling van werkzaamheden (stemmingen)"); bij meer treffers die met de begintijd het dichtst bij `tijd` ("HH:MM", of leeg)."""
    min_ = lambda t: int(t[:2]) * 60 + int(t[3:5])
    kand = [d for d in debatten if d.get("locationId") == "plenaire-zaal" and d.get("debateType") == soort
            and "(stemmingen)" not in (d.get("name") or "").lower()]
    if not kand:
        return None
    d = min(kand, key=lambda d: abs(min_(d["startsAt"][11:16]) - min_(tijd)) if tijd else 0)
    return f"https://debatdirect.tweedekamer.nl/{d['debateDate']}/{d['categoryIds'][0]}/{d['locationId']}/{d['slug']}"


def debatdirect(dag):
    """De debatten van een dag volgens Debat Direct ([] als de dag er niet is of het ophalen mislukt: de run gaat door).
    Alleen de pipeline kan dit lezen: de bron stuurt geen CORS-header."""
    try:
        data = bron.get(f"https://cdn.debatdirect.tweedekamer.nl/api/agenda/{dag}", accept="application/json", timeout=20, pogingen=2, geen=(403, 404))
        return json.loads(data).get("debates") or [] if data else []
    except Exception as e:
        log(f"    Debat Direct {dag}: {e}")
        return []


def plenaire_dinsdagen(start, oud):
    """Elke dinsdag in de plenaire zaal: vragenuur, stemmingen en regeling van werkzaamheden (Tobias, 15 dec 2026), nieuwste dag eerst.
    Per onderdeel `aantal` (zaken, moties en amendementen, of punten), bij de regeling de `punten`, en `video` op Debat Direct.
    Debat Direct alleen voor dagen vanaf gisteren en voor oudere dagen zonder video in `oud` (data van de vorige run); anders komt de video uit `oud`."""
    rec = odata("Activiteit", {
        "$filter": "Verwijderd eq false and (" + " or ".join(f"Soort eq '{x}'" for x in PLENAIRE_DELEN)
                   + f") and (Status eq 'Gepland' or Status eq 'Uitgevoerd') and Datum ge {start}T00:00:00Z",
        "$select": "Nummer,Soort,Datum,Eindtijd,Status",
        "$expand": "Agendapunt($filter=Verwijderd eq false;$select=Volgorde,Onderwerp,Noot;$expand=Zaak($select=Nummer,Soort))",
        "$orderby": "Datum"})
    gisteren = (datetime.now(ZoneInfo("Europe/Amsterdam")).date() - timedelta(days=1)).isoformat()
    vorig = {d["datum"]: {x["nummer"]: x.get("video") for x in d["delen"]} for d in oud or []}
    dagen = {}
    for a in rec:
        dag = (a.get("Datum") or "")[:10]
        if dag and date.fromisoformat(dag).weekday() == 1:  # dinsdag
            dagen.setdefault(dag, []).append(a)
    uit = []
    for dag in sorted(dagen, reverse=True):
        eerder = vorig.get(dag, {})
        debatten = debatdirect(dag) if dag >= gisteren or not any(eerder.values()) else []
        delen = []
        for a in sorted(dagen[dag], key=lambda a: a["Datum"]):
            punten = sorted(a.get("Agendapunt") or [], key=lambda x: x.get("Volgorde") or 0)
            zaken = [z for p in punten for z in p.get("Zaak") or []]
            if a["Soort"] == "Stemmingen":
                aantal = len({z["Nummer"] for z in zaken if z.get("Soort") in ("Motie", "Amendement")})
            elif a["Soort"] == "Vragenuur":
                aantal = len({z["Nummer"] for z in zaken})
            else:
                aantal = len(punten)
            tijd = a["Datum"][11:16]  # Nederlandse tijd; 00:00 en 23:59 zijn geen tijden
            eind = (a.get("Eindtijd") or "")[11:16]
            tijd, eind = ("" if t in ("00:00", "23:59") else t for t in (tijd, eind))
            delen.append({"soort": a["Soort"], "nummer": a["Nummer"], "tijd": tijd, "eind": eind, "status": a["Status"], "aantal": aantal,
                          "punten": [{"volgorde": p.get("Volgorde"), "onderwerp": p.get("Onderwerp"), "noot": noot_tekst(p.get("Noot")),
                                      "zaken": [z["Nummer"] for z in p.get("Zaak") or []]} for p in punten] if a["Soort"] == PLENAIRE_DELEN[2] else [],
                          "video": kies_video(debatten, a["Soort"], tijd) or eerder.get(a["Nummer"])})
        uit.append({"datum": dag, "delen": delen})
    return uit


def alleen_begrotingen():
    lijst = begrotingsstukken()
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
            rec = [a for a in rec if _act_past(a, rx)]
        for a in rec:
            a["sectoren"] = [code]
            met_sector(alle_act, a, code, sleutel="Id")
        log(f"  {len(rec)} activiteiten")

    log(f"== Sector {s['naam']}")
    for d in s["kamerstukdossiers"]:  # 1. zaken per kamerstukdossier
        log(f"  dossier {kamerstuk.label(d)} ({d['label']})")
        stap(f"dossier {d['nummer']}", dossier, d)
    for term in s["zoektermen"]:  # 2. zaken op zoekterm
        log(f"  zoekterm '{term}'")
        stap(f"zoekterm {term}", zoekterm, term)
    stap(f"activiteiten {code}", acts)  # 3. activiteiten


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
    stuk_lijst = stap("stukken", stukken, start, anders=[])
    log(f"== {len(stuk_lijst)} stukken (brieven, vragen, antwoorden)")
    uitstel = stap("uitstel Kamervragen", uitstellen, start)
    if uitstel is None:
        uitstel = oude_uitstellen()
    voeg_uitstel_toe(stuk_lijst, uitstel)
    # 5b. commissieverzoeken (in de tabel Kamervragen); 6. toezeggingen; 6b. stemmingsdatum; 6c. begrotingsstukken
    verzoek_lijst = stap("commissieverzoeken", commissieverzoeken, start, sect, anders=[])
    tz_lijst = stap("toezeggingen", toezeggingen, start, {a.get("Nummer") for a in alle_act.values()}, anders=[])
    stem_data = stap("stemmingen", stemmingen, start)
    begr = stap("begrotingen", begrotingsstukken, anders=[])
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
    n = {"aantalZaken": schrijf("zaken.json", zaken_lijst, leeg=True), "aantalActiviteiten": schrijf("activiteiten.json", act_lijst)}
    if not act_lijst:
        log("Geen activiteiten opgehaald: bestaande activiteiten.json blijft staan.")

    # 9. Eerste Kamer: brieven en verslagen bij de stukken, Eerste Kamer-fase bij de wetsvoorstellen
    wet_nrs = {str(d["nummer"]) for z in zaken_lijst if kamerstuk.is_wet(z["soort"]) for d in z["dossiers"]}
    aangenomen = {str(d["nummer"]) for z in zaken_lijst if kamerstuk.is_wet(z["soort"]) and z.get("uitslag") == "aangenomen" for d in z["dossiers"]}
    ek_stukken, ek_wet = stap("Eerste Kamer", eerste_kamer, start, wet_nrs, aangenomen, sect, CONFIG, anders=([], {}))
    if stuk_lijst:  # zonder Kamerbrieven blijft stukken.json van de vorige run staan, met de Eerste Kamer-stukken van toen
        stuk_lijst = sorted(stuk_lijst + ek_stukken, key=lambda x: x["datum"] or "", reverse=True)
        stap("rapporten", rapporten_uit_inhoud, stuk_lijst)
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
    teksten_telling = stap("teksten", teksten.bijwerken, zaken_lijst)
    n["aantalToezeggingen"] = schrijf("toezeggingen.json", tz_lijst)
    # 12. position papers bij gevolgde rondetafelgesprekken (Inbreng; data/tk/positionpapers.json)
    n["aantalPositionPapers"] = schrijf("positionpapers.json", stap("position papers", position_papers, start, act_lijst, anders=[]))
    # 13. verslagen van commissiedebatten, wetgevingsoverleggen en notaoverleggen (data/tk/verslagen.json)
    n["aantalVerslagen"] = schrijf("verslagen.json", stap("verslagen", verslagen, start, act_lijst, anders=[]))
    # 14. initiatiefnota's (data/tk/initiatiefnotas.json; zonder items blijft het bestand weg of staan zoals het was)
    n["aantalInitiatiefnotas"] = schrijf("initiatiefnotas.json", stap("initiatiefnota's", initiatiefnotas, start, act_lijst, anders=[]))
    # 15. AMvB's uit het Staatsblad (data/tk/amvbs.json)
    n["aantalAmvbs"] = schrijf("amvbs.json", stap("AMvB's", amvbs, start, sect, anders=[]))
    # 16. petitie-aanbiedingen (data/tk/petities.json)
    n["aantalPetities"] = schrijf("petities.json", stap("petities", petities, start, anders=[]))
    # 17. de dinsdagen in de plenaire zaal (data/tk/plenair.json); oud: de video's van de vorige run
    try:
        oud_plenair = json.loads((OUT / "plenair.json").read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        oud_plenair = []
    schrijf("plenair.json", stap("plenair", plenaire_dinsdagen, start, oud_plenair, anders=[]))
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
    rapporten_uit_inhoud(lijst)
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
