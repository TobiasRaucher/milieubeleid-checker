# Vergaderingen, stemmingen en toezeggingen (`activiteiten.py`)

Geldt naast `pipeline/CLAUDE.md` (sectoren, relevantiepoort, alleen wijzigingen).

## Procedurevergaderingen (sinds 27 nov 2026, `procedurevergaderingen()`)

- Procedurevergaderingen van alle commissies van de sectoren, in `activiteiten.json` met per agendapunt `besluiten` (teksten),
  `voorstel` (true bij een geplande vergadering: dan is het een voorstel) en `zaken`, plus `besluitenlijst` (`docId`, PDF).
  `link`: tweedekamer.nl-adres van het eerste stuk, voor een punt waarvan de brief niet op de site staat. Niet in `stukken`: daar hangt `ingediendBij()` moties aan.
- Algemene punten blijven altijd staan (sinds 15 dec 2026, Tobias; `algemeen_punt()`): punten zonder zaak, de commissie-regeling van werkzaamheden (aan de
  soort van de zaak) en wat past bij `procedurevergaderingen.algemenePunten` in `config.json` (begrotingsstukken van de commissie). Ze houden een vergadering zonder gevolgde zaak niet vast.
- K&GG (`procedurevergaderingen.allePunten` in `config.json`): alle punten. Bij de brede commissies (I&W, LVVN, VRO, FIN) alleen punten
  over een zaak die de checker volgt (stuk, commissieverzoek, motie of wet); zonder zulke punten valt de vergadering weg,
  behalve een komende (vandaag of later) van `procedurevergaderingen.komendAltijd` (LVVN, I&W, VRO; sinds 15 dec 2026: de agenda is vaak nog niet gepubliceerd).
- Genomen besluiten (geen voorstellen) staan ook bij het stuk: `besluiten` in `stukken.json` (`datum`, `activiteit`, `commissie`, `teksten`).
- Ze worden niet samengevat (`agent_docs/bijwerken.md`, stap 2).

## Stemmingen (`data/tk/stemmingen.json`, sinds 17 nov 2026)

- Uit de plenaire `Stemmingen`-activiteiten: `{zaaknummer: {datum, tijd, activiteit}}` (tijd: Nederlandse begintijd, als de Kamer die geeft); de eerstvolgende geplande stemming gaat voor.

## Toezeggingen (`data/tk/toezeggingen.json`)

Het toezeggingenregister van de Kamer, alleen bij gevolgde activiteiten plus de ministeries in
`toezeggingen.altijdMinisteries`. De site toont ze op `#toezeggingen` en in de samenvatting van de vergadering.

- `termijn` en `termijnTekst` (`termijn()` in `activiteiten.py`, 22 dec 2026): het register heeft geen termijn (`DatumNakoming` is de dag van nakomen), dus uit de tekst gelezen.
  Altijd de laatste redelijke dag ("voor de zomer" is 31 juli, "na de zomer" 30 september); vage woorden geven niets. Een nieuwe formulering is een regel in `TERMIJNEN`
  met een zin in `tests/pipelinetest.py`.
- `aan`: het Kamerlid aan wie het is toegezegd (`ToegezegdAan`), bij ongeveer de helft ingevuld.
- `datum` is de dag van invoeren in het register, soms weken na de vergadering; de site toont de dag van de vergadering.
