"""Woo-besluiten van ministeries op open.overheid.nl (agent_docs/pipeline/dagelijks.md, "Woo-besluiten"). Een besluit staat daar als losse documenten: het besluit, de lijst
van documenten en de openbaar gemaakte documenten, vaak in delen. Hier wordt dat één item per besluit. Draait één keer per dag in fetch_tk.py.
robots.txt van de site sluit scripts uit; Tobias vraagt toestemming voor dit gebruik (23 dec 2026). Komt er een nee, haal dan de stap uit fetch_tk.py."""
import json
import re
import urllib.parse
from collections import defaultdict
from datetime import date, timedelta

import bron
from bron import log
from selectie import CONFIG, regex

ZOEK = "https://open.overheid.nl/overheid/openbaarmakingen/api/v0/zoek"
PAGINA = 50  # meer geeft de zoekdienst niet
TERUG = 14  # dagen die elke dag opnieuw worden gevraagd
SAMEN = 45  # dagen tussen twee documenten bij hetzelfde besluit; langer ertussen is een nieuw verzoek met dezelfde titel
VOLGORDE = ["Besluit", "Lijst van documenten", "Documenten", "Bijlage"]
ONZICHTBAAR = re.compile("[\u200b-\u200f\u2060-\u2064\ufeff]")

# "Documenten deel 1 bij tweede deelbesluit op Woo-verzoek over X" -> welk deelbesluit, en X; X is in alle documenten bij één besluit gelijk
_VERZOEK = re.compile(r"^(?P<voor>.*?)\bWo[ob][- ]?(verzoek(en)?|besluit(en)?|deelbesluit)\b(?P<na>.*)$", re.I)
_AANLOOP = re.compile(r"^[\s,:;-]*(?:(?:(?:inclusief|met|en|plus) )?(?:de )?(?:lijst van |openbaar gemaakte |bijbehorende |gelakte )*(?:documenten|bijlagen?|inventarislijst)(?:,? en (?:documenten|bijlagen?))?(?: deel \d+)?[\s,:;-]*)*"
                      r"(?:(?:over|inzake|naar|omtrent|betreffende|m\.?b\.?t\.?|met betrekking tot|van)\b)?[\s:]*(?:de |het )?", re.I)
_DEELBESLUIT = re.compile(r"\b(eerste|tweede|derde|vierde|vijfde|zesde|zevende|achtste|negende|tiende|\d+e|laatste|gedeeltelijk)\s+(?:en laatste )?(?:deel)?besluit", re.I)
_TELWOORD = {f"{i}e": w for i, w in enumerate("eerste tweede derde vierde vijfde zesde zevende achtste negende tiende".split(), 1)}


def schoon(t):
    return re.sub(r"\s+", " ", ONZICHTBAAR.sub("", t or "")).strip()


def ontleed(titel):
    """(onderwerp, deelbesluit, soort) uit de titel van een document; None als de titel geen Woo-verzoek noemt (losse bestanden)."""
    t = schoon(titel)
    m = _VERZOEK.match(t)
    if not m:
        return None
    over = _AANLOOP.sub("", m["na"], count=1).strip(" .")
    over = re.sub(r"^(?:inclusief|\d{1,2} \w+ \d{4})\b.*? over (?:informatie over )?", "", over, flags=re.I)
    if len(over) < 4 or over[0] in "-_":  # een bestandsnaam
        return None
    deel = _DEELBESLUIT.search(t)
    soort = ("Lijst van documenten" if re.match(r"(inventaris)?lijst", t, re.I) else "Documenten" if re.match(r"(gelakte |openbaar gemaakte )?documenten?\b", t, re.I)
             else "Bijlage" if re.match(r"bijlagen?\b", t, re.I) else "Besluit")
    deel = deel[1].lower() if deel else ""
    return over[0].upper() + over[1:], _TELWOORD.get(deel, deel), soort


def ophalen(vanaf):
    """De documenten van de gevolgde organisaties sinds vanaf, als {id, titel, omschrijving, datum, ministerie, link}."""
    vast = [("zoektekst", ""), ("informatiecategorie", "Woo-verzoeken en -besluiten"), ("publicatiedatumVan", f"{vanaf:%d-%m-%Y}"),
            ("sort", "publicatiedatum"), ("order", "desc"), ("aantalResultaten", PAGINA), *(("organisatie", o) for o in CONFIG["woo"]["organisaties"])]
    docs, start, totaal = {}, 0, 1
    while start < totaal:
        r = json.loads(bron.get(f"{ZOEK}?{urllib.parse.urlencode([*vast, ('start', start)])}", accept="application/json"))
        totaal, start = r["totaal"], start + PAGINA
        for x in (y["document"] for y in r["resultaten"]):
            docs[x["id"]] = {"id": x["id"], "titel": schoon(x["titel"]), "omschrijving": schoon(x.get("omschrijving")), "datum": x["openbaarmakingsdatum"],
                             "ministerie": re.sub("^ministerie van ", "", x["publisher"]), "link": x["pid"]}
    return docs


def besluiten(docs, sect, weg=()):
    """Eén item per besluit over milieubeleid, nieuwste eerst. Alleen de titel telt voor de trefwoorden: een omschrijving noemt te veel."""
    ook, niet = regex(CONFIG["woo"]["trefwoorden"]), regex(CONFIG["woo"]["uitsluiten"])
    groepen = defaultdict(list)
    for d in sorted(docs, key=lambda d: (d["datum"], d["id"])):
        o = ontleed(d["titel"])
        if not o or niet.search(o[0]) or not (sect.op_trefwoord(sect.schoon(o[0])) or ook.search(o[0])):
            continue
        reeks = groepen[(d["ministerie"], o[0].lower(), o[1])]
        if not reeks or date.fromisoformat(d["datum"]) - date.fromisoformat(reeks[-1][-1][0]["datum"]) > timedelta(SAMEN):
            reeks.append([])
        reeks[-1].append((d, o))
    uit = []
    for groep in (g for reeks in groepen.values() for g in reeks):
        groep.sort(key=lambda x: VOLGORDE.index(x[1][2]))  # het besluit voorop
        eerste, (onderwerp, deel, _) = groep[0]
        ident = min((d["datum"], d["id"]) for d, _ in groep)[1]  # blijft gelijk als er later documenten bij komen
        if f"woo:{ident}" in weg:
            continue
        uit.append({"id": ident, "onderwerp": onderwerp, "deelbesluit": deel, "ministerie": eerste["ministerie"], "datum": eerste["datum"],
                    "omschrijving": eerste["omschrijving"], "documenten": [{k: d[k] for k in ("id", "titel", "datum", "link")} for d, _ in groep]})
    return sorted(uit, key=lambda x: (x["datum"], x["id"]), reverse=True)


def woo(start, sect, weg, vorig):
    """De lijst van data/tk/woo.json. Zonder vorige lijst alles sinds start, anders de laatste dagen erbij; na de eerste run van de dag niets.
    shortcut: een document dat een ministerie weer weghaalt blijft staan; gooi woo.json weg (ook na nieuwe trefwoorden), dan komt alles opnieuw."""
    if vorig and not bron.VOLLEDIG:
        return vorig
    oud = {d["id"]: {**d, "ministerie": x["ministerie"], "omschrijving": x["omschrijving"]} for x in vorig for d in x["documenten"]}
    vanaf = date.fromisoformat(max(x["datum"] for x in vorig)) - timedelta(TERUG) if vorig else date.fromisoformat(start)
    uit = besluiten({**oud, **ophalen(vanaf)}.values(), sect, weg)
    log(f"== {len(uit)} Woo-besluiten over milieu")
    return uit
