# Pipeline: welke data erin komt

Geldt naast de root `CLAUDE.md`. Selectie aanpassen gebeurt in `config.json`, nooit in `data/tk/`.

## Sectoren (`config.json`, `sectoren`)

- Zeven sectoren: `klimaat-energie`, `water-adaptatie`, `natuur-stikstof-landbouw`, `circulair-vervuiling`, `ruimte-mobiliteit`, `financien`, `europa`.
- `europa` (sinds 7 dec 2026): alleen activiteiten van de commissie EU met Eurocommissaris Hoekstra en de Raad Algemene Zaken (deregulering, sinds 15 dec 2026); EU-wetten staan op een eigen pagina (`europa.py`).
  Sectoren bepalen wat de pipeline ophaalt; de site gebruikt thema's (zie `agent_docs/paginas/onderwerpen.md`).
- Per sector:

| Sleutel | Waarvoor |
|---|---|
| `commissies` | Activiteiten |
| `activiteitTrefwoorden` | Alleen activiteiten met zo'n woord in het onderwerp (nodig voor brede commissies als I&W en LVVN) |
| `kamerstukdossiers`, `zoektermen` | Moties en wetgeving |
| `stukDossiers`, `trefwoorden` | Stukken van ministeries |

- `financien` (sinds 24 nov 2026): milieu en energieprijzen bij Financiën (exportkrediet, TenneT, CSRD, CBAM, overwinsten,
  brandstofprijs en -accijns), de debatten Belastingplan, Fiscaliteit en Staatsdeelnemingen, en de wetten 36678, 36812 en 37022
  (`wetgeving.insluiten`, met al hun moties en amendementen, ook box 3). Zet amendementen op het Belastingplan zonder
  milieu niet in `data/niet-relevant.json`: dan haalt de relevantiepoort ze weg.
- Sinds 15 dec 2026 erbij na vergelijking met de weekagenda van de G11 (MIRT, bereikbaarheid, slacht, Raad Algemene Zaken, BZK regeldruk,
  Defensie Industrie/Noordzee): trefwoorden bij `ruimte-mobiliteit`, `natuur-stikstof-landbouw` en `europa`, en de commissies BiZa (Binnenlandse Zaken; afkorting in de Kamerdata, niet BZK) en DEF bij
  `ruimte-mobiliteit`. Die commissies halen alleen activiteiten met een trefwoord binnen, maar ook petities (`petities()`) en procedurevergaderingen met een gevolgde zaak.
- Inbrengtermijnen bij wetsvoorstellen (sinds 15 dec 2026, `inbreng_bij_wetten()`, na stap 4): de Inbreng-activiteiten van elke commissie met een
  agendapunt over een gevolgd wetsvoorstel komen er ook in (anders ontbreekt de inbreng bij een niet-gevolgde commissie, bv. BZK), met de sectoren van de wet.
- Soorten activiteiten: `ACTIVITEIT_SOORTEN` in `activiteiten.py`, inclusief inbrengtermijnen
  (Inbreng schriftelijk overleg, Inbreng verslag, Inbreng feitelijke vragen).
- Een stuk bij een agendapunt (`_stuk()`) heeft `zaak` en `document` (sinds 2 dec 2026): de Agenda vindt er de motie of de brief op de site mee.
- De link naar een activiteit op tweedekamer.nl komt overal uit `tk_link()`.
- Elke activiteit krijgt `ministeries`: de ministeries van de bewindspersonen en van de stukken op de agenda
  (`ministerie_uit_functie()`: "minister van X" wordt X, de minister-president Algemene Zaken, wie geen bewindspersoon is niets;
  "minister voor X" is een portefeuille en wordt het ministerie uit `portefeuilles` in `config.json`).
  De site leest dit veld (filter Ministerie op Agenda).
- Mislukt een stap (`uitvoer.py`), dan gaat de run verder met wat de vorige run voor die stap had, en staat de fout in `fouten` van `meta.json`.
  Een nieuwe stap gaat door `stap(naam, fn, …, vorig=…)` of `bewaar()`; `tests/pipelinetest.py` laat elke stap een keer mislukken. Wat de Kamer intussen
  introk, verdwijnt bij de eerstvolgende run zonder fout. `meta.json` telt wat na de run in de bestanden staat (`schrijf()` geeft dat aantal).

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

## Relevantiepoort

