# Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak en EU-wetgeving

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Achtergronddocumenten (`#kabinetsplannen`, `#begrotingen`, `#rapporten`, `#rechtspraak`, `#eu-wetgeving`)

- Tabelpatroon (`achtergrondDef()`/`achtergrondPagina()`), een pagina per groep (sinds 17 nov 2026): Kabinetsplannen, Begrotingen,
  Rapporten, EU-wetgeving, Rechtspraak, met het `label` van de groep als titel. Tot 23 dec 2026 heetten ze samen Kerndocumenten.
  Een nieuwe groep in `data/achtergrond.json` moet ook in `ACHTERGROND_PAGINA` (tags.js, haar adres), `EENHEID` (achtergrond.js) en `KOLOMMEN` (tabel.js, het menu).
- Kolommen: Document, Soort, (op Begroting) Hoofdstuk, Uitgever, Onderwerp, Kenmerk, Datum. Per reeks één rij
  (nieuwste editie); eerdere edities, links en de leesknop in de uitgeklapte rij (`achtergrondDetail()`). Begrotingen en
  jaarverslagen: een rij per hoofdstuk. Onderwerp per hoofdstuk: `HOOFDSTUK_TAGS` in `tags.js`.
- Groepen met `"verborgen": true` (nu geen) staan nergens, ook niet op themapagina's of in zoeken
  (`MRTags.achtergrond()` laat ze weg).
- Links openen de pagina op tweedekamer.nl, nooit `downloads/document`:
  - Kamerstukken: `kamerstukken/detail?id=<zaak>&did=<D-nummer>` (zonder `id` geeft de Kamer "Pagina niet gevonden");
  - bij een bijlage (KEN, adviezen): de brief waar ze bij hoort;
  - begroting en Belastingplan: de wetsvoorstelpagina.
  Zet `document`, `docId` en `bestand` erbij voor de documentweergave.
- `data/achtergrond.json` (handmatig): titel, soort, uitgever, datum, url, officieel `kenmerk` (Kamerstuk, D-nummer,
  ECLI, BWBR of CELEX), `reeks` (bundelt edities), `tags` (slugs uit `TAGS`). `MRTags.achtergrond()` voegt het samen met
  `data/tk/begrotingen.json`.

### EU-wetgeving (`#eu-wetgeving`, sinds 22 dec 2026)

- `EU_DEF` en `euDetail()` in `achtergrond.js`; de regels in `regels.js`. 137 rijen uit `data/achtergrond.json` (groep `eu`, met de hand; velden in `_uitleg`), een pagina per soort (`euPagina()`, Tobias, 22 dec 2026):
  Verordeningen, Richtlijnen, Voorstellen, Besluiten en adviezen (`EU_GROEPEN`, `euGroep()`), met een tweede schakelaar op de rij van het zoekveld (`def.soorten`). De soort staat in het adres (`?soort=Richtlijn`, Verordeningen zonder);
  een link `#eu-wetgeving?open=<id>` kiest zelf de soort van die wet. Op een themapagina staan ze samen, onder een kop per soort (`def.groep` in `bindTabel()`). Wat in Nederland nog loopt staat voorop (`euWetten()`). De link naar EUR-Lex volgt uit `celex[0]` (`EUR_LEX` in `tags.js`).
- Nu in Nederland (`euStand()`): wetsvoorstellen zonder uitslag, ontwerpen en AMvB's die de EU-wet noemen (`euNoemt()`: nummer, titel, `alias` of afkorting) of in `bij` staan, plus `plan` en `standpunt` met de hand.
  Niets gevonden: een streepje "Geen besluit bekend". Een `alias` telt ook voor "Gaat over" en "In de Kamer": kies geen woord dat iets anders kan betekenen ("derogatie", "landbouwhuisdieren").
- EU-termijn (`euTermijn()`): rood is een verstreken datum met `omzetting: true` terwijl er nog een wetsvoorstel, ontwerp of AMvB loopt; anders de eerstvolgende datum, anders de laatste.
- Wordt herzien (`euHerzien()`): `data/tk/europa.json`. In de uitgeklapte rij ook de vijf nieuwste stukken uit de Kamer die de wet noemen (`euInKamer()`).
- Themapagina: alleen op Overzicht één regel (`themaEu()` in app.js) met `kort` per wet, tot de regel vol is, en "Alle n EU-wetten" naar het tabblad; volgt de gekozen tags.

## Ontwerp (vult `DESIGN.md` aan)

The fixed documents of policy research, one page per group (each at its own address, `#begrotingen`; `#kerndocumenten/…` and `#documenten/…` redirect): Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak, EU-wetgeving, reached from the Documenten menu. Rapporten has no Soort or Kenmerk column (columns Rapport, Uitgever, Onderwerp, Datum; the Uitgever filter counts each publisher of a joint report ("RIVM en WUR") on its own, with no combined option; the Kamerbrief it came with is in the opened row). Each page is the table pattern (`tabellen.md`) with the group's full label as page title ("Begrotingen") and the shared toolbar. There is no intro text, no note under the table and no counts.

- Achtergronddocumenten: one page per group (`#begrotingen`, `#rapporten`). Columns: Document, Soort, Hoofdstuk (Begroting only; "Rijksbreed" when empty), Uitgever (wraps like a ministry), Onderwerp, Kenmerk (Kamerstuk as `37020-XII`, ECLI or D-nummer, DM Mono), Datum. One row per series (newest edition). Detail row: identifiers, "Eerdere edities (n)" as a list with date, kenmerk and "Download", then the links (the button that opens the document here, named after it: "Lees de begroting", "Lees het jaarverslag", the source page, Kamerstukdossier, Rijksfinanciën, Rekenkamer). A row never links to a download: Kamer documents open their page on tweedekamer.nl. EU-wetgeving (Tobias) is one page per type, chosen with a second switcher under the title row (`.kopschakelaar`, search field right on that row, as on a theme page). Its columns follow the usual order: Wet, Nu in Nederland (stage as tail), Wordt herzien (date, COM number as tail), Onderwerp, Kenmerk (number without the type; for a decision or advice the exact type as tail), EU-termijn (`.badge.termijn.alarm` when it has passed and the Dutch proposal is still open). The opened row starts with "Wat de wet verplicht" and does not repeat the number.
