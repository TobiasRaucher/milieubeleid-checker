"""De volledige tekst van gehouden debatten (het verslag van de Kamer), Kamervragen met antwoorden, en Kamerbrieven; een bestand per stuk in
data/tk/volledig/ (agent_docs/pipeline/teksten.md, "Volledige teksten"). De site laadt zo'n bestand pas als iemand het opent; zoeken gaat via
data/tk/woorden/ (pipeline/woorden.js). Draait in fetch_tk.py."""
import json
import re
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import bron
import uitvoer
from bron import log, odata
from teksten import OB_XML

VERSLAG = bron.BASE + "Verslag/{}/resource"


def pad(sleutel):
    return uitvoer.OUT / "volledig" / f"{sleutel}.json"


def bewaar_tekst(sleutel, data):
    pad(sleutel).parent.mkdir(exist_ok=True)
    pad(sleutel).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def _naam(el):
    return el.tag.rsplit("}", 1)[-1] if isinstance(el.tag, str) else ""


def _tekst(el, zonder=()):
    """Tekst van een element, zonder de tekst van de onderdelen in zonder (bv. voetnoten), wel wat daarachter staat."""
    delen = [el.text or ""]
    for k in el:
        if _naam(k) not in zonder:
            delen.append(_tekst(k, zonder))
        delen.append(k.tail or "")
    return "".join(delen)


def _schoon(t):
    return re.sub(r"\s+", " ", t).strip()


# ---------- Kamervragen, antwoorden en brieven (officielebekendmakingen.nl) ----------
def publicatie(x):
    """Het nummer van een stuk op officielebekendmakingen.nl: door de Kamer genoemd, anders af te leiden uit het zaak- of Kamerstuknummer."""
    if x.get("publicatie"):
        return x["publicatie"]
    if x["id"].startswith("kst-"):  # Eerste Kamer
        return x["id"]
    if x["soort"] == "Schriftelijke vragen" and x.get("zaak"):
        return f"kv-tk-{x['zaak']}"
    return f"kst-{x['kamerstuk']}" if x.get("kamerstuk") else None


def alineas(data):
    """[["kop"|"p", tekst]] uit een Kamervraag, antwoord of Kamerstuk, zonder briefhoofd en voetnoten; None als er geen tekst in zit."""
    root = ET.fromstring(data)
    stuk = next((e for e in root.iter() if _naam(e) in ("kamervragen", "stuk")), None)
    if stuk is None:
        return None
    uit = []

    def loop(el):
        for k in el:
            naam = _naam(k)
            if naam in ("kamervraagkop", "kamervraagnummer", "stuknr", "datumtekst", "noot", "li.nr", "lidnr"):
                continue
            if naam in ("al", "titel", "kamervraagomschrijving", "wat"):
                soort = "p"
            elif naam in ("kop", "tussenkop") or (naam == "nr" and _naam(el) in ("vraag", "antwoord")):
                soort = "kop"
            else:
                loop(k)
                continue
            if t := _schoon(_tekst(k, ("noot",))):
                uit.append([soort, t])
    loop(stuk)
    return uit or None


def stukken(stuk_lijst):
    """Haalt de tekst op van elk stuk dat er nog geen heeft; een stuk verandert na publicatie niet. De officiële tekst verschijnt een paar dagen tot
    weken na het stuk: wat er nog niet is, wordt één keer per dag weer geprobeerd. In een antwoord staan de vragen ook, dus een beantwoorde vraag
    heeft geen eigen tekst. Zet `volledig` bij elk stuk met tekst en geeft de sleutels van de stukken die een tekst mogen hebben."""
    beantwoord = {x["zaak"] for x in stuk_lijst if x["soort"].startswith("Antwoord") and pad(x["id"]).exists()}
    lijst = [x for x in stuk_lijst if not (x["soort"] == "Schriftelijke vragen" and x["zaak"] in beantwoord)]
    nodig = [(x["id"], p) for x in lijst if (p := publicatie(x)) and not pad(x["id"]).exists()] if bron.VOLLEDIG else []

    def lees(item):
        data = bron.ophalen(OB_XML.format(item[1]))
        try:
            return alineas(data) if data else None
        except ET.ParseError as e:
            log(f"  {item[1]}: {e}")
            return None
    n = 0
    with ThreadPoolExecutor(8) as ex:
        for (sleutel, _), blokken in zip(nodig, ex.map(lees, nodig)):
            if blokken:
                bewaar_tekst(sleutel, {"blokken": blokken})
                n += 1
    log(f"== volledige tekst: {n} nieuw, {len(nodig) - n} stukken nog zonder")
    for x in lijst:
        if pad(x["id"]).exists():
            x["volledig"] = True  # de site toont dan de tekst op de pagina van het stuk
    return {x["id"] for x in lijst}


