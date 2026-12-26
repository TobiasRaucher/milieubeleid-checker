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
