# Onderwerpen, themapagina's en Kamerdossiers

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Onderwerpen

- Tien vaste thema's (`THEMAS`) met 38 tags eronder (`TAGS`), allebei in `tags.js`; op de site heet een tag "onderwerp" (sinds 15 dec 2026).
  Alle pagina's lezen die lijsten. Geen kleur of icoon. Een themanaam is nooit zelf een tag: rijen tonen alleen tags.
- Toekenning: alleen de regels in `data/tags.json` (`voorstel()`): trefwoord in de titel, agendapunten pas bij twee treffers, of een
  Kamerstukdossier. Zonder tag telt de vangnettag van het thema of van een begrotingsdossier. Met de hand alleen in het veld `tags` van
  achtergronddocumenten en rapporten. Wat niets oplevert, toont "Geen onderwerp" (`controle.py` meldt het percentage).
- `MRTags.tagsVoor(T, data)` geeft `TH.zaak`, `TH.stuk`, `TH.act`, ... : de tags die een rij toont. `TH.alle.zaak` enz. geeft tags en thema's:
  daarop kiezen de themapagina's, de filters en de noscript-lijst. Een procedurevergadering heeft de tags van de brieven op haar agenda.
- Alle items komen uit `MRTags.bronItems`.
- `#onderwerpen`: een ondertitel met rechts ervan de knop Kamerdossiers, dezelfde die je ziet indrukken als op Overzicht (`.ondkop`; Tobias), dan de tien thema's onder elkaar met hun onderwerpen als links ernaast (`.themalijst` met de kop `.themakop`; een thema zonder losse onderwerpen toont "–"; 22 dec 2026; geen telling en geen "Nieuw": geprobeerd en weg, 23 nov 2026).
- `#onderwerpen/<thema>?type=<param>&onderwerp=<tag>,<tag>` (`themaDetail()`): onderaan de pagina het blok met termen per tag (`themaTermen()`, `leesbareTermen()`; sinds 23 dec 2026), bovenaan een rij
  met de tags (`data-ktag`; niets gekozen is het hele thema; een thema met één tag heeft geen rij) en de schakelaar met Overzicht, Tijdlijn en de
  vier groepen van het menu Documenten, met bij een groep zijn documentsoorten als gewone woorden eronder (`.soortrij`, 23 dec 2026): dezelfde tabellen als op hun eigen pagina, zonder kolom Onderwerp (`themaDef()`).
- Tijdlijn (`?type=tijdlijn`, sinds 22 dec 2026, ook op een dossier): `S.regels.geschiedenis(vandaag, { keuze, nr })` in `regels.js` kiest en ordent (alles van `netBinnen()`, plus gehouden vergaderingen,
  wetstemmingen, commissieverzoeken en achtergronddocumenten), `tijdlijnPagina()` in `app.js` tekent met `NET_HTML`, 50 regels per keer. Niet te verwarren met `S.regels.tijdlijn()`: dat zijn de items van de Agenda.
- Elke lijstpagina heeft het filter Onderwerp (`tagKolom()`, `tagFilter()`): de tags onder de naam van hun thema. Op Agenda alleen de tien thema's
  (15 dec 2026; `leesAF()` zet een tag in het adres om naar zijn thema).
  Een thema in het adres (`?onderwerp=energie-klimaat`) filtert het hele thema. Oude adressen (`#themas/...`, `?thema=`) gaan vanzelf over (`oudeRoute()`).
- Documentsoorten: `stukSoort()` en `achtergrondSoort()` in `tags.js` geven één naam per soort, voor Net binnen en zoeken.

## Kamerdossiers (`dossiers.js`)

- Hoort bij Onderwerpen (Tobias): geen eigen tab in de kop, bereikbaar via de knop op `#onderwerpen` en de regel op elke themapagina; het kruimelpad begint met Onderwerpen. Op de site heet de pagina Kamerdossiers, het adres is `#dossiers`.
- `MRTags.dossiers(data)` (in de site `S.regels.dossiers()`): elk Kamerstukdossier van een zaak of stuk, per nummer met toevoeging (`dossierNr()`; de Eerste
  Kamer schrijft `37020 XIV`, dat wordt `37020-XIV`). Een toevoeging is een eigen dossier. De titel van de Tweede Kamer gaat voor; alleen een begroting wordt ingekort (`dossierTitel()`).