# ---------- debatten (verslag van de Dienst Verslag en Redactie van de Kamer) ----------
def beurten(data):
    """{activiteitnummer: [[naam, fractie of functie, "HH:MM", [alinea, ...]], ...]} uit een verslag. De naam is leeg bij tekst zonder spreker
    ("Aan de orde is ..."); een plenaire dag is één verslag met alle debatten van die dag."""
    uit = {}
    for act in (e for e in ET.fromstring(data).iter() if _naam(e) == "activiteit"):
        kind = lambda el, naam: next((k for k in el if _naam(k) == naam), None)
        waarde = lambda el, naam: _schoon(kind(el, naam).text or "") if kind(el, naam) is not None else ""
        nummer = waarde(act, "parlisid")
        if not nummer:
            continue
        lijst = uit.setdefault(nummer, [])
        for el in act.iter():
            tekst, spreker = kind(el, "tekst"), kind(el, "spreker")
            if tekst is None or _naam(el) == "activiteit":
                continue
            regels, eerste = [], True
            for al in (a for a in tekst.iter() if _naam(a) == "alinea"):
                items = [i for i in al.iter() if _naam(i) == "alineaitem"]
                # de eerste regel van een spreekbeurt is de naam ("De heer Flach (SGP):"); die staat al bij de beurt
                if eerste and spreker is not None and items and kind(items[0], "nadruk") is not None and _schoon(_tekst(items[0])).endswith(":"):
                    items = items[1:]
                eerste = False
                if any(_naam(l) == "lijst" for l in al):
                    regels += [_schoon(_tekst(i)) for i in items]
                else:
                    regels.append(_schoon(" ".join(_tekst(i) for i in items)))
            regels = [r for r in regels if r]
            if not regels:
                continue
            if spreker is None:
                # een voorgelezen motie hoort bij de beurt van de spreker
                if _naam(el) == "draadboekfragment" and lijst:
                    lijst[-1][3] += regels
                else:
                    lijst.append(["", "", "", regels])
                continue
            voorzitter = waarde(el, "isvoorzitter") == "true"
            lijst.append(["De voorzitter" if voorzitter else _schoon(f"{waarde(spreker, 'aanhef')} {waarde(spreker, 'verslagnaam')}"),
                          "" if voorzitter else waarde(spreker, "fractie") or waarde(spreker, "functie"), waarde(el, "markeertijdbegin")[11:16], regels])
    return {n: b for n, b in uit.items() if b}


def debatten(start, act_lijst, oud):
    """Transcripten van de gevolgde vergaderingen. Geeft {"gelezen": {vergadering: verslag}, "debatten": {activiteitnummer: {versie, datum}}};
    van elke vergadering telt de nieuwste versie met tekst, en elke versie wordt één keer gelezen. Koppelen op het activiteitnummer in het verslag."""
    oud = dict(oud or {})
    gelezen, uit = dict(oud.get("gelezen") or {}), {n: v for n, v in (oud.get("debatten") or {}).items() if pad(n).exists()}
    vandaag = date.today().isoformat()
    per_dag = {}
    for a in act_lijst:
        if a.get("Datum") and a["Datum"][:10] <= vandaag and not re.match(r"Inbreng|Procedurevergadering", a["Soort"]):
            per_dag.setdefault(a["Datum"][:10], []).append(a)
    nieuwste = {}
    for v in odata("Verslag", {"$filter": f"Verwijderd eq false and Status ne 'Casco' and Vergadering/Datum ge {start}T00:00:00Z",
                               "$select": "Id,Soort,Status,GewijzigdOp", "$expand": "Vergadering($select=Id,Soort,Titel,Datum,Zaal)"}, max_pages=80):
        verg = v.get("Vergadering") or {}
        dag = (verg.get("Datum") or "")[:10]
        plenair = verg.get("Soort") == "Plenair"
        if any((a.get("zaal") == "Plenaire zaal") == plenair for a in per_dag.get(dag, [])) and v["GewijzigdOp"] > nieuwste.get(verg["Id"], {"GewijzigdOp": ""})["GewijzigdOp"]:
            nieuwste[verg["Id"]] = v
    # een vergadering die er nog niet bij hoorde toen het verslag werd gelezen, komt er bij de volgende versie of na het legen van `gelezen` bij
    nodig = [v for i, v in nieuwste.items() if gelezen.get(i) != v["Id"]]
    gevolgd = {a["Nummer"] for lijst in per_dag.values() for a in lijst}

    def lees(v):
        data = bron.ophalen(VERSLAG.format(v["Id"]), timeout=90)
        try:
            return beurten(data) if data else None
        except ET.ParseError as e:
            log(f"  verslag {v['Id']}: {e}")
            return None
    with ThreadPoolExecutor(4) as ex:
        for v, per in zip(nodig, ex.map(lees, nodig)):
            if per is None:
                continue
            gelezen[v["Vergadering"]["Id"]] = v["Id"]
            for nummer, lijst in per.items():
                if nummer in gevolgd:
                    uit[nummer] = {"versie": v["Status"], "datum": v["GewijzigdOp"][:10]}
                    bewaar_tekst(nummer, {**uit[nummer], "beurten": lijst})
    log(f"== transcripten: {len(uit)} van {len(gevolgd)} vergaderingen, {len(nodig)} verslagen gelezen")
    return {"gelezen": {i: gelezen[i] for i in sorted(gelezen) if i in nieuwste}, "debatten": {n: uit[n] for n in sorted(uit) if n in gevolgd}}


def ruim_op(sleutels):
    """Weg met teksten van stukken en debatten die niet meer op de site staan."""
    for p in pad("x").parent.glob("*.json"):
        if p.stem not in sleutels:
            p.unlink()
