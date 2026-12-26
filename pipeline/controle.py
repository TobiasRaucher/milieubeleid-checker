#!/usr/bin/env python3
"""Controleert de stand van MilieuRadar zonder AI: alarm, openstaand werk, agenda en links. Wijzigt niets in data/.

  python3 pipeline/controle.py <uitvoer.md>    schrijft de tekst van het GitHub-issue; eindigt met 1 bij een alarm
  python3 pipeline/controle.py --test          zelftest
"""
import json
import re
import subprocess
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import unicodedata

import kalender
from kamerleden import sleutel as kamerlid_sleutel

ROOT = Path(__file__).resolve().parent.parent


def agenda_sleutel(datum, titel):
    """Zelfde regel als MRTags.agendaSleutel (assets/tags.js): kleine letters zonder accenten, de eerste 20 tekens."""
    t = "".join(c for c in unicodedata.normalize("NFKD", titel or "") if not "\u0300" <= c <= "\u036f").lower()
    return f"{datum or ''}|{t[:20]}"
NL = ZoneInfo("Europe/Amsterdam")
MAX_UREN = 24          # langer geen nieuwe data: alarm
MAX_DALING = 0.10      # grotere daling van een aantal in meta.json in een dag: alarm
TERUG_DAGEN = 30       # zo ver kijken we terug voor debatten zonder samenvatting of koppeling
BRON_DAGEN = 120       # zo lang geldt een gecontroleerde bron van een eigen mijlpaal
CONSULTATIE_DAGEN = 7  # zo lang staat een nieuwe consultatie die niet is gekozen in het issue
TESTS = [["node", "tests/zoektest.js"], ["node", "tests/ontwerptest.js"], ["node", "tests/regelstest.js"],
         [sys.executable, "tests/verzoektest.py"], [sys.executable, "tests/pipelinetest.py"],
         [sys.executable, "tests/docstest.py"]]


def lees(pad):
    return json.loads((ROOT / pad).read_text(encoding="utf-8"))


def netjes(t):
    """Titel uit de data als platte tekst: geen opmaak, html of @vermelding in het issue."""
    return re.sub(r"([\\`*_\[\]<>#|])", r"\\\1", re.sub(r"\s+", " ", t or "")).replace("@", "@​").strip()


def te_oud(bijgewerkt, nu):
    """Geen run in het weekend: op zaterdag, zondag en maandagochtend (Nederlandse tijd) tellen die dagen niet mee."""
    uren = (nu - datetime.fromisoformat(bijgewerkt)).total_seconds() / 3600
    lokaal = nu.astimezone(NL)
    weekend = lokaal.weekday() >= 5 or (lokaal.weekday() == 0 and lokaal.hour < 12)
    return uren > MAX_UREN + (48 if weekend else 0)


def gedaald(oud, nieuw):
    return [f"`{k}` daalde in een dag van {oud[k]} naar {nieuw.get(k, 0)}" for k in oud
            if k.startswith("aantal") and oud[k] and nieuw.get(k, 0) < oud[k] * (1 - MAX_DALING)]


def verlopen(datum, vandaag):
    """datum: JJJJ-MM-DD, JJJJ-MM, JJJJ-Qn, JJJJ-voorjaar of leeg (nog niet bekend)."""
    d = datum or ""
    if re.fullmatch(r"\d{4}-\d\d(-\d\d)?", d):
        return d < vandaag[:len(d)]
    m = re.fullmatch(r"(\d{4})-(Q[1-4]|voorjaar)", d)
    if not m:
        return False
    eind = "05" if m[2] == "voorjaar" else f"{int(m[2][1]) * 3:02d}"  # zoals sortKey() op de site: voorjaar loopt tot eind mei
    return f"{m[1]}-{eind}" < vandaag[:7]


