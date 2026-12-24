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

| Pad | Wat | Wie schrijft |
|---|---|---|
| `pipeline/fetch_tk.py` | De run: volgorde van de stappen en de relevantiepoort; schrijft alle bestanden in `data/tk/` | script |
| `pipeline/uitvoer.py` | Schrijven en herstellen: `stap()`, `vul_aan()`, `vul_veld()`, `schrijf()`, `bewaar()`; een mislukte stap houdt de data van de vorige run | |
| `pipeline/zaken.py` | Wetsvoorstellen, moties en amendementen, waar een motie is ingediend, de Kamerbrieven na een aangenomen motie (`vervolg()`), Kamerstukken per wet; draait in `fetch_tk.py` | |
| `pipeline/activiteiten.py` | Activiteiten, procedurevergaderingen, inbrengtermijnen, stemmingen, toezeggingen en hun termijn uit de tekst (`termijn()`); draait in `fetch_tk.py` | |
| `pipeline/stukken.py` | Kamerbrieven, Kamervragen, bijlagen en rapporten, uitstel, commissieverzoeken, begrotingsstukken; draait in `fetch_tk.py` | |
| `pipeline/documenten.py` | Position papers, verslagen, initiatiefnota's, AMvB's, petities, plenaire dinsdagen en de video bij elke vergadering; draait in `fetch_tk.py` | |
| `pipeline/eerstekamer.py` | Eerste Kamer-stukken en Staatsblad via officielebekendmakingen.nl (SRU); draait in `fetch_tk.py` | |
| `pipeline/raadvanstate.py` | Het oordeel (dictum) van de Raad van State uit de slotzin van het advies, bij wetsvoorstellen en AMvB's; draait in `fetch_tk.py` | |
| `pipeline/kalender.py` | Internetconsultaties en ontwerpen van wetten, AMvB's en regelingen (Wetgevingskalender en internetconsultatie.nl); draait in `fetch_tk.py` | |
| `pipeline/europa.py` | Voorstellen van de Commissie die een EU-wet uit `data/achtergrond.json` (groep `eu`) wijzigen, omzettingsdatums en nieuwe besluiten over Nederland, uit EUR-Lex; één keer per dag in `fetch_tk.py` | |
| `pipeline/woo.py` | Woo-besluiten van ministeries van open.overheid.nl, één item per besluit; één keer per dag in `fetch_tk.py` | |
| `pipeline/kamerleden.py` | Leden van de Tweede Kamer met fracties, commissies en hun pagina op tweedekamer.nl; één keer per dag in `fetch_tk.py` | |
| `pipeline/selectie.py` | `CONFIG` (config.json), de sectoren daaruit (`Sectoren`: dossier, trefwoord, `schoon()`) en `ministerie_uit_functie()`; zonder netwerk | |
| `pipeline/teksten.py` | Teksten van moties en amendementen (draait in `fetch_tk.py`) | script |
| `pipeline/volledig.py` | Transcripten van debatten en de volledige tekst van Kamervragen en brieven (`data/tk/volledig/`); draait in `fetch_tk.py` | script |
| `pipeline/bron.py` | Ophalen bij de bronnen (OData, SRU, documenten) met één beleid voor opnieuw proberen; na de eerste run van de dag alleen wijzigingen (`wijzigingen()`); tekst uit pdf en Word; `tk_link`, `bestandssoort`, `noot_tekst` | |
| `pipeline/kamerstuk.py` | Kamerstuknummers (`label`, `sleutels`, `is_wet`) | |
| `pipeline/config.json` | Sectoren, trefwoorden, dossiers, in- en uitsluitingen | Claude/Tobias |
| `data/tk/*.json` | `activiteiten`, `zaken`, `stukken`, `stemmingen`, `teksten`, `toezeggingen`, `begrotingen`, `wetstukken`, `verzoeken`, `rapportcheck`, `positionpapers`, `verslagen`, `initiatiefnotas`, `amvbs`, `petities`, `kalender` (ontwerpen en consultaties), `europa` (lopende voorstellen voor EU-wetten), `woo` (Woo-besluiten), `kamerleden`, `transcripten` (welke debatten een transcript hebben), `kalendercheck` en `adviescheck` (geheugen van de pipeline), `plenair` (de dinsdagen: vragenuur, stemmingen, regeling van werkzaamheden, met video op Debat Direct), `meta` | alleen script |
| `data/debatten.json` | Samenvattingen van debatten | Claude |
| `data/recessen.json` | Recessen van de Kamer (van en tot met; Agenda en vervaldatum van aangehouden moties en aangevraagde debatten) | Claude |
| `data/agenda.json` | Eigen mijlpalen met bron en citaat (zie "Eigen mijlpalen") | Claude |
| `data/achtergrond.json` | Vaste documenten met de hand (kabinetsplannen, rapporten, uitspraken en relevante wetten, als reeksen met edities) en de EU-wetten (groep `eu`) | Claude |
| `data/rapporten.json` | Beoordeling van rapportkandidaten (bijlagen bij Kamerbrieven): ja met uitgever, of nee met reden | Claude |
| `data/gehoord.json` | Debat op gehoord.de per activiteitnummer (link in de uitgeklapte agenda) | Claude |
| `data/toezeggingen.json` | Brief bij een toezegging die in het register nog openstaat | Claude |
| `data/tags.json` | Trefwoordregels voor onderwerpen (tags) en thema's | Claude/Tobias |
| `data/niet-relevant.json` | Items die niet over milieubeleid gaan; `fetch_tk.py` laat ze weg | Claude/Tobias |
| `data/zoeksynoniemen.json` | Synoniemen en afkortingen voor zoeken | Claude |
| `assets/app.js` | Laden van de data, router (`PAGINAS`), kop en menu, Overzicht, Onderwerpen, Over | |
| `assets/kern.js` | Gedeelde bouwstenen van de pagina's: toestand `S`, datums, statuslabels, themachips, indieners van moties, `naar()` (`window.MRKern`) | |
| `assets/tabel.js` | Tabelpatroon (`tabelPagina`, `bindTabel`, `kolomPagina`, `KOLOMMEN` van het menu) en de werkbalk met filters, ook op Agenda (`window.MRTabel`) | |
| `assets/agenda.js` | Agenda `#agenda` en Komt eraan (`window.MRAgenda`) | |
| `assets/zoekpagina.js` | Zoekpagina `#zoeken` en het zoekveld met suggesties | |
| `assets/regels.js` | AMvB in voorhang (`voorhang()`, `amvbFase()`; woorden in `config.json`), indeling van de Agenda (`soortTekst()`, `commissieWaarden()`), fase en stappen van een wetsvoorstel, moties bij vergaderingen, samenvatting bij een vergadering, items van de Agenda en Komt eraan (één volgorde) met de plenaire stemmingen, rijen van Kamervragen en hun termijn, wetten en EU-recht in titels (`MRRegels.maak(data, TH)`; ook in node: tests, `maak_ics.js`) | |
| `assets/ics.js` | De Agenda als agendabestand (.ics): "Download agenda" (`window.MRIcs`) en `data/agenda.ics` (`maak_ics.js`) | |
| `assets/achtergrond.js` | Pagina's Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak en EU-wetgeving, elk met een eigen adres (`MRTags.ACHTERGROND_PAGINA`; `window.MRAchtergrond`: `achtergrondData`, `achtergrondDef`, `achtergrondDetail`, `EU_DEF`, `euDetail`, `begrotingscyclus`) | |
| `assets/moties.js` | Pagina's Moties en Amendementen (`window.MRMoties`: `motieDef`, `motieDetail`, `motiePagina`) | |
| `assets/wetgeving.js` | Pagina's Consultaties, Wetsvoorstellen, Relevante wetten, de pagina per wetsvoorstel en per wet (`window.MRWetgeving`) | |
| `assets/documenten.js` | Kamervragen, Commissievragen, Kamerbrieven, Debatten, Gesprekken, Position papers, AMvB's, Petities, Woo-besluiten, Initiatiefnota's, Toezeggingen (`window.MRDocumenten`) | |
| `assets/kamerleden.js` | Pagina Kamerleden en de pagina per Kamerlid (`window.MRKamerleden`) | |
| `assets/dossiers.js` | Pagina's Dossiers en per Kamerstukdossier; `ONDERDELEN` en `THEMADELEN`, de tabellen in de schakelaar van een dossier en van een thema (`window.MRDossiers`) | |
| `assets/document.js` | Documentweergave: pdf en Word in een venster (`docKnop`, `docRegel`, `mlinks`); tekst van moties en amendementen (`tekstBlok`, `vulTeksten`) | |
| `assets/tags.js` | `THEMAS`, thematoekenning (`tagsVoor`: één bron voor site en zoeken), `MRTags.bronItems`, `tkUrl`, `achtergrond()`; gedeelde helpers (`korteTitel`, `kamerstuk`, `kamerstukLabel`, `stukSoort`, `agendaSleutel`, `eigenAgenda`, `samenvattingPerActiviteit`, `onthoud`, `sortKey`, `achternaam`, `lijstHref`, `motieHref`, `fractie`, `isDebat`, `typeNaam`, `dagNL`) | |
| `assets/zoek.js` | Zoekindex (MiniSearch); gebruikt `tags.js` en `regels.js` | |
| `assets/milieu.js` | Grafiek "Wat Nederland uitstoot" | |
| `assets/style.css` | Ontwerpknoppen (tokens) bovenaan | |
| `assets/vendor/` | MiniSearch, pdf.js, docx-preview, JSZip (niet wijzigen) | |

