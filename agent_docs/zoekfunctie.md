# Zoekfunctie (`assets/zoek.js`, resultaten in `assets/zoekpagina.js`)

## Index

- `zoek.js` bouwt in de browser een index (MiniSearch, `assets/vendor/`) over samenvattingen, wetsvoorstellen, moties en
  amendementen, stukken (ook titels van bijlagen), Kameractiviteiten, toezeggingen, de agenda en achtergronddocumenten
  (zonder verborgen groepen). Vergaderingen linken naar de Agenda, toezeggingen naar `#toezeggingen`.
  Moties, amendementen, Kamerbrieven en Kamervragen linken (sinds 23 nov 2026) naar hun rij op de eigen lijstpagina,
  opengeklapt (`?open=`; Kamervragen op de sleutel van de rij: de vraag, anders het eerste antwoord). Kabinetsplannen, begrotingen, rapporten en uitspraken nog naar de bron, EU-wetten naar hun rij.
- Sinds 19 nov 2026 ook de volledige tekst van moties en amendementen (veld `volledig`, gewicht 0,5, zonder de vaste zinnen
  "De Kamer," enz.). `data/tk/teksten.json` (1,3 MB) laadt pas bij de eerste zoekopdracht; tot dan zoekt de index zonder
  teksten en daarna wordt hij opnieuw gebouwd (`zoekIndex()` in zoekpagina.js). De zoektest leest de teksten wel.
- Sinds 22 dec 2026 ook de volledige tekst van debatten, Kamervragen en Kamerbrieven. Die is te groot voor de browser (50 MB), dus `pipeline/woorden.js` maakt er een lijst van stammen met vindplaatsen van:
  `data/tk/woorden/<JJJJ-MM>.json`, samen 1,9 MB met gzip, geladen met `teksten.json` bij de eerste zoekopdracht (`laadWoorden()`). Strenger dan de gewone index (`raakt()`): het woord zelf, of vanaf zes letters
  het begin of eind van een samenstelling; geen tikfouten. `zoek()` geeft die treffers apart, in `tekst`, zonder wat al in `resultaten` staat. Wijzigt `stam()`, `norm()` of de stopwoorden: draai `woorden.js` opnieuw.
- Position papers en petities (Tobias) op titel, organisatie, gesprek en commissie, onder de knop Achtergrond (zoals het menu: "Achtergrond en inbreng"); ze openen hun rij. "position paper" of "petitie" in de zoekvraag laat alleen die zien.
- Vastgestelde AMvB's uit het Staatsblad (Tobias) op titel, gewijzigd besluit en Staatsbladnummer (`stb 2025 347`), onder Wetgeving; ze openen hun rij. "amvb" is geen filterwoord: het staat ook in titels van brieven en debatten.
- Woo-besluiten (sinds 23 dec 2026) op titel en omschrijving, onder een eigen knop; het woord "woo" in de zoekvraag laat alleen die zien.
- Nederlandse stamvorming, synoniemen, tikfoutcorrectie en titelweging staan in `zoek.js` beschreven.
- Score: binnen een synoniemgroep telt de beste variant, niet de som; afgeleide woorden (voorvoegsel, tikfout) wegen minder;
  de titel van het Kamerstukdossier staat in een eigen veld met laag gewicht (`dossier`); dubbele agendapunten tellen één
  keer. Treffers die alleen via tikfoutcorrectie passen, vallen weg zolang er andere zijn.
- De titel is precies de zoekvraag ("Klimaatwet"): dat item staat voorop.
- Een Kamerlid met een gewoon woord als achternaam (Kops, naast "kop") telt alleen letterlijk.
- "debat" of "vergadering" in de zoekvraag laat alleen vergaderingen zien, ook geplande.
- Bewindspersonen: de stukken noemen alleen voorletters. `bewindspersonen` in `data/zoeksynoniemen.json` heeft de roepnamen (bron: rijksoverheid.nl), zodat "Sophie Hermans" hetzelfde vindt als "Hermans". Bij een nieuw kabinet of een wissel aanvullen.
- Synoniemen en afkortingen: `data/zoeksynoniemen.json`; ze gelden ook voor het zoeken op een pagina (`bevatWoorden()` in `tags.js`, daar een kort synoniem alleen als heel woord). Vindt Tobias iets niet terwijl het er wel is: synoniem toevoegen
  en/of een regel in `tests/zoektest.js`, en `node tests/zoektest.js` draaien.

## Resultatenpagina (`renderZoekResultaten()`, sinds 17 nov 2026)

Alle keuzes staan in de URL: `#zoeken?q=…&cat=moties&periode=maand&wie=f:pvv`.

- Soorten (`ZOEK_CATS`, sinds 17 nov 2026 gelijk aan het menu Documenten): Alles, Agenda, Wetgeving, Moties, Amendementen,
  Vragen, Kamerbrieven, Achtergrond, Woo-besluiten. `zoek.js` zet die groep per document in `menu` (uit de soort in de data, niet uit
  het label): vergaderingen en toezeggingen onder Agenda (een elfde soort past niet op één rij), moties en amendementen apart, Kamerbrieven (ook van de Eerste Kamer)
  en Kamervragen (met antwoorden en commissieverzoeken). `cat` blijft voor het gewicht en de soortwoorden.

