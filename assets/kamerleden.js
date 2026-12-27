/* MilieuRadar: Kamerleden (#kamerleden, sinds 23 dec 2026): de tabel met de 150 leden en de pagina per lid (#kamerleden/<nummer>) met zijn tijdlijn en
   dezelfde tabellen als de lijstpagina's. Wie wat deed: lidWerk(), lidVan() en rolVan() in regels.js. Geen rangorde, geen totaal en geen stemgedrag:
   de Kamer stemt per fractie. Laadt na documenten.js, voor dossiers.js (de tab op een themapagina) en app.js.
   Regels per pagina, eerst lezen: agent_docs/paginas/kamerleden.md. */
(function () {
  "use strict";
  const { S, deelKnoppen, esc, extLink, fmtKort, lidHref, lijstBlok, nl, tagChips } = window.MRKern;
  const { mlinks } = window.MRDocument;
  const { fractie, isDebat } = window.MRTags;
  const { docPad, hashQuery, leegCel, opVolgorde, itemHref, tabelPagina, tagFilter, tagKolom } = window.MRTabel;
  const { DEFS } = window.MRDocumenten;
  const { WET_DEF } = window.MRWetgeving;
  const { motieDef } = window.MRMoties;

  const GEEN = "Geen stukken of debatten over milieu op deze site.";
  const SOORTEN = ["debatten", "moties", "amendementen", "vragen"];
  // de gekozen onderwerpen (filter of themapagina): de getallen in de tabel tellen alleen die (opKeuze, aangeroepen door bindTabel)
  let _keuze = [];
  const werk = (l, soort) => { const w = S.regels.lidWerk(l.id)[soort]; return _keuze.length ? w.filter((i) => i.alle.some((t) => _keuze.includes(t))) : w; };
  const laatste = (l) => SOORTEN.flatMap((s) => werk(l, s)).map((i) => i.datum).sort().at(-1) || "";
  const alles = (l) => SOORTEN.flatMap((s) => S.regels.lidWerk(l.id)[s]);
  // de drie onderwerpen waar het lid het meest mee bezig is; TH.alle: alle onderwerpen en thema's, voor het filter
  const lidTags = (l, TH) => {
    if (TH === S.TH.alle) return [...new Set(alles(l).flatMap((i) => i.alle))];
    const n = new Map();
    for (const i of alles(l)) for (const t of i.tags) n.set(t, (n.get(t) || 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);
  };
  const nu = (l) => l.fracties.at(-1);
  // commissies die deze site volgt voorop, dan op alfabet
  const gevolgd = () => new Set(Object.values(S.data.config.sectoren).flatMap((s) => s.commissies || []).map((c) => c.toUpperCase()));
  const commissies = (l) => { const g = gevolgd(); return [...l.commissies].sort((a, b) => g.has(b.afkorting.toUpperCase()) - g.has(a.afkorting.toUpperCase())); };
  const namen = (l) => commissies(l).map((c) => c.naam).join(", ");
  const commissieCel = (l) => { const c = commissies(l); return c.length ? `<span title="${esc(namen(l))}">${esc(c.slice(0, 3).map((x) => x.afkorting).join(", "))}${c.length > 3 ? ` +${c.length - 3}` : ""}</span>` : leegCel("Geen vaste commissie"); };
  const periode = (f) => `${esc(f.fractie)} (${fmtKort(f.van)} tot ${fmtKort(f.tot)})`;
  const eerder = (l) => l.fracties.slice(0, -1).reverse().map(periode);
  // sinds wanneer iemand zonder onderbreking in de Kamer zit, ook na een overstap naar een andere fractie
  const sinds = (l) => { let i = l.fracties.length - 1; while (i > 0 && new Date(l.fracties[i].van) - new Date(l.fracties[i - 1].tot) <= 864e5) i--; return l.fracties[i].van; };
  const kamerlid = (l) => (l.nu ? `Kamerlid sinds ${fmtKort(sinds(l))}` : `Kamerlid tot ${fmtKort(nu(l).tot)}`);
  const tk = (l) => (l.link ? extLink(l.link, "Op tweedekamer.nl") : "");
  const getal = (kop, soort, sorteer) => ({ kop, cel: (l) => nl(werk(l, soort).length), ...(sorteer && { sorteer: soort, waarde: (l) => werk(l, soort).length }) });

  const KAMERLID_DEF = {
    tab: "kamerleden", titel: "Kamerleden", hint: "Zoek op naam, fractie of commissie", eenheid: "Kamerleden", knopLabel: "Details",
    voet: "Debatten: gehouden vergaderingen en gesprekken waarbij de Kamer het lid als deelnemer noemt. Moties, amendementen en Kamervragen: als indiener of medeindiener (c.s.).",
    pagina: (l) => lidHref(l), verwijzing: (l) => `${l.volledig} (${nu(l).fractie}), Tweede Kamerlid`,
    // op alfabet, zoals in het bestand
    rijen: () => (S.data.kamerleden || []).filter((l) => l.nu),
    opKeuze: (keuze) => { _keuze = keuze; },
    sleutel: (l) => l.id,
    zoektekst: (l) => `${l.volledig} ${l.naam} ${l.fracties.map((f) => f.fractie).join(" ")} ${l.commissies.map((c) => `${c.naam} ${c.afkorting}`).join(" ")}`,
    filters: {
      onderwerp: tagFilter(lidTags),
      fractie: { label: "Fractie", waarden: (l) => [fractie(nu(l).fractie)], orde: opVolgorde([]), tekst: (v) => esc(v) },
      commissie: { label: "Commissies", csv: namen, waarden: (l) => l.commissies.map((c) => c.naam), orde: opVolgorde([]), tekst: (v) => esc(v) },
    },
    kolommen: [
      { titel: true, kop: "Kamerlid", thCls: "ond", tdCls: "ond", tekst: (l) => l.volledig, cel: (l) => `<a class="ltitel" href="${esc(lidHref(l))}">${esc(l.volledig)}</a>` },
      { filter: "fractie", tdCls: "indiener", cel: (l) => esc(fractie(nu(l).fractie)) },
      { filter: "commissie", tdCls: "uitslag", cel: commissieCel },
      getal("Debatten", "debatten", true), getal("Moties", "moties"), getal("Amendementen", "amendementen"), getal("Kamervragen", "vragen"),
      tagKolom(lidTags),
      { kop: "Laatste", tdCls: "datum", csv: laatste, cel: (l) => (laatste(l) ? fmtKort(laatste(l)) : leegCel(GEEN)) },
    ],
    detail: (l) => `<p>${esc(l.naam)} · ${esc(nu(l).fractie)} · ${kamerlid(l)}</p>
        ${lijstBlok("Commissies", commissies(l).map((c) => esc(c.naam)))}
        ${lijstBlok("Eerder", eerder(l))}
        ${mlinks(`<a class="knop" href="${esc(lidHref(l))}">Alles van dit Kamerlid</a>`, tk(l))}`,
  };
  DEFS.push(KAMERLID_DEF);

  // een bestaande tabel met de rol van dit lid in plaats van de kolom Indiener; is het lid medeindiener (c.s.), dan staat de indiener eronder
  const metRol = (def, id) => {
    const { fractie: _, ...filters } = def.filters, rol = (z) => S.regels.rolVan(z, id);
    return { ...def, filters: { ...filters, rol: { label: "Rol", waarden: (z) => [rol(z)], orde: opVolgorde(["Indiener", "Medeindiener"]), tekst: (v) => esc(v) } },
      kolommen: def.kolommen.map((k) => (k.filter === "fractie" ? { filter: "rol", tdCls: "indiener", cel: (z) => `${esc(rol(z))}${rol(z) === "Medeindiener" ? `<span class="cel-staart">${k.cel(z)}</span>` : ""}` } : k)) };
  };
  const defVan = (tab) => DEFS.find((d) => d.tab === tab);
  function onderdelen(id) {
    const debat = defVan("debatten"), gesprek = defVan("gesprekken"), van = (a) => (isDebat(a) && debat.rijen().includes(a) ? debat : gesprek);
    const diende = (z) => !!S.regels.rolVan(z, id);
    return [
      { param: "moties", label: "Moties", def: metRol(motieDef("moties"), id), past: diende },
      { param: "amendementen", label: "Amendementen", def: metRol(motieDef("amendementen"), id), past: diende },
      { param: "kamervragen", label: "Kamervragen", def: metRol(defVan("vragen"), id), past: (r) => diende(r.vraag || r) },
      { param: "wetten", label: "Wetsvoorstellen", def: WET_DEF, past: diende },
      { param: "debatten", label: "Debatten", def: { ...debat, rijen: () => S.regels.lidWerk(id).debatten.map((i) => i.x), pagina: (a) => itemHref(van(a), a), detail: (a) => van(a).detail(a) }, past: () => true },
      { param: "toezeggingen", label: "Toezeggingen", def: defVan("toezeggingen"), past: (t) => (t.aan || []).some((i) => S.regels.lidVan(i)?.id === id) },
    ].map((o) => ({ ...o, rijen: o.def.rijen().filter(o.past) })).filter((o) => o.rijen.length);
  }

  function lidPagina(id, tijdlijn) {
    const l = (S.data.kamerleden || []).find((x) => x.id === id), pad = (...verder) => docPad("kamerleden", "Kamerleden", ...verder);
    if (!l) return `${pad(["Niet gevonden"])}<h1>Niet gevonden</h1><p>Dit Kamerlid staat niet op deze site.</p>`;
    const tabs = onderdelen(id), actief = tabs.find((o) => o.param === (hashQuery().type || [])[0]);
    const kop = `${pad([l.volledig, lidHref(l)], ...(actief ? [[actief.label]] : []))}
      <h1 class="wp-titel">${esc(l.volledig)}</h1>
      <p class="wp-meta"><span>${esc(nu(l).fractie)}</span><span>${kamerlid(l)}</span>${tk(l)}${tagChips(lidTags(l, S.TH))}${deelKnoppen(lidHref(l), KAMERLID_DEF.verwijzing(l))}</p>
      ${l.commissies.length ? `<p class="wp-meta"><span>Commissies: ${esc(namen(l))}</span></p>` : ""}
      ${l.fracties.length > 1 ? `<p class="wp-meta"><span>Eerder: ${eerder(l).join(", ")}</span></p>` : ""}`;
    if (!tabs.length) return `${kop}<p>${GEEN}</p>`;
    const href = (o) => lidHref(l, `?type=${o.param}`);
    const schak = `<nav class="schakelaar" aria-label="Onderdelen van dit Kamerlid"><a href="${esc(lidHref(l))}"${actief ? "" : ' aria-current="page"'}>Tijdlijn</a>${tabs.map((o) => `<a href="${esc(href(o))}"${o === actief ? ' aria-current="page"' : ""}>${esc(o.label)}</a>`).join("")}</nav>`;
    if (!actief) return tijdlijn(kop, schak, { lid: id });
    return tabelPagina({ ...actief.def, rijen: () => actief.rijen, adres: `kamerleden/${encodeURIComponent(id)}`, vast: `type=${actief.param}` }, kop, "", "Zoek in deze lijst", schak);
  }
  function kamerledenPagina(tijdlijn) {
    const id = location.hash.slice(1).split("?")[0].split("/")[1];
    return id ? lidPagina(decodeURIComponent(id), tijdlijn) : window.MRTabel.kolomPagina(KAMERLID_DEF);
  }

  window.MRKamerleden = { kamerledenPagina };
})();
