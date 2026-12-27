# MilieuRadar (repo milieubeleid-checker)

Eigenaar: Tobias. Een neutraal, actueel overzicht van Nederlands milieubeleid in de Tweede Kamer.
Statische site zonder build-stap (`index.html`, `assets/`), gevoed door een Python-pipeline
over de open data van de Tweede Kamer. GitHub Pages publiceert `main`.

<kritiek>
- Antwoord Tobias in de taal van zijn laatste bericht (Nederlands of Engels), in gewone woorden. De docs zijn Nederlands, `DESIGN.md` en de delen "Ontwerp" Engels; hou dat per bestand zo.
- Alle inhoud op de site is Nederlands. Alle fracties krijgen gelijk gewicht; neutraal, geen eigen oordeel.
- Geen gedachtestreepjes (em dashes) in teksten; gebruik haakjes of puntkomma's.
- Alleen desktop: ontwerp en controleer niets voor telefoonbreedte.
- Alleen Chrome: test en controleer alleen in Chrome (Tobias, 19 nov 2026); niet in Safari of Firefox.
- Elke wijziging aan het uiterlijk volgt `DESIGN.md`; dat gaat voor alles, ook voor skills. Lees vooraf "Adding or changing something" (de stijl in het kort, en wanneer je eerst een proefbeeld laat zien). Maten, letters en klassen komen uit "Standard sizes", niets op het oog.
  Vraagt Tobias een andere maat, pas dan de rij in die tabel aan en voer hem door op alle plekken met hetzelfde onderdeel.
- Kleur is wit, donkergroen, zwart, en rood alleen voor aandacht (DESIGN.md, "Colour"). Geen nieuwe kleuren of tokens zonder te vragen.
- Zet niets terug wat Tobias heeft laten weghalen (zie "Bewust weg" onder Grenzen) zonder te vragen.
- Selectie te ruim of te krap: pas `pipeline/config.json` aan, nooit de data in `data/tk/`.
- Prioriteit: de wijziging van de Klimaatwet na de Klimaatzaak Bonaire. Zolang het wetsvoorstel geen Kamerstuknummer heeft,
  staan de mijlpalen alleen in `data/agenda.json`, elk met bron en citaat (zie "Eigen mijlpalen").
</kritiek>

Meer detail, automatisch geladen in de submap:
- `pipeline/CLAUDE.md`: wat voor de hele pipeline geldt (sectoren, relevantiepoort) en welk bestand in `agent_docs/pipeline/` je per bron eerst leest.
- `assets/CLAUDE.md`: wat voor alle pagina's geldt (kop, tabelpatroon, documentweergave, adressen) en welk bestand in `agent_docs/paginas/` je per pagina eerst leest.

Naslag (lees bij de taak):
- `agent_docs/samenvatten.md`: debatten samenvatten met gehoord.de en het formaat van `data/debatten.json`.
- `agent_docs/uitstoot-grafiek.md`: de grafiek "Hoe staan we ervoor?" op `#uitstoot` (`assets/milieu.js`).
- `agent_docs/zoekfunctie.md`: zoekindex en resultatenpagina (`assets/zoek.js`).
- `agent_docs/elk-uur.md`: hoe cron-job.org de Action elk uur start.
- `agent_docs/worktree.md`: werken in een eigen worktree, met voorbeeldserver en opruimen.
- `agent_docs/rapporten.md`: criteria en werkwijze voor de pagina Rapporten en de kolom "Rapport?" op Kamerbrieven.

## Samen met andere chats

