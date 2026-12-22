/* MilieuRadar: Kerndocumenten (#kerndocumenten/<groep>): de tabel per groep, de uitgeklapte rij, en de begrotingscyclus. kdData() leest ook Geldende wetten (wetgeving.js).
   Laadt na tabel.js en document.js, voor wetgeving.js. */
(function () {
  "use strict";
  const { S, VANDAAG, bronSpan, esc, extLink, fmtKort, hoofd, lijstBlok, motiesEnAmendementen, isVervangen, nl, onderwerpZin, onthoud, stukHref, uniek } = window.MRKern;
  const { EU_GROEPEN, EU_STATUS, comNummer, euGroep, euHerzien, euNoemt, euTermijn, euZoektekst } = window.MRRegels;
  const { EUR_LEX, dagNL, motieHref, stukSoort, typeNaam } = window.MRTags;
  const { docKnop, docRegel, mlinks } = window.MRDocument;
  const { hashQuery, kolomPagina, leegCel, opVolgorde, schakelaar, tagFilter, tagKolom } = window.MRTabel;
  /* ---------- Kerndocumenten (#documenten) ----------
     Vaste documenten voor beleidsonderzoek (data/kerndocumenten.json) plus de begrotingsstukken uit de Kamerdata
     (data/tk/begrotingen.json), in het tabelpatroon van Moties & Amendementen: een schakelaar met een tab per groep
     (#documenten/<groep>) en één tabel. Per reeks de nieuwste editie; eerdere edities staan in de uitgeklapte rij.
     Begrotingen en jaarverslagen zijn een rij per hoofdstuk. Groepen met pagina "wetgeving" staan op Wetgeving
     (Geldende wetten), groepen met verborgen: true nergens (dat filtert MRTags.kerndocumenten al). */
  let _kd = null;
  function kdData() {
    if (_kd && _kd.bron === S.data.kerndocumenten) return _kd;
    const { alle, groepen, reeksen } = S.regels.kerndoc();
    // naam per begrotingshoofdstuk (XII: Infrastructuur en Waterstaat)
    const hoofdstukNaam = new Map((S.data.begrotingen || []).filter((b) => b.hoofdstuk && b.naam).map((b) => [b.hoofdstuk, b.naam]));
    return (_kd = { bron: S.data.kerndocumenten, alle, groepen, reeksen, hoofdstukNaam });
  }
  // tabs op Kerndocumenten: alle zichtbare groepen behalve die op een andere pagina staan
  const kdTabs = () => kdData().groepen.filter((g) => !g.pagina);
  // "Kamerstuk 37020 XII" -> "37020-XII"; andere kenmerken (ECLI, BWBR, documentnummer) zoals ze zijn
  const kdKenmerk = (k) => String(k || "").replace(/^Kamerstuk /, "").replace(/^(\d+) ([A-Z]+)$/, "$1-$2");
  const kdBron = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ""); return h === "tweedekamer.nl" ? "Op tweedekamer.nl" : `Op ${h}`; } catch (e) { return "Bekijk het document"; } };
  const kdVerwijzing = (d) => window.MRTags.kdVerwijzing(d, d.datum && fmtKort(d.datum));
  function kerndocDef(groep) {
    if (groep === "eu") return EU_DEF;
    const K = kdData();
    const tagsKd = (d, TH) => TH.kerndoc(d);
    const groepLabel = new Map(K.groepen.map((g) => [g.id, g.label]));
    const hoofdstukken = (S.data.config.kerndocumenten?.hoofdstukken) || [];
    const filters = {
      onderwerp: tagFilter(tagsKd),
      soort: { label: "Soort", waarden: (d) => [d.soort || "Document"], orde: opVolgorde(["Nota", "Begroting", "Jaarverslag", "Wetsvoorstel"]), tekst: (v) => esc(v) },
      // meer uitgevers ("RIVM en WUR", "PBL, RIVM en WUR") tellen elk apart; "e.a." valt weg
      uitgever: { label: "Uitgever", waarden: (d) => (d.uitgever ? d.uitgever.replace(/\s+e\.a\.$/, "").split(/, | en /) : [""]), orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    };
    if (groep === "rapporten") delete filters.soort;
    if (groep === "begroting") filters.hoofdstuk = { label: "Hoofdstuk", waarden: (d) => [d.hoofdstuk || ""], orde: opVolgorde(["", ...hoofdstukken]),
      tekst: (v) => (v ? `<span class="mono">${esc(v)}</span> ${esc(K.hoofdstukNaam.get(v) || "")}` : "Rijksbreed") };
    if (!groep) filters.groep = { label: "Groep", waarden: (d) => [d.groep], orde: opVolgorde(K.groepen.map((g) => g.id)), tekst: (v) => esc(groepLabel.get(v) || v) };
    const kolommen = [
      { titel: true, kop: groep === "rapporten" ? "Rapport" : "Document", thCls: "ond", tdCls: "ond", tekst: (d) => d.titel },
      ...(groep ? [] : [{ filter: "groep", tdCls: "uitslag", cel: (d) => esc(groepLabel.get(d.groep) || "") }]),
      ...(groep === "rapporten" ? [] : [{ filter: "soort", tdCls: "uitslag", cel: (d) => esc(d.soort || "Document") }]),
      ...(groep === "begroting" ? [{ filter: "hoofdstuk", tdCls: "kamerstuk mono", cel: (d) => (d.hoofdstuk ? `<span title="${esc(K.hoofdstukNaam.get(d.hoofdstuk) || "")}">${esc(d.hoofdstuk)}</span>` : leegCel("Rijksbreed")) }] : []),
      { filter: "uitgever", tdCls: "ministerie", cel: (d) => (d.uitgever ? esc(d.uitgever) : leegCel("Onbekend")) },
      tagKolom(tagsKd),
      ...(groep === "rapporten" ? [] : [{ kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (d) => (d.kenmerk ? `<span title="${esc(d.kenmerk)}">${esc(kdKenmerk(d.kenmerk))}</span>` : leegCel("Geen kenmerk")) }]),
      { datum: true, kop: "Datum" },
    ];
    return {
      tab: groep ? `kerndocumenten/${groep}` : "kerndocumenten", titel: groepLabel.get(groep) || "Kerndocumenten", hint: "Zoek op titel, uitgever of kenmerk",
      geenPagina: true, verwijzing: kdVerwijzing, eenheid: "kerndocumenten", knopLabel: "Details",
      rijen: () => K.reeksen.filter((d) => (groep ? d.groep === groep : K.groepen.some((g) => g.id === d.groep))),
      datum: (d) => d.datum, sleutel: (d) => d.id,
      zoektekst: (d) => [d.titel, d.afkorting, d.uitgever, d.kenmerk, kdKenmerk(d.kenmerk), d.soort, d.document, d.documentSoort, d.hoofdstuk, K.hoofdstukNaam.get(d.hoofdstuk), ...(d.eerder || []).map((e) => e.titel)].filter(Boolean).join(" "),
      filters, kolommen, detail: kdDetail,
    };
  }
  // uitgeklapte rij: kenmerken, eerdere edities en de links
  function kdDetail(d) {
    const kenm = [d.kenmerk ? (/^Kamerstuk /.test(d.kenmerk) ? `Kamerstuk <span class="mono">${esc(kdKenmerk(d.kenmerk))}</span>` : `<span class="mono">${esc(d.kenmerk)}</span>`) : "", d.document && d.document !== d.kenmerk ? `document <span class="mono">${esc(d.document)}</span>` : "",
      d.documentSoort ? esc(d.documentSoort.toLowerCase()) : "", d.datum ? `verschenen ${fmtKort(d.datum)}` : "", d.uitgever ? esc(d.uitgever) : ""].filter(Boolean);
    const eerder = d.eerder || [];
    const ed = (e) => `${e.datum ? `<span class="datum">${fmtKort(e.datum)}</span> ` : ""}${docRegel({ ...e, id: e.document, link: e.url, verwijzing: kdVerwijzing({ uitgever: d.uitgever, groep: d.groep, ...e }) }, e.titel, e.kenmerk ? ` <span class="muted mono">${esc(kdKenmerk(e.kenmerk))}</span>` : "")}`;
    return `${kenm.length ? `<p>${kenm.join(" · ")}</p>` : ""}
      ${lijstBlok("Bij Kamerbrief", d.brief ? [`${extLink(d.brief.link, d.brief.titel)} <span class="muted mono">${esc(d.brief.id)}</span>`] : [])}
      ${lijstBlok(eerder.length === 1 ? "Eerdere editie" : `Eerdere edities (${nl(eerder.length)})`, eerder.map(ed))}
      ${mlinks(docKnop({ ...d, id: d.document, link: d.url }, "Bekijk het origineel", ""), `${extLink(d.url, kdBron(d.url))}${(d.links || []).map((l) => extLink(l.url, l.tekst)).join("")}`)}`;
  }
  /* ---------- EU-wetgeving (#kerndocumenten/eu, sinds 22 dec 2026) ----------
     De EU-wetten waar Nederland zich aan moet houden: een pagina per soort (euPagina()), op een themapagina samen onder een kop per soort (EU_DEF). Wat er in Nederland nog loopt: S.regels.euStand();
     lopende voorstellen van de Commissie: data/tk/europa.json (pipeline/europa.py). */
  const euOpen = (d) => S.regels.euStand(d, VANDAAG), herzien = (d) => euHerzien(d, S.data.europa);
  const euStap = (o) => (o.stap ? `${o.status} (${o.stap})` : o.status);
  // "Richtlijn (EU) 2024/1799" -> "(EU) 2024/1799": de soort staat al op de knop of in de kop
  const euNummer = (d) => d.kenmerk.replace(/^(Richtlijn|Verordening|Besluit|Aanbeveling) /, "");
  function euTermijnCel(d) {
    const t = euTermijn(d, euOpen(d), VANDAAG);
    if (!t) return leegCel("Geen termijn die nog loopt");
    return t.gemist ? `<span class="badge termijn alarm" title="${esc(hoofd(t.tekst))}; er loopt in Nederland nog een voorstel">${fmtKort(t.datum)}</span>` : `<span title="${esc(hoofd(t.tekst))}">${fmtKort(t.datum)}</span>`;
  }
  const EU_DEF = {
    tab: "kerndocumenten/eu", titel: "EU-wetgeving", hint: "Zoek op naam of nummer",
    voet: "EU-wetten over milieu waar Nederland zich aan moet houden, met de hand gekozen; bij besluiten en adviezen alleen die over Nederland. Een richtlijn zet Nederland om in eigen regels, een verordening geldt direct. Nu in Nederland: wetsvoorstellen, AMvB's en plannen die nog lopen en die de EU-wet in hun titel noemen of er met de hand aan zijn gekoppeld. Een rode EU-termijn is verstreken terwijl het Nederlandse voorstel nog loopt. Wordt herzien: voorstellen van de Europese Commissie die nog niet zijn aangenomen, uit EUR-Lex.",
    geenPagina: true, verwijzing: kdVerwijzing, eenheid: "EU-wetten", knopLabel: "Details", gedeeld: ["onderwerp"],
    rijen: () => S.regels.euWetten(VANDAAG), groep: (d) => EU_GROEPEN[euGroep(d)][1],
    datum: () => "", sleutel: (d) => d.id, // zonder datum laat tabelVolgorde de volgorde van euWetten() staan
    zoektekst: (d) => euZoektekst(d, S.data.europa),
    filters: {
      onderwerp: tagFilter((d, TH) => TH.kerndoc(d)),
      status: { label: "Nu in Nederland", csv: (d) => euOpen(d).map(euStap).join(", "), waarden: (d) => { const s = uniek(euOpen(d).map((o) => o.status)); return s.length ? s : [""]; }, orde: opVolgorde(EU_STATUS), tekst: (v) => esc(v || "Geen besluit bekend") },
      herzien: { label: "Wordt herzien", csv: (d) => herzien(d).map((v) => comNummer(v.celex)).join(", "), waarden: (d) => [herzien(d).length ? "Ja" : "Nee"], orde: opVolgorde(["Ja", "Nee"]), tekst: (v) => esc(v) },
    },
    kolommen: [
      { titel: true, kop: "Wet", thCls: "ond", tdCls: "ond", tekst: (d) => d.titel },
      { filter: "status", tdCls: "uitslag", cel: (d) => {
        const o = euOpen(d), meer = o.length > 1 ? `en nog ${o.length - 1}` : "";
        return o.length ? `${esc(o[0].status)}<span class="cel-staart">${esc([o[0].stap, meer].filter(Boolean).join(", "))}</span>` : leegCel("Geen besluit bekend");
      } },
      { filter: "herzien", tdCls: "datum", cel: (d) => { const v = herzien(d); return v.length ? `${fmtKort(v[0].datum)}<span class="cel-staart">${esc(comNummer(v[0].celex))}${v.length > 1 ? `, en nog ${v.length - 1}` : ""}</span>` : leegCel("Geen lopend voorstel"); } },
      tagKolom((d, TH) => TH.kerndoc(d)),
      { kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts", csv: (d) => d.kenmerk, cel: (d) => `<span class="mono">${esc(euNummer(d))}</span>${d.type ? `<span class="cel-staart">${esc(d.type)}</span>` : ""}` },
      { kop: "EU-termijn", thCls: "rechts", tdCls: "datum rechts", cel: euTermijnCel },
    ],
    detail: euDetail,
  };
  // #kerndocumenten/eu: een pagina per soort (Tobias, 22 dec 2026) met een tweede rij knoppen; de soort staat in het adres (?soort=Richtlijn, de eerste zonder).
  // Een link naar een wet (?open=<id>) heeft geen soort nodig: dan is het de soort van die wet.
  function euPagina() {
    const q = hashQuery(), wet = q.open && EU_DEF.rijen().find((d) => d.id === q.open[0]);
    const i = wet ? euGroep(wet) : Math.max(0, EU_GROEPEN.findIndex(([s]) => s === q.soort?.[0]));
    const adres = ([s], n) => (n ? `${EU_DEF.tab}?soort=${s}` : EU_DEF.tab);
    const def = { ...EU_DEF, groep: null, eenheid: EU_GROEPEN[i][1].toLowerCase(), vast: i ? `soort=${EU_GROEPEN[i][0]}` : "", rijen: () => EU_DEF.rijen().filter((d) => euGroep(d) === i),
      soorten: schakelaar("Soort EU-wetgeving", EU_GROEPEN.map((g, n) => [adres(g, n), g[1]]), adres(EU_GROEPEN[i], i)) };
    return kolomPagina(def);
  }
  // moties, amendementen, Kamerbrieven, Kamervragen, vergaderingen en toezeggingen die de EU-wet in hun titel of tekst noemen, nieuwste eerst: [datum, soort, tekst, adres]
  function euInKamer(d) {
    const noemt = euNoemt(d), uit = [];
    for (const z of motiesEnAmendementen()) if (!isVervangen(z) && noemt(z.onderwerp)) uit.push([z.gestartOp, z.soort, onderwerpZin(z), motieHref(z)]);
    for (const x of S.data.stukken) if (noemt(x.onderwerp || x.titel)) uit.push([x.datum, stukSoort(x), x.onderwerp || x.titel, stukHref(x)]);
    for (const a of S.data.activiteiten) if (a.Datum && noemt(a.Onderwerp)) uit.push([dagNL(new Date(a.Datum)), typeNaam(a.Soort), a.Onderwerp, `#agenda/a-${a.Nummer}`]);
    for (const t of S.data.toezeggingen) if (S.TH.alle.toezegging(t).length && noemt(t.tekst)) uit.push([t.datum.slice(0, 10), "Toezegging", t.tekst.replace(/\s+/g, " "), `#toezeggingen?open=${encodeURIComponent(t.nummer)}`]);
    return uit.sort((a, b) => b[0].localeCompare(a[0]));
  }
  function euDetail(d) {
    const open = euOpen(d), kamer = euInKamer(d), kort = (t) => (t.length <= 160 ? t : t.slice(0, 161).replace(/[,;:]?\s\S*$/, "") + " …");
    const dag = (x) => (x ? `<span class="datum">${fmtKort(x)}</span> ` : "");
    const stand = (o) => (o.plan ? `${o.plan === d.standpunt ? "" : `${esc(o.status)}: `}${extLink(o.adres, o.tekst)}${o.plan.bron ? `${o.datum ? `, ${fmtKort(o.datum)}` : ""} (${bronSpan(o.plan)})` : `, ${fmtKort(o.datum)}`}` : `${esc(euStap(o))}: <a href="${esc(o.adres)}">${esc(kort(hoofd(o.tekst)))}</a>`);
    return `${lijstBlok(/^(Richtlijn|Verordening)$/.test(d.soort) ? "Wat de wet verplicht" : "Inhoud", [esc(d.verplicht)])}
      ${lijstBlok("EU-termijn", (d.termijnen || []).map((t) => `${dag(t.datum)}${esc(t.tekst)}${t.bron ? ` (${bronSpan(t)})` : ""}`))}
      ${lijstBlok("Nu in Nederland", open.length ? open.map(stand) : [`<span class="muted">Geen wetsvoorstel, AMvB of plan gevonden dat nog loopt</span>`])}
      ${lijstBlok("Kamerbrief", (d.bronnen || []).map((b) => `${dag(b.datum)}${extLink(b.url, b.tekst)}`))}
      ${lijstBlok("Wordt herzien", herzien(d).map((v) => `${dag(v.datum)}${extLink(EUR_LEX(v.celex), comNummer(v.celex))} <span class="muted">${esc(euVoorstelTitel(v.titel))}</span>`))}
      ${lijstBlok("In de Kamer", kamer.slice(0, 5).map(([datum, soort, tekst, adres]) => `${dag(datum)}${esc(soort)}: <a href="${esc(adres)}">${esc(kort(hoofd(tekst)))}</a>`))}
      ${mlinks(kamer.length ? `<a class="knop" href="#zoeken?q=${encodeURIComponent(d.titel.replace(/ \(.*$/, ""))}">Zoek in heel milieuradar</a>` : "", extLink(d.url, d.celex ? "Op EUR-Lex" : kdBron(d.url)))}`;
  }
  // de officiële titel zonder "Voorstel voor een RICHTLIJN VAN HET EUROPEES PARLEMENT EN DE RAAD"
  const euVoorstelTitel = (t) => { const s = (t || "").replace(/^Voorstel voor (?:een )?(?:richtlijn|verordening|besluit) van (?:het europees parlement en )?(?:van )?de raad\s*/i, ""); return s.length <= 200 ? s : s.slice(0, 201).replace(/[,;:]?\s\S*$/, "") + " …"; };
  // de groep uit het adres (#kerndocumenten/<groep>); onbekend of leeg: de eerste
  function kdGroep() {
    const tabs = kdTabs(), gevraagd = location.hash.slice(1).split("?")[0].split("/")[1];
    return (tabs.find((g) => g.id === gevraagd) || tabs[0] || {}).id;
  }
  // elke groep is een eigen pagina (menu Documenten); de titel is de naam van de groep, zonder ondertitel (Tobias, 23 nov 2026)
  function kerndocumentenPagina() {
    const groep = kdGroep();
    if (groep === "eu") return euPagina();
    return kolomPagina(kerndocDef(groep), groep === "begroting" ? begrotingscyclus() : "");
  }
  // Begrotingen: de begrotingscyclus (MRTags.begrotingsMomenten) als de vijf stappen van de wetsfase, met het volgende moment eronder
  function begrotingscyclus() {
    const { jaar, stappen } = window.MRTags.begrotingsMomenten(S.data, window.MRTags.dagNL(new Date()));
    const rijen = new Set(kdData().reeksen.map((d) => d.id)), nu = stappen.findIndex((s) => !s.klaar);
    const kort = (d) => fmtKort(d).replace(/ \d{4}$/, "");
    const datum = (s) => {
      if (!s.datum) return "nog niet gepland";
      if (s.tot && s.tot !== s.datum) return `${s.datum.slice(0, 4) === s.tot.slice(0, 4) ? kort(s.datum) : fmtKort(s.datum)} tot ${fmtKort(s.tot)}`;
      return `${s.uiterlijk && !s.klaar ? "uiterlijk " : ""}${fmtKort(s.datum)}`;
    };
    const naam = (s) => { const id = s.doc && `${s.doc.soort}-${s.doc.jaar}`; return id && rijen.has(id) ? `<a href="#kerndocumenten/begroting?open=${encodeURIComponent(id)}">${esc(s.naam)}</a>` : esc(s.naam); };
    const volgende = stappen[nu];
    const debatten = stappen[1].debatten;
    return `<h2>Begrotingscyclus ${jaar}-${jaar + 1}</h2>
      <ol class="wfasen" aria-label="Begrotingscyclus">${stappen.map((s, i) => `<li class="${s.klaar ? "klaar" : i === nu ? "nu" : ""}"${i === nu ? ` aria-current="step"` : ""}>${naam(s)}<span class="wf-datum">${datum(s)}</span></li>`).join("")}</ol>
      ${volgende?.wet ? `<div class="wp-stap"><p class="k">Volgende moment</p><p class="wp-stapnaam">${esc(volgende.naam)} ${volgende.datum.slice(0, 4)}</p>
        <p class="wp-stapmeta"><span class="datum">${datum(volgende)}</span>${window.MRKern.bronSpan(volgende.wet)}</p></div>` : ""}
      ${debatten.length ? `<p class="small muted">Begrotingsbehandelingen: ${debatten.map((d) => `<a href="#agenda/a-${esc(d.nummer)}">${esc(d.naam)}</a> ${kort(d.datum, true)}`).join(", ")}</p>` : ""}`;
  }

  window.MRKerndocumenten = { kdData, kdVerwijzing, kerndocDef, kdDetail, kdGroep, kerndocumentenPagina };
})();
