# EU-wetten, Woo-besluiten en Kamerleden (`europa.py`, `woo.py`, `kamerleden.py`; één keer per dag)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## EU-wetten (`data/tk/europa.json`, stap 18, sinds 22 dec 2026, `europa.py`)

- Bron: EUR-Lex (CELLAR, SPARQL, zonder sleutel) voor de CELEX-nummers van groep `eu` in `data/achtergrond.json`. Eén keer per dag (zo'n 30 seconden), of opnieuw als er wetten bij komen. Hoogstens 45 nummers per vraag.
- `herzien`: voorstellen (CELEX met `PC`) sinds juni 2024 die een wet wijzigen en nog niet zijn aangenomen. Aangenomen blijkt uit een handeling in dezelfde procedure, of een die het voorstel vaststelt
  (de methaanverordening hing niet aan de procedure). Een ingetrokken voorstel blijft staan.
- `voorstellen`, `omzetting` en `nederland` (handelingen met Nederland in de titel sinds 2026) zijn alleen voor `controle.py`: `eu_wetgeving()` meldt wat in de lijst moet worden aangepast.

## Woo-besluiten (`data/tk/woo.json`, stap 18b, sinds 23 dec 2026, `woo.py`)

- Bron: de zoekdienst van open.overheid.nl, informatiecategorie "Woo-verzoeken en -besluiten", alleen de organisaties in `woo.organisaties` (`config.json`). Rijkswaterstaat niet: daar staan alleen losse bestanden zonder titel.
  Hoogstens 50 per vraag. Eén keer per dag, alleen de laatste 14 dagen; zonder `woo.json` alles sinds de startdatum (100 vragen, 30 seconden).
- Een besluit staat er als losse documenten zonder onderlinge verwijzing. `ontleed()` haalt onderwerp en deelbesluit uit de titel; zelfde ministerie, onderwerp en deelbesluit binnen 45 dagen is één item (`besluiten()`).
- Selectie op de titel, niet op de omschrijving: trefwoorden van de sectoren plus `woo.trefwoorden`, min `woo.uitsluiten` (verzoeken over één persoon, bedrijf of adres). Na een wijziging daarvan: `woo.json` weggooien.
  Eén besluit weglaten: `woo:<id>` in `data/niet-relevant.json`.
- `robots.txt` van de site sluit scripts uit; Tobias vraagt toestemming. Bij een nee: de stap uit `fetch_tk.py` halen.

## Kamerleden (`data/tk/kamerleden.json`, stap 18c, sinds 23 dec 2026, `kamerleden.py`)

- `FractieZetelPersoon` (iedereen met een zetel sinds de startdatum, met alle fracties en datums) en `CommissieZetelVastPersoon` (alleen vaste leden van vaste en algemene commissies). De link komt uit de ledenlijst op tweedekamer.nl, op naam.
  Velden: `id` (Persoon.Nummer), `naam` (voorletters), `volledig` (roepnaam), `sorteer`, `nu`, `fracties`, `commissies`, `link`. Eén keer per dag.
- Minder dan 140 zittende leden of links is een storing: de lijst van gisteren blijft staan en `meta.json` meldt de fout.
- `controle.py` meldt namen met een fractie die bij geen Kamerlid horen (`leden_onbekend()`): pas dan `sleutel()` aan, en `lidSleutel()` in `assets/tags.js`; de paren in `tests/pipelinetest.py` en `tests/regelstest.js` zijn gelijk.
