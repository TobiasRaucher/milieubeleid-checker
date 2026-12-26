# Raad van State en Eerste Kamer (`raadvanstate.py`, `eerstekamer.py`)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## Raad van State (sinds 22 dec 2026, `raadvanstate.py`)

- `dictum()` leest de vaste slotzin van het advies ("De Afdeling advisering van de Raad van State heeft ..."): `geen opmerkingen`, `opmerkingen`,
  `niet, tenzij` of `niet`; `null` als die zin er niet staat (oudere adviezen, 10 van 132). Nooit raden: zonder zin toont de site alleen de link.
- Wetsvoorstellen: velden `dictum` en `adviesnummer` (W-nummer) in `wetstukken.json`. Elke pdf wordt één keer gelezen (`bij_wetten()`): de velden blijven staan op `docId`.
- AMvB's: veld `advies` (`dictum`, `datum`, `link`) in `amvbs.json`, uit de Staatscourant (`bij_amvbs()`). Dat advies verschijnt daar pas als het besluit er is. Koppelen alleen op KetenID of op het
  volledige onderwerp in de titel van het advies; twee adviezen met een ander oordeel geven niets. `adviescheck.json` onthoudt de gelezen adviezen (de site laadt het niet).
- Past `dictum()` aan: haal dan `adviesnummer` uit `wetstukken.json` en gooi `adviescheck.json` weg, zodat alles opnieuw wordt gelezen.
- Het advies gaat over het ontwerp; het nader rapport (in dezelfde pdf) zegt wat het kabinet ermee deed.

## Eerste Kamer (sinds 23 nov 2026, `eerste_kamer()` in `eerstekamer.py`)

De Eerste Kamer heeft geen OData zoals de Tweede Kamer; haar Kamerstukken komen uit de SRU-zoekdienst van
officielebekendmakingen.nl (`repository.overheid.nl/sru`, `sru()`). Alleen Kamerstukken (`kst-`, geen bijlagen), één per
Kamerstuk en ondernummer (`ek_uniek()`).
- Per door de Tweede Kamer aangenomen wetsvoorstel: de Eerste Kamer-stukken (A, B, C, ...; geen moties) en de
  Staatsblad-publicatie (`w.behandeldDossier`), achteraan in `wetstukken.json` met `kamer: "Eerste Kamer"` of `"Staatsblad"`.
  Twee zoekvragen per wet.
- Brieven en verslagen (schriftelijk overleg) vanaf de startdatum, niet bij een wetsvoorstel: in `stukken.json` als soort
  `Brief regering` met `kamer: "Eerste Kamer"`, `ekSoort` (Brief, Verslag, Overig) en `link` naar officielebekendmakingen.nl.
  Binnen als het Kamerstukdossier gevolgd wordt of de titel een trefwoord van een sector heeft. Het ministerie komt uit de
  titel ("van KGG", `EK_MINISTERIES`); anders leeg.
- Moties, stemmingen en vergaderingen van de Eerste Kamer niet (staan alleen als webpagina op eerstekamer.nl).
