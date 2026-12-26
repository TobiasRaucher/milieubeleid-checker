"""Het oordeel (dictum) van de Afdeling advisering van de Raad van State bij wetsvoorstellen en AMvB's, uit de vaste slotzin van het
advies (agent_docs/pipeline/raad-van-state-eerste-kamer.md, "Raad van State"). Gebruikt door fetch_tk.py; de site toont het als "Raad van State"."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import bron
from eerstekamer import sru

WNR = re.compile(r"W\d{2}\.\d{2}\.\d{4,5}/[IVX]+")  # nummer van een advies, bv. W17.26.00406/IV
ADVIES = re.compile(r"^Advies Afdeling advisering Raad van State", re.I)
_SLOTZIN = re.compile(r"Afdeling advisering van de Raad van State (?:van het Koninkrijk )?heeft ([^.]{0,90}?(?:opmerking|bezwa)[^.]{0,320})\.", re.I)


def _oordeel(z):
    if z.startswith("geen "):
        return "geen opmerkingen" if "opmerking" in z else None
    if re.search(r"\bniet\b", z):
        return "niet, tenzij" if "tenzij" in z else "niet"
    return "opmerkingen" if "opmerking" in z else None


def dictum(tekst):
    """"geen opmerkingen", "opmerkingen", "niet, tenzij" of "niet". None als de vaste slotzin er niet in staat, of als er twee staan die
    elkaar tegenspreken (het nader rapport of een ouder advies in dezelfde pdf): nooit raden."""
    oordelen = {_oordeel(z.lower()) for z in _SLOTZIN.findall(re.sub(r"\s+", " ", re.sub(r"(\w)- (?=[a-z])", r"\1", tekst)))}
    return oordelen.pop() if len(oordelen) == 1 else None


def bij_wetten(ws, vorig):
    """Zet dictum en adviesnummer bij elk advies in ws ({Kamerstuknummer: stukken}). Elke pdf wordt één keer gelezen: wat in vorig (dezelfde
    vorm) al een adviesnummer heeft (ook None), blijft; lukt het lezen niet, dan ontbreken de velden en probeert de volgende run het weer."""
    velden = ("dictum", "adviesnummer")
    bekend = {d["docId"]: {v: d[v] for v in velden} for lijst in vorig.values() for d in lijst if all(v in d for v in velden)}
    adviezen = [d for lijst in ws.values() for d in lijst if d.get("docId") and ADVIES.search(d.get("soort") or "")]
    for d in adviezen:
        if d["docId"] in bekend:
            d.update(bekend[d["docId"]])
    nieuw = [d for d in adviezen if "adviesnummer" not in d]

    def lees(d):
        data = bron.ophalen(bron.RESOURCE.format(d["docId"]))
        try:
            return bron.tekst(data) if data else None
        except Exception as e:  # kapotte of beveiligde pdf
            bron.log(f"  advies {d['document']}: {e}")
            return None
    with ThreadPoolExecutor(6) as ex:
        for d, t in zip(nieuw, ex.map(lees, nieuw)):
            if t:
                nr = WNR.search(t)
                d.update(dictum=dictum(t), adviesnummer=nr and nr[0])
    bron.log(f"== Raad van State: {len(adviezen)} adviezen bij wetsvoorstellen, {len(nieuw)} gelezen")


def kaal(t):
    return re.sub(r"[^a-z0-9]", "", (t or "").lower())


def keten(t):
    """Het nummer van een fiche in de Wetgevingskalender zonder voorloopnullen: het Staatsblad schrijft WGK26233 of WGK 26233, de kalender WGK026233."""
    m = re.search(r"WGK\s*0*(\d+)", t or "")
    return m and m[1]


def bij_amvbs(amvbs, start, pad):
    """Zet advies ({dictum, datum, link}) bij elke AMvB waarvan het advies in de Staatscourant staat; dat gebeurt pas als het besluit er is.
    Alleen op KetenID of op het volledige onderwerp in de titel van het advies: een verkeerd oordeel is erger dan geen oordeel.
    pad onthoudt wat er in elk advies staat: elk advies wordt een keer gelezen."""
    try:
        gelezen = json.loads(pad.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        gelezen = {}
    vanaf = (date.fromisoformat(start) - timedelta(days=60)).isoformat()
    lijst = [r for r in sru(f'w.publicatienaam==Staatscourant AND dt.date>={vanaf} AND dt.title="advies raad van state inzake"') if "voorstel van wet" not in r["titel"]]
    nieuw = [r for r in lijst if r["id"] not in gelezen]
    with ThreadPoolExecutor(8) as ex:
        for r, data in zip(nieuw, ex.map(lambda r: bron.ophalen(f"https://zoek.officielebekendmakingen.nl/{r['id']}.xml"), nieuw)):
            if data:
                t = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", data.decode("utf-8")))
                gelezen[r["id"]] = {"titel": r["titel"], "datum": r["datum"], "link": r["url"], "dictum": dictum(t), "keten": keten(t), "nummers": sorted(set(WNR.findall(t)))}
    pad.write_text("{\n" + ",\n".join(f"{json.dumps(i)}: {json.dumps(gelezen[i], ensure_ascii=False)}" for i in sorted(gelezen)) + "\n}\n", encoding="utf-8")
    for x in amvbs:
        nr, onderwerp = keten(x["titel"]), kaal(re.sub(r"[(\[].*", "", x["onderwerp"]))
        raak = [a for a in gelezen.values() if nr and a["keten"] == nr] or [a for a in gelezen.values() if len(onderwerp) >= 40 and onderwerp in kaal(a["titel"])]
        if raak and len({a["dictum"] for a in raak}) == 1:
            x["advies"] = {k: max(raak, key=lambda a: a["datum"])[k] for k in ("dictum", "datum", "link")}
    bron.log(f"== Raad van State: {len(nieuw)} adviezen over AMvB's gelezen, {sum('advies' in x for x in amvbs)} van {len(amvbs)} AMvB's met advies")
