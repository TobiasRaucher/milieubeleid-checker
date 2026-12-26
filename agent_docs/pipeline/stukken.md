# Kamerbrieven, Kamervragen, bijlagen, commissieverzoeken en begrotingen (`stukken.py`)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## Stukken (`data/tk/stukken.json`, `stukken.py`)

- Kamerbrieven, Kamervragen (soort `Schriftelijke vragen`, met `indieners` en de ministeries waaraan ze gericht zijn) en
  antwoorden die bij een sector horen (KGG altijd).
- Feitelijke vragen met antwoorden (sinds 7 dec 2026, soort `Verslag houdende een lijst van vragen en antwoorden`, bv. over een
  suppletoire begroting): met dezelfde selectie als brieven. Sinds 11 dec 2026 ook `Verslag van een schriftelijk overleg`. Beide staan op de site
  op Vragen en antwoorden (`#vragen`, `isVerslag()` in `regels.js`), label "Feitelijke vragen" of "Schriftelijk overleg"; Kamerbrieven zijn alleen brieven van het kabinet.
- Uitstel (sinds 24 nov 2026): documenten `Mededeling (uitstel antwoord)` komen op zaaknummer in `uitstel` bij de vraag (`uitstellen()`), niet als los stuk.
- Elk stuk heeft een `zaak`; een vraag en haar antwoord delen die en komen er altijd samen in.
- Te ruim of te krap: `stukDossiers`/`trefwoorden` of `stukken.uitsluiten` in `config.json`.
- Brieven die met "Uitstel" beginnen blijven weg, met hun bijlagen (Tobias, 24 nov 2026; vraag over 2026D60266).
- Bijlagen (sinds 17 nov 2026): uit `BijlageDocument` (beslisnota, rapporten, juridische analyses) in `bijlagen`
  (`id`, `titel`, `bestand` PDF/DOCX, `link` naar tweedekamer.nl/downloads).
- Rapporten (sinds 20 nov 2026): een bijlage waarvan de titel past bij `rapporten.titel` in `config.json` en niet bij
  `rapporten.uitsluiten` krijgt `rapport: true` en staat in `bijlagen` na de beslisnota's (die staan altijd bovenaan). Claude beoordeelt die kandidaten in
  `data/rapporten.json` (`agent_docs/rapporten.md`). Sinds 24 nov 2026 leest `rapporten_uit_inhoud()` ook de eerste vier
  pagina's van de andere pdf-bijlagen (`rapporten.inhoud`); elke pdf één keer, het resultaat staat in
  `data/tk/rapportcheck.json` (na een wijziging van `inhoud` of `minPaginas` alles opnieuw, circa 6 minuten).
  Niet herkend: scans zonder tekst en Word-bestanden. Te ruim of te krap: de patronen in `config.json`.
- Voor de documentweergave zet `fetch_tk.py` `docId` en `bestand` (PDF, DOCX) bij moties, amendementen, stukken en
  bijlagen, en `volgnummer` bij moties en amendementen.

## Commissieverzoeken (`data/tk/verzoeken.json`, sinds 24 nov 2026)

- Brieven van Kamercommissies aan bewindspersonen met een verzoek (`commissieverzoeken()`): trefwoord van een sector of gericht aan een ministerie in
  `altijdMinisteries`, en `verzoeken` in `config.json` (insluiten, uitsluiten). Een rij per zaak. Test: `python3 tests/verzoektest.py`.
- `antwoorden`: Kamerbrieven die de Kamer aan de zaak koppelt (`GerelateerdNaar`, `GerelateerdVanuit`), zelfde dag of later, geen uitstelbericht.
  De koppeling mist antwoorden (Greenpeace over Bonaire, 22 mei 2026, beantwoord 24 juli).

## Begrotingen (`data/tk/begrotingen.json`)

Miljoenennota, de begrotingen van de twee nieuwste jaren en het laatste jaarverslag per hoofdstuk in
`begrotingen.hoofdstukken` (nu XXIII KGG, M KEF, XIII EZK, XIV LVVN, XII IenW, A Mobiliteitsfonds, J Deltafonds,
XXII VRO, VII BZK), plus Belastingplan, Voorjaars- en Najaarsnota en het Financieel Jaarverslag van het Rijk.
Elk met het hoofddocument (memorie van toelichting of jaarverslag) met `zaak`, `docId` en `bestand`.
