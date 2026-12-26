# MilieuRadar (repo milieubeleid-checker)

Eigenaar: Tobias. Een neutraal, actueel overzicht van Nederlands milieubeleid in de Tweede Kamer.
Statische site zonder build-stap (`index.html`, `assets/`), gevoed door een Python-pipeline
over de open data van de Tweede Kamer. GitHub Pages publiceert `main`.

<kritiek>
- Alle inhoud op de site is Nederlands. Alle fracties krijgen gelijk gewicht; neutraal, geen eigen oordeel.
- Geen gedachtestreepjes (em dashes) in teksten; gebruik haakjes of puntkomma's.
- Alleen desktop: ontwerp en controleer niets voor telefoonbreedte.
- Alleen Chrome: test en controleer alleen in Chrome (Tobias, 19 nov 2026); niet in Safari of Firefox.
- Elke wijziging aan het uiterlijk volgt `DESIGN.md`; dat gaat voor alles, ook voor skills.
- Nieuwe onderdelen bouw je direct met de maten, lettertypes en klassen uit DESIGN.md, "Standard sizes" (Tobias, 24 nov 2026);
  kies niets op het oog. Staat het er niet in: neem de rij die er het meest op lijkt, of vraag het en leg het antwoord daar vast.
  Vraagt Tobias een andere maat, pas dan de rij in die tabel aan en voer hem door op alle plekken met hetzelfde onderdeel.
- Kleur is wit, donkergroen, zwart (Tobias, 24 nov 2026; DESIGN.md, "Colour"): wit is inhoud, zwart is tekst en lijn,
  bosgroen (`--accent`) is kop, actie of "hier ben je", rood (`--alarm`) is alleen aandacht; enige uitzondering: in de stembalk is voor groen en tegen rood (Tobias, 15 dec 2026). Geen lichtgroen, geen grijze vlakken, geen nieuwe kleuren of tokens zonder te vragen.
- Zet niets terug wat Tobias heeft laten weghalen (zie "Bewust weg" onder Grenzen) zonder te vragen.
- Selectie te ruim of te krap: pas `pipeline/config.json` aan, nooit de data in `data/tk/`.
- Prioriteit: de wijziging van de Klimaatwet na de Klimaatzaak Bonaire. Zolang het wetsvoorstel geen Kamerstuknummer heeft,
  staan de mijlpalen alleen in `data/agenda.json`, elk met bron en citaat (zie "Eigen mijlpalen").
</kritiek>

Meer detail, automatisch geladen in de submap:
- `pipeline/CLAUDE.md`: welke data de pipeline ophaalt en waarom (sectoren, moties, stukken, teksten).
- `assets/CLAUDE.md`: pagina's, routes, tabellen en hun functies in `app.js`.

Naslag (lees bij de taak):
- `agent_docs/samenvatten.md`: debatten samenvatten met gehoord.de en het formaat van `data/debatten.json`.
- `agent_docs/uitstoot-grafiek.md`: het blok "Wat Nederland uitstoot" (`assets/milieu.js`).
- `agent_docs/zoekfunctie.md`: zoekindex en resultatenpagina (`assets/zoek.js`).
- `agent_docs/elk-uur.md`: hoe cron-job.org de Action elk uur start.
- `agent_docs/rapporten.md`: criteria en werkwijze voor de pagina Rapporten en de kolom "Rapport?" op Kamerbrieven.

## Commando's

| Doel | Commando |
|---|---|
| Kamerdata ophalen (geen AI) | `python3 pipeline/fetch_tk.py` |
| Alleen teksten van moties en amendementen | `python3 pipeline/fetch_tk.py --teksten` |
| Alleen rapporten herkennen aan de inhoud van bijlagen | `python3 pipeline/fetch_tk.py --rapporten` |
| Alleen toezeggingen | `python3 pipeline/fetch_tk.py --toezeggingen` |
| Kandidaten: brieven bij openstaande toezeggingen | `python3 pipeline/toezeggingbrieven.py <vanaf JJJJ-MM-DD>` |
| Kandidaten: zinnen in Kamerbrieven die een mijlpaal aankondigen | `python3 pipeline/mijlpaalkandidaten.py <vanaf JJJJ-MM-DD>` |
| Openstaand werk en alarm (geen AI; zelftest met `--test`) | `python3 pipeline/controle.py <uitvoer.md>` |
| Alleen lopende voorstellen voor EU-wetten (EUR-Lex) | `python3 pipeline/fetch_tk.py --europa` |
| Alleen begrotingen (pagina Begrotingen) | `python3 pipeline/fetch_tk.py --begrotingen` |
| Woorden van de volledige teksten, voor het zoeken (na `fetch_tk.py`) | `node pipeline/woorden.js` |
| Welke teksten welke relevante wet noemen (na `fetch_tk.py`) | `node pipeline/wetteksten.js` |
| Agendafeed `data/agenda.ics` | `node pipeline/maak_ics.js` |
| Onderwerpen in het `<noscript>`-blok van `index.html` | `node pipeline/noscript.js` |
| Versies `?v=<hash>` in `index.html` (na elke wijziging in `assets/`) | `node pipeline/versie.js` |
| Zoektest | `node tests/zoektest.js` |
| Ontwerptest (maten, letters, kleuren volgens DESIGN.md) | `node tests/ontwerptest.js` |
| Test selectie commissieverzoeken en rapporten | `python3 tests/verzoektest.py` |
| Test fase en stappen van een wetsvoorstel, moties bij vergaderingen, Agenda en Komt eraan, Kamervragen (`assets/regels.js`) | `node tests/regelstest.js` |
| Test pipeline-bouwstenen (sectoren, Kamerstuknummers, ministerie, samenvoegen, opnieuw proberen; geen netwerk) | `python3 tests/pipelinetest.py` |
| Aantal items zonder onderwerp | `node pipeline/noscript.js --zonder` |
| Site lokaal (poort 8765) | `preview_start` met naam `site` (`.claude/launch.json`) |

