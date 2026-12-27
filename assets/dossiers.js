/* MilieuRadar: Kamerdossiers (#dossiers, onder Onderwerpen): de tabel met officiële Kamerstukdossiers en de pagina per dossier (#dossiers/<nummer>)
   met dezelfde tabellen als de lijstpagina's. Welke dossiers er zijn: MRTags.dossiers() (via S.regels.dossiers()). Wetsvoorstellen staan
   op Wetgeving. Laadt na documenten.js, voor app.js; THEMADELEN zijn de onderdelen van een themapagina (app.js).
   Regels per pagina, eerst lezen: agent_docs/paginas/onderwerpen.md. */
(function () {
  "use strict";
  const { S, deelKnoppen, esc, extLink, fmtKort, hoofd, lijstBlok, nl, tagChips } = window.MRKern;
  const { mlinks } = window.MRDocument;
  const { ACHTERGROND_PAGINA, OB_DOSSIER, bevatWoorden, inDossier } = window.MRTags;
  const { KOLOMMEN, hashQuery, itemHref, kruimel, nlSort, tabelPagina, tabelPast, tabelStaat, tabelVolgorde, tagFilter, tagKolom } = window.MRTabel;
  const { BRIEF_DEF, DEFS, VRAAG_DEF } = window.MRDocumenten;
  const { WET_DEF, wettenDef } = window.MRWetgeving;
  const { motieDef } = window.MRMoties;
  const { achtergrondDef } = window.MRAchtergrond;

  // de onderdelen van een dossier: elk een bestaande tabel, beperkt tot dat dossier
  const ONDERDELEN = [
    { param: "wetten", label: "Wetten", def: () => WET_DEF, alle: "Wetsvoorstellen" },
    { param: "amendementen", label: "Amendementen", def: () => motieDef("amendementen"), alle: "Amendementen" },
    { param: "moties", label: "Moties", def: () => motieDef("moties"), alle: "Moties" },
    { param: "kamerbrieven", label: "Kamerbrieven", def: () => BRIEF_DEF, alle: "Kamerbrieven" },
    { param: "kamervragen", label: "Vragen en antwoorden", def: () => VRAAG_DEF, alle: "Vragen en antwoorden" },
  ];
  // de onderdelen van een themapagina: de groepen en pagina's van het menu Documenten (Tobias, 22 dec 2026). param staat in het adres (?type=);
  // eerst: het onderdeel dat opent bij een klik op de groep, dezelfde als de kleine knoppen op Overzicht
  const PARAM = { "wetgeving/wetten": "relevante-wetten", wetgeving: "wetten", brieven: "kamerbrieven", vragen: "kamervragen" };
  const EERST = new Set(["wetgeving", "brieven", "vragen", "rapporten"]);
  const defVan = (route) => route === "wetgeving" ? WET_DEF : route === "wetgeving/wetten" ? wettenDef() : /^(moties|amendementen)$/.test(route) ? motieDef(route)
    : DEFS.find((d) => d.tab === route) || achtergrondDef(Object.keys(ACHTERGROND_PAGINA).find((g) => ACHTERGROND_PAGINA[g] === route));
  const THEMADELEN = KOLOMMEN.map((k) => ({ naam: k.naam, delen: k.paginas.map(([route, label]) => ({ route, param: PARAM[route] || route, label, eerst: EERST.has(route), def: () => defVan(route) })) }));
  // de overzichtspagina van een kolom van het menu (#documenten/<kolom>, Tobias): elke pagina met de drie nieuwste stukken (Consultaties: die het eerst
  // sluiten); zonder datum de eerste vijf namen, en bij Kamerleden alle fracties
  function kolomOverzicht(kol) {
    const link = (h, t) => `<a href="${esc(h)}">${esc(t)}</a>`, namen = (l) => `<div class="thematags">${l.join("")}</div>`;
    const inhoud = (route, def) => {
      const st = tabelStaat(def), rijen = def.rijen().filter((z) => tabelPast(def, st, z)).sort(tabelVolgorde(def, st));
      if (!rijen.length) return `<div class="thematags muted">–</div>`;
      if (route === "kamerleden") { const f = def.filters.fractie; return namen([...new Set(rijen.flatMap(f.waarden))].sort(nlSort.compare).map((v) => link(`#kamerleden?fractie=${encodeURIComponent(v)}`, v))); }
      const titel = (z) => hoofd(def.kolommen.find((c) => c.titel).tekst(z));
      const dag = (z) => (def.datum(z) ? fmtKort(def.datum(z)) : z.stappen?.eind ? `t/m ${fmtKort(z.stappen.eind)}` : "");
      if (!dag(rijen[0])) return namen([...rijen.slice(0, 5).map((z) => link(itemHref(def, z), titel(z))), link("#" + route, `Alle ${nl(rijen.length)} ${def.eenheid}`)]);
      return `<ul class="nieuwste">${rijen.slice(0, 3).map((z) => `<li>${link(itemHref(def, z), titel(z))}<span class="datum">${dag(z)}</span></li>`).join("")}</ul>`;
    };
    return `${kruimel([["Documenten"], [kol.naam]])}<h1>${esc(kol.naam)}</h1>
      <div class="themakop"><span>Documenten</span><span>Wat je er vindt</span></div>
      <ul class="themalijst">${kol.delen.map((d) => `<li><h2>${link("#" + d.route, d.label)}</h2>${inhoud(d.route, d.def())}</li>`).join("")}</ul>`;
  }
  const href = (nr, param) => `#dossiers/${encodeURIComponent(nr)}${param ? `?type=${param}` : ""}`;
  // de onderdelen met bestanden in dit dossier, met hun rijen
  const delen = (nr) => ONDERDELEN.map((o) => {
    const def = o.def();
    return { ...o, def, rijen: def.rijen().filter((x) => inDossier(x, nr)) };
  }).filter((o) => o.rijen.length);

  // wetsvoorstellen staan niet in de tabel: vindt de zoekterm alleen die, dan wijst de lege tabel erheen (past er wel een dossier, dan verbergt een filter het)
  function wetHier(q) {
    const l = q.trim() ? [...S.regels.dossiers().values()].filter((d) => bevatWoorden(DOSSIER_DEF.zoektekst(d), q)) : [];
    if (!l.length || l.some((d) => !d.wet)) return "";
    return l.length === 1 ? `Kamerstuk ${esc(l[0].nr)} is een wetsvoorstel. <a href="#wetgeving/${esc(l[0].nr.split("-")[0])}">Bekijk het wetsvoorstel</a>`
      : `${nl(l.length)} wetsvoorstellen met deze zoekterm. <a href="#wetgeving?q=${encodeURIComponent(q.trim())}">Bekijk de wetsvoorstellen</a>`;
  }

  const DOSSIER_DEF = {
    tab: "dossiers", eenheid: "dossiers", nietGevonden: wetHier, knopLabel: "Details", pagina: (d) => href(d.nr), verwijzing: (d) => `${d.titel}, Kamerstuk ${d.nr}`,
    rijen: () => [...S.regels.dossiers().values()].filter((d) => !d.wet),
    datum: (d) => d.laatste, sleutel: (d) => d.nr,
    zoektekst: (d) => `${d.titel} ${d.officieel} ${d.nr}`,
    filters: { onderwerp: tagFilter((d, TH) => TH.dossier(d)) },
    kolommen: [
      { titel: true, kop: "Dossier", thCls: "ond", tdCls: "ond", tekst: (d) => d.titel, cel: (d) => `<a class="ltitel" href="${esc(href(d.nr))}">${esc(d.titel)}</a>` },
      tagKolom((d, TH) => TH.dossier(d)),
      { kop: "Bestanden", cel: (d) => nl(d.aantal) },
      { kop: "Kamerstuk", tdCls: "kamerstuk mono", cel: (d) => esc(d.nr) },
      { datum: true, kop: "Laatste bestand" },
    ],
    detail: (d) => `${d.officieel !== d.titel ? `<p>${esc(d.officieel)}</p>` : ""}
        ${lijstBlok("In dit dossier", delen(d.nr).map((o) => `<a href="${esc(href(d.nr, o.param))}">${esc(o.label)}</a> (${nl(o.rijen.length)})`))}
        ${mlinks(`<a class="knop" href="${esc(href(d.nr))}">Bekijk het dossier</a>`, bron(d))}`,
  };
  // tweedekamer.nl heeft geen pagina per dossier (15 dec 2026); officielebekendmakingen.nl wel
  const bron = (d) => extLink(OB_DOSSIER(d.nr), "Alle Kamerstukken op officielebekendmakingen.nl");

  // tijdlijn(kop, schak, filter): de pagina met de tijdlijn (app.js); zonder ?type= en met ?type=tijdlijn
  function dossierPagina(nr, tijdlijn) {
    const d = S.regels.dossiers().get(nr), pad = (...verder) => kruimel([["Onderwerpen", "#onderwerpen"], ["Kamerdossiers", "#dossiers"], ...verder]);
    if (!d) return `${pad(["Niet gevonden"])}<h1>Dossier niet gevonden</h1><p>Van Kamerstuk ${esc(nr)} staan geen bestanden op deze site. ${extLink(OB_DOSSIER(nr), "Zoek het op officielebekendmakingen.nl")}</p>`;
    const tabs = delen(nr), actief = tabs.find((o) => o.param === (hashQuery().type || [])[0]);
    const def = actief && { ...actief.def, rijen: () => actief.rijen, adres: `dossiers/${encodeURIComponent(nr)}`, vast: `type=${actief.param}` };
    const kop = `${pad([`Kamerstuk ${nr}`, href(nr)], ...(actief ? [[actief.label]] : []))}
      <h1 class="wp-titel">${esc(d.titel)}</h1>
      <p class="wp-meta"><span>Kamerstuk <span class="mono">${esc(nr)}</span></span><span>laatste bestand ${fmtKort(d.laatste)}</span>${bron(d)}${tagChips(S.TH.dossier(d))}${deelKnoppen(href(nr), DOSSIER_DEF.verwijzing(d))}</p>`;
    const schak = `<nav class="schakelaar" aria-label="Onderdelen van dit dossier"><a href="${esc(href(nr))}"${actief ? "" : ' aria-current="page"'}>Tijdlijn</a>${tabs.map((o) => `<a href="${esc(href(nr, o.param))}"${o === actief ? ' aria-current="page"' : ""}>${esc(o.label)}</a>`).join("")}</nav>`;
    if (!actief) return tijdlijn(kop, schak, { nr });
    return tabelPagina(def, kop, `${esc(actief.label)} bij Kamerstuk ${esc(nr)}; dezelfde tabel als op <a href="#${def.tab}">${esc(actief.alle)}</a>.`, "Zoek in deze lijst", schak);
  }
  function dossiersPagina(tijdlijn) {
    const nr = location.hash.slice(1).split("?")[0].split("/")[1];
    if (nr) return dossierPagina(decodeURIComponent(nr), tijdlijn);
    return tabelPagina(DOSSIER_DEF, `${kruimel([["Onderwerpen", "#onderwerpen"], ["Kamerdossiers"]])}<h1>Kamerdossiers</h1><p>De officiële mappen van de Kamer, elk met een eigen Kamerstuknummer. Je ziet de stukken die op milieuradar staan. <a href="#wetgeving">Wetsvoorstellen</a> en <a href="#vragen">Kamervragen</a> hebben een eigen pagina.</p>`, "Officiële Kamerstukdossiers met minstens één bestand op deze site.", "Zoek op titel of Kamerstuknummer");
  }

  window.MRDossiers = { THEMADELEN, dossiersPagina, kolomOverzicht };
})();
