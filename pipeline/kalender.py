"""Wat er gebeurt voordat een voorstel bij de Tweede Kamer ligt (agent_docs/pipeline/kalender.md, "Wetgevingskalender"): internetconsultaties bij
wetsvoorstellen, en wetten, AMvB's en ministeriële regelingen die het kabinet nog voorbereidt. Uit de open data van de Wetgevingskalender (CC-0, via SRU) en de
twee lijsten met open consultaties van internetconsultatie.nl. Gebruikt door fetch_tk.py."""
import json
import re
import urllib.parse
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import bron
import uitvoer
from eerstekamer import EK_MINISTERIES, sru
from raadvanstate import WNR, kaal, keten
from selectie import CONFIG, regex

SRU = "https://zoekservice.overheid.nl/sru/Search"
RSS = "https://www.internetconsultatie.nl/rss/feed"
OPEN = "https://www.internetconsultatie.nl/rest/openconsultaties/"  # dezelfde consultaties, met datums en ministerie, maar met een korte titel
MINISTERIES = {**EK_MINISTERIES, "EZK": "Economische Zaken en Klimaat", "Fin": "Financiën", "SZW": "Sociale Zaken en Werkgelegenheid",
               "OCW": "Onderwijs, Cultuur en Wetenschap", "BuZa": "Buitenlandse Zaken"}
VANAF = "2019-01-01"  # zoals wetgeving.startdatum: oudere fiches horen bij geen gevolgd wetsvoorstel
LANG = 150  # een langere titel van internetconsultatie.nl ("Wijziging van Boek 5 en Boek 7 van ...") maakt plaats voor de korte
STIL_DAGEN = 730  # een ontwerp zonder nieuwe mijlpaal in twee jaar ligt stil: niet tonen
BEZIG = ("Voorbereiding", "Raad van State")
# mijlpalen uit het fiche die de site gebruikt; de andere tellen alleen als laatste datum
STAPPEN = {"Internetconsultatie (start)": "start", "Internetconsultatie (eind)": "eind", "Ministerraad akkoord": "ministerraad",
           "Adviesaanvraag aanhangig bij Raad van State": "bijRvS", "Advies Raad van State uitgebracht": "advies",
           "Voorhang Eerste en Tweede Kamer (start)": "voorhang"}
KLAAR = re.compile(r"ingediend bij Tweede Kamer|Bekendmaking|Inwerkingtreding", re.I)


# woorden die in de titel van bijna elk besluit staan en dus niets zeggen over welk besluit het is
_GEWOON = set("""besluit besluiten ontwerpbesluit wijzigingsbesluit implementatiebesluit uitvoeringsbesluit verzamelbesluit wijziging wijzigen wijzigingen verband
houdende regels nadere vaststelling tijdstip inwerkingtreding implementatie uitvoering richtlijn verordening europees europese parlement europa betreffende
bepaalde enkele andere enige tijdelijke technische voorhang ontwerp brief minister staatssecretaris aanbieding ketenid leefomgeving kwaliteit activiteiten
bouwwerken omgevingswet omgevingsbesluit januari februari maart april augustus september oktober november december onder inzake stand zaken afronden""".split())


def zelfde(a, b):
    """Gaan twee titels over hetzelfde besluit? Ja als ze minstens twee kenmerkende woorden delen, en meer dan de helft van die van de kortste
    titel. De Kamerbrief, de kalender en het Staatsblad geven een besluit elk een eigen titel."""
    a, b = ({w for w in re.findall(r"[^\W\d_]{5,}", t.lower())} - _GEWOON for t in (a, b))
    samen = len(a & b)
    return samen >= 2 and samen > min(len(a), len(b)) / 2