De Action `.github/workflows/update.yml` draait op werkdagen elk uur van 8 tot 19 (gestart door cron-job.org, zie `agent_docs/elk-uur.md`; GitHub-schema 05:17 en 17:17 UTC als vangnet) `fetch_tk.py`,
`maak_ics.js`, `woorden.js`, `wetteksten.js`, `noscript.js` en `versie.js`, en commit `data/tk`, `data/agenda.ics` en `index.html`.
De Action `.github/workflows/controle.yml` draait op werkdagen `controle.py` (data te oud of gekrompen, tests, openstaand werk, namen die bij geen Kamerlid horen, agenda, dode links) en werkt
het GitHub-issue met label `controle` bij; bij een alarm wordt de run rood en stuurt GitHub een mail.
`fetch_tk.py` heeft `pypdf` nodig (voorlopige teksten uit pdf).

## Architectuur

Zoek je een bestand of functie, of voeg je er een toe: `agent_docs/bestanden.md` (per bestand wat het doet en wie het schrijft).

- `pipeline/`: Python; `fetch_tk.py` is de run; in `data/tk/` schrijven alleen scripts.
- `data/*.json`: met de hand door Claude of Tobias (samenvattingen, mijlpalen, vaste documenten, onderwerpen, `niet-relevant.json`).
- `assets/`: de site; `app.js` laadt de data en is de router, `kern.js`, `tabel.js`, `regels.js` en `tags.js` zijn gedeeld, de rest is per pagina. `assets/vendor/` niet wijzigen.

## Werk de checker bij

Bij "werk de checker bij" (of "werk MilieuRadar bij"): lees eerst `agent_docs/bijwerken.md` en volg alle stappen (0 tot en met 6).

## Eigen mijlpalen (`data/agenda.json`, sinds 9 dec 2026)

Een mijlpaal is een verwachting van het kabinet met bron, geen eigen voorspelling. Toets: zou een campaigner er werk omheen plannen
(consultatiereactie, lobby, persmoment)? Alle drie moeten gelden:
1. Een besluit of een moment om mee te praten: een consultatie, een wetsvoorstel naar de Raad van State of de Kamer, een kabinetsbesluit
   over geld of maatregelen (Voorjaarsbesluitvorming), of een wettelijke termijn (vonnis, EU-recht).
2. Het verandert iets: een wet, een begroting of beleid dat koers zet (strategie, programma). Geen stuk dat alleen rapporteert.
3. Een verantwoordelijke bron noemt een datum of periode (Kamerbrief, vonnis, EU-tekst); de zin zelf staat in `citaat`.

Niet: Kamerdebatten en stemmingen (komen vanzelf), voortgangsbrieven, verzamelbrieven, antwoorden op Kamervragen, rapporten zonder besluit
(de KEV en dergelijke staan op Rapporten), toezeggingen om een brief te sturen. Hoogstens zo'n tien open mijlpalen.
Behaald (Tobias, 22 dec 2026): de mijlpaal verdwijnt vanzelf, zonder mail. Geef elke mijlpaal zonder wettelijke termijn daarom `behaald`: woorden die
allemaal in de titel van de verwachte brief of het begrotingsstuk staan (`isBehaald()` in `tags.js`; ontwerp, uitstel en reacties op verzoeken tellen niet).
Haal een behaalde mijlpaal bij het bijwerken ook uit `data/agenda.json`; bij uitstel: nieuwe datum, bron en citaat.
De site toont "volgens Kamerbrief van 4 dec 2026" met het citaat bij aanwijzen, verbergt items zonder bron en een vage datum zodra
die periode voorbij is (`eigenAgenda()` in `tags.js`). `controle.py` meldt items zonder bron, een nieuwere brief over hetzelfde
(`zoek`, `kamerstuk`) en een bron die langer dan 120 dagen niet is gecontroleerd; zet na nalezen `gecontroleerd`.

