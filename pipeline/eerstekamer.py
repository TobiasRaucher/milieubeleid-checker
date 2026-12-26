"""Stukken van de Eerste Kamer en de Staatsblad-publicatie van een wet, uit de SRU-zoekdienst van officielebekendmakingen.nl
(de Eerste Kamer heeft geen OData zoals de Tweede Kamer). Zie agent_docs/pipeline/raad-van-state-eerste-kamer.md, "Eerste Kamer". Gebruikt door fetch_tk.py."""
import re
import urllib.parse
import xml.etree.ElementTree as ET

import bron
from selectie import regex

SRU = "https://repository.overheid.nl/sru"
SRU_NS = {"sru": "http://docs.oasis-open.org/ns/search-ws/sruResponse", "dcterms": "http://purl.org/dc/terms/",
          "ow": "http://standaarden.overheid.nl/wetgeving/", "gzd": "http://standaarden.overheid.nl/sru"}
EK = 'dt.creator="Eerste Kamer der Staten-Generaal"'
# ministerie uit de titel van een Eerste Kamer-stuk ("... met de minister van KGG ..."); de SRU-gegevens noemen het niet
EK_MINISTERIES = {"KGG": "Klimaat en Groene Groei", "IenW": "Infrastructuur en Waterstaat", "LVVN": "Landbouw, Visserij, Voedselzekerheid en Natuur",
                  "VRO": "Volkshuisvesting en Ruimtelijke Ordening", "BZK": "Binnenlandse Zaken en Koninkrijksrelaties", "EZ": "Economische Zaken",
                  "I&W": "Infrastructuur en Waterstaat", "Financiën": "Financiën", "JenV": "Justitie en Veiligheid",
                  "VWS": "Volksgezondheid, Welzijn en Sport", "BZ": "Buitenlandse Zaken"}


def sru(query):
    """Alle records van een zoekvraag op repository.overheid.nl (1000 per pagina), als platte dicts."""
    uit, start = [], 1
    while True:
        url = SRU + "?" + urllib.parse.urlencode({"operation": "searchRetrieve", "version": "2.0", "maximumRecords": 1000,
                                                  "startRecord": start, "query": "c.product-area==officielepublicaties AND " + query})
        root = ET.fromstring(bron.get(url))
        for rec in root.iterfind(".//sru:record", SRU_NS):
            g = lambda pad: re.sub(r"\s+", " ", rec.findtext(pad, "", SRU_NS)).strip()
            uit.append({"id": g(".//dcterms:identifier"), "titel": g(".//dcterms:title"), "datum": g(".//dcterms:date")[:10] or None,
                        "documenttitel": g(".//ow:documenttitel"), "dossiertitel": g(".//ow:dossiertitel"),
                        "dossier": g(".//ow:dossiernummer"), "behandeld": g(".//ow:behandeldDossier"), "ondernummer": g(".//ow:ondernummer"),
                        "soort": g(".//ow:subrubriek"), "url": g(".//gzd:preferredUrl")})
        volgende = root.findtext("sru:nextRecordPosition", "", SRU_NS)
        if not volgende:
            return uit
        start = int(volgende)


def ek_uniek(records):
    """Alleen Kamerstukken (geen bijlagen), één per Kamerstuk en ondernummer (de nieuwste versie)."""
    per = {}
    for r in sorted(records, key=lambda r: r["datum"] or ""):
        if r["id"].startswith("kst-") and r["dossier"]:
            per[(r["dossier"], r["ondernummer"] or r["id"])] = r
    return list(per.values())


def eerste_kamer(start, wet_nrs, aangenomen, sect, config):
    """Stukken van de Eerste Kamer. Geeft (stukken, perWet) terug:
    - stukken: brieven en verslagen (bv. schriftelijk overleg) vanaf de startdatum in een gevolgd Kamerstukdossier of met een
      trefwoord in de titel, niet bij een wetsvoorstel; in de vorm van stukken.json (soort Brief regering, kamer Eerste Kamer);
    - perWet: per door de Tweede Kamer aangenomen wetsvoorstel de Eerste Kamer-stukken (A, B, C, ...) en de Staatsblad-publicatie."""
    ds = {str(x) for s in config["sectoren"].values() if s.get("actief") for x in s.get("stukDossiers", [])}
    ds |= set().union(*sect.dossiers.values())
    uit = regex(config["stukken"].get("uitsluiten", []))
    stukken = []
    for r in ek_uniek(sru(f'w.publicatienaam==Kamerstuk AND {EK} AND dt.date>={start}')):
        if r["dossier"] in wet_nrs or r["soort"] in ("Motie", "Voorstel van wet") or (uit and uit.search(r["documenttitel"])):
            continue
        sectoren = sect.op_dossier({r["dossier"]}) or sect.op_trefwoord(sect.schoon(r["titel"]))
        if r["dossier"] in ds and not sectoren:
            sectoren = [c for c, s in config["sectoren"].items() if r["dossier"] in {str(x) for x in s.get("stukDossiers", [])}]
        if not sectoren:
            continue
        m = re.search(r"\bvan (" + "|".join(map(re.escape, EK_MINISTERIES)) + r")\b", r["documenttitel"])
        stukken.append({"id": r["id"], "kamer": "Eerste Kamer", "soort": "Brief regering", "ekSoort": r["soort"] or None, "datum": r["datum"],
                        "titel": None, "onderwerp": r["documenttitel"] or r["titel"], "zaak": None,
                        "ministerie": EK_MINISTERIES[m[1]] if m else None, "ondertekenaar": None, "functie": None,
                        "kamerstuk": f'{r["dossier"]}-{r["ondernummer"]}' if r["ondernummer"] else r["dossier"],
                        "dossiers": [{"nummer": r["dossier"], "toevoeging": None, "titel": r["dossiertitel"] or None}],
                        "sectoren": sectoren, "link": r["url"]})
    # shortcut: twee zoekvragen per aangenomen wetsvoorstel (nu ~90); bij veel meer: alleen die zonder Staatsblad opnieuw vragen
    per_wet = {}
    for nr in sorted(aangenomen):
        lijst = [{"volgnummer": r["ondernummer"], "soort": r["soort"] or None, "titel": r["documenttitel"] or r["soort"] or "Kamerstuk",
                  "datum": r["datum"], "link": r["url"], "kamer": "Eerste Kamer"}
                 for r in ek_uniek(sru(f"w.dossiernummer=={nr} AND {EK}")) if r["soort"] != "Motie"]
        stb = [r for r in sru(f"w.publicatienaam==Staatsblad AND w.behandeldDossier=={nr}") if r["url"]]
        lijst += [{"volgnummer": None, "soort": "Staatsblad", "titel": r["titel"], "datum": r["datum"], "link": r["url"], "kamer": "Staatsblad"}
                  for r in sorted(stb, key=lambda r: r["datum"] or "")[:1]]
        if lijst:
            per_wet[nr] = sorted(lijst, key=lambda x: x["datum"] or "")
    return stukken, per_wet
