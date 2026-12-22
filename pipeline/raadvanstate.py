"""Het oordeel (dictum) van de Afdeling advisering van de Raad van State bij wetsvoorstellen, uit de vaste slotzin van het
advies (pipeline/CLAUDE.md, "Raad van State"). Gebruikt door fetch_tk.py; de site toont het als "Raad van State"."""
import re
from concurrent.futures import ThreadPoolExecutor

import bron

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
    """Zet dictum bij elk advies in ws ({Kamerstuknummer: stukken}). Elke pdf wordt één keer gelezen: wat in vorig (dezelfde vorm) al
    een dictum heeft (ook None), blijft; lukt het lezen niet, dan ontbreekt het veld en probeert de volgende run het weer."""
    bekend = {d["docId"]: d["dictum"] for lijst in vorig.values() for d in lijst if "dictum" in d}
    adviezen = [d for lijst in ws.values() for d in lijst if d.get("docId") and ADVIES.search(d.get("soort") or "")]
    for d in adviezen:
        if d["docId"] in bekend:
            d["dictum"] = bekend[d["docId"]]
    nieuw = [d for d in adviezen if "dictum" not in d]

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
                d["dictum"] = dictum(t)
    bron.log(f"== Raad van State: {len(adviezen)} adviezen bij wetsvoorstellen, {len(nieuw)} gelezen")
