# MilieuRadar

Een neutraal, actueel overzicht van Nederlands milieubeleid in de Tweede Kamer: de agenda, wetsvoorstellen en hun fase, moties en amendementen met de stemming per fractie, Kamerbrieven, Kamervragen, rapporten, position papers en samenvattingen van debatten.

**Website:** https://tobiasraucher.github.io/milieubeleid-checker/

## Wat staat erop

- **Overzicht:** wat net binnenkwam en wat eraan komt.
- **Agenda:** vergaderingen, plenaire dinsdagen, inbrengtermijnen, de laatste dag van een consultatie en aangevraagde debatten, met filters op type, commissie en onderwerp.
- **Onderwerpen:** tien thema's met 38 onderwerpen eronder (Energie & klimaat, Industrie & circulaire economie, Mobiliteit & infrastructuur, Gebouwde omgeving, Landbouw, natuur & stikstof, Water & bodem, Lucht en gezondheid, Oceanen, Klimaatadaptatie, Sectoroverstijgend). Een onderwerp bundelt alles, uit alle dossiers.
- **Dossiers:** de officiële Kamerstukdossiers, elk met de stukken onder één Kamerstuknummer.
- **Documenten**, in vier groepen:
  - *Wetgevingsproces:* relevante wetten (met een eigen pagina per wet: elke tekst die hem noemt, met de zin zelf), open consultaties, wetsvoorstellen (met een eigen pagina per voorstel), amendementen, moties, AMvB's en regelingen;
  - *Vanuit het kabinet:* kabinetsplannen, begrotingen, Kamerbrieven (ook aan de Eerste Kamer), toezeggingen met hun termijn;
  - *Vanuit de Kamer:* Kamervragen, commissievragen, initiatiefnota's;
  - *Achtergrond en inbreng:* rapporten, position papers, rechtspraak, petities.
- **Hoe staan we ervoor?:** de uitstoot van Nederland tegenover de doelen.

Welke vergaderingen en stukken meetellen bepalen de sectoren in `pipeline/config.json` (commissies, Kamerstukdossiers en trefwoorden). Prioriteit: de wijziging van de Klimaatwet na de Klimaatzaak Bonaire.

## Hoe het werkt

| Onderdeel | Wie/wat | Bestanden |
|---|---|---|
| Vergaderingen, wetsvoorstellen, moties, amendementen, stemmingen, Kamerbrieven, Kamervragen, commissieverzoeken, toezeggingen, begrotingen, position papers, petities | Script, automatisch, zonder AI (Tweede Kamer open data, Debat Direct) | `pipeline/fetch_tk.py` → `data/tk/` |
| Transcripten van debatten, volledige tekst van Kamervragen en Kamerbrieven | Script, automatisch (Tweede Kamer open data, officielebekendmakingen.nl) | `pipeline/volledig.py`, `pipeline/woorden.js` → `data/tk/volledig/`, `data/tk/woorden/` |
| Eerste Kamer-stukken, Staatsblad, AMvB's | Script, automatisch (officielebekendmakingen.nl) | `pipeline/eerstekamer.py` → `data/tk/` |
| Ontwerpen van wetten, AMvB's en regelingen, internetconsultaties | Script, automatisch (Wetgevingskalender, internetconsultatie.nl) | `pipeline/kalender.py` → `data/tk/` |
| Woo-besluiten van ministeries | Script, automatisch, één keer per dag (open.overheid.nl) | `pipeline/woo.py` → `data/tk/woo.json` |
| Kamerleden met fracties en commissies | Script, automatisch, één keer per dag (Tweede Kamer open data, tweedekamer.nl) | `pipeline/kamerleden.py` → `data/tk/kamerleden.json` |
| Oordeel van de Raad van State | Script, automatisch (Kamerstukken, Staatscourant) | `pipeline/raadvanstate.py` → `data/tk/` |
| Onderwerpen | Trefwoordregels, geen handwerk per item | `data/tags.json`, `assets/tags.js` |
| Wat niet over milieubeleid gaat | Claude of Tobias, per item | `data/niet-relevant.json` |
| Rapporten bij Kamerbrieven, vaste documenten, EU-wetten | Claude, met bron | `data/rapporten.json`, `data/achtergrond.json` |
| Debatsamenvattingen (kort + gestructureerd) | Claude, op basis van transcripten van gehoord.de | `data/debatten.json` |
| Eigen mijlpalen (verwachtingen van het kabinet, met bron en citaat) | Claude | `data/agenda.json` |
| Website | Statische pagina, geen build-stap | `index.html`, `assets/` |