Vaak werken meer chats tegelijk in deze map, en de Action commit elk uur op `main`.
- `git pull --rebase` voordat je begint en vlak voordat je pusht. Weigert git door wijzigingen van een andere chat: `git pull --rebase --autostash`.
- Kijk vooraf met `git status` wat er al openstaat; dat is van een andere chat of van Tobias. Niet meecommitten, niet terugdraaien.
- Zet alleen je eigen bestanden klaar, met naam (nooit `git add -A` of `git commit -a`).
- Een grote wijziging (meerdere pagina's, of langer dan een uur werk) doe je in een eigen worktree, zie `agent_docs/worktree.md`.
- Conflict in de `?v=`-regels van `index.html`: neem de versie van `main` en draai `node pipeline/versie.js`. Conflict in `data/tk/`: neem de versie van `main`.
- `plan-*.md` zijn voorstellen, geen beschrijving van de site: lees ze alleen als Tobias ernaar vraagt. Is een plan gebouwd, zet de afspraken in de docs en haal het plan weg.

## Klaar is

Een wijziging is pas klaar als dit is gedaan, in deze volgorde:
1. Alle tests goed (zie Commando's); bij een wijziging in `assets/` eerst `node pipeline/versie.js`.
2. Zichtbaar op de site: zelf bekeken in Chrome, met een screenshot; de console zonder nieuwe fouten.
3. De docs kloppen weer (zie hieronder), in dezelfde commit.
4. Bij code: `/ponytail-review` op de diff.
5. `git pull --rebase`, commit en push naar `main`, zonder te vragen, tenzij Tobias anders zegt.
6. In het antwoord: wat er is veranderd, en wat niet is gedaan of niet is gecontroleerd.

## Waar leg je iets vast

| Wat | Waar |
|---|---|
| Ontwerp voor de hele site (maat, kleur, knop) | `DESIGN.md` |
| Lijsten, tabellen, uitgeklapte rijen, documentvenster | `agent_docs/paginas/tabellen.md` |
| Hoe één pagina werkt of eruitziet | haar bestand in `agent_docs/paginas/` |
| Welke data binnenkomt en waarom | `agent_docs/pipeline/`; de selectie zelf in `pipeline/config.json` |
| Iets wat Tobias weg wil en niet terug | "Bewust weg" hieronder |
| Nieuw bestand, of een andere taak ervoor | `agent_docs/bestanden.md` |
| Geparkeerd idee of voorkeur van Tobias zonder regel voor de site | geheugen, niet de repo |

Schrijf de regel zoals hij nu is, op één plek, zonder datum of wat het eerst was (dat staat in git); "(Tobias)" erachter als het zijn keuze is. Pas een oude regel aan in plaats van er een onder te zetten.

## Commando's

| Doel | Commando |
|---|---|
| Kamerdata ophalen (geen AI) | `python3 pipeline/fetch_tk.py` |
| Alleen één onderdeel ophalen | `python3 pipeline/fetch_tk.py` met `--teksten`, `--rapporten`, `--toezeggingen`, `--europa` of `--begrotingen` |
| Openstaand werk en alarm (geen AI; zelftest met `--test`) | `python3 pipeline/controle.py <uitvoer.md>` |
| Woorden van de volledige teksten, voor het zoeken (na `fetch_tk.py`) | `node pipeline/woorden.js` |
| Welke teksten welke relevante wet noemen (na `fetch_tk.py`) | `node pipeline/wetteksten.js` |
| Agendafeed `data/agenda.ics` | `node pipeline/maak_ics.js` |
| Onderwerpen in het `<noscript>`-blok van `index.html` | `node pipeline/noscript.js` |
| Versies `?v=<hash>` in `index.html` (na elke wijziging in `assets/`) | `node pipeline/versie.js` |
| Alle tests (zoeken, ontwerp volgens DESIGN.md, regels van de site, selectie, pipeline, docs; geen netwerk) | `node tests/zoektest.js && node tests/ontwerptest.js && node tests/regelstest.js && python3 tests/verzoektest.py && python3 tests/pipelinetest.py && python3 tests/docstest.py` |
| Aantal items zonder onderwerp | `node pipeline/noscript.js --zonder` |
| Site lokaal (poort 8765) | `preview_start` met naam `site` (`.claude/launch.json`) |

De Action `.github/workflows/update.yml` haalt op werkdagen elk uur de Kamerdata op en commit `data/tk`, `data/agenda.ics` en `index.html` (tijden, start en token: `agent_docs/elk-uur.md`).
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
  en volgorde staan in de URL. Zie `assets/CLAUDE.md`, "Tabelpatroon".
- Ontwerpwaarden alleen als tokens uit `assets/style.css`; geen inline `style=""`.
- Links naar documenten gaan naar tweedekamer.nl (`MRTags.tkUrl`), nooit naar `downloads/document` (dat slaat het bestand op).
- Teksten op de site: datums als `11 nov 2026`, cijfers in Nederlandse notatie (DESIGN.md, Rules, Typography 7).

## Grenzen

**Altijd**
- Schrijf toe aan de spreker ("volgens PRO") wat geen geverifieerd feit is.
- Controleer elke URL voordat je hem toevoegt aan `data/agenda.json` of `data/achtergrond.json`.
- `.claude/` blijft uit de repo, ook `.claude/skills/` (Tobias).
- Vindt Tobias iets niet dat er wel is: voeg een synoniem toe in `data/zoeksynoniemen.json` en/of een regel in `tests/zoektest.js`.

**Eerst vragen**
- Iets uit "Bewust weg" terugzetten.
- De tekst van `OV_INTRO` in `assets/app.js` herschrijven (tekst van Tobias).
- Een nieuwe dependency, ook in `assets/vendor/`.
- Een transcript samenvatten van een minder relevant debat (kost 30k tot 60k tokens).

**Bewust weg** (op verzoek van Tobias; data blijft soms bestaan)
- Zelfgemaakte dossiers (sinds 13 nov 2026): geen eigen dossierindeling, -filters, -labels of -kaarten, en geen `dossiers`-veld in
  samenvattingen. De officiële Kamerstukdossiers staan, op verzoek, op `#dossiers` (Kamerdossiers, onder Onderwerpen).
- Pagina's of een tab per commissie (15 dec 2026): de Kamer noemt bij moties, amendementen en Kamervragen geen commissie. Het filter Commissie op Agenda blijft.
- Pagina Per fractie (de pagina Toezeggingen is sinds 22 dec 2026 terug, op verzoek, onder Documenten, "Vanuit het kabinet"), de abonneerknop van de agendafeed, de algemene sectorfilter.
- Op Overzicht: de kleine grafiek "Hoe staan we ervoor?" (Tobias zoekt er een andere plek voor), CO2-band, kerncijfers, Aandachtsdossier, Laatste samenvattingen, planetaire grenzen, Recente stemmingen
  en Nieuwste stukken als losse blokken (met `fetch_milieu.py`). Zie `agent_docs/uitstoot-grafiek.md` voor wat de grafiek bewust weglaat.
- Introteksten en ondertitels boven tabellen en op Agenda (ondertitels weer weg sinds 23 nov 2026); tellingen en introtekst op `#onderwerpen`. Uitzondering (Tobias): één ondertitel op `#onderwerpen` en `#dossiers` die uitlegt wat er staat.
- Lichtgroen, overal (sinds 24 nov 2026).
- Grijze vlakken en het roze vlak onder de uitstootlijn (sinds 23 nov 2026).
- Het label "Nieuw" op `#onderwerpen` (sinds 23 nov 2026).
- De knop "Eerdere vergaderingen" op Agenda (sinds 23 nov 2026).
- Een bosgroene footer (geprobeerd; Tobias houdt hem wit).
- De labels "Sluit over n dagen", "Stemming vandaag" en "Gesloten" op Agenda en in Komt eraan (sinds 24 nov 2026).
- De knoppen "Delen" en "Bekijk op OpenTK", en in een uitgeklapte rij kopieerknoppen met alleen een icoon (boven een lijst wel, op verzoek).
- Het aantal boven een lijst zonder zoekterm of filter ("1.237 moties"); op Aangevraagd blijft het.
- De knop "Agenda inklappen" (en "Samenvatting", "Lijst inklappen") onderaan een uitgeklapte regel, en de 38 onderwerpen in het filter Onderwerp op Agenda: daar alleen de tien thema's (15 dec 2026).
- Op themapagina's: de beschrijving onder de titel, de rij met onderwerpknoppen (nu het filter Onderwerp) en de knoppen "Alle documenten" onder Net binnen (27 dec 2026).
- EU buiten de pagina EU-wetgeving en de regel op de themapagina's (Tobias, 22 dec 2026): geen EU-kolom op Wetsvoorstellen, geen EU-consultaties of -termijnen op Agenda, geen primair EU-recht, geen uitleg bij de groepsnamen.

**Vermijden**
- Handmatig bewerken van `data/tk/` (wordt elke run overschreven).
- Kleur of icoon per thema, sector of categorie (DESIGN.md).
- `graphify section` (crasht op deze graaf met een KeyError).

## Valkuilen

- Debatten van vóór april 2026 staan niet op gehoord.de; het verslag van de Kamer staat er wel (`data/tk/volledig/<activiteitnummer>.json`).
- Sleutels in de CBS-tabellen zijn soms met spaties opgevuld: filter met `startswith(...)`, niet met `eq`.
- De Titel van een motie in de TK-data is de titel van het dossier; zoektermen kijken daarom alleen naar het onderwerp.
- graphify kent alleen `function`-declaraties: helpers als `const esc = …` (in alle bestanden van `assets/`) staan niet in de graaf. Zoek die met grep.
  Verbanden naar `esc()` in `noscript.js` zijn daardoor fout.
- Zie je een wijziging niet op de site: eerst hard herladen (Cmd+Shift+R); controleer of `versie.js` is gedraaid.
- `graphify-out/` staat niet in git.

## Skills

- **ponytail** (niveau full) geldt voor al het codewerk; de plugin laadt de regels zelf. Na elke wijziging: `/ponytail-review` (zie "Klaar is").
  Hele repo nakijken: `/ponytail-audit`; wat is uitgesteld (`shortcut:`): `/ponytail-debt`.
- **graphify**, alleen voor code (`assets/*.js`, `pipeline/`, `tests/`): zoek "waar zit X" en verbanden eerst met `graphify query "<vraag>"`, `graphify path "A" "B"` of
  `graphify explain "X"`, en lees dan alleen de aangewezen regels. Regels in de docs en DESIGN.md: grep en Read. Inhoud van de data: de JSON (`python3 -c` of `jq`).
  De git-hooks werken de graaf na elke commit gratis bij; binnen een sessie `graphify update .`. Draai geen `/graphify --update`: de docs staan er bewust niet in (`.graphifyignore`).
- **taste-skill** (`taste-skill:design-taste-frontend`): controle bij het bouwen of herontwerpen van een pagina, niet voor zijn esthetiek (geen foto's, hero-animaties,
  shader-effecten of marketingopbouw). Spreekt hij DESIGN.md tegen, volg dan DESIGN.md.
- **find-skills**: als een taak kennis vraagt die geen van deze skills heeft. Stel een skill voor met aantal installaties en bron; installeer niets zonder akkoord.

## Over-engineering voorkomen

- Geen build-stap, bundler, framework, TypeScript of testframework toevoegen; `tests/zoektest.js` draait met kale `node`.
- Een nieuwe pagina met een lijst is een nieuwe definitie voor `tabelPagina()`, geen eigen tabelcode.
- Nieuwe selectieregels horen in `pipeline/config.json` als data, niet als uitzondering in de code.
- Geen configuratie-opties of abstracties "voor later"; DESIGN.md, "Known duplication" noemt wat ooit samengevoegd mag worden.