def index():
    """Alle wetten en AMvB's in de kalender die sinds VANAF zijn gewijzigd: {id: {titel, soort, fase, gewijzigd, milieu, url}}."""
    uit, start = {}, 1
    while start:
        root = ET.fromstring(bron.get(SRU + "?" + urllib.parse.urlencode({
            "operation": "searchRetrieve", "version": "1.2", "x-connection": "wgk", "maximumRecords": 1000, "startRecord": start,
            "query": f"dcterms.modified>={VANAF}"})))
        for rec in root.iterfind(".//{*}record"):
            g = lambda naam: re.sub(r"\s+", " ", rec.findtext(".//{*}" + naam) or "").strip()
            if g("type") in ("Wet", "Amvb"):
                uit[g("identifier")] = {"titel": g("title"), "soort": g("type"), "fase": g("actievefase"), "gewijzigd": g("modified"),
                                        "milieu": any((s.text or "").startswith("Natuur en milieu") for s in rec.iterfind(".//{*}subject")),
                                        "url": g("locatie")}
        start = int(root.findtext(".//{*}nextRecordPosition") or 0)
    return uit


def fiche(data):
    """Wat de site nodig heeft uit het volledige fiche (xml)."""
    root = ET.fromstring(data)
    xml = data.decode("utf-8")
    # een Kamerstuknummer staat los in de tekst of in een link; bestandsnamen en uuid's zijn ook cijferreeksen
    schoon = re.sub(r"<filename>.*?</filename>|[0-9a-f]{8}-[0-9a-f-]{27}", "", xml)
    stappen, laatste, klaar = {}, None, False
    for m in root.iter("mijlpaal"):
        titel, dag = (m.findtext("mijlpaalTitel") or "").strip(), (m.findtext("mijlpaalDatum") or "")[:10]
        if not dag:
            continue
        laatste = max(laatste or dag, dag)
        klaar = klaar or bool(KLAAR.search(titel))
        if titel in STAPPEN:
            stappen[STAPPEN[titel]] = dag
    link = re.search(r"https?://(?:www\.)?internetconsultatie\.nl/([^\"<\s/?]+)", xml)
    t = lambda naam: re.sub(r"\s+", " ", root.findtext(".//{*}" + naam) or "").strip() or None
    return {"opschrift": t("opschrift"), "ministerie": re.sub(r"^Ministerie van ", "", t("departementEersteOndertekenaar") or "") or None,
            "nummers": sorted(set(re.findall(r"\b3[4-9]\d{3}\b", schoon))), "adviezen": sorted(set(WNR.findall(xml))),
            "stappen": stappen, "laatste": laatste, "klaar": klaar,
            "link": f"https://www.internetconsultatie.nl/{link[1]}" if link else None}