- `#dossiers`: alle dossiers behalve die van een wetsvoorstel (`wet: true`); `#dossiers/<nummer>` van een wetsvoorstel gaat naar `#wetgeving/<nummer>`.
- `#dossiers/<nummer>` opent de Tijdlijn (sinds 22 dec 2026, zie "Onderwerpen"): wat het nummer noemt, met de vergaderingen die het op de agenda hadden (`dossierOpAgenda()`).
- `#dossiers/<nummer>?type=<param>`: de bestaande tabellen (`ONDERDELEN`; een themapagina heeft `THEMADELEN`: de groepen en pagina's van het menu Documenten, `?type=<param>`), beperkt tot het dossier. Bestanden is precies de som van die tabellen (`tests/regelstest.js`).
- De onderwerpen van een dossier komen uit zijn titel en al zijn bestanden (`TH.alle.dossier`: het filter en de regel op een themapagina). Een rij toont alleen die van de titel of van minstens een kwart van de bestanden, de meest voorkomende eerst (`TH.dossier`).
- De regel Kamerdossiers op een themapagina (`themaDossiers()` in `app.js`): de dossiers met de meeste stukken over de keuze voorop, dan "Alle n dossiers" naar `#dossiers?onderwerp=…` met precies die dossiers.
- Vindt de zoekterm geen dossier maar wel een wetsvoorstel (`37052`), dan wijst de lege tabel naar het wetsvoorstel (`wetHier()`, via `def.nietGevonden` in `tabel.js`).
- `dossierRegel(d)` (kern.js) linkt een Kamerstuk in een uitgeklapte rij naar het dossier of het wetsvoorstel.
- De bron is officielebekendmakingen.nl: tweedekamer.nl heeft geen pagina per dossier.

## Ontwerp (vult `DESIGN.md` aan)

Ten fixed themes (`THEMAS`) with 38 tags under them (`TAGS`), both defined once in `assets/tags.js` (slug, label, order). On the site a tag is an "onderwerp". Every page that shows themes or tags (Onderwerpen, the filter Onderwerp, chips on rows) reads those constants; nothing else defines a name or order. A chip is always a tag, never a theme name (Tobias).

- **No color, no icon per theme.** A theme is a word. Theme chips (`.tchip`) are neutral outline chips: 13px muted text, `--line` border, radius 8. A chip on a row links to its theme page with that tag chosen (`tagChip()`). Clickable chips get `--line-sterk` and ink on hover; a 4px invisible extension keeps the hit area at least 24px tall. The selected state (a tag chosen on a theme page, or as filter on Agenda, where a chip click toggles that filter) is the one forest fill, as for every chip.
- **Overview (`#onderwerpen`).** Page title and subtitle on the left, on the right the pressable button Kamerdossiers (`.ondkop`, columns 3fr and 2fr as the opening of Overzicht, bottom edges aligned; Tobias), then the ten themes in fixed order under each other (`.themalijst`, Tobias: a list is easier to scan than a grid): one row per theme, 1px `--line` above, 16 above and below; left the name (20/500 ink, 1fr), right the tags under it as links (`.thematags`, 16/24 muted, 24 apart, 2fr), so Defensie or Caribisch Nederland can be found without knowing they fall under Sectoroverstijgend. Above the rows a head like a table head, "Thema" and "Specifieke onderwerpen" (`.themakop`, 16/24/600 ink, 2px forest line; Tobias). A theme with one tag shows a muted "–" on the right. No counts, no "Nieuw" marker (Tobias) and no next moment. Hover: forest and underlined; focus: the 2px forest ring. No fill, no shadow and no red.
- **"items".** Counts on the theme page say "items" because they count across document types (Tobias's request). This is the one exception to the template-check rule against generic units; everywhere else, name the parliamentary unit.
- **Empty theme.** The card stays (just the name); the taxonomy is fixed, so a theme is never hidden. The theme page says "Nog geen items".
- **Unknown address** (any page, Tobias): `h1` "Pagina niet gevonden", one sentence and the main button "Naar het overzicht".
- **Unknown slug.** Page title "Onderwerp niet gevonden" and one sentence with a link back to `#onderwerpen`, no card.
- **Detail (`#onderwerpen/<slug>`).** An "Onderwerpen" breadcrumb above the page title, the description at body size under it, then a row of tag chips (`.themarij`: "Onderwerp:" in 13 muted, `.chip` buttons, 8 apart, `--ruimte-kop` above; none chosen means the whole theme, more than one is allowed, the choice stays when you change part; a theme with one tag has no row), then the theme switcher on its own row 32 below (`.schakelaar`, names only (counts dropped to save space)). On a table tab the search field (36 tall at 16, 400 wide, hint "Zoeken") stands right on the switcher row (`.kopschakelaar`), bottom-aligned with the switcher (Tobias). Options (Tobias): Overzicht, Tijdlijn and the four groups of the Documenten menu (`THEMADELEN` in dossiers.js, from `KOLOMMEN`); a chosen group shows its pages 16 below as plain words (`.soortrij`, 16 muted, 24 apart, 36 tall; the chosen one 500 ink with a 2px forest line; Tobias: a second row of green buttons read as the same level), and the search field stands on that row. The fold-out with the keywords per tag is the last thing on the page. The lines with the EU laws and the Kamerdossiers of the theme (`.themaregel`) stand under the switcher, on Overzicht only. A group opens on the page its small button on Overzicht links to (Wetsvoorstellen, Kamerbrieven, Kamervragen, Rapporten). Pages and groups without items are left out. The old Vergaderingen and Agenda lists are gone: `?type=agenda` and `?type=vergaderingen` redirect to the Agenda (Geweest for Vergaderingen). Kamervragen are one row per question with the answer, as on `#vragen` (`?type=antwoorden` opens Kamervragen). Parts (`themaDetail()` in app.js):
  - **Overzicht** (default): Net binnen and Komt eraan as on the home page (`.ov-onder`), limited to the theme; the card footers link to the theme's tabs and to `#agenda?onderwerp=<slug>`.
  - **Tijdlijn** (`?type=tijdlijn`, Tobias; `tijdlijnPagina()` in app.js, also on a dossier page): everything that happened, all kinds in one list, newest first, in the rows and day headings of Net binnen (`.list.dagen`, `NET_HTML`), without the red line. Next to what Net binnen has: held meetings (no procedurevergaderingen), votes on bills, commissievragen and background documents with every edition. 50 rows at a time, "Toon meer" as on the search page. No search field and no filters: the tables have those. Nothing planned: that is Komt eraan and Agenda.
  - **Wetten, Amendementen, Moties, Kamerbrieven, Kamervragen, Achtergrond**: the same table as the main page (`themaDef()` wraps `WET_DEF`, `motieDef()`, `BRIEF_DEF`, `VRAAG_DEF`): rows limited to the theme, no Onderwerp column or filter, the other column filters, search and date sort as usual. One muted line under it links to the full table filtered on the theme.
- **Routes.** `#onderwerpen`, `#onderwerpen/<slug>` (Overzicht) and `#onderwerpen/<slug>?type=<param>&onderwerp=<tag>,<tag>` plus the table's own filters, `q` and `volgorde` (`param` from `SOORTEN`; tables write that address through `def.adres` and `def.vast` in `bindTabel()`).
- **Without JavaScript.** `pipeline/noscript.js` writes the ten themes and their tags with counts and descriptions into the `<noscript>` block of `index.html` (between the `onderwerpen:begin`/`onderwerpen:end` markers; the Action runs it daily). Hash routes need JavaScript; that is a known limit.

- Kamerdossiers (`#dossiers`): Columns: Dossier (links to its own page, like a motion), Onderwerp, Bestanden, Kamerstuk (DM Mono), Laatste bestand (the newest file; meetings do not count). The subtitle ends with "Wetsvoorstellen en Kamervragen hebben een eigen pagina.", both linked (Tobias). Detail row: the official title when ours is shorter, "In dit dossier" with the number per kind, then the links.
- Dossier page (`#dossiers/<nummer>`): breadcrumb, `h1.wp-titel`, one `.wp-meta` line (Kamerstuk, newest file, source, tag chips, the copy buttons), then the small switcher and search field on their own row as on a theme page. The first option, Tijdlijn, opens (see Detail); after it only the kinds with files.
