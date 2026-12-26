# Werk de checker bij

Bij "werk de checker bij" (of "werk MilieuRadar bij"). De grenzen en de regels voor mijlpalen staan in de root `CLAUDE.md`.

0. Lees het issue: `gh issue list --label controle` (wat staat open, dode links, verlopen agenda-items).
1. `git pull --rebase`, dan `python3 pipeline/fetch_tk.py`, `node pipeline/maak_ics.js`, `node pipeline/woorden.js`, `node pipeline/wetteksten.js`, `node pipeline/noscript.js` en `node pipeline/versie.js` (dezelfde stappen als de Action). Controleer `data/tk/meta.json` op fouten.
2. Zoek nieuwe debatten: activiteiten met Status `Uitgevoerd` (relevante soorten) in `data/tk/activiteiten.json`
   die nog niet in `data/debatten.json` staan (koppeling op datum + soort). Sla procedurevergaderingen over.
3. Vat elk nieuw relevant debat samen volgens `agent_docs/samenvatten.md`. Staan er veel open, meld dan aan Tobias hoeveel.
   Zet elk nieuw debat (ook van vandaag) dat niet wordt samengevat met zijn nummer op gehoord.de in `data/gehoord.json`: `search_debates` op datum, koppel op titel,
   zaal en tijd; bij twijfel of minder dan 5 fragmenten niet.
   Beoordeel nieuwe rapportkandidaten (bijlagen met `rapport: true` die nog niet in `data/rapporten.json` staan) volgens `agent_docs/rapporten.md`.
   Draai `python3 pipeline/toezeggingbrieven.py <datum van bijgewerkt in data/toezeggingen.json>`, lees de kandidaten en zet alleen
   zekere koppelingen (de brief noemt de toezegging of het debat en levert precies wat is toegezegd) in `data/toezeggingen.json`;
   een aankondiging of gedeeltelijk antwoord telt niet. Lees ook wat nieuw is onder `#toezeggingen?status=Termijn verstreken`: de brief noemt de toezegging vaak niet,
   dus zoek op het onderwerp in de Kamerbrieven van na de toezegging (22 dec 2026: 11 van de 40 bleken al beantwoord).
   Onderwerpen gaan vanzelf (`data/tags.json`); geen review per item. Gaat een item niet over milieubeleid: zet zijn sleutel in
   `data/niet-relevant.json`. Kijk ook of er in `data/tk/kalender.json` nieuwe ontwerpen staan die er niet horen of al als wetsvoorstel of AMvB op de site staan (sleutel `kalender:<id>`), en lees in het issue welke nieuwe consultaties niet zijn gekozen. Mist een onderwerp vaak: pas een regel in `data/tags.json` aan en draai `node tests/regelstest.js`.
4. Eigen mijlpalen (zie "Eigen mijlpalen" in de root `CLAUDE.md`): werk de meldingen onder "Mijlpalen" in het issue af en draai
   `python3 pipeline/mijlpaalkandidaten.py <datum van bijgewerkt in data/agenda.json>`; zet alleen wat aan de regel voldoet in `data/agenda.json`.
   - Publiceert de Kamer nieuwe recesdata (tweedekamer.nl/debat_en_vergadering/recessen): zet ze in `data/recessen.json`.
   - Zet bij elke wijziging `bijgewerkt` bovenin het gewijzigde bestand (ISO, UTC, bv. `2026-11-12T15:49:00Z`).
     De voet van de site toont het nieuwste tijdstip van alle bestanden in Nederlandse tijd.
   - Nieuwe editie van een vast document (Prinsjesdag: Troonrede, KEN, KEV, MEV, Deltaprogramma; Voorjaarsnota;
     Verantwoordingsdag: Monitor Brede Welvaart): item toevoegen aan `data/achtergrond.json` met dezelfde `reeks`.
     Begrotingsstukken niet: die haalt `fetch_tk.py` zelf op.
   - EU-wetgeving: werk de meldingen onder "EU-wetgeving" in het issue af (nieuwe omzettingsdatum, aangenomen voorstel, nieuw besluit over Nederland, plan nalezen): pas de rij in
     `data/achtergrond.json` aan met datum en artikel uit de wet zelf, of zet de sleutel in `data/niet-relevant.json`. Een wetsvoorstel of AMvB die een EU-wet uitvoert zonder hem in de titel te noemen: nummer in `bij`.
   - Nieuwe KEV (september) of nieuwe ERL: werk `assets/milieu.js` bij (zie `agent_docs/uitstoot-grafiek.md`).
5. Controleer: JSON-validiteit, alle tests (root `CLAUDE.md`, "Commando's"), de site lokaal met een screenshot;
   `node pipeline/versie.js` als er iets in `assets/` is gewijzigd.
6. Commit en push naar `main`.
