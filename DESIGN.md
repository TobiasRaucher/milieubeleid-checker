# DESIGN.md: milieuradar

The design rules for this site. Every change to the look of milieuradar starts here. The values live as tokens at the top of `assets/style.css`; this file says what they are for and what is not allowed. If a rule here and the code disagree, the code is wrong. Start with "Controls" and "Standard sizes"; where another line names another size, those two win.

This file holds what is true for the whole site. What only one page has is under "Ontwerp" in its own file in `agent_docs/paginas/` (index: `assets/CLAUDE.md`); lists, tables, opened rows, record pages and the document viewer are in `agent_docs/paginas/tabellen.md`, the emissions chart in `agent_docs/uitstoot-grafiek.md`, search results in `agent_docs/zoekfunctie.md`.

Write the rule as it is now, without the date or what it was before (git has the history). "(Tobias)" marks his own choice: do not change it without asking. Give a reason only when it prevents a mistake.

Desktop only (Tobias): nothing is designed or checked at phone width.

Method: unslop by Damir Sokolovsky, [@heydamir](https://x.com/heydamir), CC BY 4.0.

## Direction

- **Product.** A Dutch monitor of environmental and climate policy in the Tweede Kamer (laws, moties, debates, ministry letters, agenda), with the measurements that policy answers to on a page of their own, for people who read policy for a living.
- **Character.** Exact, sober, alert.
- **World.** The measurement desk: monitoring stations, instrument readouts, CBS, PBL and RIVM tables and typeset Kamerstukken.
- **Moments.** The emissions chart "Hoe staan we ervoor?" (on `#uitstoot`, linked from the footer): the measured line is the only red, and the targets from the Klimaatwet and the stikstofwet sit next to it as quiet reference lines. Below the forest header the chrome stays quiet around it.
- **Signature.** The peildatum stamp: every figure carries its source and date in one mono caption, in one format (`Tweede Kamer open data · stand 11 nov 2026`). Red only ever means past the limit, happening now, or a verworpen outcome in the traffic light.

## Adding or changing something

The short version of the style, for every new part and every request of Tobias; the values are in the sections below.

1. **Start from what is there.** Take the part it looks most like from "Controls" and "Standard sizes" and reuse its class. The same thing looks and works the same on every page: change it everywhere, or not at all.
2. **White page, forest for action.** Structure comes from white space, a 1px hairline and a 2px forest line under a head; no boxes around lists, no fills, no extra colour.
3. **What you press looks pressable** (a thick edge that sinks), says in words what it does and stands at the right end of the head it belongs to. An icon alone only when its meaning is plain: a chevron to open or to slide on, a cross to close, and above a list the tray with an arrow (download) and the chain (copy the link; Tobias); always with an `aria-label` and a `title`.
4. **Quiet until needed.** A control that is used now and then is small, or closed until it is clicked (searching on a page, filters in a table head); one that does nothing here is left out (no arrows when everything is in view). No explanation under a title, no second button to the same page.
5. **More opens in place** and moves gently: a list grows ("Toon 10 meer"), a row opens, a strip slides. Back in the browser returns to the same spot.
6. **Requests.** What Tobias asks for is built. If he asks what you think, or if it goes against a rule here, try it locally, show him a screenshot with one recommendation, and build it after his yes. Then the rule goes into this file or the page's own file, with "(Tobias)".

## Tokens

### Colour: white, forest, black (Tobias)

White carries the page, black is text and lines, forest is heads, action and "here", red is attention. No pale green anywhere. Light only. Every new part follows this table; a part that does not fit asks Tobias first.

| Colour | Means | Used for |
| --- | --- | --- |
| White | content | page, rows, cards, menus, chart, footer, fields, week and month headings; text on forest |
| Black (ink) | text and lines | text, hairlines and borders (ink at 12%, was 18%; only as a line), the line under a month row in a table |
| Forest `--accent` | head, action, or you are here | header bar, the 2px line under the table head and under the head inside a card (Overzicht, theme pages, the chart), the 2px line under week headings and under the chosen tab, main buttons, links, filters, toggles, the chosen option, focus, the 4px strip of a hovered or open row |
| Red `--alarm` | attention | see "Attention and meaning" |

| Role | Token | Value |
| --- | --- | --- |
| Page | `--page` | `#ffffff` |
| Card, menu, chart; text on forest | `--card` | `#ffffff` with a `--line` border |
| Border and hairline | `--line` | ink at 12% (32% with `prefers-contrast: more`) |
| Border on hover | `--line-sterk` | ink at 50% |
| Line on forest (under the bar on Overzicht, the "/" in the path bar) | `--line-op-accent` | white at 40% |
| Edge of search fields, the same line as the buttons next to them | `--knop-rand` | `--accent` |
| Primary text | `--ink` | `#0e1411` (18.6:1 on white) |
| Everything that describes: meta, captions, secondary text | `--muted` | `#5f6a64` (5.6:1 on white) |

- Greens are only these: forest and its hover `#002e1c`, which is also the path bar under the header (Tobias). No pale green and no grey fills.
- States without a fill: hover on a menu option or card is a forest edge (a button rises, see "Controls"); a hovered or open row gets a 4px forest strip on its left; a search match is bold with a forest underline; a tag, note or chance block has a `--line` edge.
- `--accent` `#00452a` (11.1:1 on white). Headings, plain column names and resting row titles stay ink; titles turn forest on hover. The one exception to "green is action" is the dot of aangenomen.
- The header bar, the path bar and the opening of Overzicht under it and the Documenten list that grows from either are the only large forest areas; the table head and the head row of a card are white with ink text and a 2px forest line under it. Elsewhere forest is limited to main buttons, filters in use, the chosen button of a switcher or a row of chips (a forest fill with white text), and the text, line and thick edge of buttons. The footer stays white (Tobias saw it in forest and kept it white).
- A focused field gets a 2px forest edge (border plus 1px ring); on the header bar the focus ring is white.
- The document type in the type column of a mixed list is muted at 400, on every page the same, so the title leads (Tobias); badges are ink.

### Attention and meaning

- `--alarm` `#e5320f` red (lines, marks, borders; 4.4:1 on white, never as text) and `--alarm-tekst` `#c42300` (text, 5.9:1 on white). No red fill anywhere.
- Red is used for: the tall bar of the logo, today and the next item on Agenda, the measured series in the emissions chart, the "Nieuw sinds" line, deadlines today, the red of the traffic light and tegen in the vote bar (`--bad`, Tobias). Never for selection, buttons, decoration, hover, body text or row backgrounds.
- Status dots, a traffic light (Tobias): aangenomen/afgedaan/beantwoord `--good` `#00452a`, in behandeling/aangehouden/openstaand `--warning` `#f2b705` (yellow, 1.8:1 on white; Tobias; only ever a dot next to its word), verworpen `--bad` `#e5320f`, ingetrokken/vervallen/overgenomen and a motie or amendement without a vote ("Nog niet gestemd", Tobias) an open dot (white with a 2px `--muted` ring). The dot carries the color, the word carries the meaning; the word stays ink.
- Themes have no color.

### Type

- Families: **DM Sans** (400, 500, 600) for everything; **DM Mono** (400, 500) only for source stamps, chart axes, end labels and reference labels, and Kamerstuk, zaak and document numbers. Dates and times are DM Sans with `tabular-nums`.
- Type scale (Tobias; six steps of about 1.25, `--t-*`):
  - Text: **20** header tabs, column heads in the Documenten menu, card heads and the Agenda day and time; **16** every button, filter, filter menu row (Tobias), page in the Documenten menu, switcher and field, row titles, and running text; **13** everything that describes: meta, tails, table cells, chips, tags, badges, quiet buttons, help text, footer; **12** only mono source stamps and chart labels.
  - Headlines: **56** the Overzicht headline (Tobias; **40** below 1280); **32** page titles and key figures; **24** section headings (`h2`). The wordmark (45) is a logo, not text.
- Line height per size (in px, listed next to the `--t-*` tokens): 12/16, 13/18 or 13/20, 16/24 controls and rows, 16/26 running text, 20/28, 24/30, 32/40, 40/48, 56/64. A rule that sets 12 or 13 also sets its own line height (22 in a table cell); without one it inherits the 26 of running text (`tests/ontwerptest.js` checks it).
- Weights: 400 body, 500 row titles, card heads and figures, 600 headings (`h1` to `h5`) and rare emphasis. Never 700.
- Heading roles inside content, two only: **group head** 16/600 ink, tracking 0 (`h3.groepkop`, `.zkop`, `.tl-weekkop`, `.debat h4`; `.debat h5` is its 13/600 muted sub-level) and **card head** 20/500 `--sp-20` (`.card > h3`, `.themalijst h2`). Search suggestions (`.zsug-titel`) are row titles: 16.
- Tracking (tokens `--sp-*`): 0 at 16 and below (also when such text sits inside larger text); `--sp-20` −0.005em; `--sp-24` −0.01em; `--sp-32` −0.02em (titles, key figures); `--sp-40` and `--sp-45` −0.025em (headline below 1280, wordmark); `--sp-56` −0.03em (headline). The larger the type, the tighter.

### Spacing

8-point scale (Tobias): **4, 8, 16, 24, 32, 48, 64, 96**. 4 only inside small controls (chip gaps, segment padding, meta line gaps); 1px and 2px only as baseline nudges. `node tests/ontwerptest.js` refuses anything else in a margin, padding, gap, position (`top`, `right`, `bottom`, `left`, `inset`) or `scroll-margin`, and any `rgba()` colour outside `:root` (transparent, `::backdrop` and `::selection` excepted). The few optical exceptions are listed in the test with their reason. Tokens `--s-4` … `--s-96` in `assets/style.css`, plus roles that say what the space is for:

| Role | Token | Value | Where |
| --- | --- | --- | --- |
| Heading to its content | `--ruimte-kop` | 16 | `h1` to what follows, `h2` to its content, headline to intro; a toolbar or its active filters to the table, timeline, cards or tiles under it (every page) |
| Between blocks on a page | `--ruimte-blok` | 48 | above an `h2`, the green opening to the Overzicht lists |
| Header bar to the first thing on a page | `--ruimte-boven` | 48; 32 under the path bar | page title, Agenda and search toolbars and the load error (Overzicht starts with the green opening, against the bar) |
| Last content to the footer | `--ruimte-onder` | 48 (Tobias) | `main` bottom padding |
| Inside a card | `--kaart-pad` | 24 | card padding, theme tiles, empty states; card head, footer and the red "nieuw" lines bleed to the edge by the same amount |

Proximity is the rule behind the table: what belongs together (meta and title, headline and intro, a head and its rows) is 4 to 16 apart; distinct blocks are 48 to 64 apart, so the page reads without extra dividers. A heading always has more space above than below.

Containers (desktop only): the page is at most `--breedte` 1440 wide including the side margin `--marge` (32 up to about 1370, 48 up to about 1830, then 64: `clamp(32px, round(down, 3.5vw, 16px), 64px)`). Tables use that full width; running text stops at `--leesbreedte` (66ch). Overzicht under the opening is one column: the strip Komt eraan and the list Net binnen both use the full width.

- Also (Tobias):
  - The header bar is 72: the logo (48) with 12 above and below.
  - Different text sizes on one line share one baseline (`align-items: baseline`; never center), header bar and Agenda date column included. The page title on a title row (`.kopbalk`) is centred on the text in the switcher, filters and search field next to it: the middle of its x-height on the middle of theirs (Tobias).
  - Text of different sizes that belongs together: the space from baseline to capital is the size of the smaller text (title 15 under meta 13: 13; tail 13: 13; Agenda title 15 over meta 13: 13). The line height already gives most of it, so the CSS margin is only 0 to 4px. Lines of one size, links back and text of another context are outside this rule.
  - A heading always has more space above than below.
  - Shadow is layers of small neutral shadows, never one large one: buttons and fields have none (a button has its thick edge), `--schaduw-2` cards with a head row (Net binnen, Komt eraan, the chart), document sheets and the header bar once the page scrolls, `--schaduw-3` everything that floats. Borders stay.
- Inside controls 4 to 16; list rows 16 apart; groups 16 to 24; above a section head 48; page bottom 96; a paragraph without its own margin 16 above and below.
- Card padding 24, stat cells 16/24, table cells 16 on every side.
- Loading skeleton (`.skelet` in `index.html`): the Overzicht order: the green opening (`.ov-top`, only when Overzicht loads), then the strip and the list (`.ov-onder`).

### Header, menu and footer

- **Bar.** Solid forest across the full window, 72 tall (12 above and below the logo; Tobias), sticky. On one row, centred on the bar, 24 apart: logo (48, a white tile with forest bars and the red bar), wordmark (45, white; hidden below 1400), the tabs Overzicht, Agenda, Onderwerpen and Documenten (36 at 20, 8 apart; 8 padding below 1160), and, against the right margin, the button Zoeken (magnifier 20 and the word; Tobias). All five are pressable buttons (`.tab-knop`; Tobias), the page button turned around for the green: forest face, white line, white thick edge, white text 500. The page you are on is white with forest text and stays down (Documenten on every document page); Zoeken is white and down while it is open, Documenten is down while its list is open.
- **Path bar** (`.kruimel` in `#pad`; Tobias). Where you are, as folders: a second row over the full window right under the header bar, in the darker forest `--accent-hover`, on every page below a tab. Not on Overzicht, Agenda, Onderwerpen, Zoeken and Over: there the path would be one word. It scrolls away with the page, so a table head keeps its room. A page writes it with `kruimel()` or `docPad()` (tabel.js) and `route()` puts it under the bar. Sizes and steps: "Standard sizes", Path bar.
- **Bar on Overzicht (Tobias).** As long as any of the green opening shows under the bar, the tabs are hidden (their place stays free, so nothing moves), there is no shadow, and a 2px `--line-op-accent` line across the full window separates bar and opening. The buttons of the opening take the place of the tabs. Once the opening has scrolled past completely the tabs fade in (`--d-menu`). Below 1400 the wordmark stands in the empty place of the tabs meanwhile. State: the class `opening` on `<html>`, `zetOpening()` in app.js.
- **Documenten menu** (`.tab-lijst`; Tobias). No floating box: the forest of the bar grows down over the full window (`border-image`), without border, radius or shadow. Four columns, 32 apart (16 below 1160), on the page grid, so the first and last line up with the logo and the search field; 24 above, 32 below. From `KOLOMMEN` in tabel.js, the only source for names and order: each a `role="group"` with a head (20/600 white, a 2px `--line-op-accent` line 8 under it; a link to the overview page of the column, Tobias) and its pages (16/500 white, row 32). Hover underlines; the current page is 600 with a 2px underline; the focus ring is white. Opens on hover, click or arrow down. On Overzicht the same list opens under the button Documenten, on click or arrow down only: there the green opening grows, over the two lists.
- **Search in the whole site** (`form.zoek`; Tobias). The button Zoeken opens it as the Documenten menu opens: the forest grows down (24 above, 32 below) and holds one white field over the full page grid, 56 tall, text 20, magnifier 24, with the suggestions as a white block 8 under it, equally wide. While open the button is white with a cross; `/` opens it too; Escape, a click outside, Tab past it or another page closes it. On Overzicht it lies in the green opening, whose title and buttons make room. On Zoeken it is always open and the button is hidden. Only one of search and Documenten is open.
- **Column pages.** Every document page has the name of its column as title and the pages of that column as the small switcher on the title row (`kolomPagina()` in tabel.js); all tabs of a column always show, even empty ones (Tobias); one page means no switcher. Debatten and Gesprekken en briefings are not in the menu.
- **Footer.** White with a 1px `--line` above it (Tobias), always at the bottom of the window: "Bijgewerkt: 22 dec 2026 14:21." (13 muted; Tobias), one line of sources, then "Over milieuradar" and the link to the emissions page `#uitstoot` ("Hoe staan we ervoor? Uitstoot en doelen"), 16 apart.

### Controls

One height for everything you press or type in: **36** (`--h-klein`) with text at 16/24. Radius 8, 8 between icon and label.

**What you press has a thick edge and sinks; what is chosen or open stays down; what you type in or read is flat (Tobias).** One block in `style.css` gives `.knop`, `.chip`, `.facet > summary`, every option of a `.schakelaar` and the buttons in the header bar (`.tab-knop`, in reversed colours) the same body: white face, 1px forest line, forest text 500, and under it a solid forest edge of 4 (`--dik`), counted in the 36. `--zak` is how far the face is down: 1 up on hover, down until 1 of the edge is left while pressed, open (`aria-expanded`, `details[open]`) or chosen (`aria-pressed`, `aria-current`). A forest face (main action, chosen, filter in use) has an ink edge. The edge is 2 on small buttons (28 tall) and on buttons that repeat down a list ("Toon agenda"). A new button uses one of these classes; it never gets its own edge or shadow. Flat stay: text links, tags, icon buttons in rows, search fields, and filters in a table head until they are in use (six raised buttons in a row pull the eye from the list).

| Role | Class | Look | Size | Use |
| --- | --- | --- | --- | --- |
| Primary | `.knop` | white 16/500 on forest, ink edge; hover `--accent-hover` | 36, 0 16 | the one main action of a row, block or page |
| Secondary | `.knop.licht`, `.debat .toggle` | forest 16/500 on white, forest line and edge (Tobias) | 36, 0 16 | every other action, toggles, sources outside the site; a link inside a sentence or list stays underlined text. In code: `alsKnop()` |
| Copy | `.knop.licht` in `.deel` (`deelKnoppen()`) | two secondary buttons, always with the 16 icon and the words: "Kopieer verwijzing" (quote mark), then "Kopieer link" (chain); after copying the icon is a check for 2s and the toast appears (Tobias). The icon says what you get: a chain is a link, the two sheets are the text itself, so the sheets stand only on "Kopieer tekst" (Tobias) | 36 tall, 0 16, icon 8 from the word | in every button row, after the site's own buttons and before the links to other sites; on a dossier page right on the meta line; "Kopieer verwijzing" alone in the head of the document viewer; "Kopieer tekst" (`tekstKnop()`) only on a motie and an amendement, at the right end under the text in its frame (`.mt-voet`) |
| Above a list | `.lijstknoppen` (`lijstKnoppen()` in kern.js) | two secondary buttons with only an icon, right of the search button on every page with a toolbar (Tobias): download, which opens a small menu (`.facet-menu`, ink 16/24) that says what file it is and how many rows it holds, with one `.knop` that saves it; then copy link (chain), which copies at once | 36 x 36, 8 apart; menu padding 16, 16 above its button | "Download CSV" on tables, "Download agenda" on Agenda (Komend); no download when there is nothing to save, and only copy link on a Tijdlijn and the Overzicht of a theme (Tobias) |
| Toast | `.melding` (`meld()` in kern.js) | ink 16/24 on white, `--line` edge, `--schaduw-3`, a forest check; `role="status"` | 8 16, 24 above the bottom edge, centred | only the result of an action you cannot see otherwise: "Link gekopieerd naar het klembord", "Verwijzing gekopieerd naar het klembord" (3s); if copying fails, a link to the page and what to do (10s) |
| Quiet | `.linkknop` | muted 13/18, underlined; hover forest | 4 padding | what takes you to another page or stands in a sentence or a list (Tobias): "2 in consultatie", "Zoek "x" in heel milieuradar", "In verband", "Bedoelde je". What does something here is a button: "Alles wissen" secondary with a cross, "Zoekwoord wissen", "Filters wissen" and "12 in Geweest" in an empty list a `.chip` |
| Icon only | `.uitklap`, close button of the viewer | 16 icon, always an `aria-label`; hover forest fill | 32 x 32; close button 36 x 36, like the buttons next to it | open a row, close; the two arrows that slide a strip are secondary buttons with only a chevron (see "Head of Net binnen and Komt eraan") |
| Switcher | `.schakelaar` | separate secondary buttons, 4 apart (2 next to a title below 1400); the chosen one is forest and stays down (Tobias) | 36, 0 16 (kind on Zoeken: 0 8, text 13 below 1400, so ten kinds fit on one row at 1280) | views of this page, parts of a theme, kind on Zoeken, law and year at the chart; wraps instead of running off the page |
| Filter, search field on a page | `.facet > summary`, `.zoekinvoer` (`zoekInvoer()` in kern.js) | a filter is a secondary button with a chevron, forest while in use; in a table head it is flat, ink 16/600, until it is in use (Tobias); searching on a page starts as a secondary button with a magnifier (Tobias), which turns into the field on the same spot: flat, ink 16, with a 1px `--knop-rand` edge, ink on hover; it closes when left empty and stays open with a term; the cross that empties a field is forest | 36; filter 0 8 0 16, field 0 8 0 32 with a 16 magnifier | the button says where it searches: "Zoek op deze pagina", "Zoek in Net binnen", "Zoek in deze tekst", "Zoek in het wetgevingsproces"; open the field is 280 wide, growing to the left, less when there is no room, and on Agenda as wide as the button, so the filters stay put; its placeholder says what it searches on; where the words do not fit next to the tabs the button is only the magnifier: always on Wetten en regels, below 1440 on Vanuit het kabinet and the Tijdlijn of a theme, below 1280 on the other Documenten pages |
| Chip | `.chip` | a secondary button in 13/20 with an edge of 2; chosen white on forest, down | 28 (`--h-chip`), 0 16 | a choice within a page (onderwerp, substance) |
| Active filter | `.chip.actief` | a secondary button with a 16 close icon | 36, 0 8 0 16 | stands under the switcher and field, so it has their height |

States, the same for every control: hover changes position, colour, edge or underline and never size; a button sinks when pressed, other things you click scale to 0.97 (see Motion); focus is the one `:focus-visible` ring (2px forest, 2 offset, white on the header bar), never restated per part; disabled is `opacity: 0.6` with `cursor: not-allowed`. Anything clickable is at least 24 tall; a smaller word gets padding with an equal negative margin (`a.tag`).

### Item types, status and AI

- **Item type** (`.tag`: wet, amendement, motie, brief, vraag, antwoord, vergadering, agenda, achtergrond): the word, no box, no icon; a link gets an underline on hover. In a list that mixes types it stands in the type column (`.soortkol`, 16/24/400 muted; see "Type column"); in the search suggestions it stays ink 13/18/500.
- **Status** (`.status`): an 8px dot plus the word, 13/18/400 ink (line 22 in a table). The word always carries the meaning.
- **AI summary** (`samStempel()` in kern.js, `.peil`): one mono line directly above the text it is about, in every place a summary or its gist shows: "AI-samenvatting · Claude · 27 nov 2026 · uit het automatische transcript, geen officiële bron". The reader knows it before reading. The link to the transcript stands with the other sources. No icon, colour or box.

### Standard sizes (Tobias)

Every new part is built from this table (and "Controls") without asking; do not pick sizes by eye. A part that is not in the table takes the row it looks most like; only when none fits, ask Tobias and add a row here. `node tests/ontwerptest.js` checks grid, type, weight, colour and radius in `assets/style.css` and must pass before every commit that touches `assets/`.

| Part | Class to reuse | Type (size/weight, colour) | Height | Padding and margin |
| --- | --- | --- | --- | --- |
| Page title | `h1` | 32/600 ink, line 40 | | `--ruimte-boven` above, 16 below |
| Card with a head | `.card` > `.kaartkop` (`h2` and an optional control or muted note on the right), as in `#mi-uitstoot` | 24/600 ink | head at least 56 | head 16 24, full card width, 2px `--accent` line under it, 24 to the content; the card gets `--schaduw-2` |
| Card | `.card` | | | padding 24, radius 8, 1px `--line`; 24 between cards side by side |
| Card footer with links | `.card > .kaartvoet` with `.knop.licht` | secondary buttons; in the head of Komt eraan on a theme page 13/500 (Tobias) | 36 (28 there, 0 8) | 24 above; 1px `--line` across the full card; 8 around, but no side padding without a card, so the first item starts at the line's edge; 8 between buttons there, 16 elsewhere |
| List row (one pattern for Net binnen, milestones and search results; Agenda keeps title first with its date and time in a column; Komt eraan: next row) | `.list li`, `.zoeklijst li` | left the type column, right the title, 16/500 ink; then one meta line 13/400 muted (date first, then status, ministry, person, Kamerstuk), 2 under the title, no tail under it (Tobias); in search one theme chip plus "+n", all on hover (Tobias: people scan the first words of each line) | | 16 above and below, 1px `--line` between rows; 16 between meta parts |
| List of moties, amendementen or mondelinge vragen in an opened row (Tobias; Net binnen, Tijdlijn, Agenda) | `ul.motielijst`, `motieItems()` in agenda.js | the title 16/400 ink; under it one meta line (`.regelmeta`, 13/18 muted), all equally important: indiener, Voor/Tegen or the appreciatie, the outcome with its dot. Plain text: only on hover a title or name turns forest with an underline | | 16 between items, 2 under the title |
| Item in Komt eraan (Tobias) | `.list.komt li`, `agendaLi()` in agenda.js | under each other: the date as on Agenda, 20/500 ink ("ma 11 jan", "Vandaag", "Morgen", a vague date as "Q1 2027"), on every item, with the time after it 13/18 muted; the type 16/600 ink (read first); the title 16/400 ink, at most three lines; the commissie or ministry 13/18 muted, then "Besloten" for a closed meeting (Tobias) | | four in view in equal columns (two from 999 down), 48 between them with a 1px `--line` in the middle, so the leftmost always starts at the page edge; 8 under the date; the strip slides sideways with the arrows in its head |
| Head of Net binnen and Komt eraan (Tobias) | `.ov-onder .kaartkop` | 24/600 ink, 2px `--accent` line | 48 | white; 8 above and below the text, 16 to the first row; the head of Net binnen has the search button on the right and is sticky under the header bar, the head of Komt eraan has the current recess next to its title, 13/18 muted on the same baseline, 16 apart ("Kerstreces t/m 11 jan", `.reces`; Tobias), scrolls away with its strip and has two arrow buttons at the right end (Tobias; `.komtknoppen`, 28 tall like the search button below it, chevron 16, 8 apart, at 60% when there is nothing further that way), and on a theme page "Agenda voor dit thema" 16 before them; no Agenda button on Overzicht, where the big Agenda button is right above it |
| Type column (every list with mixed types: Net binnen, Tijdlijn, Agenda, Aangevraagd, milestones without a fixed day, search results; not in a table with one type) | `.soortkol`, `soortKol(tag, tijd)` in kern.js | the `.tag` at 16/400 muted, so the titles lead (Tobias), on the baseline of the title; a longer type wraps ("Kamerbrief, Eerste Kamer") | line 24 | 176 wide (fits "Procedurevergadering"), 16 to the title (Tobias) |
| Day heading in Net binnen and Tijdlijn | `.list li.dagkop`, `dagKop()` in kern.js ("Vandaag", "Gisteren", "Morgen", else "Woensdag 9 dec" (year only outside the current year, also in "Nieuw sinds")) | 16/600 ink, like the month row in tables; the rows under it leave out the date | line 26 | 8 above and below (so every heading sits 24 under the line above it, the first one too), 1px `--line` under it (Tobias: the forest line of the block is the only heavy one); no `--line` above the first row under it |
| Search result groups (Precies dit nummer, Beste treffers, Komt eraan, Eerder) | `.zsectie`, `.zkop`, `.zmaand` | no card, like Overzicht: group head 24/600 ink with a 2px forest line 8 under it; month head as the day heading (16/600 ink, `--line`) | | 32 from the count line to the first group, 48 between groups, 16 from the head to the first row |
| Opening of Overzicht (Tobias) | `.ov-top` | headline 56/600, intro 20/28 (a sentence and three bullets, indented 24, 8 above), both `--card` on `--accent`, 16 between | as tall as its content plus 24 above and below | against the bar, forest to both window edges; two columns from 1160 (3fr and 2fr, 48 apart), under each other below that; the capitals of the headline start level with the top edge of the first button (Tobias; `text-box`) |
| Pressable button: Agenda, Onderwerpen and Documenten in the opening, Kamerdossiers on Onderwerpen (Tobias) | `a.toets` or `button.toets` with `.dop`, `dop()` in app.js | name 24/32/600 forest, explanation 16/24 muted under it, short enough for one line at 1280 (at most 363 wide), or all three grow; at the right a 40 forest block, radius 8, with a white 20px arrow right, or a chevron when it opens a list | face 88, all equal, plus an edge of 8 under it | white face, radius 8, 16 24 inside, 16 to the block; the edge is ink, on a white page forest with a 1px forest line around the face; 16 between the buttons, under each other |
| Filter menu with long names (Type and Commissie on Agenda) | `.facet-menu` | 16/24 ink, count 13 muted, checkbox 16 | row 32 | as wide as the longest name (max 640), so no name wraps (Tobias) |
| Group label in a filter menu | `p.tab-groepkop` in `.facet-menu` (Type on Agenda) | 13/600 muted | row 28 | 4 16, so its left edge lines up with the checkboxes |
| Theme and its onderwerpen in the Onderwerp filter of a table | `.facet-menu label.kop` (the theme, a choice for the whole theme) and `label.sub` (its onderwerpen) | as every filter menu row (16/24) | row 32 | the onderwerpen indented 48 on the left (32 more than the theme); 8 above every theme but the first; a theme with one onderwerp shows only the theme (Tobias) |
| Date menu in a table head (Tobias) | `.facet-menu.periode` (`datumMenu()` in tabel.js), in every table with a date column | from top to bottom: the switcher "Nieuwste eerst / Oudste eerst" (full width); "Van" and "Tot en met" (label 13/18 muted, field as every search field, 16/24); the year 16/24/600 between two 32 icon buttons; twelve months 16/24 with their number of rows 13/18 muted; three chips. First and last month forest with white 600 text, the months between them only a 1px forest line above and below (no light green or grey) | fields 36, months 50, chips 28 | 370 wide, 16 all round and between the parts, 8 between the year, the rows of months and the chips, 4 from label to field; months 4 x 84; ends at the right edge of the table |
| Documenten menu | `.tab-lijst a`; head `.tab-kolom .tab-groepkop` | page 16/24/500, head 20/28/600, both white on forest | row 32 | page 4 0; head 8 to its line, 8 to the first page; four columns 32 apart (16 below 1160, two columns below 1024) |
| Table head | `thead` via `tabelPagina()` | 16/600 ink on white, 2px `--accent` line under it | 56 | filters in use stay forest filled |
| Table cell | `.motietabel td` | title 16/500 ink, other cells 13 muted, line height 22 | | 16 on every side (8 left and right below 1280, so every table fits from 1200; narrower the table scrolls in its own frame, never the page; a filter menu that would leave the window opens to the left); theme cell 216 wide, chips do not wrap; the ministry column is 144 wide at 1280 and 200 from 1440, and long names are hyphenated |
| Emphasis block (the one thing to read) | `.mt-plek`, `.wp-stap`, `.mi-kans` | text 16; decisive line 600 | | 2px `--accent` border; `.mt-plek` and `.wp-stap` 16 24, radius 8; `.mi-kans` 16, radius 8 (it lies inside a card) |
| Path bar | `.kruimel` (`kruimel()` in tabel.js; `docPad()` for a document page) | 16/400 white on `--accent-hover`; the last step is the page itself, 500 and no link; links underlined on hover only (Tobias), white focus ring; steps split by "/" in `--line-op-accent` with 8 on each side; a step without a page (Documenten) is plain text; the name of a column goes to its overview page (Tobias). Steps: "Onderwerpen / Energie & klimaat / Vanuit de Kamer / Moties", "Documenten / Wetten en regels / Wetsvoorstellen / Kamerstuk 37101", with the names of the menu. The last step is short: the Kamerstuk or the reference ("Motie-Van der Plas, Kamerstuk 37052, nr. 35"), and a title that does not fit ends in "…". A chosen filter is not a step. A step to the list you came from goes back in history, with its filters and scroll position | 40 | 8 above and below, on the page grid |
| Key figures | `.stats` (`.vier` for four) with `.stat`: `.num` over `.lbl` | figure 32/500 `--sp-32` tabular, label 13 muted, ink on hover | | one strip with hairlines, cells 16 24; a cell is a link when a table filters to it |
| Begrotingscyclus on Begrotingen (one strip, Tobias: "I don't know where my eyes should go") | `h2`, then `ol.cyclus` (`begrotingscyclus()` in achtergrond.js): five cells in time order, each with date, name, and the documents or debates of that moment | date and links 13/20 muted; name 16/600 ink, 16/500 muted when it is past; the next moment is the one thing to read: "Volgende moment: 19 mei 2027" 13/600 forest, name 20/600 | | one strip with hairlines as `.stats`, cells 16; the next moment has the 2px `--accent` line of an emphasis block; 8 above the links, 4 between them; `--ruimte-blok` to the count line. After the Voorjaarsnota it shows the next cycle. A moment still to come names what arrives and its source (`begrotingsMomenten()` in tags.js) |
| Date under a phase | `.wf-datum` in `.wfasen` | 13/400 muted, tabular | line 18 | under the label |
| Theme tag | `.tchip` | 13/22 muted | 24 | 0 8, radius 8; the hover card with all of them (`.talle`) stacks them |
| Label next to a title or meta line (`Eerstvolgend`, `Kort`) | `.badge` | 13/500 | line 20 | |
| Label in front of a link (`Rapport:`) | `.badge.rapport` | size of the link, 16/500 | line 24 | |
| Tail in a table cell (vote count under Uitslag, "gestemd"/"ingediend" under Datum) | `.cel-staart` | 13/400 muted, line 18 | | under the cell text, no margin |
| EU laws and Kamerdossiers on a theme page | `.wp-meta.themaregel` | 13/400 muted, line 20, links as in `.wp-meta` | 20, one row each | under Net binnen (Tobias), 32 above, 8 between the two; "EU-wetgeving:" (open ones first) or "Kamerdossiers:" (most papers first), then names 16 apart, up to about 130 characters and no name over 50, then "Alle n EU-wetten" or "Alle n dossiers"; on Overzicht only |
| Document types on a theme page (Tobias) | `.soortrij` | 16/400 muted; chosen 500 ink with a 2px forest line under it; hover ink | 36 | 24 apart, `--ruimte-kop` above, on the row of the search field |
| Group heading in a table (EU-wetgeving on a theme page) | `tr.maand` | 16/600 ink, line 26 | | as the month heading: 1px ink line under it, sticky under the table head; no count, no explanation |
| Vote bar (opened motion, motion page) | `.stembalk` | no text: the counts stand in the headings under it (Tobias) | bar 4 | voor `--good`, tegen `--bad` (Tobias), 2 gap; max 640 wide, as wide as the columns under it; no party colour |
| Vote per fractie | `.fkolommen`, `.fstemmen` | heading 16/500 ink ("Voor 126", "Tegen 24"), fractie ink with seats muted | | voor left, tegen right (Tobias), columns 32 apart, rows 4 0 with a `--line` under each; alphabetical (equal weight); a fractie that voted both ways stands in both with "(verdeeld)"; "Niet deelgenomen: ..." muted under them |
| Full text on the page of a debate, Kamervraag or brief | `.vt`, `volledigBlok()` in document.js | `h2` with the search button on its row; source line and count 13 muted; left the speaker, question or answer 16/500 ink with fractie and time 13/18 muted under it; right the text 16/26 ink, a heading inside it 500; a match as in search | | left column 176 as the type column, 16 to the text, text at most `--leesbreedte`; 16 0 per part with a `--line` above, 8 between paragraphs |
| Header bar | `header.top` | tabs and Zoeken 20; wordmark 45/600 | 72 (logo with 12 above and below); logo 48, current tab and Zoeken 36; all centred | 24 between everything (no page scrolls sideways from 640 up) |
| Source line, AI stamp | `.peil`, `.small.muted` | 12/16 DM Mono, or 13 muted in a chart block | | 8 to the text it is about |

Three rules behind the table:
1. Things next to each other in one bar share one baseline; controls of the same kind have the same height.
2. A control against the edge of a bar is 8 from every side it touches (plus the 1px border), also in a corner (the year switcher in the chart head, footer links). Inside the card body controls line up with the text at 24, because buttons and chips carry their own edge.
3. Content and links of one card are separated by a `--line` hairline; blocks by white space, never by a fill.

### Radii

One corner on the whole site: **8** (Tobias).

| Element | Token | Radius |
| --- | --- | --- |
| Every box: tag, button, field, select, chip, card, menu, panel, dialog | `--r-control` (`--r-tag`, `--r-card` are the same 8) | 8 |
| Something inside a frame with 4 padding: a row in a filter menu or search suggestions; keycaps and `code` | `--r-binnen` (8 − 4) | 4 |
| Document sheets in the viewer (paper) | | 2 |
| Dots | | 50% |

Nested: inner = outer minus padding (8 − 4 = 4), so corners run parallel (Tobias). Nothing else gets its own radius.

### Icons

lucide, inline SVG through `ico()` in `assets/kern.js` (class `.ico`): **16px, stroke 1.5, `currentColor`**. Back-to-top is 18px. The select/disclosure chevron is one data-URI (`--chevron`, 16px, stroke 1.5). External links get a 12px arrow-up-right as a CSS mask, nothing else. No Unicode glyphs as icons (no ✓ ✕ ▶ ↑ → ↗).

### Motion

- One curve: `--ease` = `cubic-bezier(0.22, 1, 0.36, 1)`.
- Durations: `--d-kort` 150ms (hover, press, toggles), `--d-menu` 200ms (menus, tooltips), `--d-lang` 320ms (page entrance, expand).
- Keyboard: the Documenten button is a disclosure (`aria-expanded`, `aria-controls`, no `aria-haspopup`): Enter, Space or arrow down opens it, arrows move through the pages, Escape closes it; a column filter menu closes when focus leaves it with Tab. Escape in a page's own search field first empties it, then closes it and returns to its button. In search suggestions the option chosen with the arrow keys has a forest edge and the one under the mouse a `--line-sterk` edge, so two never look chosen. The document viewer shows an empty A4 sheet with "Document laden" where the first page will come, so nothing jumps (Tobias).
- Press: every button sinks (Tobias; `--zak`, see "Controls", also back to top), in `--d-kort`; with reduced motion the state shows without movement. `scale(0.97)` on the other things you click: filter options, suggestions, icon buttons, flat table head filters; not on text links and rows, nor on a button as wide as its row (`.klapknop`: it would shrink away from under the mouse and the click would miss). On the big buttons of Overzicht (`.toets`, Tobias) only the face moves, 2 up on hover, 6 down while pressed (`--d-kort`), so 2 of the edge stay visible; Documenten stays down while its list is open. No fill on hover, only the block turns `--accent-hover`. With reduced motion the face stands still. Menus rise 4px and fade. Page entrance: 8px rise and fade, only when the tab changes; on Overzicht only the content moves, the green stays put.
- Leave the way you came: an expanded table row, a filter menu and the document viewer fade out (`--d-kort`/`--d-menu`) instead of vanishing. The document viewer grows from the button that opened it (`scale(0.96)`, `--dv-oorsprong`) and shrinks back there. Exit fades use `@starting-style`/`allow-discrete`; browsers without them close instantly.
- The Documenten menu opens on hover after 100ms (passing over it does not flash it open); a click, Enter or arrow down opens it at once. Any route change closes it.
- Transition only color, background, border, box-shadow (the edge of a button), opacity and transform, each named. One exception: the Documenten list slides open from under the bar with `clip-path` (`--d-menu`, closes in `--d-kort`), which lays out nothing; with reduced motion it simply appears.
- Documented exception that animates size: the summary accordion (`grid-template-rows`, interruptible). Nothing else may animate width, height, top, left, margins or blur.
- Wordmark (`.wm-radar`, on request): the one long animation (about 1.7s), once per page load, and once more on the first visit to Overzicht after landing on another page. "milieu" and the logo stand still. Three thin white arcs (`--card`) leave the "u" and run right, behind the tabs; each letter of "radar" lights up (`scale(1.14)` to rest) when the first arc reaches it. Only opacity and transform. None with reduced motion.
- No number animates on load.
- `prefers-reduced-motion` turns movement into short fades.

## Rules

The standard list (Tobias). Every change to the look follows it: the sections above give the values, this list gives the rule. Where another line disagrees, this list wins. Rules are cited as "Rules, Margins 2".

### Margins

1. Every margin, padding, gap, position and `scroll-margin` is on the 8-point scale (4 only inside small controls; 1 and 2 only as baseline nudges) and comes from a token. No inline `style=""`; add a class. `node tests/ontwerptest.js` enforces both.
2. Use the role tokens, not raw sizes: 48 from the header bar, or 32 from the path bar, to the first thing on a page (`--ruimte-boven`); 16 from a heading, toolbar or active filters to what it heads (`--ruimte-kop`); 48 between blocks and to the footer; 24 inside a card (`--kaart-pad`).
3. Proximity: what belongs together is 4 to 16 apart, distinct blocks 48 to 64. A heading has more space above than below. White space separates blocks, a `--line` hairline separates content and links inside one card, never a fill.
4. Equal things get equal sizes on every page: every page title 48 below the bar, every toolbar 16 above its content, every card padded 24, every list row 16 above and below, every control of one kind the same height.
5. Bleeds (card head, card footer, the red new line) use the negative of `--kaart-pad`, never a fixed number. A control against the edge of a bar is 8 from every side it touches.
6. In tables everything aligns left, numbers and dates too; header text on the same line as the cell text below it.
7. The loading skeleton has the order and spacing of the page it stands in for.

### Typography and scale

1. One scale (`--t-*`) with fixed line heights in px; no other size and no unitless line height. 20 header tabs and card heads; 16 row titles, body, buttons, filters, switchers and fields; 13 meta, table cells and chips; 12 mono stamps; 24, 32, 40 and 56 for headings.
2. Weights 400, 500 and 600; never 700. Headings 600. Two heading roles inside content: group head 16/600, card head 20/500.
3. Tracking (`--sp-*`) only at 20 and up, always with its own size; the larger the type, the tighter.
4. Text of different sizes on one line shares one baseline (`align-items: baseline`, never centre). The page title is centred on the text in the controls next to it, middle of x-height on middle of x-height (`.kopbalk`; the `h1` has no bottom margin, so its box bottom meets the bottom of the 36 controls: title baseline 9 up plus half of its x-height 8 equals control baseline 13 up plus 4; DM Sans x-height 0.5 em, measured).
5. Text colour follows its job: ink for what you read, `--muted` for everything that describes or names a kind. Two text roles only.
6. Every list row is built the same way: left the kind in a column (16/400 muted, Tobias), right the title (16/500 ink) with one line under it: date and context (13, muted). Only Agenda puts date and time in a column of their own; an item in Komt eraan stacks date, type, title and commissie (Tobias). See Standard sizes, "List row" and "Type column".
7. Dates as `3 dec 2026` (the long month only inside a sentence), numbers in Dutch notation with `tabular-nums`. DM Mono only for identifiers, stamps and chart labels.
8. No uppercase tracked labels, no italic for emphasis, no trailing period on headings, labels and buttons (full sentences keep theirs). No greeting copy, exclamation marks, hype words or unverifiable claims.

### Color restraint and contrast

1. White is content, ink is text and line, forest is head, action or "you are here", red is attention. No other hue except the yellow dot of the traffic light; no pale green, no blue, no other greens. Colours only as tokens: no hex or `rgba()` outside `:root` (the test checks it).
2. Red only for what needs attention now: today on Agenda while something today is still coming, Eerstvolgend, the "Nieuw sinds" line, the measured chart line, the logo bar, verworpen. What is past is not red: today turns grey once its last meeting has ended, and "Nog n nieuw" next to "Toon 10 meer" is muted.
3. No fills: no grey surfaces, no coloured row backgrounds, no gradients, gradient text, glows, coloured shadows, washes or blur. Shadows are the layered `--schaduw-*`.
4. Text at least 4.5:1 on white (ink 18.6, muted 5.6, `--alarm-tekst` 5.9); `--alarm` and `--warning` never as text. Field edges at least 3:1 (`--knop-rand`).
5. Status is a dot plus a word in sentence case: the dot carries the colour, the word the meaning and stays ink. No colour or icon per theme, sector or category.
6. Links are forest with a hairline underline (solid on hover); row titles are ink, document kinds in the type column muted, with an underline on hover.

### One focal point per viewport

1. Each screen has one thing that is read first: on a list page the title and its search; on Overzicht the headline, then the three large buttons, then Komt eraan, then Net binnen; on Agenda today and Eerstvolgend; on a record page its emphasis block (next step or vote).
2. One main chart per screen, the largest drawn thing; anything else that shows data is smaller and different in kind (a strip of key figures, a vote bar, a table).
3. One forest main button (`.knop`) per opened row or block; the rest is `.knop.licht` or a text link.
4. Red once or twice per screen. Never three signals for one fact: no stripes on the left of cards, no double rings, no filled badges or pills.
5. Every page has exactly one visible `h1` (Agenda and Zoeken; Zoeken reads "Zoekresultaten: <query>", or "Zoeken" without one). A page switcher sits next to the title (Agenda, Wetgeving) or, when it has many options (theme pages), on its own row under it.
6. Equal tiles in a row are not a layout default: key figures sit in one strip with hairlines; the theme grid is a list of destinations.

### Clear affordances and micro-interactions

1. What you can click looks clickable: links underlined, buttons and page switchers with a thick edge, filters with a chevron. A row title that opens its row is text; the chevron says it opens.
2. Everything that expands has one 16px chevron to the right of its label that turns 180° when open (`.klapknop`, `.uitklap`, `.facet`, the Agenda toggles), and opens with the accordion (`grid-template-rows`, `--d-lang`). The label says what will appear ("Nog 8 nieuw sinds …", "Toon agenda (6 punten)").
3. Every hover and focus is visible inside the palette: a 1px `--line-sterk` (or forest) edge on hover, the 2px forest focus ring, the 4px forest strip on a hovered or open row. Buttons sink when pressed; text links and rows never move.
4. Motion only on colour, background, border, opacity and transform (and `clip-path` for the Documenten list), each named, with `--ease` and a `--d-*` duration. The summary accordion is the only size animation. No `transition: all`, no looping or bouncy motion, no hover scale on cards, no number counting up. `prefers-reduced-motion` stops movement and transitions.
5. Leave the way you came: menus, opened rows and the document viewer fade or shrink back to where they came from.
6. Past is quieter than coming: past rows have muted titles and past days a grey date. A meeting whose end time has passed counts as past (grey, in Geweest, out of Komt eraan) even while the Kamer still lists it as Gepland.
7. Icons are lucide through `ico()`, 16px (20 in the block of a pressable button), stroke 1.5. No emoji or Unicode glyphs as icons, no arrows appended to link or button text, except in the block of a pressable button (Tobias).

### Low-friction navigation

1. Every page with a list or a long text has its own search button (Tobias), at the right end of the row with the title, the switcher or the head of the list. Every list state lives in the URL (filters, search, order, opened row), so back, reload and a shared link show the same view.
2. A step in the path bar to the list you came from goes back in history, with its filters and scroll position.
3. Controls sit in the same place on every page: title left and right on that row the search button, download and copy link, in that order (36 tall; Tobias; `lijstKnoppen()`: copy link is outermost because it is always there); a page switcher right after the title on that row (`.kopnaast`: Agenda, Wetgeving; title, tabs and search field stay on one row from 1200 up, Tobias: the search field gives way first; below 1400 the tabs have 8 left and right instead of 16, no gap between them and 16 on both sides of the switcher; a page may have a short name in the switcher, the third value in `KOLOMMEN`: "AMvB's"), or on its own row 16 under the title when it has many options (`.kopschakelaar`: the theme tables), with the search field right on that row; the bottom edge of every control on the title's baseline; active filters under that; then, only with a search, filter or period, a quiet count line (13 muted, `#wtel`: "481 van 1.220 moties"; no count without one, except on Aangevraagd; Tobias); the table 16 below. A long table shows 100 rows, then the secondary button "Toon 100 meer" (`#tmeer`, `TABEL_STAP` in tabel.js; Tobias), 16 under the table; with 50 or fewer left after that they come along ("Toon 137 meer"). Such a button always names how many it adds, never how many are left (Tobias; also Net binnen, Tijdlijn and Zoeken); search, filters, counts and the CSV always cover every row. Titles in a list hold no links of their own: a law named in a title is bold inside the one row link (links to the law stay on the bill page). Every opened table row starts with "Gaat over:" (`MRKern.gaatOver`, added by `bindTabel` for all tables; Tobias), as a label (`.mtelling`) over a list with one link per line (`.mstappen`, as in the other detail rows; list form): Dutch laws to their own page, EU law to EUR-Lex, and key documents or reports (Kerndocumenten, Rapporten, begrotingen, uitspraken) to their own row, `#kerndocumenten/<groep>?open=<id>`; the row never links to itself.
4. Nothing new hides on another page: "Toon 10 meer" makes Net binnen longer in place, and the text next to it counts what is still new below; two buttons close together never go to the same page, so Komt eraan has no Agenda button on Overzicht (Tobias).
5. A switcher only switches views of this page; a link that leaves the page goes in a card footer or a button.
6. Keyboard: a menu opens with Enter, Space or arrow down, moves with the arrows, closes with Escape or when focus leaves it. The skip link and focus order follow the page. After a click on a link in the page the focus goes to the new page's `h1` (no ring, it is not a Tab stop); a focused control never sits behind the sticky header, table head, or month or week heading (`scroll-margin-top`).

### Media art direction and touch ergonomics

1. No photos, illustrations or decoration. The only drawn media are the emissions chart and documents in the viewer; the chart follows `agent_docs/uitstoot-grafiek.md` (one red measured line, neutral reference lines, labels that never touch).
2. Every figure carries its peildatum stamp with the official identifier (`.peil`).
3. Documents open in the viewer, never as a download; the viewer grows from its button and returns there.
4. Desktop with a mouse only (no phone layout), but targets stay easy to hit: at least 24 tall (theme chips get an invisible extension), controls 36, chips 28, the row disclosure 32; a click anywhere on a row opens it, not only on its chevron.

## Template check

Swap "milieuradar" for another environmental site (a city air-quality monitor, a national climate dashboard) and ask what would still fit. These parts survived the swap, so each one gets a rule:

| Survives the swap | Rule |
| --- | --- |
| Green accent | Forest is the accent, but not the identity on its own. The identity is white paper with near-black ink, the solid forest header, the three-bar mark (one red bar), the lowercase wordmark, and red meaning "now or over the limit". |
| An emissions line chart | Every measurement is shown against the target of the Dutch law that governs it, and only that target: the Klimaatwet line (−55% vs 1990) only on the total of all greenhouse gases; the stikstofwet target only as a reduction against the PBL projection for 2030, never as an invented line back to 1990. The target is stated in one sentence next to the chart. A new indicator without a legal target and that sentence does not ship. |
| A mono source caption | Stamps name the official identifier, not just the organization: `tabel 85668NED`, `Kamerstuk 36169`, zaak and activity numbers, the station. "Bron: CBS" alone is not enough. |
| A stat strip with counts | Stat labels name the parliamentary unit and its period (moties, Kamerbrieven, toezeggingen; "sinds het begin van de Kamerperiode"). Never generic units like items, updates or records. |
| Neutral dashboard chrome | Overzicht is about what the Kamer does: what is coming, then what just came in, in the words and order of the Kamer. The measurements have their own page (`#uitstoot`), linked from the footer (Tobias). |

What did not survive the swap, and must stay: the Kamer-native material itself (moties with the vote per fractie, Kamerstuknummers, commissies, toezeggingen, the agenda of the Kamer), equal weight for all fracties, and Dutch throughout.

## Where things live

- Tokens: top of `assets/style.css` ("ontwerpknoppen").
- Icons: `ICO` and `ico()` near the top of `assets/kern.js`.
- Emissions chart with its targets: `assets/milieu.js`.
- Themes: `THEMAS`, the rules engine and the shared item list in `assets/tags.js`; keyword rules in `data/tags.json`; noscript list in `pipeline/noscript.js`.

### Known duplication (to dedupe later)

- Three list-item renderers build their own meta row: `agendaLi` (agenda.js), `NET_HTML` (Net binnen, app.js) and the zoek item (zoekpagina.js). They share the type column (`soortKol()`) and the `.regelmeta`/`.zmeta` style. A list in an expanded table row is not duplicated any more: always `lijstBlok(kop, regels)` (kern.js).
