"""Wat er in Brussel verandert aan de EU-wetten uit data/achtergrond.json (groep eu; agent_docs/pipeline/dagelijks.md): voorstellen die een wet wijzigen, voorstellen die zijn
aangenomen, de omzettingsdatum van richtlijnen en nieuwe besluiten over Nederland. Uit EUR-Lex (CELLAR, SPARQL, zonder sleutel).
Hoogstens één keer per dag. Gebruikt door fetch_tk.py (data/tk/europa.json); controle.py meldt wat niet meer klopt."""
import json
import re
import urllib.parse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import bron

LIJST = Path(__file__).resolve().parent.parent / "data" / "achtergrond.json"
SPARQL = "https://publications.europa.eu/webapi/rdf/sparql?"
TEKST, DATUM = "^^<http://www.w3.org/2001/XMLSchema#string>", "^^<http://www.w3.org/2001/XMLSchema#date>"
# shortcut: een voorstel dat de Commissie intrekt blijft staan als lopend; vraag de status van de procedure op zodra dat voorkomt
VANAF = "2024-06-01"  # begin van de huidige Commissie; een ouder voorstel dat nog loopt is een uitzondering
BLOK = 45  # de server weigert een vraag met meer nummers
KEREN = 6  # EUR-Lex gaf op 25 en 26 dec 2026 op dezelfde vraag 13, 15 of 47 rijen, zonder fout: vraag het vaker en neem alle rijen samen
NL_TITEL = """?e cdm:expression_belongs_to_work ?w ; cdm:expression_title ?t ;
 cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/NLD> ."""
MILIEU = re.compile(r"milieu|nitra(?:at|ten)|\bmest|klimaat|energie|natuur|habitat|waterkwal|waterbeleid|emissie|afval|stikstof|luchthaven|luchtkwal|landbouw|visserij|\bbodem|gewasbesch|biocide|pesticide|walstroom", re.I)


def vraag(tekst):
    """De rijen van een SPARQL-vraag als [{naam: waarde}]."""
    data = bron.get(SPARQL + urllib.parse.urlencode({"query": "PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>\n" + tekst}),
                    accept="application/sparql-results+json", timeout=30)
    return [{k: v["value"] for k, v in rij.items()} for rij in json.loads(data)["results"]["bindings"]]


def per_blok(nummers, tekst, soort=TEKST):
    """Dezelfde vraag voor alle nummers, in blokken; tekst begint na VALUES ?c."""
    nummers = sorted(nummers)
    vragen = [tekst.replace("@NUMMERS", "VALUES ?c {\n" + "\n".join(f'"{n}"{s}' for n in nummers[i:i + BLOK] for s in sorted({soort, TEKST})) + "\n}")
              for i in range(0, len(nummers), BLOK)]
    with ThreadPoolExecutor(3) as pool:
        rijen = [r for deel in pool.map(vraag, vragen * KEREN) for r in deel]
    return [dict(r) for r in dict.fromkeys(tuple(r.items()) for r in rijen)]


def lopend(voorstellen, aangenomen):
    """Per wet de voorstellen die nog niet zijn aangenomen, nieuwste eerst. Delen van een voorstel ("52025PC1030(01)") tellen als één.
    voorstellen: [{c: wet, x: voorstel, d: datum, p: procedure, t: titel}]; aangenomen: procedures en voorstellen (CELEX)."""
    uit = defaultdict(dict)
    for v in voorstellen:
        x = v["x"].split("(")[0]
        if x[5:7] == "PC" and not {v["p"], v["x"], x} & aangenomen:
            titel = re.sub(r"\s+", " ", v.get("t", "")) or uit[v["c"]].get(x, {}).get("titel", "")
            uit[v["c"]][x] = {"celex": x, "datum": v["d"], "procedure": v["p"], "titel": titel}
    return {c: sorted(xs.values(), key=lambda x: (x["datum"], x["celex"]), reverse=True) for c, xs in sorted(uit.items())}


