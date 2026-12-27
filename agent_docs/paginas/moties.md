# Moties en Amendementen

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Moties en Amendementen (`#moties`, `#amendementen`)

- Twee pagina's (sinds 17 nov 2026) met dezelfde tabel (`moties()`, `motieDef()`).
- Kolommen: "Motie over..."/"Amendement over..." (titel met kleine beginletter, behalve afkortingen; een link naar de eigen pagina), Uitslag (met de stemverhouding
  als staart, `uitslagCel()`), Vervolg (alleen Moties), Appreciatie, Indiener, Onderwerp, Datum (met "gestemd" of "ingediend" eronder, `datumStaart` in de definitie). Geen kolom Kamerstuk (sinds 2 dec 2026).
- Eigen pagina (`#moties/<zaak>`, `#amendementen/<zaak>`, `motiePagina()`, sinds 2 dec 2026): kop zoals bij een wetsvoorstel, dan `motieDetail(z, true)`.
  `MRTags.motieHref()` gaat daarheen (Net binnen, Agenda, zoeken). Een opengeklapte rij zet zijn sleutel in het adres (`?open=`, `tabel.js`).
- Vervolg (22 dec 2026): "Brief" met de datum van de eerste, "Geen brief na 90 dagen" of "Geen brief na 180 dagen" (`vervolgStand()` in regels.js, op de dag van vandaag; het filter 90 bevat ook 180).
  Schrijf nooit "niet uitgevoerd": dat zegt een ontbrekende brief niet. De verwijzing noemt het ontbreken van een brief niet meer (Tobias, 22 dec 2026).
- Filters in de werkbalk: Onderwerp, Uitslag, Vervolg, Appreciatie en Indiener (meerdere keuzes). Een rij zonder onderwerp heet
  "Geen onderwerp". Indiener telt alle indieners; GroenLinks-PvdA telt als PRO (`FRACTIE_ALIAS`).
- Alleen Datum sorteert (in het menu van de kolomkop); uitzondering: Debatten op Kamerleden. Het zoekveld zoekt ook op Kamerstuknummer; elk woord moet voorkomen, in elke volgorde, zonder accenten en met synoniemen (`bevatWoorden()` in `tags.js`, voor alle lijsten en Agenda, 22 dec 2026).
- "Op tweedekamer.nl" in de details (`tkUrl`, via het D-nummer; zonder D-nummer een zoeklink op het zaaknummer).
- Uitgeklapte rij (`motieDetail()`): indiendatum en indieners; links (`.md-raster`, vanaf 1080 breed; 22 dec 2026) de tekst, de knoppen, "Vervolg" en "Hoort bij", rechts alleen de stemming (`stemmingBlok()`: balk met voor groen en tegen rood, voor links en tegen rechts met zetels, fracties op alfabet, uit
  `besluiten[].stemmen`; een fractie die voor én tegen stemde staat in beide met "(verdeeld)"; bij een hoofdelijke stemming telt elke regel als één zetel); "Hoort bij" (`hoortBij()`: wetsvoorstel op de site, "Ingediend bij" met link naar `#agenda/a-<nummer>` (bij een
  tweeminutendebat ook het commissiedebat); "Stemming gepland" met link naar de plenaire Stemmingen
  (`vergaderRegels()`), alle moties bij het Kamerstuk); zaak- en documentnummer als stempel onderaan.
- Uitslag "Overgenomen" (open stip; Tobias): het kabinet nam de motie over, dus er komt geen stemming; de Datum is die van indienen. Alleen als de Kamer het als besluit noemt (`uitslag()` in de pipeline),
  niet bij alleen de appreciatie "Overgenomen". Staat er een uitslag zonder stemming (overgenomen, aangehouden, ingetrokken), dan noemt "Hoort bij" geen stemdag en staat er geen "Nog niet gestemd".
- Zonder uitslag heet het "Nog niet gestemd" (`uitslagPill()`, grijze stip; tot 2 dec 2026 "In behandeling").
- Tekst (`tekstBlok()`/`tekstHtml()`): overwegingen in ink-2, het besluitende deel in inkt; bij een amendement eerst de
  Toelichting, de wijziging ingeklapt. `data/tk/teksten.json` wordt pas geladen als iemand een rij openklapt.
