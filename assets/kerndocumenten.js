/* MilieuRadar: Kerndocumenten (#kerndocumenten/<groep>): de tabel per groep, de uitgeklapte rij, en de begrotingscyclus. kdData() leest ook Geldende wetten (wetgeving.js).
   Laadt na tabel.js en document.js, voor wetgeving.js. */
(function () {
  "use strict";
  const { S, esc, extLink, fmtKort, nl, onthoud } = window.MRKern;
  const { docKnop, docRegel, mlinks } = window.MRDocument;
  const { kolomPagina, leegCel, opVolgorde, themaFilter, themaKolom } = window.MRTabel;
  /* ---------- Kerndocumenten (#documenten) ----------
     Vaste documenten voor beleidsonderzoek (data/kerndocumenten.json) plus de begrotingsstukken uit de Kamerdata
     (data/tk/begrotingen.json), in het tabelpatroon van Moties & Amendementen: een schakelaar met een tab per groep
     (#documenten/<groep>) en één tabel. Per reeks de nieuwste editie; eerdere edities staan in de uitgeklapte rij.
     Begrotingen en jaarverslagen zijn een rij per hoofdstuk. Groepen met pagina "wetgeving" staan op Wetgeving
     (Geldende wetten), groepen met verborgen: true nergens (dat filtert MRThemas.kerndocumenten al). */
  let _kd = null;
  function kdData() {
    if (_kd && _kd.bron === S.data.kerndocumenten) return _kd;
    const { alle, groepen, reeksen } = S.regels.kerndoc();
    const themasVan = onthoud(S.TH.kerndoc, (d) => d.id);
    // naam per begrotingshoofdstuk (XII: Infrastructuur en Waterstaat)
    const hoofdstukNaam = new Map((S.data.begrotingen || []).filter((b) => b.hoofdstuk && b.naam).map((b) => [b.hoofdstuk, b.naam]));
    return (_kd = { bron: S.data.kerndocumenten, alle, groepen, reeksen, themasVan, hoofdstukNaam });
  }
  // tabs op Kerndocumenten: alle zichtbare groepen behalve die op een andere pagina staan
  const kdTabs = () => kdData().groepen.filter((g) => !g.pagina);
  // "Kamerstuk 37020 XII" -> "37020-XII"; andere kenmerken (ECLI, BWBR, documentnummer) zoals ze zijn
  const kdKenmerk = (k) => String(k || "").replace(/^Kamerstuk /, "").replace(/^(\d+) ([A-Z]+)$/, "$1-$2");
  const kdBron = (url) => { try { const h = new URL(url).hostname.replace(/^www\./, ""); return h === "tweedekamer.nl" ? "Bekijk op tweedekamer.nl" : `Bekijk op ${h}`; } catch (e) { return "Bekijk het document"; } };
  function kerndocDef(groep) {
    const K = kdData();
    const themasKd = K.themasVan;
    const groepLabel = new Map(K.groepen.map((g) => [g.id, g.label]));
    const hoofdstukken = (S.data.config.kerndocumenten?.hoofdstukken) || [];
    const filters = {
      thema: themaFilter(themasKd),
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
      themaKolom(themasKd),
      ...(groep === "rapporten" ? [] : [{ kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (d) => (d.kenmerk ? `<span title="${esc(d.kenmerk)}">${esc(kdKenmerk(d.kenmerk))}</span>` : leegCel("Geen kenmerk")) }]),
      { datum: true, kop: "Datum" },
    ];
    return {
      tab: groep ? `kerndocumenten/${groep}` : "kerndocumenten", geenPagina: true, eenheid: "kerndocumenten", knopLabel: "Details",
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
    const ed = (e) => `<li>${e.datum ? `<span class="datum">${fmtKort(e.datum)}</span> ` : ""}${docRegel({ ...e, id: e.document, link: e.url }, e.titel, e.kenmerk ? ` <span class="muted mono">${esc(kdKenmerk(e.kenmerk))}</span>` : "")}</li>`;
    return `<div class="mdetail">
      ${kenm.length ? `<p>${kenm.join(" · ")}</p>` : ""}
      ${d.brief ? `<div class="mstemming"><p class="mtelling">Bij Kamerbrief</p><ul class="mstappen"><li>${extLink(d.brief.link, d.brief.titel)} <span class="muted mono">${esc(d.brief.id)}</span></li></ul></div>` : ""}
      ${eerder.length ? `<div class="mstemming"><p class="mtelling">${eerder.length === 1 ? "Eerdere editie" : `Eerdere edities (${nl(eerder.length)})`}</p><ul class="mstappen">${eerder.map(ed).join("")}</ul></div>` : ""}
      ${mlinks(docKnop({ ...d, id: d.document, link: d.url }, "Bekijk het origineel", ""), `${extLink(d.url, kdBron(d.url))}${(d.links || []).map((l) => extLink(l.url, l.tekst)).join("")}`)}
    </div>`;
  }
  // de groep uit het adres (#kerndocumenten/<groep>); onbekend of leeg: de eerste
  function kdGroep() {
    const tabs = kdTabs(), gevraagd = location.hash.slice(1).split("?")[0].split("/")[1];
    return (tabs.find((g) => g.id === gevraagd) || tabs[0] || {}).id;
  }
  // elke groep is een eigen pagina (menu Documenten); de titel is de naam van de groep, zonder ondertitel (Tobias, 23 nov 2026)
  function kerndocumentenPagina() {
    const groep = kdGroep(), g = kdTabs().find((x) => x.id === groep) || {};
    return kolomPagina(`kerndocumenten/${groep}`, kerndocDef(groep), g.label || "Kerndocumenten", "", "Zoek op titel, afkorting, uitgever of kenmerk", groep === "begroting" ? begrotingscyclus() : "");
  }
  // Begrotingen: de begrotingscyclus (MRThemas.begrotingsMomenten) als de vijf stappen van de wetsfase, met het volgende moment eronder
  function begrotingscyclus() {
    const { jaar, stappen } = window.MRThemas.begrotingsMomenten(S.data, window.MRThemas.dagNL(new Date()));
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

  window.MRKerndocumenten = { kdData, kerndocDef, kdDetail, kdGroep, kerndocumentenPagina };
})();
