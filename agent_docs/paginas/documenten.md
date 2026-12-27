# Documentpagina's (`documenten.js`)

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Kamervragen en Kamerbrieven (`#vragen`, `#brieven`; twee pagina's sinds 17 nov 2026)

- Twee vragenpagina's met één definitie (`VRAAG_PAGINAS`, `vraagDef()`, sinds 12 dec 2026): `#vragen` Kamervragen, `#verzoeken` Commissievragen (sinds 13 dec 2026 ook de feitelijke vragen; filter en kolom Vorm: Commissieverzoek of Feitelijke vragen; `#feitelijk` gaat naar `#verzoeken?vorm=Feitelijke%20vragen`); geen Soort-filter. Schriftelijk overleg staat sinds 12 dec 2026 op `#debatten` (soort "Schriftelijk overleg", detail `verslagDetail()`); `#overleg` en `#overleg?open=<id>` gaan naar `#debatten?soort=Schriftelijk%20overleg` en `#debatten?open=<id>`. Oude links `#vragen?open=<id>` en `?soort=` gaan naar de pagina van die soort (`vraagPaginaVoor()`). Op themapagina's en in Zoeken blijven ze samen als "Vragen en antwoorden".

- `#vragen`: Kamervragen, één rij per zaak met het antwoord erbij; Status Beantwoord, Open of Termijn verstreken (na 21 dagen).
- Status "Uitstel gemeld" (sinds 24 nov 2026): nog geen antwoord en een uitstelbericht (`uitstel` bij de vraag, uit de pipeline), ook binnen
  21 dagen. De uitstelberichten staan in de details, ook bij een beantwoorde vraag.
- Commissieverzoeken (sinds 24 nov 2026, keuze van Tobias: in deze tabel, geen eigen pagina): `data/tk/verzoeken.json`, kolom en filter Soort,
  `verzoekDetail()`, thema via sleutel `verzoek:<id>`. Status alleen Beantwoord (Kamerbrief gekoppeld door de Kamer) of "Geen antwoord bekend",
  nooit Open of Termijn verstreken: er is geen termijn en de koppeling is niet volledig. In de details van een Kamerbrief: "Op verzoek van".
  Niet in Net binnen.
- `#brieven`: Kamerbrieven. Geen introtekst boven de tabel. Ook de feitelijke vragen met antwoorden van een commissie (`isBrief()` in `regels.js`: alles wat geen vraag of antwoord is; Tobias, 7 dec 2026). Kolom en filter "Rapport?" (vinkje of streepje; tot 23 nov 2026 het label
  "Met rapport") als een bijlage een rapport is (`MRTags.metRapport()`: herkend door de pipeline en niet afgewezen
  in `data/rapporten.json`); in het bijlagenblok staan beslisnota's bovenaan en daarna rapporten, met het label "Rapport:" (15).
  Sinds 23 nov 2026 ook brieven en verslagen aan de Eerste Kamer (`kamer: "Eerste Kamer"` in `stukken.json`): kolom en
  filter Kamer, link naar officielebekendmakingen.nl; in Net binnen en zoeken "Kamerbrief, Eerste Kamer".
- Bijlagen in de uitgeklapte rij van een Kamerbrief en van een antwoord (`bijlagenBlok()`); de zoekfunctie zoekt ook op de titels.

## Toezeggingen (`#toezeggingen`, terug sinds 22 dec 2026)

- `TOEZEGGING_DEF` in documenten.js. Status: `toezeggingStand()` in regels.js; "Termijn verstreken" alleen als de termijn voorbij is, het register "Openstaand" zegt en er geen brief is, ook niet
  in `data/toezeggingen.json`. Termijn komt uit de tekst (`termijn`, de woorden als titel en in de rij).
- Onderwerp: de tekst, anders de titel van de vergadering (`TH.toezegging()` in tags.js). Zonder onderwerp staat ze niet op de pagina (box 3 en dergelijke) en leidt zoeken naar de Agenda.

## Debatten (`#debatten`, sinds 12 dec 2026)

- `DEBAT_DEF` in `documenten.js`: gehouden activiteiten (`isDebat` zonder `GESPREK_SOORTEN`, Status Uitgevoerd) uit `activiteiten.json` plus de verslagen van schriftelijk overleg (stukken); filters Soort, Commissie (zonder "vaste commissie voor"; plenair heet "Tweede Kamer (plenair)"), Samenvatting, Onderwerp. De uitgeklapte rij toont de kern (`gist`) en linkt naar de volledige samenvatting op de Agenda (`#agenda/a-<nummer>`), gehoord.de en tweedekamer.nl.
- Volledige tekst (sinds 22 dec 2026): op de eigen pagina van een debat, Kamervraag of Kamerbrief (`#debatten/<nummer>`, `#vragen/<id>`, `#brieven/<id>`) staat onder de details het transcript of de tekst, met een eigen zoekveld
  (`volledig(z)` in de definitie geeft kop, bron en bestanden; `volledigBlok()`, `bindVolledig()` in `document.js`; `?zoek=` vult het zoekveld en volgt wat je typt). In de uitgeklapte rij alleen een knop daarheen ("Lees het transcript",
  "Zoek in de tekst"), op de Agenda een link in de voet. Bij een debat staat erbij of de Kamer het verslag al heeft gecorrigeerd.
- "Terugkijken op Debat Direct" (`videoLink()` in kern.js, veld `video`) in de voet op de Agenda en op Debatten en Gesprekken; "Live op Debat Direct" gaat naar hetzelfde adres.

## Gesprekken en briefings (`#gesprekken`, sinds 12 dec 2026)

Rondetafelgesprekken, hoorzittingen, technische briefings en gesprekken (`GESPREK_SOORTEN`, `GESPREK_DEF` uit `DEBAT_DEF`, zonder samenvattingskolom); de details noemen de position papers bij het gesprek (`activiteit` in `positionpapers.json`). Deze soorten staan niet meer op Debatten.

## Position papers (`#positionpapers`, sinds 12 dec 2026)

- `PP_DEF` in `documenten.js` op `data/tk/positionpapers.json`: rij per paper (organisatie als titel), titel is `organisatie`, anders `persoon` (op persoonlijke titel; `pp_afzender()` in de pipeline), filters Gesprek, Commissie, Onderwerp (van het gesprek, `ppGesprek()`); de uitgeklapte rij linkt naar het gesprek op de Agenda.

## Initiatiefnota's (`#initiatiefnotas`, sinds 12 dec 2026)

- `INITIATIEFNOTA_DEF` in `documenten.js` op `data/tk/initiatiefnotas.json` (ontbreekt zolang er geen zijn; leeg is "Geen initiatiefnota's gevonden"): titel, Ingediend door (filter), Onderwerp (`S.TH.stuk`), Kamerstuk, Datum; de uitgeklapte rij noemt de indieners, het Kamerstuk en de Behandeling (links naar de Agenda).

## AMvB's en regelingen (`#amvbs`) en Petities (`#petities`, sinds 12 dec 2026)

- `AMVB_DEF` op `data/tk/amvbs.json` (Staatsblad, fase Vastgesteld) plus ontwerpen uit de Wetgevingskalender (zie `wetgeving.md`, "Ontwerpen") plus ontwerpen in voorhang uit Kamerbrieven die niet bij zo'n ontwerp horen (`voorhang()` in `regels.js`, woorden in `pipeline/config.json` onder `voorhang`: Brief regering met voorhang of ontwerpbesluit in het onderwerp, een per onderwerp en dag; sleutel `v-<id>`; fase `amvbFase()`: In voorhang tot 28 dagen na de brief, daarna Voorhang voorbij; sinds 13 dec 2026) (kolommen Besluit over..., Fase (filter), Advies (filter), Onderwerp, Datum; detail met Staatsblad-nummer, volledige titel en link naar officielebekendmakingen.nl, of bij een voorhang brief, de termijn van vier weken en de brief) en `PETITIE_DEF` op `data/tk/petities.json` (Petitie..., Aangeboden door, Commissie, Onderwerp, Aangeboden). Onderwerp via `S.TH.stuk()` op id en onderwerp. Een tab zonder rijen is er niet.

## Woo-besluiten (`#woo`, sinds 23 dec 2026)

- `WOO_DEF` in `documenten.js` op `data/tk/woo.json`: Besluit over..., Ministerie (filter), Onderwerp (`S.TH.stuk`), Datum. De titel komt van `MRTags.wooTitel()` (met "tweede deelbesluit" erachter).
  De uitgeklapte rij heeft de omschrijving van het ministerie en links naar alle documenten op open.overheid.nl (geen documentweergave). Ook in de tijdlijn van een onderwerp en in Zoeken (titel en omschrijving);
  niet in Net binnen en niet in de tellingen van Onderwerpen.

## Ontwerp (vult `DESIGN.md` aan)

- Kamervragen (`#vragen`) and Kamerbrieven (`#brieven`) are two pages. Kamervragen: one row per zaak, the question with its answer(s). Columns: "Vragen over...", Status (Beantwoord `--good`; Open and Termijn verstreken `--warning`, the word tells them apart; the term is 21 days), Gesteld door (surname plus fractie, c.s.), Gericht aan (ministry, wraps), Onderwerp, Gesteld. Detail row: identifiers, the answer(s) with date, signatory and number of days, or "Nog niet beantwoord, n dagen na het stellen", links to question and answer. Kamerbrieven: "Kamerbrief over...", Ministerie (wraps), Kamer (Tweede/Eerste Kamer), "Rapport?" (a check icon, 20px muted, empty when there is none, with screen-reader text; these two columns replace the "Eerste Kamer" and "Met rapport" badges after the title), Onderwerp, Kamerstuk, Datum; detail row with signatory and Kamerstuk titles. Attachments: a "Bijlagen (n)" group in the detail row of a letter and of an answer, one link per attachment (title as in the Kamerdata, file type in muted DM Mono, a report preceded by "Rapport:", beslisnota last), between the data groups and the links. Ministry cells wrap at 360px.
- AMvB's en regelingen: The `#amvbs` table has a Fase column and filter (plain text in the standard cell, no pill): In voorbereiding, Consultatie gesloten (a regeling), In voorhang (letter under 28 days old), Voorhang voorbij, Bij Raad van State, Advies uitgebracht, Vastgesteld (Staatsblad). Columns Besluit over..., Fase, Advies (as on Wetsvoorstellen), Onderwerp, Datum; no new sizes or colours.
