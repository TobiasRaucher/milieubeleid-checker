/* MilieuRadar: Dossiers (#dossiers, sinds 15 dec 2026): de tabel met officiële Kamerstukdossiers en de pagina per dossier (#dossiers/<nummer>)
   met dezelfde tabellen als de lijstpagina's. Welke dossiers er zijn: MRTags.dossiers() (via S.regels.dossiers()). Wetsvoorstellen staan
   op Wetgeving. Laadt na documenten.js, voor app.js; ONDERDELEN is ook de schakelaar van de themapagina's. */
(function () {
  "use strict";
  const { S, deelKnoppen, esc, extLink, fmtKort, nl, tagChips } = window.MRKern;
  const { mlinks } = window.MRDocument;
  const { OB_DOSSIER, inDossier } = window.MRTags;
  const { hashQuery, kruimel, tabelPagina, tagFilter, tagKolom } = window.MRTabel;
  const { BRIEF_DEF, VRAAG_DEF } = window.MRDocumenten;
  const { WET_DEF } = window.MRWetgeving;
  const { motieDef } = window.MRMoties;
  const { kerndocDef } = window.MRKerndocumenten;

  // de onderdelen van een thema of dossier: elk een bestaande tabel, beperkt tot dat thema of dossier
  const ONDERDELEN = [
    { param: "wetten", label: "Wetten", def: () => WET_DEF, alle: "Wetsvoorstellen" },
    { param: "amendementen", label: "Amendementen", def: () => motieDef("amendementen"), alle: "Amendementen" },
    { param: "moties", label: "Moties", def: () => motieDef("moties"), alle: "Moties" },
    { param: "kamerbrieven", label: "Kamerbrieven", def: () => BRIEF_DEF, alle: "Kamerbrieven" },
    { param: "kamervragen", label: "Vragen en antwoorden", def: () => VRAAG_DEF, alle: "Vragen en antwoorden" },
    { param: "kerndocumenten", label: "Achtergrond", def: () => kerndocDef(null), alle: "Kerndocumenten" },
  ];
  const href = (nr, param) => `#dossiers/${encodeURIComponent(nr)}${param ? `?type=${param}` : ""}`;
  // de onderdelen met bestanden in dit dossier, met hun rijen
  const delen = (nr) => ONDERDELEN.filter((o) => o.param !== "kerndocumenten").map((o) => {
    const def = o.def();
    return { ...o, def, rijen: def.rijen().filter((x) => inDossier(x, nr)) };
  }).filter((o) => o.rijen.length);

  const DOSSIER_DEF = {
    tab: "dossiers", eenheid: "dossiers", knopLabel: "Details", pagina: (d) => href(d.nr),
    rijen: () => [...S.regels.dossiers().values()].filter((d) => !d.wet),
    datum: (d) => d.laatste, sleutel: (d) => d.nr,
    zoektekst: (d) => `${d.titel} ${d.officieel} ${d.nr}`,
    filters: { onderwerp: tagFilter((d, TH) => TH.dossier(d)) },
    kolommen: [
      { titel: true, kop: "Dossier", thCls: "ond", tdCls: "ond", tekst: (d) => d.titel, cel: (d) => `<a class="ltitel" href="${esc(href(d.nr))}">${esc(d.titel)}</a>` },
      tagKolom((d, TH) => TH.dossier(d)),
      { kop: "Bestanden", cel: (d) => nl(d.aantal) },
      { kop: "Kamerstuk", tdCls: "kamerstuk mono", cel: (d) => esc(d.nr) },
      { datum: true, kop: "Laatste activiteit" },
    ],
    detail: (d) => `<div class="mdetail">
        ${d.officieel !== d.titel ? `<p>${esc(d.officieel)}</p>` : ""}
        <div class="mstemming"><p class="mtelling">In dit dossier</p><ul class="mstappen">${delen(d.nr).map((o) => `<li><a href="${esc(href(d.nr, o.param))}">${esc(o.label)}</a> (${nl(o.rijen.length)})</li>`).join("")}</ul></div>
        ${mlinks(`<a class="knop" href="${esc(href(d.nr))}">Bekijk het dossier</a>`, bron(d))}
      </div>`,
  };
  // tweedekamer.nl heeft geen pagina per dossier (15 dec 2026); officielebekendmakingen.nl wel
  const bron = (d) => extLink(OB_DOSSIER(d.nr), "Alle Kamerstukken op officielebekendmakingen.nl");

  function dossierPagina(nr) {
    const d = S.regels.dossiers().get(nr), terug = kruimel([["Dossiers", "#dossiers"]]);
    if (!d) return `${terug}<h1>Dossier niet gevonden</h1><p>Van Kamerstuk ${esc(nr)} staan geen bestanden op deze site. ${extLink(OB_DOSSIER(nr), "Zoek het op officielebekendmakingen.nl")}</p>`;
    const tabs = delen(nr), actief = tabs.find((o) => o.param === (hashQuery().type || [])[0]) || tabs[0];
    const def = { ...actief.def, rijen: () => actief.rijen, adres: `dossiers/${encodeURIComponent(nr)}`, vast: `type=${actief.param}` };
    const kop = `${terug}
      <h1 class="wp-titel">${esc(d.titel)}</h1>
      <p class="wp-meta"><span>Kamerstuk <span class="mono">${esc(nr)}</span></span><span>laatste activiteit ${fmtKort(d.laatste)}</span>${bron(d)}${tagChips(S.TH.dossier(d))}${deelKnoppen(href(nr))}</p>`;
    const schak = `<nav class="schakelaar klein" aria-label="Onderdelen van dit dossier">${tabs.map((o) => `<a href="${esc(href(nr, o.param))}"${o === actief ? ' aria-current="page"' : ""}>${esc(o.label)}</a>`).join("")}</nav>`;
    return tabelPagina(def, kop, `${esc(actief.label)} bij Kamerstuk ${esc(nr)}; dezelfde tabel als op <a href="#${def.tab}">${esc(actief.alle)}</a>.`, "Zoeken", schak);
  }
  function dossiersPagina() {
    const nr = location.hash.slice(1).split("?")[0].split("/")[1];
    if (nr) return dossierPagina(decodeURIComponent(nr));
    return tabelPagina(DOSSIER_DEF, `<h1>Dossiers</h1><p>De mappen van de Kamer zelf: alle stukken over één plan of begroting onder één Kamerstuknummer. Zoek je alles over een onderwerp, kijk dan bij <a href="#onderwerpen">Onderwerpen</a>.</p>`, "Officiële Kamerstukdossiers met minstens één bestand op deze site.", "Zoek op titel of Kamerstuknummer", "", false,
      `<p class="kaartvoet"><a class="knop licht" href="#wetgeving">Wetsvoorstellen</a><a class="knop licht" href="#vragen">Kamervragen (horen niet bij een dossier)</a></p>`);
  }

  window.MRDossiers = { ONDERDELEN, dossiersPagina };
})();