Wat in `data/niet-relevant.json` staat (met de hand beoordeeld) is geen milieubeleid.
`fetch_tk.py` haalt het uit `zaken.json` en `stukken.json` (een vraag en haar antwoord samen); het aantal staat in
`meta.json` onder `uitgesloten`.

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

## Volledige teksten en transcripten (`data/tk/volledig/`, `transcripten.json`, `woorden/`, sinds 22 dec 2026, `volledig.py`)

- Een bestand per stuk (D-nummer) of debat (activiteitnummer) in `volledig/`; de site laadt het pas bij openen. Wat niet meer op de site staat gaat weg (`ruim_op()`, alleen na een run zonder fouten).
- Debatten (`debatten()`): het verslag van de Dienst Verslag en Redactie (OData `Verslag`, XML). Elke `activiteit` daarin noemt het activiteitnummer (`parlisid`), dus koppelen is exact; een plenaire dag is
  één verslag. Van elke vergadering telt de nieuwste versie die geen `Casco` is; elke versie wordt één keer gelezen (`gelezen`). Bestaat voor commissiedebatten, wetgevings- en notaoverleggen en plenaire
  debatten, niet voor gesprekken en briefings. Eerst `Ongecorrigeerd`, na ongeveer twee weken `Gecorrigeerd`. Na een wijziging van `beurten()`: `transcripten.json` weggooien.
- Kamervragen, antwoorden, Kamerbrieven, schriftelijk overleg (`stukken()`): de XML van officielebekendmakingen.nl, op `publicatie` (het nummer dat de Kamer noemt) of anders het zaak- of Kamerstuknummer.
  Vragen verschijnen na een paar dagen, antwoorden en brieven na twee tot vijf weken; tot dan is er geen tekst (geen terugval op de pdf). Wat ontbreekt wordt een keer per dag geprobeerd.
  In een antwoord staan de vragen ook: een beantwoorde vraag heeft geen eigen bestand. Een stuk met tekst heeft `volledig: true` in `stukken.json`.
- `node pipeline/woorden.js` maakt daarna de woorden voor het zoeken (`agent_docs/zoekfunctie.md`).

## Video (`video` in `activiteiten.json`, sinds 22 dec 2026, `videos()` in `documenten.py`)

Het adres op Debat Direct bij elke openbare vergadering tot en met vandaag: zelfde zaal, dan de meeste woorden van het onderwerp gemeen, dan de begintijd (`kies_debat()`). In de plenaire zaal nooit alleen op tijd: daar
delen debatten een tijdvak. `null` is: niet gevonden. De laatste week wordt elke run opnieuw gevraagd.

## Alleen wijzigingen (sinds 22 dec 2026, `wijzigingen()` in `bron.py`)

De eerste goede run van de dag (`volledigOp` in `meta.json`) haalt alles op. De andere vragen voor de stukken, de commissieverzoeken, de toezeggingen en alle moties en amendementen alleen wat er sinds de vorige run is
gewijzigd (`ApiGewijzigdOp`), plus de laatste week. De vorige antwoorden staan in `.cache/odata` (niet in git; in de Action een cache). `vervolg()` en de ontbrekende volledige teksten gaan ook maar een keer per dag.
Een koppeling die de Kamer later legt bij een ouder stuk, komt daardoor uiterlijk de volgende ochtend.

## Teksten (`data/tk/teksten.json`, `teksten.py`)

- Bron: de XML van officielebekendmakingen.nl (`kst-<dossier>[-<toevoeging>]-<volgnummer>`; "Officiële tekst").
  Zolang die er niet is: het pdf- of Word-bestand van de Kamer (`bron: "pdf"`; op de site zonder bronregel), alleen als de opbouw
  herkenbaar is, anders geen tekst.
- Incrementeel: officiële teksten blijven staan, voorlopige worden elke run opnieuw geprobeerd.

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

## Debatten en vervangen amendementen (`zaken.json`, sinds 19 nov 2026)

- `debatten` bij elk wetsvoorstel (`wet_debatten()`): plenaire debatten, wetgevings- en notaoverleggen met die zaak op de
  agenda, alle datums en commissies (`Nummer`, `Soort`, `Datum`, `Status`, `tkLink`). Voor de fase op Wetgeving; `activiteiten.json`
  heeft alleen de huidige Kamerperiode en de gevolgde commissies.
