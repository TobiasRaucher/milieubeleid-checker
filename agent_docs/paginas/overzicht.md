# Overzicht

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Overzicht (`#overzicht`)

- Volgorde: bovenaan een groen vlak (`.ov-top`) met links `OV_INTRO` (de `h1` van de pagina op twee regels, "Nederlandse" begint de tweede, en één alinea zonder links; tekst van Tobias, 26 dec 2026, niet
  herschrijven zonder te vragen) en rechts twee grote knoppen Agenda en Onderwerpen met elk een korte uitleg, dan over de volle breedte vier kleinere knoppen, één per groep van Documenten (`OV_WEG`; Tobias), daaronder Net binnen (breed, links) en Komt eraan (smal, rechts) met dezelfde onderrand (`ovOnder()`).
  De naam van een groep komt uit `KOLOMMEN`; de knop opent dezelfde pagina als die groep op een themapagina (Wetsvoorstellen, Kamerbrieven, Kamervragen, Rapporten), met de andere pagina's van de groep als tabs. In de kop blijft Documenten één menu: zes volle namen passen daar niet (Tobias).
- Het menu in de kop is verborgen zolang er iets van het groene vlak onder de kop zichtbaar is en komt pas als het hele vlak voorbij is (Tobias): klasse `opening` op `<html>`, `zetOpening()` in `app.js`;
  een regel script bovenin `index.html` zet hem al voor het laden, anders licht het menu even op.
- De kleine grafiek "Hoe staan we ervoor?" staat niet meer op Overzicht (Tobias); de volledige staat op `#uitstoot` (`uitstoot()` in `app.js`, `milieu.js`; zie `agent_docs/uitstoot-grafiek.md`), voorlopig bereikbaar via de footer tot Tobias een andere plek kiest.
- Komt eraan (`S.regels.komend()` in `regels.js`, `komtEraan()` in `agenda.js`): agendaregels tot 15 op datum en tijd, met per dag één regel voor de plenaire stemmingen (`stemItems()`: het aantal moties en amendementen
  zonder uitslag, als link naar die dag op de Agenda); links de dag en de tijd, zoals op Agenda, rechts onder elkaar de soort, de titel en de commissie (Tobias; zo lijkt de lijst niet op Net binnen);
  "Tweeminutendebat" valt weg uit de titel als het de soort al is; na het tekenen ingekort tot de lijst niet langer is dan Net binnen (`passKomtEraan()`). Op een themapagina alleen die van het thema.
- Net binnen (`S.regels.netBinnen(vandaag, slug)` in `regels.js` kiest, groepeert en ordent; `netBinnenHtml()` in `app.js` tekent met `NET_HTML` per soort): de 10 nieuwste items in één chronologische lijst: stukken (`datum`), stemmingen over moties en
  amendementen (`stemtelling.datum`) en wetgeving (`gestartOp`). Alleen ISO-datums op de dag nauwkeurig en niet in de
  toekomst; binnen één dag gaat Wetgeving voor Stemming voor Ingediend voor Stuk.
- Ingediende moties en amendementen zonder stemming (sinds 20 nov 2026): één regel per vergadering (of dag) en soort,
  "19 moties ingediend". Sinds 2 dec 2026 klapt de regel uit (`klapLi()`, `.klapknop`; één luisteraar op `document`) tot de moties zelf
  (`MRAgenda.motieItems()`, links naar hun opengeklapte rij) en een link naar precies die rijen, opengeklapt in de tabel
  (`?open=<nr>,<nr>`, sinds 24 nov 2026; op een themapagina de tabel van dat thema). Geen soortlabel (staat in de titel) en geen stemdag of "nog niet gestemd" per motie
  als dat al in de kop staat. Moties uit dezelfde vergadering waarover op één dag is gestemd zijn ook één regel ("Gestemd over 15 moties: 12 aangenomen, 3 verworpen"; Tobias, 16 dec 2026). Onder een brief of antwoord staat de bewindspersoon ("minister Vijlbrief").
- Meer nieuw dan de tien regels (sinds 2 dec 2026): `netBinnenHtml()` telt de items na de eerste tien die nog
  nieuw zijn (vanaf `NIEUW_VANAF`) per lijstpagina (`param`, `n`). `netBinnenHtml()` tekent die regels verborgen (`li[data-extra]`) met als laatste regel `li.nognieuw`: een knop rechts
  "Nog 23 nieuw sinds dinsdag 1 dec 2026: 12 moties, 6 Kamervragen" met het pijltje rechts; een klik zet `.alles` op de lijst en de lijst wordt langer (3 dec 2026).