def mijlpalen(items, stukken, vandaag):
    """Eigen mijlpalen (data/agenda.json): zonder volledige bron (de site toont ze dan niet), met een nieuwere brief over
    hetzelfde (Kamerstuk of een woord uit "zoek" in titel of onderwerp), of met een bron die al lang niet is gecontroleerd.
    "gecontroleerd" (JJJJ-MM-DD) zet je na het nalezen; tot die dag telt een brief niet als nieuwer."""
    zonder, nieuwer, oud = [], [], []
    grens = (datetime.fromisoformat(vandaag) - timedelta(days=BRON_DAGEN)).date().isoformat()
    for i in items:
        naam = f"{i.get('datum')} {netjes(i.get('titel'))}"
        if not all(i.get(k) for k in ("url", "bron", "brondatum", "citaat")):
            zonder.append(naam)
            continue
        sinds = max(i["brondatum"], i.get("gecontroleerd") or "")
        if sinds < grens:
            oud.append(f"{naam} (bron {i['brondatum']})")
        woorden = [w.lower() for w in i.get("zoek", [])]
        for s in stukken:
            if s["datum"] <= sinds or not s["soort"].startswith("Brief") or s.get("link") == i["url"]:
                continue
            t = f"{s.get('titel') or ''} {s.get('onderwerp') or ''}".lower()
            if (i.get("kamerstuk") and str(s.get("kamerstuk") or "").startswith(str(i["kamerstuk"]))) or any(w in t for w in woorden):
                nieuwer.append(f"{naam}: brief van {s['datum']} {netjes(s.get('onderwerp') or s.get('titel'))} ({s.get('link')})")
    return zonder, nieuwer, oud


def eu_wetgeving(docs, europa, weg, vandaag):
    """EU-wetgeving (groep eu in data/achtergrond.json) naast wat EUR-Lex geeft (data/tk/europa.json): een latere omzettingsdatum, een aangenomen
    voorstel, een nieuwe handeling over Nederland en een verlopen of oud plan. Klopt een melding niet: de sleutel erachter in data/niet-relevant.json."""
    uit, bekend = [], {c for d in docs for c in d.get("celex", [])}
    grens = (datetime.fromisoformat(vandaag) - timedelta(days=BRON_DAGEN)).date().isoformat()
    for d in docs:
        eigen = {t["datum"] for t in d.get("termijnen", []) if t.get("omzetting")}
        for c in d.get("celex", []) if eigen else []:
            uit += [f"{d['titel']}: EUR-Lex noemt een nieuwe omzettingsdatum, {x} (`eu:{c}:{x}`)" for x in europa.get("omzetting", {}).get(c, []) if x > max(eigen) and f"eu:{c}:{x}" not in weg]
        aangenomen = [a for c in d.get("celex", []) for a in europa.get("voorstellen", {}).get(c, {}).get("aangenomen", [])]
        if d["soort"] == "Voorstel" and aangenomen:
            uit.append(f"{d['titel']}: het voorstel is aangenomen ({', '.join(aangenomen)}); maak er een richtlijn of verordening van")
        for p in d.get("plan", []):
            if verlopen(p.get("datum"), vandaag):
                uit.append(f"{d['titel']}: plan verlopen, {p['datum']} {netjes(p['tekst'])}")
            elif max(p["brondatum"], p.get("gecontroleerd") or "") < grens:
                uit.append(f"{d['titel']}: plan langer dan {BRON_DAGEN} dagen niet gecontroleerd, {netjes(p['tekst'])} (bron {p['brondatum']})")
    uit += [f"Nieuwe handeling over Nederland: {x['datum']} {netjes(x['titel'])} (`eu:{x['celex']}`)" for x in europa.get("nederland", [])
            if x["celex"] not in bekend and f"eu:{x['celex']}" not in weg]
    return uit


def leden_onbekend(namen, leden, start):
    """Namen met een fractie bij de stukken en vergaderingen van deze Kamerperiode die bij geen Kamerlid horen: dan mist de site een link en een telling."""
    bekend = {kamerlid_sleutel(l["naam"]) for l in leden}
    return sorted({f"{netjes(i['naam'])} ({netjes(i['fractie'])})" for datum, i in namen if i.get("fractie") and (datum or "") >= start and kamerlid_sleutel(i["naam"]) not in bekend})


