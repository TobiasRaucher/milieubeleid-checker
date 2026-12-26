# Pipeline: welke data erin komt

Geldt naast de root `CLAUDE.md`. Selectie aanpassen gebeurt in `config.json`, nooit in `data/tk/`.

## Eerst lezen: de regels per bron

Lees het bestand van de module voordat je er iets aan wijzigt of er een vraag over beantwoordt; hieronder staat alleen wat voor de hele pipeline geldt.
Nieuwe afspraken over een bron komen in haar bestand, niet hier.

| Bestand in `data/tk/` | Code | Regels in `agent_docs/pipeline/` |
|---|---|---|
| `zaken`, `wetstukken` | `zaken.py` | `zaken.md` |
| `activiteiten`, `stemmingen`, `toezeggingen` | `activiteiten.py` | `activiteiten.md` |
| `stukken`, `verzoeken`, `rapportcheck`, `begrotingen` | `stukken.py` | `stukken.md` |
| `positionpapers`, `initiatiefnotas`, `verslagen`, `amvbs`, `petities`, `plenair`, `video` bij vergaderingen | `documenten.py` | `documenten.md` |
| `teksten`, `volledig/`, `transcripten`, `woorden/`, `wetteksten/` | `teksten.py`, `volledig.py`, `woorden.js`, `wetteksten.js` | `teksten.md` |
| `adviescheck`, adviezen in `wetstukken` en `amvbs`; stukken van de Eerste Kamer en het Staatsblad | `raadvanstate.py`, `eerstekamer.py` | `raad-van-state-eerste-kamer.md` |
| `kalender`, `kalendercheck` | `kalender.py` | `kalender.md` |
| `europa`, `woo`, `kamerleden` | `europa.py`, `woo.py`, `kamerleden.py` | `dagelijks.md` |

## Sectoren (`config.json`, `sectoren`)

- Zeven sectoren: `klimaat-energie`, `water-adaptatie`, `natuur-stikstof-landbouw`, `circulair-vervuiling`, `ruimte-mobiliteit`, `financien`, `europa`.
- `europa` (sinds 7 dec 2026): alleen activiteiten van de commissie EU met Eurocommissaris Hoekstra en de Raad Algemene Zaken (deregulering, sinds 15 dec 2026); EU-wetten staan op een eigen pagina (`europa.py`).
  Sectoren bepalen wat de pipeline ophaalt; de site gebruikt thema's (zie `agent_docs/paginas/onderwerpen.md`).
- Per sector:

| Sleutel | Waarvoor |
|---|---|
| `commissies` | Activiteiten |
| `activiteitTrefwoorden` | Alleen activiteiten met zo'n woord in het onderwerp (nodig voor brede commissies als I&W en LVVN) |
| `kamerstukdossiers`, `zoektermen` | Moties en wetgeving |
| `stukDossiers`, `trefwoorden` | Stukken van ministeries |

- `financien` (sinds 24 nov 2026): milieu en energieprijzen bij Financiën (exportkrediet, TenneT, CSRD, CBAM, overwinsten,
  brandstofprijs en -accijns), de debatten Belastingplan, Fiscaliteit en Staatsdeelnemingen, en de wetten 36678, 36812 en 37022
  (`wetgeving.insluiten`, met al hun moties en amendementen, ook box 3). Zet amendementen op het Belastingplan zonder
  milieu niet in `data/niet-relevant.json`: dan haalt de relevantiepoort ze weg.
- Sinds 15 dec 2026 erbij na vergelijking met de weekagenda van de G11 (MIRT, bereikbaarheid, slacht, Raad Algemene Zaken, BZK regeldruk,
  Defensie Industrie/Noordzee): trefwoorden bij `ruimte-mobiliteit`, `natuur-stikstof-landbouw` en `europa`, en de commissies BiZa (Binnenlandse Zaken; afkorting in de Kamerdata, niet BZK) en DEF bij
  `ruimte-mobiliteit`. Die commissies halen alleen activiteiten met een trefwoord binnen, maar ook petities (`petities()`) en procedurevergaderingen met een gevolgde zaak.
