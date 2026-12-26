# Overzicht

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Overzicht (`#overzicht`)

- Volgorde: korte uitleg (`OV_INTRO`: de `h1` van de pagina, 45/500, en één alinea 18/400 in ink-2 met links naar Wetsvoorstellen,
  Moties, Debatten en Kamerbrieven; tekst gekozen door Tobias op 26 dec 2026, niet herschrijven zonder te vragen), dan Net binnen (breed, links) en Komt eraan (smal, rechts) met dezelfde onderrand, dan (sinds 23 nov 2026 onderaan)
  "Hoe staan we er voor?" als kop met kaart (`milieu.js`, zie `agent_docs/uitstoot-grafiek.md`).
- Komt eraan: de eerstvolgende plenaire stemming (`komendeStemming()`): aantal moties en amendementen zonder uitslag
  met een stemmingsdatum vanaf vandaag, als link naar die dag op de Agenda; dan agendaregels tot 15, op datum en tijd (`agendaKey()`; de stemming op haar begintijd, zonder tijd achteraan haar dag), na het tekenen ingekort tot de kaart niet langer is dan Net binnen (`passKomtEraan()`). Op een themapagina alleen die van het
  thema; geen stemming gepland, dan geen regel.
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
- Titels in Net binnen en Komt eraan linken naar de eigen site (`lijstHref()`, `agendaLi()`): een motie, brief of vraag naar
  haar lijstpagina met `?open=`, op een themapagina naar de tabel van dat thema; een Kameractiviteit naar `#agenda/a-<nummer>`
  (op een themapagina met `?onderwerp=`). Alleen een eigen mijlpaal zonder Kameractiviteit gaat naar zijn bron.
- Rode lijn (sinds 20 nov 2026): in Net binnen en in elke tabel met Datum aflopend staat boven het eerste item van vóór de
  vorige werkdag (op maandag: vrijdag) een eigen scheidingsregel (`li.grens` of `tr.grens`, geen `.row`) met een 2px `--alarm`-lijn over de
  hele breedte en de labels uit `GRENS_LABEL` (`NIEUW_VANAF`, `grensIndex()`); geen lijn als er niets nieuws is.
- Elk item volgt de regelopbouw (DESIGN.md, Rules, Typography 6): links de soort in een vaste kolom (`soortKol(soortTag())`, 22 dec 2026; een antwoord op Kamervragen heet daar "Antwoord"), rechts de
  titel met eronder één regel: datum, ministerie, indiener zonder voorletters, Voor/Tegen of Kamerstuk. Voorletters in titels weg (`zonderVoorletters`).
