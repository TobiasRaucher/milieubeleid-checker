# Kamerleden

Geldt naast `assets/CLAUDE.md` (kop, tabelpatroon, documentweergave, adressen) en `DESIGN.md`.

## Kamerleden (`#kamerleden`, sinds 23 dec 2026)

- `kamerleden.js` op `data/tk/kamerleden.json`. Tabel: de 150 zittende leden op achternaam (Van der Plas onder de P), ook als tab op een themapagina. De getallen tellen alleen de gekozen onderwerpen
  (`opKeuze` in tabel.js); alleen dan kun je op Debatten sorteren (`sorteer` en `waarde` bij de kolom, `?volgorde=debatten`).
- Bewust niet (Tobias): rangorde, totaal, percentage aangenomen, stemgedrag (de Kamer stemt per fractie), foto, geboortedatum, geslacht, woonplaats, fractiepagina's, het woord "aanwezig" (het is "Deelnemers").
- Wie wat deed staat in `regels.js`: `lidVan({ naam, fractie })` zoekt op voorletters en achternaam (`lidSleutel()` in tags.js, zelfde regel als `sleutel()` in de pipeline), nooit op achternaam alleen; zonder fractie is het
  een bewindspersoon. `lidWerk(id)` telt wat het lid indiende of mede indiende (Tobias, 23 dec 2026; geen vervangen moties en amendementen) en gehouden vergaderingen waar het deelnemer was. `rolVan()`: Indiener of Medeindiener.
- Pagina per lid (`#kamerleden/<nummer>`, `lidPagina()`): Tijdlijn (`geschiedenis(vandaag, { lid })`) en alleen tabs met inhoud, met de tabellen van de lijstpagina's (`onderdelen()`); bij Moties, Amendementen en Kamervragen
  staat Rol in plaats van Indiener. Tabs en tijdlijn tonen ook waar het lid medeindiener is (de namen achter "c.s.", niet wie voor stemde; Tobias, 23 dec 2026), herkenbaar als Medeindiener met de indiener eronder en "mede ingediend" (`mede`); de getallen in de tabel tellen beide. Een vertrokken lid houdt zijn pagina ("Kamerlid tot ...") maar staat niet in de tabel.
- Links: `naamFractie()` in kern.js geeft html met een link naar het lid (uitgeklapte rijen, pagina van een motie of wetsvoorstel, deelnemers); titels in lijsten krijgen er geen.
