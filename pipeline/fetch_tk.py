#!/usr/bin/env python3
"""
Haalt gestructureerde data op uit de open data van de Tweede Kamer (OData API)
en schrijft compacte JSON-bestanden naar data/tk/.

- Geen AI nodig, geen API-sleutel nodig.
- Wordt gedraaid door de GitHub Action (.github/workflows/update.yml),
  of lokaal:  python3 pipeline/fetch_tk.py

Wat er wordt opgehaald en waarom: pipeline/CLAUDE.md. In het kort, per actieve sector in pipeline/config.json:
  * zaken (wetsvoorstellen, moties, amendementen) uit vaste dossiers, op zoekterm, op trefwoord, bij een gevolgd
    wetsvoorstel of een gevolgde vergadering (zaken.py); daarna gaat eruit wat in data/niet-relevant.json staat
  * activiteiten van de gevolgde commissies, procedurevergaderingen, stemmingen en toezeggingen (activiteiten.py)
  * stukken van ministeries en begrotingsstukken (pipeline/stukken.py), Eerste Kamer (eerstekamer.py),
    andere documentsoorten (documenten.py), teksten van moties en amendementen (teksten.py)

Dit bestand heeft de volgorde van de stappen; wat er gebeurt als een stap mislukt, staat in uitvoer.py.
Eén stap opnieuw: python3 pipeline/fetch_tk.py --begrotingen | --teksten | --rapporten | --toezeggingen | --europa

Documentatie API: https://opendata.tweedekamer.nl
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import bron
import europa
import kalender
import kamerleden
import kamerstuk
import raadvanstate
import stukken
import teksten
import uitvoer
import volledig
import woo
from activiteiten import activiteiten, besluiten_bij_stukken, inbreng_bij_wetten, procedurevergaderingen, stemmingen, toezeggingen
from bron import log
from documenten import amvbs, initiatiefnotas, petities, plenaire_dinsdagen, position_papers, verslagen, videos
from eerstekamer import eerste_kamer
from selectie import CONFIG, Sectoren, regex
from stukken import vraag_of_antwoord
from uitvoer import FOUTEN, bewaar, schrijf, stap, vorige, vul_aan, vul_veld
from zaken import breed_zoeken, ingediend_bij, markeer_vervangen, met_sector, normaliseer_zaak, vervolg, wet_debatten, wetstukken, wetsvoorstellen, zaken

ROOT = Path(__file__).resolve().parent.parent


def relevantiepoort(alle_zaken, stuk_lijst, verzoek_lijst, weg):
    """Items die niet over milieubeleid gaan (weg: sleutels uit data/niet-relevant.json) gaan eruit.
    Een Kamervraag en haar antwoord gaan samen, en een motie met de gewijzigde versie."""
    zaken_uit = {i: z for i, z in alle_zaken.items() if not {f"zaak:{z['nummer']}", f"zaak:{z.get('vervangt')}"} & weg}
    weg_zaken = {s["zaak"] for s in stuk_lijst if f"stuk:{s['id']}" in weg and s.get("zaak") and vraag_of_antwoord(s["soort"])}
    stukken_uit = [s for s in stuk_lijst if f"stuk:{s['id']}" not in weg and s.get("zaak") not in weg_zaken]
    verzoeken_uit = [v for v in verzoek_lijst if f"verzoek:{v['id']}" not in weg]
    telling = {"zaken": len(alle_zaken) - len(zaken_uit), "stukken": len(stuk_lijst) - len(stukken_uit), "verzoeken": len(verzoek_lijst) - len(verzoeken_uit)}
    log(f"== niet relevant: {telling}")
    return zaken_uit, stukken_uit, verzoeken_uit, telling


def alleen_gevolgd(stem_data, zaken):
    """Stemmingsdatums alleen van de moties, amendementen en wetsvoorstellen die de checker volgt."""
    gevolgd = {z["nummer"] for z in zaken}
    return {n: d for n, d in stem_data.items() if n in gevolgd}


def alleen_begrotingen():
    lijst = stukken.begrotingsstukken()
    schrijf("begrotingen.json", lijst, leeg=True)
    log(f"Klaar: {len(lijst)} begrotingsstukken")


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
    for d in s["kamerstukdossiers"]:  # 1. zaken per kamerstukdossier
        log(f"  dossier {kamerstuk.label(d)} ({d['label']})")
        stap(f"dossier {d['nummer']}", dossier, d)
    for term in s["zoektermen"]:  # 2. zaken op zoekterm
        log(f"  zoekterm '{term}'")
        stap(f"zoekterm {term}", zoekterm, term)
    stap(f"activiteiten {code}", acts)  # 3. activiteiten


def is_ek(x):
    """Komt dit stuk uit eerste_kamer() (Eerste Kamer of Staatsblad)?"""
    return x.get("kamer") in ("Eerste Kamer", "Staatsblad")


def wetstukken_vorig(ek):
    """{Kamerstuknummer: stukken} van de vorige run: alleen die van de Eerste Kamer en het Staatsblad (ek) of alleen de andere."""
    return {nr: deel for nr, lijst in dict(vorige("wetstukken.json")).items() if (deel := [x for x in lijst if is_ek(x) == ek])}


def schrijf_transcripten(start, act_lijst):
    t = stap("transcripten", volledig.debatten, start, act_lijst, vorige("transcripten.json"), vorig=lambda: dict(vorige("transcripten.json")))
    schrijf("transcripten.json", t)
    return t.get("debatten") or {}


def main():
    start = CONFIG["startdatum"]
    alle_zaken, alle_act = {}, {}
    sect = Sectoren(CONFIG)
    # de eerste goede run van de dag haalt alles op, de andere van de lange lijsten alleen wat er is gewijzigd (bron.wijzigingen)
    vandaag, volledig_op = datetime.now(ZoneInfo("Europe/Amsterdam")).date().isoformat(), dict(vorige("meta.json")).get("volledigOp")
    bron.VOLLEDIG = volledig_op != vandaag
    log("== volledige run" if bron.VOLLEDIG else "== alleen wijzigingen")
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
    if FOUTEN and not alle_zaken and not alle_act:
        log("Niets opgehaald en wel fouten: bestaande data blijft staan.")
        schrijf("meta.json", {"laatstePoging": datetime.now(timezone.utc).isoformat(timespec="seconds"), "status": "mislukt", "fouten": FOUTEN})
        sys.exit(1)
    if FOUTEN:  # stap 1 tot en met 4 vullen samen deze twee verzamelingen
        vul_aan(alle_zaken, "zaken.json", "id")
        vul_aan(alle_act, "activiteiten.json", "Id")

    # 5. stukken van ministeries (die van de Eerste Kamer komen er bij stap 9 bij); uitstelberichten bij Kamervragen
    stuk_lijst = stap("stukken", stukken.stukken, start, vorig=lambda: [x for x in vorige("stukken.json") if not is_ek(x)])
    log(f"== {len(stuk_lijst)} stukken (brieven, vragen, antwoorden)")
    stukken.voeg_uitstel_toe(stuk_lijst, stap("uitstel Kamervragen", stukken.uitstellen, start,
                                              vorig=lambda: {x["zaak"]: x["uitstel"] for x in vorige("stukken.json") if x.get("uitstel")}))
    # 5b. commissieverzoeken (in de tabel Kamervragen); 6. toezeggingen; 6b. stemmingsdatum; 6c. begrotingsstukken
    verzoek_lijst = stap("commissieverzoeken", stukken.commissieverzoeken, start, sect, vorig=lambda: vorige("verzoeken.json"))
    tz_lijst = stap("toezeggingen", toezeggingen, start, {a.get("Nummer") for a in alle_act.values()}, vorig=lambda: vorige("toezeggingen.json"))
    stem_data = stap("stemmingen", stemmingen, start, vorig=lambda: dict(vorige("stemmingen.json")))
    begr = stap("begrotingen", stukken.begrotingsstukken, vorig=lambda: vorige("begrotingen.json"))
    log(f"== {len(verzoek_lijst)} commissieverzoeken, {len(tz_lijst)} toezeggingen, "
        f"stemmingsdatum voor {len(stem_data)} zaken, {len(begr)} begrotingsstukken")

    # 7. wat met de hand als niet relevant is beoordeeld, gaat eruit; ontbreekt het bestand, dan staat dat in meta.fouten (alarm)
    weg = stap("niet relevant", lambda: set(json.loads((ROOT / "data" / "niet-relevant.json").read_text(encoding="utf-8"))["sleutels"]), vorig=set)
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

    def procedure_vorig():
        vul_aan(alle_act, "activiteiten.json", "Id")
        vul_veld(stuk_lijst, "stukken.json", "id", "besluiten")
    stap("procedurevergaderingen", procedure, vorig=procedure_vorig)

    zaken_lijst = sorted(alle_zaken.values(), key=lambda z: z["gestartOp"] or "", reverse=True)
    log(f"== {markeer_vervangen(zaken_lijst)} moties en amendementen vervangen door een gewijzigde versie")
    stap("debatten bij wetsvoorstellen", wet_debatten, zaken_lijst, vorig=lambda: vul_veld(zaken_lijst, "zaken.json", "id", "debatten"))
    stap("ingediend bij", ingediend_bij, zaken_lijst, vorig=lambda: vul_veld(zaken_lijst, "zaken.json", "id", "ingediendBij"))
    stap("vervolg op moties", vervolg, zaken_lijst, vorig=lambda: vul_veld(zaken_lijst, "zaken.json", "id", "vervolg"))
    act_lijst = sorted((a for a in alle_act.values() if f"debat:{a.get('Nummer')}" not in weg), key=lambda a: a.get("Datum") or "", reverse=True)
    stap("video's", videos, act_lijst, vorige("activiteiten.json"), vorig=lambda: vul_veld(act_lijst, "activiteiten.json", "Id", "video"))
    n = {"aantalZaken": schrijf("zaken.json", zaken_lijst), "aantalActiviteiten": schrijf("activiteiten.json", act_lijst)}

    # 9. Eerste Kamer: brieven en verslagen bij de stukken, Eerste Kamer-fase bij de wetsvoorstellen
    wet_nrs = {str(d["nummer"]) for z in zaken_lijst if kamerstuk.is_wet(z["soort"]) for d in z["dossiers"]}
    aangenomen = {str(d["nummer"]) for z in zaken_lijst if kamerstuk.is_wet(z["soort"]) and z.get("uitslag") == "aangenomen" for d in z["dossiers"]}
    ek_stukken, ek_wet = stap("Eerste Kamer", eerste_kamer, start, wet_nrs, aangenomen, sect, CONFIG,
                               vorig=lambda: ([x for x in vorige("stukken.json") if is_ek(x)], wetstukken_vorig(True)))
    stuk_lijst = sorted(stuk_lijst + ek_stukken, key=lambda x: x["datum"] or "", reverse=True)
    stap("rapporten", stukken.rapporten_uit_inhoud, stuk_lijst, uitvoer.OUT / "rapportcheck.json")
    # 9b. de volledige tekst van Kamervragen, antwoorden en brieven (data/tk/volledig/; daarna pipeline/woorden.js voor het zoeken)
    met_tekst = stap("volledige teksten", volledig.stukken, stuk_lijst, vorig=lambda: vul_veld(stuk_lijst, "stukken.json", "id", "volledig"))
    log(f"== Eerste Kamer: {len(ek_stukken)} stukken, {len(ek_wet)} wetsvoorstellen met Eerste Kamer-stukken")
    n["aantalStukken"] = schrijf("stukken.json", stuk_lijst)
    n["aantalVerzoeken"] = schrijf("verzoeken.json", verzoek_lijst)
    schrijf("stemmingen.json", stem_data, sort_keys=True)
    schrijf("begrotingen.json", begr)

    # 10. Kamerstukken per gevolgd wetsvoorstel (Wetgeving, uitgeklapte rij), met de Eerste Kamer-stukken achteraan
    ws = stap("wetstukken", wetstukken, wet_nrs, vorig=lambda: wetstukken_vorig(False))
    stap("adviezen Raad van State", raadvanstate.bij_wetten, ws, wetstukken_vorig(False))
    for nr, lijst in ek_wet.items():
        ws.setdefault(nr, []).extend(lijst)
    schrijf("wetstukken.json", ws)
    log(f"== Kamerstukken voor {len(ws)} wetsvoorstellen")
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
    amvb_lijst = stap("AMvB's", amvbs, start, sect, vorig=lambda: vorige("amvbs.json"))
    stap("adviezen bij AMvB's", raadvanstate.bij_amvbs, amvb_lijst, start, uitvoer.OUT / "adviescheck.json",
         vorig=lambda: vul_veld(amvb_lijst, "amvbs.json", "id", "advies"))
    n["aantalAmvbs"] = schrijf("amvbs.json", amvb_lijst)
    # 15b. internetconsultaties en ontwerpen van wetten en AMvB's (data/tk/kalender.json; kalendercheck.json onthoudt de gelezen fiches)
    n["aantalKalender"] = bewaar("kalender.json", "Wetgevingskalender", kalender.kalender, zaken_lijst, ws, stuk_lijst,
                                 {w for a in dict(vorige("adviescheck.json")).values() for w in a["nummers"]}, sect, weg, uitvoer.OUT / "kalendercheck.json")
    # 16. petitie-aanbiedingen (data/tk/petities.json)
    n["aantalPetities"] = bewaar("petities.json", "petities", petities, start)
    # 17. de dinsdagen in de plenaire zaal (data/tk/plenair.json); oud: de video's van de vorige run
    bewaar("plenair.json", "plenair", plenaire_dinsdagen, start, vorige("plenair.json"))
    # 18. voorstellen die de EU-wetten op de site wijzigen (data/tk/europa.json), één keer per dag
    bewaar("europa.json", "EUR-Lex", europa.europa, vorige("europa.json"))
    # 18b. Woo-besluiten van ministeries (data/tk/woo.json), één keer per dag
    n["aantalWoo"] = bewaar("woo.json", "Woo-besluiten", woo.woo, start, sect, weg, vorige("woo.json"))
    # 18c. de leden van de Tweede Kamer met fracties en commissies (data/tk/kamerleden.json), één keer per dag
    n["aantalKamerleden"] = bewaar("kamerleden.json", "Kamerleden", kamerleden.kamerleden, start, vorige("kamerleden.json"))
    # 19. transcripten van debatten (transcripten.json en data/tk/volledig/); wat niet meer op de site staat gaat weg
    n["aantalTranscripten"] = len(schrijf_transcripten(start, act_lijst))
    if met_tekst is not None and not FOUTEN:
        volledig.ruim_op(met_tekst | {a["Nummer"] for a in act_lijst})
    FOUTEN.extend(f"afgekapt na {p} pagina's, er is meer: {v}" for v, p in bron.AFGEKAPT)
    # aantallen: wat nu in de bestanden staat; een mislukte stap laat de vorige data staan en staat in fouten
    schrijf("meta.json", {
        "bijgewerkt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "status": "ok" if not FOUTEN else "gedeeltelijk",
        "volledigOp": volledig_op if FOUTEN else vandaag,
        **n,
        "uitgesloten": uitgesloten,
        "teksten": teksten_telling,
        "fouten": FOUTEN,
        "bron": "Tweede Kamer open data (gegevensmagazijn.tweedekamer.nl); Eerste Kamer en Staatsblad via officielebekendmakingen.nl; ontwerpen via de Wetgevingskalender en internetconsultatie.nl; Woo-besluiten via open.overheid.nl; voorstellen voor EU-wetten via EUR-Lex",
    })
    log(f"Klaar: {len(zaken_lijst)} zaken, {len(act_lijst)} activiteiten, {len(FOUTEN)} fouten")


def alleen_toezeggingen():
    acts = json.loads((uitvoer.OUT / "activiteiten.json").read_text(encoding="utf-8"))
    tz = toezeggingen(CONFIG["startdatum"], {a.get("Nummer") for a in acts})
    schrijf("toezeggingen.json", tz, leeg=True)
    meta = json.loads((uitvoer.OUT / "meta.json").read_text(encoding="utf-8"))
    meta["aantalToezeggingen"] = len(tz)
    schrijf("meta.json", meta)
    log(f"Klaar: {len(tz)} toezeggingen")


def alleen_europa():
    print(bewaar("europa.json", "EUR-Lex", europa.europa, dict(vorige("europa.json"), opgehaald="")), "velden,", len(FOUTEN), "fouten")


def alleen_rapporten():
    lijst = json.loads((uitvoer.OUT / "stukken.json").read_text(encoding="utf-8"))
    stukken.rapporten_uit_inhoud(lijst, uitvoer.OUT / "rapportcheck.json")
    schrijf("stukken.json", lijst, leeg=True)


if __name__ == "__main__":
    if "--europa" in sys.argv:
        alleen_europa()
    elif "--toezeggingen" in sys.argv:
        alleen_toezeggingen()
    elif "--rapporten" in sys.argv:
        alleen_rapporten()
    elif "--begrotingen" in sys.argv:
        alleen_begrotingen()
    elif "--teksten" in sys.argv:
        teksten.bijwerken(json.loads((uitvoer.OUT / "zaken.json").read_text(encoding="utf-8")))
    else:
        main()
