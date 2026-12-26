"""Kloppen de docs nog met de code? Elke functie, klasse, token, constante en elk bestand dat een .md tussen `backticks` noemt moet bestaan,
elk bestand met regels moet in zijn index staan en elk codebestand in agent_docs/bestanden.md. Test alleen namen, niet of de uitleg klopt."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
lees = lambda p: (ROOT / p).read_text(encoding="utf-8")
lijst = lambda *patronen: sorted(str(f.relative_to(ROOT)) for p in patronen for f in ROOT.glob(p))

CODE = "\n".join(map(lees, lijst("assets/*.js", "assets/*.css", "pipeline/*.py", "pipeline/*.js", "pipeline/*.json", "tests/*.js", "tests/pipelinetest.py",
                                 "tests/verzoektest.py", ".github/workflows/*.yml") + ["index.html", ".gitignore"]))
DOCS = lijst("*.md", "assets/*.md", "pipeline/*.md", "agent_docs/**/*.md")
DOCS = [d for d in DOCS if not d.startswith("plan-")]  # plannen beschrijven wat er nog niet is
NAMEN = [r"(?:\w+\.)*([A-Za-z_]\w{2,})\(.*", r"\.([a-z][\w-]{2,})", r"(--[a-z][\w-]+)", r"([A-Z][A-Z_]{3,})"]  # functie(), .klasse, --token, CONSTANTE
PAD = r"(?:assets|pipeline|agent_docs|tests|data|\.github)/[\w./-]+\.\w+"


def fouten_in(doc, tekst, code=CODE):
    fouten = []
    for stuk in dict.fromkeys(re.findall(r"`([^`\n]+)`", tekst)):
        if re.fullmatch(PAD, stuk):
            if not (ROOT / stuk).exists() and Path(stuk).name not in code:
                fouten.append(f"{doc}: bestand `{stuk}` bestaat niet")
            continue
        for patroon in NAMEN:
            m = re.fullmatch(patroon, stuk)
            if m and not (ROOT / stuk).exists() and not re.search(rf"(?<![\w-]){re.escape(m[1])}(?![\w-])", code):
                fouten.append(f"{doc}: `{stuk}` staat niet in de code")
    return fouten


# zelftest: een naam die niet bestaat valt op, een bestaande niet
assert fouten_in("x", "`bestaatNiet()` en `.weg-ermee`", "function welWaar() {}") == ["x: `bestaatNiet()` staat niet in de code", "x: `.weg-ermee` staat niet in de code"]
assert fouten_in("x", "`welWaar(a)`", "function welWaar() {}") == []

fouten = [f for d in DOCS for f in fouten_in(d, lees(d))]
for index, patroon in {"assets/CLAUDE.md": "agent_docs/paginas/*.md", "pipeline/CLAUDE.md": "agent_docs/pipeline/*.md"}.items():
    fouten += [f"{index}: noemt `{Path(f).name}` niet" for f in lijst(patroon) if f"{Path(f).name}`" not in lees(index)]
fouten += [f"agent_docs/bestanden.md: `{f}` ontbreekt" for f in lijst("assets/*.js", "pipeline/*.py", "pipeline/*.js") if f"`{f}`" not in lees("agent_docs/bestanden.md")]

print("\n".join(fouten) if fouten else f"docstest: goed ({len(DOCS)} bestanden)")
sys.exit(1 if fouten else 0)