- Beste treffers (Tobias; `beste()`): de drie met de hoogste score staan boven de rest en niet nog eens daarin. Niet bij vijf treffers of minder, en niet als de hele vraag een naam is (dan springt geen stuk eruit).
- Volgorde daaronder: altijd nieuwste eerst, geen keuze (Tobias): eerst "Komt eraan" (geplande vergaderingen, agenda en geplande stemmingen over
  moties en amendementen zonder uitslag, eerstvolgende eerst, vijf zichtbaar; agenda zonder datum achteraan), daaronder
  "Eerder", per maand.
- Filterrij: een schakelaar met de soorten; daaronder, rechts van de telregel, het filter Periode (`details.facet` met één keuze; 22 dec 2026).
- Periode: Alle jaren, Deze Kamerperiode (`config.startdatum`), Afgelopen maand; geldt alleen voor wat is geweest.
- Namen: fracties en Kamerleden of bewindspersonen in de zoekvraag geven een knop "Alleen …" (indiener, vragensteller of
  spreker; GroenLinks-PvdA telt als PRO). Alleen een naam met die knop toont alles van die persoon of fractie.
  Zonder die knop telt een naam van meer woorden naast andere zoekwoorden niet als zoekwoord, maar gaan stukken van die
  persoon of fractie voor (sinds 27 nov 2026: "dieren" uit Partij voor de Dieren vond dierenwelzijn).
- Kamerleden (sinds 23 dec 2026, `ledenBij()`): staat de hele naam (roepnaam of voorletters) in de vraag, of is de vraag alleen een achternaam, dan staat het lid boven de stukken en in de suggesties.
  De stukken noemen geen roepnaam; `zonderRoepnaam()` maakt van "caroline van der plas" daarom "van der plas" (met voorletters als twee leden zo heten).
- Moties en amendementen met dezelfde titel (gewijzigd, ter vervanging, opnieuw ingediend) zijn één rij met "Ook: …" (`voegSamen()`).
- Knop "Ook in de volledige tekst" (22 dec 2026, `tekst=1` of `0` in het adres): treffers die alleen in een volledige tekst staan. Vanzelf aan bij minder dan tien gewone treffers (`TEKST_VANAF`); anders zou elk gewoon woord
  honderden debatten geven. Zo'n treffer toont de alinea met de meeste gezochte woorden (bij een debat met de spreker) en opent de pagina met de tekst, op die woorden. Een woordgroep tussen aanhalingstekens
  wordt in de teksten zelf nagekeken, hoogstens de 300 nieuwste (`FRASE_MAX`); de telregel zegt dat erbij.
- Geen resultaten: welk filter het veroorzaakt, "Bedoelde je …?" (dichtstbijzijnde bekende woorden), welke losse woorden wel
  iets opleveren, en de thema's. "Bedoelde je" staat ook in de telregel bij alleen gedeeltelijke of tikfouttreffers.
- Minder dan tien treffers op meer woorden samen: de telregel biedt ook de losse woorden aan ("Zoek ook op ...", sinds 23 nov 2026).
- Een toezegging leidt naar haar rij op `#toezeggingen`; zonder onderwerp (niet op die pagina) naar haar vergadering op de Agenda.

## Zoekveld in de kop

Achter de knop Zoeken, in het groen onder de kop (Tobias; DESIGN.md, "Search in the whole site"). Buiten de zoekpagina een lijst met zes suggesties en "Toon alle n resultaten" (combobox, pijltjes en Enter;
hetzelfde aantal als op de zoekpagina, dus bij weinig treffers met de volledige teksten erbij); op de zoekpagina werkt de pagina direct bij.
Bovenaan de suggesties staan hoogstens twee onderwerpen die bij de vraag passen (Tobias; `onderwerpenBij()`): zo leidt zoeken terug naar de pagina's van de site.
Precies een nummer (3 dec 2026, naar ikregeer.nl): het Kamerstuk van een wetsvoorstel op de site (`37052`), een zaak (`2026Z26588`) of een
document (`2026D61503`) zet dat item voorop (`exact: true` in `zoek()`, `exactDoc`), en Enter in de kop opent het meteen. Ook als "Kamerstuk 37 052", en een brief bij een dossier als "32813-1608" of "Kamerstuk 32813 nr. 1608".
Op de resultatenpagina staat het sinds 22 dec 2026 in een eigen groep "Precies dit nummer" boven Komt eraan. Zo'n item wordt
niet samengevoegd met moties van dezelfde titel. Test: vier regels in `tests/zoektest.js`.
- Kamerdossiers staan in de index op titel en nummer (soort "Dossier"); precies een dossiernummer (`21501-08`) opent het dossier, `dossier water` toont alleen dossiers.

## Ontwerp (vult `DESIGN.md` aan)

- Search results (`#zoeken`, Tobias): a switcher with the result kinds; the period is a filter button ("Periode", a menu with one choice: Alle jaren, Deze Kamerperiode, Afgelopen maand; forest with the chosen period when in use) right on the row of the count line (Tobias); the options have 8 side padding instead of 16, and text 13 below 1400, so all ten kinds fit on one row at 1280. Always newest first: no sort choice.