def meta_van_gisteren(nu):
    """meta.json zoals die een dag geleden in git stond; None als de geschiedenis of het bestand er niet is."""
    git = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    commit = git("rev-list", "-1", f"--before={(nu - timedelta(days=1)).isoformat()}", "HEAD")
    inhoud = commit and git("show", f"{commit}:data/tk/meta.json")
    return json.loads(inhoud) if inhoud else None


def link_fout(url):
    """(url, 'dood' of 'onbekend', reden), of None als de link werkt. Een site die ons weigert is niet dood."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (linkcontrole)"}), timeout=30):
            return None
    except urllib.error.HTTPError as e:
        return url, "dood" if e.code in (404, 410) else "onbekend", str(e.code)
    except Exception as e:
        return url, "onbekend", type(e).__name__


def blok(kop, regels, leeg="Niets."):
    return f"## {kop}\n\n" + ("\n".join(f"- {r}" for r in regels) or leeg) + "\n"


def main(uitvoer):
    nu = datetime.now(timezone.utc)
    vandaag = nu.astimezone(NL).date().isoformat()

    alarm = []
    meta = lees("data/tk/meta.json")
    if not meta.get("bijgewerkt"):
        alarm.append("De laatste keer ophalen is mislukt")
    elif te_oud(meta["bijgewerkt"], nu):
        alarm.append(f"Geen nieuwe data sinds {meta['bijgewerkt']}: kijk bij cron-job.org en in het tabblad Actions")
    alarm += [f"Fout bij het ophalen: {netjes(str(f))}" for f in meta.get("fouten", [])]
    oud = meta_van_gisteren(nu)
    alarm += gedaald(oud, meta) if oud else ["Geen meta.json van een dag geleden gevonden: daling niet gecontroleerd"]
    for t in TESTS:
        r = subprocess.run(t, cwd=ROOT, capture_output=True, text=True)
        if r.returncode:
            alarm.append(f"`{t[1]}` faalt: {netjes(((r.stdout + r.stderr).strip().splitlines() or ['geen uitvoer'])[-1])}")

    activiteiten = lees("data/tk/activiteiten.json")
    debatten = lees("data/debatten.json")["debatten"]
    gekoppeld = lees("data/gehoord.json")["debatten"]
    samengevat = {n for d in debatten for n in [d.get("activiteit"), *(d.get("extraActiviteiten") or [])]}
    vanaf = (nu - timedelta(days=TERUG_DAGEN)).date().isoformat()
    zonder = [a for a in activiteiten if a["Status"] == "Uitgevoerd" and not a["Soort"].startswith("Inbreng")
              and (a.get("Datum") or "")[:10] >= vanaf and a["Nummer"] not in samengevat]
    regel = lambda a: f"{a['Datum'][:10]} {netjes(a['Soort'])}: {netjes(a['Onderwerp'])} (`{a['Nummer']}`)"
    niets = [regel(a) for a in zonder if a["Nummer"] not in gekoppeld]
    alleen_link = [regel(a) for a in zonder if a["Nummer"] in gekoppeld]

    beoordeeld = lees("data/rapporten.json")["beoordeeld"]
    rapporten = {b["id"]: f"{s['datum']} {netjes(b['titel'])} (`{b['id']}`)" for s in lees("data/tk/stukken.json")
                 for b in s.get("bijlagen", []) if b.get("rapport") and b["id"] not in beoordeeld}
    zonder_tag = subprocess.run(["node", "pipeline/noscript.js", "--zonder"], cwd=ROOT, capture_output=True, text=True, check=True)

    items = lees("data/agenda.json")["items"]
    oud_item = [f"{i['datum']} {netjes(i['titel'])}" for i in items if verlopen(i.get("datum"), vandaag)]
    in_kamer = {agenda_sleutel((a.get("Datum") or "")[:10], a["Onderwerp"]) for a in activiteiten}
    dubbel = [f"{i['datum']} {netjes(i['titel'])}" for i in items
              if i.get("datum") and agenda_sleutel(i["datum"], i["titel"]) in in_kamer]

    m_zonder, m_nieuwer, m_oud = mijlpalen(items, lees("data/tk/stukken.json"), vandaag)

    eu = eu_wetgeving([d for d in lees("data/achtergrond.json")["documenten"] if d["groep"] == "eu"], lees("data/tk/europa.json"),
                      set(lees("data/niet-relevant.json")["sleutels"]), vandaag)

    namen = [(z.get("gestartOp"), i) for z in lees("data/tk/zaken.json") for i in z.get("indieners") or []] \
        + [(s["datum"], i) for s in lees("data/tk/stukken.json") for i in s.get("indieners") or []] \
        + [(a.get("Datum"), i) for a in activiteiten if a["Status"] == "Uitgevoerd" for i in a.get("deelnemers") or []]
    leden = leden_onbekend(namen, lees("data/tk/kamerleden.json"), lees("pipeline/config.json")["startdatum"])

    try:
        consultaties = [f"{x['stappen']['start']} {netjes(x['titel'])} ({x['link']}, `kalender:ic-{kalender.ic_id(x['link'])}`)" for x in kalender.niet_gekozen(
            kalender.open_consultaties(), lees("data/tk/kalender.json"), set(lees("data/niet-relevant.json")["sleutels"]), (nu - timedelta(days=CONSULTATIE_DAGEN)).date().isoformat())]
    except Exception as e:  # internetconsultatie.nl is even weg: geen reden om de rest niet te controleren
        consultaties = [f"Niet gecontroleerd: {type(e).__name__}"]

    urls = sorted({u for f in ("agenda", "achtergrond")
                   for u in re.findall(r'"(https?://[^"\s]+)"', (ROOT / f"data/{f}.json").read_text(encoding="utf-8"))})
    with ThreadPoolExecutor(4) as pool:
        fouten = [x for x in pool.map(link_fout, urls) if x]
    links = lambda soort: [f"{u} ({reden})" for u, s, reden in fouten if s == soort]

    tekst = "\n".join([
        f"Stand van {nu.astimezone(NL):%d-%m-%Y %H:%M} (Nederlandse tijd). Dit issue wordt elke werkdag vanzelf bijgewerkt door `pipeline/controle.py`.\n",
        blok("Alarm", alarm, "Alles in orde."),
        blok(f"Vergaderingen zonder samenvatting en zonder koppeling met gehoord.de (laatste {TERUG_DAGEN} dagen)", niets),
        blok(f"Wel gekoppeld, niet samengevat (laatste {TERUG_DAGEN} dagen)", alleen_link),
        blok("Rapporten te beoordelen", rapporten.values()),
        blok("Onderwerpen", [netjes(zonder_tag.stdout.strip())]),
        blok("Agenda: verlopen", oud_item),
        blok("Agenda: staat ook in de Kamerdata", dubbel),
        blok("Mijlpalen zonder volledige bron (niet op de site)", m_zonder),
        blok("Mijlpalen: nieuwere brief, lees na en zet daarna gecontroleerd", m_nieuwer),
        blok(f"Mijlpalen: bron langer dan {BRON_DAGEN} dagen niet gecontroleerd", m_oud),
        blok("EU-wetgeving", eu),
        blok(f"Nieuwe internetconsultaties die niet op de site staan (laatste {CONSULTATIE_DAGEN} dagen): gaat er een over milieu, voeg dan een woord toe aan kalender.trefwoorden in config.json", consultaties),
        blok("Kamerleden: naam niet herkend", leden),
        blok(f"Dode links ({len(urls)} gecontroleerd)", links("dood")),
        blok("Links die niet te controleren waren", links("onbekend")),
    ])
    Path(uitvoer).write_text(tekst[:60000], encoding="utf-8")  # GitHub staat 65536 tekens toe
    print(tekst)
    return 1 if alarm else 0


def test():
    t = lambda s: datetime.fromisoformat(s)
    assert not te_oud("2026-11-25T13:00:00+00:00", t("2026-11-25T15:00:00+00:00"))
    assert te_oud("2026-11-24T13:00:00+00:00", t("2026-11-25T15:00:00+00:00"))
    assert not te_oud("2026-11-27T18:00:00+00:00", t("2026-11-30T07:00:00+00:00"))  # vrijdagavond tot maandagochtend
    assert te_oud("2026-11-27T18:00:00+00:00", t("2026-11-30T15:00:00+00:00"))
    assert gedaald({"aantalZaken": 100, "status": "ok"}, {"aantalZaken": 89}) and not gedaald({"aantalZaken": 100}, {"aantalZaken": 91})
    assert gedaald({"aantalZaken": 100}, {})
    for d, uit in {"2026-11-24": True, "2026-11-25": False, "2026-10": True, "2026-11": False, "2026-Q3": True, "2026-Q4": False,
                   "2026-voorjaar": True, "2027-voorjaar": False, None: False}.items():
        assert verlopen(d, "2026-11-25") is uit, d
    assert verlopen("2026-voorjaar", "2026-06-01") and not verlopen("2026-voorjaar", "2026-05-31")  # voorjaar loopt tot eind mei
    b = {"url": "u", "bron": "Kamerbrief", "brondatum": "2026-12-04", "citaat": "c"}
    st = [{"datum": "2026-12-05", "soort": "Brief regering", "titel": "Klimaatzaak Bonaire", "link": "l1"},
          {"datum": "2026-12-04", "soort": "Brief regering", "titel": "Klimaatzaak Bonaire", "link": "l2"},
          {"datum": "2026-12-06", "soort": "Antwoord schriftelijke vragen", "titel": "Bonaire", "link": "l3"},
          {"datum": "2026-12-07", "soort": "Brief regering", "titel": "Iets", "kamerstuk": "36169-12", "link": "l4"}]
    z, n, o = mijlpalen([{**b, "titel": "A", "zoek": ["bonaire"], "kamerstuk": "36169"}, {"titel": "B"},
                         {**b, "titel": "C", "zoek": ["bonaire"], "gecontroleerd": "2026-12-08"}, {**b, "titel": "D", "brondatum": "2026-01-01"}], st, "2026-12-09")
    assert z == ["None B"] and len(n) == 2 and "(l1)" in n[0] and "(l4)" in n[1] and o == ["None D (bron 2026-01-01)"], (z, n, o)
    eu = [{"titel": "A", "soort": "Richtlijn", "celex": ["32000L0001"], "termijnen": [{"datum": "2027-01-01", "omzetting": True}], "plan": [
              {"tekst": "p1", "datum": "2026-11", "brondatum": "2026-10-01"}, {"tekst": "p2", "datum": None, "brondatum": "2026-01-01"},
              {"tekst": "p3", "datum": "2027-Q1", "brondatum": "2026-01-01", "gecontroleerd": "2026-12-01"}]},
          {"titel": "B", "soort": "Voorstel", "celex": ["52025PC0001"]}, {"titel": "C", "soort": "Richtlijn", "celex": ["32000L0002"]}]
    uit = eu_wetgeving(eu, {"omzetting": {"32000L0001": ["2026-01-01", "2028-01-01"], "32000L0002": ["2028-01-01"]}, "voorstellen": {"52025PC0001": {"aangenomen": ["32026L0009"]}},
                            "nederland": [{"celex": c, "datum": "2026-12-20", "titel": "T"} for c in ("32026D0001", "32026D0002", "32000L0001")]}, {"eu:32026D0002"}, "2026-12-22")
    assert len(uit) == 5 and all(w in u for w, u in zip(("2028-01-01", "p1", "p2", "aangenomen", "eu:32026D0001"), uit)), uit
    i = lambda naam, fractie="VVD": ("2026-01-01", {"naam": naam, "fractie": fractie})
    assert leden_onbekend([i("C.A. (Chris) Jansen"), i("S. Dekker"), i("J. Minister", None), ("2020-01-01", {"naam": "O. Oud", "fractie": "VVD"})],
                          [{"naam": "C.A. Jansen"}, {"naam": "R.J. Dekker"}], "2025-11-12") == ["S. Dekker (VVD)"]
    assert netjes("a@b [x](y)\n<i>") == "a@​b \\[x\\](y) \\<i\\>"
    print("controle: goed")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(test() if sys.argv[1] == "--test" else main(sys.argv[1]))
