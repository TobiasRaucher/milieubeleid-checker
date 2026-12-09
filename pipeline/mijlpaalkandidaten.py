#!/usr/bin/env python3
"""Zoekt in Kamerbrieven zinnen die een mijlpaal aankondigen; print kandidaten om te lezen, wijzigt niets.

Een kandidaat is een zin met een moment ("in het eerste kwartaal van 2027", "voor de zomer", "eind 2026") en een stap
die telt als mijlpaal (consultatie, wetsvoorstel, besluit, vaststellen van een strategie of programma; zie CLAUDE.md,
"Eigen mijlpalen"). Claude leest de kandidaten en zet alleen wat aan de regel voldoet in data/agenda.json, met de zin als citaat.
  python3 pipeline/mijlpaalkandidaten.py [vanaf JJJJ-MM-DD]
"""
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor

import fetch_tk
from toezeggingbrieven import tekst

MAAND = "januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december"
MOMENT = re.compile(rf"\b(?:(?:eerste|tweede|derde|vierde) kwartaal|Q[1-4]|voorjaar|zomer|najaar|eind|begin|medio|{MAAND}) (?:van )?20\d\d\b"
                    r"|\bvoorjaarsbesluitvorming\b|\bvoor de zomer\b|\bvoor het einde van (?:dit|het) jaar\b|\beind dit jaar\b|\bvolgend jaar\b", re.I)
STAP = re.compile(r"consultatie|wetsvoorstel|wetswijziging|Raad van State|in werking|besluitvorming|besluit|vastgesteld|vaststell"
                  r"|strategie|programma|actieplan|uitvoeringsagenda|routekaart|normering|ingangsdatum|termijn", re.I)
ZIN = re.compile(r"[^.!?]*[.!?]")


def zinnen(t):
    """Zinnen met een moment en een stap; zonder regeleinden en dubbele spaties."""
    t = re.sub(r"\s+", " ", t)
    return [z.strip() for z in ZIN.findall(t) if MOMENT.search(z) and STAP.search(z) and len(z) < 600]


def main():
    vanaf = sys.argv[1] if len(sys.argv) > 1 else "0000"
    lees = lambda p: json.loads((fetch_tk.OUT / p).read_text(encoding="utf-8"))
    al = {i.get("url") for i in json.loads((fetch_tk.OUT.parent / "agenda.json").read_text(encoding="utf-8"))["items"]}
    brieven = [s for s in lees("stukken.json") if s["soort"].startswith("Brief") and s.get("docId") and s["datum"] >= vanaf and s.get("link") not in al]
    with ThreadPoolExecutor(8) as pool:
        for s, t in zip(brieven, pool.map(tekst, brieven)):
            z = zinnen(t)
            if z:
                print(json.dumps({"brief": s["id"], "datum": s["datum"], "onderwerp": s.get("onderwerp") or s.get("titel"),
                                  "url": s.get("link"), "zinnen": z[:5]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