- `vervolg` bij elke aangenomen motie (`vervolg()`, `kies_vervolg()`, 22 dec 2026): de Kamerbrieven die de Kamer aan de motie koppelt (`GerelateerdVanuit`), van na de dag van de
  stemming, zonder appreciaties. `[]` is: geen brief. Elke dag opnieuw gevraagd, 15 moties per verzoek (20 geeft HTTP 400). Steekproef: van 104 moties zonder brief werden er 8 toch ergens genoemd.
- `ingediendBij` bij elke motie (`ingediend_bij()`, sinds 2 dec 2026): het debat waarbij de Kamer zelf de motie heeft
  ingediend, alleen uit agendapunten "Moties ingediend ..." (niet "Opnieuw aanhouden moties" of "Ingetrokken amendement"), in de vorm van
  een activiteit (`Nummer`, `Soort`, `Onderwerp`, `Datum`, `tkLink`); een gewijzigde motie heeft alleen een agendapunt bij Stemmingen,
  dan het debat van de motie die ze vervangt ("t.v.v. 37020-XIV-83", `origineel_debat()`, sinds 3 dec 2026: eerst onze zaken, anders bij de Kamer),
  en lukt dat niet `{tekst}`; zonder koppeling `null`. Amendementen niet: die hebben zo'n agendapunt niet (6 van 250, en dan het verkeerde). Het staat ook voor debatten die niet in
  `activiteiten.json` staan (bv. een wetgevingsoverleg over een begroting). Wat al bekend was, blijft staan; zaken van de laatste
  14 dagen (zonder koppeling 90 dagen) worden opnieuw gevraagd, omdat de Kamer de koppeling soms later legt. `ingediendBij()` in `regels.js` gaat hierop
  vóór de datumregel; met alleen `{tekst}` gebruikt de site de datumregel niet (die ziet alle begrotingen als dossier 37020).
- Uitslag `vervangen` (`markeer_vervangen()`): een amendement zonder uitslag waarvoor een later amendement "ter vervanging van
  nr. X" in hetzelfde Kamerstuk (met toevoeging: alle begrotingen zijn 37020) is ingediend. Daar wordt niet meer over gestemd.
  Het nieuwe amendement krijgt `vervangt` (zaaknummer van het oude, sinds 17 dec 2026); de site leest alleen dat veld (`versies()` in kern.js,
  `koppeling()` in regels.js) en kent de regel zelf niet.

## Kamerstukken per wetsvoorstel (`data/tk/wetstukken.json`, sinds 19 nov 2026)

`{Kamerstuknummer: [stukken op volgnummer]}` voor elk gevolgd wetsvoorstel (`wetstukken()`, tien Kamerstukken per query):
koninklijke boodschap, voorstel van wet, memorie van toelichting, advies Raad van State, verslag, nota's, brieven. Met
`docId`/`bestand` voor de documentweergave en `link` naar tweedekamer.nl. Moties en amendementen niet (die staan in `zaken.json`).

## Raad van State (sinds 22 dec 2026, `raadvanstate.py`)

- `dictum()` leest de vaste slotzin van het advies ("De Afdeling advisering van de Raad van State heeft ..."): `geen opmerkingen`, `opmerkingen`,
  `niet, tenzij` of `niet`; `null` als die zin er niet staat (oudere adviezen, 10 van 132). Nooit raden: zonder zin toont de site alleen de link.
- Wetsvoorstellen: velden `dictum` en `adviesnummer` (W-nummer) in `wetstukken.json`. Elke pdf wordt één keer gelezen (`bij_wetten()`): de velden blijven staan op `docId`.
- AMvB's: veld `advies` (`dictum`, `datum`, `link`) in `amvbs.json`, uit de Staatscourant (`bij_amvbs()`). Dat advies verschijnt daar pas als het besluit er is. Koppelen alleen op KetenID of op het
  volledige onderwerp in de titel van het advies; twee adviezen met een ander oordeel geven niets. `adviescheck.json` onthoudt de gelezen adviezen (de site laadt het niet).
- Past `dictum()` aan: haal dan `adviesnummer` uit `wetstukken.json` en gooi `adviescheck.json` weg, zodat alles opnieuw wordt gelezen.
- Het advies gaat over het ontwerp; het nader rapport (in dezelfde pdf) zegt wat het kabinet ermee deed.

