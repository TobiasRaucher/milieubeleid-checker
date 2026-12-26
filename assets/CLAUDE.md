# Site: pagina's en routes

Geldt naast de root `CLAUDE.md` en `DESIGN.md` (lees die eerst bij elke wijziging aan het uiterlijk).
Alleen desktop. Functies staan per paginafamilie (zie hieronder); `app.js` heeft het laden van de data, de router (`PAGINAS`, `route()`, `oudeRoute()`), kop en menu, Overzicht, Onderwerpen en Over. Regels zonder DOM (fase van een wetsvoorstel,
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
De databestanden die de site laadt staan in `BRONNEN` (`app.js`), elk met wat geldt als het niet laadt; een nieuw bestand is een regel daar en komt in `S.data.<naam>`.
Een documentpagina staat in `PAGINAS` met `docPagina()`; daarmee is ook elk subadres een eigen pagina voor de scrollpositie (terug herstelt hem, ook tussen Rapporten en Rechtspraak).

## Kop en navigatie (sinds 17 nov 2026)

- Tabs: Overzicht, Agenda, Onderwerpen, Dossiers en Documenten (menu van vier kolommen met elk een kleine grijze kop en al zijn pagina's eronder, sinds 13 dec 2026; `KOLOMMEN` in tabel.js is de enige bron voor de menuregels en welke regel `aria-current` heeft; de menuregels worden daaruit getekend in `#docmenu`: Wetgevingsproces (Relevante wetten `#wetgeving/wetten`, Consultaties `#consultaties`, Wetsvoorstellen `#wetgeving`, Amendementen, Moties, AMvB's en regelingen `#amvbs`), Vanuit het kabinet (Kabinetsplannen `#kabinetsplannen`, Begrotingen `#begrotingen`, Kamerbrieven, Toezeggingen, Woo-besluiten `#woo`: besluiten van ministeries, daarom hier; Tobias, 24 dec 2026), Vanuit de Kamer (Kamervragen, Commissievragen `#verzoeken`, Initiatiefnota's, Kamerleden `#kamerleden`), Achtergrond en inbreng (EU-wetgeving, Rechtspraak, Rapporten, Position papers, Petities `#petities`); elke pagina heeft de naam van zijn kolom als `h1` en de pagina's van die kolom als schakelaar op de titelrij (`kolomPagina()` in tabel.js; alle tabs van de kolom staan er altijd, ook lege (sinds 13 dec 2026), bij één pagina geen schakelaar; Debatten en Gesprekken hebben een gewone titel; `#feitelijk` gaat naar `#verzoeken?vorm=Feitelijke%20vragen` (Vorm is daar een filter: Commissieverzoek of Feitelijke vragen); Debatten en Gesprekken staan niet in het menu; het menu opent bij hover (na 100 ms), klik of pijl omlaag; elke routewissel sluit het), dan
  een zoekveld dat altijd zichtbaar is (`/` zet de cursor erin). "Bijgewerkt" (`#stamp`), de bronnen en "Over" staan onder elkaar in de footer (22 dec 2026).
- Op alle documentpagina's is Documenten actief en heeft de menuregel `aria-current` (`route()`).
- Alle knoppen, filters, schakelaars en zoekvelden zijn 36 hoog met tekst 16 (`--h-klein`, sinds 22 dec 2026; DESIGN.md, "Controls"); er is één `.schakelaar`; zijn bosgroene vlak glijdt naar de nieuwe keuze (`MutationObserver` op `#view` in app.js, 22 dec 2026: een schakelaar wordt herkend aan zijn naam en opties).
- Elke AI-samenvatting (Agenda, Debatten) heeft `samStempel(d)` (kern.js) direct boven de tekst.
- Tab-aanduiding glijdt mee (`.tab-glij`, `zetGlij()`). `--kop-h` wordt door app.js gezet (tabelkop blijft onder de kop staan).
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

## Dossiers (`dossiers.js`, sinds 15 dec 2026)

- `MRTags.dossiers(data)` (in de site `S.regels.dossiers()`): elk Kamerstukdossier van een zaak of stuk, per nummer met toevoeging (`dossierNr()`; de Eerste
  Kamer schrijft `37020 XIV`, dat wordt `37020-XIV`). Een toevoeging is een eigen dossier. De titel van de Tweede Kamer gaat voor; alleen een begroting wordt ingekort (`dossierTitel()`).
- `#dossiers`: alle dossiers behalve die van een wetsvoorstel (`wet: true`); `#dossiers/<nummer>` van een wetsvoorstel gaat naar `#wetgeving/<nummer>`.
- `#dossiers/<nummer>` opent de Tijdlijn (sinds 22 dec 2026, zie Onderwerpen): wat het nummer noemt, met de vergaderingen die het op de agenda hadden (`dossierOpAgenda()`).
- `#dossiers/<nummer>?type=<param>`: de bestaande tabellen (`ONDERDELEN`; een themapagina heeft `THEMADELEN`: de groepen en pagina's van het menu Documenten, `?type=<param>`), beperkt tot het dossier. Bestanden is precies de som van die tabellen (`tests/regelstest.js`).
- De onderwerpen van een dossier komen uit zijn titel en nummer (`TH.dossier`), niet uit zijn bestanden.
- `dossierRegel(d)` (kern.js) linkt een Kamerstuk in een uitgeklapte rij naar het dossier of het wetsvoorstel.
- De bron is officielebekendmakingen.nl: tweedekamer.nl heeft geen pagina per dossier.

## Onderwerpen

- Tien vaste thema's (`THEMAS`) met 38 tags eronder (`TAGS`), allebei in `tags.js`; op de site heet een tag "onderwerp" (sinds 15 dec 2026).
  Alle pagina's lezen die lijsten. Geen kleur of icoon. Een themanaam is nooit zelf een tag: rijen tonen alleen tags.
- Toekenning: alleen de regels in `data/tags.json` (`voorstel()`): trefwoord in de titel, agendapunten pas bij twee treffers, of een
  Kamerstukdossier. Zonder tag telt de vangnettag van het thema of van een begrotingsdossier. Met de hand alleen in het veld `tags` van
  achtergronddocumenten en rapporten. Wat niets oplevert, toont "Geen onderwerp" (`controle.py` meldt het percentage).
- `MRTags.tagsVoor(T, data)` geeft `TH.zaak`, `TH.stuk`, `TH.act`, ... : de tags die een rij toont. `TH.alle.zaak` enz. geeft tags en thema's:
  daarop kiezen de themapagina's, de filters en de noscript-lijst. Een procedurevergadering heeft de tags van de brieven op haar agenda.
- Alle items komen uit `MRTags.bronItems`.
- `#onderwerpen`: een ondertitel met link naar Dossiers (en op `#dossiers` andersom; 17 dec 2026), dan de tien thema's onder elkaar met hun onderwerpen als links ernaast (`.themalijst` met de kop `.themakop`; een thema zonder losse onderwerpen toont "–"; 22 dec 2026; geen telling en geen "Nieuw": geprobeerd en weg, 23 nov 2026).
- `#onderwerpen/<thema>?type=<param>&onderwerp=<tag>,<tag>` (`themaDetail()`): onderaan de pagina het blok met termen per tag (`themaTermen()`, `leesbareTermen()`; sinds 23 dec 2026), bovenaan een rij
  met de tags (`data-ktag`; niets gekozen is het hele thema; een thema met één tag heeft geen rij) en de schakelaar met Overzicht, Tijdlijn en de
  vier groepen van het menu Documenten, met bij een groep zijn documentsoorten als gewone woorden eronder (`.soortrij`, 23 dec 2026): dezelfde tabellen als op hun eigen pagina, zonder kolom Onderwerp (`themaDef()`).
- Tijdlijn (`?type=tijdlijn`, sinds 22 dec 2026, ook op een dossier): `S.regels.geschiedenis(vandaag, { keuze, nr })` in `regels.js` kiest en ordent (alles van `netBinnen()`, plus gehouden vergaderingen,
  wetstemmingen, commissieverzoeken en achtergronddocumenten), `tijdlijnPagina()` in `app.js` tekent met `NET_HTML`, 50 regels per keer. Niet te verwarren met `S.regels.tijdlijn()`: dat zijn de items van de Agenda.
- Elke lijstpagina heeft het filter Onderwerp (`tagKolom()`, `tagFilter()`): de tags onder de naam van hun thema. Op Agenda alleen de tien thema's
  (15 dec 2026; `leesAF()` zet een tag in het adres om naar zijn thema).
  Een thema in het adres (`?onderwerp=energie-klimaat`) filtert het hele thema. Oude adressen (`#themas/...`, `?thema=`) gaan vanzelf over (`oudeRoute()`).
- Documentsoorten: `stukSoort()` en `achtergrondSoort()` in `tags.js` geven één naam per soort, voor Net binnen en zoeken.

## Tabelpatroon

Wetgeving, Moties, Amendementen, Kamervragen, Kamerbrieven en de achtergrondpagina's gebruiken `tabelPagina()`/`bindTabel()` (`tabel.js`) met
een definitie per pagina: `WET_DEF`, `wettenDef()`, `motieDef()`, `VRAAG_DEF`, `BRIEF_DEF`, `achtergrondDef()`, `themaDef()` (de definities staan in de bestanden van hun familie; `themaDef()` in app.js).
Filters, zoekterm en volgorde staan in de URL. Regels: DESIGN.md, "Tables".
- Een definitie bevat alles van de pagina: `tab` (het adres), `titel`, `voet` (regel onder de tabel), `hint` (tekst in het zoekveld), kolommen, filters en `detail(z)`.
  `kolomPagina(def)` tekent haar. `detail()` geeft alleen de inhoud; `rijDetail()` zet het kader (`detailKader()`) en "Gaat over" eromheen. Een kopje met een lijst is `lijstBlok(kop, regels)` (kern.js).
- Titel en zoekveld op één rij, geen ondertitel (sinds 23 nov 2026). Filters zitten in de kolomkoppen (sinds 23 nov 2026):
  `tabelKoppen()` zet `th.kopf[data-f]`, `tekenWerkbalk()` vult daar de `details.facet` (met trechter); op Agenda staan ze
  in de werkbalk (`#wfacetten`, `werkbalk(…, metFacetten)`). Actieve filters als chips onder de titelrij
  (`bindWerkbalk()`; filteren met `pastFilters()`). De kop wordt niet opnieuw getekend, zodat een open
  menu blijft staan. Alleen Datum sorteert.
- Lange tabellen tonen 100 rijen (`TABEL_STAP`) en dan "Toon meer" (`#tmeer`; Tobias, 24 dec 2026: 1.320 moties in één keer was traag); een filter begint weer bij 100, een link met `?open=` tekent tot en met die rij, `_tabelTot` onthoudt het aantal voor terug.
- Datum is een menu (23 dec 2026, Tobias; `datumMenu()` in `tabel.js`): volgorde, periode en snelkeuzes, in elke tabel met een kolom `datum: true`. In het adres `van=2026-09-01&tot=2026-10-31`
  (`leesDatum()` en `inPeriode()` in `regels.js`); de schakelaar neemt de periode mee. Het menu wordt één keer opgebouwd en daarna bijgewerkt: opnieuw tekenen verliest de focus en een klik vlak na het typen.
- Na zoeken of filteren meldt een verborgen statusregel het aantal resultaten aan schermlezers (`meldAantal()`, ook op Agenda).
- Lange tabellen (vanaf 100 rijen, gemiddeld 5 per maand) krijgen een kop per maand (`tr.maand`, `perMaand` in `bindTabel()`); themacel: hooguit twee
  plus "+n", alles bij muis op de cel (`tagCel()`).
- Elke pagina heeft precies een `h1` (de paginatitel; op Agenda en Zoeken alleen voor schermlezers).
- Kolommen: titel eerst, Onderwerp vlak voor Kamerstuk/Datum. Een klik op de rij of de titel (`rijTitel()`, tekst) klapt de details uit
  (sinds 23 nov 2026); de bron is een knop of link in de details (`mlinks()`, één bosgroene knop per rij; de andere links worden tweede knoppen met `alsKnop()`). Elke `detail()` gebruikt `mlinks()`: `rijDetail()` zet daar de kopieerknoppen in (`metDeel()`). De uitklapknop
  (`button.uitklap` rechts in de titelcel, `c.titel`) is altijd zichtbaar. Alleen een wetsvoorstel heeft een titellink (eigen pagina).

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
- Alleen Datum sorteert (in het menu van de kolomkop); uitzondering: Debatten op Kamerleden. Het zoekveld zoekt ook op Kamerstuknummer; elk woord moet voorkomen, in elke volgorde, zonder accenten (`bevatWoorden()` in `tags.js`, voor alle lijsten en Agenda, 22 dec 2026).
- "Op tweedekamer.nl" in de details (`tkUrl`, via het D-nummer; zonder D-nummer een zoeklink op het zaaknummer).
- Uitgeklapte rij (`motieDetail()`): indiendatum en indieners; links (`.md-raster`, vanaf 1080 breed; 22 dec 2026) de tekst, de knoppen, "Vervolg" en "Hoort bij", rechts alleen de stemming (`stemmingBlok()`: balk met voor groen en tegen rood, voor links en tegen rechts met zetels, fracties op alfabet, uit
  `besluiten[].stemmen`; een fractie die voor én tegen stemde staat in beide met "(verdeeld)"; bij een hoofdelijke stemming telt elke regel als één zetel); "Hoort bij" (`hoortBij()`: wetsvoorstel op de site, "Ingediend bij" met link naar `#agenda/a-<nummer>` (bij een
  tweeminutendebat ook het commissiedebat); "Stemming gepland" met link naar de plenaire Stemmingen
  (`vergaderRegels()`), alle moties bij het Kamerstuk); zaak- en documentnummer als stempel onderaan.
- Zonder uitslag heet het "Nog niet gestemd" (`uitslagPill()`, grijze stip; tot 2 dec 2026 "In behandeling").
- Tekst (`tekstBlok()`/`tekstHtml()`): overwegingen in ink-2, het besluitende deel in inkt; bij een amendement eerst de
  Toelichting, de wijziging ingeklapt. `data/tk/teksten.json` wordt pas geladen als iemand een rij openklapt.
- Uitslag "Vervangen" (sinds 19 nov 2026, grijze stip): een amendement dat door een gewijzigde versie is vervangen (pipeline). Sinds 17 dec 2026 staan alleen de nieuwste versies in lijsten en tellingen (tabel via `verborgen` in de definitie, tenzij het filter Uitslag aan staat; wetsvoorstel, Net binnen, themapagina's); een vervangen versie toont "door nr. 25", de nieuwste "Eerdere versies" onder Hoort bij (`vervangenDoor()`, `eerdereVersies()` in kern.js).
- Moties zonder uitslag tonen de stemmingsdatum ("Stemming di 17 nov"): `S.regels.stemStand(z, vandaag)` (`uitslag`, "in behandeling" telt niet;
  `dag`, `gestemd`, `gepland`, `activiteit`) is de enige plek die dat bepaalt; `stemStatus()`, `vergaderRegels()`, zoeken en Agenda lezen het.
- Koppeling aan vergaderingen (`ingediendBij(z)` in `regels.js`: `{ act, opSite, cd }`, `{ tekst }` of `null`; de vijf tabellen erachter blijven in `regels.js`):
  - Zegt de Kamer zelf waar een motie is ingediend (`z.ingediendBij` uit de pipeline, sinds 2 dec 2026), dan geldt dat; staat die vergadering
    niet op de site, dan toont `vergaderRegels()` haar naam met een link naar tweedekamer.nl (`tkLink`), en bij een gewijzigde motie de tekst van de Kamer.
  - Anders moties: op datum (dag zelf, anders de dag ervoor) plus Kamerstukdossier op de agenda; tweeminutendebat "X (CD d/m)" aan commissiedebat X (`cd`).
  - Amendementen (alleen voor "Ingediend bij", niet in de motielijst van een vergadering): de eerste plenaire vergadering,
    wetgevings- of notaoverleg vanaf de dag voor indienen tot en met de stemming met het Kamerstukdossier op de agenda,
    alleen als er op die dag precies één is. Een gewijzigd amendement ("ter vervanging van nr. 52") zonder eigen vergadering krijgt die van nr. 52.
  - De datumregel kijkt naar het dossier met toevoeging (`dossierOpAgenda()`; sinds 3 dec 2026): alle begrotingen zijn 37020, dus een
    KGG-amendement (37020-XXIII) hoort niet bij de begroting VRO (37020-XXII). Noemt een vergadering alleen het nummer, dan telt dat.
  - `motiesBij(nummers)`: de moties bij vergaderingen, bij een commissiedebat ook die van zijn tweeminutendebatten (Agenda).

## Aangevraagd, nog niet ingepland (Agenda, sinds 12 dec 2026)

- Aangehouden moties: "vervalt rond" onder de uitslag (`vervaltAangehouden()` in `regels.js`: laatste besluit "Stemmen - aangehouden" + 12 weken, RvO art. 8.23 lid 2), alleen zolang die datum niet voorbij is.
- `aangevraagd()` in `regels.js`: plenaire debatten zonder datum met "Regeling van werkzaamheden van <datum>" in de Noot; dertigleden- en meerderheidsdebatten krijgen "vervalt rond" (aanvraag + 12 weken, RvO art. 12.8; reces en verlenging niet bekend). Sinds 22 dec 2026 (Tobias) ook commissievergaderingen met status Gepland zonder datum, onder een eigen kop, behalve als dezelfde vergadering (soort en titel) al met datum gepland staat; "Verplaatst" telt niet mee. Eigen weergave op de Agenda: schakelaar Komend / Aangevraagd / Geweest (`?aangevraagd=1`, `S.af.aan`), een platte lijst met dezelfde filters. Geen link meer onder Komt eraan (weg sinds 17 dec 2026, Tobias).

## Initiatiefnota's (`#initiatiefnotas`, sinds 12 dec 2026)

- `INITIATIEFNOTA_DEF` in `documenten.js` op `data/tk/initiatiefnotas.json` (ontbreekt zolang er geen zijn; leeg is "Geen initiatiefnota's gevonden"): titel, Ingediend door (filter), Onderwerp (`S.TH.stuk`), Kamerstuk, Datum; de uitgeklapte rij noemt de indieners, het Kamerstuk en de Behandeling (links naar de Agenda).

## AMvB's en regelingen (`#amvbs`) en Petities (`#petities`, sinds 12 dec 2026)

- `AMVB_DEF` op `data/tk/amvbs.json` (Staatsblad, fase Vastgesteld) plus ontwerpen uit de Wetgevingskalender (zie Wetgeving, "Ontwerpen") plus ontwerpen in voorhang uit Kamerbrieven die niet bij zo'n ontwerp horen (`voorhang()` in `regels.js`, woorden in `pipeline/config.json` onder `voorhang`: Brief regering met voorhang of ontwerpbesluit in het onderwerp, een per onderwerp en dag; sleutel `v-<id>`; fase `amvbFase()`: In voorhang tot 28 dagen na de brief, daarna Voorhang voorbij; sinds 13 dec 2026) (kolommen Besluit over..., Fase (filter), Advies (filter), Onderwerp, Datum; detail met Staatsblad-nummer, volledige titel en link naar officielebekendmakingen.nl, of bij een voorhang brief, de termijn van vier weken en de brief) en `PETITIE_DEF` op `data/tk/petities.json` (Petitie..., Aangeboden door, Commissie, Onderwerp, Aangeboden). Onderwerp via `S.TH.stuk()` op id en onderwerp. Een tab zonder rijen is er niet.

## Woo-besluiten (`#woo`, sinds 23 dec 2026)

- `WOO_DEF` in `documenten.js` op `data/tk/woo.json`: Besluit over..., Ministerie (filter), Onderwerp (`S.TH.stuk`), Datum. De titel komt van `MRTags.wooTitel()` (met "tweede deelbesluit" erachter).
  De uitgeklapte rij heeft de omschrijving van het ministerie en links naar alle documenten op open.overheid.nl (geen documentweergave). Ook in de tijdlijn van een onderwerp en in Zoeken (titel en omschrijving);
  niet in Net binnen en niet in de tellingen van Onderwerpen.

## Kamerleden (`#kamerleden`, sinds 23 dec 2026)

- `kamerleden.js` op `data/tk/kamerleden.json`. Tabel: de 150 zittende leden op achternaam (Van der Plas onder de P), ook als tab op een themapagina. De getallen tellen alleen de gekozen onderwerpen
  (`opKeuze` in tabel.js); alleen dan kun je op Debatten sorteren (`sorteer` en `waarde` bij de kolom, `?volgorde=debatten`).
- Bewust niet (Tobias): rangorde, totaal, percentage aangenomen, stemgedrag (de Kamer stemt per fractie), foto, geboortedatum, geslacht, woonplaats, fractiepagina's, het woord "aanwezig" (het is "Deelnemers").
- Wie wat deed staat in `regels.js`: `lidVan({ naam, fractie })` zoekt op voorletters en achternaam (`lidSleutel()` in tags.js, zelfde regel als `sleutel()` in de pipeline), nooit op achternaam alleen; zonder fractie is het
  een bewindspersoon. `lidWerk(id)` telt wat het lid indiende of mede indiende (Tobias, 23 dec 2026; geen vervangen moties en amendementen) en gehouden vergaderingen waar het deelnemer was. `rolVan()`: Indiener of Medeindiener.
- Pagina per lid (`#kamerleden/<nummer>`, `lidPagina()`): Tijdlijn (`geschiedenis(vandaag, { lid })`) en alleen tabs met inhoud, met de tabellen van de lijstpagina's (`onderdelen()`); bij Moties, Amendementen en Kamervragen
  staat Rol in plaats van Indiener. Tabs en tijdlijn tonen ook waar het lid medeindiener is (de namen achter "c.s.", niet wie voor stemde; Tobias, 23 dec 2026), herkenbaar als Medeindiener met de indiener eronder en "mede ingediend" (`mede`); de getallen in de tabel tellen beide. Een vertrokken lid houdt zijn pagina ("Kamerlid tot ...") maar staat niet in de tabel.
- Links: `naamFractie()` in kern.js geeft html met een link naar het lid (uitgeklapte rijen, pagina van een motie of wetsvoorstel, deelnemers); titels in lijsten krijgen er geen.

## Position papers (`#positionpapers`, sinds 12 dec 2026)

- `PP_DEF` in `documenten.js` op `data/tk/positionpapers.json`: rij per paper (organisatie als titel), titel is `organisatie`, anders `persoon` (op persoonlijke titel; `pp_afzender()` in de pipeline), filters Gesprek, Commissie, Onderwerp (van het gesprek, `ppGesprek()`); de uitgeklapte rij linkt naar het gesprek op de Agenda.

## Gesprekken en briefings (`#gesprekken`, sinds 12 dec 2026)

Rondetafelgesprekken, hoorzittingen, technische briefings en gesprekken (`GESPREK_SOORTEN`, `GESPREK_DEF` uit `DEBAT_DEF`, zonder samenvattingskolom); de details noemen de position papers bij het gesprek (`activiteit` in `positionpapers.json`). Deze soorten staan niet meer op Debatten.

## Debatten (`#debatten`, sinds 12 dec 2026)

- `DEBAT_DEF` in `documenten.js`: gehouden activiteiten (`isDebat` zonder `GESPREK_SOORTEN`, Status Uitgevoerd) uit `activiteiten.json` plus de verslagen van schriftelijk overleg (stukken); filters Soort, Commissie (zonder "vaste commissie voor"; plenair heet "Tweede Kamer (plenair)"), Samenvatting, Onderwerp. De uitgeklapte rij toont de kern (`gist`) en linkt naar de volledige samenvatting op de Agenda (`#agenda/a-<nummer>`), gehoord.de en tweedekamer.nl.
- Volledige tekst (sinds 22 dec 2026): op de eigen pagina van een debat, Kamervraag of Kamerbrief (`#debatten/<nummer>`, `#vragen/<id>`, `#brieven/<id>`) staat onder de details het transcript of de tekst, met een eigen zoekveld
  (`volledig(z)` in de definitie geeft kop, bron en bestanden; `volledigBlok()`, `bindVolledig()` in `document.js`; `?zoek=` vult het zoekveld). In de uitgeklapte rij alleen een knop daarheen ("Lees het transcript",
  "Zoek in de tekst"), op de Agenda een link in de voet. Bij een debat staat erbij of de Kamer het verslag al heeft gecorrigeerd.
- "Terugkijken op Debat Direct" (`videoLink()` in kern.js, veld `video`) in de voet op de Agenda en op Debatten en Gesprekken; "Live op Debat Direct" gaat naar hetzelfde adres.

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

## Documentweergave

Knoppen "Lees de begroting", "Lees het rapport" (`LEES` in achtergrond.js, per soort), "Bekijk het origineel" (alleen moties en amendementen: de tekst staat er al), "Lees de brief", "Lees de vragen", "Lees het antwoord" (`docKnop()`) en documentlinks in lijsten
(`docRegel()`, sinds 24 nov 2026: bijlagen, antwoorden, uitstel, eerdere edities, stukken van een wet; met het woord Download als link ernaast) openen een venster (`toonDocument()`): pdf met pdf.js, Word met docx-preview en JSZip (beide in `vendor/`, pas geladen bij openen),
rechtstreeks uit het gegevensmagazijn (`Document/<docId>/resource`; CORS staat open, een iframe niet). Tijdens het laden staat er een leeg A4-blad (`.dv-laden`).
Die server geeft bij een storing geen antwoord (22 dec 2026): na 8 seconden staat er een melding met downloadlink naar tweedekamer.nl (die werkt dan nog, maar heeft geen CORS); komt het document alsnog, dan vervangt het de melding.
Word (sinds 24 nov 2026, `DOCX_OPTIES`, `docxVooraf()`, `wordGrafiek()`, `docxHerstel()`, `wordExtra()`): lettertype, grootte, vet, cursief, onderstreept en uitlijning
uit het document. `docxVooraf()` haalt vóór het tekenen het eastAsia-lettertype weg (docx-preview gebruikt dat als gewoon lettertype) en
vervangt grafieken door een merkteken; `wordGrafiek()` tekent die als svg (alleen lijngrafieken). `kopVooraf()` zet merktekens bij paginanummers en zwevende kaders (briefhoofd);
`kaderPlek()` zet ze op hun plek. Calibri en Aptos verschijnen in Carlito (`laadCarlito()`, Google Fonts, bij het eerste Word-document). Bladen breken waar Word ze het laatst brak. `docxHerstel()` herstelt fouten van docx-preview (standaardstijl, regelafstand), haalt onveilige links en elementen weg
en zet het blad op de tekstbreedte van Word. Geen briefhoofd en voettekst. Kamervragen zelf genummerd als de nummering in het bestand
ontbreekt; voetnoten in een kaartje bij het cijfer; vanaf 3 tussenkoppen een inhoud links.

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

## Achtergronddocumenten (`#kabinetsplannen`, `#begrotingen`, `#rapporten`, `#rechtspraak`, `#eu-wetgeving`)

- Tabelpatroon (`achtergrondDef()`/`achtergrondPagina()`), een pagina per groep (sinds 17 nov 2026): Kabinetsplannen, Begrotingen,
  Rapporten, EU-wetgeving, Rechtspraak, met het `label` van de groep als titel. Tot 23 dec 2026 heetten ze samen Kerndocumenten.
  Een nieuwe groep in `data/achtergrond.json` moet ook in `ACHTERGROND_PAGINA` (tags.js, haar adres), `EENHEID` (achtergrond.js) en `KOLOMMEN` (tabel.js, het menu).
- Kolommen: Document, Soort, (op Begroting) Hoofdstuk, Uitgever, Onderwerp, Kenmerk, Datum. Per reeks één rij
  (nieuwste editie); eerdere edities, links en de leesknop in de uitgeklapte rij (`achtergrondDetail()`). Begrotingen en
  jaarverslagen: een rij per hoofdstuk. Onderwerp per hoofdstuk: `HOOFDSTUK_TAGS` in `tags.js`.
- Groepen met `"verborgen": true` (nu geen) staan nergens, ook niet op themapagina's of in zoeken
  (`MRTags.achtergrond()` laat ze weg).
- Links openen de pagina op tweedekamer.nl, nooit `downloads/document`:
  - Kamerstukken: `kamerstukken/detail?id=<zaak>&did=<D-nummer>` (zonder `id` geeft de Kamer "Pagina niet gevonden");
  - bij een bijlage (KEN, adviezen): de brief waar ze bij hoort;
  - begroting en Belastingplan: de wetsvoorstelpagina.
  Zet `document`, `docId` en `bestand` erbij voor de documentweergave.
- `data/achtergrond.json` (handmatig): titel, soort, uitgever, datum, url, officieel `kenmerk` (Kamerstuk, D-nummer,
  ECLI, BWBR of CELEX), `reeks` (bundelt edities), `tags` (slugs uit `TAGS`). `MRTags.achtergrond()` voegt het samen met
  `data/tk/begrotingen.json`.

### EU-wetgeving (`#eu-wetgeving`, sinds 22 dec 2026)

- `EU_DEF` en `euDetail()` in `achtergrond.js`; de regels in `regels.js`. 137 rijen uit `data/achtergrond.json` (groep `eu`, met de hand; velden in `_uitleg`), een pagina per soort (`euPagina()`, Tobias, 22 dec 2026):
  Verordeningen, Richtlijnen, Voorstellen, Besluiten en adviezen (`EU_GROEPEN`, `euGroep()`), met een tweede schakelaar op de rij van het zoekveld (`def.soorten`). De soort staat in het adres (`?soort=Richtlijn`, Verordeningen zonder);
  een link `#eu-wetgeving?open=<id>` kiest zelf de soort van die wet. Op een themapagina staan ze samen, onder een kop per soort (`def.groep` in `bindTabel()`). Wat in Nederland nog loopt staat voorop (`euWetten()`). De link naar EUR-Lex volgt uit `celex[0]` (`EUR_LEX` in `tags.js`).
- Nu in Nederland (`euStand()`): wetsvoorstellen zonder uitslag, ontwerpen en AMvB's die de EU-wet noemen (`euNoemt()`: nummer, titel, `alias` of afkorting) of in `bij` staan, plus `plan` en `standpunt` met de hand.
  Niets gevonden: een streepje "Geen besluit bekend". Een `alias` telt ook voor "Gaat over" en "In de Kamer": kies geen woord dat iets anders kan betekenen ("derogatie", "landbouwhuisdieren").
- EU-termijn (`euTermijn()`): rood is een verstreken datum met `omzetting: true` terwijl er nog een wetsvoorstel, ontwerp of AMvB loopt; anders de eerstvolgende datum, anders de laatste.
- Wordt herzien (`euHerzien()`): `data/tk/europa.json`. In de uitgeklapte rij ook de vijf nieuwste stukken uit de Kamer die de wet noemen (`euInKamer()`).
- Themapagina: alleen op Overzicht één regel (`themaEu()` in app.js) met `kort` per wet, tot de regel vol is, en "Alle n EU-wetten" naar het tabblad; volgt de gekozen tags.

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

## Zoeken

Zie `agent_docs/zoekfunctie.md`.

- Agenda (sinds 13 dec 2026): alle agendapunten, ook algemene (`puntenVan`); de noot van een punt (programma, sprekers, hoofdvraag) staat onder de titel (`nootHtml`, veld `noot` uit Agendapunt.Noot).
- Agenda (sinds 13 dec 2026): position papers (`ppBij()` in `agenda.js`, ook van een verplaatste of geannuleerde keer van hetzelfde gesprek) staan alleen links: in de agendapunten als "Position paper T. Bouman d.d. 18 juni 2026" (link naar `#positionpapers`) plus "t.b.v. rondetafelgesprek ... d.d. ..." (`ppRegel()`); papers die bij geen agendapunt staan in een blok "Position papers" eronder (Tobias, 13 dec 2026). De knop zegt "Toon agenda en 6 position papers".

## Toezeggingen (`#toezeggingen`, terug sinds 22 dec 2026)

- `TOEZEGGING_DEF` in documenten.js. Status: `toezeggingStand()` in regels.js; "Termijn verstreken" alleen als de termijn voorbij is, het register "Openstaand" zegt en er geen brief is, ook niet
  in `data/toezeggingen.json`. Termijn komt uit de tekst (`termijn`, de woorden als titel en in de rij).
- Onderwerp: de tekst, anders de titel van de vergadering (`TH.toezegging()` in tags.js). Zonder onderwerp staat ze niet op de pagina (box 3 en dergelijke) en leidt zoeken naar de Agenda.

## Vaste adressen en delen (sinds 15 dec 2026)

- Elke rij van een tabelpagina heeft een eigen pagina `#<tab>/<sleutel>` (`itemPagina()` via `kolomPagina()` in tabel.js; `itemHref(def, z)`, of `def.pagina` bij moties, amendementen, wetsvoorstellen en Kamervragen). De achtergrondpagina's en Relevante wetten niet (`geenPagina`): hun vaste adres is de lijst met die rij open.
- "Kopieer verwijzing" en "Kopieer link" (`deelKnoppen()` in kern.js, altijd met woorden; 22 dec 2026) staan in elke knoppenrij, na de eigen knoppen en voor de links naar andere sites: `mlinks()` laat er een plek voor open (`DEEL_PLEK`), `metDeel()` vult die. Op Agenda in de voet van een uitgeklapte vergadering, bij een dossier op de metaregel. `kopieer()` meldt het resultaat onder in beeld (`meld()`). Geen knop "Delen" (Tobias).
- Interne links (Net binnen, zoeken, Agenda) blijven de rij in de lijst openen (`?open=`; Tobias, 15 dec 2026). Geen uitlegzin per soort onder de titel (geprobeerd en weg, 15 dec 2026).
- Boven elke tabel, achter het aantal (22 dec 2026): "Kopieer link" (`LIJST_LINK`: het adres met de filters, zonder `open=`; `lijstAdres()`) en "Download CSV" (`tabelCsv()` in tabel.js:
  de rijen zoals gefilterd en gesorteerd, met de kolommen uit de definitie; een filter met `csv` geeft zijn eigen tekst, zoals alle indieners). Op Agenda altijd "Kopieer link" en op Komend "Download agenda" (22 dec 2026):
  een .ics-bestand van precies de getoonde items (`MRIcs` in `ics.js`, ook gebruikt door `pipeline/maak_ics.js`), zonder dinsdagen die de Kamer nog niet heeft gepubliceerd en zonder mijlpalen zonder vaste dag. Alleen een download: geen abonneerlink (Bewust weg).
- Elke definitie heeft `verwijzing(z)`, altijd wie of wat, titel, datum, officieel nummer en verder niets (22 dec 2026); een nieuwe tabel ook (de CSV en de knop gebruiken hem). Moties, amendementen, wetsvoorstellen en ontwerpen via `MRTags.verwijzing()`
  ("Motie-Huidekooper c.s., Kamerstuk 21501-08, nr. 1070"; de namen komen uit de titel), achtergronddocumenten, wetten, uitspraken en EU-wetten via `MRTags.achtergrondVerwijzing()`, brieven, vragen en antwoorden via `stukVerwijzing()` en `stukCitaat()` in documenten.js, vergaderingen via `vergaderVerwijzing()` in kern.js.
  Het documentvenster heeft de knop ook: `verwijzing` in het object voor `docKnop()`/`docRegel()` (bijlagen, antwoorden, adviezen, eerdere edities), anders die van de rij, anders titel en documentnummer.