## Schema

Groen met een doorgetrokken lijn gaat automatisch; wit met een stippellijn gebeurt pas na een opdracht van Tobias.

```mermaid
flowchart TD
  subgraph AUTO["Automatisch, zonder AI"]
    CRON["cron-job.org: elk uur<br/>vangnet: GitHub-schema"] --> ACT["GitHub Action update.yml"]
    TK["Open data Tweede Kamer"] --> FETCH["fetch_tk.py"]
    DD["Debat Direct: plenaire dinsdagen en video"] --> FETCH
    OB["officielebekendmakingen.nl<br/>Eerste Kamer, Staatsblad, Staatscourant"] --> FETCH
    WGK["Wetgevingskalender en<br/>internetconsultatie.nl"] --> FETCH
    WOO["open.overheid.nl<br/>Woo-besluiten"] --> FETCH
    ACT --> FETCH
    FETCH --> TKDATA["data/tk/*.json"]
    TKDATA --> ICS["maak_ics.js: data/agenda.ics"]
    TKDATA --> NOS["noscript.js en versie.js:<br/>index.html"]
  end
  subgraph HAND["Na opdracht"]
    TOB["Tobias: werk de checker bij"] --> CL["Claude: leest en beoordeelt"]
    GEH["gehoord.de"] --> CL
    CL --> DEB["debatten.json, gehoord.json"]
    CL --> RAP["rapporten.json, toezeggingen.json"]
    CL --> AG["agenda.json, achtergrond.json"]
    CL --> TAG["tags.json, niet-relevant.json"]
    CFG["config.json: wat telt als milieubeleid"]
  end
  TKDATA -. "nieuwe debatten, brieven, bijlagen" .-> CL
  CFG -. "selectie" .-> FETCH
  TAG -. "niet relevant: weg van de site" .-> FETCH
  MAIN["main: GitHub Pages"]
  TKDATA --> MAIN
  ICS --> MAIN
  NOS --> MAIN
  DEB --> MAIN
  RAP --> MAIN
  AG --> MAIN
  TAG --> MAIN
  MAIN --> SITE["MilieuRadar in de browser"]
  CBS["CBS open data: uitstoot"] --> SITE
  PBL["PBL en RIVM: ramingen, in milieu.js"] --> SITE
  TKDATA --> CTRL["controle.yml, elke werkdag:<br/>alarm en openstaand werk"]
  CTRL --> ISS["GitHub-issue, label controle"]
  ISS -.-> TOB
  classDef auto fill:#1f4d3a,stroke:#000,color:#fff
  classDef hand fill:#fff,stroke:#000,color:#000,stroke-dasharray:5 4
  class CRON,ACT,TK,DD,OB,FETCH,TKDATA,ICS,NOS,MAIN,SITE,CBS,PBL,CTRL,ISS auto
  class TOB,CL,GEH,DEB,RAP,AG,TAG,CFG hand
```

## Bijwerken

- **Kamerdata (gratis, geen AI):** GitHub → tabblad *Actions* → *Data bijwerken (Tweede Kamer open data)* → *Run workflow*. De Action draait op werkdagen elk uur van 8 tot 19 (cron-job.org), met als vangnet het GitHub-schema van 05:17 en 17:17 UTC (`schedule` in `.github/workflows/update.yml`).
- **Samenvattingen en mijlpalen:** vraag Claude in het project "Checker Dutch Government Environmental Policy": *"Werk de checker bij"*. Claude haalt de nieuwste data op, vat nieuwe debatten samen en pusht naar deze repo. De werkwijze staat in `agent_docs/bijwerken.md`.

