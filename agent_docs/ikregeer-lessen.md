# Lessons from ikregeer.nl for MilieuRadar

Analysis of 2 Dec 2026 (desktop, 1440 wide, Chrome). It compares https://ikregeer.nl/ (a Dutch site that follows the whole Tweede Kamer) with MilieuRadar (live site and code at commit `1c9fb8b`).
Read this before any UX or layout work that this file names. Line numbers (`~613`) are from `1c9fb8b`; a refactor of `regels.js`/`app.js` was in progress that day (Net binnen and the motie koppeling moved to `regels.js` as `netBinnen()` and `ingediendBij()`, `indienerKort` to `kern.js`), so find code by function name first (`graphify query` or grep). It is advice, not a rule: `DESIGN.md` and the root `CLAUDE.md` still win.
Every recommendation says whether it fits the current rules or needs Tobias first.

## Status (3 Dec 2026)

Tobias chose on 2 Dec 2026: build everything except A7, A8, B4 and B6.
- **Built:** A1 to A6, A9, A11, B1, B2, B3, B5, B7 and C1 to C11. DESIGN.md and `assets/CLAUDE.md` describe the result; this file keeps the reasoning.
  For C7, the first option was chosen: meta at 13 muted, titles at 15/500.
- **Not built:**
  - A7, A8, B4 and B6 (rejected).
  - A12, because it depends on A8.
  - A10 (measured: the whole Overzicht render, chart included, takes about 30 ms after the data is in; the wait is the JSON, which the lists need themselves, so drawing the lists first gains far less than the 300 ms threshold).

## How to use this file (for agents)

- Work one recommendation per commit, in the order of the tables below. Each one names its files, what "done" looks like and how to check it.
- **Fit** column:
  - **OK**: fits `DESIGN.md` and "Bewust weg" as written. Build it directly from DESIGN.md, "Standard sizes".
  - **Ask**: changes a written rule or brings back something removed. Ask Tobias first. On a yes, update the rule in `DESIGN.md`, and `assets/CLAUDE.md` where it describes the page, in the same commit.
- Before every commit that touches `assets/`, run these:
  - `node pipeline/versie.js`
  - `node tests/ontwerptest.js`
  - `node tests/regelstest.js`
  - `node tests/zoektest.js`

  Also take a screenshot of the page at 1440 wide with `preview_start` (name `site`).
- Do not copy ikregeer's look: purple, pills, filled badges, cards around every row, the marketing home page, the promotion blocks. Copy the *structure* and the *order of information*. See "Do not copy".

## Why ikregeer.nl feels intuitive

Ranked by how much each point explains the difference. Points 1 to 5 are about structure, not styling.

