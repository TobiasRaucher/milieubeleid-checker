# Wetgevingskalender en internetconsultaties (`kalender.py`)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## Wetgevingskalender en internetconsultaties (`data/tk/kalender.json`, stap 15b, sinds 22 dec 2026, `kalender.py`)

Twee soorten items in één lijst: met `kamerstuk` (de consultatie bij een gevolgd wetsvoorstel) en zonder (ontwerpen van wetten, AMvB's en regelingen, `soort` Wet, Amvb of Regeling).
- Bron 1: de Wetgevingskalender (CC-0, SRU `zoekservice.overheid.nl`, `x-connection=wgk`). `index()` haalt alle wetten en AMvB's sinds 2019 op, `fiches()` leest alleen de fiches met een nieuwe
  wijzigingsdatum; `kalendercheck.json` onthoudt de rest (eerste keer zo'n 1.800 bestanden, twee minuten; de site laadt het niet). Ministeriële regelingen kent de kalender niet; die komen uit bron 2 (sinds 23 dec 2026).
- Bron 2: internetconsultatie.nl, omdat de kalender open consultaties weken te laat of niet noemt (`open_consultaties()`, sinds 22 dec 2026): de volledige titel uit de RSS-feed; begin, eind en ministerie
  uit `/rest/openconsultaties/`, dezelfde lijst als data. Alleen die twee adressen: `robots.txt` sluit de rest van de site uit. De datums gaan voor die van de kalender (`met_open_datums()`), en een einddatum
  blijft staan als de consultatie van de lijst is. Zonder datum noemt de site er geen; nooit een zelfbedachte einddatum.
  Wat van de lijst verdwijnt blijft twee jaar staan met `dicht: true` (`gesloten()`), of tot de kalender het heeft: anders was een regeling na haar consultatie weg.
- Vangnet (`niet_gekozen()`, in `controle.py`): het issue noemt nieuwe consultaties van de laatste zeven dagen die niet zijn gekozen. Hoort er een bij: woord in `kalender.trefwoorden`; hoort hij er niet bij: niets doen.
- Koppelen aan een wetsvoorstel (`fiche_bij_wet()`): Kamerstuknummer, anders adviesnummer, anders exacte titel (111 van 137).
- Een ontwerp telt met een sectortrefwoord in titel of opschrift, een onderwerp "Natuur en milieu" in de kalender, of een woord uit `kalender.trefwoorden` in `config.json`.
- Weg gaat wat al bij de Kamer of in het Staatsblad staat (mijlpaal, KetenID, titel; bij een AMvB ook een openbaar advies in de Staatscourant) en wat twee jaar geen mijlpaal had
  (de kalender ruimt niet op: een Klimaatwet-fiche uit 2022 staat er nog als lopend).
- `zelfde()` herkent hetzelfde besluit aan kenmerkende woorden in de titel. Zo hoort een voorhangbrief bij zijn ontwerp (`brieven`) en is er één rij.
- Staat een ontwerp er toch dubbel of gaat het niet over milieubeleid: zet `kalender:<id>` in `data/niet-relevant.json`.