## Selectie en onderwerpen aanpassen

- **Te veel of te weinig op de site:** pas de sector aan in `pipeline/config.json` (`commissies`, `kamerstukdossiers`, `zoektermen`, `trefwoorden`). Nooit de bestanden in `data/tk/` zelf: die worden elk uur overschreven.
- **Een los item hoort er niet bij:** zet zijn sleutel in `data/niet-relevant.json`; de volgende run laat het weg.
- **Een onderwerp ontbreekt of klopt niet:** pas het trefwoord aan in `data/tags.json` en draai `node tests/regelstest.js`.

Alle commando's en tests staan in `CLAUDE.md`.

## Kanttekeningen

- Transcripten van gehoord.de zijn automatisch en niet door mensen gecorrigeerd. Samenvattingen zijn een hulpmiddel, geen officiële bron: citeer de Handelingen.
- Uitslagen en stemmen komen rechtstreeks uit de open data van de Tweede Kamer.
- De Eerste Kamer heeft geen eigen open data zoals de Tweede Kamer; haar stukken en het Staatsblad komen van officielebekendmakingen.nl.
- Onderwerpen worden toegekend op trefwoorden in titels; een item kan dus een onderwerp missen of er een te veel hebben.

## Bronnen en rechten

| Bron | Gebruik | Voorwaarden |
|---|---|---|
| [Tweede Kamer open data](https://opendata.tweedekamer.nl) | Bijna alle Kamerdata | CC0, tenzij anders vermeld (portretfoto's van Kamerleden CC BY-NC; die gebruiken we niet) |
| Debat Direct | Agenda van de plenaire dinsdagen, links naar de opname | Geen voorwaarden gevonden; geen officiële API |
| [officielebekendmakingen.nl](https://www.officielebekendmakingen.nl) (SRU) | Tekst van Kamervragen en Kamerbrieven, Eerste Kamer, Staatsblad, AMvB's, adviezen van de Raad van State over AMvB's | Webdienst voor hergebruik; wetten en besluiten zonder auteursrecht (Auteurswet art. 11) |
| [Wetgevingskalender](https://wetgevingskalender.overheid.nl) (SRU) | Ontwerpen van wetten en AMvB's, consultatiedata | CC0 |
| [internetconsultatie.nl](https://www.internetconsultatie.nl) (RSS-feed en `/rest/openconsultaties/`) | Open consultaties, met begin- en einddatum | Alleen die twee adressen; `robots.txt` sluit de rest van de site uit voor scripts |
| [open.overheid.nl](https://open.overheid.nl) | Titels, omschrijvingen en links van Woo-besluiten | `robots.txt` sluit scripts uit; toestemming wordt gevraagd (dec 2026). De documenten zelf worden niet gekopieerd |
| [CBS](https://www.cbs.nl/nl-nl/over-ons/website/copyright) | Uitstoot | CC BY 4.0, bronvermelding |
| [PBL](https://www.pbl.nl/over-het-pbl/copyright) | KEV en ERL | CC BY 4.0, bronvermelding |
| [RIVM](https://www.rivm.nl/disclaimer-copyright) | Doelbereik | Hergebruik met naam, titel en jaar |
| [gehoord.de](https://gehoord.de) | Transcripten voor samenvattingen, links om terug te kijken | Geen licentie; openbaar volgens de site; geen officieel verslag |
| tweedekamer.nl, wetten.overheid.nl, rijksfinancien.nl, EUR-Lex | Alleen links | |

- Position papers, petities en bijlagen van derden (bijvoorbeeld rapporten van adviesbureaus) vallen niet onder CC0: de rechten liggen bij de makers. De site kopieert ze niet, maar toont ze vanaf de server van de Kamer.
- Bibliotheken in `assets/vendor/`: MiniSearch (MIT), pdf.js en docx-preview (Apache 2.0), JSZip (MIT of GPLv3); de licentieregels staan in de bestanden.
- Lettertypes DM Sans, DM Mono en Carlito (SIL Open Font License) komen van Google Fonts.
- Voor de eigen code en samenvattingen van deze repository is (nog) geen licentie gekozen.