1. **Every object has its own page and URL.** These all have an address: a vote (`/tweede-kamer/stemming/<id>`), a dossier (`/dossier/37020-XXIII`), a person, a party and a topic. You can bookmark, share or open each one in a new tab, and the back button does what you expect. MilieuRadar has a page only for a bill. Everything else is a table row that opens in place. Since `tabelQuery()` in `assets/tabel.js:40` never writes `open=`, even an opened row has no address.
2. **The outcome is visible without a click.** On `/tweede-kamer/stemmingen` every item shows four things before you open it: the outcome word, the full title, the date, and a thin for/against bar with "123 voor, 26 tegen". On MilieuRadar's Moties page you see only a dot plus a word. The count and the parties appear only after you open the row.
3. **Detail pages answer the question first and give the bookkeeping last.** A vote page opens in this order: outcome, title, a meta line ("Stemming · 1 december 2026 · Met handopsteken"), then a big bar with the counts at both ends. After that comes a list of all parties with seats and their vote. Identifiers and "Details" sit in a side column. MilieuRadar's opened motion starts with `Zaak 2026Z26588 · document 2026D61503`.
4. **Progress is a stepper with dates.** A dossier page shows five steps: Ingediend, Schriftelijke ronde, Plenair debat, Stemming, Eerste Kamer/Staatsblad. A finished step has its date under it; a later one says "Nog niet bereikt". Next to it are the counts "60 documenten · 39 moties · 13 amendementen" and a separate "Volgende stap" block with a date. MilieuRadar's bill page already has a phase bar and a next step, but the bar has no dates and the page has no counts.
5. **Everything links sideways.** A vote links to its agenda item and to its motion. A dossier links to its votes, its most active members and related dossiers. These links appear as "Gerelateerde items": typed rows with a chevron. You can always take a next step without searching. In MilieuRadar these links exist but are scattered over the opened row, and some go straight to tweedekamer.nl.
6. **You always know where you are.** Each inner page has a breadcrumb (`Home › Stemmingen › <title>`), a highlighted item in the left navigation and an H1. The H1 is usually followed by one plain sentence on what the list holds. All object types are visible in the navigation at once, with no hover menu. In MilieuRadar the nine document pages sit behind the "Documenten" hover menu, and the active tab does not say which of the nine you are on.
7. **Few facts per row, one shape per object type.** A list item has three or four facts, and every vote looks like every other vote. The Moties table in MilieuRadar has seven columns. Its theme chips stack and give rows uneven heights, and its title column takes only 38%.
8. **Plain-language labels and rules next to the data.** ikregeer's own labels are plain: "Stemmen per fractie", "Stemstatistieken", "Volgende stap", "Nog niet bereikt", "Niet deelgenomen". Where a rule decides a status, it states the rule in the same place. On `/tweede-kamer/kamervragen/open` it says "De termijn is 3 weken; een uitstelbericht verlengt die niet." next to count chips that also filter. It rarely explains Kamer jargon itself; the one tooltip found is on "Kabinet: Oordeel Kamer". MilieuRadar uses Kamer terms without explanation ("Appreciatie kabinet", "Oordeel Kamer", "Kenmerk", "Rapport?"), and its 21-day rule sits in a note under a long table. Jargon help is therefore a chance to do better than ikregeer, not to copy it.
10. **Numbers come with their basis.** For example "38 van 48 stemmingen eensgezind", "Dagen open 64", "Aanwezig bij hoofdelijke stemmingen 98% (56 van 57)". AI text is labelled at the top and bottom, and each sentence links to its source ([1]–[58] on `/dagoverzicht/2026-11-16`). MilieuRadar already does the same with its peil stamps and the summary stamp ("Samenvatting · door · datum · op basis van het automatische transcript"). Keep it.
9. **Server-rendered and immediate.** Each page arrives complete, so you never see an empty skeleton. MilieuRadar briefly shows its loading skeleton on Overzicht. That is acceptable, but it makes the first impression slower.

Where ikregeer is weak, so we keep our way:
- Promotion blocks (Wrapped, Sint) sit at the top of the right column on every inner page.
- There are two navigation systems: a top header on the home page and a left rail on inner pages, with different items.
- One motion is spread over five or more URLs: stemming, zaak, besluit and two document pages. The vote page lacks the motion text and indieners. **Lesson: when we add pages, make one canonical page per object that holds text, vote and links together** (B1).
- Older templates (`/onderwerp/…`) use "02-12-2026", English thousands separators and cut-off titles.
- The motions list shows no outcome and is in a jumbled order.
- Raw Parlis text appears on zaak pages.
- A long dossier is one flat list of 60 titles without dates.

MilieuRadar is stronger in these places, so keep them:
- the motion text with the decisive part in bold;
- the in-site document viewer;
- the Agenda with summaries;
- the emissions chart against the legal target;
- source stamps.

## Recommendations

### A. Within the current rules (build directly)