## Codestijl

- Vanilla JS zonder build-stap of framework; SVG zonder grafiekbibliotheek. Python 3.12 met de standaardbibliotheek (plus `pypdf`).
- Elk JS-bestand zit in een wrapper met lokale helpers (`const esc = (s) => …`). Hergebruik die; app.js heeft een eigen `esc`.
- Lijstpagina's volgen één tabelpatroon (`tabelPagina()`/`bindTabel()` met een definitie per pagina); filters, zoekterm
  en volgorde staan in de URL. Zie `assets/CLAUDE.md` en DESIGN.md, "Tables".
- Ontwerpwaarden alleen als tokens uit `assets/style.css`; geen inline `style=""`.
- Links naar documenten gaan naar tweedekamer.nl (`MRTags.tkUrl`), nooit naar `downloads/document` (dat slaat het bestand op).
- Teksten op de site: datums als `11 nov 2026`, cijfers in Nederlandse notatie (DESIGN.md, Rules, Typography 7).

## Grenzen

**Altijd**
- Schrijf toe aan de spreker ("volgens PRO") wat geen geverifieerd feit is.
- Controleer elke URL voordat je hem toevoegt aan `data/agenda.json` of `data/achtergrond.json`.
- Draai `node pipeline/versie.js` en `node tests/ontwerptest.js` voor elke commit die iets in `assets/` wijzigt.
- Commit en push naar `main` na elke afgeronde, gecontroleerde wijziging, zonder te vragen, tenzij Tobias anders zegt.
  Neem `.Rhistory` en `.claude/` niet mee, ook niet `.claude/skills/` (uit de repo sinds 17 dec 2026, Tobias).
- Vindt Tobias iets niet dat er wel is: voeg een synoniem toe in `data/zoeksynoniemen.json` en/of een regel in `tests/zoektest.js`.

**Eerst vragen**
- Iets uit "Bewust weg" terugzetten.
- De tekst van `OV_INTRO` in `assets/app.js` herschrijven (tekst van Tobias).
- Een nieuwe dependency, ook in `assets/vendor/`.
- Een transcript samenvatten van een minder relevant debat (kost 30k tot 60k tokens).

**Bewust weg** (op verzoek van Tobias; data blijft soms bestaan)
- Zelfgemaakte dossiers (sinds 13 nov 2026): geen eigen dossierindeling, -filters, -labels of -kaarten, en geen `dossiers`-veld in
  samenvattingen. De officiële Kamerstukdossiers hebben sinds 15 dec 2026, op verzoek, een eigen pagina (`#dossiers`).
- Pagina's of een tab per commissie (15 dec 2026): de Kamer noemt bij moties, amendementen en Kamervragen geen commissie. Het filter Commissie op Agenda blijft.
- Pagina Per fractie (de pagina Toezeggingen is sinds 22 dec 2026 terug, op verzoek, onder Documenten, "Vanuit het kabinet"), de abonneerknop van de agendafeed, de algemene sectorfilter.
- Op Overzicht: CO2-band, kerncijfers, Aandachtsdossier, Laatste samenvattingen, planetaire grenzen, Recente stemmingen
  en Nieuwste stukken als losse blokken (met `fetch_milieu.py`). Zie `agent_docs/uitstoot-grafiek.md` voor wat de grafiek bewust weglaat.
- Introteksten en ondertitels boven tabellen en op Agenda (ondertitels weer weg sinds 23 nov 2026); tellingen en introtekst op `#onderwerpen`. Uitzondering (Tobias, 17 dec 2026): één ondertitel op `#onderwerpen` en `#dossiers` die het verschil uitlegt en naar de ander linkt.
- Lichtgroen, overal (sinds 24 nov 2026).
- Grijze vlakken en het roze vlak onder de uitstootlijn (sinds 23 nov 2026).
- Het label "Nieuw" op `#onderwerpen` (sinds 23 nov 2026).
- De knop "Eerdere vergaderingen" op Agenda (sinds 23 nov 2026).
- De labels "Sluit over n dagen", "Stemming vandaag" en "Gesloten" op Agenda en in Komt eraan (sinds 24 nov 2026).
- De knoppen "Delen" en "Bekijk op OpenTK", en kopieerknoppen met alleen een icoon (22 dec 2026).
- De knop "Agenda inklappen" (en "Samenvatting", "Lijst inklappen") onderaan een uitgeklapte regel, en de 38 onderwerpen in het filter Onderwerp op Agenda: daar alleen de tien thema's (15 dec 2026).
- EU buiten de pagina EU-wetgeving en de regel op de themapagina's (Tobias, 22 dec 2026): geen EU-kolom op Wetsvoorstellen, geen EU-consultaties of -termijnen op Agenda, geen primair EU-recht, geen uitleg bij de groepsnamen.

