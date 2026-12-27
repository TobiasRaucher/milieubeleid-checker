# Wetsvoorstellen, moties en amendementen (`zaken.py`)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## Wetsvoorstellen, moties en amendementen (sinds 13 nov 2026)

- **Wetsvoorstellen** vanaf 2019 (`wetgeving.startdatum`; de Klimaatwet uit 2016 via zijn dossier) komen erin als:
  het Kamerstuk in een sector of in `wetgeving.insluiten` staat, K&GG voortouw heeft (`altijdVoortouw`),
  of een sector-trefwoord in de (citeer)titel staat.
- `wetgeving.uitsluiten` houdt Kamerstukken (met hun moties en amendementen) eruit die wel een trefwoord hebben
  maar geen milieubeleid zijn (vuurwerk, energietoeslag, volkshuisvesting).
- **Moties en amendementen** alleen uit de huidige Kamerperiode (`startdatum`), als ze:
  - uit een vast dossier komen; of
  - een sector-trefwoord in het onderwerp hebben (namen van indieners tellen niet; `Sectoren.schoon()` in `selectie.py`); of
  - bij een gevolgd wetsvoorstel horen; of
  - (sinds 17 nov 2026) zijn ingediend tijdens een gevolgde vergadering (commissiedebat, wetgevingsoverleg, notaoverleg
    of tweeminutendebat; `motiesViaVergadering` in `config.json`), ook zonder trefwoord (bv. "1 mol per hectare" bij het
    wetgevingsoverleg Fonds voor stikstof, landbouw en natuur). Brede plenaire debatten, begrotingen en dierenwelzijn
    tellen hiervoor niet. Toegevoegd na vergelijking met de Greenpeace-nieuwsbrief "In de wandelgangen".
- Zoektermen kijken alleen naar het onderwerp: de Titel van een motie is de titel van het dossier.
- Brede dossiers (`"breed": true` bij een kamerstukdossier, `stukken.bredeDossiers`; nu 21501-33, Raad VTE met ook telecom)
  tellen alleen samen met een trefwoord.
- Een wetsvoorstel zonder trefwoord volgen: Kamerstuknummer in `wetgeving.insluiten`; onterecht: in `wetgeving.uitsluiten`.

## Debatten, vervangen moties en amendementen (`zaken.json`, sinds 19 nov 2026)

- `debatten` bij elk wetsvoorstel (`wet_debatten()`): plenaire debatten, wetgevings- en notaoverleggen met die zaak op de
  agenda, alle datums en commissies (`Nummer`, `Soort`, `Datum`, `Status`, `tkLink`). Voor de fase op Wetgeving; `activiteiten.json`
  heeft alleen de huidige Kamerperiode en de gevolgde commissies.
- `vervolg` bij elke aangenomen motie (`vervolg()`, `kies_vervolg()`, 22 dec 2026): de Kamerbrieven die de Kamer aan de motie koppelt (`GerelateerdVanuit`), van na de dag van de
  stemming, zonder appreciaties. `[]` is: geen brief. Elke dag opnieuw gevraagd, 15 moties per verzoek (20 geeft HTTP 400). Steekproef: van 104 moties zonder brief werden er 8 toch ergens genoemd.
- `ingediendBij` bij elke motie (`ingediend_bij()`, sinds 2 dec 2026): het debat waarbij de Kamer zelf de motie heeft
  ingediend, alleen uit agendapunten "Moties ingediend ..." (niet "Opnieuw aanhouden moties" of "Ingetrokken amendement"), in de vorm van
  een activiteit (`Nummer`, `Soort`, `Onderwerp`, `Datum`, `tkLink`); een gewijzigde motie heeft alleen een agendapunt bij Stemmingen,
  dan het debat van de motie die ze vervangt (`vervangt`, `origineel_debat()`: eerst onze zaken, anders bij de Kamer),
  en lukt dat niet `{tekst}`; zonder koppeling `null`. Amendementen niet: die hebben zo'n agendapunt niet (6 van 250, en dan het verkeerde). Het staat ook voor debatten die niet in
  `activiteiten.json` staan (bv. een wetgevingsoverleg over een begroting). Wat al bekend was, blijft staan; zaken van de laatste
  14 dagen (zonder koppeling 90 dagen) worden opnieuw gevraagd, omdat de Kamer de koppeling soms later legt. `ingediendBij()` in `regels.js` gaat hierop
  vóór de datumregel; met alleen `{tekst}` gebruikt de site de datumregel niet (die ziet alle begrotingen als dossier 37020).
- Gewijzigde versies: de Kamer koppelt een gewijzigde motie of een gewijzigd amendement zelf aan de versie die het vervangt (`VervangenVanuit`). Dat zaaknummer staat in `vervangt`; de titel
  ("t.v.v. 37020-XIV-83") telt niet, want die is niet altijd volledig. De site leest alleen `vervangt` (`versies()` in kern.js, `koppeling()` en `ingediendBij()` in regels.js).
  - `breed_zoeken()` volgt ook elke versie die een gevolgde motie of een gevolgd amendement vervangt, zonder trefwoord of gevolgde vergadering, met de sectoren van het origineel. Anders blijft de oude open staan.
  - Uitslag `vervangen` (`markeer_vervangen()`): de oude versie, als die nog geen uitslag had of was aangehouden. Daar wordt niet meer over gestemd.
  - Staat de oude in `data/niet-relevant.json`, dan gaat de nieuwe ook weg (`relevantiepoort()`).

## Kamerstukken per wetsvoorstel (`data/tk/wetstukken.json`, sinds 19 nov 2026)

`{Kamerstuknummer: [stukken op volgnummer]}` voor elk gevolgd wetsvoorstel (`wetstukken()`, tien Kamerstukken per query):
koninklijke boodschap, voorstel van wet, memorie van toelichting, advies Raad van State, verslag, nota's, brieven. Met
`docId`/`bestand` voor de documentweergave en `link` naar tweedekamer.nl. Moties en amendementen niet (die staan in `zaken.json`).
