# Overzicht

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Overzicht (`#overzicht`)

- Volgorde: bovenaan een groen vlak (`.ov-top`) met links `OV_INTRO` (de `h1` van de pagina op twee regels, "Nederlandse" begint de tweede, en één alinea zonder links; tekst van Tobias, 26 dec 2026, niet
  herschrijven zonder te vragen) en rechts drie even grote knoppen onder elkaar, Agenda, Onderwerpen en Documenten, met elk een korte uitleg (`OV_WEG`; Tobias), daaronder Komt eraan als strook met vier in beeld en dan Net binnen over de volle breedte (`ovOnder()`; Tobias: één lijst, geen twee kolommen die op elkaar lijken). Komt eraan heeft hier geen knop naar de Agenda: de grote knop Agenda staat er vlak boven (Tobias); op een themapagina wel, "Agenda voor dit thema".
  Documenten opent met een klik dezelfde lijst als in de kop (`docKolommen()`, `bindMenu()`): het groene vlak wordt langer (Tobias). Niet bij aanwijzen: je komt er vaak langs. De knoppen zie je indrukken (`dop()`, `.toets`; DESIGN.md, Motion); Documenten blijft ingedrukt zolang de lijst open is.
- Het menu in de kop is verborgen zolang er iets van het groene vlak onder de kop zichtbaar is en komt pas als het hele vlak voorbij is (Tobias): klasse `opening` op `<html>`, `zetOpening()` in `app.js`;
  een regel script bovenin `index.html` zet hem al voor het laden, anders licht het menu even op.
- De kleine grafiek "Hoe staan we ervoor?" staat niet meer op Overzicht (Tobias); de volledige staat op `#uitstoot` (`uitstoot()` in `app.js`, `milieu.js`; zie `agent_docs/uitstoot-grafiek.md`), voorlopig bereikbaar via de footer tot Tobias een andere plek kiest.
- Komt eraan (`S.regels.komend()` in `regels.js`, `komtEraan()` in `agenda.js`): alles wat gepland staat, op datum en tijd, met de eerstvolgende vier in beeld, zonder procedurevergaderingen, met per dag één regel voor de plenaire stemmingen (`stemItems()`:
  het aantal moties en amendementen zonder uitslag, als link naar die dag op de Agenda); per item onder elkaar de dag met de tijd, de soort, de titel en de commissie (Tobias);
  "Tweeminutendebat" valt weg uit de titel als het de soort al is. Op een themapagina alleen die van het thema.
  De pijlen rechts in de kop schuiven de strook op tot het laatste item in beeld het eerste is (Tobias; `bindKomt()` in `agenda.js`): drie nieuwe per klik, aan het eind zoveel als er nog zijn. Geen pijlen als alles al in beeld is.
  Terug in de browser komt op dezelfde plek uit; een klik op een link begint vooraan. Tab slaat over wat buiten beeld is. Een datum een jaar of verder vooruit krijgt het jaartal.
- Net binnen (`S.regels.netBinnen(vandaag, slug)` in `regels.js` kiest, groepeert en ordent; `netBinnen()` in `app.js` tekent met `dagLijst()` en `NET_HTML` per soort): de 10 nieuwste items in één chronologische lijst: stukken (`datum`), stemmingen over moties en
  amendementen (`stemtelling.datum`) en wetgeving (`gestartOp`, en de stemming in de Tweede Kamer op `stemtelling.datum`, met uitslag en Voor/Tegen; Tobias). Alleen ISO-datums op de dag nauwkeurig en niet in de
  toekomst; binnen één dag gaat Wetgeving voor de stemming over een wet, dan Stemming, Ingediend, Stuk.
- Ingediende moties en amendementen zonder stemming (sinds 20 nov 2026): één regel per vergadering (of dag) en soort,
  "19 moties ingediend". Sinds 2 dec 2026 klapt de regel uit (`klapLi()`, `.klapknop`; één luisteraar op `document`) tot de moties zelf
  (`MRAgenda.motieItems()`, links naar hun opengeklapte rij) en een link naar precies die rijen, opengeklapt in de tabel
  (`?open=<nr>,<nr>`, sinds 24 nov 2026; op een themapagina de tabel van dat thema). Geen soortlabel (staat in de titel) en geen stemdag of "nog niet gestemd" per motie
  als dat al in de kop staat. Moties uit dezelfde vergadering waarover op één dag is gestemd zijn ook één regel ("Gestemd over 15 moties: 12 aangenomen, 3 verworpen"; Tobias, 16 dec 2026). Onder een brief of antwoord staat de bewindspersoon ("minister Vijlbrief").
- "Toon meer" onder Net binnen (Tobias; `dagLijst()` in `app.js`, dezelfde code als Tijdlijn): 50 regels per klik (`LIJST_STAP`), en de eerste klik toont in elk geval alles wat nieuw is (vanaf `NIEUW_VANAF`).
  Is er na de eerste tien nog iets nieuw, dan staat dat naast de knop per soort geteld (`param`, `n`): "Nog 23 nieuw sinds dinsdag 1 dec: 12 moties, 6 Kamervragen"; na de klik is die tekst weg.
  `_lijstTot` onthoudt per adres hoeveel regels er staan, zodat terug op dezelfde plek uitkomt. Nog geen filters op Net binnen (Tobias).