def europa(vorig):
    docs = [d for d in json.loads(LIJST.read_text(encoding="utf-8"))["documenten"] if d["groep"] == "eu"]
    wetten = {c for d in docs for c in d.get("celex", [])}
    vandaag = date.today().isoformat()
    if vorig and vorig.get("opgehaald") == vandaag and vorig.get("wetten") == len(wetten):
        return vorig
    acts = {c for c in wetten if c[0] == "3"}
    voorstellen = per_blok(acts, f"""SELECT DISTINCT ?c ?x ?d ?p ?t WHERE {{ @NUMMERS
 ?y cdm:resource_legal_proposes_to_amend_resource_legal ?w0 . ?w0 cdm:resource_legal_id_celex ?c .
 ?y cdm:resource_legal_id_celex ?x ; cdm:work_date_document ?d ; cdm:work_part_of_dossier ?o .
 ?o cdm:procedure_code_interinstitutional_reference_procedure ?p .
 OPTIONAL {{ {NL_TITEL.replace("?w ", "?y ")} }} FILTER(?d > "{VANAF}"{DATUM}) }}""")
    if not voorstellen:  # dan klopt het antwoord niet: de stap mislukt en de vorige data blijft staan
        raise RuntimeError("EUR-Lex gaf geen voorstellen")
    # wat EUR-Lex nu weglaat blijft staan tot het is aangenomen; de nieuwe rijen gaan voor
    oud = vorig or {}
    voorstellen = [{"c": c, "x": x["celex"], "d": x["datum"], "p": x["procedure"], "t": x["titel"]} for c, xs in oud.get("herzien", {}).items() if c in acts for x in xs] + voorstellen
    eigen = per_blok(wetten - acts, """SELECT DISTINCT ?c ?d ?p WHERE { @NUMMERS
 ?w cdm:resource_legal_id_celex ?c ; cdm:work_date_document ?d ; cdm:work_part_of_dossier ?o .
 ?o cdm:procedure_code_interinstitutional_reference_procedure ?p }""")
    toen = {c: v for c, v in oud.get("voorstellen", {}).items() if c in wetten}
    eigen = [{"c": c, "d": v["datum"], "p": v["procedure"]} for c, v in toen.items()] + eigen
    af = defaultdict(set, {c: set(v["aangenomen"]) for c, v in toen.items()})
    for r in per_blok({v["p"] for v in voorstellen + eigen}, """SELECT DISTINCT ?c ?a WHERE { @NUMMERS
 ?o cdm:procedure_code_interinstitutional_reference_procedure ?c . ?y cdm:work_part_of_dossier ?o ; cdm:resource_legal_id_celex ?a .
 FILTER(STRSTARTS(STR(?a),"3")) }""", soort=""):
        af[r["c"]].add(r["a"])
    # niet elke aangenomen handeling hangt aan de procedure: kijk ook of een handeling het voorstel zelf vaststelt
    for r in per_blok({v["x"] for v in voorstellen} | wetten - acts, """SELECT DISTINCT ?c ?a WHERE { @NUMMERS
 ?v cdm:resource_legal_id_celex ?c . ?y cdm:resource_legal_adopts_resource_legal ?v ; cdm:resource_legal_id_celex ?a }"""):
        af[r["c"]].add(r["a"])
    omzetting = defaultdict(set)
    for r in per_blok({c for c in acts if c[5] == "L"}, "SELECT DISTINCT ?c ?d WHERE { @NUMMERS\n ?w cdm:resource_legal_id_celex ?c ; cdm:directive_date_transposition ?d }"):
        omzetting[r["c"]].add(r["d"])
    nederland = {r["c"]: r for r in vraag(f"""SELECT DISTINCT ?c ?d ?t WHERE {{ ?w cdm:resource_legal_id_celex ?c ; cdm:work_date_document ?d .
 {NL_TITEL} FILTER(?d > "2026-01-01"{DATUM}) FILTER(STRSTARTS(STR(?c),"3")) FILTER(CONTAINS(LCASE(STR(?t)),"nederland")) }}""") if MILIEU.search(r["t"])}
    return {
        "opgehaald": vandaag, "wetten": len(wetten), "herzien": lopend(voorstellen, {k for k, a in af.items() if a}),
        "voorstellen": {r["c"]: {"datum": r["d"], "procedure": r["p"], "aangenomen": sorted(af[r["p"]] | af[r["c"]])} for r in sorted(eigen, key=lambda r: r["c"])},
        "omzetting": {c: sorted(d) for c, d in sorted(omzetting.items())},
        "nederland": [{"celex": c, "datum": r["d"], "titel": re.sub(r"\s+", " ", r["t"])} for c, r in sorted(nederland.items())],
    }
