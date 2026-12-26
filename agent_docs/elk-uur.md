# Elk uur bijwerken

De Action draait `fetch_tk.py`, `maak_ics.js`, `woorden.js`, `wetteksten.js`, `noscript.js` en `versie.js`, en commit het resultaat op `main`.
Vangnet: het schema van GitHub zelf, 05:17 en 17:17 UTC.

cron-job.org start de Action `update.yml` op werkdagen elk uur van 8 tot en met 19 uur. Reden: GitHub start
geplande runs (`schedule`) 8 tot 11 uur te laat (gemeten nov 2026).
De eerste run van de dag haalt alles op; de andere halen van de langste lijsten alleen wat er is gewijzigd (`bron.wijzigingen()`; de Action bewaart
de vorige antwoorden in `.cache/odata`). Is die cache weg, dan haalt een run gewoon weer alles op. Tegelijk draaien kan niet (`concurrency`).

Token (GitHub, Settings > Developer settings > Fine-grained tokens): alleen repo `milieubeleid-checker`,
alleen "Actions: Read and write". Het token staat alleen bij cron-job.org, nooit in deze repo.

| Veld bij cron-job.org | Waarde |
|---|---|
| URL | `https://api.github.com/repos/TobiasRaucher/milieubeleid-checker/actions/workflows/update.yml/dispatches` |
| Schema | `0 8-19 * * 1-5`, tijdzone Europe/Amsterdam |
| Methode | POST |
| Headers | `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `Content-Type: application/json` |
| Body | `{"ref":"main"}` |

Goed antwoord: 200 of 204. 401 betekent dat het token is verlopen; 403 of 404 dat het token geen recht op Actions van deze repo heeft.