- Zoekknop rechts in de kop van Net binnen (Tobias; wordt een veld, DESIGN.md, "Controls"; `lijstZoek()` en `bindLijstZoek()` in `tabel.js`, `?q=` in het adres; ook op een themapagina en een Tijdlijn): zoekt in de hele lijst, ook onder "Toon meer", op de tekst van de regels.
  Staat het woord in moties onder een uitklapregel, dan klapt die open met alleen die moties. Met een zoekterm geen rode lijn en geen tekst over wat nog nieuw is.
- De kop Net binnen blijft staan onder de kopbalk (Tobias), ook op een themapagina; de kop Komt eraan niet.
- Titels in Net binnen en Komt eraan linken naar de eigen site (`lijstHref()`, `agendaLi()`): een motie, brief of vraag naar
  haar lijstpagina met `?open=`, op een themapagina naar de tabel van dat thema; een Kameractiviteit naar `#agenda/a-<nummer>`
  (op een themapagina met `?onderwerp=`). Alleen een eigen mijlpaal zonder Kameractiviteit gaat naar zijn bron.
- Rode lijn (sinds 20 nov 2026): in Net binnen en in elke tabel met Datum aflopend staat boven het eerste item van vóór de
  vorige werkdag (op maandag: vrijdag) een eigen scheidingsregel (`li.grens` of `tr.grens`, geen `.row`) met een 2px `--alarm`-lijn over de
  hele breedte en de labels uit `GRENS_LABEL` (`NIEUW_VANAF`, `grensIndex()`); geen lijn als er niets nieuws is.
- Elk item volgt de regelopbouw (DESIGN.md, Rules, Typography 6): links de soort in een vaste kolom (`soortKol(soortTag())`, 22 dec 2026; een antwoord op Kamervragen heet daar "Antwoord"), rechts de
  titel met eronder één regel: datum, ministerie, indiener zonder voorletters, Voor/Tegen of Kamerstuk. Voorletters in titels weg (`zonderVoorletters`).

## Ontwerp (vult `DESIGN.md` aan)

- Order: the green opening `.ov-top` straight under the bar, 48 below it `.ov-onder`: the strip Komt eraan, 48 below that Net binnen, both full width. The opening is 3fr and 2fr from 1160px and stacks below that. Sizes: DESIGN.md, "Standard sizes".
- The green runs to both window edges with a `border-image` (one paint, so no seam and no sideways scroll). On entrance only the content of the opening fades in, not the green.
- In print the green and the buttons are left out and the headline is ink.
- The strip and the list have no card edge, no shadow and no background: a head (`.kaartkop`, 24/600 ink) with a 2px forest line 8 under it, and hairlines between the items; the kaartvoet is under Net binnen.
- A plenary vote in Komt eraan (`S.regels.stemItems()`): `Stemmingen`, "n moties en n amendementen" as the title, linking to that day on Agenda (opened); no red and no Eerstvolgend badge. Komt eraan leaves out meetings of today whose end time has passed (`komendNu()`). With fewer than four items the columns on the right stay empty; with none it says "Niets gepland".
- The foot of Net binnen (`.kaartvoet`, 1px `--line` across): the secondary button "Toon meer" with the number of rows left (`#tlmeer`, as on Tijdlijn), next to it at 13 muted what is still new, without links (Tobias). On a theme page "Alle documenten:" in muted text with the groups as buttons stands on the right (`.allesvan`), or on a second line when it does not fit; Overzicht has no such row, the opening already leads there (Tobias).
- The theme switcher has only the parts of the theme page; the Agenda for a theme is the button in the head of Komt eraan ("Agenda voor dit thema"; the switcher link "Agenda →" left it, because a link that leaves the page does not belong in a switcher).
- A Net binnen row follows the row rule (Rules, Typography 6): the type on the left ("Kamerbrief"; an answer to Kamervragen reads "Antwoord"), the title, and one meta line: ministry, indiener as surname plus fractie with c.s. (same `indienerKort` as the Moties table), `Voor X / Tegen Y`, the Kamerstuk number (with its title for a stuk). Komt eraan has its own item (DESIGN.md, "Item in Komt eraan"). Names in titles lose their initials after "het lid" or "de leden". Ministries are written in full ("aan Binnenlandse Zaken en Koninkrijksrelaties", without "Ministerie van"), never as KGG or BZK (Tobias: no abbreviations that not everyone knows; EU, PFAS and NAVO may stay short); texts from the Kamer keep their own wording. A row "n moties ingediend" or "n amendementen ingediend" opens (Tobias): the title is a button (`.klapknop`, weight 500, 16px chevron on the right, rotating 180°) and the row expands with the Agenda accordion (`.klap .body-wrap`, `--d-lang`) into the `.motielijst` of those motions (status, title as a link to its opened row, indiener) and a link "Bekijk alle n in de tabel".