## Werk de checker bij

Bij "werk de checker bij" (of "werk MilieuRadar bij"):

0. Lees het issue: `gh issue list --label controle` (wat staat open, dode links, verlopen agenda-items).
1. `git pull`, dan `python3 pipeline/fetch_tk.py` `node pipeline/maak_ics.js` , `node pipeline/woorden.js` en `node pipeline/wetteksten.js`. Controleer `data/tk/meta.json` op fouten.
2. Zoek nieuwe debatten: activiteiten met Status `Uitgevoerd` (relevante soorten) in `data/tk/activiteiten.json`
   die nog niet in `data/debatten.json` staan (koppeling op datum + soort). Sla procedurevergaderingen over.
3. Vat elk nieuw relevant debat samen volgens `agent_docs/samenvatten.md`. Staan er veel open, meld dan aan Tobias hoeveel.
   Zet elk nieuw debat (ook van vandaag) dat niet wordt samengevat met zijn nummer op gehoord.de in `data/gehoord.json`: `search_debates` op datum, koppel op titel,
   zaal en tijd; bij twijfel of minder dan 5 fragmenten niet.
   Beoordeel nieuwe rapportkandidaten (bijlagen met `rapport: true` die nog niet in `data/rapporten.json` staan) volgens `agent_docs/rapporten.md`.
   Draai `python3 pipeline/toezeggingbrieven.py <datum van bijgewerkt in data/toezeggingen.json>`, lees de kandidaten en zet alleen
   zekere koppelingen (de brief noemt de toezegging of het debat en levert precies wat is toegezegd) in `data/toezeggingen.json`;
   een aankondiging of gedeeltelijk antwoord telt niet. Lees ook wat nieuw is onder `#toezeggingen?status=Termijn verstreken`: de brief noemt de toezegging vaak niet,
   dus zoek op het onderwerp in de Kamerbrieven van na de toezegging (22 dec 2026: 11 van de 40 bleken al beantwoord).
   Onderwerpen gaan vanzelf (`data/tags.json`); geen review per item. Gaat een item niet over milieubeleid: zet zijn sleutel in
   `data/niet-relevant.json`. Kijk ook of er in `data/tk/kalender.json` nieuwe ontwerpen staan die er niet horen of al als wetsvoorstel of AMvB op de site staan (sleutel `kalender:<id>`), en lees in het issue welke nieuwe consultaties niet zijn gekozen. Mist een onderwerp vaak: pas een regel in `data/tags.json` aan en draai `node tests/regelstest.js`.
