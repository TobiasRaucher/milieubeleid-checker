# Site: pagina's en routes

Geldt naast de root `CLAUDE.md` en `DESIGN.md` (lees die eerst bij elke wijziging aan het uiterlijk).
Alleen desktop. Functies staan per paginafamilie ; `app.js` heeft het laden van de data, de router (`PAGINAS`, `route()`, `oudeRoute()`), kop en menu, Overzicht, Onderwerpen en Over. Regels zonder DOM (fase van een wetsvoorstel,
de stappen `wetStappen()`, waar een motie is ingediend `ingediendBij()` en de moties bij een vergadering `motiesBij()`, waar een motie staat in de stemming `stemStand()`, Net binnen `netBinnen()`, `samenvattingVan()`, de items van Agenda `tijdlijn()` (met één Vragenuur-regel per dag, `v-<datum>`) en `stemItems()`, `tweeminuten(nummer)` (commissiedebat en tweeminutendebat), Komt eraan
`komend()`, wetten en EU-recht in een titel `wetDelen()`, de rijen van Kamervragen `vraagRijen()` met hun termijn `vraagStand()` en
de rij van een stuk `stukRij()`) staan in `regels.js` en worden getest met `node tests/regelstest.js`; gedeelde
helpers (`korteTitel`, `kamerstuk`, `fractie`, `typeNaam`, `stukSoort`, `agendaSleutel`, `eigenAgenda`, `samenvattingPerActiviteit`,
`sortKey`, `achternaam`, en de links naar een rij op de site: `lijstHref`, `motieHref`, `wetHref`) in `tags.js`. Een samenvatting hoort alleen
op activiteitnummer bij een vergadering; zonder nummer staat ze los op de Agenda. Bouwstenen die meer pagina's gebruiken (de toestand
`S` met `S.T`, `S.TH` en `S.regels`, `esc`, datums, `uitslagPill`, `stemStatus`, `tagChips`, `zaakVanNr`, `stukHref`,
`laadTeksten`, indieners (`indienerKort`, `naamFractie`) en appreciatie van moties, `naar()`) staan in `kern.js` (`window.MRKern`). Het tabelpatroon en de werkbalk
staan in `tabel.js`, de Agenda en Komt eraan in `agenda.js` (inbrengtermijnen staan in de tijdlijn op de dag van de deadline), de documentweergave en de tekst van moties in `document.js`,
de zoekpagina in `zoekpagina.js`. Pagina's per familie (elk een IIFE die `window.MR…` zet; laadvolgorde in `index.html`, vóór `app.js`): `achtergrond.js` (`MRAchtergrond`: `achtergrondData`, `achtergrondDef`, `achtergrondDetail`, `achtergrondPagina`, `begrotingscyclus`), `moties.js` (`MRMoties`: Moties en Amendementen, `motieDef`, `motieDetail`, `motiePagina`, `vergaderRegels`; apart omdat de pagina van een wetsvoorstel `motieDetail` gebruikt), `wetgeving.js` (`MRWetgeving`: `WET_DEF`, `wettenDef`, `wetgeving`, `wetPagina`, `faseBlok`, `stemBlokken`, `stapHtml`, `wetStappen`, `wetTitel`) en `documenten.js` (`MRDocumenten`: Kamervragen, Commissievragen, Kamerbrieven, Debatten, Gesprekken, Position papers, AMvB's, Petities en Initiatiefnota's; `DEFS` is de lijst van hun definities, waaruit `app.js` de routes maakt). Wat twee families gebruiken staat in `kern.js` (`wetsvoorstellenTK`, `wetNr`, `onderwerpZin`, `onderwerpKlein`) of `tabel.js` (`KOLOMMEN`, `kolomVan`, `kolomPagina`, `fractieFilter`). Ministeries van een Kameractiviteit komen uit de pipeline (`ministeries`).
Een pagina geeft html terug, of `{ html, bind }` als er na het tekenen nog iets moet gebeuren (`route()` roept `bind` aan).
De databestanden die de site laadt staan in `BRONNEN` (`app.js`), elk met wat geldt als het niet laadt (`load()` in kern.js probeert het eerst nog een keer; zonder `data/achtergrond.json` tonen de achtergrondpagina's `laadFout()` met "Opnieuw proberen"); een nieuw bestand is een regel daar en komt in `S.data.<naam>`.
Een documentpagina staat in `PAGINAS` met `docPagina()`; daarmee is ook elk subadres een eigen pagina voor de scrollpositie (terug herstelt hem, ook tussen Rapporten en Rechtspraak).

## Eerst lezen: de regels per pagina

Lees het bestand van de pagina voordat je er iets aan wijzigt of er een vraag over beantwoordt; hieronder staat alleen wat voor alle pagina's geldt.
Raakt een wijziging meer pagina's, lees ze dan allemaal. Nieuwe afspraken over een pagina komen in haar bestand, niet hier.

| Pagina (adres) | Code | Regels in `agent_docs/paginas/` |
|---|---|---|
| Overzicht `#overzicht`, Net binnen, voorpagina | `app.js` | `overzicht.md` |
| Agenda `#agenda`, Komt eraan, aangevraagde debatten, .ics | `agenda.js`, `ics.js`, `regels.js` | `agenda.md` |
| Onderwerpen `#onderwerpen`, themapagina's, Tijdlijn, tags; Kamerdossiers `#dossiers` | `app.js`, `tags.js`, `dossiers.js` | `onderwerpen.md` |
| Moties `#moties`, Amendementen `#amendementen`, stemming en vervolg | `moties.js`, `regels.js` | `moties.md` |
| Wetsvoorstellen `#wetgeving`, Relevante wetten `#wetgeving/wetten`, Consultaties `#consultaties`, pagina per wet | `wetgeving.js`, `regels.js` | `wetgeving.md` |
| Kamervragen, Commissievragen, Kamerbrieven, Toezeggingen, Debatten, Gesprekken, Position papers, Initiatiefnota's, AMvB's, Petities, Woo-besluiten | `documenten.js` | `documenten.md` |
| Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak, EU-wetgeving | `achtergrond.js` | `achtergrond.md` |
| Kamerleden `#kamerleden` | `kamerleden.js` | `kamerleden.md` |
| Zoeken `#zoeken` | `zoek.js`, `zoekpagina.js` | `agent_docs/zoekfunctie.md` |
| Grafiek "Wat Nederland uitstoot" | `milieu.js` | `agent_docs/uitstoot-grafiek.md` |

## Kop en navigatie (sinds 17 nov 2026)

- Tabs: Overzicht, Agenda, Onderwerpen (ook actief op Kamerdossiers `#dossiers`; Tobias) en Documenten (het groen van de kop wordt langer en toont vier kolommen met elk een kop en al zijn pagina's; Tobias, DESIGN.md; `KOLOMMEN` in tabel.js is de enige bron voor de menuregels en welke regel `aria-current` heeft; de menuregels worden daaruit getekend in `#docmenu`: Wetten en regels (Relevante wetten `#wetgeving/wetten`, EU-wetgeving, als tab "EU-wetten", Consultaties `#consultaties`, Wetsvoorstellen `#wetgeving`, Amendementen, AMvB's en regelingen `#amvbs`), Vanuit het kabinet (Kabinetsplannen `#kabinetsplannen`, Begrotingen `#begrotingen`, Kamerbrieven, Toezeggingen, Woo-besluiten `#woo`: besluiten van ministeries, daarom hier; Tobias, 24 dec 2026), Vanuit de Kamer (Moties: de meeste horen niet bij een wet, Kamervragen, Commissievragen `#verzoeken`, Initiatiefnota's (ook als er geen zijn; Tobias), Kamerleden `#kamerleden`), Achtergrond en inbreng (Rechtspraak, Rapporten, Position papers, Petities `#petities`); elke pagina heeft de naam van zijn kolom als `h1` en de pagina's van die kolom als schakelaar op de titelrij (`kolomPagina()` in tabel.js; alle tabs van de kolom staan er altijd, ook lege (sinds 13 dec 2026), bij één pagina geen schakelaar; Debatten en Gesprekken hebben een gewone titel; `#feitelijk` gaat naar `#verzoeken?vorm=Feitelijke%20vragen` (Vorm is daar een filter: Commissieverzoek of Feitelijke vragen); Debatten en Gesprekken staan niet in het menu; het menu opent bij hover (na 100 ms), klik of pijl omlaag; elke routewissel sluit het), dan
  de knop Zoeken, die het zoekveld voor de hele site opent in het groen eronder (`/` ook; Tobias; `zetZoeken()` in `app.js`). "Bijgewerkt" (`#stamp`), de bronnen en "Over" met de link naar `#uitstoot` staan onder elkaar in de footer. Bovenaan Overzicht is het menu verborgen (`zetOpening()`, zie `overzicht.md`).
- De kop van elke kolom in het menu gaat naar een overzichtspagina van die kolom (Tobias): `#documenten/vanuit-de-kamer`, adres uit de naam (`kolomPad()` in tabel.js), html uit `kolomOverzicht()` in dossiers.js. Ontwerp: `agent_docs/paginas/tabellen.md`, "Column overview". Een ander `#documenten/…` is een oud adres en springt door.
- Onder de kop staat op elke pagina onder een tab het kruimelpad als balk (Tobias; DESIGN.md, "Path bar"): een pagina begint haar html met `kruimel(stappen)` of `docPad(tab, titel, …)`, de laatste stap is de pagina zelf; `route()` verplaatst hem naar `#pad`.
- Op alle documentpagina's is Documenten actief en heeft de menuregel `aria-current` (`route()`).
- Alle knoppen, filters, schakelaars en zoekvelden zijn 36 hoog met tekst 16 (`--h-klein`, sinds 22 dec 2026; DESIGN.md, "Controls"); er is één `.schakelaar`, van losse knoppen. Wat je indrukt heeft onderaan een dikke rand en zakt; gekozen of open blijft ingedrukt (Tobias; één blok in `style.css` met `--dik` en `--zak`, dat kijkt naar `aria-pressed`, `aria-current` en `aria-expanded`: zet die dus altijd).
- Elke AI-samenvatting (Agenda, Debatten) heeft `samStempel(d)` (kern.js) direct boven de tekst.
- De tabs en Zoeken in de kop zijn dezelfde knoppen die je ziet indrukken, met omgekeerde kleuren (`.tab-knop`; Tobias); de pagina waar je bent is wit en ingedrukt. `--kop-h` wordt door app.js gezet (tabelkop blijft onder de kop staan).
- Een klik op een tab begint bovenaan; terug/vooruit herstelt de scrollpositie. Knop "terug naar boven", laadskelet in
  `index.html`, foutmelding als de data niet laadt. Een onbekend adres toont "Pagina niet gevonden" (`NIET_GEVONDEN` in app.js, 22 dec 2026). Lijsttitels (`.ltitel`) in inkt met onderstreping bij aanwijzen.

### Oude adressen (worden omgezet)

| Oud | Nieuw |
|---|---|
| `#vergaderingen…` | `#agenda…` (filters blijven, zonder subpad met Terugblik) |
| `#onderwerpen/<slug>?type=agenda`, `?type=vergaderingen` | `#agenda?onderwerp=<slug>` (Vergaderingen met `terugblik=1`) |
| `#fracties` | `#agenda?terugblik=1` |
| `#wetgeving/w-<id>` (oude dossierpagina) | `#wetgeving`; `#wetgeving/<Kamerstuknummer>` is de pagina per wetsvoorstel |
| `#stukken` | `#vragen` |
| `#documenten/<groep>…`, `#kerndocumenten/<groep>…` | `#kabinetsplannen`, `#begrotingen`, `#rapporten`, `#rechtspraak`, `#eu-wetgeving` (sinds 23 dec 2026; `ramingen` en `advies` naar `#rapporten`, zonder groep naar `#kabinetsplannen`) |
| `#onderwerpen/<thema>?type=kabinet`, `begroting`, `eu`, `kerndocumenten` | `type=` met de naam van de pagina |

## Tabelpatroon

Wetgeving, Moties, Amendementen, Kamervragen, Kamerbrieven en de achtergrondpagina's gebruiken `tabelPagina()`/`bindTabel()` (`tabel.js`) met
een definitie per pagina: `WET_DEF`, `wettenDef()`, `motieDef()`, `VRAAG_DEF`, `BRIEF_DEF`, `achtergrondDef()`, `themaDef()` (de definities staan in de bestanden van hun familie; `themaDef()` in app.js).
Filters, zoekterm en volgorde staan in de URL. Ontwerp: `agent_docs/paginas/tabellen.md`.
- Een definitie bevat alles van de pagina: `tab` (het adres), `titel`, `voet` (regel onder de tabel), `hint` (waar het zoekveld op zoekt: grijs in het veld, bij aanwijzen en voor schermlezers), kolommen, filters en `detail(z)`.
  `kolomPagina(def)` tekent haar. `detail()` geeft alleen de inhoud; `rijDetail()` zet het kader (`detailKader()`) en "Gaat over" eromheen. Een kopje met een lijst is `lijstBlok(kop, regels)` (kern.js).
- Een lijst die geen tabel is (Net binnen, Tijdlijn, Onderwerpen, het proces van een wetsvoorstel) heeft dezelfde zoekknop: `lijstZoek(hint, tekst op de knop)` in de kop en `bindLijstZoek(teken)` (`tabel.js`); een nieuwe lijst ook.
- Zoeken op een pagina is een knop die een veld wordt (Tobias; `zoekInvoer()` in `kern.js`, `.open`). Na wissen de cursor terug met `focusZoek()`, want in een dicht veld kan hij niet staan.
- Titel en zoekknop op één rij, geen ondertitel (sinds 23 nov 2026). Filters zitten in de kolomkoppen (sinds 23 nov 2026):
  `tabelKoppen()` zet `th.kopf[data-f]`, `tekenWerkbalk()` vult daar de `details.facet` (met trechter); op Agenda staan ze
  in de werkbalk (`#wfacetten`, `werkbalk(…, metFacetten)`). Actieve filters als chips onder de titelrij
  (`bindWerkbalk()`; filteren met `pastFilters()`). De kop wordt niet opnieuw getekend, zodat een open
  menu blijft staan. Alleen Datum sorteert.
- Lange tabellen tonen 100 rijen (`TABEL_STAP`) en dan "Toon 100 meer" (`#tmeer`; Tobias, 24 dec 2026: 1.320 moties in één keer was traag); een filter begint weer bij 100, een link met `?open=` tekent tot en met die rij, `_tabelTot` onthoudt het aantal voor terug.
- Datum is een menu (23 dec 2026, Tobias; `datumMenu()` in `tabel.js`): volgorde, periode en snelkeuzes, in elke tabel met een kolom `datum: true`. In het adres `van=2026-09-01&tot=2026-10-31`
  (`leesDatum()` en `inPeriode()` in `regels.js`); de schakelaar neemt de periode mee. Het menu wordt één keer opgebouwd en daarna bijgewerkt: opnieuw tekenen verliest de focus en een klik vlak na het typen.
- Na zoeken of filteren meldt een verborgen statusregel het aantal resultaten aan schermlezers (`meldAantal()`, ook op Agenda).
- Lange tabellen (vanaf 100 rijen, gemiddeld 5 per maand) krijgen een kop per maand (`tr.maand`, `perMaand` in `bindTabel()`); themacel: hooguit twee
  plus "+n", alles bij muis op de cel (`tagCel()`).
- Elke pagina heeft precies een `h1` (de paginatitel; op Agenda en Zoeken alleen voor schermlezers).
- Kolommen: titel eerst, Onderwerp vlak voor Kamerstuk/Datum. Een klik op de rij of de titel (`rijTitel()`, tekst) klapt de details uit
  (sinds 23 nov 2026); de bron is een knop of link in de details (`mlinks()`, één bosgroene knop per rij; de andere links worden tweede knoppen met `alsKnop()`). Elke `detail()` gebruikt `mlinks()`: `rijDetail()` zet daar de kopieerknoppen in (`metDeel()`). De uitklapknop
  (`button.uitklap` rechts in de titelcel, `c.titel`) is altijd zichtbaar. Alleen een wetsvoorstel heeft een titellink (eigen pagina).

## Documentweergave

Knoppen "Lees de begroting", "Lees het rapport" (`LEES` in achtergrond.js, per soort), "Bekijk het origineel" (alleen moties en amendementen: de tekst staat er al), "Lees de brief", "Lees de vragen", "Lees het antwoord" (`docKnop()`) en documentlinks in lijsten
(`docRegel()`, sinds 24 nov 2026: bijlagen, antwoorden, uitstel, eerdere edities, stukken van een wet; met het icoon Download als link ernaast) openen een venster (`toonDocument()`): pdf met pdf.js, Word met docx-preview en JSZip (beide in `vendor/`, pas geladen bij openen),
rechtstreeks uit het gegevensmagazijn (`Document/<docId>/resource`; CORS staat open, een iframe niet). Tijdens het laden staat er een leeg A4-blad (`.dv-laden`).
Die server geeft bij een storing geen antwoord (22 dec 2026): na 8 seconden staat er een melding met downloadlink naar tweedekamer.nl (die werkt dan nog, maar heeft geen CORS); komt het document alsnog, dan vervangt het de melding.
Word (sinds 24 nov 2026, `DOCX_OPTIES`, `docxVooraf()`, `wordGrafiek()`, `docxHerstel()`, `wordExtra()`): lettertype, grootte, vet, cursief, onderstreept en uitlijning
uit het document. `docxVooraf()` haalt vóór het tekenen het eastAsia-lettertype weg (docx-preview gebruikt dat als gewoon lettertype) en
vervangt grafieken door een merkteken; `wordGrafiek()` tekent die als svg (alleen lijngrafieken). `kopVooraf()` zet merktekens bij paginanummers en zwevende kaders (briefhoofd);
`kaderPlek()` zet ze op hun plek. Calibri en Aptos verschijnen in Carlito (`laadCarlito()`, Google Fonts, bij het eerste Word-document). Bladen breken waar Word ze het laatst brak. `docxHerstel()` herstelt fouten van docx-preview (standaardstijl, regelafstand), haalt onveilige links en elementen weg
en zet het blad op de tekstbreedte van Word. Geen briefhoofd en voettekst. Kamervragen zelf genummerd als de nummering in het bestand
ontbreekt; voetnoten in een kaartje bij het cijfer; vanaf 3 tussenkoppen een inhoud links.

## Vaste adressen en delen (sinds 15 dec 2026)

- Elke rij van een tabelpagina heeft een eigen pagina `#<tab>/<sleutel>` (`itemPagina()` via `kolomPagina()` in tabel.js; `itemHref(def, z)`, of `def.pagina` bij moties, amendementen, wetsvoorstellen en Kamervragen). De achtergrondpagina's en Relevante wetten niet (`geenPagina`): hun vaste adres is de lijst met die rij open.
- "Kopieer verwijzing" en "Kopieer link" (`deelKnoppen()` in kern.js, altijd met woorden; 22 dec 2026) staan in elke knoppenrij, na de eigen knoppen en voor de links naar andere sites: `mlinks()` laat er een plek voor open (`DEEL_PLEK`), `metDeel()` vult die. Het icoon zegt wat je krijgt (Tobias): een schakel is de link, de twee blaadjes de tekst zelf. "Kopieer tekst" (`tekstKnop()`) staat alleen bij moties en amendementen, onder de tekst (`tekstHtml()` in document.js): alle alinea's, dan de verwijzing en de link. Op Agenda in de voet van een uitgeklapte vergadering, bij een dossier op de metaregel. `kopieer()` meldt het resultaat onder in beeld (`meld()`). Geen knop "Delen" (Tobias).
- Interne links (Net binnen, zoeken, Agenda) blijven de rij in de lijst openen (`?open=`; Tobias, 15 dec 2026). Geen uitlegzin per soort onder de titel (geprobeerd en weg, 15 dec 2026).
- Rechts van de zoekknop, op elke pagina met een werkbalk (Tobias; `lijstKnoppen()` in kern.js, alleen iconen): Download, dat eerst een menu opent met wat voor bestand het is (`#dluitleg`, `#dlknop`), en "Kopieer link" (het adres met de filters, zonder `open=`; `lijstAdres()`). In tabellen "Download CSV" (`tabelCsv()` in tabel.js:
  de rijen zoals gefilterd en gesorteerd, met de kolommen uit de definitie; een filter met `csv` geeft zijn eigen tekst, zoals alle indieners). Op Agenda op Komend "Download agenda":
  een .ics-bestand van precies de getoonde items (`MRIcs` in `ics.js`, ook gebruikt door `pipeline/maak_ics.js`), zonder dinsdagen die de Kamer nog niet heeft gepubliceerd en zonder mijlpalen zonder vaste dag. Alleen een download: geen abonneerlink (Bewust weg).
- Elke definitie heeft `verwijzing(z)`, altijd wie of wat, titel, datum, officieel nummer en verder niets (22 dec 2026); een nieuwe tabel ook (de CSV en de knop gebruiken hem). Moties, amendementen, wetsvoorstellen en ontwerpen via `MRTags.verwijzing()`
  ("Motie-Huidekooper c.s., Kamerstuk 21501-08, nr. 1070"; de namen komen uit de titel), achtergronddocumenten, wetten, uitspraken en EU-wetten via `MRTags.achtergrondVerwijzing()`, brieven, vragen en antwoorden via `stukVerwijzing()` en `stukCitaat()` in documenten.js, vergaderingen via `vergaderVerwijzing()` in kern.js.
  Het documentvenster heeft de knop ook: `verwijzing` in het object voor `docKnop()`/`docRegel()` (bijlagen, antwoorden, adviezen, eerdere edities), anders die van de rij, anders titel en documentnummer.
