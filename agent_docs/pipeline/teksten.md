# Teksten (`teksten.py`, `volledig.py`, `wetteksten.js`)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## Teksten (`data/tk/teksten.json`, `teksten.py`)

- Bron: de XML van officielebekendmakingen.nl (`kst-<dossier>[-<toevoeging>]-<volgnummer>`; "Officiële tekst").
  Zolang die er niet is: het pdf- of Word-bestand van de Kamer (`bron: "pdf"`; op de site zonder bronregel), alleen als de opbouw
  herkenbaar is, anders geen tekst.
- Incrementeel: officiële teksten blijven staan, voorlopige worden elke run opnieuw geprobeerd.

## Volledige teksten en transcripten (`data/tk/volledig/`, `transcripten.json`, `woorden/`, sinds 22 dec 2026, `volledig.py`)

- Een bestand per stuk (D-nummer) of debat (activiteitnummer) in `volledig/`; de site laadt het pas bij openen. Wat niet meer op de site staat gaat weg (`ruim_op()`, alleen na een run zonder fouten).
- Debatten (`debatten()`): het verslag van de Dienst Verslag en Redactie (OData `Verslag`, XML). Elke `activiteit` daarin noemt het activiteitnummer (`parlisid`), dus koppelen is exact; een plenaire dag is
  één verslag. Van elke vergadering telt de nieuwste versie die geen `Casco` is; elke versie wordt één keer gelezen (`gelezen`). Bestaat voor commissiedebatten, wetgevings- en notaoverleggen en plenaire
  debatten, niet voor gesprekken en briefings. Eerst `Ongecorrigeerd`, na ongeveer twee weken `Gecorrigeerd`. Na een wijziging van `beurten()`: `transcripten.json` weggooien.
- Kamervragen, antwoorden, Kamerbrieven, schriftelijk overleg (`stukken()`): de XML van officielebekendmakingen.nl, op `publicatie` (het nummer dat de Kamer noemt) of anders het zaak- of Kamerstuknummer.
  Vragen verschijnen na een paar dagen, antwoorden en brieven na twee tot vijf weken; tot dan is er geen tekst (geen terugval op de pdf). Wat ontbreekt wordt een keer per dag geprobeerd.
  In een antwoord staan de vragen ook: een beantwoorde vraag heeft geen eigen bestand. Een stuk met tekst heeft `volledig: true` in `stukken.json`.
- `node pipeline/woorden.js` maakt daarna de woorden voor het zoeken (`agent_docs/zoekfunctie.md`).

## Welke teksten welke wet noemen (`data/tk/wetteksten/<id>.json`, sinds 23 dec 2026, `wetteksten.js`)

- `node pipeline/wetteksten.js` (vijf seconden, geen netwerk) zoekt de relevante wetten (`data/achtergrond.json`, groep `wet`: titel, `alias`, `afkorting`) in titels, `teksten.json` en `volledig/`,
  en bewaart de zin zelf (hoogstens 320 tekens), met spreker en fractie bij een debat. Eén bestand per wet; de site laadt het pas op de pagina van die wet.
- `wetZoeker()` in `assets/regels.js` herkent een wet: hele namen, de langste eerst (Drinkwaterwet is geen Waterwet), afkortingen precies zo geschreven, niet "Europese klimaatwet". Een wet te weinig gevonden: `alias` of `afkorting` erbij.
- Niet doorzocht: bijlagen, memories van toelichting en teksten van vóór november 2025 (daarvan alleen de titel).