| # | What | Where | Done when | Fit |
|---|---|---|---|---|
| A1 | **Write the opened row into the URL.** On open or close, add or remove the row key in `open=` with `history.replaceState`, the same way filters are written. On load, `?open=` already works (`tabel.js:212`). | `tabelQuery()` and the row toggle in `bindTabel()` (`assets/tabel.js`) | Open the Waddenzee motion on `#moties`, reload: the row is still open and scrolled into view. Close it: `open=` is gone. Filters and `volgorde` survive. | OK |
| A2 | **Show the vote count in the table.** In the Uitslag cell of Moties and Amendementen, put a second line under the status at 13 ink-2 (the tail size), in the format already used in Net binnen: `Voor 146 / Tegen 3`. Leave it out when there is no vote. | `motieDef()` (`assets/app.js` ~613), reuse the vote tail of Net binnen (`NET_HTML` in `app.js`) | Every voted motion shows its count without opening. Rows without a vote are unchanged. The ontwerptest passes. | OK (cell content; type sizes from the table) |
| A3 | **Put the answer before the bookkeeping in the opened motion.** The order becomes: the indieners and "Ingediend bij \<meeting\>", then the motion text, then the vote, then the links. The `Zaak … · document …` identifiers move to one muted 12 DM Mono line above the links, like a source stamp. | `motieDetail()` (`assets/app.js` ~645) and the same order in `verzoekDetail` and the Kamervragen and Kamerbrieven details | The first line of every opened row is about content, not numbers. | **Ask**: DESIGN.md "Detail row" (line 246) fixes the identifiers first |
| A4 | **Dates on the phase bar of a bill.** Under each finished step, put its date at 13 ink-2 ("3 nov 2026"). Under the current step, put the next date if one is known. Later steps stay muted with no text. Use the dates `wetStappen()` already has. | `.wfasen` in `wetPagina()` and `faseBlok()` (`assets/app.js` ~536), data from `regels.js` `wetStappen()` | `#wetgeving/37052` shows the date of Voorbereiding. The test in `tests/regelstest.js` covers the step dates. | OK (tail size 13, existing component) |
| A5 | **Counts on a bill page.** Add one stat strip with hairline dividers under the meta line: "n Kamerstukken · n moties · n amendementen · n Kamervragen". Each count is a link to the matching table filtered on the Kamerstuk (`#moties?q=37052`). | `wetPagina()` | Counts match what the timeline shows, and each link lands on a filtered table with that number of rows. | OK (DESIGN Don't 10: "stats sit in one strip with hairline dividers"; the unit is named) |
| A6 | **One "Hoort bij" group in every opened row.** Collect the sideways links in one labelled group above the buttons, always in the same order: the bill (`#wetgeving/<Kamerstuk>` when the Kamerstuk is a bill on our site), the meeting where it was submitted (`#agenda/a-<nr>`), the vote day (`#agenda/s-<datum>`), "Alle moties bij dit Kamerstuk" (`#moties?q=<nr>`), and for a letter the commissieverzoek. Only internal links go here; tweedekamer.nl stays an underlined source link. | `motieDetail()`, `vergaderRegels()`, Kamerbrief and Kamervragen details in `app.js` | Every opened motion on `#moties` whose Kamerstuk is a bill on our site links to that bill page with `MRThemas.wetHref`. Today `wetHref` is only used for bills themselves (`themas.js:343`). | OK (links group exists; this orders it) |
| A7 | **Turn the indiener into a filter link.** In the Indiener cell and the tail of Net binnen, the surname links to `#moties?indiener=<naam>`, the existing filter. That gives a per-member view without a Per fractie page. | `indienerKort()` (`kern.js`) and the cell in `motieDef()` | A click on "Beckerman (SP)" shows only Beckerman's motions, with the filter chip visible. | OK? It is a link in a row, and links are forest, so check DESIGN Don't 2. Ask if unsure. |
| A8 | **Explain Kamer terms where they appear.** Add a small `UITLEG` map in `kern.js`: Appreciatie kabinet, Oordeel Kamer, Ontraden, Overgenomen, Aangehouden, Kamerstuk, Kenmerk, Commissieverzoek, Hoofdelijke stemming, Tweeminutendebat, Procedurevergadering. Show each as the help card already used for footnotes in the document viewer (14/20, `--card`, `--line`, radius 12, 420 wide), opened by a 16px lucide `info` icon button next to the column label or term. Write one neutral sentence per term, with no opinion. | `kern.js`, `tabelKoppen()` in `tabel.js`, CSS reusing the footnote card class | Hovering or focusing the icon next to "Appreciatie kabinet" explains it in one sentence. It works with the keyboard and Escape closes it. | OK, but add a row "Term help" to DESIGN.md "Standard sizes" (the closest existing part is the footnote card) |
| A9 | **"Niet gestemd" instead of a default "In behandeling".** A motion with no outcome and no vote date shows a neutral grey dot with "Nog niet gestemd", or the vote date when known (that case already works). "In behandeling" suggests that someone is working on it. | `uitslagPill()` (`kern.js:75`), used by the Uitslag column | No motion without data shows "In behandeling". The filter values change with it. | **Ask**: status words are listed in DESIGN.md "Attention and meaning" |
| A11 | **A number in search goes straight to its item.** ikregeer: "Een zaak-, document- of kamerstuknummer… opent meteen de pagina." When the query is exactly a bill's Kamerstuk number on our site (`37052`), a zaak number (`2026Z26588`) or a D-number, the first suggestion is that item ("Kamerstuk 37052: Wijziging van de Omgevingswet…"), and Enter opens it (`#wetgeving/<nr>`, or the row via `?open=`). | `zoek.js`, the header suggestions in `zoekpagina.js`; describe it in `agent_docs/zoekfunctie.md` | Typing `37052` + Enter in the header field lands on the bill page. Add a case to `tests/zoektest.js`. | OK |
| A12 | **State the rule where it decides a status.** Move the 21-day note for Kamervragen (`app.js` ~810, under the table) into the term help of A8 for "Termijn verstreken" and "Uitstel gemeld". Do the same for any other status that depends on a rule. | `kern.js` `UITLEG`, `VRAAG_DEF` | The rule can be read where the status is shown, not only under 500 rows. | OK with A8 (it is not an intro text) |
| A10 | **Faster first paint on Overzicht.** Draw Net binnen and Komt eraan as soon as their data is in, before the emissions chart and the theme data. Or inline a small "latest 10" JSON that the Action writes. | `init()` in `app.js`; Action step if a JSON is added | On a throttled "Fast 3G" profile in Chrome devtools, the lists show before the chart, and the skeleton is visible for a shorter time than now. | OK (measure before and after; drop it if the gain is under ~300 ms) |

### B. Needs Tobias first (changes a rule or a "Bewust weg" item)

| # | What | Rule it touches | Why it is worth asking |
|---|---|---|---|
| B1 | **A page per motion and amendment** (`#moties/<zaak>`), built like the bill page. It has a back link and H1 (the subject), a meta line (type, date, indieners, Kamerstuk), a vote block (outcome word, counts, the parties for and against), the motion text, "Hoort bij" (A6) and the source links. The table title becomes a link, as a bill title already is. | DESIGN.md line 244: "Only a Wetsvoorstel title is a link" | This is the biggest single structural gap compared with ikregeer (point 1). It makes motions shareable and searchable. A1 is the cheap half of it. |
| B2 | **A vote bar.** Draw one 4px two-part bar in the opened motion and on B1's page: the voor part in ink, the tegen part at `--line` strength, and the counts as text at both ends. Use no red and no party colours. | DESIGN.md line 246: the detail row has "no bars"; Do 9 allows "a list with bars" as secondary data | It is the fastest way to read how close a vote was (point 2). |
| B3 | **Per-fractie vote as a list instead of two text blocks.** Show one row per fractie (alphabetical, so equal weight) with the vote as a word: Voor, Tegen or Niet deelgenomen. Optionally add seats in ink-2. | DESIGN.md line 246 (the two-column text) | You can find "what did my party vote" by scanning one column. "Niet deelgenomen" is visible, while today it is missing. |
| B4 | **Show all document types at once.** Replace the Documenten hover menu with a second row on document pages: a `.schakelaar` with Wetgeving, Moties, Amendementen, Kamervragen, Kamerbrieven and the Overig groups. The current page is the chosen option. | DESIGN.md "Header" (line 81) and the menu rules | This is wayfinding (point 6). Today the nine main lists are one hover away, and the active tab does not say which one you are on. |
| B5 | **Fewer columns on Moties.** Drop Kamerstuk, which already sits in the title "(t.v.v. 37020-XIV-76)", in the detail and in A6. Give the title 46% and keep Thema at most one chip plus "+n". | DESIGN.md "Column order" (line 239) | You can read the rows in one pass, and rows keep an even height (point 7). |
| B6 | **One line under each page title** ("Alle moties over milieu en klimaat, de nieuwste eerst."). | "Bewust weg": subtitles were removed on 23 Nov 2026 | Only if Tobias wants to revisit it. ikregeer's one-line subtitle is a large part of why each page is self-explaining. Do not do this unasked. |
| B7 | **Date column on Moties says what it is.** Today it is the vote date when there is one and the submission date otherwise (`app.js` ~610). Either name it "Gestemd / ingediend" or always show the submission date and put the vote date in the Uitslag cell (A2). | DESIGN.md Tables, the date column | An ambiguous sort key confuses anyone who sorts. |

### C. Visual polish

ikregeer's look, measured from its Tailwind build (`app-B8ET9CFy.css`) and the classes on its inner pages:

| Part | ikregeer | MilieuRadar now |
|---|---|---|
| Fonts | Instrument Sans for UI and body. Bricolage Grotesque 700/800 only for h1 and big numbers. | DM Sans for everything (with `opsz`), DM Mono for stamps |
| Type scale | 40/44, 28/32 (list h1), 26/30 (detail h1), **17/24/600** row title, 15/22 body, **13/18/500** meta, 12/16 label. Exactly one line height per size. | 45, 30, 24, 18, **15/500** row title, **14/400 ink-2** meta, 13, 12. 20 different line-height values in `style.css`, mixing unitless and px. |
| Reading width | Paragraphs at 520 to 640px; main column about 640 | `--leesbreedte: 92ch` (about 760px at 15, about 910 at 18) |
| Page width | 1240, as a 232 rail + main + 300 aside | `--breedte: 1720px` |
| Colour | Neutral chrome (page-coloured header and nav). One brand colour for interactive and "here". Two meaning colours (voor blue, tegen orange) used the same way in badge, bar, counts and member lists. | Forest header (64), forest table head (56), forest heading bars (60): three large green areas on one screen |
| Lines and depth | Opaque warm hairline about 1.2:1; no shadows on static cards | `--line` ink at 18%; `--schaduw-2` on cards |
| Spacing | Every block in main is 16 apart; one rhythm | `h3.groepkop` 48 above, `h2` 40 above (DESIGN.md says 40) |

**Why it reads calm:**
- A row has three clearly different levels: label 12, title 17/600 ink, meta 13 muted.
- MilieuRadar's title (15/500 ink) and meta (14/400 ink-2, 8.3:1) differ by 1px, one weight step and nearly no darkness, so a row reads flat.
- Add the narrow column, the colourless chrome and very few spacing values.

| # | What | Where | Fit |
|---|---|---|---|
| C1 | **One line height per size.** Write the pairs next to the `--t-*` tokens: 12/16, 13/18, 14/22, 15/22 (UI), 15/24 (reading), 18/26, 24/30, 30/36, 45/52. Then replace the loose values, starting with `body { line-height: 1.55 }`, `h2 1.25`, `h3 1.35`, `.card > h3 1.3` and footer `1.6`. | `assets/style.css`, DESIGN.md "Type" | **Ask** if new `--lh-*` tokens are needed (CLAUDE.md: no new tokens without asking); the visual change is small |
| C2 | **Narrower reading width.** `--leesbreedte` 92ch → about 66ch. It is used 15 times: the Overzicht intro, motion text `.mt-plek`, summaries, bill title. | `assets/style.css:72` | **Ask** (visible on many pages; DESIGN.md names the token, not its value) |
| C3 | **40 above every section head.** `h3.groepkop` has 48 (`style.css:193`); DESIGN.md "Spacing" says 40. Keep blocks inside a section 16 apart. | `assets/style.css` | OK (aligns code with the rule) |
| C4 | **Figure first in stat blocks.** Use a `dl` with the figure at 30/500 `--sp-30` `tabular-nums` and the label under it at 13 ink-2, in one strip with hairlines. Use it for A5 and the latest figure in the chart block. | `assets/milieu.js`, `wetPagina()` | OK (Standard sizes "key figures", Don't 10) |
| C5 | **One back-link style.** Give `.terug` ("Alle thema's", "Alle wetsvoorstellen") the tail style: 13 ink-2, 8 above the h1, the same on every page. Add it as a row in "Standard sizes". | `assets/style.css`, DESIGN.md | OK (new row based on "Source line"/tail) |
| C6 | **Record-page pattern.** Write one order for every page about one thing (bill now, motion if B1 happens): back link → status (dot plus word) → h1 → one meta line with middots → key figures or phase bar → the one emphasis block → "Hoort bij" → content → source stamp. | DESIGN.md "Bill page" | OK (documents what exists; B1 reuses it) |
| C7 | **Stronger row hierarchy.** Either meta at 13 `--muted` with titles at 15/500, or titles at 18/500 as on Agenda. Both sizes are already on the scale. | DESIGN.md Do 6, "List row" | **Ask** |
| C8 | **Calmer chrome.** Keep the forest header. Make the table head white with 15/600 ink text over a 2px forest line, and turn the forest heading bars on Overzicht into an h2 over a card with a 2px forest top line. This is the largest single visual difference. | DESIGN.md "Colour", "Table head", "Section above a card" | **Ask** (Tobias chose these forest areas on 24 Nov 2026) |
| C9 | **Lighter hairlines and no card shadow.** `--line` 18% → about 12% (the high-contrast block at `style.css:949` stays). Remove `--schaduw-2` from static `.card`. | `assets/style.css` | **Ask** (both are written values) |
| C10 | **Narrower page.** `--breedte` 1720 → about 1440. Tables still fit at 1280. | `assets/style.css:70` | **Ask** (changes every page) |
| C11 | **Underlined tabs inside a page.** Replace the solid `.schakelaar` on Wetgeving and theme pages with tabs: 15/500 ink-2; the selected tab is ink with a 2px forest bottom line. | DESIGN.md "Switcher" | **Ask** |

C1, C3, C4, C5 and C6 are safe to start with. Propose C8, C2 and C7 to Tobias together with screenshots before and after. Those three change the feel most.

## Do not copy

- Purple accent, party colour per fractie, filled pills (AANGENOMEN), uppercase tracked labels. DESIGN.md forbids them: Don't 4, 5 and 7.
- Promotion blocks and the marketing home page. Overzicht stays measurement plus parliament (DESIGN.md "Template check").
- Accounts, follow buttons, feed, chat, "Wrapped". They are out of scope.
- Hand-made dossier filters and labels. They are "Bewust weg". Official Kamerstukdossiers have pages since 15 Dec 2026 (`#dossiers/<nummer>`).
- Sorting the party list by seats. MilieuRadar gives every fractie equal weight, so it stays alphabetical.
- A Per fractie or Kamerlid page. It is "Bewust weg"; A7 is the allowed alternative.

## Evidence

ikregeer.nl pages checked:
- `/`
- `/tweede-kamer/stemmingen`
- `/tweede-kamer/stemming/ff8bc4b3-9134-41ef-9a19-69a7dc995f6c`
- `/dossier`
- `/dossier/37020-XXIII`
- `/onderwerp`
- and the pages listed in the sections below.

MilieuRadar pages checked on the live site:
- `#overzicht`
- `#moties` (opened row)
- `#wetgeving`
- `#wetgeving/37052`
- `#themas`