- Inbrengtermijnen bij wetsvoorstellen (sinds 15 dec 2026, `inbreng_bij_wetten()`, na stap 4): de Inbreng-activiteiten van elke commissie met een
  agendapunt over een gevolgd wetsvoorstel komen er ook in (anders ontbreekt de inbreng bij een niet-gevolgde commissie, bv. BZK), met de sectoren van de wet.
- Soorten activiteiten: `ACTIVITEIT_SOORTEN` in `activiteiten.py`, inclusief inbrengtermijnen
  (Inbreng schriftelijk overleg, Inbreng verslag, Inbreng feitelijke vragen).
- Een stuk bij een agendapunt (`_stuk()`) heeft `zaak` en `document` (sinds 2 dec 2026): de Agenda vindt er de motie of de brief op de site mee.
- De link naar een activiteit op tweedekamer.nl komt overal uit `tk_link()`.
- Elke activiteit krijgt `ministeries`: de ministeries van de bewindspersonen en van de stukken op de agenda
  (`ministerie_uit_functie()`: "minister van X" wordt X, de minister-president Algemene Zaken, wie geen bewindspersoon is niets;
  "minister voor X" is een portefeuille en wordt het ministerie uit `portefeuilles` in `config.json`).
  De site leest dit veld (filter Ministerie op Agenda).
- Mislukt een stap (`uitvoer.py`), dan gaat de run verder met wat de vorige run voor die stap had, en staat de fout in `fouten` van `meta.json`.
  Een nieuwe stap gaat door `stap(naam, fn, …, vorig=…)` of `bewaar()`; `tests/pipelinetest.py` laat elke stap een keer mislukken. Wat de Kamer intussen
  introk, verdwijnt bij de eerstvolgende run zonder fout. `meta.json` telt wat na de run in de bestanden staat (`schrijf()` geeft dat aantal).

## Relevantiepoort

Wat in `data/niet-relevant.json` staat (met de hand beoordeeld) is geen milieubeleid.
`fetch_tk.py` haalt het uit `zaken.json` en `stukken.json` (een vraag en haar antwoord samen); het aantal staat in
`meta.json` onder `uitgesloten`.

## Alleen wijzigingen (sinds 22 dec 2026, `wijzigingen()` in `bron.py`)

De eerste goede run van de dag (`volledigOp` in `meta.json`) haalt alles op. De andere vragen voor de stukken, de commissieverzoeken, de toezeggingen en alle moties en amendementen alleen wat er sinds de vorige run is
gewijzigd (`ApiGewijzigdOp`), plus de laatste week. De vorige antwoorden staan in `.cache/odata` (niet in git; in de Action een cache). `vervolg()` en de ontbrekende volledige teksten gaan ook maar een keer per dag.
Een koppeling die de Kamer later legt bij een ouder stuk, komt daardoor uiterlijk de volgende ochtend.

## Overige scripts

- `maak_ics.js`: `data/agenda.ics` met geplande en recente activiteiten plus mijlpalen met vaste datum, met de regels van de site (`tags.js`, `regels.js`) en de opmaak van `assets/ics.js` (ook voor "Download agenda"); inbrengtermijnen
  als hele dag. De abonneerknop is weg, de feed blijft voor bestaande abonnementen.
- `noscript.js`: thema's en hun onderwerpen met tellingen in het `<noscript>`-blok van `index.html`; met `--zonder` alleen het aantal items zonder onderwerp.
- `mijlpaalkandidaten.py`: zinnen in Kamerbrieven met een moment ("eerste kwartaal van 2027", "voor de zomer") en een stap
  (consultatie, wetsvoorstel, besluit, strategie); print kandidaten, wijzigt niets. Leest de brieven via `bron.py` (netwerk).
- `controle.py`: de controle in `controle.yml`; schrijft alleen het issue, niets in `data/`. Grenzen staan bovenin het script.
- `versie.js`: zet `?v=<hash van de inhoud>` bij elk bestand uit `assets/` in `index.html`.
