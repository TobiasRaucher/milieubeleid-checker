# Agenda en Komt eraan

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Agenda (`#agenda`)

- Filters sinds 13 dec 2026: Type (twee groepen via `groep` in de filterdefinitie en `AGENDA_TYPE_GROEP`; Interpellatie telt als Spoeddebat), Commissie (`commissieWaarden()` in `regels.js`: "Plenair" plus de voortouwcommissie; vaste volgorde `COMMISSIES_VAST`; de enkelvoudige soortnaam is `soortTekst()`) en Onderwerp. Het filter Ministerie is weg (het veld `ministerie` blijft op de items). Bij precies één gekozen commissie staat rechts op de telregel de volgende procedurevergadering en het mailadres (`COMMISSIE_MAIL`, Groene11 7.3), bij Plenair een verwijzing naar de plenaire agenda.

- Het filter Type op Agenda heeft vijftien vaste opties (`AGENDA_TYPES`, ook bij aantal 0; Vragenuur komt uit de mondelinge vragen in `data.stukken`, per vraag een regel in `tijdlijn()`); `agendaType(type)` in `tags.js` zet een type om naar zijn optie ("" voor eigen mijlpalen); de tag toont het echte type.
- Eén tijdlijn per week en dag met geplande en gehouden Kameractiviteiten, samengevatte vergaderingen en eigen mijlpalen
  (`S.regels.tijdlijn()` in `regels.js`, `renderAgenda()` in `agenda.js`). Elk item heeft een `soort` (vergadering, inbreng, samenvatting, mijlpaal,
  vragenuur, plenair, plaatshouder, stemming, aanvraag); wat een soort doet (anker, voorbij, Eerstvolgend, uitklappen) staat in één tabel, `SOORTEN` in `agenda.js`.
  Recessen (`data/recessen.json`) staan alleen als label in de weekkop, buiten filters en tellingen (geen eigen rij sinds 17 dec 2026); lege weken achter elkaar in hetzelfde reces zijn één weekkop (`weekKoppen()` in `regels.js`, 22 dec 2026). Met een filter of zoekterm staan er geen lege recesweken. `recesNaam()` zet de dagen erbij als maar een deel van de week reces is. Komt eraan neemt de geplande items daaruit
  (`S.regels.komend()`), in dezelfde volgorde (`k`, `volgordeKey()`: zonder tijd achteraan de dag, een inbrengtermijn of stemming bij
  gelijke tijd eerst), zodat tijd, volgorde, inbrengtermijn ("tot 14:00") en dubbele mijlpalen overal hetzelfde zijn. De filters gebruiken
  dezelfde stand als de tabellen (`tabelStaat()`/`tabelQuery()`/`tabelPast()`), plus `terugblik`.
- Grote schakelaar in plaats van de titel: "Komend" (standaard) toont wat komt; "Geweest" (`terugblik=1`) wat is geweest,
  nieuwste eerst. De filters gaan mee. Schakelaar, filters en zoekveld op één rij (geen knop
  "Eerdere vergaderingen" sinds 23 nov 2026); "Naar komende vergaderingen" onder Geweest.
- Datumkolom: de dag op één regel (`dagKort()`, "do 3 dec"), vandaag rood met "Vandaag" eronder (sinds 3 dec 2026); grijs (`.klaar`) zodra de laatste vergadering van vandaag voorbij is.
- Voorbij is ook een vergadering van vandaag waarvan de eindtijd verstreken is, terwijl de Kamer nog "Gepland" zegt (`nuVoorbij()`): grijs, in Geweest, niet meer in Komt eraan (`komendNu()`, ook voor de telling in de voetknop).
- Regel in drie kolommen: tijd (als bereik "10:00–14:00" via `tijdHtml()`, een inbrengtermijn als "uiterlijk 14:00"; de regels houden "tot 14:00"; "Eerstvolgend" eronder (eerstvolgende vergadering, stemming of inbrengtermijn, op tijd)), inhoud (titel 18/500, daaronder meta met themalabels),
  rechts één uitklapknop (verticaal in het midden; de inhoud wordt pas getekend bij het openen of afdrukken: `uitklapBlok()` krijgt een functie, `vulInhoud()`, 22 dec 2026) en "Live op Debat Direct". Weekkop blijft staan bij scrollen. Alle lijnen even
  breed en overal 16px tussen lijn en tekst; binnen een dag op tijd, een inbrengtermijn bij gelijke tijd eerst.
- Plenaire stemmingen per dag als regel (`S.regels.stemItems()`, ook voor Komt eraan; met `{ geweest: true }` de stemdagen van Geweest, met de uitslag per motie), type Stemmingen; uitklapbaar
  met alle moties per dossier (`stemBlok()`, `#agenda/s-<datum>`).
- Dinsdag (sinds 15 dec 2026): vragenuur, stemmingen en regeling van werkzaamheden zijn één regel `p-<datum>` uit `data/tk/plenair.json` (`tijdlijn()`, `plenairBlok()`,
  lijsten via `stemLijst()` en `vragenLijst()`); `stemItems()` slaat die dagen over, `#agenda/s-<datum>` en `#agenda/v-<datum>` openen `p-<datum>`. Elke komende dinsdag
  buiten een reces die nog niet is gepubliceerd krijgt een plaatshouder (soort `plaatshouder`), niet in Komt eraan. Het filter Type leest `i.types`.
