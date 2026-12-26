# Wetsvoorstellen, Relevante wetten en Consultaties

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Wetgeving (`#wetgeving`, `#wetgeving/wetten`, `#wetgeving/<Kamerstuk>`)

- Schakelaar (sinds 17 nov 2026): Wetsvoorstellen en Relevante wetten, sinds 3 dec 2026 op een eigen rij onder de titel (`links` van `tabelPagina()` wordt `.kopschakelaar`, zoals de themapagina); het zoekveld blijft op de titelrij, even groot als overal. Van 23 nov tot 3 dec 2026 was hij de kop van de titelkolom.
- Wetsvoorstellen: uit `zaken.json` (soort Wetgeving of Initiatiefwetgeving) als tabel: Wetsvoorstel, Status, Advies, Indiener,
  Onderwerp, Kamerstuk, Datum.
- Ontwerpen (sinds 22 dec 2026) uit `kalender.json`, in de vorm van een zaak (`ontwerp: true`). Eén ontwerp, één pagina (Tobias, 23 dec 2026): `ontwerpTab()` in regels.js kiest Consultaties tot en met de laatste dag
  en daarna Wetsvoorstellen, of AMvB's en regelingen; `S.regels.ontwerpen(tab)` geeft de rijen, `S.regels.ontwerp(id)` één ontwerp. Een oud adres gaat naar de pagina waar het ontwerp nu staat (`oudeRoute()`).
  Fase: `ontwerpFase()` (In consultatie, In voorbereiding, Consultatie gesloten (alleen een regeling), Bij Raad van State, Advies uitgebracht). Zonder einddatum telt een consultatie acht weken als open.
- Pagina per relevante wet (`#wetgeving/wetten/<id>`, `relevanteWetPagina()` in wetgeving.js, Tobias, 23 dec 2026): bovenaan de wetsvoorstellen in behandeling met de wet in hun titel (`lopend()`), daaronder elke tekst die de wet noemt met de zin zelf
  (`S.regels.wetTeksten()` op `data/tk/wetteksten/<id>.json`, `laadWet()`; regel `Wettekst` in `NET_HTML`), in de tijdlijn van `tijdlijnPagina()`; `?type=` per soort, `?titel=1` alleen wat de wet in de titel noemt.
  Een titel opent de tekst met de wet al in het zoekveld (`?zoek=`). In de tabel toont de uitgeklapte rij een voorproef (`naOpen` van de definitie). "Gaat over" linkt naar deze pagina. Veld `wat` in `data/achtergrond.json`: waar de wet over gaat, met artikel.
- Consultaties (`#consultaties`, `CONSULTATIE_DEF` in wetgeving.js, sinds 23 dec 2026): wat nu openstaat, eerst wat het eerst sluit. Wetsvoorstellen en AMvB's en regelingen hebben naast het aantal een link "n in consultatie"
  (`inConsultatie()` in tabel.js, veld `consultaties` van de definitie). De sluitingsdag staat op Agenda en in Komt eraan (soort `consultatie`, type "Consultatie sluit").
  De titel is geen link (geen Kamerstuk); `ontwerpDetail()` in wetgeving.js tekent de uitgeklapte rij en de eigen pagina (`#consultaties/<id>`, `#wetgeving/<id>` of `#amvbs/<id>`). Bij een wetsvoorstel is de consultatie een stap in de tijdlijn (`wetStappen()`).
- Advies (sinds 22 dec 2026): het oordeel van de Raad van State (`wetAdvies()` en `DICTUM` in regels.js; veld `dictum` in `wetstukken.json`), als kolom, filter
  en regel onder de fasebalk (`adviesRegel()`); AMvB's gebruiken dezelfde `adviesFilter()`, `adviesKolom()` en `oordeelRegel()`. Alleen het advies over het voorstel zelf, niet over een nota van wijziging. Geen oordeel herkend: alleen de link.
