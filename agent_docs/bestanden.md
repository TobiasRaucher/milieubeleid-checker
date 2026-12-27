# Bestanden: wat waar staat en wie het schrijft

Nieuw bestand of een andere taak voor een bestand: werk de rij hier bij.

| Pad | Wat | Wie schrijft |
|---|---|---|
| `pipeline/fetch_tk.py` | De run: volgorde van de stappen en de relevantiepoort; schrijft alle bestanden in `data/tk/` | script |
| `pipeline/uitvoer.py` | Schrijven en herstellen: `stap()`, `vul_aan()`, `vul_veld()`, `schrijf()`, `bewaar()`; een mislukte stap houdt de data van de vorige run | |
| `pipeline/zaken.py` | Wetsvoorstellen, moties en amendementen, waar een motie is ingediend, de Kamerbrieven na een aangenomen motie (`vervolg()`), Kamerstukken per wet; draait in `fetch_tk.py` | |
| `pipeline/activiteiten.py` | Activiteiten, procedurevergaderingen, inbrengtermijnen, stemmingen, toezeggingen en hun termijn uit de tekst (`termijn()`); draait in `fetch_tk.py` | |
| `pipeline/stukken.py` | Kamerbrieven, Kamervragen, bijlagen en rapporten, uitstel, commissieverzoeken, begrotingsstukken; draait in `fetch_tk.py` | |
| `pipeline/documenten.py` | Position papers, verslagen, initiatiefnota's, AMvB's, petities, plenaire dinsdagen en de video bij elke vergadering; draait in `fetch_tk.py` | |
| `pipeline/eerstekamer.py` | Eerste Kamer-stukken en Staatsblad via officielebekendmakingen.nl (SRU); draait in `fetch_tk.py` | |
| `pipeline/raadvanstate.py` | Het oordeel (dictum) van de Raad van State uit de slotzin van het advies, bij wetsvoorstellen en AMvB's; draait in `fetch_tk.py` | |
| `pipeline/kalender.py` | Internetconsultaties en ontwerpen van wetten, AMvB's en regelingen (Wetgevingskalender en internetconsultatie.nl); draait in `fetch_tk.py` | |
| `pipeline/europa.py` | Voorstellen van de Commissie die een EU-wet uit `data/achtergrond.json` (groep `eu`) wijzigen, omzettingsdatums en nieuwe besluiten over Nederland, uit EUR-Lex; één keer per dag in `fetch_tk.py` | |
| `pipeline/woo.py` | Woo-besluiten van ministeries van open.overheid.nl, één item per besluit; één keer per dag in `fetch_tk.py` | |
| `pipeline/kamerleden.py` | Leden van de Tweede Kamer met fracties, commissies en hun pagina op tweedekamer.nl; één keer per dag in `fetch_tk.py` | |
| `pipeline/selectie.py` | `CONFIG` (config.json), de sectoren daaruit (`Sectoren`: dossier, trefwoord, `schoon()`) en `ministerie_uit_functie()`; zonder netwerk | |
| `pipeline/teksten.py` | Teksten van moties en amendementen (draait in `fetch_tk.py`) | script |
| `pipeline/volledig.py` | Transcripten van debatten en de volledige tekst van Kamervragen en brieven (`data/tk/volledig/`); draait in `fetch_tk.py` | script |
| `pipeline/bron.py` | Ophalen bij de bronnen (OData, SRU, documenten) met één beleid voor opnieuw proberen; na de eerste run van de dag alleen wijzigingen (`wijzigingen()`); tekst uit pdf en Word; `tk_link`, `bestandssoort`, `noot_tekst` | |
| `pipeline/kamerstuk.py` | Kamerstuknummers (`label`, `sleutels`, `is_wet`) | |
| `pipeline/woorden.js` | Woorden van de volledige teksten, voor het zoeken (`data/tk/woorden/`) | script |
| `pipeline/wetteksten.js` | Welke teksten welke relevante wet noemen (`data/tk/wetteksten/`) | script |
| `pipeline/maak_ics.js` | Agendafeed `data/agenda.ics` | script |
| `pipeline/noscript.js`, `pipeline/versie.js` | Onderwerpenlijst voor wie geen JavaScript heeft, en de versies `?v=<hash>`, in `index.html` | script |
| `pipeline/controle.py` | Dagelijkse controle: alarm en openstaand werk in het GitHub-issue | |
| `pipeline/toezeggingbrieven.py`, `pipeline/mijlpaalkandidaten.py` | Kandidaten bij het bijwerken: brieven bij toezeggingen, mijlpalen in Kamerbrieven; wijzigen niets | |
| `tests/docstest.py` | Noemen de docs alleen functies, klassen en bestanden die bestaan; staat elk bestand in zijn index en in deze tabel | |
| `pipeline/config.json` | Sectoren, trefwoorden, dossiers, in- en uitsluitingen | Claude/Tobias |
| `data/tk/*.json` | `activiteiten`, `zaken`, `stukken`, `stemmingen`, `teksten`, `toezeggingen`, `begrotingen`, `wetstukken`, `verzoeken`, `rapportcheck`, `positionpapers`, `verslagen`, `initiatiefnotas`, `amvbs`, `petities`, `kalender` (ontwerpen en consultaties), `europa` (lopende voorstellen voor EU-wetten), `woo` (Woo-besluiten), `kamerleden`, `transcripten` (welke debatten een transcript hebben), `kalendercheck` en `adviescheck` (geheugen van de pipeline), `plenair` (de dinsdagen: vragenuur, stemmingen, regeling van werkzaamheden, met video op Debat Direct), `meta` | alleen script |
| `data/debatten.json` | Samenvattingen van debatten | Claude |
| `data/recessen.json` | Recessen van de Kamer (van en tot met; Agenda en vervaldatum van aangehouden moties en aangevraagde debatten) | Claude |
| `data/agenda.json` | Eigen mijlpalen met bron en citaat (zie "Eigen mijlpalen") | Claude |
| `data/achtergrond.json` | Vaste documenten met de hand (kabinetsplannen, rapporten, uitspraken en relevante wetten, als reeksen met edities) en de EU-wetten (groep `eu`) | Claude |
| `data/rapporten.json` | Beoordeling van rapportkandidaten (bijlagen bij Kamerbrieven): ja met uitgever, of nee met reden | Claude |
| `data/gehoord.json` | Debat op gehoord.de per activiteitnummer (link in de uitgeklapte agenda) | Claude |
| `data/toezeggingen.json` | Brief bij een toezegging die in het register nog openstaat | Claude |
| `data/tags.json` | Trefwoordregels voor onderwerpen (tags) en thema's | Claude/Tobias |
| `data/niet-relevant.json` | Items die niet over milieubeleid gaan; `fetch_tk.py` laat ze weg | Claude/Tobias |
| `data/zoeksynoniemen.json` | Synoniemen en afkortingen voor zoeken | Claude |
| `assets/app.js` | Laden van de data, router (`PAGINAS`), kop en menu, Overzicht, Onderwerpen, Over | |
| `assets/kern.js` | Gedeelde bouwstenen van de pagina's: toestand `S`, datums, statuslabels, themachips, indieners van moties, `naar()` (`window.MRKern`) | |
| `assets/tabel.js` | Tabelpatroon (`tabelPagina`, `bindTabel`, `kolomPagina`, `KOLOMMEN` van het menu) en de werkbalk met filters, ook op Agenda (`window.MRTabel`) | |
| `assets/agenda.js` | Agenda `#agenda` en Komt eraan (`window.MRAgenda`) | |
| `assets/zoekpagina.js` | Zoekpagina `#zoeken` en het zoekveld met suggesties | |
| `assets/regels.js` | AMvB in voorhang (`voorhang()`, `amvbFase()`; woorden in `config.json`), indeling van de Agenda (`soortTekst()`, `commissieWaarden()`), fase en stappen van een wetsvoorstel, moties bij vergaderingen, samenvatting bij een vergadering, items van de Agenda en Komt eraan (één volgorde) met de plenaire stemmingen, rijen van Kamervragen en hun termijn, wetten en EU-recht in titels (`MRRegels.maak(data, TH)`; ook in node: tests, `maak_ics.js`) | |
| `assets/ics.js` | De Agenda als agendabestand (.ics): "Download agenda" (`window.MRIcs`) en `data/agenda.ics` (`maak_ics.js`) | |
| `assets/achtergrond.js` | Pagina's Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak en EU-wetgeving, elk met een eigen adres (`MRTags.ACHTERGROND_PAGINA`; `window.MRAchtergrond`: `achtergrondData`, `achtergrondDef`, `achtergrondDetail`, `EU_DEF`, `euDetail`, `begrotingscyclus`) | |
| `assets/moties.js` | Pagina's Moties en Amendementen (`window.MRMoties`: `motieDef`, `motieDetail`, `motiePagina`) | |
| `assets/wetgeving.js` | Pagina's Consultaties, Wetsvoorstellen, Relevante wetten, de pagina per wetsvoorstel en per wet (`window.MRWetgeving`) | |
| `assets/documenten.js` | Kamervragen, Commissievragen, Kamerbrieven, Debatten, Gesprekken, Position papers, AMvB's, Petities, Woo-besluiten, Initiatiefnota's, Toezeggingen (`window.MRDocumenten`) | |
| `assets/kamerleden.js` | Pagina Kamerleden en de pagina per Kamerlid (`window.MRKamerleden`) | |
| `assets/dossiers.js` | Pagina's Kamerdossiers en per Kamerstukdossier; `ONDERDELEN` en `THEMADELEN`, de tabellen in de schakelaar van een dossier en van een thema; het overzicht per kolom van Documenten (`window.MRDossiers`) | |
| `assets/document.js` | Documentweergave: pdf en Word in een venster (`docKnop`, `docRegel`, `mlinks`); tekst van moties en amendementen (`tekstBlok`, `vulTeksten`) | |
| `assets/tags.js` | `THEMAS`, thematoekenning (`tagsVoor`: één bron voor site en zoeken), `MRTags.bronItems`, `tkUrl`, `achtergrond()`; gedeelde helpers (`korteTitel`, `kamerstuk`, `kamerstukLabel`, `stukSoort`, `agendaSleutel`, `eigenAgenda`, `samenvattingPerActiviteit`, `onthoud`, `sortKey`, `achternaam`, `lijstHref`, `motieHref`, `fractie`, `isDebat`, `typeNaam`, `dagNL`) | |
| `assets/zoek.js` | Zoekindex (MiniSearch); gebruikt `tags.js` en `regels.js` | |
| `assets/milieu.js` | Grafiek "Wat Nederland uitstoot" | |
| `assets/style.css` | Ontwerpknoppen (tokens) bovenaan | |
| `assets/vendor/` | MiniSearch, pdf.js, docx-preview, JSZip (niet wijzigen) | |