- Termijnen (`termijn()`) staan sinds 24 nov 2026 alleen nog in "Volgende stap" (`faseBlok()`), niet op Agenda en in Komt eraan.
- De titel van een regel die uitklapt is tekst en klapt uit; de link naar tweedekamer.nl staat in de inhoud.
- Werkbalk: zoekveld (titel, commissie, type) en filters Type, Commissie en Onderwerp (`AGENDA_FILTERS`; meerdere
  waarden; geen filter op samenvatting), in de URL (bv. `#agenda?onderwerp=adaptatie&type=Commissiedebat&q=water&terugblik=1`).
  Een klik op een onderwerplabel zet het thema ervan aan of uit.
- Vergaderingen zonder samenvatting met agendapunten en/of moties klappen uit met één knop ("Toon agenda (n punten)",
  "Toon n moties", "Toon agenda en n moties"; `agendaBlok(a, id, ms)`/`agendapuntenBlok()`/`deelnemersBlok()`).
  Toezeggingen uit het register staan tussen agendapunten en moties (25 nov 2026); is er niets anders, dan heet de knop "Toon n toezeggingen".
  Moties en amendementen die als stuk bij een agendapunt staan (meestal "Moties ingediend tijdens het debat") staan daar
  in de vorm van `motieLijst()` (`stukMotie()`); het losse blok Moties, ook in een samenvatting, toont alleen de rest (`inPunten()`).
  Moties en amendementen linken naar hun opengeklapte rij (`#moties?open=<zaak>`; `open=` werkt op elke tabel via `def.sleutel`). Stukken op
  Kamerstuknummer; moties en amendementen met uitslag of stemmingsdatum; per Kamerstukdossier een link naar `#moties?q=<nummer>`.
- Procedurevergaderingen (sinds 27 nov 2026, `procedurevergaderingen()` in de pipeline): type "Procedurevergadering", alleen op Agenda (niet in
  Komt eraan). Uitgeklapt per agendapunt het besluit ("Voorstel" bij een geplande vergadering; `besluitPunt()`), met een link naar de brief
  op de site (`stukVanZaak()`; anders `ap.link`, tweedekamer.nl), en onderaan de besluitenlijst in de documentweergave. Onderwerpen: die van de brieven op de agenda, niet van de
  agendapunten. In de overzichten ter informatie linkt een regel naar de activiteit of het dossier (`overzichtLink()` in `regels.js`:
  alleen bij precies één treffer op titel, met datum ook op dag en tijd). Bij een Kamerbrief staat het besluit in de details als "Besluit commissie" (veld `besluiten` in `stukken.json`).
- Zaal (`zaal`, vaak leeg; plenair = "Plenaire zaal"), label Besloten, en bij openbare vergaderingen van vandaag "Live op Debat Direct".
- Samenvattingen klappen uit ("Toon samenvatting", of een klik op de regel); bij meer activiteiten staat ze bij de hoofdactiviteit en verwijzen de
  andere ernaar. Samenvatting in twee kolommen: inhoud links, agendapunten en deelnemers rechts.
  Toezeggingen uit het register, anders uit de samenvatting; eronder de brief (`toezeggingBrieven()`): uit het register (`brieven`),
  anders uit `data/toezeggingen.json`, met "Nog niet verwerkt in het register". De status zelf komt altijd uit het register.
- `#agenda/d-<samenvatting-id>` en `#agenda/a-<activiteitnummer>` openen die vergadering (in Terugblik als ze is geweest).
- Agenda (sinds 13 dec 2026): alle agendapunten, ook algemene (`puntenVan`); de noot van een punt (programma, sprekers, hoofdvraag) staat onder de titel (`nootHtml`, veld `noot` uit Agendapunt.Noot).
- Agenda (sinds 13 dec 2026): position papers (`ppBij()` in `agenda.js`, ook van een verplaatste of geannuleerde keer van hetzelfde gesprek) staan alleen links: in de agendapunten als "Position paper T. Bouman d.d. 18 juni 2026" (link naar `#positionpapers`) plus "t.b.v. rondetafelgesprek ... d.d. ..." (`ppRegel()`); papers die bij geen agendapunt staan in een blok "Position papers" eronder (Tobias, 13 dec 2026). De knop zegt "Toon agenda en 6 position papers".

## Aangevraagd, nog niet ingepland (Agenda, sinds 12 dec 2026)

- Aangehouden moties: "vervalt rond" onder de uitslag (`vervaltAangehouden()` in `regels.js`: laatste besluit "Stemmen - aangehouden" + 12 weken, RvO art. 8.23 lid 2), alleen zolang die datum niet voorbij is.
- `aangevraagd()` in `regels.js`: plenaire debatten zonder datum met "Regeling van werkzaamheden van <datum>" in de Noot; dertigleden- en meerderheidsdebatten krijgen "vervalt rond" (aanvraag + 12 weken, RvO art. 12.8; reces en verlenging niet bekend). Sinds 22 dec 2026 (Tobias) ook commissievergaderingen met status Gepland zonder datum, onder een eigen kop, behalve als dezelfde vergadering (soort en titel) al met datum gepland staat; "Verplaatst" telt niet mee. Eigen weergave op de Agenda: schakelaar Komend / Aangevraagd / Geweest (`?aangevraagd=1`, `S.af.aan`), een platte lijst met dezelfde filters. Geen link meer onder Komt eraan (weg sinds 17 dec 2026, Tobias).
