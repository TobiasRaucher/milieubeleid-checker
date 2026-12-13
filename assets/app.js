/* MilieuRadar: leest de JSON-bestanden in data/ en tekent de pagina. Geen build-stap nodig. */
(function () {
  "use strict";
  // gedeelde bouwstenen (assets/kern.js)
  const { S, $, esc, VANDAAG, NIEUW_VANAF, WEEKDAGEN, termijn, GRENS_LABEL, fmtDatum, fmtKort, fmtDag, dagKop, fmtTijdstip, nl, hoofd, klein, ico, load, uitslagPill, uniek, soortTag, extLink, zaakVanNr, dagKort, minKort, stemStatus, themaChips, onthoud, motiesEnAmendementen, eersteIndiener, naamFractie, indienerKort, APPRECIATIES, appreciatie, stukHref } = window.MRKern;
  // gedeelde regels (assets/themas.js): ook gebruikt door de zoekfunctie en de scripts in pipeline/
  const { dagNL, lijstHref, motieHref, wetHref, achternaam, korteTitel, kamerstuk, fractie, typeNaam, stukSoort, kamerstukLabel } = window.MRThemas;
  // regels over wetsvoorstellen, moties en vergaderingen (assets/regels.js); de functies met data worden in init() gezet
  const { WET_FASEN, WET_STAPPEN, AFGEDAAN, ANTWOORD_TERMIJN, dagenTot, zonderVoorletters, GEEN_ANTWOORD, isVraag, isBrief, vraagRijen: maakVraagRijen, tkPlenair } = window.MRRegels;
  const { zoeken, bindZoekveld, zoekVraag } = window.MRZoekpagina;
  const { agenda, komtEraan, komendNu, motieItems } = window.MRAgenda;
  // S.TH en S.regels worden pas in init() gezet: definities die bij het laden worden gemaakt (WET_DEF, BRIEF_DEF) lezen ze daarom in een pijlfunctie
  async function init() {
    // shortcut: alle data in één keer (17 nov 2026: ~8 MB, ~0,8 MB met gzip, zaken.json parsen ~30 ms); per pagina laden pas
    // als de data flink groeit of de eerste weergave merkbaar traag wordt (audit .impeccable/audit/, P2 "All data loads up front")
    const [config, debatten, agenda, zaken, activiteiten, meta, stukken, synoniemen, themas, toezeggingenData, themaMapping, stemmingen, kerndocumenten, begrotingen, wetstukken, rapporten, verzoeken, gehoord, toezeggingBrieven, positionpapers, verslagen, initiatiefnotas, amvbs, petities] = await Promise.all([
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
      load("data/gehoord.json", { debatten: {}, vragenuur: {} }),
      load("data/toezeggingen.json", { brieven: {} }),
      load("data/tk/positionpapers.json", []),
      load("data/tk/verslagen.json", []),
      load("data/tk/initiatiefnotas.json", []),
      load("data/tk/amvbs.json", []),
      load("data/tk/petities.json", []),
    ]);
    S.data = { config, debatten: debatten.debatten, agenda: agenda.items, zaken, activiteiten, meta, stukken, synoniemen, themas, toezeggingen: toezeggingenData, ...window.MRRegels.stemTabellen(stemmingen), kerndocumenten, begrotingen, wetstukken, rapporten, verzoeken, gehoord: gehoord.debatten, vragenuur: gehoord.vragenuur || {}, toezeggingBrieven: toezeggingBrieven.brieven, positionpapers, verslagen, initiatiefnotas, amvbs, petities };
    if (!zaken.length && !activiteiten.length && !debatten.debatten.length) {
      $("#stamp").textContent = "";
      $("#view").innerHTML = `<div class="card empty laadfout"><h2>De gegevens konden niet worden geladen</h2><p>Controleer je verbinding en probeer het opnieuw.</p><button type="button" class="knop" onclick="location.reload()">Opnieuw proberen</button></div>`;
      return;
    }
    S.T = window.MRThemas.maak(themas, themaMapping);
    S.TH = window.MRThemas.themasVoor(S.T, S.data);
    S.regels = window.MRRegels.maak(S.data, S.TH);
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

  // Het menu Documenten (13 dec 2026, Tobias): vier kolommen, elk met een kleine grijze kop en al zijn pagina's eronder; een pagina is een bestaande route.
  // Dit is de enige bron voor de menuregels, de tabs van de schakelaar op de titelrij en welke regel aria-current heeft.
  const KOLOMMEN = [
    { naam: "Wetgevingsproces", paginas: [["wetgeving/wetten", "Geldende wetten"], ["wetgeving", "Wetsvoorstellen"], ["amendementen", "Amendementen"], ["moties", "Moties"], ["amvbs", "AMvB's"]] },
    { naam: "Vanuit het kabinet", paginas: [["kerndocumenten/kabinet", "Kabinetsplannen"], ["kerndocumenten/begroting", "Begrotingen"], ["brieven", "Kamerbrieven"]] },
    { naam: "Vanuit de Kamer", paginas: [["vragen", "Kamervragen"], ["verzoeken", "Commissievragen"], ["initiatiefnotas", "Initiatiefnota's"]] },
    // Debatten en Gesprekken staan niet in het menu (Tobias, 12 dec 2026): #debatten en #gesprekken blijven bereikbaar tot ze in Agenda, Geweest opgaan
    { naam: "Achtergrond en inbreng", paginas: [["kerndocumenten/rapporten", "Rapporten"], ["positionpapers", "Position papers"], ["kerndocumenten/rechtspraak", "Rechtspraak"], ["petities", "Petities"]] },
  ];
  const kolomVan = (sleutel) => KOLOMMEN.find((k) => k.paginas.some(([r]) => r === sleutel));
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
    if (tab === "toezeggingen" || tab === "fracties") return "#agenda?terugblik=1";
    // themapagina: Agenda en Vergaderingen zijn sinds 19 nov 2026 de Agenda met het themafilter
    const type = (hashQuery().type || [])[0];
    if (tab === "themas" && (type === "agenda" || type === "vergaderingen")) return `#agenda?thema=${encodeURIComponent(pad.split("/")[1] || "")}${type === "vergaderingen" ? "&terugblik=1" : ""}`;
    if (tab !== "vergaderingen") return null;  // #debatten is sinds 12 dec 2026 weer een eigen pagina
    const sub = pad.split("/")[1];
    const p = new URLSearchParams(location.hash.split("?")[1] || "");
    const q = ["type", "commissie", "thema"].filter((k) => p.get(k)).map((k) => `${k}=${encodeURIComponent(p.get(k))}`);
    if (!sub) q.push("terugblik=1");
    return `#agenda${sub ? "/" + sub : ""}${q.length ? "?" + q.join("&") : ""}`;
  }
  // de pagina's: wat ze tekent, de titel in het tabblad (tekst, of een functie van het deel na de tab), of ze onder het menu
  // Documenten valt, en of het deel na de tab bij de pagina zelf hoort (eigenPad); anders springt #<tab>/<id> naar dat element
  const motieTitel = (sub, lijst) => { const z = sub && zaakVanNr(decodeURIComponent(sub)); return z ? `${hoofd(korteTitel(z))} · ${lijst}` : lijst; };
  const PAGINAS = {
    overzicht: { view: overzicht },
    themas: { view: themasPagina, eigenPad: true, titel: (sub) => (sub ? `${S.T.thema(sub)?.label || "Thema niet gevonden"} · Thema's` : "Thema's") },
    agenda: { view: agenda, titel: "Agenda", eigenPad: true },
    wetgeving: { view: wetgeving, titel: (sub) => (/^\d+$/.test(sub) ? `Kamerstuk ${sub} · Wetsvoorstellen` : sub === "wetten" ? "Geldende wetten" : "Wetsvoorstellen"), doc: true, eigenPad: true }, moties: { view: moties, titel: (sub) => motieTitel(sub, "Moties"), doc: true, eigenPad: true },
    amendementen: { view: moties, titel: (sub) => motieTitel(sub, "Amendementen"), doc: true, eigenPad: true },
    vragen: { view: vragenBrieven, titel: "Kamervragen", doc: true }, verzoeken: { view: vragenBrieven, titel: "Commissievragen", doc: true },
    brieven: { view: vragenBrieven, titel: "Kamerbrieven", doc: true }, debatten: { view: debattenPagina, titel: "Debatten", doc: true }, gesprekken: { view: gesprekkenPagina, titel: "Gesprekken en briefings", doc: true }, positionpapers: { view: positionpapersPagina, titel: "Position papers", doc: true }, initiatiefnotas: { view: initiatiefnotasPagina, titel: "Initiatiefnota's", doc: true }, amvbs: { view: amvbsPagina, titel: "AMvB's", doc: true }, petities: { view: petitiesPagina, titel: "Petities", doc: true }, kerndocumenten: { view: kerndocumentenPagina, titel: "Kerndocumenten", doc: true, eigenPad: true },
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
    // Thema's: overzicht en detail zijn aparte pagina's binnen dezelfde tab, dus ook daartussen bovenaan beginnen (of herstellen bij terug/vooruit)
    const themaWissel = ["themas", "wetgeving", "moties", "amendementen"].includes(tab) && pad !== _vorigPad && !eerste;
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

  /* ---------- helpers ---------- */
  const wetsvoorstellenTK = () => S.data.zaken.filter((z) => (z.soort === "Wetgeving" || z.soort === "Initiatiefwetgeving"));


  /* ---------- Overzicht ---------- */
  // "Net binnen": de items komen uit S.regels.netBinnen() (welke, volgorde, groepering); hier alleen de html.
  // Titels linken naar de eigen lijstpagina met die rij(en, gescheiden door een komma) opengeklapt (tweedekamer.nl staat in de rij);
  // op een themapagina naar de tabel van dat thema (#themas/<slug>?type=<param>&open=<sleutel>)
  const NET_BINNEN_MAX = 10;
  // de lijstpagina's van Net binnen, enkelvoud en meervoud
  const LIJST_NAAM = { moties: ["motie", "moties"], amendementen: ["amendement", "amendementen"], kamervragen: ["Kamervraag", "Kamervragen"], kamerbrieven: ["Kamerbrief", "Kamerbrieven"], wetten: ["wetsvoorstel", "wetsvoorstellen"], debatten: ["verslag van schriftelijk overleg", "verslagen van schriftelijk overleg"] };
  const aantal = (param, n) => telwoord(n, ...LIJST_NAAM[param]);
  // Eén regelpatroon op de hele site (Tobias, 11 dec 2026, UI-plan batch 4): de titel; daaronder datum, soort en context; eventueel een staart (indieners, stemuitslag, Kamerstuk).
  function feedLi(soort, datum, meta, titel, href, staart) {
    return `<li><a class="ltitel" href="${esc(href)}">${esc(zonderVoorletters(titel))}</a><div class="regelmeta"><span class="datum">${fmtKort(datum)}</span>${soortTag(soort)}${meta}</div>${staart ? `<div class="regel-staart">${staart}</div>` : ""}</li>`;
  }
  // een regel die uitklapt: de titel is de knop (pijltje rechts, zoals de uitklapknop in tabellen); body-wrap is de accordeon van de Agenda
  function klapLi(soort, datum, meta, titel, body) {
    return `<li class="klap"><button type="button" class="ltitel klapknop" aria-expanded="false">${esc(titel)}${ico("chevron")}</button><div class="regelmeta"><span class="datum">${fmtKort(datum)}</span>${soortTag(soort)}${meta}</div><div class="body-wrap"><div class="body">${body}</div></div></li>`;
  }
  document.addEventListener("click", (e) => {
    const k = e.target.closest(".klapknop");
    if (k) k.setAttribute("aria-expanded", String(k.closest("li.klap, ul.list").classList.toggle(k.matches(".nogknop") ? "alles" : "open")));
  });
  const feedMeta = (html) => (html ? `<span>${html}</span>` : "");
  // de eerstvolgende stemming van een groep moties of amendementen, als die nog moet komen: "stemming di 16 dec"
  const stemmingOp = (zaken) => {
    const dag = zaken.map((z) => S.regels.stemStand(z, VANDAAG)).filter((st) => st.gepland && st.dag).map((st) => st.dag).sort()[0];
    return dag ? `stemming ${esc(dagKort(dag))}` : "";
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
  const NET_HTML = {
    Stemming: ({ zaak: z, datum }, slug) => {
      const t = z.stemtelling, bij = ingediendNaam(S.regels.ingediendBij(z));
      return feedLi(z.soort, datum, feedMeta(uitslagPill(z.uitslag)), onderwerpZin(z), motieHref(z, slug),
        `<span class="nw">${indienerKort(z)}</span>${t.voor + t.tegen ? ` <span class="nw">· Voor ${t.voor} / Tegen ${t.tegen}</span>` : ""}${bij ? `<div>Ingediend bij ${esc(bij)}</div>` : ""}`);
    },
    // klapt uit tot de moties of amendementen zelf (Tobias, 2 dec 2026); onderaan de link naar precies die rijen in de tabel
    // met de eerstvolgende stemming zolang die nog moet komen (Tobias, 11 dec 2026)
    Ingediend: ({ zaken, bij, datum, param, n }, slug) => klapLi(zaken[0].soort, datum, feedMeta(esc(ingediendNaam(bij))) + feedMeta(stemmingOp(zaken)), `${aantal(param, n)} ingediend`,
      `<ul class="motielijst">${motieItems(zaken, slug)}</ul><p class="regel-staart"><a href="${esc(lijstHref(param, zaken.map((z) => z.nummer).join(","), slug))}">Bekijk ${n === 1 ? "de" : `alle ${nl(n)}`} in de tabel</a></p>`),
    // Kamervragen: aan welk ministerie, en als staart wie ze stelde (achternaam en fractie, zoals in de tabel)
    Stuk: ({ stuk: x, datum }, slug) => {
      const dossier = (x.dossiers || [])[0];
      const staart = isVraag(x) ? `<span class="nw">${vragenstellerKort({ indieners: x.indieners || [] })}</span>`
        : dossier ? `<span class="mono">${esc(x.kamerstuk || dossier.nummer)}</span> ${esc(dossier.titel || "")}` : "";
      // Kamervragen "aan KGG", Kamerbrieven en antwoorden "van KGG" (Tobias, 11 dec 2026)
      const richting = isVraag(x) ? "aan " : x.soort === "Brief regering" || /^Antwoord/.test(x.soort) ? "van " : "";
      return feedLi(stukSoort(x), datum, feedMeta(x.ministerie ? richting + minKort(x.ministerie) : "ministerie onbekend"), x.onderwerp || x.titel, stukHref(x, slug), staart);
    },
    Wetgeving: ({ zaak: z, datum }) => feedLi("Wetsvoorstel", datum, feedMeta(wetVan(z)), z.titel || z.onderwerp, wetHref(z), `<span class="mono">${esc(kamerstukLabel(z.dossiers))}</span>`),
  };
  // slug: alleen items met dit thema (themapagina); zonder slug alles (voorpagina). De rode lijn staat boven het eerste item van vóór
  // NIEUW_VANAF; wat daarna nog nieuw is maar na de eerste tien valt, telt de laatste regel op per lijstpagina (Tobias, 2 dec 2026)
  function netBinnenHtml(slug) {
    const lijst = S.regels.netBinnen(VANDAAG, slug), items = lijst.slice(0, NET_BINNEN_MAX);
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
  const ovOnder = (slug, id, voetBinnen, voetKomt) => `<div class="ov-onder${slug ? " thema-ov" : ""}">
        <section aria-labelledby="${id}-binnen"><div class="card"><div class="kaartkop"><h2 id="${id}-binnen">Net binnen</h2></div><ul class="list dagen">
          ${netBinnenHtml(slug)}
        </ul><div class="kaartvoet">${voetBinnen}</div></div></section>
        <section aria-labelledby="${id}-komt"><div class="card"><div class="kaartkop"><h2 id="${id}-komt">Komt eraan</h2></div><ul class="list dagen" data-totaal="${komendNu(slug).length}">
          ${komtEraan(slug)}
        </ul><div class="kaartvoet">${voetKomt}${aanvraagLink(slug)}</div></div></section>
      </div>`;
  // onder Komt eraan: aangevraagde plenaire debatten zonder datum, naar de weergave Aangevraagd van de Agenda (Tobias, 12 dec 2026)
  const aanvraagLink = (slug) => {
    const n = S.regels.aangevraagd().filter((i) => !slug || i.thema.includes(slug)).length;
    return n ? `<a class="knop licht" href="#agenda?${slug ? `thema=${encodeURIComponent(slug)}&` : ""}aangevraagd=1">${nl(n)} ${n === 1 ? "debat" : "debatten"} aangevraagd, nog zonder datum</a>` : "";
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
      <p class="ov-uitleg">Hieronder zie je wat er recent binnenkwam en welke vergaderingen eraan komen. Kies een <a href="#themas">thema</a>, bekijk de <a href="#agenda">agenda</a> of zoek een <a href="#wetgeving">wet</a>, <a href="#moties">motie</a>, <a href="#amendementen">amendement</a>, <a href="#brieven">Kamerbrief</a> of ander Kamerdocument. Je kunt ook zoeken op Kamerstuknummer of Kamerlid.</p></header>`;
  // "Hoe staan we ervoor?" rechtsboven, boven Komt eraan: klein, zonder kaart, het hele blok is een link naar #uitstoot (Tobias, 11 dec 2026, batch 11)
  const MI_MINI = `<a class="mi-mini" href="#uitstoot" aria-label="Hoe staan we ervoor? Bekijk de uitstoot en de doelen">
        <h2 class="mi-mini-kop">Hoe staan we ervoor?</h2><div class="mi-mini-plek"><div class="sk sk-kaart"></div></div><span class="mi-mini-pijl">${ico("pijlrechts")}</span></a>`;
  function overzicht() {
    return { html: `
      <div class="ov-top">${OV_INTRO}${window.MRMilieu ? MI_MINI : ""}</div>
      ${ovOnder("", "ov", `<a class="knop licht" href="#vragen">Alle Kamervragen</a><a class="knop licht" href="#brieven">Alle Kamerbrieven</a><a class="knop licht" href="#moties">Alle moties</a><a class="knop licht" href="#wetgeving">Alle wetgeving</a>`,
        `<a class="knop licht" href="#agenda">Volledige agenda</a>`)}`, bind: () => window.MRMilieu && MRMilieu.vul() };
  }
  // de volledige grafiek, zoals hij tot 11 dec 2026 onderaan Overzicht stond
  function uitstoot() {
    return { html: `${kruimel([["Overzicht", "#overzicht"]])}<h1>Hoe staan we ervoor?</h1>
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
    { param: "wetten", label: "Wetten", def: () => WET_DEF, hint: "Zoek op titel, Kamerstuknummer of indiener", alle: "Wetsvoorstellen" },
    { param: "amendementen", label: "Amendementen", def: () => motieDef("amendementen"), hint: "Zoek op onderwerp, Kamerlid of Kamerstuknummer", alle: "Amendementen" },
    { param: "moties", label: "Moties", def: () => motieDef("moties"), hint: "Zoek op onderwerp, Kamerlid of Kamerstuknummer", alle: "Moties" },
    { param: "kamerbrieven", label: "Kamerbrieven", def: () => BRIEF_DEF, hint: "Zoek op onderwerp of Kamerstuk", alle: "Kamerbrieven" },
    { param: "kamervragen", label: "Vragen en antwoorden", def: () => VRAAG_DEF, hint: "Zoek op onderwerp, Kamerlid of ministerie", alle: "Vragen en antwoorden" },
    { param: "kerndocumenten", label: "Achtergrond", def: () => kerndocDef(null), hint: "Zoek op titel, afkorting, uitgever of kenmerk", alle: "Kerndocumenten" },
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
        ${tabs.map((tb) => `<a href="${adres}?type=${tb.param}"${tb === actief ? ' aria-current="page"' : ""}>${esc(tb.label)}</a>`).join("")}
      </nav>`;
    const kop = `${kruimel([["Thema's", "#themas"]])}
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
      <div class="werkbalk themaschak">${schak}</div>
      ${ovOnder(t.slug, "th", `${tabLink("kamervragen", "Alle vragen en antwoorden")}${tabLink("kamerbrieven", "Alle Kamerbrieven")}${tabLink("moties", "Alle moties")}${tabLink("wetten", "Alle wetten")}`,
        `<a class="knop licht" href="#agenda?thema=${encodeURIComponent(t.slug)}">Agenda voor dit thema</a>`)}`;
  }
  /* ---------- Tabellen: Moties & Amendementen, Vragen & Brieven, Wetgeving ---------- */
  // Eén tabelpatroon (DESIGN.md, "Tables"): schakelaar of titel links, zoekveld rechts; categorische kolommen zijn filters
  // (kolomkop opent een menu met vinkjes; binnen een kolom "of", tussen kolommen "en"); alleen de datum sorteert.
  // Een klik op een rij of haar titel klapt de details uit (ook de knop rechts in de titelcel); de bron staat in de details. Filters en zoekterm staan in de URL.
  // Een pagina is een definitie: { tab, rijen(), filters, kolommen, datum, link, zoektekst, detail, knopLabel, eenheid, gedeeld }.
  // tabelpatroon, werkbalk en filters: assets/tabel.js
  const { nlSort, opVolgorde, leegCel, rijTitel, statusPunt, hashQuery, themaKolom, themaFilter, werkbalk, tabelPagina, paginaKop, kruimel, schakelaar } = window.MRTabel;
  // Een pagina van een kolom (KOLOMMEN): de titel is de naam van de kolom, de schakelaar met zijn pagina's als tabs staat op de titelrij. Alle tabs van de kolom staan er altijd, ook als ze leeg zijn;
  // heeft de kolom één pagina, dan geen schakelaar. Zonder kolom (Debatten, Gesprekken): gewone titel.
  function kolomPagina(sleutel, def, titel, voet, hint, boven = "") {
    const kol = kolomVan(sleutel);
    if (!kol) return tabelPagina(def, paginaKop(titel), voet, hint, "", false, boven);
    return tabelPagina(def, paginaKop(kol.naam), voet, hint, kol.paginas.length > 1 ? schakelaar(kol.naam, kol.paginas, sleutel) : "", true, boven);
  }
  // "A, B en C"
  const opsomming = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} en ${xs[xs.length - 1]}` : xs.join(""));

  /* ---------- Tekst van moties en amendementen, en de documentweergave (assets/document.js) ---------- */

  // Documentweergave (venster met pdf of Word): assets/document.js
  const { docKnop, docRegel, mlinks, tekstBlok, vulTeksten } = window.MRDocument;

  /* ---------- Wetgeving ---------- */
  // Wetsvoorstellen uit de open data van de Kamer (soort Wetgeving of Initiatiefwetgeving in de gevolgde Kamerstukdossiers).
  const wetNr = (z) => String(z.dossiers[0]?.nummer || "");
  const wetSoort = (z) => (z.soort === "Initiatiefwetgeving" ? "Initiatiefwetsvoorstel" : "Regering");
  // een stap van wetStappen() (MRRegels) als regel op de pagina
  function stapHtml(x) {
    if (x.soort === "staatsblad") return `Gepubliceerd in het Staatsblad: ${extLink(x.stuk.link, x.tekst)}`;
    if (x.soort === "eerstekamer") return `Eerste Kamer: ${extLink(x.stuk.link, x.tekst)} <span class="muted mono">${esc(x.kenmerk)}</span>`;
    if (x.soort === "stuk") return docRegel({ ...x.stuk, id: x.stuk.document }, x.tekst, ` <span class="muted mono">${esc(x.kenmerk)}</span>`);
    if (x.soort === "activiteit") return x.opAgenda ? `<a href="#agenda/a-${esc(x.act.Nummer)}">${esc(x.tekst)}</a>` : extLink(x.act.tkLink, x.tekst);
    if (x.soort === "stemming") return x.activiteit ? extLink(tkPlenair(x.activiteit), x.tekst) : esc(x.tekst);
    return esc(x.tekst);
  }
  const wetStappen = (z) => S.regels.wetStappen(z, VANDAAG).map((x) => ({ ...x, html: stapHtml(x), label: x.inbreng ? termijn("Sluit", x.datum) : "" }));
  // de wetten in een titel (MRRegels.wetDelen), met de Geldende wetten uit Kerndocumenten
  const wetDelen = (t) => window.MRRegels.wetDelen(t, kdData().reeksen.filter((d) => d.groep === "wet"));
  // de titel met de wetten (en EU-recht) vet; in een lijst één link naar het wetsvoorstel, zonder href (de pagina zelf) platte tekst.
  // Geen links in een titel (Tobias, 11 dec 2026): die staan onder "Gaat over" (wettenInTitel)
  const wetTitel = (z, href = wetHref(z)) => {
    const t = (z.titel || z.onderwerp || "").replace(/\s+/g, " ").trim();
    let pos = 0, html = "";
    for (const [i, n] of wetDelen(t)) { html += `${esc(t.slice(pos, i))}<strong>${esc(t.slice(i, n))}</strong>`; pos = n; }
    html += esc(t.slice(pos));
    return href ? `<a class="ltitel wet" href="${href}">${html}</a>` : html;
  };
  // de wetten uit de titel als links in de uitgeklapte rij (de titel zelf heeft in een lijst geen eigen links; UI-plan batch 6)
  // ook in de uitgeklapte agenda (agenda.js, via MRKern.gaatOver): elk adres één keer
  // ook de kerndocumenten (rapporten, plannen, begrotingen, uitspraken; MRRegels.docDelen) naar hun eigen rij; zelf: het adres van de rij waar de regel in staat (geen link naar jezelf)
  const gaatOver = (titel, zelf) => {
    const t = (titel || "").replace(/\s+/g, " ").trim(), gehad = new Set(), wetten = wetDelen(t), tabs = new Set(kdTabs().map((g) => g.id));
    const delen = [...wetten, ...window.MRRegels.docDelen(t, kdData().reeksen.filter((d) => tabs.has(d.groep)), wetten)].sort((a, b) => a[0] - b[0]);
    const links = delen.filter(([, , adres]) => adres && adres !== zelf && !gehad.has(adres) && gehad.add(adres)).map(([i, n, adres, waar]) => waar === "EUR-Lex" ? extLink(adres, t.slice(i, n)) : `<a href="${esc(adres)}">${esc(t.slice(i, n))}</a>`);
    return links.length ? `<div class="mstemming gaatover"><p class="mtelling">Gaat over:</p><ul class="mstappen">${links.map((l) => `<li>${l}</li>`).join("")}</ul></div>` : "";
  };
  window.MRKern.gaatOver = gaatOver;
  const wettenInTitel = (z) => gaatOver(z.titel || z.onderwerp);
  const WET_DEF = {
    tab: "wetgeving", eenheid: "wetsvoorstellen", knopLabel: "Details",
    rijen: () => wetsvoorstellenTK(),
    datum: (z) => z.gestartOp, sleutel: (z) => z.nummer,
    zoektekst: (z) => `${z.titel} ${z.onderwerp} ${z.citeertitel || ""} ${z.nummer} ${kamerstukLabel(z.dossiers)} ${z.indieners.map((i) => i.naam).join(" ")}`,
    filters: {
      thema: themaFilter((z) => S.TH.zaak(z)),
      status: { label: "Status", waarden: (z) => [S.regels.wetStatus(z)], orde: opVolgorde(["schriftelijke ronde", "debat", "stemming Tweede Kamer", "Eerste Kamer", ...AFGEDAAN]), tekst: (v) => uitslagPill(v) },
      soort: { label: "Ingediend door", waarden: (z) => [wetSoort(z)], orde: opVolgorde(["Regering", "Initiatiefwetsvoorstel"]), tekst: (v) => esc(v === "Regering" ? "Regering" : "Kamerleden (initiatief)") },
    },
    kolommen: [
      { titel: true, kop: "Wetsvoorstel", thCls: "ond", tdCls: "ond", cel: (z) => wetTitel(z) },
      { filter: "status", tdCls: "uitslag", cel: (z) => uitslagPill(S.regels.wetStatus(z)) },
      { filter: "soort", tdCls: "indiener", cel: (z) => (z.soort === "Initiatiefwetgeving" ? indienerKort(z) : "Regering") },
      themaKolom((z) => S.TH.zaak(z)),
      { kop: "Kamerstuk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (z) => esc(kamerstukLabel(z.dossiers)) },
      { datum: true, kop: "Ingediend" },
    ],
    // uitgeklapte rij: kenmerken, fase en volgende stap; het hele verloop staat op de eigen pagina
    detail: (z) => {
      const door = z.indieners.map(naamFractie);
      const ks = z.dossiers[0];
      return `<div class="mdetail">
        <p>Zaak <span class="mono">${esc(z.nummer)}</span>${ks ? ` · Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span>` : ""} · ingediend ${fmtKort(z.gestartOp)}${door.length ? `, door ${opsomming(door)}` : ""}</p>
        ${wettenInTitel(z)}
        ${faseBlok(z)}
        ${mlinks("", `<a href="${wetHref(z)}">Alles over dit wetsvoorstel</a>${extLink(tkUrl(z), "Bekijk op tweedekamer.nl")}${extLink(z.link, "Bekijk op OpenTK")}`)}
      </div>`;
    },
  };
  function faseBlok(z) {
    const fase = S.regels.wetFase(z), volgende = wetStappen(z).find((x) => x.gepland), dat = S.regels.wetFaseDatums(z);
    // onder een afgeronde fase de dag waarop die begon; onder de huidige de volgende datum als die bekend is
    const onder = (i) => (i === fase && fase < 4 ? (volgende ? `volgende: ${fmtKort(volgende.datum)}` : "") : dat[i] ? fmtKort(dat[i]) : "");
    // stap 0 (Kabinet) is altijd klaar; stap i hoort bij wetFase i-1
    const eind = z.uitslag && z.uitslag !== "aangenomen" ? z.uitslag[0].toUpperCase() + z.uitslag.slice(1) : "";
    const li = (st, i) => {
      const f = i - 1, naam = i === 5 && fase === 4 && eind ? eind : st.naam;
      return `<li class="${f < fase || fase === 4 || i === 0 ? "klaar" : f === fase ? "nu" : ""}"${f === fase ? ` aria-current="step"` : ""} title="${esc(st.uitleg)}">${esc(naam)}${i && onder(f) ? `<span class="wf-datum">${onder(f)}</span>` : ""}</li>`;
    };
    return `<div class="mstemming">
      <ol class="wfasen" aria-label="Fase">${WET_STAPPEN.map(li).join("")}</ol>
      ${volgende ? `<div class="wp-stap"><p class="k">Volgende stap</p><p class="wp-stapnaam">${volgende.html}</p>
        <p class="wp-stapmeta"><span class="datum">${hoofd(dagKort(volgende.datum))}${volgende.tijd ? ` ${volgende.tijd}` : ""}</span>${volgende.wie ? `<span>${esc(volgende.wie)}</span>` : ""}${volgende.label || termijn("", volgende.datum)}</p></div>`
        : fase === 3 ? `<p>Aangenomen door de Tweede Kamer; nu bij de Eerste Kamer.</p>`
        : S.regels.wetStb(z) ? `<p>Aangenomen door de Eerste Kamer en gepubliceerd in het Staatsblad (${fmtKort(S.regels.wetStb(z).datum)}).</p>` : ""}
    </div>`;
  }

  /* Pagina per wetsvoorstel (#wetgeving/<Kamerstuknummer>): fase, dan één tijdlijn per dag (oudste boven) met de stappen,
     Kamerstukken, vergaderingen, eigen mijlpalen (agenda.json met "kamerstuk") en moties en amendementen per stemdag;
     onderaan Kamervragen die het Kamerstuknummer of de titel noemen ("Mogelijk gerelateerd"). */
  const telwoord = (n, een, meer) => `${nl(n)} ${n === 1 ? een : meer}`;
  function stemBlokken(z) {
    const nr = wetNr(z), perDag = new Map();
    for (const x of motiesEnAmendementen().filter((x) => x.dossiers.some((d) => String(d.nummer) === nr))) {
      const dag = S.regels.stemStand(x, VANDAAG).dag || x.gestartOp;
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
    const terug = kruimel([["Documenten"], ["Wetsvoorstellen", "#wetgeving"]]);
    const z = wetsvoorstellenTK().find((x) => wetNr(x) === nr);
    if (!z) return `${terug}<h1>Wetsvoorstel niet gevonden</h1><p>Kamerstuk ${esc(nr)} staat niet tussen de wetsvoorstellen op deze site. ${extLink(tkUrl({ soort: "Wetgeving", dossiers: [{ nummer: nr }] }), "Zoek het op tweedekamer.nl")}</p>`;
    const mijlpalen = window.MRThemas.eigenAgenda(S.data).filter((m) => String(m.kamerstuk || "") === nr && /^\d{4}-\d{2}-\d{2}/.test(m.datum || ""))
      .map((m) => ({ datum: m.datum.slice(0, 10), gepland: m.datum.slice(0, 10) >= VANDAAG, html: `${esc(m.type || "Mijlpaal")}: ${extLink(m.url, m.titel)} (volgens ${esc(m.bron || "bron")} van ${fmtKort(m.brondatum)})` }));
    const items = [...wetStappen(z), ...stemBlokken(z), ...mijlpalen].filter((x) => x.datum).sort((a, b) => a.datum.localeCompare(b.datum));
    const dagen = new Map();
    for (const x of items) { if (!dagen.has(x.datum)) dagen.set(x.datum, []); dagen.get(x.datum).push(x); }
    // per jaar een kop die blijft staan bij scrollen, met Kamerstuk en fase: zo weet je waar je bent in een lange tijdlijn
    const jaren = new Map();
    for (const dag of dagen) { const j = dag[0].slice(0, 4); if (!jaren.has(j)) jaren.set(j, []); jaren.get(j).push(dag); }
    // Kamervragen die het Kamerstuknummer ("37052" of "37 052") of de (citeer)titel noemen; een vraag en haar antwoord samen
    const rx = new RegExp(`\\b${nr.slice(0, 2)} ?${nr.slice(2)}\\b`), titels = [z.citeertitel, z.titel].filter(Boolean).map((t) => t.toLowerCase());
    const vragen = (S.data.stukken || []).filter(isVraag).filter((q) => {
      const t = `${q.onderwerp || ""} ${q.titel || ""}`;
      return rx.test(t) || titels.some((x) => t.toLowerCase().includes(x));
    });
    // de nieuwste leesbare tekst van het voorstel (ook "Gewijzigd voorstel van wet")
    const voorstel = [...(S.data.wetstukken[nr] || [])].filter((d) => /voorstel van wet/i.test(d.titel) && docKnop(d, "x")).sort((a, b) => b.datum.localeCompare(a.datum))[0];
    const door = z.soort === "Initiatiefwetgeving" ? opsomming(z.indieners.map(naamFractie)) : "Regering";
    // kerncijfers: één strook, het getal eerst; moties en amendementen openen hun tabel gefilterd op het Kamerstuk
    const mea = motiesEnAmendementen().filter((x) => x.dossiers.some((d) => String(d.nummer) === nr)), am = mea.filter((x) => x.soort === "Amendement").length;
    const cijfer = (n, een, meer, href) => `<${href ? `a href="${href}"` : "div"} class="stat"><div class="num">${nl(n)}</div><div class="lbl">${n === 1 ? een : meer}</div></${href ? "a" : "div"}>`;
    const stats = `<div class="stats vier wp-stats">${cijfer(wetStappen(z).filter((x) => x.soort === "stuk").length, "Kamerstuk", "Kamerstukken")}${cijfer(mea.length - am, "motie", "moties", `#moties?q=${nr}`)}${cijfer(am, "amendement", "amendementen", `#amendementen?q=${nr}`)}${cijfer(vragen.length, "Kamervraag", "Kamervragen")}</div>`;
    return `${terug}
      <h1 class="wp-titel">${wetTitel(z, "")}</h1>
      <p class="wp-meta"><span>Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span></span><span>ingediend ${fmtKort(z.gestartOp)}</span><span>${esc(door)}</span>${themaChips(S.TH.zaak(z))}</p>
      ${wettenInTitel(z)}
      ${stats}
      <div class="wp-fase">${faseBlok(z)}</div>
      ${mlinks(voorstel ? docKnop({ ...voorstel, id: voorstel.document }, "Lees het wetsvoorstel", "") : "", `${extLink(tkUrl(z), "Bekijk op tweedekamer.nl")}${extLink(z.link, "Bekijk op OpenTK")}`, " wp-links")}
      <h2>Wetgevingsproces</h2>
      ${[...jaren].map(([j, ds]) => `<section class="wtl-jaar"><h3 class="tl-weekkop">${j}<span class="muted">Kamerstuk ${esc(nr)} · ${WET_FASEN[S.regels.wetFase(z)]}</span></h3>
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
    if (location.hash.slice(1).split("?")[0] === "wetgeving/wetten") return kolomPagina("wetgeving/wetten", wettenDef(), "Geldende wetten",
      "Geldende wetten die het kader vormen voor het milieubeleid; de knop in een uitgeklapte wet opent de geldende tekst op wetten.overheid.nl.",
      "Zoek op naam of BWBR-nummer");
    return kolomPagina("wetgeving", WET_DEF, "Wetsvoorstellen",
      "Wetsvoorstellen sinds 2019 over milieu, klimaat, energie, water, natuur en leefomgeving, rechtstreeks uit de open data van de Tweede Kamer.",
      "Zoek op titel, nummer of indiener");
  }

  /* ---------- Moties en amendementen ---------- */
  // Eén tabel voor beide soorten; de schakelaar van de deur wisselt tussen #moties en #amendementen (filters gaan mee).
  const SOORT_VAN_TAB = { moties: "Motie", amendementen: "Amendement" };
  // link naar het document op tweedekamer.nl (D-nummer uit de pipeline); anders zoeken op het zaaknummer
  const tkUrl = window.MRThemas.tkUrl;
  const onderwerpZin = (z) => hoofd(korteTitel(z).replace(/\s+/g, " "));
  // in de tabel leest de titel door op de kolomkop "Motie over..."
  const onderwerpKlein = (z) => klein(korteTitel(z).replace(/\s+/g, " "));
  const motieDatum = (z) => z.stemtelling?.datum || z.gestartOp || "";
  // uitslag (of de stemmingsdatum) met daaronder de stemverhouding in zetels
  const uitslagCel = (z) => { const t = z.stemtelling, v = window.MRRegels.vervaltAangehouden(z); return `${stemStatus(z.nummer, z.uitslag) || uitslagPill(z.uitslag)}${t && t.voor + t.tegen ? `<span class="cel-staart">Voor ${nl(t.voor)} / Tegen ${nl(t.tegen)}</span>` : ""}${v >= VANDAAG ? `<span class="cel-staart" title="Een aangehouden motie vervalt als er twaalf weken na het aanhouden niet over is gestemd (Reglement van Orde, art. 8.23)">vervalt rond ${fmtKort(v)}</span>` : ""}`; };
  const UITSLAG_ORDE = ["aangenomen", "in behandeling", "aangehouden", "verworpen", "ingetrokken", "vervallen", "vervangen"];
  const fractieFilter = (label, indieners) => ({ label, waarden: (z) => uniek(indieners(z).map((i) => fractie(i.fractie)).filter(Boolean)), orde: opVolgorde([]), tekst: (v) => esc(v) });
  function motieDef(tab) {
    const soort = SOORT_VAN_TAB[tab];
    return {
      tab, eenheid: tab, knopLabel: "Stemming per fractie", gedeeld: ["thema", "uitslag", "appreciatie", "fractie"],
      rijen: () => motiesEnAmendementen().filter((z) => z.soort === soort),
      datum: motieDatum, sleutel: (z) => z.nummer,
      zoektekst: (z) => `${z.onderwerp} ${z.titel} ${z.indieners.map((i) => `${i.naam} ${i.fractie}`).join(" ")} ${z.dossiers.map(kamerstuk).join(" ")}`,
      // Indiener telt alle indieners, ook mede-indieners
      filters: {
        thema: themaFilter(S.TH.zaak),
        uitslag: { label: "Uitslag", waarden: (z) => [z.uitslag || "in behandeling"], orde: opVolgorde(UITSLAG_ORDE), tekst: (v) => uitslagPill(v) },
        appreciatie: { label: "Appreciatie kabinet", waarden: (z) => [appreciatie(z)], orde: opVolgorde([...APPRECIATIES, ""]), tekst: (v) => esc(v || "Geen appreciatie") },
        fractie: fractieFilter("Indiener", (z) => z.indieners),
      },
      kolommen: [
        // de titel gaat naar de eigen pagina van de motie (Tobias, 2 dec 2026); de rest van de rij klapt uit
        { titel: true, kop: `${soort} over...`, thCls: "ond", tdCls: "ond", cel: (z) => `<a class="ltitel" href="${esc(motieHref(z))}">${esc(hoofd(onderwerpKlein(z)))}</a>` },
        { filter: "uitslag", tdCls: "uitslag", cel: uitslagCel },
        { filter: "appreciatie", tdCls: "appr", cel: (z) => { const a = appreciatie(z), ruw = (z.kabinetsappreciatie || "").trim(); return a ? esc(a) : leegCel(ruw || "Geen appreciatie"); } },
        { filter: "fractie", tdCls: "indiener", cel: indienerKort },
        themaKolom(S.TH.zaak),
        { datum: true, kop: "Datum" },
      ],
      // de datum is die van de stemming, anders van het indienen: de staart zegt welke
      datumStaart: (z) => (z.stemtelling?.datum ? "gestemd" : "ingediend"),
      detail: motieDetail,
    };
  }
  function moties() {
    const [t, nr] = location.hash.slice(1).split("?")[0].split("/"), tab = t === "amendementen" ? "amendementen" : "moties";
    if (nr) return motiePagina(tab, decodeURIComponent(nr));
    return kolomPagina(tab, motieDef(tab), tab === "moties" ? "Moties" : "Amendementen",
      "Alle gegevens komen rechtstreeks uit de open data van de Tweede Kamer.",
      "Zoek op onderwerp, Kamerlid of Kamerstuknummer");
  }
  // Uitgeklapte rij en eigen pagina: eerst wie en wanneer, dan de tekst, de stemming, waar hij bij hoort en de links; de kenmerken als stempel onderaan.
  // pagina: de kop van de pagina noemt indieners en datum al
  function motieDetail(z, pagina = false) {
    const eerste = eersteIndiener(z), door = [eerste, ...z.indieners.filter((i) => i !== eerste)].filter(Boolean).map(naamFractie);
    return `<div class="mdetail">
      ${pagina ? "" : `<p>Ingediend ${fmtKort(z.gestartOp)}${door.length ? ` door ${opsomming(door)}` : ""}</p>`}
      ${tekstBlok(z)}
      ${stemmingBlok(z)}
      ${hoortBij(z)}
      ${mlinks(docKnop({ ...z, id: z.document, titel: z.onderwerp, link: tkUrl(z) }, "Bekijk het origineel", ""), `${extLink(tkUrl(z), "Bekijk op tweedekamer.nl")}${extLink(z.link, "Bekijk op OpenTK")}`)}
      <p class="peil">Zaak ${esc(z.nummer)}${z.document ? ` · document ${esc(z.document)}` : ""}</p>
    </div>`;
  }
  // stemverhouding in zetels met een balk (voor inkt, tegen lijn), dan per fractie op alfabet (gelijk gewicht) wat ze stemde
  function stemmingBlok(z) {
    const b = [...z.besluiten].reverse().find((x) => x.stemmen.length), t = z.stemtelling;
    if (!b || !t) return S.regels.stemStand(z, VANDAAG).dag ? "" : `<p class="muted">Nog niet gestemd</p>`;
    // per fractie de zetels per stem; bij een hoofdelijke stemming staat elk Kamerlid apart, en een fractie kan verdeeld stemmen
    const per = new Map();
    for (const st of b.stemmen) {
      if (!per.has(st.fractie)) per.set(st.fractie, {});
      const f = per.get(st.fractie);
      f[st.soort] = (f[st.soort] || 0) + (st.zetels || 1);
    }
    const niet = [...per.values()].reduce((n, f) => n + (f["Niet deelgenomen"] || 0), 0);
    const woord = (f) => { const ks = Object.keys(f); return ks.length === 1 ? ks[0] : `Verdeeld: ${ks.map((k) => `${nl(f[k])} ${k.toLowerCase()}`).join(", ")}`; };
    const zetels = (f) => Object.values(f).reduce((a, x) => a + x, 0);
    return `<div class="mstemming">
      <div class="stembalk-kop"><span>Voor ${nl(t.voor)}</span>${niet ? `<span class="muted">${nl(niet)} niet deelgenomen</span>` : ""}<span>Tegen ${nl(t.tegen)}</span></div>
      <div class="stembalk" style="--voor: ${+t.voor}; --tegen: ${+t.tegen}" aria-hidden="true"><span class="voor"></span><span class="tegen"></span></div>
      <ul class="fstemmen" aria-label="Stemming per fractie">${[...per].sort((a, c) => nlSort.compare(a[0], c[0])).map(([naam, f]) =>
        `<li><span class="fnaam">${esc(naam)} <span class="muted">${nl(zetels(f))}</span></span><span>${esc(woord(f))}</span></li>`).join("")}</ul>
    </div>`;
  }
  // waar de motie bij hoort, altijd in deze volgorde: het wetsvoorstel op de site, de vergadering, de stemming, de andere moties bij het Kamerstuk
  function hoortBij(z) {
    const nrs = z.dossiers.map((d) => String(d.nummer)), wet = wetsvoorstellenTK().find((w) => nrs.includes(wetNr(w)));
    const lijst = z.soort === "Amendement" ? "amendementen" : "moties", ks = z.dossiers[0] && kamerstuk(z.dossiers[0]);
    const uit = [
      wet ? `Wetsvoorstel: <a href="${esc(wetHref(wet))}">${esc(hoofd(korteTitel(wet)))}</a>` : "",
      ...vergaderRegels(z),
      ks ? `<a href="#${lijst}?q=${encodeURIComponent(ks)}">Alle ${lijst} bij Kamerstuk ${esc(ks)}</a>` : "",
    ].filter(Boolean);
    return uit.length ? `<div class="mstemming"><p class="mtelling">Hoort bij</p><ul class="mstappen">${uit.map((x) => `<li>${x}</li>`).join("")}</ul></div>` : "";
  }
  // eigen pagina van een motie of amendement (#moties/<zaak>, Tobias 2 dec 2026): zelfde opbouw als de pagina van een wetsvoorstel
  function motiePagina(tab, nr) {
    const terug = kruimel([["Documenten"], [tab === "moties" ? "Moties" : "Amendementen", "#" + tab]]);
    const z = zaakVanNr(nr);
    if (!z || !/^(Motie|Amendement)$/.test(z.soort)) return `${terug}<h1>Niet gevonden</h1><p>Zaak ${esc(nr)} staat niet tussen de ${tab} op deze site.</p>`;
    const eerste = eersteIndiener(z), door = [eerste, ...z.indieners.filter((i) => i !== eerste)].filter(Boolean).map(naamFractie);
    return { html: `${terug}
      <h1 class="wp-titel">${esc(z.soort)} over ${esc(onderwerpKlein(z))}</h1>
      <p class="wp-meta">${stemStatus(z.nummer, z.uitslag) || uitslagPill(z.uitslag)}<span>ingediend ${fmtKort(z.gestartOp)}</span>${door.length ? `<span>${opsomming(door)}</span>` : ""}${z.dossiers[0] ? `<span>Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span></span>` : ""}${themaChips(S.TH.zaak(z))}</p>
      <div class="mp-body">${motieDetail(z, true)}</div>`, bind: () => vulTeksten($("#view")) };
  }
  // "Ingediend bij" (vergadering op de Agenda) en "Stemming" (plenaire Stemmingen op tweedekamer.nl)
  // "Commissiedebat: Klimaat", maar "Tweeminutendebat Kernenergie" niet dubbel
  const vergaderNaam = (a) => { const t = typeNaam(a.Soort), o = String(a.Onderwerp || "").trim(); return o && !o.toLowerCase().startsWith(t.toLowerCase()) ? `${t}: ${o}` : o || t; };
  // de vergadering waar een motie of amendement is ingediend (S.regels.ingediendBij) als naam; buiten de site met de dag erbij,
  // bij een gewijzigde motie de tekst van de Kamer ("Moties ingediend bij het tweeminutendebat X")
  const ingediendNaam = (bij) => !bij ? "" : bij.tekst ? bij.tekst.replace(/^Moties ingediend bij (de |het )?/, "").replace(/^./, (c) => c.toUpperCase())
    : vergaderNaam(bij.act) + (bij.opSite ? "" : `, ${dagKort(dagNL(new Date(bij.act.Datum)))}`);
  function vergaderRegels(z) {
    const vlink = (a) => `<a href="#agenda/a-${esc(a.Nummer)}">${esc(vergaderNaam(a))}</a>, ${esc(dagKort(dagNL(new Date(a.Datum))))}`;
    const uit = [], bij = S.regels.ingediendBij(z), st = S.regels.stemStand(z, VANDAAG);
    if (bij?.opSite) uit.push(`Ingediend bij ${vlink(bij.act)}${bij.cd ? ` (bij ${vlink(bij.cd)})` : ""}`);
    // een vergadering die niet op de site staat: naar tweedekamer.nl; alleen een tekst (gewijzigde motie): zonder link
    else if (bij) uit.push(`Ingediend bij ${bij.act ? extLink(bij.act.tkLink, ingediendNaam(bij)) : esc(ingediendNaam(bij))}`);
    if (st.dag) {
      const tekst = `${st.gepland ? "Stemming gepland" : "Gestemd"} ${dagKort(st.dag)}`;
      // een geplande stemming staat op de Agenda: daarheen; een gehouden stemming staat in deze rij (Tobias, 11 dec 2026: links naar MilieuRadar, niet naar de Kamer)
      uit.push(st.gepland && st.dag >= VANDAAG ? `<a href="#agenda/s-${esc(st.dag)}">${esc(tekst)} (plenaire stemmingen)</a>` : esc(tekst));
    }
    return uit;
  }

  /* ---------- Vragen & Brieven ---------- */
  // Kamerbrieven, Kamervragen en antwoorden daarop (data/tk/stukken.json). Een vraag en haar antwoord delen het zaaknummer
  // en staan samen in één rij van de tabel Kamervragen. Antwoordtermijn: drie weken (Reglement van Orde).
  const stukkenInSector = () => (S.data.stukken || []).slice().sort((a, b) => (b.datum || "").localeCompare(a.datum || ""));
  const commissieKort = (v) => String(v.commissie || "").replace(/^(vaste |algemene )?commissie voor (de )?/i, "") || "onbekend";
  let _vragen = null;
  // rijen van de tabel Kamervragen (MRRegels.vraagRijen), één keer per geladen data
  const vraagRijen = () => (_vragen && _vragen.bron === S.data.stukken ? _vragen : (_vragen = { bron: S.data.stukken, rijen: maakVraagRijen(S.data.stukken, S.data.verzoeken, VANDAAG) })).rijen;
  const themasVraag = onthoud((r) => r.verzoek ? S.TH.verzoek(r.verzoek) : uniek([r.vraag, r.verslag, ...r.antwoorden].filter(Boolean).flatMap(S.TH.stuk)), (r) => r.id);
  const VRAAG_STATUS = { Beantwoord: "afgedaan", Open: "openstaand", "Uitstel gemeld": "openstaand", "Termijn verstreken": "openstaand", [GEEN_ANTWOORD]: "ingetrokken" };
  const vraagSoort = (r) => (r.verzoek ? "Commissieverzoek" : r.verslag ? stukSoort(r.verslag) : "Kamervraag");
  const vraagStatus = (r) => statusPunt(r.status, VRAAG_STATUS[r.status]);
  const commissieAfk = (v) => { const a = (S.data.activiteiten || []).find((x) => x.Voortouwnaam === v.commissie && x.Voortouwafkorting); return `Commissie ${a ? a.Voortouwafkorting : commissieKort(v)}`; };
  function vragenstellerKort(r) {
    if (r.verzoek) return `<span title="${esc(hoofd(r.verzoek.commissie || ""))}">${esc(commissieAfk(r.verzoek))}</span>`;
    if (r.verslag) return "Kamercommissie";
    return indienerKort(r) || leegCel("Vragensteller onbekend");
  }
  const ministerieKort = (ms) => (ms.length ? `<span title="${esc(ms.join("; "))}">${esc(ms[0])}${ms.length > 1 ? ` <span class="muted">+${ms.length - 1}</span>` : ""}</span>` : leegCel("Onbekend"));
  // titels lezen door op de kolomkop ("Vragen over...", "Kamerbrief over...")
  const overKlein = (t) => klein(String(t || "").trim().replace(/\s+/g, " ").replace(/^(vragen en antwoorden over|over|inzake) /i, ""));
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
  // feitelijke vragen of schriftelijk overleg: één stuk met de vragen van de fracties en de antwoorden van het kabinet
  function verslagDetail(x) {
    const ds = x.dossiers || [];
    return `<div class="mdetail">
      <p>Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.ondertekenaar ? `; antwoorden van ${esc(x.ondertekenaar)}${x.functie ? ` (${esc(x.functie)})` : ""}` : ""}</p>
      ${ds.length ? `<div class="mstemming"><p class="mtelling">Kamerstuk</p><ul class="mstappen">${ds.map((d) => `<li><span class="mono">${esc(kamerstuk(d))}</span> ${esc(d.titel || "")}</li>`).join("")}</ul></div>` : ""}
      ${mlinks(docKnop({ ...x, titel: x.onderwerp || x.titel }, "Lees vragen en antwoorden", ""), extLink(x.link, "Bekijk op tweedekamer.nl"))}
      ${bijlagenBlok([x])}
    </div>`;
  }
  // mondelinge vraag (vragenuur): geen schriftelijk antwoord; terugkijken op gehoord.de als dat bekend is (data/gehoord.json, vragenuur)
  function mondelingDetail(r, door, aan) {
    const v = r.vraag, gh = S.data.vragenuur[v.id];
    const lees = docKnop({ ...v, titel: v.onderwerp || r.titel }, "Lees de vraag", gh ? "licht" : "");
    const tk = extLink(v.link, "Vraag op tweedekamer.nl");
    return `<div class="mdetail">
      <p>Zaak <span class="mono">${esc(r.zaak || "onbekend")}</span> · document <span class="mono">${esc(v.id)}</span> · gesteld ${fmtKort(v.datum)}${door.length ? `, door ${opsomming(door)}` : ""}${aan.length ? `; gericht aan ${opsomming(aan.map(esc))}` : ""}</p>
      <div class="mstemming"><p class="mtelling">Antwoord</p><ul class="mstappen"><li><span class="datum">${fmtKort(v.datum)}</span> Mondeling beantwoord in het vragenuur</li></ul></div>
      ${mlinks(gh ? `${extLink(`https://gehoord.de/beraadslagingen/${gh}`, "Terugkijken op gehoord.de").replace("<a ", `<a class="knop" `)}${lees}` : lees, tk)}
    </div>`;
  }
  const VRAAG_DEF = {
    tab: "vragen", eenheid: "Vragen en antwoorden", knopLabel: "Vraag en antwoord",
    rijen: vraagRijen, datum: (r) => r.datum, sleutel: (r) => r.id,
    zoektekst: (r) => `${r.titel} ${r.zaak || ""} ${r.kamerstuk || ""} ${r.indieners.map((i) => `${i.naam} ${i.fractie || ""}`).join(" ")} ${r.verzoek ? `${r.id} ${r.verzoek.commissie} ${r.verzoek.gerichtAan.join(" ")} ` : ""}${r.ministeries.join(" ")} ${[r.vraag, ...r.antwoorden].filter(Boolean).map((x) => `${x.id} ${x.ondertekenaar || ""} ${x.onderwerp || ""}`).join(" ")} ${r.dossiers.map((d) => `${d.nummer} ${d.titel || ""}`).join(" ")}`,
    filters: {
      thema: themaFilter(themasVraag),
      soort: { label: "Soort", waarden: (r) => [vraagSoort(r)], orde: opVolgorde(["Kamervraag", "Schriftelijk overleg", "Feitelijke vragen", "Commissieverzoek"]), tekst: (v) => esc(v) },
      status: { label: "Status", waarden: (r) => [r.status], orde: opVolgorde(["Beantwoord", "Open", "Uitstel gemeld", "Termijn verstreken", GEEN_ANTWOORD]), tekst: (v) => statusPunt(v, VRAAG_STATUS[v]) },
      fractie: { label: "Gesteld door", waarden: (r) => (r.verzoek ? [`Commissie ${commissieKort(r.verzoek)}`] : r.verslag ? ["Kamercommissie"] : uniek(r.indieners.map((i) => fractie(i.fractie)).filter(Boolean))),
        orde: (vs) => [...vs].sort((a, b) => a.startsWith("Commissie ") - b.startsWith("Commissie ") || nlSort.compare(a, b)), tekst: (v) => esc(v) },
      ministerie: { label: "Gericht aan", waarden: (r) => (r.ministeries.length ? r.ministeries : [""]), orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Vragen over...", thCls: "ond", tdCls: "ond", cel: (r) => rijTitel(overKlein(r.titel)) },
      { filter: "soort", tdCls: "uitslag", cel: vraagSoort },
      { filter: "status", tdCls: "uitslag", cel: vraagStatus },
      { filter: "fractie", tdCls: "indiener", cel: vragenstellerKort },
      { filter: "ministerie", tdCls: "ministerie", cel: (r) => ministerieKort(r.ministeries) },
      themaKolom(themasVraag),
      { datum: true, kop: "Gesteld" },
    ],
    detail: (r) => {
      if (r.verzoek) return verzoekDetail(r.verzoek);
      if (r.verslag) return verslagDetail(r.verslag);
      const v = r.vraag;
      const door = r.indieners.map(naamFractie);
      const aan = v ? (v.ministeries || []).length ? v.ministeries : [v.ministerie].filter(Boolean) : [];
      if (r.mondeling) return mondelingDetail(r, door, aan);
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
    rijen: () => stukkenInSector().filter(isBrief),
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.onderwerp} ${x.titel} ${x.ondertekenaar || ""} ${x.ministerie || ""} ${x.kamerstuk || ""} ${x.id} ${(x.dossiers || []).map((d) => `${d.nummer} ${d.titel || ""}`).join(" ")} ${(x.bijlagen || []).map((b) => `${b.id} ${b.titel}`).join(" ")}`,
    filters: {
      thema: themaFilter((x) => S.TH.stuk(x)),
      ministerie: { label: "Ministerie", waarden: (x) => [x.ministerie || ""], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
      kamer: { label: "Kamer", waarden: (x) => [x.kamer || "Tweede Kamer"], orde: opVolgorde(["Tweede Kamer", "Eerste Kamer"]), tekst: (v) => esc(v) },
      rapport: { label: "Rapport?", waarden: (x) => [(x.bijlagen || []).some(metRapport) ? "ja" : "nee"], orde: opVolgorde(["ja", "nee"]), tekst: (v) => (v === "ja" ? "Bevat rapport" : "Zonder rapport") },
    },
    kolommen: [
      { titel: true, kop: "Kamerbrief over...", thCls: "ond", tdCls: "ond", cel: (x) => rijTitel(overKlein(x.onderwerp || x.titel)) },
      { filter: "ministerie", tdCls: "uitslag ministerie", cel: (x) => esc(x.ministerie || "Onbekend") },
      { filter: "kamer", tdCls: "uitslag", cel: (x) => esc(x.kamer || "Tweede Kamer") },
      { filter: "rapport", tdCls: "rapport", cel: (x) => ((x.bijlagen || []).some(metRapport) ? `${ico("vink")}<span class="sr-only">Bevat rapport</span>` : leegCel("Zonder rapport")) },
      themaKolom((x) => S.TH.stuk(x)),
      { kop: "Kamerstuk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (x) => esc(x.kamerstuk || ((x.dossiers || [])[0] || {}).nummer || "") },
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
  // Debatten (#debatten, sinds 12 dec 2026; plan nieuwe documentsoorten): gehouden debatten met de samenvatting, als die er is.
  // De volledige samenvatting blijft op de Agenda; hier de kern en de links. Verslagen en Handelingen komen later.
  const samenvattingVan = (a) => (S._samPerAct ||= window.MRThemas.samenvattingPerActiviteit(S.data.debatten)).get(a.Nummer);
  const commissieNaam = window.MRRegels.commissieNaam;
  // Soorten die geen debat zijn maar een gesprek of briefing: eigen pagina Gesprekken en briefings (#gesprekken)
  const GESPREK_SOORTEN = ["Rondetafelgesprek", "Technische briefing", "Hoorzitting", "Gesprek"];
  const SO_SOORT = "Schriftelijk overleg";
  // Debatten: gehouden debatten plus de verslagen van schriftelijk overleg (een stuk, in dezelfde vorm als een activiteit; r.so is het stuk)
  const debatRijen = () => [
    ...(S.data.activiteiten || []).filter((a) => window.MRThemas.isDebat(a) && !GESPREK_SOORTEN.includes(a.Soort) && a.Status === "Uitgevoerd" && a.Datum),
    ...(S.data.stukken || []).filter((x) => stukSoort(x) === SO_SOORT).map((x) => ({ so: x, Nummer: x.id, Datum: x.datum, Soort: SO_SOORT, Onderwerp: x.onderwerp || x.titel })),
  ];
  const gesprekRijen = () => (S.data.activiteiten || []).filter((a) => GESPREK_SOORTEN.includes(a.Soort) && a.Status === "Uitgevoerd" && a.Datum);
  const soortNaam = (a) => (a.so ? SO_SOORT : typeNaam(a.Soort));
  const commNaam = (a) => (a.so ? a.so.commissie || a.so.ministerie || "Kamercommissie" : commissieNaam(a));
  const themasDebat = (a) => (a.so ? S.TH.stuk(a.so) : S.TH.act(a));
  // Officieel verslag van een commissiedebat, wetgevingsoverleg of notaoverleg (data/tk/verslagen.json)
  const verslagBij = (a) => (S._verslagPerAct ||= new Map((S.data.verslagen || []).map((v) => [v.activiteit, v]))).get(a.Nummer);
  function debatDetail(a, extra = "", gesprek = false) {
    const d = samenvattingVan(a), gehoord = (S.data.gehoord[a.Nummer] || []), v = verslagBij(a);
    return `<div class="mdetail">
      <p>${esc(soortNaam(a))} · ${fmtKort(a.Datum)}${commNaam(a) ? ` · ${esc(commNaam(a))}` : ""}</p>
      ${d ? `<p>${esc(d.gist)}</p>` : gesprek ? "" : `<p class="muted">Nog niet samengevat.</p>`}
      ${v ? `<div class="mstemming"><p class="mtelling">Verslag</p><ul class="mstappen"><li><span class="datum">${fmtKort(v.datum)}</span> Gepubliceerd · ${docRegel({ ...v, titel: v.onderwerp }, "verslag")}</li></ul></div>` : ""}
      ${extra}
      ${mlinks(`<a class="knop" href="#agenda/a-${esc(a.Nummer)}">${d ? "Lees de samenvatting" : "Bekijk op de Agenda"}</a>`,
        [...(d?.bron ? [extLink(d.bron, "Transcript op gehoord.de")] : gehoord.map((g, i) => extLink(`https://gehoord.de/beraadslagingen/${g}`, `Transcript op gehoord.de${gehoord.length > 1 ? `, deel ${i + 1}` : ""}`))),
          extLink(a.tkLink, "Bekijk op tweedekamer.nl")].join(""))}
    </div>`;
  }
  const DEBAT_DEF = {
    tab: "debatten", eenheid: "debatten", knopLabel: "Details",
    rijen: debatRijen,
    datum: (a) => a.Datum, sleutel: (a) => a.Nummer,
    zoektekst: (a) => `${a.Onderwerp} ${soortNaam(a)} ${a.Voortouwnaam || ""} ${a.so?.ministerie || ""} ${a.Nummer} ${(a.bewindspersonen || []).map((b) => b.naam || b).join(" ")} ${samenvattingVan(a)?.gist || ""}`,
    filters: {
      thema: themaFilter(themasDebat),
      soort: { label: "Soort", waarden: (a) => [soortNaam(a)], orde: opVolgorde([]), tekst: (v) => esc(v) },
      commissie: { label: "Commissie", waarden: (a) => [commNaam(a)], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
      samenvatting: { label: "Samenvatting", waarden: (a) => [samenvattingVan(a) ? "ja" : "nee"], orde: opVolgorde(["ja", "nee"]), tekst: (v) => (v === "ja" ? "Samengevat" : "Niet samengevat") },
      verslag: { label: "Verslag", waarden: (a) => [verslagBij(a) ? "ja" : "nee"], orde: opVolgorde(["ja", "nee"]), tekst: (v) => (v === "ja" ? "Met verslag" : "Zonder verslag") },
    },
    kolommen: [
      { titel: true, kop: "Debat over...", thCls: "ond", tdCls: "ond", cel: (a) => rijTitel(overKlein(a.Onderwerp || soortNaam(a))) },
      { filter: "soort", tdCls: "uitslag", cel: (a) => esc(soortNaam(a)) },
      { filter: "commissie", tdCls: "uitslag ministerie", cel: (a) => esc(commNaam(a) || "Onbekend") },
      { filter: "samenvatting", tdCls: "rapport", cel: (a) => (samenvattingVan(a) ? `${ico("vink")}<span class="sr-only">Samengevat</span>` : leegCel("Niet samengevat")) },
      themaKolom(themasDebat),
      { datum: true, kop: "Datum" },
    ],
    detail: (a) => (a.so ? verslagDetail(a.so) : debatDetail(a)),
  };
  // Gesprekken en briefings (#gesprekken, sinds 12 dec 2026): rondetafelgesprekken, hoorzittingen en briefings, met de position papers erbij
  const ppBij = (a) => (S.data.positionpapers || []).filter((x) => x.activiteit === a.Nummer);
  const GESPREK_DEF = {
    ...DEBAT_DEF, tab: "gesprekken", eenheid: "gesprekken en briefings", rijen: gesprekRijen,
    filters: Object.fromEntries(Object.entries(DEBAT_DEF.filters).filter(([k]) => k !== "samenvatting")),
    kolommen: DEBAT_DEF.kolommen.filter((k) => k.filter !== "samenvatting").map((k) => (k.titel ? { ...k, kop: "Gesprek over..." } : k)),
    detail: (a) => {
      const pp = ppBij(a);
      return debatDetail(a, pp.length ? `<div class="mstemming"><p class="mtelling">Position papers</p><ul class="mstappen">${pp.map((x) => `<li><a href="#positionpapers?open=${encodeURIComponent(x.id)}">${esc(x.organisatie || x.persoon || x.onderwerp)}</a></li>`).join("")}</ul></div>` : "", true);
    },
  };
  // Position papers (#positionpapers, sinds 12 dec 2026; menu Inbreng): inbreng van organisaties bij gevolgde rondetafelgesprekken,
  // hoorzittingen en briefings (data/tk/positionpapers.json). Thema en commissie komen van het gesprek.
  const ppGesprek = (x) => (S._actPerNr ||= new Map((S.data.activiteiten || []).map((a) => [a.Nummer, a]))).get(x.activiteit) || {};
  const PP_DEF = {
    tab: "positionpapers", eenheid: "position papers", knopLabel: "Details",
    rijen: () => S.data.positionpapers || [],
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.organisatie || ""} ${x.persoon || ""} ${x.onderwerp} ${ppGesprek(x).Onderwerp || ""} ${x.id}`,
    filters: {
      thema: themaFilter((x) => S.TH.act(ppGesprek(x))),
      gesprek: { label: "Gesprek", waarden: (x) => [ppGesprek(x).Onderwerp || ""], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
      commissie: { label: "Commissie", waarden: (x) => [commissieNaam(ppGesprek(x))], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Position paper van...", thCls: "ond", tdCls: "ond", cel: (x) => rijTitel(x.organisatie || x.persoon) },
      { filter: "gesprek", tdCls: "uitslag", cel: (x) => esc(ppGesprek(x).Onderwerp || "") },
      { filter: "commissie", tdCls: "uitslag ministerie", cel: (x) => esc(commissieNaam(ppGesprek(x))) },
      themaKolom((x) => S.TH.act(ppGesprek(x))),
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => {
      const a = ppGesprek(x);
      return `<div class="mdetail">
        <p>Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.organisatie && x.persoon ? ` · ingediend door ${esc(x.persoon)}` : !x.organisatie ? " · op persoonlijke titel" : ""}</p>
        <p>${esc(x.onderwerp)}</p>
        ${a.Nummer ? `<div class="mstemming"><p class="mtelling">Bij</p><ul class="mstappen"><li><span class="datum">${fmtKort(a.Datum)}</span> <a href="#agenda/a-${esc(a.Nummer)}">${esc(typeNaam(a.Soort))}: ${esc(a.Onderwerp)}</a></li></ul></div>` : ""}
        ${mlinks(docKnop({ ...x, titel: x.onderwerp }, "Lees het position paper", ""), extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>`;
    },
  };
  function positionpapersPagina() {
    return kolomPagina("positionpapers", PP_DEF, "Position papers", "Inbreng van organisaties en deskundigen bij rondetafelgesprekken, hoorzittingen en briefings van de gevolgde commissies.", "Zoek op organisatie of gesprek");
  }
  // AMvB's (#amvbs, sinds 12 dec 2026; deur Wetgeving): vastgestelde AMvB's uit het Staatsblad (data/tk/amvbs.json) en
  // ontwerpen die het kabinet in voorhang naar de Kamer stuurt (Kamerbrieven; sinds 13 dec 2026). Bij een voorhang kan de Kamer meestal vier weken reageren.
  const VOORHANG = /voorhang|ontwerp[- ]?besluit|ontwerp-amvb|ontwerpregeling/i, GEEN_VOORHANG = /kennisgeving overslaan|verslag van/i, VOORHANG_DAGEN = 28;
  const { plusDagen } = window.MRRegels;
  // een brief telt één keer per onderwerp en dag (dezelfde brief staat soms onder twee Kamerstukken)
  const voorhangRijen = () => {
    const gezien = new Set();
    return (S.data.stukken || []).filter((x) => {
      const t = `${x.onderwerp || ""} ${x.titel || ""}`, k = `${x.onderwerp}|${x.datum}`;
      if (x.soort !== "Brief regering" || !VOORHANG.test(t) || GEEN_VOORHANG.test(t) || gezien.has(k)) return false;
      gezien.add(k); return true;
    }).map((x) => ({ ...x, voorhang: true, onderwerp: (x.onderwerp || x.titel).replace(/^Voorhang\s+/i, "").replace(/^./, (c) => c.toUpperCase()) }));
  };
  const amvbFase = (x) => (!x.voorhang ? "Vastgesteld" : plusDagen(x.datum, VOORHANG_DAGEN) >= VANDAAG ? "In voorhang" : "Voorhang voorbij");
  const AMVB_DEF = {
    tab: "amvbs", eenheid: "AMvB's", knopLabel: "Details",
    rijen: () => [...voorhangRijen(), ...(S.data.amvbs || [])],
    datum: (x) => x.datum, sleutel: (x) => (x.voorhang ? `v-${x.id}` : x.id),
    zoektekst: (x) => `${x.titel || ""} ${x.onderwerp || ""} ${x.besluit || ""} ${x.id}`,
    filters: {
      thema: themaFilter((x) => S.TH.stuk(x)),
      fase: { label: "Fase", waarden: (x) => [amvbFase(x)], orde: opVolgorde(["In voorhang", "Voorhang voorbij", "Vastgesteld"]), tekst: (v) => esc(v) },
    },
    kolommen: [
      { titel: true, kop: "Besluit over...", thCls: "ond", tdCls: "ond", cel: (x) => rijTitel(x.onderwerp) },
      { filter: "fase", tdCls: "uitslag", cel: (x) => esc(amvbFase(x)) },
      themaKolom((x) => S.TH.stuk(x)),
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => x.voorhang ? `<div class="mdetail">
        <p>Brief regering · ${fmtKort(x.datum)}</p>
        <p>Bij een voorhang kan de Kamer meestal vier weken reageren voordat het kabinet het besluit vaststelt: tot rond ${fmtKort(plusDagen(x.datum, VOORHANG_DAGEN))}.</p>
        ${mlinks(docKnop({ ...x, titel: x.onderwerp }, "Lees de brief", ""), extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>` : `<div class="mdetail">
        <p>Staatsblad <span class="mono">${esc(x.id)}</span> · gepubliceerd ${fmtKort(x.datum)}</p>
        <p>${esc(x.titel)}</p>
        ${mlinks("", x.link ? extLink(x.link, "Bekijk op officielebekendmakingen.nl") : "")}
      </div>`,
  };
  function amvbsPagina() {
    return kolomPagina("amvbs", AMVB_DEF, "AMvB's", "Algemene maatregelen van bestuur over milieu, klimaat, energie, water, natuur en leefomgeving: ontwerpen in voorhang bij de Kamer en vastgestelde besluiten uit het Staatsblad.", "Zoek op onderwerp of besluit");
  }
  // Petities (#petities, sinds 12 dec 2026; deur Inbreng van buiten): petities die aan een commissie zijn aangeboden (data/tk/petities.json).
  const petitieCommissie = (x) => commissieNaam({ Voortouwnaam: x.commissie, Voortouwafkorting: x.commissie ? "-" : null });
  const PETITIE_DEF = {
    tab: "petities", eenheid: "petities", knopLabel: "Details",
    rijen: () => S.data.petities || [],
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.titel} ${x.organisatie || ""} ${x.onderwerp} ${x.id}`,
    filters: {
      thema: themaFilter((x) => S.TH.stuk(x)),
      commissie: { label: "Commissie", waarden: (x) => [petitieCommissie(x)], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Petitie...", thCls: "ond", tdCls: "ond", cel: (x) => rijTitel(x.titel) },
      { kop: "Aangeboden door", tdCls: "indiener", cel: (x) => (x.organisatie ? esc(x.organisatie) : leegCel("Onbekend")) },
      { filter: "commissie", tdCls: "uitslag ministerie", cel: (x) => esc(petitieCommissie(x)) },
      themaKolom((x) => S.TH.stuk(x)),
      { datum: true, kop: "Aangeboden" },
    ],
    detail: (x) => `<div class="mdetail">
        <p>Petitie-aanbieding · ${fmtKort(x.datum)}${x.commissie ? ` · ${esc(x.commissie)}` : ""}</p>
        <p>${esc(x.onderwerp)}</p>
        ${mlinks("", extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>`,
  };
  function petitiesPagina() {
    return kolomPagina("petities", PETITIE_DEF, "Petities", "Petities die organisaties en burgers aan een commissie van de Tweede Kamer aanbieden.", "Zoek op petitie of organisatie");
  }
  // Initiatiefnota's (#initiatiefnotas, sinds 12 dec 2026; menu Brieven en plannen): voorstellen van Kamerleden voor beleid,
  // besproken in een notaoverleg (data/tk/initiatiefnotas.json). Het bestand ontbreekt zolang er geen over onze onderwerpen zijn.
  const INITIATIEFNOTA_DEF = {
    tab: "initiatiefnotas", eenheid: "initiatiefnota's", knopLabel: "Details",
    rijen: () => S.data.initiatiefnotas || [],
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.onderwerp} ${x.kamerstuk || ""} ${x.id} ${x.indieners.map((i) => `${i.naam} ${i.fractie || ""}`).join(" ")}`,
    filters: {
      thema: themaFilter((x) => S.TH.stuk(x)),
      fractie: fractieFilter("Ingediend door", (x) => x.indieners),
    },
    kolommen: [
      { titel: true, kop: "Initiatiefnota over...", thCls: "ond", tdCls: "ond", cel: (x) => rijTitel(overKlein(x.onderwerp.replace(/^initiatiefnota\b.*? over /i, ""))) },
      { filter: "fractie", tdCls: "indiener", cel: (x) => indienerKort(x) || leegCel("Indiener onbekend") },
      themaKolom((x) => S.TH.stuk(x)),
      { kop: "Kamerstuk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (x) => esc(x.kamerstuk || "") },
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => {
      const acts = x.activiteiten.map((n) => (S._actPerNr ||= new Map((S.data.activiteiten || []).map((a) => [a.Nummer, a]))).get(n)).filter(Boolean);
      return `<div class="mdetail">
        <p>Zaak <span class="mono">${esc(x.id)}</span> · ingediend ${fmtKort(x.datum)}${x.indieners.length ? ` door ${x.indieners.map(naamFractie).join(", ")}` : ""}</p>
        ${x.kamerstuk ? `<div class="mstemming"><p class="mtelling">Kamerstuk</p><ul class="mstappen"><li><span class="mono">${esc(x.kamerstuk)}</span> ${esc(((x.dossiers || [])[0] || {}).titel || "")}</li></ul></div>` : ""}
        ${acts.length ? `<div class="mstemming"><p class="mtelling">Behandeling</p><ul class="mstappen">${acts.map((a) => `<li><span class="datum">${fmtKort(a.Datum)}</span> <a href="#agenda/a-${esc(a.Nummer)}">${esc(typeNaam(a.Soort))}: ${esc(a.Onderwerp)}</a></li>`).join("")}</ul></div>` : ""}
        ${mlinks(x.document ? docKnop({ ...x.document, titel: x.onderwerp }, "Lees de initiatiefnota", "") : "", extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>`;
    },
  };
  function initiatiefnotasPagina() {
    return kolomPagina("initiatiefnotas", INITIATIEFNOTA_DEF, "Initiatiefnota's", "Initiatiefnota's: voorstellen voor beleid van Kamerleden, besproken in een notaoverleg.", "Zoek op onderwerp of Kamerlid");
  }
  // De vier soorten vragen hebben sinds 12 dec 2026 elk een eigen pagina (Tobias): één tabeldefinitie (VRAAG_DEF), per pagina alleen die soort.
  // Kamervragen en Commissieverzoeken staan in het menu onder "Vragen en verzoeken", Feitelijke vragen ook; Schriftelijk overleg is een soort op Debatten.
  const FV_SOORT = "Feitelijke vragen";
  const VRAAG_PAGINAS = {
    vragen: { soorten: ["Kamervraag"], titel: "Kamervragen", eenheid: "Kamervragen", hint: "Zoek op onderwerp, Kamerlid of ministerie",
      voet: `Schriftelijke en mondelinge vragen van Kamerleden met het antwoord van het kabinet in dezelfde rij. Mondelinge vragen worden dezelfde dag in het vragenuur beantwoord; voor schriftelijke vragen heeft het kabinet ${ANTWOORD_TERMIJN} dagen.` },
    // Commissieverzoeken en feitelijke vragen staan sinds 13 dec 2026 op één pagina, met Vorm als filter (Tobias)
    verzoeken: { soorten: ["Commissieverzoek", FV_SOORT], titel: "Commissievragen", eenheid: "vragen en verzoeken", hint: "Zoek op onderwerp, commissie of ministerie",
      voet: "Verzoeken van Kamercommissies aan bewindspersonen en lijsten met feitelijke vragen van een commissie, elk met de reactie of de antwoorden van het kabinet in dezelfde rij." },
  };
  const VRAAG_PAGINA_VAN = { [SO_SOORT]: "debatten", ...Object.fromEntries(Object.entries(VRAAG_PAGINAS).flatMap(([tab, p]) => p.soorten.map((s) => [s, tab]))) };
  const _vraagDefs = {};
  const vraagDef = (tab) => (_vraagDefs[tab] ||= (() => {
    const p = VRAAG_PAGINAS[tab], { soort, ...filters } = VRAAG_DEF.filters;
    const kolommen = VRAAG_DEF.kolommen.filter((k) => k.filter !== "soort");
    // Vorm direct na de titel: op Kamervragen schriftelijk of mondeling (vragenuur), op Commissievragen de soort
    const vorm = tab === "vragen" ? (r) => (r.mondeling ? "Mondeling" : "Schriftelijk") : vraagSoort;
    filters.vorm = { label: "Vorm", waarden: (r) => [vorm(r)], orde: opVolgorde(tab === "vragen" ? ["Schriftelijk", "Mondeling"] : p.soorten), tekst: (v) => esc(v) };
    kolommen.splice(1, 0, { filter: "vorm", tdCls: "uitslag", cel: vorm });
    return { ...VRAAG_DEF, tab, eenheid: p.eenheid, filters, kolommen,
      rijen: () => vraagRijen().filter((r) => p.soorten.includes(vraagSoort(r))) };
  })());
  // een rij openen op de verkeerde vragenpagina (oude links #vragen?open=…, ?soort=…): naar de pagina van die soort
  function vraagPaginaVoor(tab) {
    const q = hashQuery(), open = (q.open || [])[0], soort = (q.soort || [])[0];
    if (soort && VRAAG_PAGINA_VAN[soort]) return VRAAG_PAGINA_VAN[soort];
    const r = open && vraagRijen().find((x) => x.id === open);
    return r ? VRAAG_PAGINA_VAN[vraagSoort(r)] : tab === "feitelijk" ? "verzoeken" : tab;
  }
  function debattenPagina() {
    return kolomPagina("debatten", DEBAT_DEF, "Debatten", "Gehouden debatten en schriftelijk overleg van de gevolgde commissies, met de samenvatting als die er is.", "Zoek op onderwerp, commissie of bewindspersoon");
  }
  function gesprekkenPagina() {
    return kolomPagina("gesprekken", GESPREK_DEF, "Gesprekken en briefings", "Rondetafelgesprekken, hoorzittingen, technische briefings en gesprekken van de gevolgde commissies.", "Zoek op onderwerp of commissie");
  }
  function vragenBrieven() {
    const tab = location.hash.slice(1).split(/[/?]/)[0];
    if (tab === "brieven") return kolomPagina("brieven", BRIEF_DEF, "Kamerbrieven",
      "Kamerbrieven van ministeries over milieu, klimaat, energie, water, natuur en leefomgeving.", "Zoek op onderwerp of Kamerstuk");
    const p = VRAAG_PAGINAS[tab];
    return kolomPagina(tab, vraagDef(tab), p.titel, p.voet, p.hint);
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
      { titel: true, kop: groep === "rapporten" ? "Rapport" : "Document", thCls: "ond", tdCls: "ond", cel: (d) => rijTitel(d.titel) },
      ...(groep ? [] : [{ filter: "groep", tdCls: "uitslag", cel: (d) => esc(groepLabel.get(d.groep) || "") }]),
      ...(groep === "rapporten" ? [] : [{ filter: "soort", tdCls: "uitslag", cel: (d) => esc(d.soort || "Document") }]),
      ...(groep === "begroting" ? [{ filter: "hoofdstuk", tdCls: "kamerstuk mono", cel: (d) => (d.hoofdstuk ? `<span title="${esc(K.hoofdstukNaam.get(d.hoofdstuk) || "")}">${esc(d.hoofdstuk)}</span>` : leegCel("Rijksbreed")) }] : []),
      { filter: "uitgever", tdCls: "ministerie", cel: (d) => (d.uitgever ? esc(d.uitgever) : leegCel("Onbekend")) },
      themaKolom(themasKd),
      ...(groep === "rapporten" ? [] : [{ kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (d) => (d.kenmerk ? `<span title="${esc(d.kenmerk)}">${esc(kdKenmerk(d.kenmerk))}</span>` : leegCel("Geen kenmerk")) }]),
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
