/* MilieuRadar: de pagina Agenda (#agenda): een tijdlijn van geplande en uitgevoerde vergaderingen met samenvattingen,
   eigen mijlpalen en plenaire stemmingen; plus "Komt eraan" op de voorpagina en de themapagina's.
   De items komen uit MRRegels (S.regels.tijdlijn); filters zoals de tabellen (assets/tabel.js). Laadt na tabel.js. */
(function () {
  "use strict";
  const { S, $, esc, VANDAAG, MAANDEN_KORT, WEEKDAGEN, fmtDatum, fmtKort, nl, hoofd, ico, sortKey, uitslagPill, uniek, soortTag, extLink, zaakVanNr,
    dagKort, stemStatus, themaChips, opAgenda, arr, statusPill, onthoud, motiesEnAmendementen, indienersTekst, indienerKort, appreciatie, motieA, stukVanId, stukHref } = window.MRKern;
  const { dagNL, korteTitel, kamerstuk, typeNaam, tkUrl, lijstHref } = window.MRThemas;
  const { plusDagen, tijdNL } = window.MRRegels;
  const { docRegel } = window.MRDocument;
  const { nlSort, opVolgorde, hashQuery, tabelStaat, tabelQuery, tabelPast, tabelGefilterd, werkbalk, tekenWerkbalk, bindWerkbalk, meldAantal } = window.MRTabel;
  const minderBeweging = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  const agendaTypeTag = (type) => soortTag(type, `#agenda?type=${encodeURIComponent(type)}`);
  // Plenaire stemmingen: moties en amendementen zonder uitslag met een stemmingsdatum vanaf vandaag (zoals stemStatus()),
  // per dag geteld; slugs beperkt de telling tot die thema's. themas: alle thema's van de getelde moties (voor het themafilter).
  function stemmingenPerDag(slugs = []) {
    const stemDag = S.data.stemmingen || {}, perDag = new Map();
    for (const z of motiesEnAmendementen()) {
      if ([z.uitslag, zaakVanNr(z.nummer)?.uitslag].some((x) => x && x !== "in behandeling")) continue;
      const dag = stemDag[z.nummer];
      if (!dag || dag < VANDAAG) continue;
      const th = S.TH.zaak(z);
      if (slugs.length && !th.some((x) => slugs.includes(x))) continue;
      const t = perDag.get(dag) || { m: 0, a: 0, tijd: "", themas: new Set(), zaken: [] };
      if (z.soort === "Amendement") t.a++; else t.m++;
      th.forEach((x) => t.themas.add(x));
      t.zaken.push(z);
      const tijd = S.data.stemTijd[z.nummer]; // de vroegste van die dag
      if (tijd && (!t.tijd || tijd < t.tijd)) t.tijd = tijd;
      perDag.set(dag, t);
    }
    return perDag;
  }
  const stemTitel = (t) => {
    const deel = (n, een, meer) => (n ? `${nl(n)} ${n === 1 ? een : meer}` : "");
    return [deel(t.m, "motie", "moties"), deel(t.a, "amendement", "amendementen")].filter(Boolean).join(" en ");
  };
  // Eerstvolgende plenaire stemming als [sorteersleutel, regel in de vorm van agendaLi()] voor Komt eraan, of null als er niets gepland is.
  // Zonder begintijd achteraan die dag, zoals agendaKey().
  function komendeStemming(slug) {
    const perDag = stemmingenPerDag(slug ? [slug] : []);
    if (!perDag.size) return null;
    const dag = [...perDag.keys()].sort()[0];
    const t = perDag.get(dag);
    return [dag + (t.tijd || "~"), `<li><div class="regelmeta">${soortTag("Stemmingen")}<span class="datum">${fmtKort(dag)}${t.tijd ? ` ${esc(t.tijd)}` : ""}</span><span>Plenaire vergadering</span></div><a class="ltitel" href="#agenda/s-${dag}${slug ? `?thema=${esc(slug)}` : ""}">${esc(stemTitel(t))}</a></li>`];
  }
  // Ruim gevuld (KOMT_MAX); na het tekenen haalt passKomtEraan() regels weg tot de kaart niet langer is dan Net binnen.
  const KOMT_MAX = 15;
  // op datum en tijd (agendaKey), de stemming op haar dag
  const komtEraan = (stemming, items, slug) => [...items.map((i) => [agendaKey(i), agendaLi(i, slug)]), ...(stemming ? [stemming] : [])]
    .sort((a, b) => opCode(a[0], b[0])).slice(0, KOMT_MAX).map((r) => r[1]).join("") || `<li class="empty">Niets gepland</li>`;
  /* ---------- Debatten ---------- */
  const activiteitVan = (d) => S.data.activiteiten.find((a) => a.Nummer === d.activiteit);

  // een stuk op de agenda; is het onderwerp gelijk aan het agendapunt, dan niet nog eens; bij moties en amendementen de uitslag of de stemmingsdatum
  // "Alle moties" achter een stuk: alleen als er bij dat Kamerstuk moties zijn
  const heeftMoties = onthoud((ks) => (S.data.zaken || []).some((z) => z.soort === "Motie" && z.dossiers.some((d) => kamerstuk(d) === ks)), (ks) => ks);
  function stukRegel(st, puntTitel, alleMoties) {
    const wie = st.ondertekenaar ? ` - ${esc(st.ondertekenaar)}${st.functie ? ", " + esc(st.functie) : ""}` : "";
    const onderwerp = (st.onderwerp || "").trim();
    const herhaalt = puntTitel && onderwerp.toLowerCase() === String(puntTitel).trim().toLowerCase();
    const motie = /^(motie|amendement)/i.test(st.soort || "");
    const stem = motie ? stemStatus(zaakUitLink(st.link)) : "";
    // een brief of vraag die op de site staat (zelfde documentnummer): naar onze eigen rij, niet naar tweedekamer.nl
    const eigen = !motie && stukUitLink(st.link);
    const open = eigen ? `<a href="${esc(stukHref(eigen))}">` : motieA(stukMotie(st), st.link);
    return `<li>${stem ? `<div class="stukstem">${stem}</div>` : ""}${open}${esc(st.soort || "Document")}${st.kamerstuk ? ` (${esc(st.kamerstuk)})` : ""}</a>${st.datum ? ` d.d. ${fmtDatum(st.datum)}` : ""}${wie}${onderwerp && !herhaalt ? `: ${esc(onderwerp)}` : ""}${alleMoties ? ` ·&nbsp;<a href="#moties?q=${encodeURIComponent(alleMoties)}" aria-label="Alle moties bij Kamerstuk ${esc(alleMoties)}">Alle&nbsp;moties</a>` : ""}</li>`;
  }
  // zaaknummer en documentnummer uit een tweedekamer.nl-link (…?id=2026Z25015&did=2026D57747)
  const zaakUitLink = (l) => (/[?&]id=(\d{4}Z\d+)/.exec(l || "") || [])[1] || "";
  const stukUitLink = (l) => stukVanId((/[?&]did=(\d{4}D\d+)/.exec(l || "") || [])[1]);
  /* ---------- Agenda ---------- */
  // Komt eraan: wat vanaf vandaag gepland staat op de Agenda (zonder procedurevergaderingen), plus eigen mijlpalen zonder precieze datum
  const komendeItems = (slug) => { const { vast, vaag } = tijdlijnItems();
    return [...vast.filter((i) => i.gepland && i.datum >= VANDAAG && i.a?.Soort !== "Procedurevergadering"), ...vaag].filter((i) => !slug || i.thema.includes(slug)); };
  // datum plus tijd; zonder tijd achteraan de dag, een inbrengtermijn bij gelijke tijd eerst (zoals op Agenda). Vergelijken op code: localeCompare zet "~" vóór de cijfers
  const agendaKey = (i) => sortKey(i.datum) + (i.tijd.replace(/^tot /, "") || "~") + (i.inbreng ? "" : "~");
  const opCode = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  // een Kameractiviteit opent op de Agenda (op een themapagina met dat themafilter); een eigen mijlpaal gaat naar zijn bron
  function agendaLi(i, slug) {
    const titel = i.a ? `<a class="ltitel" href="#agenda/a-${esc(i.a.Nummer)}${slug ? `?thema=${esc(slug)}` : ""}">${esc(i.titel)}</a>`
      : i.url ? `<a class="ltitel" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.titel)}</a>` : `<span class="ltitel">${esc(i.titel)}</span>`;
    return `<li><div class="regelmeta">${agendaTypeTag(i.type)}<span class="datum">${fmtKort(i.datum)}${i.tijd ? ` ${esc(i.tijd)}` : ""}</span>${i.commissie ? `<span>${esc(i.commissie)}</span>` : ""}</div>${titel}</li>`;
  }
  /* ---------- Thema's, commissies en ministeries ---------- */

  // Escape sluit een open filtermenu en zet de focus terug op de knop
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = document.querySelector("details.facet[open]");
    if (open) { open.open = false; open.querySelector("summary").focus(); }
  });
  // klik buiten een open filtermenu sluit het
  document.addEventListener("click", (e) => {
    if (e.target.closest("details.facet")) return;
    document.querySelectorAll("details.facet[open]").forEach((d) => { d.open = false; });
  });
  /* ---------- Moties bij vergaderingen (koppeling: motieKoppeling() in assets/regels.js) ---------- */
  // alle moties bij een vergadering (inclusief het bijbehorende tweeminutendebat)
  function motiesBijActiviteiten(nrs) {
    const { perAct, cdNaarTmd } = S.regels.motieKoppeling();
    const alle = uniek(nrs.filter(Boolean).flatMap((n) => [n, ...(cdNaarTmd.get(n) || [])]));
    return uniek(alle.flatMap((n) => perAct.get(n) || []));
  }
  // een motie of amendement die op Moties of Amendementen staat, opent daar als opengeklapte rij; de rest gaat naar tweedekamer.nl
  function motieLijst(ms) {
    if (!ms.length) return "";
    const aangenomen = ms.filter((z) => z.uitslag === "aangenomen").length;
    return `<div class="small muted">${ms.length} ${ms.length === 1 ? "motie" : "moties"} ingediend, ${aangenomen} aangenomen</div>
      <ul class="motielijst">${ms.map((z) => `<li>${stemStatus(z.nummer, z.uitslag) || uitslagPill(z.uitslag)} ${motieA(z, tkUrl(z))}${esc(hoofd(korteTitel(z)))}</a> <span class="small muted">${indienersTekst(z)}</span></li>`).join("")}</ul>`;
  }

  /* ---------- Toezeggingen en fracties (hulpfuncties) ---------- */

  /* ---------- Agenda: tijdlijn van vergaderingen, met samenvattingen ---------- */
  // Eén pagina voor wat komt en wat is geweest: geplande en uitgevoerde Kameractiviteiten, samengevatte vergaderingen
  // en eigen mijlpalen (data/agenda.json). Standaard vanaf vandaag, bovenaan beginnend; Terugblik toont alleen wat is geweest, nieuwste eerst.
  // Filters staan in de URL: #agenda?thema=adaptatie&type=Commissiedebat&terugblik=1.
  // #agenda/d-<samenvatting-id> en #agenda/a-<activiteitnummer> openen die dag, met de samenvatting uitgeklapt.
  function maandagVan(dag) { const d = new Date(dag + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dagNL(d); }
  function weekNr(dag) { const d = new Date(dag + "T12:00:00"); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const j = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - j) / 864e5 - 3 + ((j.getDay() + 6) % 7)) / 7); }
  const tijdlijnItems = () => S.regels.tijdlijn(S.TH);
  const geweest = (i) => i.datum < VANDAAG || (!i.gepland && !i.eigen);

  // filters van de werkbalk; thema's in de vaste volgorde uit THEMAS, de rest op aantal
  const opAantal = (vs, tel) => [...vs].sort((a, b) => tel.get(b) - tel.get(a) || nlSort.compare(a, b));
  const AGENDA_FILTERS = {
    type: { label: "Type", waarden: (i) => arr(i.type), orde: opAantal, tekst: (v) => esc(v) },
    ministerie: { label: "Ministerie", waarden: (i) => arr(i.ministerie), orde: opAantal, tekst: (v) => esc(v) },
    thema: { label: "Thema", waarden: (i) => arr(i.thema), orde: (vs) => opVolgorde(S.T.lijst.map((t) => t.slug))(vs), tekst: (v) => esc(S.T.naam(v)) },
  };
  // dezelfde filterstand als de tabellen (assets/tabel.js), plus Terugblik
  const AGENDA_DEF = { filters: AGENDA_FILTERS, zoektekst: (i) => `${i.titel} ${i.commissie} ${i.type}` };
  function leesAF() { S.af = { ...tabelStaat(AGENDA_DEF), terug: (hashQuery().terugblik || [])[0] === "1" }; }
  function afUrl(terug = S.af.terug) {
    const q = tabelQuery(AGENDA_DEF, S.af);
    return "#agenda" + q + (terug ? `${q ? "&" : "?"}terugblik=1` : "");
  }
  const afGefilterd = () => tabelGefilterd(AGENDA_DEF, S.af);
  function afToepassen() { history.replaceState(null, "", afUrl()); renderAgenda(); }
  const afPast = (i, behalve) => tabelPast(AGENDA_DEF, S.af, i, behalve);
  const afWis = () => { for (const f in AGENDA_FILTERS) S.af[f] = []; S.af.q = ""; const v = $("#wq"); if (v) v.value = ""; afToepassen(); };

  // uitgeklapte samenvattingen blijven open als de lijst opnieuw wordt getekend (filter, eerder laden)
  const samOpen = new Set();
  function zetOpen(k, open) {
    k.classList.toggle("open", open);
    k.querySelector(".toggle").setAttribute("aria-expanded", String(open));
    if (open) samOpen.add(k.id); else samOpen.delete(k.id);
    // bij inklappen de vergadering in beeld houden, zodat je niet ergens verderop in de lijst belandt
    if (!open && k.getBoundingClientRect().top < 0) k.scrollIntoView({ block: "start" });
  }
  // de knop, "inklappen" of een klik ergens op de vergadering (niet op een link, knop of in de uitgeklapte inhoud)
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".debat .toggle, .debat [data-inklap]");
    const rij = !t && e.target.closest(".tl-item.debat");
    if (rij && (e.target.closest("a, button, summary, details, .body-wrap") || String(window.getSelection && window.getSelection()).trim())) return;
    const k = t ? t.closest(".debat") : rij;
    if (!k) return;
    zetOpen(k, !k.classList.contains("open"));
    if (t && t.matches("[data-inklap]")) k.querySelector(".toggle").focus({ preventScroll: true });
  });

  function agenda() {
    leesAF();
    const sub = location.hash.split("?")[0].split("/")[1] || "";
    let doel = null;
    if (sub) {
      const { vast } = tijdlijnItems();
      doel = vast.find((i) => i.id === sub) || vast.find((i) => i.a && "a-" + i.a.Nummer === sub) || null;
      if (doel && doel.sam && !doel.samHier) doel = vast.find((i) => i.sam === doel.sam && i.samHier) || doel;
      // een vergadering die is geweest staat in Terugblik
      if (doel && doel.datum < VANDAAG && !S.af.terug) { S.af.terug = true; history.replaceState(null, "", location.hash.split("?")[0] + afUrl().slice("#agenda".length)); }
    }
    const bind = () => {
      bindWerkbalk(agendaWerkbalk());
      renderAgenda();
      const el = document.getElementById(doel ? doel.id : /^s-/.test(sub) ? sub : "");
      if (el) { if (el.classList.contains("debat")) zetOpen(el, true); el.scrollIntoView({ block: "start" }); }
    };
    return { html: `<h1 class="sr-only">Agenda</h1>
      ${werkbalk("Zoek in de agenda", S.af.q, `<div id="agendaknoppen"></div>`)}<div id="agendawrap"></div>`, bind };
  }
  const agendaWerkbalk = () => ({ filters: AGENDA_FILTERS, st: S.af, rijen: [], past: afPast,
    zoek: (q) => { S.af.q = q; afToepassen(); }, zet: (f, vs) => { S.af[f] = vs; afToepassen(); }, wis: afWis });

  // agendapunten met de te behandelen stukken (op Kamerstuknummer); per agendapunt achter het eerste stuk van een Kamerstuk een link naar alle moties daarbij
  const puntenVan = (a) => (a?.agendapunten || []).filter((ap) => (ap.stukken || []).length || !/:\s*$/.test(ap.onderwerp || ""));
  const opKamerstuk = (x, y) => (x.kamerstuk || "~").localeCompare(y.kamerstuk || "~", "nl", { numeric: true });
  // een motie of amendement uit onze data die als stuk bij een agendapunt staat: die staat daar in de vorm van motieLijst()
  const stukMotie = (st) => (/^(motie|amendement)/i.test(st.soort || "") && zaakVanNr(zaakUitLink(st.link))) || null;
  // nummers van de moties die al in de agendapunten staan; het losse blok Moties toont alleen de rest
  const inPunten = (a) => new Set(heeftAgenda(a) ? puntenVan(a).flatMap((ap) => (ap.stukken || []).map(stukMotie).filter(Boolean).map((z) => z.nummer)) : []);
  // procedurevergadering: per agendapunt het besluit (of het voorstel, bij een geplande vergadering) en de brief op de site
  let _stukZaak = null;
  const stukVanZaak = (n) => (_stukZaak ||= new Map(S.data.stukken.map((x) => [x.zaak, x]))).get(n);
  const besluitPunt = (ap) => {
    const x = (ap.zaken || []).map(stukVanZaak).find(Boolean);
    const titel = esc((ap.onderwerp || "").replace(/:\s*$/, ""));
    return `<li><b>${x ? `<a href="${esc(stukHref(x))}">${titel}</a>` : titel}</b>${ap.besluiten.length ? `<div class="small">${ap.voorstel ? "Voorstel" : "Besluit"}: ${ap.besluiten.map(esc).join(" ")}</div>` : ""}</li>`;
  };
  function agendapuntenBlok(a) {
    const aps = puntenVan(a);
    if (!aps.length) return "";
    const punt = (ap) => {
      if (ap.besluiten) return besluitPunt(ap);
      const st = [...(ap.stukken || [])].sort(opKamerstuk), ms = st.map(stukMotie).filter(Boolean), rest = st.filter((x) => !stukMotie(x)), gehad = new Set();
      const dossier = (x) => { const ks = (x.kamerstuk || "").replace(/-[^-]+$/, ""); return ks && !gehad.has(ks) && gehad.add(ks) && heeftMoties(ks) ? ks : ""; };
      return `<li><b>${esc((ap.onderwerp || "").replace(/:\s*$/, ""))}</b>${rest.length ? `<div class="small muted">Te behandelen:</div><ul class="stukken">${rest.map((x) => stukRegel(x, ap.onderwerp, dossier(x))).join("")}</ul>` : ""}${motieLijst(ms)}</li>`;
    };
    return `<ol class="agendapunten">${aps.map(punt).join("")}</ol>`;
  }
  function deelnemersBlok(a, d = {}) {
    const bewinds = a.bewindspersonen || [];
    return [
      bewinds.length ? `<div><h5>${bewinds.length > 1 ? "Bewindspersonen" : "Bewindspersoon"}</h5>${bewinds.map((b) => `<div>${esc(b.naam)}<div class="small muted">${esc(b.functie || "")}</div></div>`).join("")}</div>` : "",
      a.voorzitter ? `<div><h5>Voorzitter</h5><div>${esc(a.voorzitter.naam)}${a.voorzitter.fractie ? ` (${esc(a.voorzitter.fractie)})` : ""}</div></div>` : "",
      (d.deskundigen || []).length ? `<div><h5>Deskundigen</h5>${d.deskundigen.map((x) => `<div>${esc(x.naam)}<div class="small muted">${esc(x.organisatie || "")}</div></div>`).join("")}</div>` : "",
      (a.deelnemers || []).length ? `<div><h5>Deelnemers</h5>${a.deelnemers.filter((x, i, l) => l.findIndex((y) => y.naam === x.naam) === i).map((x) => `<div>${esc(x.naam)}${x.fractie ? ` (${esc(x.fractie)})` : x.functie ? ` <span class="small muted">${esc(x.functie)}</span>` : ""}</div>`).join("")}</div>` : "",
    ].join("");
  }
  // uitklapbare agenda bij een vergadering zonder samenvatting; niet als het enige punt de titel herhaalt zonder stukken
  function heeftAgenda(a) {
    const aps = puntenVan(a);
    if (!aps.length) return false;
    return !(aps.length === 1 && !(aps[0].stukken || []).length && (aps[0].onderwerp || "").trim().toLowerCase() === (a.Onderwerp || "").trim().toLowerCase());
  }
  // uitklapbare agenda en/of moties bij een vergadering zonder samenvatting: één knop per rij; is die er niet, dan de deelnemers en het transcript
  // transcript op gehoord.de (data/gehoord.json); een vergadering in delen heeft meer links
  const gehoordLinks = (a) => {
    const ids = S.data.gehoord[a.Nummer] || [];
    // vandaag en nog geen nummer bekend: het overzicht, waar alle debatten van de dag staan (Tobias, 25 nov 2026)
    if (!ids.length && a.Datum && dagNL(new Date(a.Datum)) === VANDAAG && !a.Besloten && !/^Inbreng/.test(a.Soort)) return extLink("https://gehoord.de/beraadslagingen", "Debatten van vandaag op gehoord.de");
    return ids.map((g, i) => extLink(`https://gehoord.de/beraadslagingen/${g}`, `Transcript op gehoord.de${ids.length > 1 ? `, deel ${i + 1}` : ""}`)).join("");
  };
  function agendaBlok(a, id, ms = [], url = "") {
    const al = inPunten(a); ms = ms.filter((z) => !al.has(z.nummer));
    const n = heeftAgenda(a) ? puntenVan(a).length : 0, open = samOpen.has(id), deelnemers = deelnemersBlok(a), transcript = gehoordLinks(a), tz = a.Nummer ? toezeggingenVan([a.Nummer]) : [];
    if (!n && !ms.length && !tz.length && !(deelnemers && transcript)) return "";
    const nm = `${ms.length} ${ms.length === 1 ? "motie" : "moties"}`;
    const dicht = n && ms.length ? `Toon agenda en ${nm}` : n ? `Toon agenda (${n} ${n === 1 ? "punt" : "punten"})` : !ms.length ? (tz.length ? `Toon ${tz.length} ${tz.length === 1 ? "toezegging" : "toezeggingen"}` : "Toon deelnemers") : `Toon ${nm} (${ms.filter((z) => z.uitslag === "aangenomen").length} aangenomen)`;
    const wat = n && ms.length ? "agenda en moties" : n ? "agenda" : ms.length ? "moties" : tz.length ? "toezeggingen" : "deelnemers";
    const inhoud = (n ? `<section><h4>Agendapunten</h4>${agendapuntenBlok(a)}</section>` : "") + (tz.length ? `<section><h4>Toezeggingen</h4>${toezeggingenLijst(tz)}</section>` : "") + (ms.length ? `<section><h4>Moties</h4>${motieLijst(ms)}</section>` : "");
    return `<button type="button" class="toggle knop licht" aria-expanded="${open}" aria-controls="b-${esc(id)}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">${dicht}</span><span class="opn">Verberg ${wat}</span></button>
      <div class="body-wrap"><div class="body" id="b-${esc(id)}">
        ${!inhoud ? `<div class="deelnemers">${deelnemers}</div>` : n && deelnemers ? `<div class="sam-raster"><div class="sam-hoofd">${inhoud}</div><div class="sam-zij"><section><h4>Deelnemers</h4><div class="deelnemers">${deelnemers}</div></section></div></div>` : `<div>${inhoud}</div>`}
        <div class="uitvoet">${a.besluitenlijst ? docRegel(a.besluitenlijst, "Besluitenlijst") : ""}${url ? extLink(url, "Bekijk op tweedekamer.nl") : ""}${transcript}<button type="button" class="linkknop inklap" data-inklap>${hoofd(wat)} inklappen</button></div>
      </div></div>`;
  }

  // een stemdag: alle moties en amendementen waarover wordt gestemd, met indiener en appreciatie, per Kamerstukdossier
  function stemBlok(i) {
    const open = samOpen.has(i.id), groepen = new Map();
    for (const z of i.zaken) { const d = z.dossiers[0]?.titel || "Overig"; if (!groepen.has(d)) groepen.set(d, []); groepen.get(d).push(z); }
    const rij = (z) => { const appr = appreciatie(z); return `<li>${motieA(z, tkUrl(z))}${z.soort === "Amendement" ? "Amendement: " : ""}${esc(hoofd(korteTitel(z)))}</a><span class="small muted">${indienerKort(z)}${appr ? ` · Kabinet: ${esc(appr)}` : ""}</span></li>`; };
    return `<button type="button" class="toggle knop" aria-expanded="${open}" aria-controls="b-${esc(i.id)}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">Toon ${esc(i.titel)}</span><span class="opn">Verberg ${esc(i.titel)}</span></button>
      <div class="body-wrap"><div class="body" id="b-${esc(i.id)}">
        ${[...groepen].map(([d, zs]) => `<section><h4>${esc(d)}</h4><ul class="motielijst stemdag">${zs.map(rij).join("")}</ul></section>`).join("")}
        <button type="button" class="linkknop inklap" data-inklap>Lijst inklappen</button>
      </div></div>`;
  }

  // brieven bij een toezegging: uit het register, anders onze eigen koppeling (data/toezeggingen.json) zolang het register nog openstaand zegt
  function toezeggingBrieven(t) {
    const uitRegister = (t.brieven || []).length > 0;
    const brieven = uitRegister ? t.brieven : ((S.data.toezeggingBrieven || {})[t.nummer] || []).map((id) => ({ id }));
    return brieven.map((b) => {
      const s = S.data.stukken.find((x) => x.id === b.id);
      if (!s && !b.onderwerp) return "";
      const regel = s ? docRegel(s, MRThemas.stukTitel(s)) : extLink(`https://www.tweedekamer.nl/kamerstukken/detail?id=${b.id}&did=${b.id}`, hoofd(b.onderwerp));
      return `<div class="small">${uitRegister ? "Stuk van" : "Nog niet verwerkt in het register; brief van"} ${fmtKort((s || b).datum)}: ${regel}</div>`;
    }).join("");
  }

  const toezeggingenVan = (nummers) => (S.data.toezeggingen || []).filter((t) => nummers.includes(t.activiteit));
  const toezeggingenLijst = (ts) => `<ul class="tzlijst">${ts.map((t) => `<li>${statusPill(t.status)} ${esc(t.tekst)} <span class="small muted">(${esc(t.bewindspersoon)})</span>${toezeggingBrieven(t)}</li>`).join("")}</ul><div class="small muted">Uit het toezeggingenregister van de Kamer.</div>`;

  function samenvattingBlok(d, url = "") {
    const s = d.samenvatting || {};
    const a = activiteitVan(d) || {};
    const lijst = (a2) => `<ul>${a2.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const blok = (t, inhoud) => (inhoud ? `<section><h4>${t}</h4>${inhoud}</section>` : "");
    const agendapunten = agendapuntenBlok(a);
    const deelnemers = deelnemersBlok(a, d);
    const standpunten = (s.partijen || []).map((p) => `<div class="party"><b>${esc(p.fractie)}</b> <span class="muted small">${esc(p.spreker)}</span><div>${esc(p.positie)}</div>${p.link ? `<a class="small" href="${esc(p.link)}" target="_blank" rel="noopener">Terugluisteren</a>` : ""}</div>`).join("")
      + ((s.kabinet || []).length ? `<div class="party"><b>Kabinet</b> <span class="muted small">${esc(d.bewindspersoon || "")}</span>${lijst(s.kabinet)}</div>` : "");
    const officieel = toezeggingenVan([d.activiteit, ...(d.extraActiviteiten || [])]);
    const toezeggingen = (officieel.length ? toezeggingenLijst(officieel)
      : (s.toezeggingen || []).length ? lijst(s.toezeggingen) : "") +
      ((s.doorgeleid || []).length ? `<div class="small muted">Doorgeleid:</div>${lijst(s.doorgeleid)}` : "");
    const id = esc(d.id), open = samOpen.has("d-" + d.id);
    return `<button type="button" class="toggle knop" aria-expanded="${open}" aria-controls="b-${id}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">Toon samenvatting</span><span class="opn">Verberg samenvatting</span></button>
      <div class="body-wrap"><div class="body" id="b-${id}">
        <div class="sam-raster"><div class="sam-hoofd">
        ${d.video ? `<div class="links"><a href="${esc(d.video)}" target="_blank" rel="noopener">Terugkijken op Debat Direct</a></div>` : ""}
        ${blok("Aanzet", d.aanzet ? `<p>${esc(d.aanzet)}</p>` : "")}
        ${blok("Kern", `<p>${esc(d.gist)}</p>${(s.kern || []).length ? lijst(s.kern) : ""}`)}
        ${blok("Standpunten fracties", standpunten)}
        ${blok("Toezeggingen", toezeggingen || `<p class="muted">Geen toezeggingen</p>`)}
        ${blok("Moties", (s.moties ? `<p>${esc(s.moties)}</p>` : "") + motieLijst(motiesBijActiviteiten([d.activiteit, ...(d.extraActiviteiten || [])]).filter((z) => !inPunten(a).has(z.nummer))))}
        ${blok("Vervolg", (s.vervolg || []).length ? lijst(s.vervolg) : "")}
        </div><div class="sam-zij">
        ${blok("Agendapunten", agendapunten)}
        ${blok("Deelnemers", deelnemers ? `<div class="deelnemers">${deelnemers}</div>` : "")}
        </div></div>
        <div class="peil voetregel">${d.niveau === "kort" ? "Korte samenvatting" : "Samenvatting"} · ${esc(d.samengevatDoor)} · ${fmtKort(d.samengevatOp)} · op basis van het automatische transcript</div>
        <div class="uitvoet">${url ? extLink(url, "Bekijk op tweedekamer.nl") : ""}${d.bron ? extLink(d.bron, "Transcript op gehoord.de") : ""}<button type="button" class="linkknop inklap" data-inklap>Samenvatting inklappen</button></div>
      </div></div>`;
  }

  function renderAgenda() {
    const el = $("#agendawrap");
    if (!el) return;
    const { vast, vaag } = tijdlijnItems();
    const start = S.data.config.startdatum || "2025-11-12";
    const terug = S.af.terug;
    // binnen het zichtbare bereik; daarover gaan ook de aantallen in de filtermenu's
    // plenaire stemmingen als eigen regel per dag (niet in Terugblik); de aantallen volgen het themafilter, zonder ministerie
    const stemRegels = terug ? [] : [...stemmingenPerDag(S.af.thema)].map(([dag, t]) => ({ id: "s-" + dag, datum: dag, t: `${dag}T${t.tijd || "~"}`, tijd: t.tijd, type: "Stemmingen",
      titel: stemTitel(t), zaken: t.zaken, commissie: "Plenaire vergadering", ministerie: [], thema: [...t.themas], gepland: true, stem: true }));
    const bereik = terug ? vast.filter(geweest) : [...stemRegels, ...vast.filter((i) => i.datum >= VANDAAG)];
    const items = bereik.filter((i) => afPast(i));
    const nu = new Date();
    const eerst = terug ? null : [...stemRegels.filter((i) => i.datum > VANDAAG || !i.tijd || i.tijd >= tijdNL(nu)), ...vast.filter((i) => i.gepland && !i.eigen && !i.inbreng && i.a && new Date(i.a.Datum) >= nu)]
      .filter((i) => afPast(i)).sort((a, b) => opCode(a.t, b.t))[0];
    // per week, per dag
    const weken = new Map();
    const voeg = (dag, item) => {
      const w = maandagVan(dag);
      if (!weken.has(w)) weken.set(w, new Map());
      const dagen = weken.get(w);
      if (!dagen.has(dag)) dagen.set(dag, []);
      if (item) dagen.get(dag).push(item);
    };
    for (const i of items) voeg(i.datum, i);
    if (!terug) voeg(VANDAAG, null);
    const dezeWeek = maandagVan(VANDAAG);
    const volgorde = (a, b) => (terug ? b.localeCompare(a) : a.localeCompare(b));
    // een regel: tijd (met Eerstvolgend), inhoud (meta met thema's, titel) en rechts de uitklapknop; de uitgeklapte inhoud over de volle breedte
    const regel = (i) => {
      const voorbij = !i.gepland && !i.eigen;
      const extern = i.url && !i.url.startsWith("#");
      const metSam = !!(i.sam && i.samHier);
      const ms = !i.sam && !i.gepland && i.a ? motiesBijActiviteiten([i.a.Nummer]) : [];
      const extra = metSam ? samenvattingBlok(i.sam, i.url) : i.stem ? stemBlok(i) : !i.sam && i.a ? agendaBlok(i.a, i.id, ms, i.url) : "";
      // live meekijken: openbare vergadering van vandaag die nog niet voorbij is (geen inbrengtermijn)
      const live = i.a && i.datum === VANDAAG && !i.a.Besloten && !i.inbreng && i.a.Status === "Gepland" && new Date(i.a.Eindtijd || i.a.Datum) >= nu;
      const uitklap = !!extra;
      // een regel die uitklapt: de titel klapt uit, de link naar de Kamer staat in de inhoud
      const titel = i.url && !uitklap ? `<a href="${esc(i.url)}" ${extern ? 'target="_blank" rel="noopener"' : ""}>${esc(i.titel)}</a>` : esc(i.titel);
      return `<li class="tl-item${voorbij ? " voorbij" : ""}${i.eigen ? " mijlpaal" : ""}${uitklap ? " debat" : ""}${uitklap && samOpen.has(i.id) ? " open" : ""}"${i.id ? ` id="${esc(i.id)}"` : ""}>
        <div class="tl-tijd">${esc(i.tijd || "")}${i.eind ? `<span class="tl-eind">tot ${esc(i.eind)}</span>` : ""}${i === eerst ? `<span class="badge alarm">Eerstvolgend</span>` : ""}</div>
        <div class="tl-inhoud">
          <div class="tl-titel">${titel}</div>
          <div class="tl-meta"><span class="tag">${esc(i.type)}</span>${i.commissie ? `<span>${esc(i.commissie)}</span>` : ""}${i.a?.zaal ? `<span>${esc(i.a.zaal)}</span>` : ""}${i.a?.Besloten && !i.inbreng ? `<span class="badge stil">Besloten</span>` : ""}${metSam && i.sam.niveau === "kort" ? `<span class="badge stil" title="Korte samenvatting: alleen de hoofdlijn">Kort</span>` : ""}${i.thema.length && !i.stem ? themaChips(i.thema, true) : ""}</div>
          ${i.sam && !metSam ? `<div class="tl-verwijs small"><a href="#agenda/d-${esc(i.sam.id)}">Samenvatting bij ${esc(i.sam.titel)}</a></div>` : ""}
        </div>
        ${live ? `<div class="tl-live"><a href="https://debatdirect.tweedekamer.nl/" target="_blank" rel="noopener">Live op Debat Direct</a></div>` : ""}
        ${extra}</li>`;
    };
    const weekHtml = [...weken.entries()].sort((a, b) => volgorde(a[0], b[0])).map(([w, dagen]) => {
      const eind = plusDagen(w, 6);
      const label = w === dezeWeek ? "Deze week" : w === plusDagen(dezeWeek, 7) ? "Volgende week" : w === plusDagen(dezeWeek, -7) ? "Vorige week" : "";
      const n = [...dagen.values()].reduce((s, l) => s + l.length, 0);
      return `<section class="tl-week ${w < dezeWeek ? "verleden" : ""}">
        <h3 class="tl-weekkop">Week ${weekNr(w)}${label ? ` <span class="weeklabel">${label}</span>` : ""} <span class="muted">${+w.slice(8)} ${MAANDEN_KORT[+w.slice(5, 7) - 1]} t/m ${+eind.slice(8)} ${MAANDEN_KORT[+eind.slice(5, 7) - 1]} ${eind.slice(0, 4)}</span> <span class="muted small">${n} ${n === 1 ? "item" : "items"}</span></h3>
        ${[...dagen.entries()].sort((a, b) => volgorde(a[0], b[0])).map(([dag, l]) => {
          const d = new Date(dag + "T12:00:00");
          const isV = dag === VANDAAG;
          return `<div class="tl-dag ${isV ? "vandaag" : ""} ${dag < VANDAAG ? "verleden" : ""}" ${isV ? 'id="vandaag"' : ""}>
            <div class="tl-datum"><div class="wd">${isV ? "Vandaag" : WEEKDAGEN[d.getDay()].slice(0, 2)}</div><div class="dn">${+dag.slice(8)}</div><div class="mn">${MAANDEN_KORT[+dag.slice(5, 7) - 1]}</div></div>
            <ul class="tl-lijst">${l.length ? l.sort((a, b) => opCode(a.t.slice(0, 16), b.t.slice(0, 16)) || !!b.inbreng - !!a.inbreng).map(regel).join("") : `<li class="tl-item leeg muted">${afGefilterd() ? "Niets met deze filters vandaag" : "Geen vergaderingen vandaag"}</li>`}</ul>
          </div>`;
        }).join("")}
      </section>`;
    }).join("");

    // de schakelaar staat in voor de paginatitel; de filters gaan mee naar de andere weergave
    $("#agendaknoppen").innerHTML = `<nav class="schakelaar" aria-label="Weergave">
        <a href="${esc(afUrl(false))}" data-modus=""${terug ? "" : ' aria-current="page"'}>Komend</a>
        <a href="${esc(afUrl(true))}" data-modus="terug"${terug ? ' aria-current="page"' : ""}>Geweest</a></nav>`;
    tekenWerkbalk({ ...agendaWerkbalk(), rijen: bereik });
    meldAantal(items.length);

    const vaagHier = terug ? [] : vaag.filter((i) => afPast(i));
    el.innerHTML = `
      ${afGefilterd() ? `<p class="small muted telregel">${nl(items.length)} ${items.length === 1 ? "item" : "items"} ${terug ? "sinds het begin van de Kamerperiode" : "vanaf vandaag"}</p>` : ""}
      <div class="tijdlijn">${weekHtml || `<p class="empty">${afGefilterd() ? `Niets met deze filters <button type="button" class="linkknop" data-wisalles>Filters wissen</button>` : "Niets in deze periode"}</p>`}</div>
      ${terug ? `<p class="small muted">Begin van de Kamerperiode (${fmtKort(start)})</p><a class="knop naar-ander" href="${esc(afUrl(false))}" data-modus="">Naar komende vergaderingen</a>` : ""}
      ${vaagHier.length ? `<h3 class="groepkop">Mijlpalen zonder vaste dag</h3><div class="card"><ul class="list">${vaagHier.map((i) => `<li><div class="regelmeta">${soortTag(i.type)}<span class="datum">${fmtDatum(i.datum)}</span></div>${i.url ? `<a class="ltitel" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.titel)}</a>` : `<span class="ltitel">${esc(i.titel)}</span>`}${themaChips(i.thema, true)}</li>`).join("")}</ul></div>` : ""}`;
    const wisAlles = el.querySelector("[data-wisalles]");
    if (wisAlles) wisAlles.addEventListener("click", afWis);
    document.querySelectorAll("#agendaknoppen [data-modus], #agendawrap [data-modus]").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault();
      const t = b.dataset.modus === "terug";
      if (t === S.af.terug) return;
      S.af.terug = t;
      afToepassen();
      window.scrollTo(0, 0);
      $(`#agendaknoppen [data-modus="${b.dataset.modus}"]`).focus({ preventScroll: true });
    }));
  }


  // themalabels: op de Agenda een filter aan of uit, elders naar de Agenda met dat filter
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-vthema]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.vthema;
    if (opAgenda() && S.af) {
      S.af.thema = S.af.thema.includes(id) ? S.af.thema.filter((x) => x !== id) : [...S.af.thema, id];
      afToepassen();
      const f = $(".werkbalk");
      if (f && f.getBoundingClientRect().top < 0) f.scrollIntoView({ block: "start", behavior: minderBeweging() ? "auto" : "smooth" });
    } else location.hash = `#agenda?thema=${encodeURIComponent(id)}`;
  }, true);

  window.MRAgenda = { agenda, komtEraan: (slug) => komtEraan(komendeStemming(slug), komendeItems(slug).slice(0, KOMT_MAX), slug) };
})();