- De koppen Net binnen en Komt eraan blijven staan onder de kopbalk (Tobias), ook op een themapagina. Is Net binnen uitgeklapt, dan schuift Komt eraan met zijn eigen lijst weg, zodat de kop niet boven een lege kolom staat.
- Titels in Net binnen en Komt eraan linken naar de eigen site (`lijstHref()`, `agendaLi()`): een motie, brief of vraag naar
  haar lijstpagina met `?open=`, op een themapagina naar de tabel van dat thema; een Kameractiviteit naar `#agenda/a-<nummer>`
  (op een themapagina met `?onderwerp=`). Alleen een eigen mijlpaal zonder Kameractiviteit gaat naar zijn bron.
- Rode lijn (sinds 20 nov 2026): in Net binnen en in elke tabel met Datum aflopend staat boven het eerste item van vóór de
  vorige werkdag (op maandag: vrijdag) een eigen scheidingsregel (`li.grens` of `tr.grens`, geen `.row`) met een 2px `--alarm`-lijn over de
  hele breedte en de labels uit `GRENS_LABEL` (`NIEUW_VANAF`, `grensIndex()`); geen lijn als er niets nieuws is.
- Elk item volgt de regelopbouw (DESIGN.md, Rules, Typography 6): links de soort in een vaste kolom (`soortKol(soortTag())`, 22 dec 2026; een antwoord op Kamervragen heet daar "Antwoord"), rechts de
  titel met eronder één regel: datum, ministerie, indiener zonder voorletters, Voor/Tegen of Kamerstuk. Voorletters in titels weg (`zonderVoorletters`).

## Ontwerp (vult `DESIGN.md` aan)

- Order: the green opening `.ov-top` straight under the bar, 48 below it `.ov-onder` with Net binnen left and Komt eraan right. Both rows are 3fr and 2fr, 48 apart (the opening from 1160px, the lists from 1000px), and stack below that. Sizes: DESIGN.md, "Standard sizes".
- The green runs to both window edges with a `border-image` (one paint, so no seam and no sideways scroll). On entrance only the content of the opening fades in, not the green.
- In print the green and the buttons are left out and the headline is ink.
- The two lists have no card edge, no shadow and no background: a head (`.kaartkop`, 24/600 ink) with a 2px forest line 8 under it, rows with hairlines, and the kaartvoet at the bottom. Both stretch to one bottom edge.
- The first row of Komt eraan is the next plenary vote when one is planned (`S.regels.stemItems()`): `Stemmingen`, "n moties en n amendementen" as the title, linking to that day on Agenda (opened); no red and no Eerstvolgend badge. Komt eraan leaves out meetings of today whose end time has passed (`komendNu()`), is filled up to 15 rows and then trimmed after drawing (`passKomtEraan()`) until it is no longer than Net binnen.
- Under the last Net binnen row, `li.nognieuw` counts what is still new but did not fit: one button right-aligned, "Nog 8 nieuw sinds woensdag 2 dec 2026: 5 Kamerbrieven, 3 Kamervragen" at 13 muted with the 16px chevron right of the text (`.klapknop.nogknop`), under a 1px `--line` across the card. A click expands the list in place with those rows (already drawn, hidden; `li[data-extra]`) and turns the chevron; opened the button reads "Inklappen" (Tobias); the text has no links (Tobias). The Komt eraan card is cut to the height of Net binnen (`passKomtEraan()`); its footer is only "Volledige agenda" (Tobias: no count, no link to requested debates). Net binnen has no footer on Overzicht: the four small buttons in the opening already lead there (Tobias); on a theme page it has "Alle documenten:" in muted text, then the groups as buttons.
- The theme switcher has only the parts of the theme page; the Agenda for a theme is the footer button of Komt eraan ("Agenda voor dit thema"; the switcher link "Agenda →" left it, because a link that leaves the page does not belong in a switcher).
- A Net binnen row follows the row rule (Rules, Typography 6): the type on the left ("Kamerbrief"; an answer to Kamervragen reads "Antwoord"), the title, and one meta line: ministry, indiener as surname plus fractie with c.s. (same `indienerKort` as the Moties table), `Voor X / Tegen Y`, the Kamerstuk number (with its title for a stuk). Komt eraan has its own row (DESIGN.md, "Row in Komt eraan"). Names in titles lose their initials after "het lid" or "de leden". Ministries are written in full ("aan Binnenlandse Zaken en Koninkrijksrelaties", without "Ministerie van"), never as KGG or BZK (Tobias: no abbreviations that not everyone knows; EU, PFAS and NAVO may stay short); texts from the Kamer keep their own wording. A row "n moties ingediend" or "n amendementen ingediend" opens (Tobias): the title is a button (`.klapknop`, weight 500, 16px chevron on the right, rotating 180°) and the row expands with the Agenda accordion (`.klap .body-wrap`, `--d-lang`) into the `.motielijst` of those motions (status, title as a link to its opened row, indiener) and a link "Bekijk alle n in de tabel".