## Eerste Kamer (sinds 23 nov 2026, `eerste_kamer()` in `eerstekamer.py`)

De Eerste Kamer heeft geen OData zoals de Tweede Kamer; haar Kamerstukken komen uit de SRU-zoekdienst van
officielebekendmakingen.nl (`repository.overheid.nl/sru`, `sru()`). Alleen Kamerstukken (`kst-`, geen bijlagen), één per
Kamerstuk en ondernummer (`ek_uniek()`).
- Per door de Tweede Kamer aangenomen wetsvoorstel: de Eerste Kamer-stukken (A, B, C, ...; geen moties) en de
  Staatsblad-publicatie (`w.behandeldDossier`), achteraan in `wetstukken.json` met `kamer: "Eerste Kamer"` of `"Staatsblad"`.
  Twee zoekvragen per wet.
- Brieven en verslagen (schriftelijk overleg) vanaf de startdatum, niet bij een wetsvoorstel: in `stukken.json` als soort
  `Brief regering` met `kamer: "Eerste Kamer"`, `ekSoort` (Brief, Verslag, Overig) en `link` naar officielebekendmakingen.nl.
  Binnen als het Kamerstukdossier gevolgd wordt of de titel een trefwoord van een sector heeft. Het ministerie komt uit de
  titel ("van KGG", `EK_MINISTERIES`); anders leeg.
- Moties, stemmingen en vergaderingen van de Eerste Kamer niet (staan alleen als webpagina op eerstekamer.nl).

## Begrotingen (`data/tk/begrotingen.json`)

Miljoenennota, de begrotingen van de twee nieuwste jaren en het laatste jaarverslag per hoofdstuk in
`begrotingen.hoofdstukken` (nu XXIII KGG, M KEF, XIII EZK, XIV LVVN, XII IenW, A Mobiliteitsfonds, J Deltafonds,
XXII VRO, VII BZK), plus Belastingplan, Voorjaars- en Najaarsnota en het Financieel Jaarverslag van het Rijk.
Elk met het hoofddocument (memorie van toelichting of jaarverslag) met `zaak`, `docId` en `bestand`.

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

## Welke teksten welke wet noemen (`data/tk/wetteksten/<id>.json`, sinds 23 dec 2026, `wetteksten.js`)

- `node pipeline/wetteksten.js` (vijf seconden, geen netwerk) zoekt de relevante wetten (`data/achtergrond.json`, groep `wet`: titel, `alias`, `afkorting`) in titels, `teksten.json` en `volledig/`,
  en bewaart de zin zelf (hoogstens 320 tekens), met spreker en fractie bij een debat. Eén bestand per wet; de site laadt het pas op de pagina van die wet.
- `wetZoeker()` in `assets/regels.js` herkent een wet: hele namen, de langste eerst (Drinkwaterwet is geen Waterwet), afkortingen precies zo geschreven, niet "Europese klimaatwet". Een wet te weinig gevonden: `alias` of `afkorting` erbij.
- Niet doorzocht: bijlagen, memories van toelichting en teksten van vóór november 2025 (daarvan alleen de titel).

## Wetgevingskalender en internetconsultaties (`data/tk/kalender.json`, stap 15b, sinds 22 dec 2026, `kalender.py`)