- Status (sinds 19 nov 2026): de fase zoals op tweedekamer.nl (Voorbereiding, Debat, Stemming, Eerste Kamer, Afgedaan), maar afgeleid uit
  onze besluiten, vergaderingen (`kamerstukkenVan()` plus `z.debatten` uit de pipeline) en stemmingen (`wetFase()`); afgedaan
  toont de uitslag. Ook in de zoekresultaten (`zoekStatus()`). Eerste Kamer (sinds 23 nov 2026): aangenomen door de Tweede
  Kamer en nog niet in het Staatsblad (`wetStb()`); de Eerste Kamer-stukken en de Staatsblad-publicatie staan in de tijdlijn.
  Uitgeklapte rij: kenmerken, fasebalk met zes stappen (`WET_STAPPEN` in regels.js; index = `wetFase()` + 1; de tabelstatus `WET_FASEN` heeft dezelfde namen), "Volgende stap" (`faseBlok()`), links "Alles over dit wetsvoorstel" en tweedekamer.nl.
- Pagina per wetsvoorstel (`#wetgeving/<Kamerstuk>`, `wetPagina()`, sinds 19 nov 2026, ontworpen met Tobias): de titel in de
  tabel, Net binnen en de zoekresultaten gaan erheen. Kop (titel, Kamerstuk, ingediend, indiener, thema's), fase, links naar
  tweedekamer.nl, dan het Wetgevingsproces als tijdlijn per dag, oudste boven, per jaar onder een kop die blijft staan (met Kamerstuk en fase):
  - stappen in gewone taal (`wetStappen()` met `STAP_WEG`, `STAP_TEKST` in `regels.js`; `stapHtml()` tekent ze) en vergaderingen (`wetActiviteiten()`);
  - Kamerstukken uit `data/tk/wetstukken.json` (titel naar tweedekamer.nl, nummer `37052-3`, Lees);
  - moties en amendementen per stemdag (of indiendag zonder stemming) als één blok (`stemBlokken()`); een regel klapt open
    met `motieDetail()` (tekst via `vulTeksten()`);
  - eigen mijlpalen uit `data/agenda.json` met een veld `kamerstuk`.
  Onderaan "Mogelijk gerelateerd": Kamervragen die het Kamerstuknummer of de (citeer)titel noemen (nu nog geen enkele).
- Relevante wetten (tot 24 dec 2026 "Geldende wetten"; Tobias: die naam belooft alle Nederlandse wetten; `?type=geldende-wetten` werkt nog): de groep in `data/achtergrond.json` met `"pagina": "wetgeving"` (Wettelijk kader), via `wettenDef()`. Elke wet in de titel
  van een wetsvoorstel is vet (`wetDelen()`, `wetTitel()`): Nederlandse wetten linken naar die rij (`relevanteWet()`: op titel of `alias`),
  EU-recht naar EUR-Lex (CELEX berekend uit soort en nummer; zonder nummer via `EU_NAMEN`). EU-recht staat niet op Relevante wetten maar op EU-wetgeving; "Gaat over" linkt daarheen als de wet er een rij heeft.
  Een nieuwe Nederlandse wet in een titel: rij toevoegen in `data/achtergrond.json` (groep `wet`), BWBR-nummer controleren.
- "Gaat over" (`S.regels.verwijzingen()` kiest, `gaatOverHtml()` in kern.js tekent) staat bovenaan elke uitgeklapte tabelrij (`rijDetail()` in `tabel.js`, uit de tekst
  van de titelcel) en in de uitgeklapte Agenda. Naast wetten en EU-recht ook achtergronddocumenten
  en rapporten (`MRRegels.docDelen()`): volledige titel zonder jaar (minstens 12 tekens) of een afkorting van één woord in hoofdletters (niet `WKR`),
  naar hun rij (`MRTags.achtergrondHref()`); een link naar de rij zelf wordt weggelaten.
- Links via het Kamerstuknummer (`MRTags.tkUrl`); geen links naar OpenTK (Tobias, 22 dec 2026).
