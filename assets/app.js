/* MilieuRadar: leest de JSON-bestanden in data/ en tekent de pagina. Geen build-stap nodig. */
(function () {
  "use strict";
  // gedeelde bouwstenen (assets/kern.js)
  const { S, $, esc, VANDAAG, NIEUW_VANAF, GRENS_LABEL, fmtDatum, fmtKort, fmtDag, dagKop, fmtTijdstip, nl, hoofd, ico, load, uitslagPill, uniek, soortTag, zaakVanNr, minderBeweging, telwoord, dagKort, minKort, onthoud, indienerKort, stukHref } = window.MRKern;
  // gedeelde regels (assets/tags.js): ook gebruikt door de zoekfunctie en de scripts in pipeline/
  const { THEMAS, lijstHref, motieHref, wetHref, korteTitel, stukSoort, kamerstukLabel } = window.MRTags;
  // regels over wetsvoorstellen, moties en vergaderingen (assets/regels.js); de functies met data worden in init() gezet
  const { zonderVoorletters, isVraag } = window.MRRegels;
  const { zoeken, bindZoekveld, zoekVraag } = window.MRZoekpagina;
  const { agenda, komtEraan, komendNu, motieItems, NIET_GESTEMD } = window.MRAgenda;
  // pagina's per familie (assets/moties.js, wetgeving.js, documenten.js, kerndocumenten.js) en de gedeelde tabelhelpers (assets/tabel.js)
  const { FV_SOORT, SO_SOORT, VRAAG_PAGINAS, amvbsPagina, debattenPagina, gesprekkenPagina, initiatiefnotasPagina, petitiesPagina, positionpapersPagina, vraagPaginaVoor, vragenBrieven, vragenstellerKort } = window.MRDocumenten;
  const { wetgeving } = window.MRWetgeving;
  const { KOLOMMEN, hashQuery, kruimel, tabelPagina } = window.MRTabel;
  const { ingediendNaam, moties } = window.MRMoties;
  const { kdGroep, kerndocumentenPagina } = window.MRKerndocumenten;
  const { onderwerpZin } = window.MRKern;
  const { ONDERDELEN, dossiersPagina } = window.MRDossiers;
  // S.TH en S.regels worden pas in init() gezet: definities die bij het laden worden gemaakt (WET_DEF in wetgeving.js, BRIEF_DEF in documenten.js) lezen ze daarom in een pijlfunctie
  async function init() {
    // shortcut: alle data in één keer (17 nov 2026: ~8 MB, ~0,8 MB met gzip, zaken.json parsen ~30 ms); per pagina laden pas
    // als de data flink groeit of de eerste weergave merkbaar traag wordt (audit .impeccable/audit/, P2 "All data loads up front")
    const [config, debatten, agenda, zaken, activiteiten, meta, stukken, synoniemen, tagregels, toezeggingenData, stemmingen, kerndocumenten, begrotingen, wetstukken, rapporten, verzoeken, gehoord, toezeggingBrieven, positionpapers, verslagen, initiatiefnotas, amvbs, petities, recessen, plenair] = await Promise.all([
      load("pipeline/config.json", { sectoren: {} }),
      load("data/debatten.json", { debatten: [] }),
      load("data/agenda.json", { items: [] }),
      load("data/tk/zaken.json", []),
      load("data/tk/activiteiten.json", []),
      load("data/tk/meta.json", {}),
      load("data/tk/stukken.json", []),
      load("data/zoeksynoniemen.json", { groepen: [] }),
      load("data/tags.json", { tags: {} }),
      load("data/tk/toezeggingen.json", []),
      load("data/tk/stemmingen.json", {}),
      load("data/kerndocumenten.json", {}),
      load("data/tk/begrotingen.json", []),
      load("data/tk/wetstukken.json", {}),
      load("data/rapporten.json", {}),
      load("data/tk/verzoeken.json", []),
      load("data/gehoord.json", { debatten: {}, vragenuur: {} }),
      load("data/toezeggingen.json", { brieven: {} }),
      load("data/tk/positionpapers.json", []),
      load("data/tk/verslagen.json", []),
      load("data/tk/initiatiefnotas.json", []),
      load("data/tk/amvbs.json", []),
      load("data/tk/petities.json", []),
      load("data/recessen.json", { recessen: [] }),
      load("data/tk/plenair.json", []),
    ]);
    S.data = { config, debatten: debatten.debatten, agenda: agenda.items, zaken, activiteiten, meta, stukken, synoniemen, tagregels, toezeggingen: toezeggingenData, ...window.MRRegels.stemTabellen(stemmingen), kerndocumenten, begrotingen, wetstukken, rapporten, verzoeken, gehoord: gehoord.debatten, vragenuur: gehoord.vragenuur || {}, toezeggingBrieven: toezeggingBrieven.brieven, positionpapers, verslagen, initiatiefnotas, amvbs, petities, recessen, plenair };
    if (!zaken.length && !activiteiten.length && !debatten.debatten.length) {
      $("#stamp").textContent = "";
      $("#view").innerHTML = `<div class="card empty laadfout"><h2>De gegevens konden niet worden geladen</h2><p>Controleer je verbinding en probeer het opnieuw.</p><button type="button" class="knop" onclick="location.reload()">Opnieuw proberen</button></div>`;
      return;
    }
    S.T = window.MRTags.maak(tagregels);
    S.TH = window.MRTags.tagsVoor(S.T, S.data);
    S.regels = window.MRRegels.maak(S.data, S.TH);
    // meest recente moment waarop data of samenvattingen zijn bijgewerkt
    const stempels = [meta.bijgewerkt, debatten.bijgewerkt, agenda.bijgewerkt, kerndocumenten.bijgewerkt, rapporten.bijgewerkt, gehoord.bijgewerkt, toezeggingBrieven.bijgewerkt, recessen.bijgewerkt].filter(Boolean).map((t) => new Date(t)).filter((d) => !isNaN(d));
    $("#stamp").textContent = stempels.length ? `Bijgewerkt\n${fmtTijdstip(new Date(Math.max(...stempels)))}` : "Bijgewerkt\nonbekend";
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

  $("#docmenu").innerHTML = KOLOMMEN.map((k, i) => `<div class="tab-kolom" role="group" aria-labelledby="kol${i}"><p class="tab-groepkop" id="kol${i}">${esc(k.naam)}</p>${k.paginas.map(([r, t]) => `<a href="#${r}" data-sub="${r}">${esc(t)}</a>`).join("")}</div>`).join("");

  // Documenten-menu: open bij hover (CSS) of met klik, Enter, spatie of pijl omlaag; Escape, klik buiten of een keuze sluit het
  const MENU = $(".tab-menu"), MKNOP = $(".tab-knop"), MITEMS = () => [...MENU.querySelectorAll(".tab-lijst a")];
  const zetMenu = (open) => { MENU.classList.toggle("open", open); MKNOP.setAttribute("aria-expanded", String(open)); if (!open) MENU.classList.add("dicht"); };
  MENU.addEventListener("mouseleave", () => MENU.classList.remove("dicht"));
  MENU.addEventListener("mouseenter", () => { if (!MENU.classList.contains("open")) MENU.classList.remove("dicht"); });
  MKNOP.addEventListener("click", () => zetMenu(!MENU.classList.contains("open")));
  // "Alle …" boven een detailpagina: kwam je van die lijst, dan terug in de geschiedenis, met filters en scrollpositie (3 dec 2026)
  document.addEventListener("click", (e) => {
    const a = e.target.closest(".terug a[href^='#']");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || !_hashVoor) return;
    if (_hashVoor.split("?")[0] === a.getAttribute("href").split("?")[0]) { e.preventDefault(); _klik = false; history.back(); } // geen gewone klik: de scrollpositie komt terug
  });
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
  let _vorigeTab = null, _vorigPad = null, _hashNu = null, _hashVoor = null; // _hashVoor: waar "Alle …" naar terug kan
  // Oude adressen: Vergaderingen (ook #debatten), Toezeggingen en Per fractie zijn opgegaan in de Agenda; wetsdossiers bestaan niet meer;
  // Stukken heet sinds 13 nov 2026 Vragen & Brieven (#vragen en #brieven); Kerndocumenten staan sinds 17 nov 2026 op #kerndocumenten/<groep>.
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
    if (tab === "documenten") return "#kerndocumenten" + location.hash.slice("#documenten".length);
    // Ramingen en Adviezen zijn sinds 20 nov 2026 samen Rapporten
    if (/^kerndocumenten\/(ramingen|advies)$/.test(pad)) return "#kerndocumenten/rapporten";
    if (tab === "wetgeving" && pad.includes("/") && pad !== "wetgeving/wetten" && !/^wetgeving\/\d+$/.test(pad)) return "#wetgeving";
    // het dossier van een wetsvoorstel is de pagina van dat wetsvoorstel
    if (tab === "dossiers" && pad.includes("/")) { const d = S.regels.dossiers().get(decodeURIComponent(pad.split("/")[1])); if (d?.wet) return `#wetgeving/${d.nr.split("-")[0]}`; }
    if (tab === "toezeggingen" || tab === "fracties") return "#agenda?terugblik=1";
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
  const PAGINAS = {
    overzicht: { view: overzicht },
    onderwerpen: { view: onderwerpenPagina, eigenPad: true, titel: (sub) => (sub ? `${S.T.thema(sub)?.label || "Onderwerp niet gevonden"} · Onderwerpen` : "Onderwerpen") },
    dossiers: { view: dossiersPagina, eigenPad: true, titel: (sub) => { const d = sub && S.regels.dossiers().get(decodeURIComponent(sub)); return sub ? `${d ? d.titel : "Dossier niet gevonden"} · Dossiers` : "Dossiers"; } },
    agenda: { view: agenda, titel: "Agenda", eigenPad: true },
    wetgeving: { view: wetgeving, titel: (sub) => (/^\d+$/.test(sub) ? `Kamerstuk ${sub} · Wetsvoorstellen` : sub === "wetten" ? "Geldende wetten" : "Wetsvoorstellen"), doc: true, eigenPad: true }, moties: { view: moties, titel: (sub) => motieTitel(sub, "Moties"), doc: true, eigenPad: true },
    amendementen: { view: moties, titel: (sub) => motieTitel(sub, "Amendementen"), doc: true, eigenPad: true },
    vragen: { view: vragenBrieven, titel: "Kamervragen", doc: true, eigenPad: true }, verzoeken: { view: vragenBrieven, titel: "Commissievragen", doc: true, eigenPad: true },
    brieven: { view: vragenBrieven, titel: "Kamerbrieven", doc: true, eigenPad: true }, debatten: { view: debattenPagina, titel: "Debatten", doc: true, eigenPad: true }, gesprekken: { view: gesprekkenPagina, titel: "Gesprekken en briefings", doc: true, eigenPad: true }, positionpapers: { view: positionpapersPagina, titel: "Position papers", doc: true, eigenPad: true }, initiatiefnotas: { view: initiatiefnotasPagina, titel: "Initiatiefnota's", doc: true, eigenPad: true }, amvbs: { view: amvbsPagina, titel: "AMvB's", doc: true, eigenPad: true }, petities: { view: petitiesPagina, titel: "Petities", doc: true, eigenPad: true }, kerndocumenten: { view: kerndocumentenPagina, titel: "Kerndocumenten", doc: true, eigenPad: true },
    over: { view: over, titel: "Over" }, zoeken: { view: zoeken, titel: "Zoeken" },
    uitstoot: { view: uitstoot, titel: "Hoe staan we ervoor?", tab: "overzicht" },
  };
  function route() {
    const pad = (location.hash || "#overzicht").slice(1).split("?")[0];
    const tab = pad.split("/")[0] || "overzicht";
    const oud = oudeRoute(tab, pad);
    if (oud) { history.replaceState(null, "", oud); route(); return; }
    const pagina = PAGINAS[tab] || PAGINAS.overzicht, sub = pad.split("/")[1] || "";
    {
      // alle documentpagina's vallen onder het menu Documenten; de menuregel van de pagina krijgt aria-current
      const navTab = PAGINAS[tab]?.doc ? "documenten" : PAGINAS[tab]?.tab || tab;
      const menuSub = tab === "kerndocumenten" ? `kerndocumenten/${kdGroep()}` : pad === "wetgeving/wetten" ? pad : tab;
      document.querySelectorAll("nav.tabs > a[data-tab], nav.tabs > .tab-menu").forEach((a) => a.classList.toggle("active", a.dataset.tab === navTab));
      document.querySelectorAll("nav.tabs > a[data-tab], nav.tabs .tab-lijst a[data-sub]").forEach((a) => {
        if (a.dataset.sub ? a.dataset.sub === menuSub : a.dataset.tab === navTab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      });
    }
    const titel = typeof PAGINAS[tab]?.titel === "function" ? PAGINAS[tab].titel(sub) : PAGINAS[tab]?.titel;
    document.title = titel ? `${titel} · milieuradar` : "milieuradar";
    { const v = $("#zoekveld"); if (tab === "zoeken") { if (document.activeElement !== v) v.value = zoekVraag(); } else v.value = ""; }
    if (MENU.classList.contains("open")) zetMenu(false); // ook bij terug/vooruit of een getypt adres
    // een pagina geeft html, of { html, bind } als er na het tekenen nog iets moet gebeuren (tabel vullen, knoppen binden)
    const v = pagina.view(), { html, bind } = typeof v === "string" ? { html: v } : v;
    $("#view").innerHTML = html;
    const tabGewisseld = tab !== _vorigeTab, eerste = _vorigeTab === null;
    if (tabGewisseld) { const v = $("#view"); v.classList.remove("binnenkomst"); void v.offsetWidth; v.classList.add("binnenkomst"); }
    // eerste bezoek aan Overzicht na een andere pagina: het radarsignaal speelt nog één keer (bij het laden speelt het vanzelf)
    if (tab === "overzicht" && !_overzichtGezien) { _overzichtGezien = true; if (!eerste) { const w = $(".wm-radar"); w.replaceWith(w.cloneNode(true)); } }
    _vorigeTab = tab;
    zetKopHoogte(); zetGlij(!eerste);
    // Onderwerpen: overzicht en detail zijn aparte pagina's binnen dezelfde tab, dus ook daartussen bovenaan beginnen (of herstellen bij terug/vooruit)
    const themaWissel = ["onderwerpen", "dossiers", "wetgeving", "moties", "amendementen", "brieven", "vragen", "verzoeken", "debatten", "gesprekken", "positionpapers", "amvbs", "petities", "initiatiefnotas"].includes(tab) && pad !== _vorigPad && !eerste;
    if ((tabGewisseld && !eerste && !pad.includes("/")) || themaWissel) {
      const bewaard = _klik ? null : _scrollBij.get(location.hash || "#overzicht");
      if (bewaard != null) setTimeout(() => window.scrollTo(0, bewaard), 0);
      else window.scrollTo(0, 0);
    }
    _vorigPad = pad; _hashVoor = _hashNu; _hashNu = location.hash;
    _klik = false;
    zetBoven();
    if (bind) bind();
    passKomtEraan(); document.fonts.ready.then(passKomtEraan); // na het laden van DM Sans veranderen de regelhoogtes
    if (!pagina.eigenPad && sub) { const t = document.getElementById(sub); if (t) { if (t.tagName === "DETAILS") t.open = true; if (t.classList.contains("debat")) t.classList.add("open"); t.scrollIntoView({ behavior: "smooth", block: "start" }); } }
  }


  /* ---------- Overzicht ---------- */
  // "Net binnen": de items komen uit S.regels.netBinnen() (welke, volgorde, groepering); hier alleen de html.
  // Titels linken naar de eigen lijstpagina met die rij(en, gescheiden door een komma) opengeklapt (tweedekamer.nl staat in de rij);
  // op een themapagina naar de tabel van dat thema (#onderwerpen/<slug>?type=<param>&open=<sleutel>)
  const NET_BINNEN_MAX = 10;
  // de lijstpagina's van Net binnen, enkelvoud en meervoud
  const LIJST_NAAM = { moties: ["motie", "moties"], amendementen: ["amendement", "amendementen"], kamervragen: ["Kamervraag", "Kamervragen"], kamerbrieven: ["Kamerbrief", "Kamerbrieven"], wetten: ["wetsvoorstel", "wetsvoorstellen"], debatten: ["verslag van schriftelijk overleg", "verslagen van schriftelijk overleg"] };
  const aantal = (param, n) => telwoord(n, ...LIJST_NAAM[param]);
  // Eén regelpatroon op de hele site (Tobias, 11 dec 2026, UI-plan batch 4): de titel; daaronder datum, soort en context; eventueel een staart (indieners, stemuitslag, Kamerstuk).
  function feedLi(soort, datum, meta, titel, href, staart) {
    return `<li><a class="ltitel" href="${esc(href)}">${esc(zonderVoorletters(titel))}</a><div class="regelmeta"><span class="datum">${fmtKort(datum)}</span>${soortTag(soort)}${meta}</div>${staart ? `<div class="regel-staart">${staart}</div>` : ""}</li>`;
  }
  // een regel die uitklapt: de titel is de knop (pijltje rechts, zoals de uitklapknop in tabellen); body-wrap is de accordeon van de Agenda
  function klapLi(datum, meta, titel, body) {
    return `<li class="klap"><button type="button" class="ltitel klapknop" aria-expanded="false">${esc(titel)}${ico("chevron")}</button><div class="regelmeta"><span class="datum">${fmtKort(datum)}</span>${meta}</div><div class="body-wrap"><div class="body">${body}</div></div></li>`;
  }
  document.addEventListener("click", (e) => {
    const k = e.target.closest(".klapknop");
    if (k) k.setAttribute("aria-expanded", String(k.closest("li.klap, ul.list").classList.toggle(k.matches(".nogknop") ? "alles" : "open")));
  });
  const feedMeta = (html) => (html ? `<span>${html}</span>` : "");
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
        return klapLi(datum, feedMeta(esc(ingediendNaam(samen))), `Gestemd over ${aantal(param, n)}: ${[...per].sort((a, b) => b[1] - a[1]).map(([u, k]) => `${nl(k)} ${u}`).join(", ")}`, motieBlok(zaken, param, slug, "", true));
      }
      const z = zaken[0], t = z.stemtelling, bij = ingediendNaam(S.regels.ingediendBij(z));
      return feedLi(z.soort, datum, feedMeta(uitslagPill(z.uitslag)), onderwerpZin(z), motieHref(z, slug),
        `<span class="nw">${indienerKort(z)}</span>${t.voor + t.tegen ? ` <span class="nw">· Voor ${t.voor} / Tegen ${t.tegen}</span>` : ""}${bij ? `<div>Ingediend bij ${esc(bij)}</div>` : ""}`);
    },
    // klapt uit tot de moties of amendementen zelf (Tobias, 2 dec 2026); onderaan de link naar precies die rijen in de tabel
    // zonder soort (staat in de titel) en zonder stemdag of "nog niet gestemd" per motie als dat al in de kop staat (Tobias, 16 dec 2026);
    // met de eerstvolgende stemming zolang die nog moet komen (Tobias, 11 dec 2026)
    Ingediend: ({ zaken, bij, datum, param, n }, slug) => klapLi(datum, feedMeta(esc(ingediendNaam(bij))) + feedMeta(standTekst(stemmingOp(zaken))), `${aantal(param, n)} ingediend`, motieBlok(zaken, param, slug, stemmingOp(zaken))),
    // brieven en antwoorden: welke bewindspersoon (Tobias, 16 dec 2026). Kamervragen: aan welk ministerie, en als staart wie ze stelde (achternaam en fractie, zoals in de tabel)
    Stuk: ({ stuk: x, datum }, slug) => {
      const dossier = (x.dossiers || [])[0];
      const staart = isVraag(x) ? `<span class="nw">${vragenstellerKort({ indieners: x.indieners || [] })}</span>`
        : [x.ondertekenaar && `<span class="nw">${esc((x.functie || "").split(" ")[0])} ${esc(MRTags.achternaam(x.ondertekenaar))}</span>`,
          dossier && `<span class="mono">${esc(x.kamerstuk || dossier.nummer)}</span> ${esc(dossier.titel || "")}`].filter(Boolean).join(" · ");
      // Kamervragen "aan KGG", Kamerbrieven en antwoorden "van KGG" (Tobias, 11 dec 2026)
      const richting = isVraag(x) ? "aan " : /^Antwoord/.test(x.soort) ? "antwoord van " : x.soort === "Brief regering" ? "van " : "";
      return feedLi(stukSoort(x), datum, feedMeta(x.ministerie ? richting + minKort(x.ministerie) : "ministerie onbekend"), x.onderwerp || x.titel, stukHref(x, slug), staart);
    },
    Wetgeving: ({ zaak: z, datum }) => feedLi("Wetsvoorstel", datum, feedMeta(wetVan(z)), z.titel || z.onderwerp, wetHref(z), `<span class="mono">${esc(kamerstukLabel(z.dossiers))}</span>`),
  };
  // slug en keuze: alleen items met dit thema of de gekozen tags (themapagina); zonder slug alles (voorpagina). De rode lijn staat boven het eerste item van vóór
  // NIEUW_VANAF; wat daarna nog nieuw is maar na de eerste tien valt, telt de laatste regel op per lijstpagina (Tobias, 2 dec 2026)
  function netBinnenHtml(slug, keuze) {
    const lijst = S.regels.netBinnen(VANDAAG, keuze), items = lijst.slice(0, NET_BINNEN_MAX);
    const oud = lijst.findIndex((i) => i.datum < NIEUW_VANAF), rest = lijst.slice(NET_BINNEN_MAX, oud < 0 ? lijst.length : oud);
    const per = new Map();
    for (const i of rest) per.set(i.param, (per.get(i.param) || 0) + i.n);
    const totaal = rest.reduce((t, i) => t + i.n, 0);
    // de rest staat er al, verborgen; de knop rechtsonder klapt hem uit en de lijst wordt langer (3 dec 2026)
    // een kop per dag, zoals de maandrij in tabellen (Tobias, 11 dec 2026, UI-plan batch 9); de datum staat dan niet meer in elke regel
    let vorige = "";
    const dag = (i, x = "") => { if (i.datum === vorige) return ""; vorige = i.datum; return `<li class="dagkop"${x}>${dagKop(i.datum)}</li>`; };
    const zichtbaar = items.map((i, n) => (oud > 0 && n === oud ? `<li class="grens" role="separator">${GRENS_LABEL}</li>` : "") + dag(i) + NET_HTML[i.soort](i, slug)).join("");
    const extra = rest.map((i) => dag(i, " data-extra") + NET_HTML[i.soort](i, slug).replace(/^<li/, "<li data-extra")).join("");
    const meer = totaal ? `<li class="nognieuw"><button type="button" class="klapknop nogknop" aria-expanded="false">Nog ${nl(totaal)} nieuw sinds ${fmtDag(NIEUW_VANAF).toLowerCase()}: ${
      [...per].sort((a, b) => b[1] - a[1]).map(([param, n]) => aantal(param, n)).join(", ")}${ico("chevron")}</button></li>` : "";
    return zichtbaar + extra + meer || `<li class="empty">Nog niets binnen</li>`;
  }
  // Net binnen en Komt eraan naast elkaar, op de voorpagina en (slug: alleen dat thema) op een themapagina
  const ovOnder = (slug, id, voetBinnen, voetKomt, keuze) => `<div class="ov-onder${slug ? " thema-ov" : ""}">
        <section aria-labelledby="${id}-binnen"><div class="card"><div class="kaartkop"><h2 id="${id}-binnen">Net binnen</h2></div><ul class="list dagen">
          ${netBinnenHtml(slug, keuze)}
        </ul><div class="kaartvoet">${voetBinnen}</div></div></section>
        <section aria-labelledby="${id}-komt"><div class="card"><div class="kaartkop"><h2 id="${id}-komt">Komt eraan</h2></div><ul class="list dagen" data-totaal="${komendNu(keuze).length}">
          ${komtEraan(slug, keuze)}
        </ul><div class="kaartvoet">${voetKomt}${aanvraagLink(keuze)}</div></div></section>
      </div>`;
  // onder Komt eraan: aangevraagde plenaire debatten zonder datum, naar de weergave Aangevraagd van de Agenda (Tobias, 12 dec 2026)
  const aanvraagLink = (keuze = []) => {
    const th = [...new Set(keuze.map((x) => S.T.thema(x)?.thema || x))]; // de Agenda filtert op thema
    const n = S.regels.aangevraagd().filter((i) => !th.length || i.onderwerpen.some((x) => th.includes(x))).length;
    return n ? `<a class="knop licht" href="#agenda?${th.length ? `onderwerp=${th.join(",")}&` : ""}aangevraagd=1">${nl(n)} ${n === 1 ? "debat" : "debatten"} aangevraagd, nog zonder datum</a>` : "";
  };
  function passKomtEraan() {
    for (const rij of document.querySelectorAll(".ov-onder")) {
      const [b, k] = rij.querySelectorAll(":scope > section > .card > .list");
      if (!b || !k || !b.lastElementChild) continue;
      const onder = b.lastElementChild.getBoundingClientRect().bottom;
      while (k.children.length > 1 && k.lastElementChild.getBoundingClientRect().bottom > onder + 8) k.lastElementChild.remove();
      while (k.children.length > 1 && k.lastElementChild.matches(".dagkop")) k.lastElementChild.remove(); // geen dagkop zonder regels eronder
      // de voetknop zegt hoeveel er niet in de kaart past (3 dec 2026)
      const knop = k.closest(".card").querySelector(".kaartvoet a"), rest = Number(k.dataset.totaal) - k.querySelectorAll(":scope > li:not(.empty, .dagkop)").length;
      if (knop) { knop.dataset.label ??= knop.textContent; knop.textContent = rest > 0 ? `${knop.dataset.label} (${nl(rest)} meer)` : knop.dataset.label; }
    }
  }
  const OV_INTRO = `<header class="ov-intro"><h1 class="ov-lead">Volg het Nederlandse milieubeleid in de Tweede Kamer.</h1>
      <p class="ov-uitleg">Hieronder zie je wat er recent binnenkwam en welke vergaderingen eraan komen. Kies een <a href="#onderwerpen">thema</a>, bekijk de <a href="#agenda">agenda</a> of zoek een <a href="#wetgeving">wet</a>, <a href="#moties">motie</a>, <a href="#amendementen">amendement</a>, <a href="#brieven">Kamerbrief</a> of ander Kamerdocument. Je kunt ook zoeken op Kamerstuknummer of Kamerlid.</p></header>`;
  // "Hoe staan we ervoor?" rechtsboven, boven Komt eraan: klein, zonder kaart, het hele blok is een link naar #uitstoot (Tobias, 11 dec 2026, batch 11)
  const MI_MINI = `<a class="mi-mini" href="#uitstoot" aria-label="Hoe staan we ervoor? Bekijk de uitstoot en de doelen">
        <h2 class="mi-mini-kop">Hoe staan we ervoor?</h2><div class="mi-mini-plek"><div class="sk sk-kaart"></div></div><span class="mi-mini-pijl">${ico("pijlrechts")}</span></a>`;
  function overzicht() {
    return { html: `
      <div class="ov-top">${OV_INTRO}${window.MRMilieu ? MI_MINI : ""}</div>
      ${ovOnder("", "ov", `<a class="knop licht" href="#wetgeving">Het hele wetgevingsproces</a><a class="knop licht" href="#brieven">Alles vanuit het kabinet</a><a class="knop licht" href="#vragen">Alles vanuit de Kamer</a><a class="knop licht" href="#kerndocumenten/rapporten">Alle achtergrond en inbreng</a>`,
        `<a class="knop licht" href="#agenda">Volledige agenda</a>`)}`, bind: () => window.MRMilieu && MRMilieu.vul() };
  }
  // de volledige grafiek, zoals hij tot 11 dec 2026 onderaan Overzicht stond
  function uitstoot() {
    return { html: `${kruimel([["Overzicht", "#overzicht"]])}<h1>Hoe staan we ervoor?</h1>
      ${window.MRMilieu ? MRMilieu.sectieHtml() : ""}`, bind: () => window.MRMilieu && MRMilieu.vul() };
  }

  /* ---------- Onderwerpen ---------- */
  // Routes: #onderwerpen (de tien thema's) en #onderwerpen/<thema>?type=<soort>&onderwerp=<tag>,<tag> (type: param uit MRTags.SOORTEN).
  // Overzicht: alleen de naam; tellingen en details staan op de themapagina (Tobias, 14 nov 2026)
  const themaKaart = (t) => `<li><a class="themakaart" href="#onderwerpen/${esc(t.slug)}"><h3>${esc(t.label)}</h3></a></li>`;
  function onderwerpenPagina() {
    const sub = (location.hash || "").slice(1).split("?")[0].split("/")[1];
    return sub ? themaDetail(decodeURIComponent(sub)) : `<h1>Onderwerpen</h1>
      <ul class="themagrid">${THEMAS.map(themaKaart).join("")}</ul>`;
  }
  // Themapagina: een rij met de tags van het thema (niets gekozen: het hele thema) en een schakelaar tussen Overzicht (Net binnen en
  // Komt eraan) en de documentsoorten: dezelfde tabellen als op hun eigen pagina, zonder kolom Onderwerp.
  // een tabeldefinitie beperkt tot een thema of een paar tags (keuze): zonder kolom en filter Onderwerp, met het adres van de themapagina
  function themaDef(def, slug, param, keuze) {
    const { onderwerp, ...filters } = def.filters;
    return { ...def, filters, kolommen: def.kolommen.filter((c) => c.filter !== "onderwerp"),
      rijen: () => def.rijen().filter((z) => onderwerp.waarden(z).some((x) => keuze.includes(x))), adres: `onderwerpen/${slug}`, vast: themaVraag(param, keuze, slug) };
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
  // uitklapblok onder de beschrijving van een thema: per tag de trefwoorden waarop items hem automatisch krijgen
  function themaTermen(tags) {
    const regel = (t) => { const tw = (S.data.tagregels.tags[t.slug] || {}).trefwoorden || []; return tw.length ? `<p class="termen"><b>${esc(t.label)}:</b> ${uniek(tw.flatMap(leesbareTermen).filter(Boolean)).map(esc).join(", ")}</p>` : ""; };
    return `<details class="meer thematermen"><summary>Welke termen horen bij ${tags.length === 1 ? "dit onderwerp" : "deze onderwerpen"}</summary>
      <p>Een item krijgt een onderwerp als een van deze termen in de titel staat, ook als deel van een langer woord, of als het bij een Kamerstukdossier over dat onderwerp hoort.</p>
      ${tags.map(regel).join("")}</details>`;
  }
  function themaDetail(slug) {
    const t = THEMAS.find((x) => x.slug === slug);
    if (!t) return `<h1>Onderwerp niet gevonden</h1><p class="themas-intro">Er is geen onderwerp "${esc(slug)}". <a href="#onderwerpen">Naar alle onderwerpen</a></p>`;
    const tags = S.T.lijst.filter((x) => x.thema === slug), q = hashQuery();
    // een thema met één tag (Zee) heeft geen rij: thema en tag zijn dan hetzelfde
    const gekozen = tags.length > 1 ? tags.filter((x) => (q.onderwerp || []).includes(x.slug)) : [], keuze = gekozen.length ? gekozen.map((x) => x.slug) : [slug];
    // welke onderdelen er zijn hangt af van het hele thema, zodat de schakelaar niet verandert bij een andere keuze
    const tabs = ONDERDELEN.filter((tb) => themaDef(tb.def(), slug, tb.param, [slug]).rijen().length);
    let gevraagd = (q.type || [])[0] || "";
    if (gevraagd === "antwoorden") gevraagd = "kamervragen";
    const actief = tabs.find((tb) => tb.param === gevraagd) || null;
    const href = (param) => { const v = themaVraag(param, keuze, slug); return `#onderwerpen/${esc(slug)}${v ? "?" + v : ""}`; };
    const schak = `<nav class="schakelaar klein" aria-label="Onderdelen van dit thema">
        <a href="${href("")}"${actief ? "" : ' aria-current="page"'}>Overzicht</a>
        ${tabs.map((tb) => `<a href="${href(tb.param)}"${tb === actief ? ' aria-current="page"' : ""}>${esc(tb.label)}</a>`).join("")}
      </nav>`;
    const rij = tags.length > 1 ? `<div class="tchips themarij" role="group" aria-label="Kies onderwerpen">${tags.map((x) => `<button type="button" class="tchip" data-ktag="${esc(x.slug)}" aria-pressed="${gekozen.includes(x)}">${esc(x.label)}</button>`).join("")}</div>` : "";
    const kop = `${kruimel([["Onderwerpen", "#onderwerpen"]])}
      <h1>${esc(t.label)}</h1>
      <p class="themas-intro">${esc(t.description)}</p>${themaTermen(gekozen.length ? gekozen : tags)}${rij}`;
    const naam = gekozen.length ? gekozen.map((x) => x.label).join(", ") : t.label;
    if (actief) {
      const basis = actief.def();
      return tabelPagina(themaDef(basis, slug, actief.param, keuze), kop,
        `${esc(actief.label)} over ${esc(naam)}; dezelfde tabel als op <a href="#${basis.tab}?onderwerp=${keuze.join(",")}">${esc(actief.alle)}</a>.`,
        "Zoeken", schak); // kort: het veld is hier smal (Tobias, 27 nov 2026)
    }
    // Overzicht: Net binnen en Komt eraan, zoals op de voorpagina, alleen voor deze keuze
    const tabLink = (param, tekst) => (tabs.some((tb) => tb.param === param) ? `<a class="knop licht" href="${href(param)}">${tekst}</a>` : "");
    return `${kop}
      <div class="werkbalk themaschak">${schak}</div>
      ${ovOnder(slug, "th", `${tabLink("kamervragen", "Alle vragen en antwoorden")}${tabLink("kamerbrieven", "Alle Kamerbrieven")}${tabLink("moties", "Alle moties")}${tabLink("wetten", "Alle wetten")}`,
        `<a class="knop licht" href="#agenda?onderwerp=${esc(slug)}">Agenda voor dit thema</a>`, keuze)}`;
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
    return `<h1>Over MilieuRadar</h1>
      <div class="card tekstkaart">
        <p>MilieuRadar volgt Nederlands milieubeleid in het parlement: wetsvoorstellen, moties en amendementen met de stemming per fractie, de agenda van de Kamer met samenvattingen van debatten, Kamervragen met de antwoorden, en Kamerbrieven. Alle fracties krijgen evenveel ruimte.</p>
        <h3>Hoe het werkt</h3>
        <ul>
          <li><b>Automatisch:</b> een script haalt moties, amendementen, stemmingen, activiteiten, Kamerbrieven, Kamervragen en de antwoorden daarop, uitstelberichten en verzoeken van Kamercommissies op uit de <a href="https://opendata.tweedekamer.nl">open data van de Tweede Kamer</a>. Daar komt geen AI aan te pas.</li>
          <li><b>Samenvattingen:</b> debatten worden door Claude samengevat op basis van automatische transcripten van <a href="https://gehoord.de/beraadslagingen">gehoord.de</a>. Die transcripten zijn niet door mensen gecorrigeerd en sprekers kunnen er soms een paar seconden naast zitten. Gebruik de links om na te luisteren en citeer de Handelingen.</li>
          <li><b>Toezeggingen</b> bij een samengevatte vergadering komen uit het toezeggingenregister van de Tweede Kamer; als de vergadering daar nog niet in staat, uit de samenvatting.</li>
          <li><b>Onderwerpen</b>: tien vaste thema's met daaronder 38 onderwerpen (zie <a href="#onderwerpen">Onderwerpen</a>). Een item krijgt een onderwerp op basis van trefwoorden in de titel of de agendapunten en van het Kamerstukdossier; daar komt geen AI aan te pas. Wat nergens bij past, blijft zonder onderwerp. Moties worden aan een vergadering gekoppeld als de datum en het Kamerstukdossier overeenkomen; bij twijfel niet.</li>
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