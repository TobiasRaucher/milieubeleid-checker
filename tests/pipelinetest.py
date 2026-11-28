#!/usr/bin/env python3
"""Test van de bouwstenen van de pipeline zonder netwerk: Kamerstuknummers, sectoren, uitslag en opnieuw proberen.
  python3 tests/pipelinetest.py"""
import sys
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import bron  # noqa: E402
import fetch_tk  # noqa: E402
import kamerstuk  # noqa: E402

fouten = []


def gelijk(a, b, wat):
    if a != b:
        fouten.append(f"{wat}: {a!r} != {b!r}")


# Kamerstuknummers
gelijk(kamerstuk.label({"Nummer": 36169, "Toevoeging": None}, 5), "36169-5", "label met volgnummer")
gelijk(kamerstuk.label({"nummer": 21501, "toevoeging": "33"}), "21501-33", "label met toevoeging")
gelijk(kamerstuk.sleutels([{"nummer": 21501, "toevoeging": "33"}]), {"21501", "21501-33"}, "sleutels")
gelijk([kamerstuk.is_wet(s) for s in ("Initiatiefwetgeving", "Motie", None)], [True, False, False], "is_wet")

# sectoren: vast dossier telt, breed dossier alleen met trefwoord, altijdMinisteries voegt toe
cfg = {"sectoren": {
    "klimaat": {"actief": True, "trefwoorden": ["klimaat"], "stukDossiers": ["32813"],
                "kamerstukdossiers": [{"nummer": 36169}, {"nummer": 21501, "toevoeging": "33", "breed": True}]},
    "water": {"actief": True, "trefwoorden": ["water"], "kamerstukdossiers": []},
    "uit": {"actief": False, "trefwoorden": ["alles"], "kamerstukdossiers": []}},
    "stukken": {"bredeDossiers": ["21501-33"]}}
S, St = fetch_tk.Sectoren(cfg), fetch_tk.Sectoren(cfg, stukken=True)
gelijk(S.op_dossier({"36169"}), ["klimaat"], "vast dossier")
gelijk(S.op_dossier({"21501", "21501-33"}), [], "breed dossier zonder trefwoord")
gelijk(S.voor({"21501-33"}, "over water en klimaat"), ["klimaat", "water"], "trefwoord, volgorde van config")
gelijk(St.op_dossier({"32813"}), ["klimaat"], "stukDossier telt bij stukken")
gelijk(S.op_dossier({"32813"}), [], "stukDossier telt niet bij zaken")
gelijk(S.met_ministeries([], ["Klimaat en Groene Groei"], {"Klimaat": "klimaat", "Water": "onbekend"}), ["klimaat"], "altijdMinisteries")

# uitslag: het laatste besluit met een uitkomst telt
gelijk(fetch_tk.uitslag([{"tekst": "Aangehouden.", "datum": "2026-10-01"}, {"tekst": "Verworpen.", "datum": "2026-11-17"}]), "verworpen", "uitslag")
gelijk(fetch_tk.uitslag([]), "in behandeling", "geen uitslag")

# opnieuw proberen: 500 nog eens, 404 bij ophalen() geeft None
pogingen = []


class Antwoord:
    def __init__(self, data): self.data = data
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def read(self): return self.data


def nep(codes):
    def urlopen(req, timeout=None):
        code = codes[len(pogingen)]
        pogingen.append(code)
        if code != 200:
            raise urllib.error.HTTPError(req.full_url, code, "fout", {}, None)
        return Antwoord(b'{"value": [1]}')
    return urlopen


bron.time.sleep = lambda s: None
bron.urllib.request.urlopen = nep([500, 200])
gelijk(bron.odata("Zaak", {}), [1], "500 en dan goed")
pogingen.clear()
bron.urllib.request.urlopen = nep([404])
gelijk(bron.ophalen("https://x"), None, "404 geeft None")
pogingen.clear()
bron.urllib.request.urlopen = nep([400, 200])
gelijk(bron.odata("Zaak", {"$expand": "zwaar"}, terugval={}), [1], "terugval na 400")

print("\n".join(fouten) if fouten else "pipelinetest: goed")
sys.exit(1 if fouten else 0)
