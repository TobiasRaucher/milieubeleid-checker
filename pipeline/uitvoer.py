"""Eén run van de pipeline: de stappen, de fouten en de bestanden in data/tk/.

Eén regel voor elke stap (sinds 22 dec 2026): mislukt een stap, dan gaat de run door met wat die stap in de vorige run opleverde.
Zo verdwijnt er niets van de site omdat de Kamer of officielebekendmakingen.nl even niet antwoordt. Een nieuwe stap geeft `vorig` mee aan stap()
(of gebruikt bewaar()); een stap die een verzameling aanvult, wordt hersteld met vul_aan() of vul_veld().
Gevolg: wat de Kamer intussen heeft ingetrokken, blijft staan tot de eerste run zonder fouten."""
import json
import time
from pathlib import Path

from bron import log

OUT = Path(__file__).resolve().parent.parent / "data" / "tk"
FOUTEN = []


def stap(naam, fn, *args, vorig=lambda: None):
    """Eén stap van de run. Een fout komt in meta.json (status "gedeeltelijk") en de run gaat door met vorig(): de data van de vorige run."""
    begin = time.monotonic()
    try:
        return fn(*args)
    except Exception as e:
        FOUTEN.append(f"{naam}: {e}")
        log(f"    FOUT {naam}: {e}")
        return vorig()
    finally:
        if (duur := time.monotonic() - begin) >= 5:
            log(f"    {naam}: {duur:.0f} seconden")


def vorige(naam):
    """data/tk/<naam> van de vorige run; [] als het bestand ontbreekt of kapot is."""
    try:
        return json.loads((OUT / naam).read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def vul_aan(alle, naam, sleutel):
    """Na een fout: zet de items van de vorige run die nu ontbreken terug in alle ({sleutel: item}), en bij de andere de sectoren van toen."""
    for x in vorige(naam):
        nu = alle.setdefault(x[sleutel], x)
        nu["sectoren"] = nu["sectoren"] + [s for s in x["sectoren"] if s not in nu["sectoren"]]


def vul_veld(lijst, naam, sleutel, veld):
    """Na een fout: neem veld over uit de vorige run bij de items van lijst die het nu missen."""
    oud = {x[sleutel]: x[veld] for x in vorige(naam) if veld in x}
    for x in lijst:
        if veld not in x and x[sleutel] in oud:
            x[veld] = oud[x[sleutel]]


def schrijf(naam, data, leeg=False, **opties):
    """data/tk/<naam>. Een lege lijst schrijft niets (leeg=False): dan blijft de data van de vorige run staan.
    Geeft het aantal items dat nu in het bestand staat (voor meta.json, ook als de vorige data bleef staan)."""
    pad = OUT / naam
    if data or leeg:
        pad.write_text(json.dumps(data, ensure_ascii=False, indent=1, **opties), encoding="utf-8")
        return len(data)
    return len(vorige(naam))


def bewaar(bestand, naam, fn, *args):
    """Een stap die één bestand in data/tk maakt. Geeft het aantal items in het bestand (voor meta.json)."""
    return schrijf(bestand, stap(naam, fn, *args, vorig=lambda: vorige(bestand)))