**Vermijden**
- Handmatig bewerken van `data/tk/` (wordt elke run overschreven).
- Kleur of icoon per thema, sector of categorie (DESIGN.md).
- `graphify section` (crasht op deze graaf met een KeyError).

## Valkuilen

- Debatten van vóór april 2026 staan niet op gehoord.de; het verslag van de Kamer staat er wel (`data/tk/volledig/<activiteitnummer>.json`).
- Sleutels in de CBS-tabellen zijn soms met spaties opgevuld: filter met `startswith(...)`, niet met `eq`.
- De Titel van een motie in de TK-data is de titel van het dossier; zoektermen kijken daarom alleen naar het onderwerp.
- graphify kent alleen `function`-declaraties: helpers als `const esc = …` (138 in app.js, ook in zoek.js, tags.js,
  milieu.js) staan niet in de graaf. Zoek die met grep. Verbanden van app.js naar `esc()` in `noscript.js`
  zijn daardoor fout.
- Zie je een wijziging niet op de site: eerst hard herladen (Cmd+Shift+R); controleer of `versie.js` is gedraaid.
- `graphify-out/` staat niet in git.

## Skills to use

Use these installed skills whenever the situation fits. You don't need to be asked.

### ponytail: default for all coding work
- Use ponytail (full level) for every coding task: writing, fixing, refactoring and choosing dependencies.
- Make the smallest change that fully solves the task. Reuse what's already in the codebase, then the standard library, then dependencies already installed, before writing anything new.
- Mark any deliberate shortcut with a `shortcut:` comment that says when to come back to it.
- Before you say a change is done, run `/ponytail-review` on the diff.
- When asked to review the whole repo or find bloat, use `/ponytail-audit`.
- When asked what was put off for later, use `/ponytail-debt`.

### graphify: understand the codebase before searching it
- If `graphify-out/` exists, answer questions about architecture, how files relate, or "where is X" from the graph first (`graphify query`, `graphify path A B`, `graphify explain X`), before you grep or read many files.
- If `graphify-out/` doesn't exist and the task needs a wide understanding of the codebase, offer to run `/graphify .` first.
- After big structural changes (new modules, moved files), offer to rebuild the graph.
- In deze repo (`graphify-out/graph.json`; code in assets/*.js, pipeline/, tests/, de Action, plus CLAUDE.md, DESIGN.md,
  README.md en index.html; niet `data/tk/`, `assets/vendor/`, `data/debatten.json`):
  - Code: eerst `graphify query "<vraag>"`, dan alleen de aangewezen regels lezen. Verband: `graphify path "A" "B"`;
    één begrip: `graphify explain "ingediendBij"`.
  - Regels uit CLAUDE.md of DESIGN.md: `graphify query` geeft bestand en regel; lees dan alleen dat stuk met Read en offset.
  - Inhoud van de data (welke moties, welke debatten): niet de graaf, maar de JSON (`python3 -c` of `jq`).
  - `graphify-out/GRAPH_REPORT.md` alleen voor een breed overzicht.
  - Bijwerken: de git-hooks werken de code in de graaf na elke commit, merge en checkout bij (gratis). Binnen een sessie
    na codewijzigingen: `graphify update .`. Na wijzigingen in CLAUDE.md, DESIGN.md, README.md of index.html:
    `/graphify --update` (kost tokens). Een volledige herbouw is daarom zelden nodig.

### taste-skill: any frontend or web design work
- Use `taste-skill:design-taste-frontend` whenever you build, redesign, restyle or polish a page or UI, or when a page looks generic or "AI-made".
- Follow its checker and finish gate before handing over UI work.
- In deze repo gaat `DESIGN.md` voor: gebruik de skill als controle, niet voor zijn esthetiek (geen foto's, hero-animaties,
  shader-effecten of marketingopbouw). Spreken ze elkaar tegen, volg dan DESIGN.md.

### find-skills: when a task needs abilities I don't have
- If a task needs specialized knowledge that none of the skills above cover, use find-skills to look for an existing skill. Suggest it to me with its install count and source, and don't install anything without my OK.

## Over-engineering voorkomen

- Geen build-stap, bundler, framework, TypeScript of testframework toevoegen; `tests/zoektest.js` draait met kale `node`.
- Een nieuwe pagina met een lijst is een nieuwe definitie voor `tabelPagina()`, geen eigen tabelcode.
- Nieuwe selectieregels horen in `pipeline/config.json` als data, niet als uitzondering in de code.
- Geen configuratie-opties of abstracties "voor later"; DESIGN.md, "Known duplication" noemt wat ooit samengevoegd mag worden.
