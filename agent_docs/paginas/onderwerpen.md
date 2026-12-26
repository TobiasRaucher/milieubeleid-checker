# Onderwerpen, themapagina's en Dossiers

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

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

## Dossiers (`dossiers.js`, sinds 15 dec 2026)

- `MRTags.dossiers(data)` (in de site `S.regels.dossiers()`): elk Kamerstukdossier van een zaak of stuk, per nummer met toevoeging (`dossierNr()`; de Eerste
  Kamer schrijft `37020 XIV`, dat wordt `37020-XIV`). Een toevoeging is een eigen dossier. De titel van de Tweede Kamer gaat voor; alleen een begroting wordt ingekort (`dossierTitel()`).
- `#dossiers`: alle dossiers behalve die van een wetsvoorstel (`wet: true`); `#dossiers/<nummer>` van een wetsvoorstel gaat naar `#wetgeving/<nummer>`.
- `#dossiers/<nummer>` opent de Tijdlijn (sinds 22 dec 2026, zie "Onderwerpen"): wat het nummer noemt, met de vergaderingen die het op de agenda hadden (`dossierOpAgenda()`).
- `#dossiers/<nummer>?type=<param>`: de bestaande tabellen (`ONDERDELEN`; een themapagina heeft `THEMADELEN`: de groepen en pagina's van het menu Documenten, `?type=<param>`), beperkt tot het dossier. Bestanden is precies de som van die tabellen (`tests/regelstest.js`).
- De onderwerpen van een dossier komen uit zijn titel en nummer (`TH.dossier`), niet uit zijn bestanden.
- `dossierRegel(d)` (kern.js) linkt een Kamerstuk in een uitgeklapte rij naar het dossier of het wetsvoorstel.
- De bron is officielebekendmakingen.nl: tweedekamer.nl heeft geen pagina per dossier.