- Uitslag "Vervangen" (grijze stip): een motie of amendement dat door een gewijzigde versie is vervangen (pipeline). Sinds 17 dec 2026 staan alleen de nieuwste versies in lijsten en tellingen (tabel via `verborgen` in de definitie, tenzij het filter Uitslag aan staat; wetsvoorstel, Net binnen, themapagina's); een vervangen versie toont "door nr. 25", de nieuwste "Eerdere versies" onder Hoort bij (`vervangenDoor()`, `eerdereVersies()` in kern.js).
- Moties zonder uitslag tonen de stemmingsdatum ("Stemming di 17 nov"): `S.regels.stemStand(z, vandaag)` (`uitslag`, "in behandeling" telt niet;
  `dag`, `gestemd`, `gepland`, `activiteit`) is de enige plek die dat bepaalt; `stemStatus()`, `vergaderRegels()`, zoeken en Agenda lezen het.
- Koppeling aan vergaderingen (`ingediendBij(z)` in `regels.js`: `{ act, opSite, cd }`, `{ tekst }` of `null`; de vijf tabellen erachter blijven in `regels.js`):
  - Zegt de Kamer zelf waar een motie is ingediend (`z.ingediendBij` uit de pipeline, sinds 2 dec 2026), dan geldt dat; staat die vergadering
    niet op de site, dan toont `vergaderRegels()` haar naam met een link naar tweedekamer.nl (`tkLink`), en bij een gewijzigde motie de tekst van de Kamer.
  - Anders moties: op datum (dag zelf, anders de dag ervoor) plus Kamerstukdossier op de agenda; tweeminutendebat "X (CD d/m)" aan commissiedebat X (`cd`).
  - Amendementen (alleen voor "Ingediend bij", niet in de motielijst van een vergadering): de eerste plenaire vergadering,
    wetgevings- of notaoverleg vanaf de dag voor indienen tot en met de stemming met het Kamerstukdossier op de agenda,
    alleen als er op die dag precies één is.
  - Een gewijzigde motie of een gewijzigd amendement zonder eigen vergadering krijgt die van de versie die het vervangt (`vervangt`).
  - De datumregel kijkt naar het dossier met toevoeging (`dossierOpAgenda()`; sinds 3 dec 2026): alle begrotingen zijn 37020, dus een
    KGG-amendement (37020-XXIII) hoort niet bij de begroting VRO (37020-XXII). Noemt een vergadering alleen het nummer, dan telt dat.
  - `motiesBij(nummers)`: de moties bij vergaderingen (een vervangen motie alleen als de nieuwe versie bij een andere vergadering hoort), bij een commissiedebat ook die van zijn tweeminutendebatten (Agenda).

## Ontwerp (vult `DESIGN.md` aan)

- Motion page (`#moties/<zaak>`, `#amendementen/<zaak>`, Tobias; built like the bill page): the path bar ends in the reference (`verwijzing()`), the title as `h1` ("Motie over …", max `--leesbreedte`), one meta line (13, muted: status dot plus word, dates of submitting and voting, indieners, Kamerstuk in DM Mono, theme chips), then the same content as the opened row (without the who-and-when line, which the meta line already gives). Both have two columns from 1080 of width (`.md-raster`, Tobias): left (`--leesbreedte`) the text, the buttons, "Vervolg" and "Hoort bij", right only the vote, 48 apart; narrower, and on a bill page, one column with the vote after the buttons. An opened row also writes its key into the address (`?open=<zaak>`), so every opened row can be shared.
- Text of a motie or amendement: right under the identifiers line, without a label, in its own card (`.mt-plek`: `--page` fill, 2px `--accent` border, radius 8, padding 16 24; Tobias) like the detail text around it. Overwegingen and the opening in muted, the decisive part ("verzoekt de regering", "spreekt uit") in ink at 600, "en gaat over tot de orde van de dag" in ink at 400; no italics, no accent. An amendement shows its Toelichting first (the kop "Toelichting" at 16/500 ink) and the change itself behind `details.meer` "Toon de wijziging zelf"; more than ten paragraphs fold after eight ("Toon de rest (n alinea's)"). Under the official text one 12px muted source line: "Officiële tekst · Kamerstuk 36947, nr. 43" (link). A provisional text (from the pdf or docx) gets no source line (Tobias). At the right end of that line "Kopieer tekst" (`tekstKnop()`; Tobias): every paragraph, also the folded ones, then the reference and the link to the page.
