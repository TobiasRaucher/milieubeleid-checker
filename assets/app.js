/* MilieuRadar: leest de JSON-bestanden in data/ en tekent de pagina. Geen build-stap nodig. */
(function () {
  "use strict";
  // gedeelde bouwstenen (assets/kern.js)
  const { S, $, esc, MAANDEN_KORT, MAANDEN, VANDAAG, NIEUW_VANAF, grensIndex, overDagen, termijn, WEEKDAGEN, GRENS_LABEL, fmtDatum, fmtKort, fmtTijdstip, nl, hoofd, klein, ico, sortKey, load, uitslagPill, uniek, SOORT_PAGINA, soortTag, extLink, zaakVanNr, stukVanId, dagKort, stemStatus, themaChips, opAgenda, arr, statusPill, onthoud, laadTeksten, motiesEnAmendementen, eersteIndiener, indienerKort, APPRECIATIES, appreciatie, stukHref } = window.MRKern;
  // gedeelde regels (assets/themas.js): ook gebruikt door de zoekfunctie en de scripts in pipeline/
  const { dagNL, lijstHref, motieHref, achternaam, korteTitel, kamerstuk, fractie, isDebat, typeNaam, agendaSleutel, stukSoort, kamerstukLabel } = window.MRThemas;
  // regels over wetsvoorstellen, moties en vergaderingen (assets/regels.js); de functies met data worden in init() gezet
  const { WET_FASEN, AFGEDAAN, kamerstukkenVan, plusDagen, tijdNL, actTijd, commissieNaam, tkActLink, ANTWOORD_TERMIJN, dagenTot, vraagStand } = window.MRRegels;
  const { zoeken, bindZoekveld, zoekVraag } = window.MRZoekpagina;
  const { agenda, komtEraan } = window.MRAgenda;
  // pas gezet in init(): definities die bij het laden worden gemaakt (WET_DEF, BRIEF_DEF) roepen TH daarom via een pijlfunctie aan
  let wetStb, wetActiviteiten, wetFase, wetStatus, motieKoppeling, samenvattingVan, TH;
  async function init() {
    // shortcut: alle data in één keer (17 nov 2026: ~8 MB, ~0,8 MB met gzip, zaken.json parsen ~30 ms); per pagina laden pas
    // als de data flink groeit of de eerste weergave merkbaar traag wordt (audit .impeccable/audit/, P2 "All data loads up front")
    const [config, debatten, agenda, zaken, activiteiten, meta, stukken, synoniemen, themas, toezeggingenData, themaMapping, stemmingen, kerndocumenten, begrotingen, wetstukken, rapporten, verzoeken, gehoord, toezeggingBrieven] = await Promise.all([
      load("pipeline/config.json", { sectoren: {} }),
      load("data/debatten.json", { debatten: [] }),
      load("data/agenda.json", { items: [] }),
      load("data/tk/zaken.json", []),
      load("data/tk/activiteiten.json", []),
      load("data/tk/meta.json", {}),
      load("data/tk/stukken.json", []),
      load("data/zoeksynoniemen.json", { groepen: [] }),
      load("data/themas.json", { regels: {} }),
      load("data/tk/toezeggingen.json", []),
      load("data/themas-mapping.json", {}),
      load("data/tk/stemmingen.json", {}),
      load("data/kerndocumenten.json", {}),
      load("data/tk/begrotingen.json", []),
      load("data/tk/wetstukken.json", {}),
      load("data/rapporten.json", {}),
      load("data/tk/verzoeken.json", []),
      load("data/gehoord.json", { debatten: {} }),
      load("data/toezeggingen.json", { brieven: {} }),
    ]);
    S.data = { config, debatten: debatten.debatten, agenda: agenda.items, zaken, activiteiten, meta, stukken, synoniemen, themas, toezeggingen: toezeggingenData, ...window.MRRegels.stemTabellen(stemmingen), kerndocumenten, begrotingen, wetstukken, rapporten, verzoeken, gehoord: gehoord.debatten, toezeggingBrieven: toezeggingBrieven.brieven };
    if (!zaken.length && !activiteiten.length && !debatten.debatten.length) {
      $("#stamp").textContent = "";
      $("#view").innerHTML = `<div class="card empty laadfout"><h2>De gegevens konden niet worden geladen</h2><p>Controleer je verbinding en probeer het opnieuw.</p><button type="button" class="knop" onclick="location.reload()">Opnieuw proberen</button></div>`;
      return;
    }
    S.T = window.MRThemas.maak(themas, themaMapping);
    S.TH = TH = window.MRThemas.themasVoor(S.T, S.data);
    S.regels = window.MRRegels.maak(S.data);
    ({ wetStb, wetActiviteiten, wetFase, wetStatus, motieKoppeling, samenvattingVan } = S.regels);
    // meest recente moment waarop data of samenvattingen zijn bijgewerkt
    const stempels = [meta.bijgewerkt, debatten.bijgewerkt, agenda.bijgewerkt, kerndocumenten.bijgewerkt, rapporten.bijgewerkt, gehoord.bijgewerkt, toezeggingBrieven.bijgewerkt].filter(Boolean).map((t) => new Date(t)).filter((d) => !isNaN(d));
    $("#stamp").textContent = stempels.length ? `Bijgewerkt ${fmtTijdstip(new Date(Math.max(...stempels)))}` : "Bijgewerkt onbekend";
    bindZoekveld();
    window.addEventListener("hashchange", route);
    route();
  }


  // randeffect onder de kop: alleen als er inhoud onder schuift

  /* ---------- Kop: glijdende tab-aanduiding, hoogte van de kop, randvervaging ---------- */
  const NAV = $("nav.tabs");
  const GLIJ = document.createElement("span");
  GLIJ.className = "tab-glij"; GLIJ.setAttribute("aria-hidden", "true");
  NAV.prepend(GLIJ); NAV.classList.add("glij");
  let _glijGezet = false;
  const minderBeweging = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // De aanduiding beweegt via een CSS-overgang op transform: die start altijd vanaf de huidige stand, dus snel wisselen blijft vloeiend.
  function zetGlij(animeer) {
    const a = NAV.querySelector(":scope > a.active, :scope > .tab-menu.active");
    if (!a) { GLIJ.style.opacity = "0"; return; }
    const direct = !animeer || !_glijGezet || GLIJ.style.opacity === "0";
    if (direct) GLIJ.style.transition = "none";
    GLIJ.style.width = a.offsetWidth + "px";
    GLIJ.style.transform = `translateX(${a.offsetLeft}px)`;
    GLIJ.style.opacity = "1";
    if (direct) { void GLIJ.offsetWidth; GLIJ.style.transition = ""; }
    _glijGezet = true;
    // actieve tab in beeld houden als de tabbalk zelf scrolt (telefoon)
    if (NAV.scrollWidth > NAV.clientWidth + 1) {
      const doel = a.offsetLeft - (NAV.clientWidth - a.offsetWidth) / 2;
      NAV.scrollTo({ left: doel, behavior: animeer && !minderBeweging() ? "smooth" : "auto" });
    }
  }

  // Documenten-menu: open bij hover (CSS) of met klik, Enter, spatie of pijl omlaag; Escape, klik buiten of een keuze sluit het
  const MENU = $(".tab-menu"), MKNOP = $(".tab-knop"), MITEMS = () => [...MENU.querySelectorAll(".tab-lijst a")];
  const zetMenu = (open) => { MENU.classList.toggle("open", open); MKNOP.setAttribute("aria-expanded", String(open)); if (!open) MENU.classList.add("dicht"); };
  MENU.addEventListener("mouseleave", () => MENU.classList.remove("dicht"));
  MENU.addEventListener("mouseenter", () => { if (!MENU.classList.contains("open")) MENU.classList.remove("dicht"); });
  MKNOP.addEventListener("click", () => zetMenu(!MENU.classList.contains("open")));
  MENU.addEventListener("keydown", (e) => {
    const items = MITEMS(), i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); zetMenu(false); MKNOP.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); zetMenu(true); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp" && i >= 0) { e.preventDefault(); if (i === 0) MKNOP.focus(); else items[i - 1].focus(); }
  });
  MENU.addEventListener("focusout", (e) => { if (!MENU.contains(e.relatedTarget)) { MENU.classList.remove("open"); MKNOP.setAttribute("aria-expanded", "false"); } });
  MENU.querySelector(".tab-lijst").addEventListener("click", (e) => { if (e.target.closest("a")) { zetMenu(false); e.target.closest("a").blur(); } });
  document.addEventListener("click", (e) => { if (!MENU.contains(e.target) && MENU.classList.contains("open")) zetMenu(false); });

  // Zoeken in de kop: altijd zichtbaar; zoekt in de hele site ("/" zet de cursor erin, Escape op een leeg veld laat los)
  const ZVELD = $("#zoekveld");
  const openZoek = () => { ZVELD.focus(); ZVELD.select(); };
  ZVELD.addEventListener("keydown", (e) => { if (e.key === "Escape" && !ZVELD.value) ZVELD.blur(); });
  function zetKopHoogte() {
    const k = $("header.top");
    const vast = getComputedStyle(k).position === "sticky";
    document.documentElement.style.setProperty("--kop-h", (vast ? k.offsetHeight : 0) + "px");
  }
  let _rsz = null;
  window.addEventListener("resize", () => { clearTimeout(_rsz); _rsz = setTimeout(() => { zetKopHoogte(); zetGlij(false); if (window.MRMilieu) MRMilieu.herteken(); }, 80); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { zetKopHoogte(); zetGlij(false); });

  // Terug naar boven: verschijnt pas na flink scrollen
  const BOVEN = $("#naarboven");
  const zetBoven = () => BOVEN.classList.toggle("zichtbaar", window.scrollY > Math.max(900, window.innerHeight * 1.2));
  window.addEventListener("scroll", zetBoven, { passive: true });
  BOVEN.addEventListener("click", () => { window.scrollTo({ top: 0, behavior: minderBeweging() ? "auto" : "smooth" }); $("#view").focus({ preventScroll: true }); });

  // Sneltoets "/" zet de cursor in het zoekveld
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault(); openZoek();
  });

  // Scrollpositie: een klik op een link begint bovenaan; terug/vooruit in de browser komt terug waar je was.
  const _scrollBij = new Map();
  let _klik = true;
  document.addEventListener("click", (e) => { if (e.target.closest('a[href^="#"]')) { _klik = true; setTimeout(() => { _klik = false; }, 400); } }, true);
  // naar een adres; hetzelfde adres opnieuw zetten geeft geen hashchange (na replaceState kan het adres al kloppen): dan zelf tekenen
  window.MRKern.naar = (h) => { _klik = true; if (location.hash === h) route(); else location.hash = h; };
  window.addEventListener("scroll", () => { _scrollBij.set(location.hash || "#overzicht", window.scrollY); }, { passive: true });

  let _overzichtGezien = false;
  let _vorigeTab = null, _vorigPad = null;
  // Oude adressen: Vergaderingen (ook #debatten), Toezeggingen en Per fractie zijn opgegaan in de Agenda; wetsdossiers bestaan niet meer;
  // Stukken heet sinds 13 nov 2026 Vragen & Brieven (#vragen en #brieven); Kerndocumenten staan sinds 17 nov 2026 op #kerndocumenten/<groep>.
  function oudeRoute(tab, pad) {
    if (tab === "stukken") return "#vragen";
    if (tab === "documenten") return "#kerndocumenten" + location.hash.slice("#documenten".length);
    // Ramingen en Adviezen zijn sinds 20 nov 2026 samen Rapporten
    if (/^kerndocumenten\/(ramingen|advies)$/.test(pad)) return "#kerndocumenten/rapporten";
    if (tab === "wetgeving" && pad.includes("/") && pad !== "wetgeving/wetten" && !/^wetgeving\/\d+$/.test(pad)) return "#wetgeving";
    if (tab === "toezeggingen" || tab === "fracties") return "#agenda?terugblik=1";
    // themapagina: Agenda en Vergaderingen zijn sinds 19 nov 2026 de Agenda met het themafilter
    const type = (hashQuery().type || [])[0];
    if (tab === "themas" && (type === "agenda" || type === "vergaderingen")) return `#agenda?thema=${encodeURIComponent(pad.split("/")[1] || "")}${type === "vergaderingen" ? "&terugblik=1" : ""}`;
    if (tab !== "vergaderingen" && tab !== "debatten") return null;
    const sub = pad.split("/")[1];
    const p = new URLSearchParams(location.hash.split("?")[1] || "");
    const q = ["type", "ministerie", "thema"].filter((k) => p.get(k)).map((k) => `${k}=${encodeURIComponent(p.get(k))}`);
    if (!sub) q.push("terugblik=1");
    return `#agenda${sub ? "/" + sub : ""}${q.length ? "?" + q.join("&") : ""}`;
  }
  // de pagina's: wat ze tekent, de titel in het tabblad, en of ze onder het menu Documenten valt
  const PAGINAS = {
    overzicht: { view: overzicht }, themas: { view: themasPagina, titel: "Thema's" }, agenda: { view: agenda, titel: "Agenda" },
    wetgeving: { view: wetgeving, titel: "Wetgeving", doc: true }, moties: { view: moties, titel: "Moties", doc: true },
    amendementen: { view: moties, titel: "Amendementen", doc: true }, vragen: { view: vragenBrieven, titel: "Kamervragen", doc: true },
    brieven: { view: vragenBrieven, titel: "Kamerbrieven", doc: true }, kerndocumenten: { view: kerndocumentenPagina, titel: "Kerndocumenten", doc: true },
    over: { view: over, titel: "Over" }, zoeken: { view: zoeken, titel: "Zoeken" },
  };
  function route() {
    const pad = (location.hash || "#overzicht").slice(1).split("?")[0];
    const tab = pad.split("/")[0] || "overzicht";
    const oud = oudeRoute(tab, pad);
    if (oud) { history.replaceState(null, "", oud); route(); return; }
    const pagina = PAGINAS[tab] || PAGINAS.overzicht;
    {
      // alle documentpagina's vallen onder het menu Documenten; de menuregel van de pagina krijgt aria-current
      const navTab = PAGINAS[tab]?.doc ? "documenten" : tab;
      const sub = tab === "kerndocumenten" ? `kerndocumenten/${kdGroep()}` : tab;
      document.querySelectorAll("nav.tabs > a[data-tab], nav.tabs > .tab-menu").forEach((a) => a.classList.toggle("active", a.dataset.tab === navTab));
      document.querySelectorAll("nav.tabs > a[data-tab], nav.tabs .tab-lijst a").forEach((a) => {
        if ((a.dataset.tab || a.dataset.sub) === (a.dataset.sub ? sub : navTab)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
    }
    document.title = PAGINAS[tab]?.titel ? `${PAGINAS[tab].titel} · milieuradar` : "milieuradar";
    if (tab === "themas" && pad.split("/")[1]) { const t = S.T.thema(pad.split("/")[1]); document.title = `${t ? t.label : "Thema niet gevonden"} · Thema's · milieuradar`; }
    { const v = $("#zoekveld"); if (tab === "zoeken") { if (document.activeElement !== v) v.value = zoekVraag(); } else v.value = ""; }
    if (MENU.classList.contains("open")) zetMenu(false); // ook bij terug/vooruit of een getypt adres
    // een pagina geeft html, of { html, bind } als er na het tekenen nog iets moet gebeuren (tabel vullen, knoppen binden)
    const v = pagina.view(), { html, bind } = typeof v === "string" ? { html: v } : v;
    $("#view").innerHTML = html;
    if (/^wetgeving\/\d+$/.test(pad)) document.title = `Kamerstuk ${pad.split("/")[1]} · Wetgeving · milieuradar`;
    const tabGewisseld = tab !== _vorigeTab, eerste = _vorigeTab === null;
    if (tabGewisseld) { const v = $("#view"); v.classList.remove("binnenkomst"); void v.offsetWidth; v.classList.add("binnenkomst"); }
    // eerste bezoek aan Overzicht na een andere pagina: het radarsignaal speelt nog één keer (bij het laden speelt het vanzelf)
    if (tab === "overzicht" && !_overzichtGezien) { _overzichtGezien = true; if (!eerste) { const w = $(".wm-radar"); w.replaceWith(w.cloneNode(true)); } }
    _vorigeTab = tab;
    zetKopHoogte(); zetGlij(!eerste);
    // Thema's: overzicht en detail zijn aparte pagina's binnen dezelfde tab, dus ook daartussen bovenaan beginnen (of herstellen bij terug/vooruit)
    const themaWissel = (tab === "themas" || tab === "wetgeving") && pad !== _vorigPad && !eerste;
    if ((tabGewisseld && !eerste && !pad.includes("/")) || themaWissel) {
      const bewaard = _klik ? null : _scrollBij.get(location.hash || "#overzicht");
      if (bewaard != null) setTimeout(() => window.scrollTo(0, bewaard), 0);
      else window.scrollTo(0, 0);
    }
    _vorigPad = pad;
    _klik = false;
    zetBoven();
    if (bind) bind();
    passKomtEraan(); document.fonts.ready.then(passKomtEraan); // na het laden van DM Sans veranderen de regelhoogtes
    const sub = tab === "agenda" || tab === "themas" || tab === "kerndocumenten" || tab === "wetgeving" ? null : pad.split("/")[1];
    if (sub) { const t = document.getElementById(sub); if (t) { if (t.tagName === "DETAILS") t.open = true; if (t.classList.contains("debat")) t.classList.add("open"); t.scrollIntoView({ behavior: "smooth", block: "start" }); } }
  }

  /* ---------- helpers ---------- */
  const wetsvoorstellenTK = () => S.data.zaken.filter((z) => (z.soort === "Wetgeving" || z.soort === "Initiatiefwetgeving"));


  /* ---------- Overzicht ---------- */
  // "Net binnen": één chronologische lijst van stukken, stemmingen en wetgeving.
  // Alle bronnen gebruiken ISO-datums (JJJJ-MM-DD); alleen datums op de dag nauwkeurig en niet in de toekomst tellen mee.
  // Geen tijden in de data, dus binnen één dag: Wetgeving, dan Stemming, dan Stuk.
  const NET_BINNEN_MAX = 10;
  const FEED_ORDE = { Wetgeving: 0, Stemming: 1, Ingediend: 2, Stuk: 3 };
  // Net binnen en Komt eraan linken naar de eigen lijstpagina met die rij(en, gescheiden door een komma) opengeklapt (tweedekamer.nl staat in de rij);
  // op een themapagina naar de tabel van dat thema (#themas/<slug>?type=<param>&open=<sleutel>)
  const isDag = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "") && d <= VANDAAG;
  // Kamerleden zonder voorletters, zoals in de motietabel: "van het lid A.B. (Anne) Jansen" -> "van het lid Jansen".
  // Alleen in titels die "het lid" of "de leden" noemen, en alleen direct na lid/leden/en/komma (niet "Inzet C.W. Artikel 2.25").
  const zonderVoorletters = (t) => (/\b(het lid|de leden)\b/i.test(t)
    ? t.replace(/(\b(?:lid|leden|en)\s+|,\s*)(?:[A-ZÀ-Ý][a-z]{0,2}\.)+\s*(?:\([^)]*\)\s*)?(?=\p{Lu}|[a-z]{1,3}\s)/gu, "$1")
    : t);
  // Drie regels: soort, datum en context; de titel; eventueel een staart (indieners, stemuitslag, Kamerstuk).
  function feedLi(soort, datum, meta, titel, href, staart, extern) {
    const doel = extern ? ` target="_blank" rel="noopener"` : "";
    return `<li><div class="regelmeta">${soortTag(soort)}<span class="datum">${fmtKort(datum)}</span>${meta}</div><a class="ltitel" href="${esc(href)}"${doel}>${esc(zonderVoorletters(titel))}</a>${staart ? `<div class="regel-staart">${staart}</div>` : ""}</li>`;
  }
  const feedMeta = (html) => (html ? `<span>${html}</span>` : "");
  // slug: alleen items met dit thema (themapagina); zonder slug alles (voorpagina)
  function netBinnen(slug) {
    const items = [];
    for (const z of motiesEnAmendementen()) {
      const t = z.stemtelling;
      if (!t || !isDag(t.datum)) continue;
      if (slug && !TH.zaak(z).includes(slug)) continue;
      items.push({ soort: "Stemming", datum: t.datum, html: feedLi(z.soort, t.datum, feedMeta(uitslagPill(z.uitslag)),
        onderwerpZin(z), motieHref(z, slug), `<span class="nw">${indienerKort(z)}</span>${t.voor + t.tegen ? ` <span class="nw">· Voor ${t.voor} / Tegen ${t.tegen}</span>` : ""}`, false) });
    }
    // ingediend en nog niet gestemd: één regel per vergadering (of dag) en soort, met een link naar precies die rijen in de tabel (Tobias, 24 nov 2026)
    const { actVanZaak } = motieKoppeling(), ingediend = new Map();
    for (const z of motiesEnAmendementen()) {
      if (z.stemtelling || !isDag(z.gestartOp)) continue;
      if (slug && !TH.zaak(z).includes(slug)) continue;
      const a = actVanZaak.get(z.nummer), dag = z.gestartOp, k = `${a ? a.Nummer : dag}|${z.soort}`;
      if (!ingediend.has(k)) ingediend.set(k, { a, dag, soort: z.soort, nrs: [] });
      ingediend.get(k).nrs.push(z.nummer);
    }
    for (const g of ingediend.values()) {
      const param = g.soort === "Amendement" ? "amendementen" : "moties", n = g.nrs.length;
      const titel = `${nl(n)} ${g.soort === "Amendement" ? (n === 1 ? "amendement" : "amendementen") : n === 1 ? "motie" : "moties"} ingediend`;
      items.push({ soort: "Ingediend", datum: g.dag, html: feedLi(g.soort, g.dag, feedMeta(g.a ? esc(vergaderNaam(g.a)) : ""),
        titel, lijstHref(param, g.nrs.join(","), slug), "", false) });
    }
    for (const x of stukkenInSector()) {
      if (!isDag(x.datum)) continue;
      if (slug && !TH.stuk(x).includes(slug)) continue;
      const dossier = (x.dossiers || [])[0];
      // Kamervragen: aan welk ministerie, en als staart wie ze stelde (achternaam en fractie, zoals in de tabel)
      const staart = isVraag(x) ? `<span class="nw">${vragenstellerKort({ indieners: x.indieners || [] })}</span>`
        : dossier ? `<span class="mono">${esc(x.kamerstuk || dossier.nummer)}</span> ${esc(dossier.titel || "")}` : "";
      const href = stukHref(x, slug);
      items.push({ soort: "Stuk", datum: x.datum, html: feedLi(stukSoort(x), x.datum, feedMeta(esc(x.ministerie ? (isVraag(x) ? "aan " : "") + x.ministerie : "ministerie onbekend")),
        x.onderwerp || x.titel, href, staart, false) });
    }
    // wetgeving: nieuw ingediende wetsvoorstellen
    for (const z of wetsvoorstellenTK()) {
      if (!isDag(z.gestartOp)) continue;
      if (slug && !TH.zaak(z).includes(slug)) continue;
      items.push({ soort: "Wetgeving", datum: z.gestartOp, html: feedLi("Wetsvoorstel", z.gestartOp, feedMeta("Ingediend"),
        z.titel || z.onderwerp, wetHref(z), `<span class="mono">${esc(kamerstukLabel(z.dossiers))}</span>`, false) });
    }
    return items.sort((a, b) => b.datum.localeCompare(a.datum) || FEED_ORDE[a.soort] - FEED_ORDE[b.soort]).slice(0, NET_BINNEN_MAX);
  }
  const netBinnenHtml = (items) => {
    const g = grensIndex(items.map((i) => i.datum));
    return items.map((i, n) => (n === g ? `<li class="grens" role="separator">${GRENS_LABEL}</li>` : "") + i.html).join("") || `<li class="empty">Nog niets binnen</li>`;
  };
  // Net binnen en Komt eraan naast elkaar, op de voorpagina en (slug: alleen dat thema) op een themapagina
  const ovOnder = (slug, id, voetBinnen, voetKomt) => `<div class="ov-onder${slug ? " thema-ov" : ""}">
        <section aria-labelledby="${id}-binnen"><h2 id="${id}-binnen">Net binnen</h2><div class="card"><ul class="list">
          ${netBinnenHtml(netBinnen(slug))}
        </ul><div class="kaartvoet">${voetBinnen}</div></div></section>
        <section aria-labelledby="${id}-komt"><h2 id="${id}-komt">Komt eraan</h2><div class="card"><ul class="list">
          ${komtEraan(slug)}
        </ul><div class="kaartvoet">${voetKomt}</div></div></section>
      </div>`;
  function passKomtEraan() {
    for (const rij of document.querySelectorAll(".ov-onder")) {
      const [b, k] = rij.querySelectorAll(":scope > section > .card > .list");
      if (!b || !k || !b.lastElementChild) continue;
      const onder = b.lastElementChild.getBoundingClientRect().bottom;
      while (k.children.length > 1 && k.lastElementChild.getBoundingClientRect().bottom > onder + 8) k.lastElementChild.remove();
    }
  }
  const OV_INTRO = `<header class="ov-intro"><h1 class="ov-lead">Volg het Nederlandse milieubeleid in de Tweede Kamer.</h1>
      <p class="ov-uitleg">Bekijk hieronder welke documenten er recent zijn binnengekomen of welke vergaderingen eraan komen. Kies bovenin een <a href="#themas">thema</a>, bekijk de <a href="#agenda">agenda</a> voor komende of eerdere activiteiten, of zoek een document (bijvoorbeeld een <a href="#wetgeving">wet</a>, <a href="#moties">motie</a>, <a href="#amendementen">amendement</a>, <a href="#vragen">vragen/antwoorden</a> of <a href="#brieven">brief</a>). Je kunt ook zoeken op Kamerstuknummer of Kamerlid.</p></header>`;
  function overzicht() {
    return { html: `
      ${OV_INTRO}
      ${ovOnder("", "ov", `<a class="knop licht" href="#vragen">Alle Kamervragen</a><a class="knop licht" href="#brieven">Alle Kamerbrieven</a><a class="knop licht" href="#moties">Alle moties</a><a class="knop licht" href="#wetgeving">Alle wetgeving</a>`,
        `<a class="knop licht" href="#agenda">Volledige agenda</a>`)}
      ${window.MRMilieu ? MRMilieu.sectieHtml() : ""}`, bind: () => window.MRMilieu && MRMilieu.vul() };
  }

  /* ---------- Thema's ---------- */
  // Routes: #themas (overzicht) en #themas/<slug> (detail). Gereserveerd voor latere filters: #themas/<slug>?type=<soort>,
  // met soort uit MRThemas.SOORTEN[].param (wetten, amendementen, moties, kamerbrieven, kamervragen, antwoorden, vergaderingen, agenda).
  // Overzicht: alleen de naam; tellingen en details staan op de themapagina (Tobias, 14 nov 2026)
  function themaKaart(t) {
    return `<li><a class="themakaart" href="#themas/${esc(t.slug)}"><h3>${esc(t.label)}</h3></a></li>`;
  }
  function themasPagina() {
    const pad = (location.hash || "").slice(1).split("?")[0].split("/");
    if (pad[1]) return themaDetail(decodeURIComponent(pad[1]));
    return `<h1>Thema's</h1>
      <ul class="themagrid">${S.T.lijst.map((t) => themaKaart(t)).join("")}</ul>`;
  }
  // Themapagina: een schakelaar tussen Overzicht (Net binnen en Komt eraan voor dit thema) en de documentsoorten.
  // Wetten, amendementen, moties, brieven en Kamervragen zijn dezelfde tabellen als op hun eigen pagina, beperkt tot dit thema
  // (zonder Themakolom); vergaderingen en agenda blijven een lijst. Route: #themas/<slug>?type=<param>&<filters>.
  const THEMA_TABS = [
    { param: "wetten", label: "Wetten", def: () => WET_DEF, hint: "Zoek op titel, Kamerstuknummer of indiener", alle: "Wetgeving" },
    { param: "amendementen", label: "Amendementen", def: () => motieDef("amendementen"), hint: "Zoek op onderwerp, Kamerlid of Kamerstuknummer", alle: "Amendementen" },
    { param: "moties", label: "Moties", def: () => motieDef("moties"), hint: "Zoek op onderwerp, Kamerlid of Kamerstuknummer", alle: "Moties" },
    { param: "kamerbrieven", label: "Kamerbrieven", def: () => BRIEF_DEF, hint: "Zoek op onderwerp of Kamerstuk", alle: "Kamerbrieven" },
    { param: "kamervragen", label: "Kamervragen", def: () => VRAAG_DEF, hint: "Zoek op onderwerp, Kamerlid of ministerie", alle: "Kamervragen" },
    { param: "kerndocumenten", label: "Overig", def: () => kerndocDef(null), hint: "Zoek op titel, afkorting, uitgever of kenmerk", alle: "Kerndocumenten" },
  ];
  // een tabeldefinitie beperkt tot één thema: zonder Themakolom en -filter, met het adres van de themapagina
  function themaDef(def, slug, param) {
    const inThema = def.filters.thema.waarden;
    const { thema, ...filters } = def.filters;
    return { ...def, filters, kolommen: def.kolommen.filter((c) => c.filter !== "thema"),
      rijen: () => def.rijen().filter((z) => inThema(z).includes(slug)), adres: `themas/${slug}`, vast: `type=${param}` };
  }
  // trefwoord uit data/themas.json als leesbare term(en): "\\bnet(beheer|werk)" -> netbeheer, netwerk; "\\bpm ?10\\b" -> pm 10
  function leesbareTermen(re) {
    const t = re.replace(/\(\?[!=<][^)]*\)/g, "").replace(/\\b|\^|\$/g, "").replace(/\\s[?*+]?/g, " ").replace(/\\d\+?/g, "…")
      .replace(/\[([^\]])[^\]]*\]\??/g, "$1").replace(/\\(.)/g, "$1");
    const g = /^(.*?)\(([^()]*)\)(\??)(.*)$/.exec(t);
    const zonderVraag = (x) => x.replace(/ ?\?/g, (m) => (m.startsWith(" ") ? " " : "")).replace(/\s+/g, " ").trim();
    if (!g) return [zonderVraag(t)];
    const delen = g[2].split("|").map((d) => g[1] + d + g[4]);
    return (g[3] ? [g[1] + g[4], ...delen] : delen).map(zonderVraag);
  }
  // uitklapblok onder de beschrijving van een thema: de trefwoorden waarop items automatisch dit thema krijgen
  function themaTermen(slug) {
    const tw = ((S.data.themas.regels || {})[slug] || {}).trefwoorden || [];
    if (!tw.length) return "";
    const termen = uniek(tw.flatMap(leesbareTermen).filter(Boolean));
    return `<details class="meer thematermen"><summary>Welke termen horen bij dit thema</summary>
      <p>Een item krijgt dit thema als een van deze termen in de titel staat, ook als deel van een langer woord. Bij de wekelijkse review kan een item ook met de hand anders zijn ingedeeld.</p>
      <p class="termen">${termen.map(esc).join(", ")}</p></details>`;
  }
  function themaDetail(slug) {
    const t = S.T.thema(slug);
    if (!t) return `<h1>Thema niet gevonden</h1><p class="themas-intro">Er is geen thema "${esc(slug)}". <a href="#themas">Naar alle thema's</a></p>`;
    const tabs = THEMA_TABS.map((tb) => {
      const def = themaDef(tb.def(), t.slug, tb.param);
      return { ...tb, tdef: def, n: def.rijen().length };
    }).filter((tb) => tb.n);
    let gevraagd = (hashQuery().type || [])[0] || "";
    if (gevraagd === "antwoorden") gevraagd = "kamervragen";
    const actief = tabs.find((tb) => tb.param === gevraagd) || null;
    const adres = `#themas/${esc(t.slug)}`;
    const schak = `<nav class="schakelaar klein" aria-label="Onderdelen van dit thema">
        <a href="${adres}"${actief ? "" : ' aria-current="page"'}>Overzicht</a>
        <a href="#agenda?thema=${encodeURIComponent(t.slug)}">Agenda${ico("pijlrechts")}</a>
        ${tabs.map((tb) => `<a href="${adres}?type=${tb.param}"${tb === actief ? ' aria-current="page"' : ""}>${esc(tb.label)}</a>`).join("")}
      </nav>`;
    const kop = `<p class="small terug"><a href="#themas">Alle thema's</a></p>
      <h1>${esc(t.label)}</h1>
      <p class="themas-intro">${esc(t.description)}</p>${themaTermen(t.slug)}`;
    if (actief) {
      const basis = actief.def();
      return tabelPagina(actief.tdef, kop,
        `${esc(actief.label)} met het thema ${esc(t.label)}; dezelfde tabel als op <a href="#${basis.tab}?thema=${encodeURIComponent(t.slug)}">${esc(actief.alle)}</a>.`,
        "Zoeken", schak); // kort: het veld is hier smal (Tobias, 27 nov 2026)
    }
    // Overzicht: Net binnen en Komt eraan, zoals op de voorpagina, alleen voor dit thema
    const tabLink = (param, tekst) => (tabs.some((tb) => tb.param === param) ? `<a class="knop licht" href="${adres}?type=${param}">${tekst}</a>` : "");
    return `${kop}
      <div class="werkbalk">${schak}</div>
      ${ovOnder(t.slug, "th", `${tabLink("kamervragen", "Alle Kamervragen")}${tabLink("kamerbrieven", "Alle Kamerbrieven")}${tabLink("moties", "Alle moties")}${tabLink("wetten", "Alle wetten")}`,
        `<a class="knop licht" href="#agenda?thema=${encodeURIComponent(t.slug)}">Agenda voor dit thema</a>`)}`;
  }
  /* ---------- Tabellen: Moties & Amendementen, Vragen & Brieven, Wetgeving ---------- */
  // Eén tabelpatroon (DESIGN.md, "Tables"): schakelaar of titel links, zoekveld rechts; categorische kolommen zijn filters
  // (kolomkop opent een menu met vinkjes; binnen een kolom "of", tussen kolommen "en"); alleen de datum sorteert.
  // Een klik op een rij of haar titel klapt de details uit (ook de knop rechts in de titelcel); de bron staat in de details. Filters en zoekterm staan in de URL.
  // Een pagina is een definitie: { tab, rijen(), filters, kolommen, datum, link, zoektekst, detail, knopLabel, eenheid, gedeeld }.
  // tabelpatroon, werkbalk en filters: assets/tabel.js
  const { nlSort, opVolgorde, leegCel, rijTitel, statusPunt, hashQuery, themaKolom, themaFilter, tabelStaat, tabelQuery, tabelPast, tabelGefilterd,
    werkbalk, tekenWerkbalk, bindWerkbalk, meldAantal, tabelPagina, paginaKop, schakelaar } = window.MRTabel;
  // "A, B en C"
  const opsomming = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} en ${xs[xs.length - 1]}` : xs.join(""));
  const naamFractie = (i) => `${esc(i.naam)}${i.fractie ? ` (${esc(i.fractie)})` : ""}`;

  /* ---------- Tekst van moties en amendementen, en de documentweergave (assets/document.js) ---------- */

  // Documentweergave (venster met pdf of Word): assets/document.js
  const { docKnop, docRegel, mlinks, tekstBlok, vulTeksten } = window.MRDocument;

  /* ---------- Wetgeving ---------- */
  // Wetsvoorstellen uit de open data van de Kamer (soort Wetgeving of Initiatiefwetgeving in de gevolgde Kamerstukdossiers).
  const wetNr = (z) => String(z.dossiers[0]?.nummer || "");
  const wetHref = (z) => `#wetgeving/${encodeURIComponent(wetNr(z))}`;
  const wetSoort = (z) => (z.soort === "Initiatiefwetgeving" ? "Initiatiefwetsvoorstel" : "Regering");
  // Wetgevingsproces in gewone taal: besluiten zonder inhoud voor de lezer vallen weg, vaste soorten krijgen een eigen zin
  const STAP_WEG = /^LVIS|^Controversieel - niet|^Ter informatie|^Aanhouden - tot de volgende/;
  const STAP_TEKST = {
    "Leveren inbreng": "Inbreng voor het verslag geleverd.",
    "Aanmelden voor plenaire behandeling": "Aangemeld voor plenaire behandeling.",
    "Agenderen - plenair debat": "Op de lijst gezet voor een plenair debat.",
    "Stemmen - aangenomen": "Aangenomen door de Tweede Kamer.",
    "Stemmen - zonder stemming aannemen": "Aangenomen door de Tweede Kamer, zonder stemming.",
    "Stemmen - verworpen": "Verworpen door de Tweede Kamer.",
  };
  function wetStappen(z) {
    // de Kamerstukken (koninklijke boodschap, voorstel van wet) markeren het indienen zelf; anders één regel op de startdatum
    const stukken = S.data.wetstukken[String(z.dossiers[0]?.nummer)] || [];
    const s = stukken.length ? [] : [{ datum: z.gestartOp, html: "Wetsvoorstel ingediend." }];
    // Kamerstukken (data/tk/wetstukken.json): titel opent de documentweergave, met nummer en Download
    for (const d of stukken) {
      if (d.kamer === "Staatsblad") { s.push({ datum: d.datum, html: `Gepubliceerd in het Staatsblad: ${extLink(d.link, d.titel)}` }); continue; }
      if (d.kamer === "Eerste Kamer") { s.push({ datum: d.datum, html: `Eerste Kamer: ${extLink(d.link, d.titel)} <span class="muted mono">${esc(`${z.dossiers[0].nummer}-${d.volgnummer}`)}</span>` }); continue; }
      s.push({ datum: d.datum, html: docRegel({ ...d, id: d.document }, d.titel, ` <span class="muted mono">${esc(`${z.dossiers[0].nummer}-${d.volgnummer}`)}</span>`) });
    }
    for (const b of z.besluiten) {
      const t = STAP_TEKST[b.soort] || (b.tekst || "").trim();
      if (b.datum && t && !STAP_WEG.test(b.soort || "") && !/^Behandeld\.?$/.test(t)) s.push({ datum: b.datum, html: esc(t) });
    }
    for (const a of wetActiviteiten(z)) {
      const dag = dagNL(new Date(a.Datum));
      if (/^Inbreng/.test(a.Soort) && dag < VANDAAG) continue; // een verstreken inbrengtermijn staat al als besluit ("Inbreng geleverd")
      const opAgenda = S.data.activiteiten.some((x) => x.Nummer === a.Nummer);
      s.push({ datum: dag, html: opAgenda ? `<a href="#agenda/a-${esc(a.Nummer)}">${esc(typeNaam(a.Soort))}</a>` : extLink(a.tkLink, typeNaam(a.Soort)), gepland: a.Status !== "Uitgevoerd" && dag >= VANDAAG,
        tijd: actTijd(a), wie: a.Voortouwnaam || a.Voortouwafkorting ? commissieNaam(a) : "",
        label: /^Inbreng/.test(a.Soort) ? termijn("Sluit", dag) : "" });
    }
    const stem = S.data.stemmingen[z.nummer], sa = S.data.stemActiviteit[z.nummer];
    if (stem >= VANDAAG && !AFGEDAAN.includes(z.uitslag) && !s.some((x) => x.datum === stem && /Stemming/.test(x.html)))
      s.push({ datum: stem, html: sa ? extLink(`https://www.tweedekamer.nl/debat_en_vergadering/plenaire_vergaderingen/details/activiteit?id=${encodeURIComponent(sa)}`, "Stemmingen") : "Stemmingen", gepland: true });
    const gezien = new Set();
    return s.filter((x) => x.datum && !gezien.has(x.datum + x.html) && gezien.add(x.datum + x.html)).sort((a, b) => a.datum.localeCompare(b.datum));
  }
  // de wetten in een titel (MRRegels.wetDelen), met de Geldende wetten uit Kerndocumenten
  const wetDelen = (t) => window.MRRegels.wetDelen(t, kdData().reeksen.filter((d) => d.groep === "wet"));
  // zonder href (de pagina van het wetsvoorstel zelf) is de rest platte tekst
  const wetTitel = (z, href = wetHref(z)) => {
    const t = (z.titel || z.onderwerp || "").replace(/\s+/g, " ").trim();
    let pos = 0, eerste = true, los = "", html = "";
    // aaneengesloten tekst en vet zonder adres is één link; alleen de eerste zit in de tabvolgorde
    const sluit = () => { if (los) { html += href ? `<a class="ltitel wet" href="${href}"${eerste ? "" : ` tabindex="-1"`}>${los}</a>` : los; eerste = false; los = ""; } };
    for (const [i, n, adres, waar] of wetDelen(t)) {
      const vet = `<strong>${esc(t.slice(i, n))}</strong>`;
      los += esc(t.slice(pos, i));
      pos = n;
      if (!adres) { los += vet; continue; }
      sluit();
      html += `<a class="ltitel wet geldend" href="${esc(adres)}" title="Bekijk ${waar === "EUR-Lex" ? "op" : "bij"} ${waar}"${waar === "EUR-Lex" ? ` target="_blank" rel="noopener"` : ""}>${vet}</a>`;
    }
    los += esc(t.slice(pos));
    sluit();
    return html;
  };
  const WET_DEF = {
    tab: "wetgeving", eenheid: "wetsvoorstellen", knopLabel: "Details",
    rijen: () => wetsvoorstellenTK(),
    datum: (z) => z.gestartOp, sleutel: (z) => z.nummer,
    zoektekst: (z) => `${z.titel} ${z.onderwerp} ${z.citeertitel || ""} ${z.nummer} ${kamerstukLabel(z.dossiers)} ${z.indieners.map((i) => i.naam).join(" ")}`,
    filters: {
      thema: themaFilter((z) => TH.zaak(z)),
      status: { label: "Status", waarden: (z) => [wetStatus(z)], orde: opVolgorde(["voorbereiding", "debat", "stemming", "Eerste Kamer", ...AFGEDAAN]), tekst: (v) => uitslagPill(v) },
      soort: { label: "Ingediend door", waarden: (z) => [wetSoort(z)], orde: opVolgorde(["Regering", "Initiatiefwetsvoorstel"]), tekst: (v) => esc(v === "Regering" ? "Regering" : "Kamerleden (initiatief)") },
    },
    kolommen: [
      { titel: true, kop: "Wetsvoorstel", thCls: "ond", tdCls: "ond", cel: (z) => wetTitel(z) },
      { filter: "status", tdCls: "uitslag", cel: (z) => uitslagPill(wetStatus(z)) },
      { filter: "soort", tdCls: "indiener hide-sm", cel: (z) => (z.soort === "Initiatiefwetgeving" ? indienerKort(z) : "Regering") },
      themaKolom((z) => TH.zaak(z)),
      { kop: "Kamerstuk", thCls: "rechts hide-sm", tdCls: "kamerstuk rechts mono hide-sm", cel: (z) => esc(kamerstukLabel(z.dossiers)) },
      { datum: true, kop: "Ingediend" },
    ],
    // uitgeklapte rij: kenmerken, fase en volgende stap; het hele verloop staat op de eigen pagina
    detail: (z) => {
      const door = z.indieners.map(naamFractie);
      const ks = z.dossiers[0];
      return `<div class="mdetail">
        <p>Zaak <span class="mono">${esc(z.nummer)}</span>${ks ? ` · Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span>` : ""} · ingediend ${fmtKort(z.gestartOp)}${door.length ? `, door ${opsomming(door)}` : ""}</p>
        ${faseBlok(z)}
        ${mlinks("", `<a href="${wetHref(z)}">Alles over dit wetsvoorstel</a>${extLink(tkUrl(z), "Bekijk op tweedekamer.nl")}${extLink(z.link, "Bekijk op OpenTK")}`)}
      </div>`;
    },
  };
  function faseBlok(z) {
    const fase = wetFase(z), volgende = wetStappen(z).find((x) => x.gepland);
    return `<div class="mstemming">
      <ol class="wfasen" aria-label="Fase">${WET_FASEN.map((f, i) => `<li class="${i < fase || fase === 4 ? "klaar" : i === fase ? "nu" : ""}"${i === fase ? ` aria-current="step"` : ""}>${f}</li>`).join("")}</ol>
      ${volgende ? `<div class="wp-stap"><p class="k">Volgende stap</p><p class="wp-stapnaam">${volgende.html}</p>
        <p class="wp-stapmeta"><span class="datum">${hoofd(dagKort(volgende.datum))}${volgende.tijd ? ` ${volgende.tijd}` : ""}</span>${volgende.wie ? `<span>${esc(volgende.wie)}</span>` : ""}${volgende.label || termijn("", volgende.datum)}</p></div>`
        : fase === 3 ? `<p>Aangenomen door de Tweede Kamer; nu bij de Eerste Kamer.</p>`
        : wetStb(z) ? `<p>Aangenomen door de Eerste Kamer en gepubliceerd in het Staatsblad (${fmtKort(wetStb(z).datum)}).</p>` : ""}
    </div>`;
  }

  /* Pagina per wetsvoorstel (#wetgeving/<Kamerstuknummer>): fase, dan één tijdlijn per dag (oudste boven) met de stappen,
     Kamerstukken, vergaderingen, eigen mijlpalen (agenda.json met "kamerstuk") en moties en amendementen per stemdag;
     onderaan Kamervragen die het Kamerstuknummer of de titel noemen ("Mogelijk gerelateerd"). */
  const telwoord = (n, een, meer) => `${nl(n)} ${n === 1 ? een : meer}`;
  function stemBlokken(z) {
    const nr = wetNr(z), perDag = new Map();
    for (const x of motiesEnAmendementen().filter((x) => x.dossiers.some((d) => String(d.nummer) === nr))) {
      const dag = x.stemtelling?.datum || S.data.stemmingen[x.nummer] || x.gestartOp;
      if (!perDag.has(dag)) perDag.set(dag, []);
      perDag.get(dag).push(x);
    }
    return [...perDag].map(([dag, xs]) => {
      xs.sort((a, b) => (a.soort === b.soort ? (a.volgnummer || 0) - (b.volgnummer || 0) : a.soort === "Amendement" ? -1 : 1));
      const gestemd = xs.some((x) => x.stemtelling), gepland = !gestemd && xs.some((x) => S.data.stemmingen[x.nummer] === dag);
      const am = xs.filter((x) => x.soort === "Amendement").length, mo = xs.length - am;
      const wat = [am && telwoord(am, "amendement", "amendementen"), mo && telwoord(mo, "motie", "moties")].filter(Boolean).join(" en ");
      return { datum: dag, gepland, html: `${gestemd ? "Gestemd over" : gepland ? "Stemming over" : "Ingediend:"} ${wat}
        <ul class="wtl-zaken">${xs.map((x) => `<li><details class="wtl-zaak" data-zaak="${esc(x.nummer)}"><summary>${stemStatus(x.nummer, x.uitslag) || uitslagPill(x.uitslag)}<span>${esc(x.soort)} over ${esc(onderwerpKlein(x))} <span class="muted">${indienerKort(x)}</span></span></summary><div class="wtl-detail"></div></details></li>`).join("")}</ul>` };
    });
  }
  // een motie of amendement in de tijdlijn klapt open met dezelfde inhoud als de rij op Moties
  document.addEventListener("toggle", (e) => {
    const d = e.target;
    if (!d.matches?.("details.wtl-zaak") || !d.open || d.dataset.klaar) return;
    const z = zaakVanNr(d.dataset.zaak);
    if (!z) return;
    d.dataset.klaar = "1";
    const plek = d.querySelector(".wtl-detail");
    plek.innerHTML = motieDetail(z);
    vulTeksten(plek);
  }, true);
  function wetPagina(nr) {
    const terug = `<p class="small terug"><a href="#wetgeving">Alle wetsvoorstellen</a></p>`;
    const z = wetsvoorstellenTK().find((x) => wetNr(x) === nr);
    if (!z) return `${terug}<h1>Wetsvoorstel niet gevonden</h1><p>Kamerstuk ${esc(nr)} staat niet tussen de wetsvoorstellen op deze site. ${extLink(tkUrl({ soort: "Wetgeving", dossiers: [{ nummer: nr }] }), "Zoek het op tweedekamer.nl")}</p>`;
    const mijlpalen = (S.data.agenda || []).filter((m) => String(m.kamerstuk || "") === nr && /^\d{4}-\d{2}-\d{2}/.test(m.datum || ""))
      .map((m) => ({ datum: m.datum.slice(0, 10), gepland: m.datum.slice(0, 10) >= VANDAAG, html: `${esc(m.type || "Mijlpaal")}: ${m.url ? extLink(m.url, m.titel) : esc(m.titel)}` }));
    const items = [...wetStappen(z), ...stemBlokken(z), ...mijlpalen].filter((x) => x.datum).sort((a, b) => a.datum.localeCompare(b.datum));
    const dagen = new Map();
    for (const x of items) { if (!dagen.has(x.datum)) dagen.set(x.datum, []); dagen.get(x.datum).push(x); }
    // per jaar een kop die blijft staan bij scrollen, met Kamerstuk en fase: zo weet je waar je bent in een lange tijdlijn
    const jaren = new Map();
    for (const dag of dagen) { const j = dag[0].slice(0, 4); if (!jaren.has(j)) jaren.set(j, []); jaren.get(j).push(dag); }
    // Kamervragen die het Kamerstuknummer ("37052" of "37 052") of de (citeer)titel noemen; een vraag en haar antwoord samen
    const rx = new RegExp(`\\b${nr.slice(0, 2)} ?${nr.slice(2)}\\b`), titels = [z.citeertitel, z.titel].filter(Boolean).map((t) => t.toLowerCase());
    const vragen = (S.data.stukken || []).filter((q) => q.soort === "Schriftelijke vragen").filter((q) => {
      const t = `${q.onderwerp || ""} ${q.titel || ""}`;
      return rx.test(t) || titels.some((x) => t.toLowerCase().includes(x));
    });
    // de nieuwste leesbare tekst van het voorstel (ook "Gewijzigd voorstel van wet")
    const voorstel = [...(S.data.wetstukken[nr] || [])].filter((d) => /voorstel van wet/i.test(d.titel) && docKnop(d, "x")).sort((a, b) => b.datum.localeCompare(a.datum))[0];
    const door = z.soort === "Initiatiefwetgeving" ? opsomming(z.indieners.map(naamFractie)) : "Regering";
    return `${terug}
      <h1 class="wp-titel">${wetTitel(z, "")}</h1>
      <p class="wp-meta"><span>Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span></span><span>ingediend ${fmtKort(z.gestartOp)}</span><span>${esc(door)}</span>${themaChips(TH.zaak(z))}</p>
      <div class="wp-fase">${faseBlok(z)}</div>
      ${mlinks(voorstel ? docKnop({ ...voorstel, id: voorstel.document }, "Lees het wetsvoorstel", "") : "", `${extLink(tkUrl(z), "Bekijk op tweedekamer.nl")}${extLink(z.link, "Bekijk op OpenTK")}`, " wp-links")}
      <h2>Wetgevingsproces</h2>
      ${[...jaren].map(([j, ds]) => `<section class="wtl-jaar"><h3 class="tl-weekkop">${j}<span class="muted">Kamerstuk ${esc(nr)} · ${WET_FASEN[wetFase(z)]}</span></h3>
        <ol class="wtl">${ds.map(([d, xs]) => `<li><span class="datum">${fmtKort(d)}</span><ul>${xs.map((x) => `<li>${x.html}${x.gepland ? ` <span class="muted">(gepland)</span>` : ""}</li>`).join("")}</ul></li>`).join("")}</ol></section>`).join("")}
      ${vragen.length ? `<h2>Mogelijk gerelateerd</h2><p class="wp-uitleg">Kamervragen die het Kamerstuknummer of de titel van dit wetsvoorstel noemen.</p>
        <ul class="mstappen">${vragen.map((q) => `<li><span class="datum">${fmtKort(q.datum)}</span> <a href="#vragen?open=${encodeURIComponent(q.id)}">${esc(q.onderwerp || q.titel)}</a></li>`).join("")}</ul>` : ""}`;
  }
  // Geldende wetten: de kerndocumenten uit groepen met pagina "wetgeving" (Wettelijk kader in data/kerndocumenten.json)
  function wettenDef() {
    const K = kdData(), groepen = new Set(K.groepen.filter((g) => g.pagina === "wetgeving").map((g) => g.id));
    return {
      tab: "wetgeving/wetten", eenheid: "wetten", knopLabel: "Details", gedeeld: ["thema"],
      // op alfabet (Tobias, 26 nov 2026): zonder datum laat tabelVolgorde deze volgorde staan
      rijen: () => K.reeksen.filter((d) => groepen.has(d.groep)).sort((a, b) => a.titel.localeCompare(b.titel, "nl")),
      datum: () => "", sleutel: (d) => d.id,
      zoektekst: (d) => [d.titel, d.afkorting, d.kenmerk, d.uitgever].filter(Boolean).join(" "),
      filters: { thema: themaFilter(K.themasVan) },
      kolommen: [
        { titel: true, kop: "Wet", thCls: "ond", tdCls: "ond", cel: (d) => rijTitel(d.titel) },
        themaKolom(K.themasVan),
        { kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (d) => (d.kenmerk ? esc(d.kenmerk) : leegCel("Geen kenmerk")) },
      ],
      detail: kdDetail,
    };
  }
  function wetgeving() {
    const los = /^wetgeving\/(\d+)$/.exec(location.hash.slice(1).split("?")[0]);
    if (los) return wetPagina(los[1]);
    const wetten = location.hash.slice(1).split("?")[0] === "wetgeving/wetten";
    const schak = schakelaar("Wetsvoorstellen of geldende wetten", [["wetgeving", "Wetsvoorstellen"], ["wetgeving/wetten", "Geldende wetten"]], wetten ? "wetgeving/wetten" : "wetgeving");
    const kop = paginaKop("Wetgeving");
    // de schakelaar staat in de kop van de titelkolom (Tobias, 23 nov 2026)
    const metSchak = (def) => ({ ...def, kolommen: def.kolommen.map((c) => (c.titel ? { ...c, kop: schak } : c)) });
    if (wetten) return tabelPagina(metSchak(wettenDef()), kop,
      "Geldende wetten die het kader vormen voor het milieubeleid; de knop in een uitgeklapte wet opent de geldende tekst op wetten.overheid.nl.",
      "Zoek op naam of BWBR-nummer");
    return tabelPagina(metSchak(WET_DEF), kop,
      "Wetsvoorstellen sinds 2019 over milieu, klimaat, energie, water, natuur en leefomgeving, rechtstreeks uit de open data van de Tweede Kamer.",
      "Zoek op titel, Kamerstuknummer of indiener");
  }

  /* ---------- Moties en amendementen ---------- */
  // Eén tabel voor beide soorten; de grote schakelaar bovenaan wisselt tussen #moties en #amendementen (filters gaan mee).
  const SOORT_VAN_TAB = { moties: "Motie", amendementen: "Amendement" };
  // link naar het document op tweedekamer.nl (D-nummer uit de pipeline); anders zoeken op het zaaknummer
  const tkUrl = window.MRThemas.tkUrl;
  const onderwerpZin = (z) => hoofd(korteTitel(z).replace(/\s+/g, " "));
  // in de tabel leest de titel door op de kolomkop "Motie over..."
  const onderwerpKlein = (z) => klein(korteTitel(z).replace(/\s+/g, " "));
  const motieDatum = (z) => z.stemtelling?.datum || z.gestartOp || "";
  const UITSLAG_ORDE = ["aangenomen", "in behandeling", "aangehouden", "verworpen", "ingetrokken", "vervallen", "vervangen"];
  const fractieFilter = (label, indieners) => ({ label, waarden: (z) => uniek(indieners(z).map((i) => fractie(i.fractie)).filter(Boolean)), orde: opVolgorde([]), tekst: (v) => esc(v) });
  function motieDef(tab) {
    const soort = SOORT_VAN_TAB[tab];
    return {
      tab, eenheid: tab, knopLabel: "Stemming per fractie",
      rijen: () => motiesEnAmendementen().filter((z) => z.soort === soort),
      datum: motieDatum, sleutel: (z) => z.nummer,
      zoektekst: (z) => `${z.onderwerp} ${z.titel} ${z.indieners.map((i) => `${i.naam} ${i.fractie}`).join(" ")} ${z.dossiers.map(kamerstuk).join(" ")}`,
      // Indiener telt alle indieners, ook mede-indieners
      filters: {
        thema: themaFilter(TH.zaak),
        uitslag: { label: "Uitslag", waarden: (z) => [z.uitslag || "in behandeling"], orde: opVolgorde(UITSLAG_ORDE), tekst: (v) => uitslagPill(v) },
        appreciatie: { label: "Appreciatie kabinet", waarden: (z) => [appreciatie(z)], orde: opVolgorde([...APPRECIATIES, ""]), tekst: (v) => esc(v || "Geen appreciatie") },
        fractie: fractieFilter("Indiener", (z) => z.indieners),
      },
      kolommen: [
        { titel: true, kop: `${soort} over...`, thCls: "ond", tdCls: "ond", cel: (z) => rijTitel(onderwerpKlein(z)) },
          { filter: "uitslag", tdCls: "uitslag", cel: (z) => uitslagPill(z.uitslag) },
        { filter: "appreciatie", tdCls: "appr hide-sm", cel: (z) => { const a = appreciatie(z), ruw = (z.kabinetsappreciatie || "").trim(); return a ? esc(a) : leegCel(ruw || "Geen appreciatie"); } },
        { filter: "fractie", tdCls: "indiener hide-sm", cel: indienerKort },
        themaKolom(TH.zaak),
        { kop: "Kamerstuk", thCls: "rechts hide-sm", tdCls: "kamerstuk rechts mono hide-sm", cel: (z) => esc(kamerstukLabel(z.dossiers)) },
        { datum: true, kop: "Datum" },
      ],
      detail: motieDetail,
    };
  }
  function moties() {
    const tab = location.hash.slice(1).split(/[/?]/)[0] === "amendementen" ? "amendementen" : "moties";
    return tabelPagina(motieDef(tab), tab === "moties" ? paginaKop("Moties") : paginaKop("Amendementen"),
      "Alle gegevens komen rechtstreeks uit de open data van de Tweede Kamer.",
      "Zoek op onderwerp, Kamerlid of Kamerstuknummer");
  }
  // Uitgeklapte rij: alleen de kenmerken, de stemverhouding, de fracties voor en tegen, en de twee links.
  function motieDetail(z) {
    const b = [...z.besluiten].reverse().find((x) => x.stemmen.length), t = z.stemtelling;
    // elke fractie één keer, ook bij een hoofdelijke stemming (daar staat elk Kamerlid apart in de data)
    const fracties = (soort) => uniek(b.stemmen.filter((s) => s.soort === soort).map((s) => s.fractie)).sort(nlSort.compare);
    const blok = (label, fs) => `<div><div class="k">${label}:</div><div>${fs.length ? fs.map(esc).join(", ") : `<span class="muted">geen</span>`}</div></div>`;
    const eerste = eersteIndiener(z), door = [eerste, ...z.indieners.filter((i) => i !== eerste)].filter(Boolean).map(naamFractie);
    return `<div class="mdetail">
      <p>Zaak <span class="mono">${esc(z.nummer)}</span>${z.document ? ` · document <span class="mono">${esc(z.document)}</span>` : ""} · ingediend ${fmtKort(z.gestartOp)}${door.length ? `, door ${opsomming(door)}` : ""}</p>
      ${tekstBlok(z)}
      ${b && t ? `<div class="mstemming"><p class="mtelling">Voor ${nl(t.voor)} / Tegen ${nl(t.tegen)}</p>
        <div class="mstemmen">${blok("Voor", fracties("Voor"))}${blok("Tegen", fracties("Tegen"))}</div></div>` : S.data.stemmingen[z.nummer] ? "" : `<p class="muted">Nog geen stemming</p>`}
      ${vergaderRegels(z)}
      ${mlinks(docKnop({ ...z, id: z.document, titel: z.onderwerp, link: tkUrl(z) }, "Bekijk het origineel", ""), `${extLink(tkUrl(z), "Bekijk op tweedekamer.nl")}${extLink(z.link, "Bekijk op OpenTK")}`)}
    </div>`;
  }
  // "Ingediend bij" (vergadering op de Agenda) en "Stemming" (plenaire Stemmingen op tweedekamer.nl)
  // "Commissiedebat: Klimaat", maar "Tweeminutendebat Kernenergie" niet dubbel
  const vergaderNaam = (a) => { const t = typeNaam(a.Soort), o = String(a.Onderwerp || "").trim(); return o && !o.toLowerCase().startsWith(t.toLowerCase()) ? `${t}: ${o}` : o || t; };
  function vergaderRegels(z) {
    const { actVanZaak, tmdNaarCd } = motieKoppeling();
    const actById = (nr) => S.data.activiteiten.find((a) => a.Nummer === nr);
    const vlink = (a) => `<a href="#agenda/a-${esc(a.Nummer)}">${esc(vergaderNaam(a))}</a>, ${esc(dagKort(dagNL(new Date(a.Datum))))}`;
    const uit = [];
    const a = actVanZaak.get(z.nummer);
    if (a) {
      const cd = tmdNaarCd.has(a.Nummer) && actById(tmdNaarCd.get(a.Nummer));
      uit.push(`<p>Ingediend bij ${vlink(a)}${cd ? ` (bij ${vlink(cd)})` : ""}</p>`);
    }
    const dag = S.data.stemmingen[z.nummer], sa = S.data.stemActiviteit[z.nummer];
    if (dag) {
      const tekst = `${dag >= VANDAAG ? "Stemming gepland" : "Gestemd"} ${dagKort(dag)}`;
      uit.push(`<p>${sa ? extLink(`https://www.tweedekamer.nl/debat_en_vergadering/plenaire_vergaderingen/details/activiteit?id=${encodeURIComponent(sa)}`, `${tekst} (plenaire stemmingen)`) : esc(tekst)}</p>`);
    }
    return uit.join("");
  }

  /* ---------- Vragen & Brieven ---------- */
  // Kamerbrieven, Kamervragen en antwoorden daarop (data/tk/stukken.json). Een vraag en haar antwoord delen het zaaknummer
  // en staan samen in één rij van de tabel Kamervragen. Antwoordtermijn: drie weken (Reglement van Orde).
  const stukkenInSector = () => (S.data.stukken || []).slice().sort((a, b) => (b.datum || "").localeCompare(a.datum || ""));
  const isVraag = (x) => x.soort === "Schriftelijke vragen";
  const isAntwoord = (x) => /^Antwoord/.test(x.soort || "");
  // "Antwoord op vragen van het lid Kostić over ..." -> ["Kostić"] (alleen als de vraag zelf niet in de data staat)
  const vragenstellersUitTitel = (t) => { const m = /vragen van (?:het lid|de leden) (.+?) (?:over|inzake|naar aanleiding van) /i.exec(t || ""); return m ? m[1].split(/,\s*| en /).map((n) => n.trim()).filter(Boolean) : []; };
  // een verzoek heeft geen termijn, en de koppeling met een antwoord is niet volledig: dus nooit "open" of "verstreken"
  const GEEN_ANTWOORD = "Geen antwoord bekend";
  const commissieKort = (v) => String(v.commissie || "").replace(/^(vaste |algemene )?commissie voor (de )?/i, "") || "onbekend";
  let _vragen = null;
  function vraagRijen() {
    if (_vragen && _vragen.bron === S.data.stukken) return _vragen.rijen;
    const per = new Map();
    for (const x of stukkenInSector()) {
      if (!isVraag(x) && !isAntwoord(x)) continue;
      const k = x.zaak || x.id;
      const r = per.get(k) || { zaak: x.zaak, vraag: null, antwoorden: [] };
      if (isVraag(x)) r.vraag = x; else r.antwoorden.push(x);
      per.set(k, r);
    }
    const rijen = [...per.values()].map((r) => {
      r.antwoorden.sort((a, b) => (a.datum || "").localeCompare(b.datum || ""));
      const a = r.antwoorden[0], v = r.vraag;
      r.id = v ? v.id : a.id;
      r.datum = v ? v.datum : a.datum;
      r.titel = v ? v.onderwerp || v.titel : window.MRThemas.stukTitel(a);
      r.indieners = v ? v.indieners || [] : vragenstellersUitTitel(zonderVoorletters(a.onderwerp || a.titel)).map((naam) => ({ naam }));
      r.ministeries = v ? (v.ministeries && v.ministeries.length ? v.ministeries : [v.ministerie].filter(Boolean)) : uniek(r.antwoorden.map((x) => x.ministerie).filter(Boolean));
      r.link = (v || a).link;
      r.uitstel = (v && v.uitstel) || [];
      ({ dagen: r.dagen, status: r.status } = vraagStand(r, VANDAAG));
      r.dossiers = [...(v ? v.dossiers || [] : []), ...r.antwoorden.flatMap((x) => x.dossiers || [])];
      r.kamerstuk = r.antwoorden.map((x) => x.kamerstuk).find(Boolean) || (v && v.kamerstuk) || null;
      return r;
    });
    for (const x of (S.data.verzoeken || [])) rijen.push({
      id: x.id, zaak: x.zaak, verzoek: x, vraag: null, antwoorden: [], uitstel: [], datum: x.datum, titel: window.MRThemas.verzoekTitel(x),
      indieners: [], ministeries: x.ministeries, link: x.link, dagen: null, dossiers: [], kamerstuk: null,
      status: x.antwoorden.length ? "Beantwoord" : GEEN_ANTWOORD });
    rijen.sort((a, b) => (b.datum || "").localeCompare(a.datum || ""));
    _vragen = { bron: S.data.stukken, rijen };
    return rijen;
  }
  const themasVraag = onthoud((r) => r.verzoek ? TH.verzoek(r.verzoek) : uniek([r.vraag, ...r.antwoorden].filter(Boolean).flatMap(TH.stuk)), (r) => r.id);
  const VRAAG_STATUS = { Beantwoord: "afgedaan", Open: "openstaand", "Uitstel gemeld": "openstaand", "Termijn verstreken": "openstaand", [GEEN_ANTWOORD]: "ingetrokken" };
  const vraagSoort = (r) => (r.verzoek ? "Commissieverzoek" : "Kamervraag");
  const vraagStatus = (r) => statusPunt(r.status, VRAAG_STATUS[r.status]);
  const commissieAfk = (v) => { const a = (S.data.activiteiten || []).find((x) => x.Voortouwnaam === v.commissie && x.Voortouwafkorting); return `Commissie ${a ? a.Voortouwafkorting : commissieKort(v)}`; };
  function vragenstellerKort(r) {
    if (r.verzoek) return `<span title="${esc(hoofd(r.verzoek.commissie || ""))}">${esc(commissieAfk(r.verzoek))}</span>`;
    const i = r.indieners[0];
    if (!i) return leegCel("Vragensteller onbekend");
    const naam = achternaam(i.naam), fr = i.fractie && i.fractie !== naam ? ` (${esc(i.fractie)})` : "";
    return `<span title="${esc(r.indieners.map((x) => `${x.naam}${x.fractie ? ` (${x.fractie})` : ""}`).join(", "))}">${esc(naam)}${fr}${r.indieners.length > 1 ? ` <span class="muted">c.s.</span>` : ""}</span>`;
  }
  const ministerieKort = (ms) => (ms.length ? `<span title="${esc(ms.join("; "))}">${esc(ms[0])}${ms.length > 1 ? ` <span class="muted">+${ms.length - 1}</span>` : ""}</span>` : leegCel("Onbekend"));
  // titels lezen door op de kolomkop ("Vragen over...", "Kamerbrief over...")
  const overKlein = (t) => klein(String(t || "").trim().replace(/\s+/g, " ").replace(/^(over|inzake) /i, ""));
  // bijlagen bij een Kamerbrief of antwoord (beslisnota, rapporten, analyses), uit de Kamerdata
  const metRapport = (b) => window.MRThemas.metRapport(b, S.data.rapporten);
  // beslisnota's staan altijd bovenaan (Tobias, 24 nov 2026); in het venster gaat "Op tweedekamer.nl" naar de brief of het antwoord (link)
  const isBeslisnota = (b) => /beslisnota/i.test(b.titel);
  const bijlagenBlok = (stukken) => {
    const lijst = stukken.flatMap((x) => (x.bijlagen || []).map((b) => ({ ...b, link: x.link || b.link }))).sort((a, b) => isBeslisnota(b) - isBeslisnota(a));
    return lijst.length ? `<div class="mstemming"><p class="mtelling">${lijst.length === 1 ? "Bijlage" : `Bijlagen (${lijst.length})`}</p><ul class="mstappen">${lijst.map((b) => `<li>${metRapport(b) ? `<span class="badge rapport">Rapport:</span> ` : ""}${docRegel(b, b.titel, b.bestand ? ` <span class="muted mono">${esc(b.bestand)}</span>` : "")}</li>`).join("")}</ul></div>` : "";
  };
  function verzoekDetail(v) {
    // een gekoppelde brief: de rij op Kamerbrieven als die er is, anders tweedekamer.nl
    const antw = v.antwoorden.map((a) => {
      const b = (S.data.stukken || []).find((x) => x.zaak === a.zaak && x.soort === "Brief regering");
      return `<li><span class="datum">${fmtKort(a.datum)}</span> ${b ? `<a href="#brieven?open=${encodeURIComponent(b.id)}">${esc(a.onderwerp)}</a>` : extLink(a.link, a.onderwerp)}</li>`;
    });
    return `<div class="mdetail">
      <p>Zaak <span class="mono">${esc(v.zaak)}</span> · document <span class="mono">${esc(v.id)}</span> · ${fmtKort(v.datum)}, van de ${esc(v.commissie || "commissie (onbekend)")}${v.gerichtAan.length ? `; gericht aan ${opsomming(v.gerichtAan.map(esc))}` : ""}</p>
      <div class="mstemming"><p class="mtelling">${antw.length ? "Kamerbrief met antwoord" : GEEN_ANTWOORD}</p>
        ${antw.length ? `<ul class="mstappen">${antw.join("")}</ul>` : ""}
        <p class="muted">De koppeling tussen verzoek en Kamerbrief komt van de Tweede Kamer en is niet volledig. Voor een verzoek geldt geen vaste antwoordtermijn.</p></div>
      ${mlinks(docKnop({ ...v, titel: v.onderwerp }, "Lees het verzoek", ""), extLink(v.link, "Bekijk op tweedekamer.nl"))}
    </div>`;
  }
  const VRAAG_DEF = {
    tab: "vragen", eenheid: "Kamervragen", knopLabel: "Vraag en antwoord",
    rijen: vraagRijen, datum: (r) => r.datum, sleutel: (r) => r.id,
    zoektekst: (r) => `${r.titel} ${r.zaak || ""} ${r.kamerstuk || ""} ${r.indieners.map((i) => `${i.naam} ${i.fractie || ""}`).join(" ")} ${r.verzoek ? `${r.id} ${r.verzoek.commissie} ${r.verzoek.gerichtAan.join(" ")} ` : ""}${r.ministeries.join(" ")} ${[r.vraag, ...r.antwoorden].filter(Boolean).map((x) => `${x.id} ${x.ondertekenaar || ""} ${x.onderwerp || ""}`).join(" ")} ${r.dossiers.map((d) => `${d.nummer} ${d.titel || ""}`).join(" ")}`,
    filters: {
      thema: themaFilter(themasVraag),
      soort: { label: "Soort", waarden: (r) => [vraagSoort(r)], orde: opVolgorde(["Kamervraag", "Commissieverzoek"]), tekst: (v) => esc(v) },
      status: { label: "Status", waarden: (r) => [r.status], orde: opVolgorde(["Beantwoord", "Open", "Uitstel gemeld", "Termijn verstreken", GEEN_ANTWOORD]), tekst: (v) => statusPunt(v, VRAAG_STATUS[v]) },
      fractie: { label: "Gesteld door", waarden: (r) => (r.verzoek ? [`Commissie ${commissieKort(r.verzoek)}`] : uniek(r.indieners.map((i) => fractie(i.fractie)).filter(Boolean))),
        orde: (vs) => [...vs].sort((a, b) => a.startsWith("Commissie ") - b.startsWith("Commissie ") || nlSort.compare(a, b)), tekst: (v) => esc(v) },
      ministerie: { label: "Gericht aan", waarden: (r) => (r.ministeries.length ? r.ministeries : [""]), orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Vragen over...", thCls: "ond", tdCls: "ond", cel: (r) => rijTitel(overKlein(r.titel)) },
      { filter: "soort", tdCls: "uitslag", cel: vraagSoort },
      { filter: "status", tdCls: "uitslag", cel: vraagStatus },
      { filter: "fractie", tdCls: "indiener hide-sm", cel: vragenstellerKort },
      { filter: "ministerie", tdCls: "ministerie hide-sm", cel: (r) => ministerieKort(r.ministeries) },
      themaKolom(themasVraag),
      { datum: true, kop: "Gesteld" },
    ],
    detail: (r) => {
      if (r.verzoek) return verzoekDetail(r.verzoek);
      const v = r.vraag;
      const door = r.indieners.map(naamFractie);
      const aan = v ? (v.ministeries || []).length ? v.ministeries : [v.ministerie].filter(Boolean) : [];
      // het antwoord is de hoofdknop; zonder antwoord zijn dat de vragen
      const antwKnop = r.antwoorden.map((a, i) => docKnop({ ...a, titel: a.onderwerp || r.titel }, r.antwoorden.length > 1 ? `Lees antwoord ${i + 1}` : "Lees het antwoord", i ? "licht" : "")).join("");
      const antw = r.antwoorden.map((a) => `<li><span class="datum">${fmtKort(a.datum)}</span> ${a.soort.includes("nader") ? "Nader antwoord" : "Beantwoord"}${a.ondertekenaar ? ` door ${esc(a.ondertekenaar)}${a.functie ? ` (${esc(a.functie)})` : ""}` : ""}${v && a.datum && v.datum ? `, na ${nl(dagenTot(v.datum, a.datum))} dagen` : ""} · ${docRegel({ ...a, titel: a.onderwerp || r.titel }, "antwoord")}${a.kamerstuk ? ` · <span class="mono">${esc(a.kamerstuk)}</span>` : ""}</li>`);
      // uitgestelde beantwoording staat vóór het antwoord, ook als dat er al is
      const uitstel = r.uitstel.map((u) => `<li><span class="datum">${fmtKort(u.datum)}</span> Uitstel gemeld · ${docRegel({ ...u, titel: `Uitstel: ${r.titel}` }, "mededeling")}</li>`);
      return `<div class="mdetail">
        <p>Zaak <span class="mono">${esc(r.zaak || "onbekend")}</span>${v ? ` · document <span class="mono">${esc(v.id)}</span> · gesteld ${fmtKort(v.datum)}` : ""}${door.length ? `, door ${opsomming(door)}` : ""}${aan.length ? `; gericht aan ${opsomming(aan.map(esc))}` : ""}</p>
        <div class="mstemming"><p class="mtelling">${r.antwoorden.length ? "Antwoord" : r.dagen > ANTWOORD_TERMIJN ? `Nog niet beantwoord, ${nl(r.dagen)} dagen na het stellen (termijn ${ANTWOORD_TERMIJN} dagen)` : `Nog niet beantwoord${r.dagen != null ? `, ${nl(r.dagen)} ${r.dagen === 1 ? "dag" : "dagen"} na het stellen` : ""}`}</p>
          ${uitstel.length + antw.length ? `<ul class="mstappen">${uitstel.join("")}${antw.join("")}</ul>` : ""}</div>
        ${v ? "" : `<p class="muted">De vraag zelf is van voor het begin van deze gegevens.</p>`}
        ${mlinks(`${antwKnop}${v ? docKnop({ ...v, titel: v.onderwerp || r.titel }, "Lees de vragen", antwKnop ? "licht" : "") : ""}`, `${v ? extLink(v.link, "Vragen op tweedekamer.nl") : ""}${r.antwoorden.map((a, i) => extLink(a.link, r.antwoorden.length > 1 ? `Antwoord ${i + 1} op tweedekamer.nl` : "Antwoord op tweedekamer.nl")).join("")}`)}
        ${bijlagenBlok(r.antwoorden)}
      </div>`;
    },
  };
  const BRIEF_DEF = {
    tab: "brieven", eenheid: "Kamerbrieven", knopLabel: "Details",
    rijen: () => stukkenInSector().filter((x) => x.soort === "Brief regering"),
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.onderwerp} ${x.titel} ${x.ondertekenaar || ""} ${x.ministerie || ""} ${x.kamerstuk || ""} ${x.id} ${(x.dossiers || []).map((d) => `${d.nummer} ${d.titel || ""}`).join(" ")} ${(x.bijlagen || []).map((b) => `${b.id} ${b.titel}`).join(" ")}`,
    filters: {
      thema: themaFilter((x) => TH.stuk(x)),
      ministerie: { label: "Ministerie", waarden: (x) => [x.ministerie || ""], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
      kamer: { label: "Kamer", waarden: (x) => [x.kamer || "Tweede Kamer"], orde: opVolgorde(["Tweede Kamer", "Eerste Kamer"]), tekst: (v) => esc(v) },
      rapport: { label: "Rapport?", waarden: (x) => [(x.bijlagen || []).some(metRapport) ? "ja" : "nee"], orde: opVolgorde(["ja", "nee"]), tekst: (v) => (v === "ja" ? "Bevat rapport" : "Zonder rapport") },
    },
    kolommen: [
      { titel: true, kop: "Kamerbrief over...", thCls: "ond", tdCls: "ond", cel: (x) => rijTitel(overKlein(x.onderwerp || x.titel)) },
      { filter: "ministerie", tdCls: "uitslag ministerie", cel: (x) => esc(x.ministerie || "Onbekend") },
      { filter: "kamer", tdCls: "uitslag", cel: (x) => esc(x.kamer || "Tweede Kamer") },
      { filter: "rapport", tdCls: "rapport", cel: (x) => ((x.bijlagen || []).some(metRapport) ? `${ico("vink")}<span class="sr-only">Bevat rapport</span>` : leegCel("Zonder rapport")) },
      themaKolom((x) => TH.stuk(x)),
      { kop: "Kamerstuk", thCls: "rechts hide-sm", tdCls: "kamerstuk rechts mono hide-sm", cel: (x) => esc(x.kamerstuk || ((x.dossiers || [])[0] || {}).nummer || "") },
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => {
      const ds = x.dossiers || [];
      const verz = x.zaak ? (S.data.verzoeken || []).filter((v) => v.antwoorden.some((a) => a.zaak === x.zaak)) : [];
      return `<div class="mdetail">
        <p>${x.kamer ? `${esc(x.ekSoort || "Kamerstuk")} aan de Eerste Kamer · ` : ""}Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.ondertekenaar ? `, ondertekend door ${esc(x.ondertekenaar)}${x.functie ? ` (${esc(x.functie)})` : ""}` : ""}</p>
        ${ds.length ? `<div class="mstemming"><p class="mtelling">Kamerstuk</p><ul class="mstappen">${ds.map((d) => `<li><span class="mono">${esc(kamerstuk(d))}</span> ${esc(d.titel || "")}</li>`).join("")}</ul></div>` : ""}
        ${verz.length ? `<div class="mstemming"><p class="mtelling">Op verzoek van</p><ul class="mstappen">${verz.map((v) => `<li><span class="datum">${fmtKort(v.datum)}</span> Commissie ${esc(commissieKort(v))}: <a href="#vragen?open=${encodeURIComponent(v.id)}">${esc(window.MRThemas.verzoekTitel(v))}</a></li>`).join("")}</ul></div>` : ""}
        ${(x.besluiten || []).length ? `<div class="mstemming"><p class="mtelling">Besluit commissie</p><ul class="mstappen">${x.besluiten.map((b) => `<li><span class="datum">${fmtKort(b.datum)}</span> <a href="#agenda/a-${encodeURIComponent(b.activiteit)}">Procedurevergadering ${esc(b.commissie)}</a>: ${b.teksten.map(esc).join(" ")}</li>`).join("")}</ul></div>` : ""}
        ${mlinks(docKnop({ ...x, titel: x.onderwerp || x.titel }, "Lees de brief", ""), extLink(x.link, x.kamer ? "Bekijk op officielebekendmakingen.nl" : "Bekijk op tweedekamer.nl"))}
        ${bijlagenBlok([x])}
      </div>`;
    },
  };
  function vragenBrieven() {
    const tab = location.hash.slice(1).split(/[/?]/)[0] === "brieven" ? "brieven" : "vragen";
    return tabelPagina(tab === "brieven" ? BRIEF_DEF : VRAAG_DEF,
      tab === "brieven" ? paginaKop("Kamerbrieven") : paginaKop("Kamervragen"),
      tab === "brieven"
        ? "Kamerbrieven van ministeries over milieu, klimaat, energie, water, natuur en leefomgeving."
        : `Schriftelijke vragen van Kamerleden met het antwoord van het kabinet in dezelfde rij, en verzoeken van Kamercommissies aan bewindspersonen. Voor Kamervragen heeft het kabinet ${ANTWOORD_TERMIJN} dagen om te antwoorden.`,
      tab === "brieven" ? "Zoek op onderwerp of Kamerstuk" : "Zoek op onderwerp, Kamerlid of ministerie");
  }

  /* ---------- Kerndocumenten (#documenten) ----------
     Vaste documenten voor beleidsonderzoek (data/kerndocumenten.json) plus de begrotingsstukken uit de Kamerdata
     (data/tk/begrotingen.json), in het tabelpatroon van Moties & Amendementen: een schakelaar met een tab per groep
     (#documenten/<groep>) en één tabel. Per reeks de nieuwste editie; eerdere edities staan in de uitgeklapte rij.
     Begrotingen en jaarverslagen zijn een rij per hoofdstuk. Groepen met pagina "wetgeving" staan op Wetgeving
     (Geldende wetten), groepen met verborgen: true nergens (dat filtert MRThemas.kerndocumenten al). */
  let _kd = null;
  function kdData() {
    if (_kd && _kd.bron === S.data.kerndocumenten) return _kd;
    const M = window.MRThemas, alle = M.kerndocumenten(S.data.kerndocumenten, S.data.begrotingen, S.data.rapporten, S.data.stukken);
    const groepen = (S.data.kerndocumenten.groepen || []).filter((g) => !g.verborgen);
    const reeksen = M.kerndocReeksen(alle);
    const themasVan = onthoud(TH.kerndoc, (d) => d.id);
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
      { titel: true, kop: groep === "rapporten" ? "Rapport" : "Document", thCls: "ond", tdCls: "ond", cel: (d) => rijTitel(d.titel) },
      ...(groep ? [] : [{ filter: "groep", tdCls: "uitslag", cel: (d) => esc(groepLabel.get(d.groep) || "") }]),
      ...(groep === "rapporten" ? [] : [{ filter: "soort", tdCls: "uitslag", cel: (d) => esc(d.soort || "Document") }]),
      ...(groep === "begroting" ? [{ filter: "hoofdstuk", tdCls: "kamerstuk mono", cel: (d) => (d.hoofdstuk ? `<span title="${esc(K.hoofdstukNaam.get(d.hoofdstuk) || "")}">${esc(d.hoofdstuk)}</span>` : leegCel("Rijksbreed")) }] : []),
      { filter: "uitgever", tdCls: "ministerie hide-sm", cel: (d) => (d.uitgever ? esc(d.uitgever) : leegCel("Onbekend")) },
      themaKolom(themasKd),
      ...(groep === "rapporten" ? [] : [{ kop: "Kenmerk", thCls: "rechts hide-sm", tdCls: "kamerstuk rechts mono hide-sm", cel: (d) => (d.kenmerk ? `<span title="${esc(d.kenmerk)}">${esc(kdKenmerk(d.kenmerk))}</span>` : leegCel("Geen kenmerk")) }]),
      { datum: true, kop: "Datum" },
    ];
    return {
      tab: groep ? `kerndocumenten/${groep}` : "kerndocumenten", eenheid: "kerndocumenten", knopLabel: "Details",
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
    return tabelPagina(kerndocDef(groep), paginaKop(g.label || "Kerndocumenten"), "", "Zoek op titel, afkorting, uitgever of kenmerk");
  }

  function over() {
    const m = S.data.meta;
    return `<h1>Over MilieuRadar</h1>
      <div class="card tekstkaart">
        <p>MilieuRadar volgt Nederlands milieubeleid in het parlement: wetsvoorstellen, moties en amendementen met de stemming per fractie, de agenda van de Kamer met samenvattingen van debatten, Kamervragen met de antwoorden, en Kamerbrieven. Alle fracties krijgen evenveel ruimte.</p>
        <h3>Hoe het werkt</h3>
        <ul>
          <li><b>Automatisch:</b> een script haalt moties, amendementen, stemmingen, activiteiten, Kamerbrieven, Kamervragen en de antwoorden daarop, uitstelberichten en verzoeken van Kamercommissies op uit de <a href="https://opendata.tweedekamer.nl">open data van de Tweede Kamer</a>. Daar komt geen AI aan te pas.</li>
          <li><b>Samenvattingen:</b> debatten worden door Claude samengevat op basis van automatische transcripten van <a href="https://gehoord.de/beraadslagingen">gehoord.de</a>. Die transcripten zijn niet door mensen gecorrigeerd en sprekers kunnen er soms een paar seconden naast zitten. Gebruik de links om na te luisteren en citeer de Handelingen.</li>
          <li><b>Toezeggingen</b> bij een samengevatte vergadering komen uit het toezeggingenregister van de Tweede Kamer; als de vergadering daar nog niet in staat, uit de samenvatting.</li>
          <li><b>Thema's</b>: alles valt in tien vaste thema's (zie <a href="#themas">Thema's</a>). Een voorstel komt uit trefwoorden in titels, agendapunten en Kamerstukdossiers; nagekeken indelingen gaan daarvoor. Wat de trefwoorden niet zeker kunnen indelen, blijft zonder thema tot het is beoordeeld. Moties worden aan een vergadering gekoppeld als de datum en het Kamerstukdossier overeenkomen; bij twijfel niet.</li>
          <li><b>Privacy:</b> de site gebruikt geen cookies of tracking.</li>
        </ul>
        <h3>Status</h3>
        <dl class="facts"><dt>Kamerdata</dt><dd>${m.bijgewerkt ? fmtDatum(m.bijgewerkt) : "nog niet opgehaald"} (${m.aantalZaken ?? 0} zaken, ${m.aantalActiviteiten ?? 0} activiteiten, ${m.aantalStukken ?? 0} brieven, vragen en antwoorden)</dd>
        <dt>Periode</dt><dd>vanaf ${fmtDatum(S.data.config.startdatum)}</dd>
        ${m.fouten?.length ? `<dt>Meldingen</dt><dd>${m.fouten.map(esc).join("<br>")}</dd>` : ""}</dl>
      </div>`;
  }

  init();
})();