Twee soorten items in één lijst: met `kamerstuk` (de consultatie bij een gevolgd wetsvoorstel) en zonder (ontwerpen van wetten, AMvB's en regelingen, `soort` Wet, Amvb of Regeling).
- Bron 1: de Wetgevingskalender (CC-0, SRU `zoekservice.overheid.nl`, `x-connection=wgk`). `index()` haalt alle wetten en AMvB's sinds 2019 op, `fiches()` leest alleen de fiches met een nieuwe
  wijzigingsdatum; `kalendercheck.json` onthoudt de rest (eerste keer zo'n 1.800 bestanden, twee minuten; de site laadt het niet). Ministeriële regelingen kent de kalender niet; die komen uit bron 2 (sinds 23 dec 2026).
- Bron 2: internetconsultatie.nl, omdat de kalender open consultaties weken te laat of niet noemt (`open_consultaties()`, sinds 22 dec 2026): de volledige titel uit de RSS-feed; begin, eind en ministerie
  uit `/rest/openconsultaties/`, dezelfde lijst als data. Alleen die twee adressen: `robots.txt` sluit de rest van de site uit. De datums gaan voor die van de kalender (`met_open_datums()`), en een einddatum
  blijft staan als de consultatie van de lijst is. Zonder datum noemt de site er geen; nooit een zelfbedachte einddatum.
  Wat van de lijst verdwijnt blijft twee jaar staan met `dicht: true` (`gesloten()`), of tot de kalender het heeft: anders was een regeling na haar consultatie weg.
- Vangnet (`niet_gekozen()`, in `controle.py`): het issue noemt nieuwe consultaties van de laatste zeven dagen die niet zijn gekozen. Hoort er een bij: woord in `kalender.trefwoorden`; hoort hij er niet bij: niets doen.
- Koppelen aan een wetsvoorstel (`fiche_bij_wet()`): Kamerstuknummer, anders adviesnummer, anders exacte titel (111 van 137).
- Een ontwerp telt met een sectortrefwoord in titel of opschrift, een onderwerp "Natuur en milieu" in de kalender, of een woord uit `kalender.trefwoorden` in `config.json`.
- Weg gaat wat al bij de Kamer of in het Staatsblad staat (mijlpaal, KetenID, titel; bij een AMvB ook een openbaar advies in de Staatscourant) en wat twee jaar geen mijlpaal had
  (de kalender ruimt niet op: een Klimaatwet-fiche uit 2022 staat er nog als lopend).
- `zelfde()` herkent hetzelfde besluit aan kenmerkende woorden in de titel. Zo hoort een voorhangbrief bij zijn ontwerp (`brieven`) en is er één rij.
- Staat een ontwerp er toch dubbel of gaat het niet over milieubeleid: zet `kalender:<id>` in `data/niet-relevant.json`.

## EU-wetten (`data/tk/europa.json`, stap 18, sinds 22 dec 2026, `europa.py`)

- Bron: EUR-Lex (CELLAR, SPARQL, zonder sleutel) voor de CELEX-nummers van groep `eu` in `data/achtergrond.json`. Eén keer per dag (zo'n 30 seconden), of opnieuw als er wetten bij komen. Hoogstens 45 nummers per vraag.
- `herzien`: voorstellen (CELEX met `PC`) sinds juni 2024 die een wet wijzigen en nog niet zijn aangenomen. Aangenomen blijkt uit een handeling in dezelfde procedure, of een die het voorstel vaststelt
  (de methaanverordening hing niet aan de procedure). Een ingetrokken voorstel blijft staan.
- `voorstellen`, `omzetting` en `nederland` (handelingen met Nederland in de titel sinds 2026) zijn alleen voor `controle.py`: `eu_wetgeving()` meldt wat in de lijst moet worden aangepast.

## Woo-besluiten (`data/tk/woo.json`, stap 18b, sinds 23 dec 2026, `woo.py`)

- Bron: de zoekdienst van open.overheid.nl, informatiecategorie "Woo-verzoeken en -besluiten", alleen de organisaties in `woo.organisaties` (`config.json`). Rijkswaterstaat niet: daar staan alleen losse bestanden zonder titel.
  Hoogstens 50 per vraag. Eén keer per dag, alleen de laatste 14 dagen; zonder `woo.json` alles sinds de startdatum (100 vragen, 30 seconden).
- Een besluit staat er als losse documenten zonder onderlinge verwijzing. `ontleed()` haalt onderwerp en deelbesluit uit de titel; zelfde ministerie, onderwerp en deelbesluit binnen 45 dagen is één item (`besluiten()`).
- Selectie op de titel, niet op de omschrijving: trefwoorden van de sectoren plus `woo.trefwoorden`, min `woo.uitsluiten` (verzoeken over één persoon, bedrijf of adres). Na een wijziging daarvan: `woo.json` weggooien.
  Eén besluit weglaten: `woo:<id>` in `data/niet-relevant.json`.
- `robots.txt` van de site sluit scripts uit; Tobias vraagt toestemming. Bij een nee: de stap uit `fetch_tk.py` halen.

## Kamerleden (`data/tk/kamerleden.json`, stap 18c, sinds 23 dec 2026, `kamerleden.py`)

- `FractieZetelPersoon` (iedereen met een zetel sinds de startdatum, met alle fracties en datums) en `CommissieZetelVastPersoon` (alleen vaste leden van vaste en algemene commissies). De link komt uit de ledenlijst op tweedekamer.nl, op naam.
  Velden: `id` (Persoon.Nummer), `naam` (voorletters), `volledig` (roepnaam), `sorteer`, `nu`, `fracties`, `commissies`, `link`. Eén keer per dag.
- Minder dan 140 zittende leden of links is een storing: de lijst van gisteren blijft staan en `meta.json` meldt de fout.
- `controle.py` meldt namen met een fractie die bij geen Kamerlid horen (`leden_onbekend()`): pas dan `sleutel()` aan, en `lidSleutel()` in `assets/tags.js`; de paren in `tests/pipelinetest.py` en `tests/regelstest.js` zijn gelijk.

## Dinsdagen in de plenaire zaal (`data/tk/plenair.json`, stap 17, sinds 15 dec 2026)

- `plenaire_dinsdagen()`: per dinsdag vragenuur, stemmingen en regeling van werkzaamheden met tijd, aantal en (regeling) punten. Soms twee rondes stemmingen op een dag.
- `video` is het exacte adres op Debat Direct (`debatdirect()`, `kies_video()`); een adres met alleen de datum geeft daar "Debat niet gevonden". De bron heeft geen
  CORS-header, dus alleen de pipeline kan hem lezen. Lukt dat niet, dan gaat de run door en blijft de vorige video staan.
- NPLV (Nationaal Programma Leefbaarheid en Veiligheid) hoort bij `ruimte-mobiliteit` (Tobias, 15 dec 2026).

## Petities (`data/tk/petities.json`, stap 16, sinds 12 dec 2026)

- `petities()`: activiteiten van soort `Petitie` vanaf de startdatum, binnen als het onderwerp een sectortrefwoord heeft of de voortouwcommissie wordt gevolgd. `petitie_delen()` haalt titel en organisatie uit het onderwerp ("Petitie WISE inzake X", "Petitie 'X' door Y", "namens de Y"); zonder organisatie is die `null`. Velden: `id` (activiteitnummer), `datum`, `titel`, `organisatie`, `onderwerp`, `commissie`, `status`, `link`.

## Overige scripts

- `maak_ics.js`: `data/agenda.ics` met geplande en recente activiteiten plus mijlpalen met vaste datum, met de regels van de site (`tags.js`, `regels.js`) en de opmaak van `assets/ics.js` (ook voor "Download agenda"); inbrengtermijnen
  als hele dag. De abonneerknop is weg, de feed blijft voor bestaande abonnementen.
- `noscript.js`: thema's en hun onderwerpen met tellingen in het `<noscript>`-blok van `index.html`; met `--zonder` alleen het aantal items zonder onderwerp.
- `mijlpaalkandidaten.py`: zinnen in Kamerbrieven met een moment ("eerste kwartaal van 2027", "voor de zomer") en een stap
  (consultatie, wetsvoorstel, besluit, strategie); print kandidaten, wijzigt niets. Leest de brieven via `bron.py` (netwerk).
- `verken.py` (eenmalig, 12 dec 2026) telde documentsoorten, zaaksoorten en Staatsblad/Staatscourant-rubrieken in `data/tk/verkenning.json`. Beide zijn weg sinds 17 dec 2026 (de nieuwe documentsoorten zijn gebouwd); terughalen met `git show 970bda2:pipeline/verken.py`.
- `controle.py`: de controle in `controle.yml`; schrijft alleen het issue, niets in `data/`. Grenzen staan bovenin het script.
- `versie.js`: zet `?v=<hash van de inhoud>` bij elk bestand uit `assets/` in `index.html`.

## Commissieverzoeken (`data/tk/verzoeken.json`, sinds 24 nov 2026)

- Brieven van Kamercommissies aan bewindspersonen met een verzoek (`commissieverzoeken()`): trefwoord van een sector of gericht aan een ministerie in
  `altijdMinisteries`, en `verzoeken` in `config.json` (insluiten, uitsluiten). Een rij per zaak. Test: `python3 tests/verzoektest.py`.
- `antwoorden`: Kamerbrieven die de Kamer aan de zaak koppelt (`GerelateerdNaar`, `GerelateerdVanuit`), zelfde dag of later, geen uitstelbericht.
  De koppeling mist antwoorden (Greenpeace over Bonaire, 22 mei 2026, beantwoord 24 juli).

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
