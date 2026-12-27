/* MilieuRadar: leest de JSON-bestanden in data/ en tekent de pagina. Geen build-stap nodig.
   Regels per pagina, eerst lezen: agent_docs/paginas/overzicht.md en onderwerpen.md. */
(function () {
  "use strict";
  // gedeelde bouwstenen (assets/kern.js)
  const { S, $, esc, VANDAAG, NIEUW_VANAF, GRENS_LABEL, fmtDatum, fmtKort, fmtDag, dagKop, fmtTijdstip, nl, hoofd, ico, load, uitslagPill, uniek, soortTag, soortKol, zaakVanNr, minderBeweging, telwoord, dagKort, minKort, onthoud, indienerKort, stukHref } = window.MRKern;
  // gedeelde regels (assets/tags.js): ook gebruikt door de zoekfunctie en de scripts in pipeline/
  const { THEMAS, bevatWoorden, lijstHref, motieHref, wetHref, korteTitel, stukSoort, kamerstukLabel, wooTitel } = window.MRTags;
  // regels over wetsvoorstellen, moties en vergaderingen (assets/regels.js); de functies met data worden in init() gezet
  const { zonderVoorletters, isVraag } = window.MRRegels;
  const { zoeken, bindZoekveld, zoekVraag } = window.MRZoekpagina;
  const { agenda, komtEraan, motieItems, NIET_GESTEMD } = window.MRAgenda;
  // pagina's per familie (assets/moties.js, wetgeving.js, documenten.js, achtergrond.js) en de gedeelde tabelhelpers (assets/tabel.js)
  const { DEFS, FV_SOORT, SO_SOORT, VRAAG_PAGINAS, vraagPaginaVoor, vragenstellerKort } = window.MRDocumenten;
  const { wetgeving } = window.MRWetgeving;
  const { KOLOMMEN, bindLijstZoek, hashQuery, kolomPagina, kruimel, lijstZoek, tabelPagina, zoekVerder } = window.MRTabel;
  const { ingediendNaam, moties } = window.MRMoties;
  const { achtergrondDef, achtergrondPagina } = window.MRAchtergrond;
  const { onderwerpZin } = window.MRKern;
  const { THEMADELEN, dossiersPagina } = window.MRDossiers;
  const { kamerledenPagina } = window.MRKamerleden;
  // S.TH en S.regels worden pas in init() gezet: definities die bij het laden worden gemaakt (WET_DEF in wetgeving.js, BRIEF_DEF in documenten.js) lezen ze daarom in een pijlfunctie
  // S.data.<naam>: het bestand, en wat geldt als het niet laadt
  const BRONNEN = {
    config: ["pipeline/config.json", { sectoren: {} }],
    debatten: ["data/debatten.json", { debatten: [] }],
    agenda: ["data/agenda.json", { items: [] }],
    synoniemen: ["data/zoeksynoniemen.json", { groepen: [] }],
    tagregels: ["data/tags.json", { tags: {} }],
    achtergrond: ["data/achtergrond.json", {}],
    rapporten: ["data/rapporten.json", {}],
    gehoord: ["data/gehoord.json", { debatten: {}, vragenuur: {} }],
    toezeggingBrieven: ["data/toezeggingen.json", { brieven: {} }],
    recessen: ["data/recessen.json", { recessen: [] }],
    meta: ["data/tk/meta.json", {}],
    stemmingen: ["data/tk/stemmingen.json", {}],
    wetstukken: ["data/tk/wetstukken.json", {}],
    europa: ["data/tk/europa.json", {}],
    transcripten: ["data/tk/transcripten.json", {}],
    ...Object.fromEntries(["zaken", "activiteiten", "stukken", "toezeggingen", "begrotingen", "verzoeken", "positionpapers", "verslagen", "initiatiefnotas", "amvbs", "petities", "woo", "plenair", "kalender", "kamerleden"].map((n) => [n, [`data/tk/${n}.json`, []]])),
  };
  async function init() {
    // shortcut: alle data in één keer (17 dec 2026: ~14 MB, ~1,9 MB met gzip, alles parsen ~40 ms); per pagina laden pas
    // als de data flink groeit of de eerste weergave merkbaar traag wordt (audit .impeccable/audit/, P2 "All data loads up front")
    const d = Object.fromEntries(await Promise.all(Object.entries(BRONNEN).map(async ([k, [pad, leeg]]) => [k, await load(pad, leeg)])));
    const { debatten, agenda, stemmingen, gehoord, toezeggingBrieven } = d;
    // de lijsten uit hun bestand gehaald; de rest staat in S.data zoals in het bestand
    S.data = { ...d, ...window.MRRegels.stemTabellen(stemmingen), debatten: debatten.debatten, agenda: agenda.items, gehoord: gehoord.debatten, vragenuur: gehoord.vragenuur || {}, toezeggingBrieven: toezeggingBrieven.brieven };
    if (!d.zaken.length && !d.activiteiten.length && !debatten.debatten.length) {
      $("#stamp").textContent = "";
      $("#view").innerHTML = `<div class="card empty laadfout"><h2>De gegevens konden niet worden geladen</h2><p>Controleer je verbinding en probeer het opnieuw.</p><button type="button" class="knop" onclick="location.reload()">Opnieuw proberen</button></div>`;
      zetOpening(); // het menu in de kop komt terug
      return;
    }
    S.T = window.MRTags.maak(d.tagregels);
    S.TH = window.MRTags.tagsVoor(S.T, S.data);
    S.regels = window.MRRegels.maak(S.data, S.TH);
    // meest recente moment waarop data of samenvattingen zijn bijgewerkt
    const stempels = Object.values(d).map((x) => x.bijgewerkt).filter(Boolean).map((t) => new Date(t)).filter((d) => !isNaN(d));
    $("#stamp").textContent = stempels.length ? `Bijgewerkt: ${fmtTijdstip(new Date(Math.max(...stempels)))}` : "";
    bindZoekveld();
    window.addEventListener("hashchange", route);
    route();
  }


  /* ---------- Kop: glijdende tab-aanduiding, hoogte van de kop, randvervaging ---------- */
  const NAV = $("nav.tabs");
  const GLIJ = document.createElement("span");
  GLIJ.className = "tab-glij"; GLIJ.setAttribute("aria-hidden", "true");
  NAV.prepend(GLIJ); NAV.classList.add("glij");
  let _glijGezet = false;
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

  // Schakelaars: het bosgroene vlak glijdt van de vorige naar de nieuwe keuze, zoals in de kop (Tobias, 22 dec 2026). Elke schakelaar wordt na
  // een keuze opnieuw getekend; daarom onthouden we per schakelaar (naam en opties) welke optie gekozen was, alleen zolang hij op de pagina staat.
  let _gekozen = new Map();
  new MutationObserver(() => {
    const nu = new Map();
    for (const s of document.querySelectorAll("#view .schakelaar")) {
      const opties = [...s.children], i = opties.findIndex((o) => o.matches('[aria-current="page"], [aria-pressed="true"]'));
      if (i < 0) continue;
      const sleutel = [s.getAttribute("aria-label"), ...opties.map((o) => o.firstChild.textContent.trim())].join("|"), was = opties[_gekozen.get(sleutel)], naar = opties[i];
      nu.set(sleutel, i);
      if (!was || was === naar || minderBeweging()) continue;
      const stijl = getComputedStyle(s), tijd = { duration: parseFloat(stijl.getPropertyValue("--d-lang")), easing: stijl.getPropertyValue("--ease") };
      naar.animate({ transform: [`translate(${was.offsetLeft - naar.offsetLeft}px, ${was.offsetTop - naar.offsetTop}px)`, "none"], width: [`${was.offsetWidth}px`, `${naar.offsetWidth}px`] }, { ...tijd, pseudoElement: "::before" });
      naar.animate({ color: [getComputedStyle(was).color, getComputedStyle(naar).color] }, tijd);
    }
    _gekozen = nu;
  }).observe($("#view"), { childList: true, subtree: true });

  // de vier kolommen van Documenten, in de kop en onder de knop op Overzicht
  const docKolommen = (id) => KOLOMMEN.map((k, i) => `<div class="tab-kolom" role="group" aria-labelledby="${id}${i}"><p class="tab-groepkop" id="${id}${i}">${esc(k.naam)}</p>${k.paginas.map(([r, t]) => `<a href="#${r}" data-sub="${r}">${esc(t)}</a>`).join("")}</div>`).join("");
  $("#docmenu").innerHTML = docKolommen("kol");

  // Documenten-menu: open met klik, Enter, spatie of pijl omlaag (in de kop ook bij hover, CSS); Escape, klik buiten of een keuze sluit het
  function bindMenu(menu) {
    const knop = menu.querySelector("[aria-expanded]"), lijst = menu.querySelector(".tab-lijst"), items = [...lijst.querySelectorAll("a")];
    const zet = (open) => { menu.classList.toggle("open", open); knop.setAttribute("aria-expanded", String(open)); if (!open) menu.classList.add("dicht"); };
    knop.addEventListener("click", () => zet(!menu.classList.contains("open")));
    menu.addEventListener("keydown", (e) => {
      const i = items.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); zet(false); knop.focus(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); zet(true); items[(i + 1) % items.length].focus(); }
      else if (e.key === "ArrowUp" && i >= 0) { e.preventDefault(); if (i === 0) knop.focus(); else items[i - 1].focus(); }
    });
    menu.addEventListener("focusout", (e) => { if (!menu.contains(e.relatedTarget)) { menu.classList.remove("open"); knop.setAttribute("aria-expanded", "false"); } });
    lijst.addEventListener("click", (e) => { if (e.target.closest("a")) { zet(false); e.target.closest("a").blur(); } });
    return zet;
  }
  const MENU = $(".tab-menu"), zetMenu = bindMenu(MENU);
  MENU.addEventListener("mouseleave", () => MENU.classList.remove("dicht"));
  MENU.addEventListener("mouseenter", () => { if (!MENU.classList.contains("open")) MENU.classList.remove("dicht"); });
  // "Alle …" boven een detailpagina: kwam je van die lijst, dan terug in de geschiedenis, met filters en scrollpositie (3 dec 2026)
  document.addEventListener("click", (e) => {
    const a = e.target.closest(".terug a[href^='#']");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || !_hashVoor) return;
    if (_hashVoor.split("?")[0] === a.getAttribute("href").split("?")[0]) { e.preventDefault(); _klik = false; history.back(); } // geen gewone klik: de scrollpositie komt terug
  });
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
  window.addEventListener("resize", () => { zetGlij(false); clearTimeout(_rsz); _rsz = setTimeout(() => { zetKopHoogte(); zetOpening(); if (window.MRMilieu) MRMilieu.herteken(); }, 80); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { zetKopHoogte(); zetGlij(false); });

  // Terug naar boven: verschijnt pas na flink scrollen
  const BOVEN = $("#naarboven");
  const zetBoven = () => BOVEN.classList.toggle("zichtbaar", window.scrollY > Math.max(900, window.innerHeight * 1.2));
  window.addEventListener("scroll", zetBoven, { passive: true });
  // Zolang het groene vlak van Overzicht onder de kop zichtbaar is, staan de keuzes daar en is het menu in de kop verborgen (Tobias);
  // index.html zet de klasse al voor het laden, zodat het menu niet even oplicht
  function zetOpening() {
    const vlak = $("#view > .ov-top");
    document.documentElement.classList.toggle("opening", !!vlak && vlak.getBoundingClientRect().bottom > $("header.top").offsetHeight);
  }
  window.addEventListener("scroll", zetOpening, { passive: true });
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
  let _vorigeTab = null, _vorigPad = null, _hashNu = null, _hashVoor = null; // _hashVoor: waar "Alle …" naar terug kan
  // Oude adressen: Vergaderingen, Toezeggingen en Per fractie zijn opgegaan in de Agenda; wetsdossiers bestaan niet meer;
  // Stukken heet sinds 13 nov 2026 Vragen & Brieven (#vragen en #brieven); de pagina's Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak en EU-wetgeving hebben sinds 23 dec 2026 elk hun eigen adres (tot dan #kerndocumenten/<groep>).
  function oudeRoute(tab, pad) {
    if (tab === "stukken") return "#vragen";
    // vragen sinds 12 dec 2026 op vier pagina's: een rij of soort van een andere pagina gaat naar die pagina (met de rest van het adres)
    // Schriftelijk overleg staat sinds 12 dec 2026 op Debatten (soort of rij met open=)
    if (tab === "overleg" && !pad.includes("/")) {
      const q = new URLSearchParams(location.hash.split("?")[1] || "");
      if (!q.get("open") && !q.get("soort")) q.set("soort", SO_SOORT);
      return `#debatten?${q.toString().replace(/\+/g, "%20")}`;
    }
    // #feitelijk is sinds 13 dec 2026 #verzoeken met Vorm Feitelijke vragen
    if ((VRAAG_PAGINAS[tab] || tab === "feitelijk") && !pad.includes("/")) {
      const naar = vraagPaginaVoor(tab), q = new URLSearchParams(location.hash.split("?")[1] || ""), soort = q.get("soort");
      if (naar === "verzoeken" && (soort === FV_SOORT || (tab === "feitelijk" && !q.get("open")))) q.set("vorm", FV_SOORT);
      if (naar !== tab || soort) { if (naar !== "debatten") q.delete("soort"); return `#${naar}${q.toString() ? "?" + q.toString().replace(/\+/g, "%20").replace(/%2C/g, ",") : ""}`; }
    }
    // #documenten/<groep> (tot 17 nov 2026) en #kerndocumenten/<groep> (tot 23 dec 2026); Ramingen en Adviezen zijn sinds 20 nov 2026 samen Rapporten
    if (tab === "documenten" || tab === "kerndocumenten") {
      const groep = pad.split("/")[1], naar = /^(ramingen|advies)$/.test(groep) ? "rapporten" : MRTags.ACHTERGROND_PAGINA[groep] || "kabinetsplannen";
      return `#${naar}${location.hash.slice(1 + pad.length)}`;
    }
    // een ontwerp verhuist als de consultatie sluit: een oud adres gaat naar de pagina waar het nu staat
    const ontwerp = /^(wetgeving|amvbs|consultaties)\//.test(pad) && S.regels.ontwerp(decodeURIComponent(pad.split("/")[1]));
    if (ontwerp) return ontwerp.tab === tab ? null : `#${ontwerp.tab}/${ontwerp.id}`;
    if (tab === "wetgeving" && pad.includes("/") && !/^wetgeving\/(\d+|wetten(\/.+)?)$/.test(pad)) return "#wetgeving";
    // het dossier van een wetsvoorstel is de pagina van dat wetsvoorstel
    if (tab === "dossiers" && pad.includes("/")) { const d = S.regels.dossiers().get(decodeURIComponent(pad.split("/")[1])); if (d?.wet) return `#wetgeving/${d.nr.split("-")[0]}`; }
    if (tab === "fracties") return "#agenda?terugblik=1";
    // tot 15 dec 2026 heette Onderwerpen "Thema's", en het filter "thema"; de slugs van de thema's zijn gelijk gebleven
    if (tab === "themas") return "#onderwerpen" + location.hash.slice("#themas".length);
    if (hashQuery().thema) return location.hash.replace(/([?&])thema=/, "$1onderwerp=");
    // themapagina: Agenda en Vergaderingen zijn sinds 19 nov 2026 de Agenda met het filter Onderwerp
    const type = (hashQuery().type || [])[0];
    if (tab === "onderwerpen" && (type === "agenda" || type === "vergaderingen")) return `#agenda?onderwerp=${encodeURIComponent(pad.split("/")[1] || "")}${type === "vergaderingen" ? "&terugblik=1" : ""}`;
    if (tab !== "vergaderingen") return null;  // #debatten is sinds 12 dec 2026 weer een eigen pagina
    const sub = pad.split("/")[1];
    const p = new URLSearchParams(location.hash.split("?")[1] || "");
    const q = ["type", "commissie", "onderwerp"].filter((k) => p.get(k)).map((k) => `${k}=${encodeURIComponent(p.get(k))}`);
    if (!sub) q.push("terugblik=1");
    return `#agenda${sub ? "/" + sub : ""}${q.length ? "?" + q.join("&") : ""}`;
  }
  // de pagina's: wat ze tekent, de titel in het tabblad (tekst, of een functie van het deel na de tab), of ze onder het menu
  // Documenten valt, en of het deel na de tab bij de pagina zelf hoort (eigenPad); anders springt #<tab>/<id> naar dat element
  const motieTitel = (sub, lijst) => { const z = sub && zaakVanNr(decodeURIComponent(sub)); return z ? `${hoofd(korteTitel(z))} · ${lijst}` : lijst; };
  const docPagina = (view, titel) => ({ view, titel, doc: true, eigenPad: true });
  const PAGINAS = {
    overzicht: { view: overzicht },
    onderwerpen: { view: onderwerpenPagina, eigenPad: true, titel: (sub) => (sub ? `${S.T.thema(sub)?.label || "Onderwerp niet gevonden"} · Onderwerpen` : "Onderwerpen") },
    dossiers: { view: () => dossiersPagina(tijdlijnPagina), eigenPad: true, tab: "onderwerpen", titel: (sub) => { const d = sub && S.regels.dossiers().get(decodeURIComponent(sub)); return sub ? `${d ? d.titel : "Dossier niet gevonden"} · Kamerdossiers` : "Kamerdossiers"; } },
    agenda: { view: agenda, titel: "Agenda", eigenPad: true },
    wetgeving: docPagina(() => wetgeving(tijdlijnPagina), (sub) => (/^\d+$/.test(sub) ? `Kamerstuk ${sub} · Wetsvoorstellen` : sub === "wetten" ? "Relevante wetten" : "Wetsvoorstellen")),
    moties: docPagina(moties, (sub) => motieTitel(sub, "Moties")),
    amendementen: docPagina(moties, (sub) => motieTitel(sub, "Amendementen")),
    // Kabinetsplannen, Begrotingen, Rapporten, Rechtspraak en EU-wetgeving (achtergrond.js)
    ...Object.fromEntries(Object.entries(MRTags.ACHTERGROND_PAGINA).map(([groep, tab]) => [tab, docPagina(() => achtergrondPagina(groep), () => achtergrondDef(groep).titel)])),
    // één tabel zonder eigen paginafunctie: de definitie zegt alles (documenten.js)
    ...Object.fromEntries(DEFS.map((def) => [def.tab, docPagina(() => kolomPagina(def), def.titel)])),
    kamerleden: docPagina(() => kamerledenPagina(tijdlijnPagina), (sub) => { const l = sub && (S.data.kamerleden || []).find((x) => x.id === sub); return l ? `${l.volledig} · Kamerleden` : "Kamerleden"; }),
    over: { view: over, titel: "Over" }, zoeken: { view: zoeken, titel: "Zoeken" },
    uitstoot: { view: uitstoot, titel: "Hoe staan we ervoor?", tab: "overzicht" },
  };
  const NIET_GEVONDEN = { titel: "Pagina niet gevonden", view: () => `<h1>Pagina niet gevonden</h1>
      <p>Dit adres bestaat niet op milieuradar. Zoek hierboven op een onderwerp of nummer, of begin bij het overzicht.</p>
      <p><a class="knop" href="#overzicht">Naar het overzicht</a></p>` };
  // "Naar de inhoud": alleen de focus, want #view is geen adres van een pagina
  $(".skiplink").addEventListener("click", (e) => { e.preventDefault(); $("#view").focus(); });
  function route() {
    const pad = (location.hash || "#overzicht").slice(1).split("?")[0];
    const tab = pad.split("/")[0] || "overzicht";
    const oud = oudeRoute(tab, pad);
    if (oud) { history.replaceState(null, "", oud); route(); return; }
    const pagina = Object.hasOwn(PAGINAS, tab) ? PAGINAS[tab] : NIET_GEVONDEN, sub = pad.split("/")[1] || "";
    {
      // alle documentpagina's vallen onder het menu Documenten; de menuregel van de pagina krijgt aria-current
      const navTab = pagina.doc ? "documenten" : pagina.tab || tab;
      const menuSub = pad.startsWith("wetgeving/wetten") ? "wetgeving/wetten" : tab;
      document.querySelectorAll("nav.tabs > a[data-tab], nav.tabs > .tab-menu").forEach((a) => a.classList.toggle("active", a.dataset.tab === navTab));
      document.querySelectorAll("nav.tabs > a[data-tab], nav.tabs .tab-lijst a[data-sub]").forEach((a) => {
        if (a.dataset.sub ? a.dataset.sub === menuSub : a.dataset.tab === navTab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
    }
    const titel = typeof pagina.titel === "function" ? pagina.titel(sub) : pagina.titel;
    document.title = titel ? `${titel} · milieuradar` : "milieuradar";
    { const v = $("#zoekveld"); if (tab === "zoeken") { if (document.activeElement !== v) v.value = zoekVraag(); } else v.value = ""; }
    if (MENU.classList.contains("open")) zetMenu(false); // ook bij terug/vooruit of een getypt adres
    // een pagina geeft html, of { html, bind } als er na het tekenen nog iets moet gebeuren (tabel vullen, knoppen binden)
    const v = pagina.view(), { html, bind } = typeof v === "string" ? { html: v } : v;
    $("#view").innerHTML = html;
    // de link waarop is geklikt is weg met de vorige pagina: de focus naar de nieuwe titel, zodat een schermlezer die voorleest en Tab daar verdergaat
    if (_vorigeTab !== null && document.activeElement === document.body) { const h = $("#view h1") || $("#view"); h.tabIndex = -1; h.focus({ preventScroll: true }); }
    const tabGewisseld = tab !== _vorigeTab, eerste = _vorigeTab === null;
    if (tabGewisseld) { const v = $("#view"); v.classList.remove("binnenkomst"); void v.offsetWidth; v.classList.add("binnenkomst"); }
    // eerste bezoek aan Overzicht na een andere pagina: het radarsignaal speelt nog één keer (bij het laden speelt het vanzelf)
    if (tab === "overzicht" && !_overzichtGezien) { _overzichtGezien = true; if (!eerste) { const w = $(".wm-radar"); w.replaceWith(w.cloneNode(true)); } }
    _vorigeTab = tab;
    zetKopHoogte(); zetGlij(!eerste);
    // lijst en detail zijn aparte pagina's binnen dezelfde tab, dus ook daartussen bovenaan beginnen (of herstellen bij terug/vooruit);
    // de Agenda niet: daar springt #agenda/<id> zelf naar die vergadering
    const andereSub = pagina.eigenPad && tab !== "agenda" && pad !== _vorigPad && !eerste;
    if ((tabGewisseld && !eerste && !pad.includes("/")) || andereSub) {
      const bewaard = _klik ? null : _scrollBij.get(location.hash || "#overzicht");
      if (bewaard != null) setTimeout(() => window.scrollTo(0, bewaard), 0);
      else window.scrollTo(0, 0);
    }
    _vorigPad = pad; _hashVoor = _hashNu; _hashNu = location.hash;
    _klik = false;
    zetBoven(); zetOpening();
    if (bind) bind();
    if (!pagina.eigenPad && sub) { const t = document.getElementById(sub); if (t) { if (t.tagName === "DETAILS") t.open = true; if (t.classList.contains("debat")) t.classList.add("open"); t.scrollIntoView({ behavior: "smooth", block: "start" }); } }
  }


  /* ---------- Overzicht ---------- */
  // "Net binnen": de items komen uit S.regels.netBinnen() (welke, volgorde, groepering); hier alleen de html.
  // Titels linken naar de eigen lijstpagina met die rij(en, gescheiden door een komma) opengeklapt (tweedekamer.nl staat in de rij);
  // op een themapagina naar de tabel van dat thema (#onderwerpen/<slug>?type=<param>&open=<sleutel>)
  const NET_BINNEN_MAX = 10;
  // de tekst van een stukje html, om in te zoeken; zonder DOM, want een tijdlijn heeft duizenden regels
  const platteTekst = (html) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  // de lijstpagina's van Net binnen, enkelvoud en meervoud
  const LIJST_NAAM = { moties: ["motie", "moties"], amendementen: ["amendement", "amendementen"], kamervragen: ["Kamervraag", "Kamervragen"], kamerbrieven: ["Kamerbrief", "Kamerbrieven"], wetten: ["wetsvoorstel", "wetsvoorstellen"], debatten: ["verslag van schriftelijk overleg", "verslagen van schriftelijk overleg"] };
  const aantal = (param, n) => telwoord(n, ...LIJST_NAAM[param]);
  // Eén regelpatroon op de hele site: links de soort in een vaste kolom (Tobias, 22 dec 2026), rechts de titel met eronder datum en context (ministerie, indieners, stemuitslag, Kamerstuk).
  function feedLi(soort, datum, meta, titel, href) {
    return `<li>${soortKol(soortTag(soort))}<a class="ltitel" href="${esc(href)}">${esc(zonderVoorletters(titel))}</a><div class="regelmeta"><span class="datum">${fmtKort(datum)}</span>${meta}</div></li>`;
  }
  // een regel die uitklapt: de titel is de knop (pijltje rechts, zoals de uitklapknop in tabellen); body-wrap is de accordeon van de Agenda
  function klapLi(param, datum, meta, titel, body) {
    return `<li class="klap">${soortKol(soortTag(hoofd(LIJST_NAAM[param][1]), `#${param}`))}<button type="button" class="ltitel klapknop" aria-expanded="false">${esc(titel)}${ico("chevron")}</button><div class="regelmeta"><span class="datum">${fmtKort(datum)}</span>${meta}</div><div class="body-wrap"><div class="body">${body}</div></div></li>`;
  }
  document.addEventListener("click", (e) => {
    const k = e.target.closest(".klapknop");
    if (!k) return;
    k.setAttribute("aria-expanded", String(k.closest("li.klap").classList.toggle("open")));
  });
  const feedMeta = (html) => (html ? `<span>${html}</span>` : "");
  const telling = (t) => feedMeta(t.voor + t.tegen ? `Voor ${t.voor} / Tegen ${t.tegen}` : "");
  const kamerstukMeta = (z) => feedMeta(`<span class="mono">${esc(kamerstukLabel(z.dossiers))}</span>`);
  // de eerstvolgende stemming van een groep moties of amendementen, als die nog moet komen (JJJJ-MM-DD); anders NIET_GESTEMD zolang er nog een zonder uitslag is
  const stemmingOp = (zaken) => {
    const standen = zaken.map((z) => S.regels.stemStand(z, VANDAAG));
    return standen.filter((st) => st.gepland && st.dag).map((st) => st.dag).sort()[0] || (standen.some((st) => !st.uitslag && !st.dag) ? NIET_GESTEMD : "");
  };
  // wie een wetsvoorstel indiende: "van KGG" (ministerie uit de pipeline, anders via de ondertekenaar van Kamerbrieven), of "initiatief van GL-PvdA"
  const ministerieVan = onthoud(() => new Map((S.data.stukken || []).filter((x) => x.ondertekenaar && x.ministerie && !isVraag(x)).map((x) => [x.ondertekenaar, x.ministerie])), () => "");
  const wetVan = (z) => {
    if (z.soort === "Initiatiefwetgeving") {
      const f = uniek((z.indieners || []).map((i) => i.fractie).filter(Boolean));
      return f.length ? `initiatief van ${esc(f.join(", "))}` : "initiatiefvoorstel";
    }
    const m = z.ministerie || (z.indieners || []).map((i) => ministerieVan().get(i.naam)).find(Boolean);
    return m ? `van ${minKort(m)}` : "Ingediend";
  };
  const standTekst = (st) => (!st || st === NIET_GESTEMD ? st : `stemming ${esc(dagKort(st))}`);
  const motieBlok = (zaken, param, slug, kop, telling) => `<ul class="motielijst">${motieItems(zaken, slug, kop, telling)}</ul><p class="regel-staart"><a href="${esc(lijstHref(param, zaken.map((z) => z.nummer).join(","), slug))}">Bekijk ${zaken.length === 1 ? "de" : `alle ${nl(zaken.length)}`} in de tabel</a></p>`;
  const NET_HTML = {
    // meer moties uit dezelfde vergadering: één regel die uitklapt, zoals bij Ingediend (Tobias, 16 dec 2026)
    Stemming: ({ zaken, bij: samen, datum, param, n }, slug) => {
      if (n > 1) {
        const per = new Map();
        for (const z of zaken) per.set(z.uitslag, (per.get(z.uitslag) || 0) + 1);
        return klapLi(param, datum, feedMeta(esc(ingediendNaam(samen))), `Gestemd over ${aantal(param, n)}: ${[...per].sort((a, b) => b[1] - a[1]).map(([u, k]) => `${nl(k)} ${u}`).join(", ")}`, motieBlok(zaken, param, slug, "", true));
      }
      const z = zaken[0], t = z.stemtelling, bij = ingediendNaam(S.regels.ingediendBij(z));
      return feedLi(z.soort, datum, feedMeta(uitslagPill(z.uitslag)) + telling(t) + feedMeta(indienerKort(z)) + feedMeta(bij && `Ingediend bij ${esc(bij)}`), onderwerpZin(z), motieHref(z, slug));
    },
    // klapt uit tot de moties of amendementen zelf (Tobias, 2 dec 2026); onderaan de link naar precies die rijen in de tabel
    // zonder stemdag of "nog niet gestemd" per motie als dat al in de kop staat (Tobias, 16 dec 2026);
    // met de eerstvolgende stemming zolang die nog moet komen (Tobias, 11 dec 2026)
    Ingediend: ({ zaken, bij, datum, param, n, mede }, slug) => klapLi(param, datum, feedMeta(esc(ingediendNaam(bij))) + feedMeta(standTekst(stemmingOp(zaken))), `${aantal(param, n)} ${mede ? "mede ingediend" : "ingediend"}`, motieBlok(zaken, param, slug, stemmingOp(zaken))),
    // brieven en antwoorden: welke bewindspersoon (Tobias, 16 dec 2026). Kamervragen: aan welk ministerie, en wie ze stelde (achternaam en fractie, zoals in de tabel)
    Stuk: ({ stuk: x, datum, mede, adres }, slug) => {
      const dossier = (x.dossiers || [])[0], antwoord = /^Antwoord/.test(x.soort);
      const wie = isVraag(x) ? feedMeta(vragenstellerKort({ indieners: x.indieners || [] }))
        : feedMeta(x.ondertekenaar && `${esc((x.functie || "").split(" ")[0])} ${esc(MRTags.achternaam(x.ondertekenaar))}`)
          + feedMeta(dossier && `<span class="mono">${esc(x.kamerstuk || dossier.nummer)}</span> ${esc(dossier.titel || "")}`);
      // Kamervragen "aan KGG", Kamerbrieven en antwoorden "van KGG" (Tobias, 11 dec 2026)
      const richting = isVraag(x) ? "aan " : antwoord || x.soort === "Brief regering" ? "van " : "";
      return feedLi(antwoord ? "Antwoord" : stukSoort(x), datum, feedMeta(x.ministerie ? richting + minKort(x.ministerie) : "ministerie onbekend") + wie + feedMeta(mede && "Medeindiener"), x.onderwerp || x.titel, adres || stukHref(x, slug));
    },
    // op de pagina van een relevante wet (wetgeving.js): de regel van het stuk zelf, met de zinnen die de wet noemen eronder
    Wettekst: ({ bron, x, datum, adres, citaten, ongecorrigeerd }) => (bron === "stuk" ? NET_HTML.Stuk({ stuk: x, datum, adres })
      : bron === "debat" ? feedLi(x.type, datum, feedMeta(esc(x.commissie)) + feedMeta(ongecorrigeerd && "ongecorrigeerd transcript"), x.titel, adres)
      : feedLi(/^(Motie|Amendement)$/.test(x.soort) ? x.soort : "Wetsvoorstel", datum, feedMeta(uitslagPill(/^(Motie|Amendement)$/.test(x.soort) ? x.uitslag : S.regels.wetStatus(x, VANDAAG))) + feedMeta(x.indieners?.length ? indienerKort(x) : "Regering"), /^(Motie|Amendement)$/.test(x.soort) ? onderwerpZin(x) : x.titel || x.onderwerp, adres)).replace(/<\/li>$/, `${citaten}</li>`),
    // de vier soorten hieronder staan alleen in de tijdlijn (S.regels.geschiedenis)
    Vergadering: ({ vergadering: i, datum }, slug) => feedLi(i.type, datum, feedMeta(esc(i.commissie)) + feedMeta(i.samHier && "Met samenvatting"), i.titel, `#agenda/${encodeURIComponent(i.id)}${slug ? `?onderwerp=${esc(slug)}` : ""}`),
    Wetstemming: ({ zaak: z, datum }) => feedLi("Wetsvoorstel", datum, feedMeta(uitslagPill(z.uitslag)) + telling(z.stemtelling) + kamerstukMeta(z), z.titel || z.onderwerp, wetHref(z)),
    Verzoek: ({ verzoek: v, datum }, slug) => feedLi("Commissievraag", datum, feedMeta(v.ministeries[0] ? `aan ${minKort(v.ministeries[0])}` : ""), MRTags.verzoekTitel(v), lijstHref("kamervragen", v.id, slug)),
    Achtergrond: ({ doc: d, rij, datum }) => feedLi(MRTags.achtergrondSoort(d), datum, feedMeta(esc(d.uitgever || "")), d.titel, MRTags.achtergrondHref(rij)),
    Woo: ({ woo: x, datum }, slug) => feedLi("Woo-besluit", datum, feedMeta(esc(x.ministerie)), wooTitel(x), lijstHref("woo", x.id, slug)),
    Wetgeving: ({ zaak: z, datum, mede }) => feedLi("Wetsvoorstel", datum, feedMeta(wetVan(z)) + kamerstukMeta(z) + feedMeta(mede && "Medeindiener"), z.titel || z.onderwerp, wetHref(z)),
  };
  // Regels met een kop per dag en "Toon meer": Net binnen en elke tijdlijn. _lijstTot: per adres hoeveel regels er staan, zodat terug na "Toon meer" op dezelfde plek uitkomt.
  // nieuw: zoveel regels zijn nieuw; daaronder komt de rode lijn, en de eerste klik toont ze allemaal. nog: tekst naast de knop tot die klik. voet: wat er rechts in de voet staat.
  const LIJST_STAP = 50, _lijstTot = new Map();
  // Het zoekveld (lijstZoek(), in de kop erboven) zoekt in de hele lijst, op wat er in een regel staat; de rode lijn en `nog` horen bij de lijst zonder zoekterm.
  function dagLijst(alle, slug, { leeg, begin = LIJST_STAP, nieuw = 0, nog = "", voet = "" }) {
    const regel = onthoud((i) => NET_HTML[i.soort](i, slug), (i) => i), tekst = onthoud((i) => platteTekst(regel(i)), (i) => i);
    let q = "", lijst = alle, tot = _lijstTot.get(location.hash) || begin;
    const regels = (van, tot) => lijst.slice(van, tot).map((i, n) => (!q && nieuw && van + n === nieuw ? `<li class="grens" role="separator">${GRENS_LABEL}</li>` : "")
      + (i.datum === lijst[van + n - 1]?.datum ? "" : `<li class="dagkop">${dagKop(i.datum)}</li>`) + regel(i)).join("");
    const over = () => `${nl(lijst.length - tot)} over`;
    const inhoud = () => {
      const meer = lijst.length > tot ? `<button type="button" class="knop licht" id="tlmeer">Toon meer <span class="n">${over()}</span></button>${!q && nog && tot === begin ? `<span class="muted" id="tlnog">${nog}</span>` : ""}` : "";
      return `<ul class="list dagen">${regels(0, tot) || `<li class="empty">${q ? `Niets in deze lijst met deze woorden.${zoekVerder(q)}` : leeg}</li>`}</ul>${meer || voet ? `<div class="kaartvoet">${meer}${voet}</div>` : ""}`;
    };
    // een regel met moties erin: staat de zoekterm in een paar daarvan, dan klapt hij open met alleen die
    const klapOpen = () => { if (q) document.querySelectorAll("#daglijst li.klap:not(.open)").forEach((li) => {
      const moties = [...li.querySelectorAll(".motielijst > li")], raak = moties.filter((m) => bevatWoorden(m.textContent, q));
      if (!raak.length) return;
      moties.forEach((m) => { m.hidden = !raak.includes(m); });
      li.classList.add("open"); li.querySelector(".klapknop").setAttribute("aria-expanded", "true");
    }); };
    return { html: `<div id="daglijst">${inhoud()}</div>`,
      bind: () => {
        bindLijstZoek((vraag) => {
          q = vraag;
          lijst = q ? alle.filter((i) => bevatWoorden(tekst(i), q)) : alle;
          tot = _lijstTot.get(location.hash) || (q ? LIJST_STAP : begin);
          $("#daglijst").innerHTML = inhoud();
          klapOpen();
          // de kop van Net binnen blijft staan: zoek je halverwege de lijst, dan terug naar de eerste treffer
          const boven = $("#daglijst").closest("section").getBoundingClientRect().top - $("header.top").offsetHeight;
          if (boven < 0) window.scrollBy(0, boven);
          return lijst.length;
        });
        $("#daglijst").addEventListener("click", (e) => {
          const knop = e.target.closest("#tlmeer");
          if (!knop) return;
          const ul = $("#daglijst > .list"), laatste = ul.lastElementChild, van = tot;
          tot = Math.max(tot + LIJST_STAP, q ? 0 : nieuw);
          ul.insertAdjacentHTML("beforeend", regels(van, tot));
          klapOpen();
          _lijstTot.set(location.hash, tot);
          $("#tlnog")?.remove();
          if (lijst.length > tot) knop.querySelector(".n").textContent = over(); else (voet ? knop : knop.parentElement).remove();
          for (let li = laatste.nextElementSibling; li; li = li.nextElementSibling) { const t = li.querySelector(".ltitel"); if (t) { t.focus({ preventScroll: true }); break; } }
        });
      } };
  }
  // slug en keuze: alleen items met dit thema of de gekozen tags (themapagina); zonder slug alles (voorpagina). Wat na de eerste tien nog nieuw is
  // (vanaf NIEUW_VANAF) staat per lijstpagina geteld naast "Toon meer" (Tobias)
  function netBinnen(slug, keuze, voet) {
    const lijst = S.regels.netBinnen(VANDAAG, keuze), oud = lijst.findIndex((i) => i.datum < NIEUW_VANAF), nieuw = oud < 0 ? lijst.length : oud;
    const per = new Map();
    for (const i of lijst.slice(NET_BINNEN_MAX, nieuw)) per.set(i.param, (per.get(i.param) || 0) + i.n);
    const totaal = [...per.values()].reduce((t, n) => t + n, 0);
    const nog = totaal ? `Nog ${nl(totaal)} nieuw sinds ${fmtDag(NIEUW_VANAF).toLowerCase()}: ${[...per].sort((a, b) => b[1] - a[1]).map(([param, n]) => aantal(param, n)).join(", ")}` : "";
    return dagLijst(lijst, slug, { leeg: "Nog niets binnen", begin: NET_BINNEN_MAX, nieuw, nog, voet });
  }
  // Tijdlijn van een dossier of thema: alle soorten door elkaar, nieuwste eerst, in de regels van Net binnen (Tobias, 22 dec 2026).
  function tijdlijnPagina(kop, schak, filter, slug = "") {
    const { html, bind } = dagLijst(filter.items || S.regels.geschiedenis(VANDAAG, filter), slug, { leeg: "Nog niets in deze tijdlijn" });
    return { html: `${kop}
      <div class="themaschak">${schak}${lijstZoek()}</div>
      <section class="zsectie" aria-label="Tijdlijn"><div class="card">${html}</div></section>`, bind };
  }
  // Komt eraan als strook boven Net binnen, op de voorpagina en (slug: alleen dat thema) op een themapagina
  function ovOnder(slug, id, naarAgenda, voet, keuze) {
    const { html, bind } = netBinnen(slug, keuze, voet);
    return { html: `<div class="ov-onder${slug ? " thema-ov" : ""}">
        <section aria-labelledby="${id}-komt"><div class="card"><div class="kaartkop"><h2 id="${id}-komt">Komt eraan</h2>${naarAgenda}</div><ul class="list komt">${komtEraan(slug, keuze)}</ul></div></section>
        <section aria-labelledby="${id}-binnen"><div class="card"><div class="kaartkop"><h2 id="${id}-binnen">Net binnen</h2>${lijstZoek("Zoek in Net binnen")}</div>${html}</div></section>
      </div>`, bind };
  }
  const OV_INTRO = `<header><h1 class="ov-lead">Volg, begrijp en beïnvloed het <br>Nederlandse milieubeleid.</h1>
      <p class="ov-uitleg">Van internetconsultatie tot Staatsblad: milieuradar brengt wetten, moties, debatten en Kamerbrieven samen, zodat je ziet wat er speelt en wanneer je invloed kunt uitoefenen.</p></header>`;
  // een knop die je ziet indrukken (Tobias): .toets blijft staan met de dikke rand, alleen het witte vlak erin (.dop) beweegt
  const dop = (naam, uitleg, icoon = "pijlrechts") => `<span class="dop"><b>${naam}</b><span>${uitleg}</span><i>${ico(icoon)}</i></span>`;
  const OV_WEG = `<ul class="ov-weg">
        <li><a class="toets" href="#agenda">${dop("Agenda", "Debatten, stemmingen en consultaties")}</a></li>
        <li><a class="toets" href="#onderwerpen">${dop("Onderwerpen", "Alles over een thema of Kamerdossier")}</a></li>
        <li class="ov-doc"><button type="button" class="toets" aria-expanded="false" aria-controls="ovdocmenu">${dop("Documenten", "Wetten, moties, Kamervragen en meer", "chevron")}</button><div class="tab-lijst" id="ovdocmenu">${docKolommen("ovkol")}</div></li>
      </ul>`;
  function overzicht() {
    const { html, bind } = ovOnder("", "ov", `<a class="knop licht" href="#agenda">Volledige agenda</a>`, "");
    return { html: `
      <div class="ov-top">${OV_INTRO}${OV_WEG}</div>
      ${html}`, bind: () => { bindMenu($(".ov-doc")); bind(); } };
  }
  // de volledige grafiek, zoals hij tot 11 dec 2026 onderaan Overzicht stond
  function uitstoot() {
    return { html: `${kruimel([["Overzicht", "#overzicht"]])}<h1>Hoe staan we ervoor?</h1>
      ${window.MRMilieu ? MRMilieu.sectieHtml() : ""}`, bind: () => window.MRMilieu && MRMilieu.vul() };
  }

  /* ---------- Onderwerpen ---------- */
  // Routes: #onderwerpen (de tien thema's) en #onderwerpen/<thema>?type=<soort>&onderwerp=<tag>,<tag> (type: param uit MRTags.SOORTEN).
  // Overzicht: onder elkaar de naam, met ernaast de onderwerpen die eronder vallen, elk een link (Tobias, 22 dec 2026); geen tellingen (14 nov 2026)
  const themaKaart = (t) => {
    const tags = S.T.lijst.filter((x) => x.thema === t.slug);
    return `<li><h2><a href="${esc(MRTags.onderwerpHref(t.slug))}">${esc(t.label)}</a></h2>${tags.length > 1 ? `<div class="thematags">${tags.map((x) => `<a href="${esc(MRTags.onderwerpHref(x.slug))}">${esc(x.label)}</a>`).join("")}</div>` : `<div class="thematags muted">–</div>`}</li>`;
  };
  function onderwerpenPagina() {
    const sub = (location.hash || "").slice(1).split("?")[0].split("/")[1];
    if (sub) return themaDetail(decodeURIComponent(sub));
    // zoeken op thema, onderwerp en de termen die erbij horen: "pfas" vindt Chemische stoffen
    const teksten = THEMAS.map((t) => [t.label, t.description, ...S.T.lijst.filter((x) => x.thema === t.slug).flatMap((x) => [x.label, ...termenVan(x)])].join(" "));
    const bind = () => bindLijstZoek((q) => {
      const regels = [...document.querySelectorAll(".themalijst > li")];
      regels.forEach((li, i) => { li.hidden = !bevatWoorden(teksten[i], q); });
      const n = regels.filter((li) => !li.hidden).length;
      $("#themaleeg").innerHTML = n ? "" : `Geen onderwerp met deze woorden.${zoekVerder(q)}`;
      return n;
    });
    return { bind, html: `<div class="ondkop"><div class="kop"><h1>Onderwerpen</h1>
      <p>Alles wat de Kamer doet over een thema: debatten, moties, brieven en wat eraan komt.</p></div>
      <ul class="ov-weg"><li><a class="toets" href="#dossiers">${dop("Kamerdossiers", "De officiële mappen van de Kamer")}</a></li></ul></div>
      <div class="themakop"><span>Thema</span><div><span>Specifieke onderwerpen</span>${lijstZoek("Zoek op thema, onderwerp of term")}</div></div>
      <ul class="themalijst">${THEMAS.map(themaKaart).join("")}</ul><p id="themaleeg"></p>` };
  }
  // Themapagina: een rij met de tags van het thema (niets gekozen: het hele thema), een schakelaar met Overzicht (Net binnen en Komt eraan),
  // Tijdlijn en de groepen van het menu Documenten, en bij een groep eronder een schakelaar met zijn documentsoorten: dezelfde tabellen als op
  // hun eigen pagina, zonder kolom Onderwerp.
  // een tabeldefinitie beperkt tot een thema of een paar tags (keuze): zonder kolom en filter Onderwerp, met het adres van de themapagina
  function themaDef(def, slug, param, keuze) {
    const { onderwerp, ...filters } = def.filters;
    return { ...def, filters, kolommen: def.kolommen.filter((c) => c.filter !== "onderwerp"),
      rijen: () => def.rijen().filter((z) => onderwerp.waarden(z).some((x) => keuze.includes(x))), adres: `onderwerpen/${slug}`, vast: themaVraag(param, keuze, slug), keuze };
  }
  // het deel na het vraagteken: het onderdeel en de gekozen tags
  const themaVraag = (param, keuze, slug) => [param && `type=${param}`, keuze[0] !== slug && `onderwerp=${keuze.join(",")}`].filter(Boolean).join("&");
  // trefwoord uit data/tags.json als leesbare term(en): "\\bnet(beheer|werk)(?!s)" -> netbeheer, netwerk; "\\bpm ?10\\b" -> pm 10
  function leesbareTermen(re) {
    let i = 0;
    const keuze = () => { let uit = reeks(); while (re[i] === "|") { i++; uit = uit.concat(reeks()); } return uit; };
    function reeks() {
      let uit = [""];
      while (i < re.length && re[i] !== "|" && re[i] !== ")") {
        let deel;
        if (re[i] === "(") {
          const kijk = /^\(\?<?[=!]/.exec(re.slice(i)); // een voorwaarde eromheen is geen deel van de term
          i += kijk ? kijk[0].length : 1; deel = keuze(); i++;
          if (kijk) deel = [""];
        } else if (re[i] === "[") { deel = [re[i + 1]]; i = re.indexOf("]", i) + 1; }
        else if (re[i] === "\\") { const c = re[i + 1]; deel = [c === "b" ? "" : c === "s" ? " " : /[wd]/.test(c) ? "…" : c]; i += 2; }
        else { deel = [re[i] === "." ? "…" : /[\^$]/.test(re[i]) ? "" : re[i]]; i++; }
        const maal = /^(\?|\*|\+|\{[^}]*\})/.exec(re.slice(i));
        if (maal) { i += maal[0].length; if (maal[0] !== "+" && deel.length > 1) deel = ["", ...deel]; }
        uit = uit.flatMap((u) => deel.map((d) => u + d));
      }
      return uit;
    }
    return keuze().map((t) => t.replace(/…+/g, "…").replace(/^…|…$/g, "").replace(/\s+/g, " ").trim());
  }
  const termenVan = (t) => uniek(((S.data.tagregels.tags[t.slug] || {}).trefwoorden || []).flatMap(leesbareTermen).filter(Boolean));
  // uitklapblok onder de beschrijving van een thema: per tag de trefwoorden waarop items hem automatisch krijgen
  function themaTermen(tags) {
    const regel = (t) => { const l = termenVan(t); return l.length ? `<p class="termen"><b>${esc(t.label)}:</b> ${l.map(esc).join(", ")}</p>` : ""; };
    return `<details class="meer thematermen"><summary>Welke termen horen bij ${tags.length === 1 ? "dit onderwerp" : "deze onderwerpen"}</summary>
      <p>Een item krijgt een onderwerp als een van deze termen in de titel staat, ook als deel van een langer woord, of als het bij een Kamerstukdossier over dat onderwerp hoort.</p>
      ${tags.map(regel).join("")}</details>`;
  }
  // één regel onder de schakelaar van Overzicht: links ([tekst, adres]) tot de regel vol is, dan een link naar de hele lijst
  function themaRegel(kop, links, alles, adres) {
    // shortcut: gemeten in tekens (13 px, 1200 px breed); meet de regel zelf als er een breedte bij komt
    // een titel van meer dan 50 tekens (een begroting) neemt de hele regel: die staat alleen in de lijst
    const kort = links.filter(([t]) => t.length <= 50);
    let tekens = 0, n = 0;
    while (n < kort.length && (tekens += kort[n][0].length + 4) <= 130) n++;
    return links.length ? `<p class="wp-meta themaregel"><span>${kop}:</span>${kort.slice(0, n).map(([t, h]) => `<a href="${esc(h)}">${esc(t)}</a>`).join("")}${links.length > n ? `<a href="${adres}">Alle ${nl(links.length)} ${alles}</a>` : ""}</p>` : "";
  }
  // de EU-wetten bij een thema of de gekozen tags: wat in Nederland nog loopt voorop
  function themaEu(keuze, alle) {
    const wetten = S.regels.euWetten(VANDAAG).filter((d) => S.TH.alle.achtergrond(d).some((t) => keuze.includes(t)));
    const loopt = (d) => !S.regels.euStand(d, VANDAAG).length;
    return themaRegel("EU-wetgeving", wetten.sort((a, b) => loopt(a) - loopt(b)).map((d) => [d.kort, `${alle}&open=${encodeURIComponent(d.id)}`]), "EU-wetten", alle);
  }
  // de Kamerdossiers met stukken over een thema of de gekozen tags: de meeste stukken voorop; de hele lijst is de tabel met hetzelfde filter
  function themaDossiers(keuze) {
    const past = (tags) => tags.some((t) => keuze.includes(t)), n = new Map();
    for (const [th, l] of [[S.TH.alle.zaak, S.data.zaken], [S.TH.alle.stuk, S.data.stukken]]) for (const x of l) if (past(th(x))) for (const d of x.dossiers || []) { const nr = MRTags.dossierNr(d); n.set(nr, (n.get(nr) || 0) + 1); }
    const l = [...S.regels.dossiers().values()].filter((d) => !d.wet && past(S.TH.alle.dossier(d))).sort((a, b) => (n.get(b.nr) || 0) - (n.get(a.nr) || 0));
    return themaRegel("Kamerdossiers", l.map((d) => [d.titel, S.regels.dossierHref({ nummer: d.nr })]), "dossiers", `#dossiers?onderwerp=${keuze.join(",")}`);
  }
  function themaDetail(slug) {
    const t = THEMAS.find((x) => x.slug === slug);
    if (!t) return `<h1>Onderwerp niet gevonden</h1><p class="themas-intro">Er is geen onderwerp "${esc(slug)}". <a href="#onderwerpen">Naar alle onderwerpen</a></p>`;
    const tags = S.T.lijst.filter((x) => x.thema === slug), q = hashQuery();
    // een thema met één tag (Oceanen) heeft geen rij: thema en tag zijn dan hetzelfde
    const gekozen = tags.length > 1 ? tags.filter((x) => (q.onderwerp || []).includes(x.slug)) : [], keuze = gekozen.length ? gekozen.map((x) => x.slug) : [slug];
    // welke onderdelen er zijn hangt af van het hele thema, zodat de schakelaar niet verandert bij een andere keuze
    const groepen = THEMADELEN.map((g) => ({ naam: g.naam, delen: g.delen.filter((d) => themaDef(d.def(), slug, d.param, [slug]).rijen().length) })).filter((g) => g.delen.length);
    const delen = groepen.flatMap((g) => g.delen), openen = (g) => (g.delen.find((d) => d.eerst) || g.delen[0]).param;
    let gevraagd = (q.type || [])[0] || "";
    if (gevraagd === "antwoorden") gevraagd = "kamervragen";
    if (gevraagd === "geldende-wetten") gevraagd = "relevante-wetten"; // de naam tot 24 dec 2026
    // een commissievraag openen via een link naar kamervragen (Net binnen)
    const heeft = (param, id) => delen.find((d) => d.param === param)?.def().rijen().some((r) => r.id === id);
    if (gevraagd === "kamervragen" && q.open && !heeft("kamervragen", q.open[0]) && heeft("verzoeken", q.open[0])) gevraagd = "verzoeken";
    // oude adressen: tot 22 dec 2026 stonden deze documenten samen onder type=kerndocumenten, tot 23 dec 2026 onder hun groep (type=begroting)
    const PAG = MRTags.ACHTERGROND_PAGINA;
    gevraagd = PAG[gevraagd] || gevraagd;
    if (gevraagd === "kerndocumenten") gevraagd = delen.find((d) => Object.values(PAG).includes(d.param) && (!q.open || heeft(d.param, q.open[0])))?.param || "";
    const actief = delen.find((d) => d.param === gevraagd) || null, groep = groepen.find((g) => g.delen.includes(actief)), tijdlijn = gevraagd === "tijdlijn";
    const href = (param) => { const v = themaVraag(param, keuze, slug); return `#onderwerpen/${esc(slug)}${v ? "?" + v : ""}`; };
    const schak = `<nav class="schakelaar" aria-label="Onderdelen van dit thema">
        <a href="${href("")}"${actief || tijdlijn ? "" : ' aria-current="page"'}>Overzicht</a>
        <a href="${href("tijdlijn")}"${tijdlijn ? ' aria-current="page"' : ""}>Tijdlijn</a>
        ${groepen.map((g) => `<a href="${href(openen(g))}"${g === groep ? ' aria-current="page"' : ""}>${esc(g.naam)}</a>`).join("")}
      </nav>`;
    const rij = tags.length > 1 ? `<div class="themarij" role="group" aria-label="Kies onderwerpen"><span class="small muted">Onderwerp:</span>${tags.map((x) => `<button type="button" class="chip" data-ktag="${esc(x.slug)}" aria-pressed="${gekozen.includes(x)}">${esc(x.label)}</button>`).join("")}</div>` : "";
    const kop = `${kruimel([["Onderwerpen", "#onderwerpen"]])}
      <h1>${esc(t.label)}</h1>
      <p class="themas-intro">${esc(t.description)}</p>${rij}`;
    const termen = themaTermen(gekozen.length ? gekozen : tags), metTermen = (v) => ({ ...v, html: v.html + termen }); // onderaan de pagina (Tobias, 23 dec 2026)
    const naam = gekozen.length ? gekozen.map((x) => x.label).join(", ") : t.label;
    if (actief) {
      const basis = actief.def();
      const soorten = `<nav class="soortrij" aria-label="${esc(groep.naam)}">${groep.delen.map((d) => `<a href="${href(d.param)}"${d === actief ? ' aria-current="page"' : ""}>${esc(d.label)}</a>`).join("")}</nav>`;
      return metTermen(tabelPagina(themaDef(basis, slug, actief.param, keuze), `${kop}<div class="themaschak">${schak}</div>`,
        `${esc(actief.label)} over ${esc(naam)}; dezelfde tabel als op <a href="#${basis.tab}?onderwerp=${keuze.join(",")}">${esc(actief.label)}</a>.`,
        "Zoek in deze lijst", soorten));
    }
    if (tijdlijn) return metTermen(tijdlijnPagina(kop, schak, { keuze }, slug));
    // Overzicht: Net binnen en Komt eraan, zoals op de voorpagina, alleen voor deze keuze
    const { html, bind } = ovOnder(slug, "th", `<a class="knop licht" href="#agenda?onderwerp=${esc(slug)}">Agenda voor dit thema</a>`,
      `<div class="allesvan"><span class="muted">Alle documenten:</span>${groepen.map((g) => `<a class="knop licht" href="${href(openen(g))}">${esc(g.naam)}</a>`).join("")}</div>`, keuze);
    return metTermen({ html: `${kop}
      <div class="themaschak">${schak}</div>
      ${themaEu(keuze, href("eu"))}${themaDossiers(keuze)}
      ${html}`, bind });
  }
  // een tag aan of uit op de themapagina: het adres verandert, onderdeel, zoekterm en andere filters blijven staan
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ktag]");
    if (!b) return;
    const [pad, vraag = ""] = location.hash.split("?"), id = b.dataset.ktag;
    const aan = [...document.querySelectorAll('[data-ktag][aria-pressed="true"]')].map((x) => x.dataset.ktag);
    const keuze = aan.includes(id) ? aan.filter((x) => x !== id) : [...aan, id];
    const rest = vraag.split("&").filter((x) => x && !/^(onderwerp|open)=/.test(x));
    const v = [...rest, ...(keuze.length ? [`onderwerp=${keuze.join(",")}`] : [])].join("&");
    history.pushState(null, "", pad + (v ? "?" + v : ""));
    route();
    document.querySelector(`[data-ktag="${id}"]`)?.focus({ preventScroll: true });
  });

  function over() {
    const m = S.data.meta;
    return `<h1>Over milieuradar</h1>
      <div class="card tekstkaart">
        <p>Deze site volgt het Nederlandse milieubeleid in de Tweede Kamer: van wetsvoorstellen, moties en stemmingen tot Kamerbrieven, Kamervragen, begrotingen en rapporten. Alle fracties krijgen evenveel ruimte en er staat geen eigen oordeel op.</p>
        <h3>Hoe het werkt</h3>
        <ul>
          <li><b>Automatisch:</b> op werkdagen haalt een script overdag elk uur de nieuwste stukken, stemmingen en vergaderingen op uit de <a href="https://opendata.tweedekamer.nl">open data van de Tweede Kamer</a>. Stukken van de Eerste Kamer en het Staatsblad komen van <a href="https://www.officielebekendmakingen.nl">officielebekendmakingen.nl</a>, ontwerpen van wetten en AMvB's van de <a href="https://wetgevingskalender.overheid.nl">Wetgevingskalender</a> en <a href="https://www.internetconsultatie.nl">internetconsultatie.nl</a>, Woo-besluiten van <a href="https://open.overheid.nl">open.overheid.nl</a> en voorstellen om EU-wetten te wijzigen van <a href="https://eur-lex.europa.eu">EUR-Lex</a>. Vaste trefwoorden en Kamerstukdossiers bepalen wat over milieubeleid gaat; daardoor kan er iets ontbreken.</li>
          <li><b>Onderwerpen en dossiers:</b> een <a href="#onderwerpen">onderwerp</a> is een indeling van milieuradar zelf, ook op basis van trefwoorden en Kamerstukdossiers. Een <a href="#dossiers">Kamerdossier</a> is de officiële indeling van de Kamer.</li>
          <li><b>Met AI:</b> Claude vat een deel van de debatten samen, op basis van automatische transcripten van <a href="https://gehoord.de/beraadslagingen">gehoord.de</a>. Daar kunnen fouten in zitten: luister na via de links en citeer de Handelingen. Claude beoordeelt ook welke bijlagen bij Kamerbrieven als <a href="#rapporten">rapport</a> op de site komen en zoekt de mijlpalen op.</li>
          <li><b>Mijlpalen:</b> verwachte consultaties, besluiten en termijnen in de <a href="#agenda">agenda</a> zijn geen eigen voorspelling. Bij elke mijlpaal staat de bron.</li>
          <li><b>Privacy:</b> de site gebruikt geen cookies of tracking. Het lettertype wordt geladen van Google Fonts.</li>
        </ul>
        <h3>Status</h3>
        <dl class="facts"><dt>Kamerdata</dt><dd>${m.bijgewerkt ? fmtDatum(m.bijgewerkt) : "nog niet opgehaald"} (${nl(m.aantalZaken ?? 0)} wetsvoorstellen, moties en amendementen, ${nl(m.aantalActiviteiten ?? 0)} vergaderingen en andere activiteiten, ${nl(m.aantalStukken ?? 0)} brieven, vragen en antwoorden)</dd>
        <dt>Periode</dt><dd>vanaf ${fmtDatum(S.data.config.startdatum)}</dd>
        ${m.fouten?.length ? `<dt>Meldingen</dt><dd>${m.fouten.map(esc).join("<br>")}</dd>` : ""}</dl>
      </div>`;
  }

  init();
})();