4. Eigen mijlpalen (zie "Eigen mijlpalen"): werk de meldingen onder "Mijlpalen" in het issue af en draai
   `python3 pipeline/mijlpaalkandidaten.py <datum van bijgewerkt in data/agenda.json>`; zet alleen wat aan de regel voldoet in `data/agenda.json`.
   - Publiceert de Kamer nieuwe recesdata (tweedekamer.nl/debat_en_vergadering/recessen): zet ze in `data/recessen.json`.
   - Zet bij elke wijziging `bijgewerkt` bovenin het gewijzigde bestand (ISO, UTC, bv. `2026-11-12T15:49:00Z`).
     De voet van de site toont het nieuwste tijdstip van alle bestanden in Nederlandse tijd.
   - Nieuwe editie van een vast document (Prinsjesdag: Troonrede, KEN, KEV, MEV, Deltaprogramma; Voorjaarsnota;
     Verantwoordingsdag: Monitor Brede Welvaart): item toevoegen aan `data/achtergrond.json` met dezelfde `reeks`.
     Begrotingsstukken niet: die haalt `fetch_tk.py` zelf op.
   - EU-wetgeving: werk de meldingen onder "EU-wetgeving" in het issue af (nieuwe omzettingsdatum, aangenomen voorstel, nieuw besluit over Nederland, plan nalezen): pas de rij in
     `data/achtergrond.json` aan met datum en artikel uit de wet zelf, of zet de sleutel in `data/niet-relevant.json`. Een wetsvoorstel of AMvB die een EU-wet uitvoert zonder hem in de titel te noemen: nummer in `bij`.
   - Nieuwe KEV (september) of nieuwe ERL: werk `assets/milieu.js` bij (zie `agent_docs/uitstoot-grafiek.md`).
5. Controleer: JSON-validiteit, `node tests/zoektest.js`, de site lokaal met een screenshot;
   `node pipeline/versie.js` als er iets in `assets/` is gewijzigd.
6. Commit en push naar `main`.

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
