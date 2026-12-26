# Position papers, initiatiefnota's, verslagen, AMvB's, petities, dinsdagen en video (`documenten.py`)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## Position papers (`data/tk/positionpapers.json`, sinds 12 dec 2026)

- Documenten van soort `Position paper` vanaf de startdatum (`position_papers()`), alleen als ze bij een gevolgde activiteit horen: `pp_koppel()` leest organisatie en datum uit de titel ("Position paper HTM t.b.v. rondetafelgesprek X d.d. 11 maart 2026") en kiest het rondetafelgesprek, de hoorzitting of briefing op die dag met de meeste woorden gemeen (één kandidaat telt altijd). Velden: `id`, `docId`, `bestand`, `datum`, `organisatie` en `persoon` (`pp_afzender()`: "J. Jansen (TNO)" is TNO met J. Jansen; voorletters zonder organisatie is alleen een persoon), `onderwerp`, `zaak`, `activiteit`, `link`.

## Initiatiefnota's (`data/tk/initiatiefnotas.json`, sinds 12 dec 2026)

- Zaken van soort `Initiatiefnota` vanaf de startdatum (`initiatiefnotas()`, stap 14), met dezelfde selectie als stukken: een sector via het dossier of een trefwoord in het onderwerp. Zonder treffers wordt het bestand niet geschreven (de site leest dan `[]`; het zijn er circa 14 per jaar, de meeste niet over milieu).
- Velden: `id` (zaaknummer), `datum` (GestartOp), `onderwerp`, `indieners` (Indiener voor Medeindiener; `naam`, `fractie`), `kamerstuk`, `dossiers`, `sectoren`, `document` (`id`, `docId`, `bestand`, `datum`; het document van soort Initiatiefnota) of null, `activiteiten` (nummers van gevolgde activiteiten met een stuk bij dezelfde zaak op de agenda, oudste eerst), `link`.
- Gecontroleerd op 23 dec 2026 met de echte data: de vraag en de velden kloppen. Sinds de startdatum (12 nov 2025) zijn er 14 initiatiefnota's, geen over milieu, dus de pagina is terecht leeg; vanaf 2020 kiest dezelfde selectie er 9 van de 112 (de laatste: Kröger over een isolatie-offensief, 14 apr 2025). Test offline: `tests/pipelinetest.py`.

## Verslagen (`data/tk/verslagen.json`, sinds 12 dec 2026)

- Documenten van soort `Verslag van een commissiedebat`, `... wetgevingsoverleg` en `... notaoverleg` (`verslagen()`), gekoppeld door `verslag_koppel()` aan de gevolgde activiteit van dezelfde soort op de dag uit "gehouden op ..."; zijn er twee, dan telt het onderwerp (minstens twee woorden gemeen). Een herdruk vervangt het eerdere verslag van dezelfde activiteit. Velden: `id`, `docId`, `bestand`, `datum` (publicatie), `gehouden`, `onderwerp`, `zaak`, `activiteit`, `link`.

## AMvB's (`data/tk/amvbs.json`, stap 15, sinds 12 dec 2026)

- `amvbs()`: Staatsblad via `sru()` (`w.publicatienaam==Staatsblad AND dt.date>=<startdatum>`), alleen titels die met "Besluit van" beginnen (geen wetten of koninklijke besluiten) en met een sectortrefwoord in de titel. Velden: `id` (bv. `stb-2026-401`), `datum`, `titel`, `onderwerp` en `besluit` (`amvb_delen()`: wat na "houdende" of "tot" komt, zonder KetenID; de eerste gewijzigde Besluit-naam), `sectoren`, `link`.

## Petities (`data/tk/petities.json`, stap 16, sinds 12 dec 2026)

- `petities()`: activiteiten van soort `Petitie` vanaf de startdatum, binnen als het onderwerp een sectortrefwoord heeft of de voortouwcommissie wordt gevolgd. `petitie_delen()` haalt titel en organisatie uit het onderwerp ("Petitie WISE inzake X", "Petitie 'X' door Y", "namens de Y"); zonder organisatie is die `null`. Velden: `id` (activiteitnummer), `datum`, `titel`, `organisatie`, `onderwerp`, `commissie`, `status`, `link`.

## Dinsdagen in de plenaire zaal (`data/tk/plenair.json`, stap 17, sinds 15 dec 2026)

- `plenaire_dinsdagen()`: per dinsdag vragenuur, stemmingen en regeling van werkzaamheden met tijd, aantal en (regeling) punten. Soms twee rondes stemmingen op een dag.
- `video` is het exacte adres op Debat Direct (`debatdirect()`, `kies_video()`); een adres met alleen de datum geeft daar "Debat niet gevonden". De bron heeft geen
  CORS-header, dus alleen de pipeline kan hem lezen. Lukt dat niet, dan gaat de run door en blijft de vorige video staan.
- NPLV (Nationaal Programma Leefbaarheid en Veiligheid) hoort bij `ruimte-mobiliteit` (Tobias, 15 dec 2026).

## Video (`video` in `activiteiten.json`, sinds 22 dec 2026, `videos()` in `documenten.py`)

Het adres op Debat Direct bij elke openbare vergadering tot en met vandaag: zelfde zaal, dan de meeste woorden van het onderwerp gemeen, dan de begintijd (`kies_debat()`). In de plenaire zaal nooit alleen op tijd: daar
delen debatten een tijdvak. `null` is: niet gevonden. De laatste week wordt elke run opnieuw gevraagd.