def fiches(kaart, pad):
    """{id: fiche} voor de wetten en de lopende AMvB's. Elk fiche wordt alleen opnieuw gelezen als de kalender een nieuwe wijzigingsdatum
    geeft; pad onthoudt de rest. Lukt het lezen niet, dan blijft het vorige fiche staan en probeert de volgende run het weer."""
    try:
        oud = json.loads(pad.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        oud = {}
    nodig = [i for i, k in kaart.items() if k["soort"] == "Wet" or k["fase"] in BEZIG]
    lezen = [i for i in nodig if oud.get(i, {}).get("gewijzigd") != kaart[i]["gewijzigd"]]
    uit = {i: oud[i] for i in nodig if i in oud}

    def lees(i):
        data = bron.ophalen(kaart[i]["url"])
        try:
            return fiche(data) if data else None
        except ET.ParseError as e:
            bron.log(f"  fiche {i}: {e}")
            return None
    with ThreadPoolExecutor(8) as ex:
        for i, f in zip(lezen, ex.map(lees, lezen)):
            if f:
                uit[i] = {"gewijzigd": kaart[i]["gewijzigd"], **f}
    # een regel per fiche: kleine verschillen in git
    pad.write_text("{\n" + ",\n".join(f"{json.dumps(i)}: {json.dumps(uit[i], ensure_ascii=False)}" for i in sorted(uit)) + "\n}\n", encoding="utf-8")
    bron.log(f"  {len(kaart)} fiches in de kalender, {len(lezen)} gelezen")
    return uit


def ic_id(link):
    return link.rstrip("/").split("/")[-1].lower()


def open_consultaties():
    """De consultaties die nu open zijn: [{titel, kort, link, ministerie, stappen}]. De feed heeft de volledige titel, de lijst OPEN de datums en een
    korte titel. Alleen deze twee adressen: robots.txt sluit de rest van de site uit voor scripts."""
    def titel(t):  # de feed kapt titels af op 200 tekens, midden in een woord
        return re.sub(r"\s+", " ", t if len(t) < 200 else t.rsplit(" ", 1)[0] + " …").strip()
    iso = lambda t: "-".join(reversed((t or "").strip().split("-"))) if re.fullmatch(r"\s*\d\d-\d\d-\d{4}\s*", t or "") else None
    lijst = {ic_id(c.findtext("url") or ""): c for c in ET.fromstring(bron.get(OPEN)).iter("consultatie")}
    uit = []
    for x in ET.fromstring(bron.get(RSS)).iter("item"):
        c = lijst.get(ic_id(x.findtext("link")))
        departementen = [d.text for d in c.iter("departement")] if c is not None else []
        stappen = {k: d for k, d in (("start", iso(c.findtext("startdatum"))), ("eind", iso(c.findtext("einddatum")))) if d} if c is not None else {}
        uit.append({"titel": titel(x.findtext("title") or ""), "kort": (c.findtext("titel") or "").strip() if c is not None else "", "link": x.findtext("link"),
                    "ministerie": MINISTERIES.get(departementen[0]) if len(departementen) == 1 else None, "stappen": stappen})  # bij meer ministeries is de eerste ondertekenaar niet bekend
    return uit


def met_open_datums(fs, kaart, consultaties, vorig):
    """Zet begin en einde uit de lijst van internetconsultatie.nl in de fiches: de kalender noemt het einde vaak pas na de sluiting. Na de sluiting staat de
    consultatie niet meer in de lijst; dan blijft het einde uit vorig (kalender.json van de vorige run) staan. Koppelen op titel of adres."""
    per = {k: c["stappen"] for c in consultaties for k in (kaal(c["titel"]), kaal(c["kort"]), ic_id(c["link"])) if k}
    eind = {x["id"]: x["stappen"]["eind"] for x in vorig if (x.get("stappen") or {}).get("eind")}
    uit = {}
    for i, f in fs.items():
        # alleen een fiche dat nog loopt: een oud besluit kan dezelfde titel hebben
        nu = kaart[i]["fase"] in BEZIG and (per.get(kaal(kaart[i]["titel"])) or per.get(kaal(f["opschrift"])) or (f["link"] and per.get(ic_id(f["link"])))) or {}
        uit[i] = {**f, "stappen": {**({"eind": eind[i]} if i in eind else {}), **f["stappen"], **nu}}
    return uit


def soort_uit_titel(titel):
    """"Wet", "Amvb" of "Regeling" (ministeriële regeling, beleidsregel) naar het eerste woord dat het zegt; None voor iets anders."""
    m = re.search(r"(?P<Regeling>\w*regeling|beleidsregel)|(?P<Amvb>\w*besluit|algemene maatregel van bestuur)|(?P<Wet>\w*wet(?:s|ten|boek|\b))", titel, re.I)
    return m.lastgroup if m else None


def gesloten(vorig, nu, titels, links, grens):
    """Ontwerpen van internetconsultatie.nl uit de vorige run die daar niet meer open zijn. Ze blijven staan tot de kalender ze ook heeft (titels, links) of ze te oud
    zijn (grens). titels: {kaal: titel van een lopend fiche, of "" als alleen precies dezelfde titel telt}; een regeling staat nooit in de kalender."""
    # shortcut: een regeling krijgt geen fase Vastgesteld; koppel hem aan de Staatscourant (zoals AMvB's aan het Staatsblad) als er veel op Consultatie gesloten blijven staan
    def dubbel(x):
        namen = [t for t in (x["titel"], x["opschrift"]) if t]
        return x["soort"] != "Regeling" and (x["id"][3:] in links or any(kaal(t) in titels or any(zelfde(t, a) for a in titels.values()) for t in namen))
    return [{**x, "dicht": True} for x in vorig if x["id"].startswith("ic-") and x["id"] not in nu and (x["datum"] or "") >= grens and not dubbel(x)]


def niet_gekozen(consultaties, items, weg, sinds):
    """Consultaties die sinds die dag open zijn en niet op de site staan, voor het issue van controle.py: past een ervan toch, voeg dan een woord toe aan
    kalender.trefwoorden in config.json."""
    links = {ic_id(x["link"]) for x in items if x.get("link")}
    namen = {kaal(t) for x in items for t in (x.get("titel"), x.get("opschrift")) if t}
    return [x for x in consultaties if (x["stappen"].get("start") or "9") >= sinds and ic_id(x["link"]) not in links and not {kaal(x["titel"]), kaal(x["kort"])} & namen
            and f"kalender:ic-{ic_id(x['link'])}" not in weg]


def fiche_bij_wet(wetten, wetstukken, kaart, fs):
    """{Kamerstuknummer: id van het fiche}: op Kamerstuknummer, anders op adviesnummer van de Raad van State, anders op de exacte titel."""
    per = {"nr": {}, "advies": {}, "titel": {}}
    for i in sorted(fs, key=lambda i: fs[i]["gewijzigd"]):  # bij twee fiches wint het laatst gewijzigde
        if kaart[i]["soort"] == "Wet":
            per["nr"].update(dict.fromkeys(fs[i]["nummers"], i))
            per["advies"].update(dict.fromkeys(fs[i]["adviezen"], i))
            per["titel"][kaal(kaart[i]["titel"])] = i
    uit = {}
    for z in wetten:
        nr = str(z["dossiers"][0]["nummer"])
        adviezen = [d["adviesnummer"] for d in wetstukken.get(nr, []) if d.get("adviesnummer")]
        haakjes = re.search(r"\(([^()]+)\)\s*$", z.get("titel") or "")
        titels = [kaal(t) for t in (z.get("citeertitel"), z.get("titel"), haakjes and haakjes[1]) if t]
        i = per["nr"].get(nr) or next((per["advies"][a] for a in adviezen if a in per["advies"]), None) or next((per["titel"][t] for t in titels if t in per["titel"]), None)
        if i:
            uit[nr] = i
    return uit


def kalender(zaken, wetstukken, stukken, gepubliceerd, sect, weg, pad, vandaag=None):
    """data/tk/kalender.json: de consultatie bij een wetsvoorstel (met kamerstuk) en de ontwerpen van wetten en AMvB's over milieu die nog
    niet bij de Kamer of in het Staatsblad staan. Een AMvB die ook met een voorhangbrief bij de Kamer ligt, is een item, met de brieven erbij.
    gepubliceerd: nummers van adviezen over AMvB's in de Staatscourant (dan is het besluit er ook); weg: sleutels uit data/niet-relevant.json (kalender:<id>)."""
    vandaag = vandaag or date.today()
    kaart = index()
    consultaties = open_consultaties()
    fs = met_open_datums(fiches(kaart, pad), kaart, consultaties, uitvoer.vorige("kalender.json"))
    wetten = [z for z in zaken if z["soort"] in ("Wetgeving", "Initiatiefwetgeving") and z["dossiers"]]
    bij = fiche_bij_wet(wetten, wetstukken, kaart, fs)
    uit = [{"id": i, "kamerstuk": nr, "stappen": fs[i]["stappen"], "link": fs[i]["link"]} for nr, i in sorted(bij.items()) if "start" in fs[i]["stappen"]]
    bekend = {kaal(t) for z in wetten for t in (z.get("citeertitel"), z.get("titel"))}
    grens = (vandaag - timedelta(days=STIL_DAGEN)).isoformat()
    staatsblad = sru(f"w.publicatienaam==Staatsblad AND dt.date>={grens}")
    vast = {keten(r["titel"]) for r in staatsblad}
    rx, rx_niet, extra = (regex(x) for x in (CONFIG["voorhang"]["woorden"], CONFIG["voorhang"]["niet"], CONFIG["kalender"]["trefwoorden"]))
    brieven = [s for s in stukken if s["soort"] == "Brief regering" and rx.search(t := f"{s.get('onderwerp') or ''} {s.get('titel') or ''}") and not rx_niet.search(t)]
    sectoren_van = lambda tekst: sect.op_trefwoord(sect.schoon(tekst))
    ontwerpen = []
    for i, f in fs.items():
        k = kaart[i]
        if (k["fase"] not in BEZIG or f["klaar"] or (f["laatste"] or "") < grens or i in bij.values() or keten(i) in vast or gepubliceerd & set(f["adviezen"])
                or kaal(k["titel"]) in bekend or f"kalender:{i}" in weg):
            continue
        tekst = f"{k['titel']} {f['opschrift'] or ''}"
        # een AMvB komt pas in het Staatsblad na de Raad van State: zonder die stap is een gelijke titel een ander besluit
        if k["soort"] == "Amvb" and {"bijRvS", "advies"} & set(f["stappen"]) and any(r["datum"] >= f["laatste"] and (zelfde(k["titel"], r["titel"]) or zelfde(f["opschrift"] or "", r["titel"])) for r in staatsblad):
            continue
        sectoren = sectoren_van(tekst)
        if sectoren or k["milieu"] or extra.search(tekst):
            erbij = [s["id"] for s in brieven if k["soort"] == "Amvb" and zelfde(k["titel"], s["onderwerp"] or s["titel"])]
            ontwerpen.append({"id": i, "soort": k["soort"], "titel": k["titel"], "opschrift": f["opschrift"], "ministerie": f["ministerie"], "stappen": f["stappen"],
                              "datum": max([d for d in f["stappen"].values() if d <= vandaag.isoformat()] or [f["laatste"]]),
                              "adviezen": f["adviezen"], "brieven": erbij, "sectoren": sectoren, "link": f["link"],
                              "kalender": f"https://wetgevingskalender.overheid.nl/Regeling/{i}"})
    # de kalender mist soms een consultatie die al open is, en heeft geen regelingen: die komen van internetconsultatie.nl
    # een lopend fiche telt met zijn titel; een afgerond fiche of een wetsvoorstel bij de Kamer alleen met precies dezelfde titel
    titels = {**dict.fromkeys(bekend, ""), **{kaal(t): t if kaart[i]["fase"] in BEZIG else "" for i, f in fs.items() for t in (kaart[i]["titel"], f["opschrift"]) if t}}
    open_nu = []
    for x in consultaties:
        soort, sectoren = soort_uit_titel(x["titel"]), sectoren_van(x["titel"])
        if soort and (sectoren or extra.search(x["titel"])) and (soort == "Regeling" or (kaal(x["titel"]) not in titels and not titels.get(kaal(x["kort"])))):
            lang = len(x["titel"]) > LANG and x["kort"]
            open_nu.append({"id": "ic-" + ic_id(x["link"]), "soort": soort, "titel": x["kort"] if lang else x["titel"], "opschrift": x["titel"] if lang else None, "ministerie": x["ministerie"],
                            "stappen": x["stappen"], "datum": x["stappen"].get("start"), "adviezen": [], "brieven": [], "sectoren": sectoren, "link": x["link"], "kalender": None})
    dicht = gesloten(uitvoer.vorige("kalender.json"), {"ic-" + ic_id(x["link"]) for x in consultaties}, titels, {ic_id(f["link"]) for f in fs.values() if f["link"]}, grens)
    ontwerpen += [x for x in [*open_nu, *dicht] if f"kalender:{x['id']}" not in weg]
    bron.log(f"== Wetgevingskalender: {len(bij)} van {len(wetten)} wetsvoorstellen gekoppeld, {len(uit)} met consultatie; {len(ontwerpen)} ontwerpen")
    return uit + sorted(ontwerpen, key=lambda x: x["datum"] or "", reverse=True)
