/* MilieuRadar: Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak en EU-wetgeving: de tabel per groep, de uitgeklapte rij, en de begrotingscyclus.
   achtergrondData() leest ook Relevante wetten (wetgeving.js). Laadt na tabel.js en document.js, voor wetgeving.js.
   Regels per pagina, eerst lezen: agent_docs/paginas/achtergrond.md. */
(function () {
  "use strict";
  const { S, VANDAAG, bronSpan, esc, extLink, fmtKort, hoofd, laadFout, lijstBlok, motiesEnAmendementen, isVervangen, nl, onderwerpZin, onthoud, stukHref, uniek } = window.MRKern;
  const { EU_GROEPEN, EU_STATUS, comNummer, euGroep, euHerzien, euNoemt, euTermijn, euZoektekst } = window.MRRegels;
  const { ACHTERGROND_PAGINA, EUR_LEX, achtergrondHref, begrotingsMomenten, dagNL, motieHref, stukSoort, typeNaam } = window.MRTags;
  const { docKnop, docRegel, mlinks } = window.MRDocument;
  const { hashQuery, kolomPagina, leegCel, opVolgorde, schakelaar, tagFilter, tagKolom } = window.MRTabel;
  /* Vaste documenten voor beleidsonderzoek (data/achtergrond.json) plus de begrotingsstukken uit de Kamerdata (data/tk/begrotingen.json):
     een pagina per groep (MRTags.ACHTERGROND_PAGINA), in het gewone tabelpatroon. Per reeks de nieuwste editie; eerdere edities staan in de
     uitgeklapte rij. Begrotingen en jaarverslagen zijn een rij per hoofdstuk. Groepen met pagina "wetgeving" staan op Relevante wetten,
     groepen met verborgen: true nergens (dat filtert MRTags.achtergrond al). */
  let _achtergrond = null;
  function achtergrondData() {
    if (_achtergrond && _achtergrond.bron === S.data.achtergrond) return _achtergrond;
    const { alle, groepen, reeksen } = S.regels.achtergrond();
    // naam per begrotingshoofdstuk (XII: Infrastructuur en Waterstaat)
    const hoofdstukNaam = new Map((S.data.begrotingen || []).filter((b) => b.hoofdstuk && b.naam).map((b) => [b.hoofdstuk, b.naam]));
    return (_achtergrond = { bron: S.data.achtergrond, alle, groepen, reeksen, hoofdstukNaam });
  }
  // "Kamerstuk 37020 XII" -> "37020-XII"; andere kenmerken (ECLI, BWBR, documentnummer) zoals ze zijn
  const kortKenmerk = (k) => String(k || "").replace(/^Kamerstuk /, "").replace(/^(\d+) ([A-Z]+)$/, "$1-$2");
  const bronNaam = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ""); return h === "tweedekamer.nl" ? "Op tweedekamer.nl" : `Op ${h}`; } catch (e) { return "Bekijk het document"; } };
  const achtergrondVerwijzing = (d) => window.MRTags.achtergrondVerwijzing(d, d.datum && fmtKort(d.datum));
  const EENHEID = { kabinet: "kabinetsplannen", begroting: "begrotingsstukken", rapporten: "rapporten", rechtspraak: "uitspraken" };
  function achtergrondDef(groep) {
    if (groep === "eu") return EU_DEF;
    const K = achtergrondData();
    const tags = (d, TH) => TH.achtergrond(d);
    const hoofdstukken = (S.data.config.begrotingen?.hoofdstukken) || [];
    const filters = {
      onderwerp: tagFilter(tags),
      soort: { label: "Soort", waarden: (d) => [d.soort || "Document"], orde: opVolgorde(["Nota", "Begroting", "Jaarverslag", "Wetsvoorstel"]), tekst: (v) => esc(v) },
      // meer uitgevers ("RIVM en WUR", "PBL, RIVM en WUR") tellen elk apart; "e.a." valt weg
      uitgever: { label: "Uitgever", waarden: (d) => (d.uitgever ? d.uitgever.replace(/\s+e\.a\.$/, "").split(/, | en /) : [""]), orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    };
    if (groep === "rapporten") delete filters.soort;
    if (groep === "begroting") filters.hoofdstuk = { label: "Hoofdstuk", waarden: (d) => [d.hoofdstuk || ""], orde: opVolgorde(["", ...hoofdstukken]),
      tekst: (v) => (v ? `<span class="mono">${esc(v)}</span> ${esc(K.hoofdstukNaam.get(v) || "")}` : "Rijksbreed") };
    const kolommen = [
      { titel: true, kop: groep === "rapporten" ? "Rapport" : "Document", thCls: "ond", tdCls: "ond", tekst: (d) => d.titel },
      ...(groep === "rapporten" ? [] : [{ filter: "soort", tdCls: "uitslag", cel: (d) => esc(d.soort || "Document") }]),
      ...(groep === "begroting" ? [{ filter: "hoofdstuk", tdCls: "kamerstuk mono", cel: (d) => (d.hoofdstuk ? `<span title="${esc(K.hoofdstukNaam.get(d.hoofdstuk) || "")}">${esc(d.hoofdstuk)}</span>` : leegCel("Rijksbreed")) }] : []),
      { filter: "uitgever", tdCls: "ministerie", cel: (d) => (d.uitgever ? esc(d.uitgever) : leegCel("Onbekend")) },
      tagKolom(tags),
      ...(groep === "rapporten" ? [] : [{ kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (d) => (d.kenmerk ? `<span title="${esc(d.kenmerk)}">${esc(kortKenmerk(d.kenmerk))}</span>` : leegCel("Geen kenmerk")) }]),
      { datum: true, kop: "Datum" },
    ];
    return {
      tab: ACHTERGROND_PAGINA[groep], titel: K.groepen.find((g) => g.id === groep)?.label || hoofd(EENHEID[groep]), /* de themapagina's vragen dit ook als achtergrond.json niet laadde */ hint: "Zoek op titel, uitgever of kenmerk",
      geenPagina: true, verwijzing: achtergrondVerwijzing, eenheid: EENHEID[groep], knopLabel: "Details",
      rijen: () => K.reeksen.filter((d) => d.groep === groep),
      datum: (d) => d.datum, sleutel: (d) => d.id,
      zoektekst: (d) => [d.titel, d.afkorting, d.uitgever, d.kenmerk, kortKenmerk(d.kenmerk), d.soort, d.document, d.documentSoort, d.hoofdstuk, K.hoofdstukNaam.get(d.hoofdstuk), ...(d.eerder || []).map((e) => e.titel)].filter(Boolean).join(" "),
      filters, kolommen, detail: achtergrondDetail,
    };
  }
  // de knop die het document hier opent, met de naam van het stuk; van het Belastingplan staat de toelichting in de data
  const LEES = { Nota: "de nota", Plan: "het plan", Begroting: "de begroting", Jaarverslag: "het jaarverslag", Wetsvoorstel: "de memorie van toelichting", Rapport: "het rapport", Advies: "het advies", Werkprogramma: "het werkprogramma" };
  // uitgeklapte rij: kenmerken, eerdere edities en de links
  function achtergrondDetail(d) {
    const kenm = [d.kenmerk ? (/^Kamerstuk /.test(d.kenmerk) ? `Kamerstuk <span class="mono">${esc(kortKenmerk(d.kenmerk))}</span>` : `<span class="mono">${esc(d.kenmerk)}</span>`) : "", d.document && d.document !== d.kenmerk ? `document <span class="mono">${esc(d.document)}</span>` : "",
      d.documentSoort ? esc(d.documentSoort.toLowerCase()) : "", d.datum ? `verschenen ${fmtKort(d.datum)}` : "", d.uitgever ? esc(d.uitgever) : ""].filter(Boolean);
    const eerder = d.eerder || [];
    const ed = (e) => `${e.datum ? `<span class="datum">${fmtKort(e.datum)}</span> ` : ""}${docRegel({ ...e, id: e.document, link: e.url, verwijzing: achtergrondVerwijzing({ uitgever: d.uitgever, groep: d.groep, ...e }) }, e.titel, e.kenmerk ? ` <span class="muted mono">${esc(kortKenmerk(e.kenmerk))}</span>` : "")}`;
    return `${kenm.length ? `<p>${kenm.join(" · ")}</p>` : ""}
      ${lijstBlok("Bij Kamerbrief", d.brief ? [`${extLink(d.brief.link, d.brief.titel)} <span class="muted mono">${esc(d.brief.id)}</span>`] : [])}
      ${lijstBlok(eerder.length === 1 ? "Eerdere editie" : `Eerdere edities (${nl(eerder.length)})`, eerder.map(ed))}
      ${mlinks(docKnop({ ...d, id: d.document, link: d.url }, `Lees ${LEES[d.soort] || "het document"}`, ""), `${extLink(d.url, bronNaam(d.url))}${(d.links || []).map((l) => extLink(l.url, l.tekst)).join("")}`)}`;
  }
  /* ---------- EU-wetgeving (#eu-wetgeving, sinds 22 dec 2026) ----------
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
    tab: "eu-wetgeving", titel: "EU-wetgeving", hint: "Zoek op naam of nummer",
    voet: "EU-wetten over milieu waar Nederland zich aan moet houden, met de hand gekozen; bij besluiten en adviezen alleen die over Nederland. Een richtlijn zet Nederland om in eigen regels, een verordening geldt direct. Nu in Nederland: wetsvoorstellen, AMvB's en plannen die nog lopen en die de EU-wet in hun titel noemen of er met de hand aan zijn gekoppeld. Een rode EU-termijn is verstreken terwijl het Nederlandse voorstel nog loopt. Wordt herzien: voorstellen van de Europese Commissie die nog niet zijn aangenomen, uit EUR-Lex.",
    geenPagina: true, verwijzing: achtergrondVerwijzing, eenheid: "EU-wetten", knopLabel: "Details",
    rijen: () => S.regels.euWetten(VANDAAG), groep: (d) => EU_GROEPEN[euGroep(d)][1],
    datum: () => "", sleutel: (d) => d.id, // zonder datum laat tabelVolgorde de volgorde van euWetten() staan
    zoektekst: (d) => euZoektekst(d, S.data.europa),
    filters: {
      onderwerp: tagFilter((d, TH) => TH.achtergrond(d)),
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
      tagKolom((d, TH) => TH.achtergrond(d)),
      { kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts", csv: (d) => d.kenmerk, cel: (d) => `<span class="mono">${esc(euNummer(d))}</span>${d.type ? `<span class="cel-staart">${esc(d.type)}</span>` : ""}` },
      { kop: "EU-termijn", thCls: "rechts", tdCls: "datum rechts", cel: euTermijnCel },
    ],
    detail: euDetail,
  };
  // #eu-wetgeving: een pagina per soort (Tobias, 22 dec 2026) met een tweede rij knoppen; de soort staat in het adres (?soort=Richtlijn, de eerste zonder).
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
      ${mlinks(kamer.length ? `<a class="knop" href="#zoeken?q=${encodeURIComponent(d.titel.replace(/ \(.*$/, ""))}">Zoek in heel milieuradar</a>` : "", extLink(d.url, d.celex ? "Op EUR-Lex" : bronNaam(d.url)))}`;
  }
  // de officiële titel zonder "Voorstel voor een RICHTLIJN VAN HET EUROPEES PARLEMENT EN DE RAAD"
  const euVoorstelTitel = (t) => { const s = (t || "").replace(/^Voorstel voor (?:een )?(?:richtlijn|verordening|besluit) van (?:het europees parlement en )?(?:van )?de raad\s*/i, ""); return s.length <= 200 ? s : s.slice(0, 201).replace(/[,;:]?\s\S*$/, "") + " …"; };
  // elke groep is een eigen pagina (menu Documenten)
  const achtergrondPagina = (groep) => (!achtergrondData().groepen.length ? laadFout("Deze pagina kon niet worden geladen") : groep === "eu" ? euPagina() : kolomPagina(achtergrondDef(groep), groep === "begroting" ? begrotingscyclus() : ""));
  // Begrotingen: de begrotingscyclus (MRTags.begrotingsMomenten) als een strook met vijf momenten op volgorde: wanneer, wat, en de stukken of debatten die erbij horen.
  // Het eerstvolgende moment is het blok met de groene rand; is de cyclus rond (na de Voorjaarsnota), dan staat de volgende er al
  function begrotingscyclus() {
    let c = begrotingsMomenten(S.data, VANDAAG);
    if (c.stappen.every((s) => s.klaar)) c = begrotingsMomenten(S.data, c.volgende);
    const { jaar, stappen } = c, rijen = achtergrondDef("begroting").rijen(), nu = stappen.findIndex((s) => !s.klaar);
    const kort = (d) => fmtKort(d).replace(/ \d{4}$/, "");
    const datum = (s) => {
      if (!s.datum) return "nog niet gepland";
      if (s.tot && s.tot !== s.datum) return `${s.datum.slice(0, 4) === s.tot.slice(0, 4) ? kort(s.datum) : fmtKort(s.datum)} tot ${fmtKort(s.tot)}`;
      return `${s.uiterlijk && !s.klaar ? "uiterlijk " : ""}${fmtKort(s.datum)}`;
    };
    const rij = (d) => (d ? [`<a href="${esc(achtergrondHref(d))}">${esc(d.titel)}</a>`] : []);
    const groep = (soort, jr, veel) => { const n = rijen.filter((d) => d.soort === soort && d.rol && d.jaar === jr).length; return n ? [`<a href="#begrotingen?soort=${soort}">${nl(n)} ${veel}</a>`] : []; };
    const stuk = (s) => rij(s.doc && rijen.find((d) => d.document === s.doc.document));
    const bij = [
      (s) => (s.doc ? [...stuk(s), ...rij(rijen.find((d) => d.reeks === "belastingplan" && d.jaar === jaar + 1)), ...groep("Begroting", jaar + 1, "begrotingen")] : []),
      (s) => s.debatten.map((d) => `<a href="#agenda/a-${esc(d.nummer)}">${esc(d.naam)}</a> <span class="datum">${kort(d.datum)}</span>`),
      stuk,
      (s) => (s.doc ? [...stuk(s), ...groep("Jaarverslag", jaar, "jaarverslagen")] : []),
      stuk,
    ];
    // wat er die dag komt, zolang het er nog niet is
    const verwacht = [`Miljoenennota, Belastingplan en begrotingen ${jaar + 1}`, "", "", `Jaarverslagen over ${jaar}`, ""];
    return `<h2>Begrotingscyclus ${jaar}-${jaar + 1}</h2>
      <ol class="cyclus" aria-label="Begrotingscyclus">${stappen.map((s, i) => {
        const l = bij[i](s), regels = l.length || s.klaar || !s.wet ? l : [verwacht[i], bronSpan(s.wet)].filter(Boolean);
        return `<li${i === nu ? ` class="nu" aria-current="step"` : s.klaar ? ` class="klaar"` : ""}><p class="wanneer">${i === nu ? "Volgende moment: " : ""}${datum(s)}</p><h3>${esc(s.naam)}</h3>${
          regels.length ? `<ul>${regels.map((x) => `<li>${x}</li>`).join("")}</ul>` : ""}</li>`;
      }).join("")}</ol>`;
  }

  window.MRAchtergrond = { achtergrondData, achtergrondVerwijzing, achtergrondDef, achtergrondDetail, achtergrondPagina };
})();
