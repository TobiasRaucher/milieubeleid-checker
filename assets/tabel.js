/* MilieuRadar: het tabelpatroon van de lijstpagina's (agent_docs/paginas/tabellen.md) en de werkbalk met zoekveld en filters, ook op Agenda.
   Een pagina is een definitie: { tab, titel, voet, hint, rijen(), filters, kolommen, datum, sleutel, zoektekst, detail, knopLabel, eenheid };
   tab is het adres, titel, voet en hint zijn de paginatitel, de regel onder de tabel en waar het zoekveld op zoekt, detail geeft de inhoud van de uitgeklapte rij.
   tabelPagina(def, ...) geeft { html, bind } voor de router in app.js. Filters en zoekterm staan in de URL. Laadt na kern.js en document.js. */
(function () {
  "use strict";
  const { S, $, esc, nl, hoofd, ico, uniek, VANDAAG, fmtKort, fmtDatum, grensIndex, GRENS_LABEL, tagChip, tagChips, gaatOverHtml, detailKader, metDeel, lijstKnoppen, download, zoekInvoer, focusZoek } = window.MRKern;
  const { bindVolledig, volledigBlok, vulTeksten } = window.MRDocument;
  const { fractie, bevatWoorden } = window.MRTags;
  const { plusDagen, leesDatum, inPeriode } = window.MRRegels;
  const nlSort = new Intl.Collator("nl", { sensitivity: "base" });
  // vaste volgorde in een filtermenu; onbekende waarden achteraan
  const opVolgorde = (vast) => (vs) => [...vast.filter((v) => vs.has(v)), ...[...vs].filter((v) => !vast.includes(v)).sort(nlSort.compare)];
  const leegCel = (t) => `<span class="leeg" title="${esc(t)}"><span aria-hidden="true">–</span><span class="sr-only">${esc(t)}</span></span>`;
  // titel van een rij (altijd met een hoofdletter): tekst; een klik erop klapt de rij uit, de bron staat als knop of link in de details (Tobias, 23 nov 2026)
  const rijTitel = (t) => `<span class="ltitel">${esc(hoofd(t))}</span>`;
  const statusPunt = (woord, cls) => `<span class="status ${cls}"><span class="dot" aria-hidden="true"></span>${esc(woord)}</span>`;
  // ?k=a,b: elke waarde apart gecodeerd, dus een komma in een waarde ("Landbouw, Visserij, ...") blijft heel
  function hashQuery() {
    const uit = {};
    for (const deel of (location.hash.split("?")[1] || "").split("&")) {
      if (!deel) continue;
      const i = deel.indexOf("="), dec = (v) => { try { return decodeURIComponent(v.replace(/\+/g, " ")); } catch (e) { return v; } };
      uit[dec(i < 0 ? deel : deel.slice(0, i))] = i < 0 ? [] : deel.slice(i + 1).split(",").filter(Boolean).map(dec);
    }
    return uit;
  }
  // in een rij één onderwerp plus "+n" (Tobias, 2 dec 2026: rijen even hoog); met de muis op de cel (of focus op de uitklapknop) staan ze er allemaal
  const tagCel = (ids) => {
    if (ids.length <= 1) return tagChips(ids);
    const rest = ids.slice(1);
    return `<span class="tchips"><span class="tchip-rij">${tagChip(ids[0])}<span class="tplus" aria-hidden="true">+${rest.length}</span></span></span><span class="sr-only">, ${rest.map((id) => esc(S.T.naam(id))).join(", ")}</span><span class="talle" aria-hidden="true">${ids.map((id) => tagChip(id, ' tabindex="-1"')).join("")}</span>`;
  };
  // van(rij, TH): de tags van een rij; de kolom toont S.TH, het filter kiest op S.TH.alle (ook de thema's, voor links als #agenda?onderwerp=<thema>)
  const tagKolom = (van) => ({ filter: "onderwerp", tdCls: "tags hide-sm", cel: (z) => { const l = van(z, S.TH); return l.length ? tagCel(l) : leegCel("Geen onderwerp"); } });
  // het menu toont elk thema als keuze (het hele thema; Tobias, 17 dec 2026) met zijn tags ingesprongen eronder; een thema met één tag
  // toont alleen het thema, tenzij die tag gekozen is (gekozen = aangevinkt of in het adres)
  const onderwerpFilter = (tagsVan, alleVan) => ({ label: "Onderwerp", tags: tagsVan, csv: (z) => tagsVan(z).map((id) => S.T.naam(id)).join(", "), waarden: (z) => (tagsVan(z).length ? alleVan(z) : [...alleVan(z), ""]),
    orde: (vs, tel, gekozen = []) => [...MRTags.THEMAS.map((t) => t.slug), ...S.T.lijst.map((t) => t.slug), ""].filter((v) => vs.has(v) && (!v || isThema(v) || gekozen.includes(v) || S.T.lijst.filter((t) => t.thema === S.T.thema(v).thema).length > 1)).sort((a, b) => plek(a) - plek(b)),
    tekst: (v) => esc(v ? S.T.naam(v) : "Geen onderwerp"), groep: (v) => (v ? S.T.naam(S.T.thema(v)?.thema) : "Overig"), kop: (v) => !!v && isThema(v) });
  const isThema = (v) => S.T.thema(v)?.thema === v;
  // volgorde van het menu: per thema, het thema zelf voorop, dan zijn tags; "Geen onderwerp" onderaan
  const plek = (v) => { if (!v) return 1e4; const t = S.T.thema(v); return S.T.thema(t.thema).volgorde * 100 + (isThema(v) ? 0 : 1 + t.volgorde); };
  const tagFilter = (van) => onderwerpFilter((z) => van(z, S.TH), (z) => van(z, S.TH.alle));

  const datumKolom = (def) => def.kolommen?.find((c) => c.datum);
  function tabelStaat(def) {
    const q = hashQuery();
    const st = { q: (q.q || []).join(","), richting: (q.volgorde || [])[0] === "oud" ? "asc" : "desc", open: q.open || [] };
    // van en tot: de periode uit het menu van Datum, als JJJJ-MM-DD of leeg
    for (const k of ["van", "tot"]) st[k] = datumKolom(def) ? leesDatum((q[k] || [])[0] || "") : "";
    for (const k of Object.keys(def.filters)) st[k] = q[k] || [];
    st.sorteer = def.kolommen?.find((c) => c.waarde && c.sorteer === (q.volgorde || [])[0])?.sorteer || "";
    return st;
  }
  function tabelQuery(def, st, alleen) {
    const p = [];
    for (const k of Object.keys(def.filters)) if (st[k].length && (!alleen || alleen.includes(k))) p.push(`${k}=${st[k].map(encodeURIComponent).join(",")}`);
    if (st.q.trim()) p.push(`q=${encodeURIComponent(st.q.trim())}`);
    for (const k of ["van", "tot"]) if (st[k]) p.push(`${k}=${st[k]}`);
    if (st.richting === "asc") p.push("volgorde=oud");
    if (!alleen && st.sorteer) p.push(`volgorde=${st.sorteer}`);
    // opengeklapte rijen staan in het adres, zodat een link naar een motie of brief opengeklapt opent (niet in de schakelaarlinks)
    if (!alleen && st.open?.length) p.push(`open=${st.open.map(encodeURIComponent).join(",")}`);
    return p.length ? "?" + p.join("&") : "";
  }
  // past een rij bij de gekozen filters (binnen een filter "of", tussen filters "en"); behalve: dat filter telt niet mee
  const pastFilters = (filters, st, rij, behalve) => Object.entries(filters).every(([k, f]) => k === behalve || !st[k].length || f.waarden(rij).some((v) => st[k].includes(v)));
  function tabelPast(def, st, z, behalve) {
    if (st.q.trim() && !bevatWoorden(def.zoektekst(z), st.q)) return false;
    // verborgen: { filter, waarde }: zulke rijen alleen tonen als dat filter een keuze heeft (vervangen amendementen)
    const v = def.verborgen;
    if (v && behalve !== v.filter && !(st[v.filter] || []).length && def.filters[v.filter].waarden(z).includes(v.waarde)) return false;
    if (behalve !== "datum" && (st.van || st.tot) && !inPeriode(def.datum(z), st.van, st.tot)) return false;
    return pastFilters(def.filters, st, z, behalve);
  }

  /* ---------- Werkbalk: zoekveld en filters boven elke lijst (tabellen en Agenda) ---------- */
  // Het zoekveld filtert deze lijst; elk filter is een menu met vinkjes en per waarde het aantal rijen onder de andere
  // filters (waarden op nul blijven staan, stil). Actieve filters staan eronder als chips met "Alles wissen".
  // Filters: { k: { label, waarden(rij), orde(set, tel), tekst(v) } }. tekst geeft html.
  // Eén rij op elke pagina (Tobias, 18 nov 2026): links de schakelaar (links), rechts de filters en helemaal rechts het zoekveld.
  // tabelpagina's (metFacetten false): de filters staan in de kolomkoppen (tabelKoppen(); Tobias, 23 nov 2026)
  const werkbalk = (hint, q, links = "", metFacetten = true, bestand = "Download CSV") => `<div class="werkbalk">${links}${metFacetten ? `<div class="facetten" id="wfacetten"></div>` : ""}${zoekInvoer("wq", hint, q)}${lijstKnoppen(bestand)}</div>
      <div class="actieve-filters" id="wactief" hidden></div><p class="sr-only" id="wstatus" role="status"></p>`;
  // met een zoekterm verder in de hele site (die zoekt ook in de volledige teksten en op typefouten)
  const zoekVerder = (q) => (q.trim() ? ` <a class="linkknop" href="#zoeken?q=${encodeURIComponent(q.trim())}">Zoek "${esc(q.trim())}" in heel milieuradar</a>` : "");
  // niets gevonden: waardoor (het woord, de filters of allebei), met voor elk een knop die het wist (data-wisniets). wat: "Geen moties"
  const nietsGevonden = (wat, def, st) => {
    const q = st.q.trim(), gefilterd = tabelGefilterd(def, { ...st, q: "" });
    return `${wat} met ${[q && `"${esc(q)}"`, gefilterd && "deze filters"].filter(Boolean).join(" en ")}.${q ? ` <button type="button" class="chip" data-wisniets="q">${ico("x")}Zoekwoord wissen</button>` : ""}${gefilterd ? ` <button type="button" class="chip" data-wisniets="filters">${ico("x")}Filters wissen</button>` : ""}${zoekVerder(q)}`;
  };
  const telResultaten = (n) => (n ? `${nl(n)} ${n === 1 ? "resultaat" : "resultaten"}` : "Geen resultaten");
  // statusmelding voor schermlezers na zoeken of filteren (WCAG 4.1.3); de eerste tekening van de pagina meldt niets
  let _meldTimer = null;
  function meldAantal(n) {
    const el = $("#wstatus");
    if (!el) return;
    if (!el.dataset.klaar) { el.dataset.klaar = "1"; return; }
    clearTimeout(_meldTimer);
    _meldTimer = setTimeout(() => { el.textContent = telResultaten(n); }, 400);
  }
  // het zoekveld boven een lijst die geen tabel is (Net binnen, Tijdlijn, Onderwerpen, een wetsvoorstel; Tobias, 27 dec 2026): de zoekterm staat als q in het adres
  const zoekTerm = () => (hashQuery().q || []).join(",").trim();
  // ervoor staat bij een zoekterm het aantal, met de weg naar de hele site
  const lijstZoek = (hint = "Zoek in deze lijst", tekst) => `<p class="small muted zoektel"><span id="wstatus" role="status"></span><span id="wverder"></span></p>${zoekInvoer("wq", hint, zoekTerm(), tekst)}`;
  // teken(q) tekent de lijst en geeft het aantal regels terug
  function bindLijstZoek(teken) {
    const zoek = (q) => {
      const n = teken(q);
      $("#wstatus").textContent = q ? telResultaten(n) : "";
      $("#wverder").innerHTML = n ? zoekVerder(q) : "";
    };
    if (zoekTerm()) zoek(zoekTerm());
    $("#wq").addEventListener("input", (e) => {
      const q = e.target.value.trim(), [pad, vraag = ""] = location.hash.split("?");
      const v = [...vraag.split("&").filter((x) => x && !x.startsWith("q=")), ...(q ? [`q=${encodeURIComponent(q)}`] : [])].join("&");
      history.replaceState(null, "", `${pad || "#overzicht"}${v ? "?" + v : ""}`);
      zoek(q);
    });
  }
  const periodeTekst = ({ van, tot }) => (van && tot ? `${fmtKort(van)} t/m ${fmtKort(tot)}` : van ? `Vanaf ${fmtKort(van)}` : tot ? `Tot en met ${fmtKort(tot)}` : "");
  // w: { filters, st, rijen, past(rij, behalve), zoek(q), zet(k, waarden), wis() }
  function tekenWerkbalk(w) {
    const fe = $("#wfacetten") || $("#mkop"), ae = $("#wactief");
    if (!fe) return;
    const open = fe.querySelector("details[open]")?.dataset.f || "";
    const focusId = fe.contains(document.activeElement) ? document.activeElement.id : "";
    const facet = ([k, f]) => {
      const tel = new Map();
      for (const r of w.rijen) { const p = w.past(r, k); for (const v of f.waarden(r)) tel.set(v, (tel.get(v) || 0) + (p ? 1 : 0)); }
      for (const v of w.st[k]) if (!tel.has(v)) tel.set(v, 0);
      const n = w.st[k].length;
      return `<details class="facet${open === k ? " al-open" : ""}" data-f="${k}"${open === k ? " open" : ""}>
        <summary>${esc(f.label)}${n ? ` <span class="facet-n">${n}</span>` : ""}</summary>
        <div class="facet-menu" role="group" aria-label="${esc(f.label)}">${f.orde(new Set(tel.keys()), tel, w.st[k]).map((v, i, l) =>
          `${f.groep && f.groep(v) && (!i || f.groep(l[i - 1]) !== f.groep(v)) && !f.kop?.(v) ? `<p class="tab-groepkop">${esc(f.groep(v))}</p>` : ""}<label class="${[tel.get(v) ? "" : "nul", f.kop ? (f.kop(v) ? "kop" : v ? "sub" : "") : ""].filter(Boolean).join(" ")}"><input type="checkbox" id="wf-${k}-${i}" data-f="${k}" value="${esc(v)}"${w.st[k].includes(v) ? " checked" : ""}><span>${f.tekst(v)}</span><span class="n">${nl(tel.get(v) || 0)}</span></label>`).join("") || `<div class="muted small">Geen waarden</div>`}</div></details>`;
    };
    // werkbalk (Agenda): alle filters naast elkaar; tabel: elk filter in de kop van zijn kolom
    if (fe.id === "wfacetten") fe.innerHTML = Object.entries(w.filters).map(facet).join("");
    else for (const e of Object.entries(w.filters)) { const th = fe.querySelector(`th[data-f="${e[0]}"]`); if (th) th.innerHTML = facet(e); }
    const chips = Object.entries(w.filters).flatMap(([k, f]) => w.st[k].map((v) =>
      `<button type="button" class="chip actief" data-rm="${k}" data-v="${esc(v)}" aria-label="Filter ${f.tekst(v).replace(/<[^>]+>/g, "")} wissen">${f.tekst(v)}${ico("x")}</button>`));
    const periode = periodeTekst(w.st);
    if (periode) chips.push(`<button type="button" class="chip actief" data-wisperiode aria-label="Periode ${periode} wissen">${periode}${ico("x")}</button>`);
    ae.innerHTML = chips.length ? `${chips.join("")}<button type="button" class="knop licht" data-wis>${ico("x")}Alles wissen</button>` : "";
    ae.hidden = !chips.length;
    // een menu dat open bleef bij opnieuw tekenen komt niet opnieuw binnen; daarna mag het weer vervagen bij sluiten
    menuKant(fe);
    const ao = fe.querySelector(".al-open");
    if (ao) requestAnimationFrame(() => requestAnimationFrame(() => ao.classList.remove("al-open")));
    if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus({ preventScroll: true });
  }
  // een filtermenu dat rechts buiten het venster valt, opent naar links; anders kan de pagina opzij schuiven
  function menuKant(fe) {
    fe.querySelectorAll("details[open] > .facet-menu").forEach((m) => m.classList.toggle("rechts", m.parentElement.getBoundingClientRect().left + m.offsetWidth > document.documentElement.clientWidth));
  }
  function bindWerkbalk(w) {
    const fe = $("#wfacetten") || $("#mkop"), ae = $("#wactief"), veld = $("#wq");
    veld.addEventListener("input", () => w.zoek(veld.value));
    // één menu tegelijk open
    fe.addEventListener("toggle", (e) => {
      if (e.target.open) fe.querySelectorAll("details[open]").forEach((d) => { if (d !== e.target) d.open = false; });
      menuKant(fe);
    }, true);
    // een dubbelklik op een regel zet het vinkje niet aan en meteen weer uit
    fe.addEventListener("click", (e) => { if (e.detail > 1 && e.target.closest(".facet-menu label")) e.preventDefault(); });
    fe.addEventListener("change", (e) => {
      const cb = e.target.closest("input[data-f]");
      if (!cb) return;
      const k = cb.dataset.f;
      w.zet(k, cb.checked ? uniek([...w.st[k], cb.value]) : w.st[k].filter((x) => x !== cb.value));
    });
    ae.addEventListener("click", (e) => {
      const b = e.target.closest("[data-rm]");
      if (b) w.zet(b.dataset.rm, w.st[b.dataset.rm].filter((x) => x !== b.dataset.v));
      else if (e.target.closest("[data-wisperiode]")) { w.st.tot = ""; w.zet("van", ""); }
      else if (e.target.closest("[data-wis]")) { w.wis(); focusZoek(veld); }
    });
  }
  const tabelGefilterd = (def, st) => !!(st.q.trim() || st.van || st.tot) || Object.keys(def.filters).some((k) => st[k].length);
  // alleen de datum sorteert: nieuwste of oudste eerst; zonder datum altijd onderaan, bij gelijke datum op sleutel
  // een tabel zonder datum (Kamerleden) staat in de volgorde van rijen(), of op een kolom met `sorteer` en `waarde`, hoogste eerst
  const tabelVolgorde = (def, { richting, sorteer }) => (a, b) => {
    if (!def.datum) { const c = def.kolommen.find((k) => sorteer && k.sorteer === sorteer); return c ? c.waarde(b) - c.waarde(a) : 0; }
    const x = def.datum(a) || "", y = def.datum(b) || "", r = richting === "asc" ? 1 : -1;
    if (!x || !y) return x === y ? 0 : x ? -1 : 1;
    return (x.localeCompare(y) || String(def.sleutel(a)).localeCompare(String(def.sleutel(b)))) * r;
  };
  // de onderwerpen waartoe de tabel is beperkt: door de themapagina (def.keuze) of het filter. Alleen dan kan een kolom met `sorteer` sorteren
  const keuzeVan = (def, st) => def.keuze || st.onderwerp || [];
  const sorteerKop = (def, c, st) => (keuzeVan(def, st).length ? `<button type="button" class="sorteer${st.sorteer === c.sorteer ? " actief" : ""}" data-sort="${c.sorteer}" aria-label="${esc(c.kop)}: ${st.sorteer === c.sorteer ? "hoogste eerst; klik voor alfabetisch" : "klik voor hoogste eerst"}">${esc(c.kop)}${st.sorteer === c.sorteer ? ico("pijlneer") : ""}</button>` : esc(c.kop));
  // De kop van de datumkolom is een menu (Tobias, 23 dec 2026): volgorde, een periode (twee getypte datums of hele maanden, met hun aantal) en snelkeuzes.
  // Het wordt één keer opgebouwd en daarna bijgewerkt: opnieuw tekenen verliest de focus en een klik vlak na het typen.
  const SNEL = [["Afgelopen maand", plusDagen(VANDAAG, -30)], ["3 maanden", plusDagen(VANDAAG, -91)], ["Dit jaar", `${VANDAAG.slice(0, 4)}-01-01`]];
  function datumMenu(def, st, rijen, toepassen) {
    const th = $("#mkop th[data-periode]");
    if (!th) return () => {};
    const kop = datumKolom(def).kop, dagen = rijen.map((z) => (def.datum(z) || "").slice(0, 10)).filter(Boolean).sort(), eerste = dagen[0] || VANDAAG, laatste = dagen.at(-1) || VANDAAG;
    const naarJaar = (d) => Math.min(Math.max(+d.slice(0, 4), +eerste.slice(0, 4)), +laatste.slice(0, 4));
    let jaar = naarJaar(st.tot || st.van || laatste), tweede = false; // tweede: de volgende maand maakt van de gekozen maand een periode
    th.innerHTML = `<details class="facet" data-f="datum"><summary></summary>
      <div class="facet-menu periode" role="group" aria-label="${esc(kop)}: volgorde en periode">
        <div class="schakelaar" role="group" aria-label="Volgorde"><button type="button" data-v="desc">Nieuwste eerst</button><button type="button" data-v="asc">Oudste eerst</button></div>
        <div class="pvelden"><label for="pvan">Van</label><label for="ptot">Tot en met</label>
          <input id="pvan" data-k="van" autocomplete="off" placeholder="${esc(fmtKort(eerste))}" aria-describedby="pfout"><input id="ptot" data-k="tot" autocomplete="off" placeholder="${esc(fmtKort(laatste))}" aria-describedby="pfout">
          <p id="pfout" role="alert"></p></div>
        <div><div class="pjaar"><button type="button" data-j="-1" aria-label="Vorig jaar">${ico("vorige")}</button><span aria-live="polite"></span><button type="button" data-j="1" aria-label="Volgend jaar">${ico("volgende")}</button></div>
          <div class="pmaanden">${Array.from({ length: 12 }, (_, i) => `<button type="button" data-m="${i + 1}">${fmtKort(`2026-${String(i + 1).padStart(2, "0")}-01`).split(" ")[1]}<span class="n"></span></button>`).join("")}</div></div>
        <div class="psnel">${SNEL.map(([t], i) => `<button type="button" class="chip" data-s="${i}">${t}</button>`).join("")}</div>
      </div></details>`;
    const alle = (sel) => [...th.querySelectorAll(sel)], velden = alle("input"), pijlen = alle("[data-j]");
    const teken = () => {
      const asc = st.richting === "asc", aan = !!(st.van || st.tot);
      th.setAttribute("aria-sort", asc ? "ascending" : "descending");
      th.querySelector("summary").innerHTML = `${esc(kop)}${ico(asc ? "pijlop" : "pijlneer")}<span class="sr-only">, ${asc ? "oudste" : "nieuwste"} eerst</span>${aan ? `<span class="facet-n sr-only">, ${periodeTekst(st)}</span>` : ""}`;
      alle("[data-v]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === st.richting)));
      velden.forEach((v) => { v.value = st[v.dataset.k] ? fmtKort(st[v.dataset.k]) : ""; v.removeAttribute("aria-invalid"); });
      $("#pfout").textContent = "";
      th.querySelector(".pjaar span").textContent = jaar;
      pijlen[0].disabled = jaar <= +eerste.slice(0, 4);
      pijlen[1].disabled = jaar >= +laatste.slice(0, 4);
      const tel = new Map(), begin = (st.van || eerste).slice(0, 7), eind = (st.tot || laatste).slice(0, 7);
      for (const z of rijen) if (tabelPast(def, st, z, "datum")) { const m = (def.datum(z) || "").slice(0, 7); tel.set(m, (tel.get(m) || 0) + 1); }
      alle("[data-m]").forEach((b) => {
        const m = `${jaar}-${b.dataset.m.padStart(2, "0")}`, n = tel.get(m) || 0, uit = m < eerste.slice(0, 7) || m > laatste.slice(0, 7), gekozen = aan && m >= begin && m <= eind;
        b.disabled = uit;
        b.className = gekozen ? ["in", m === begin && "begin", m === eind && "eind"].filter(Boolean).join(" ") : "";
        b.setAttribute("aria-pressed", String(gekozen));
        b.setAttribute("aria-label", `${fmtDatum(m)}, ${nl(n)} ${def.eenheid}`);
        b.lastChild.textContent = uit ? "" : nl(n);
      });
      alle("[data-s]").forEach((b) => b.setAttribute("aria-pressed", String(st.van === SNEL[b.dataset.s][1] && st.tot === VANDAAG)));
    };
    const zet = (van, tot, volgt = false) => { [st.van, st.tot] = van && tot && van > tot ? [tot, van] : [van, tot]; tweede = volgt; toepassen(); };
    th.addEventListener("click", (e) => {
      const { v, j, m, s } = e.target.closest("button")?.dataset || {};
      if (v) { st.richting = v; toepassen(); }
      if (j) { jaar += +j; teken(); if (e.target.closest("button").disabled) pijlen.find((p) => !p.disabled)?.focus(); }
      if (m) {
        const van = `${jaar}-${m.padStart(2, "0")}-01`, tot = new Date(Date.UTC(jaar, m, 0)).toISOString().slice(0, 10);
        if (tweede && st.van && st.tot) zet(van < st.van ? van : st.van, tot > st.tot ? tot : st.tot); else zet(van, tot, true);
      }
      if (s) { jaar = naarJaar(VANDAAG); if (e.target.closest("button").getAttribute("aria-pressed") === "true") zet("", ""); else zet(SNEL[s][1], VANDAAG); }
    });
    th.addEventListener("change", (e) => {
      const k = e.target.dataset.k, d = leesDatum(e.target.value);
      if (e.target.value.trim() && !d) { e.target.setAttribute("aria-invalid", "true"); $("#pfout").textContent = "Schrijf een datum als 1 sep 2026 of 1-9-2026"; return; }
      if (d) jaar = naarJaar(d);
      zet(k === "van" ? d : st.van, k === "tot" ? d : st.tot);
    });
    th.querySelector("details").addEventListener("toggle", () => { tweede = false; });
    return teken;
  }
  function tabelKoppen(def, st) {
    return `<tr>${def.kolommen.map((c) => {
      if (c.filter) return `<th class="kopf" data-f="${c.filter}">${esc(def.filters[c.filter].label)}</th>`;
      if (c.datum) return `<th class="kopf" data-periode>${esc(c.kop)}</th>`;
      if (c.sorteer) return `<th class="dkop" data-sorteer="${c.sorteer}">${sorteerKop(def, c, st)}</th>`;
      return `<th class="${c.thCls || ""}">${c.kop}</th>`;
    }).join("")}</tr>`;
  }
  // de titelcel draagt de uitklapknop (rechts, altijd zichtbaar); het label noemt de rij, aria-expanded de stand
  function tabelCel(def, c, z) {
    if (c.datum) return `<td class="datum rechts">${def.datum(z) ? fmtKort(def.datum(z)) + (def.datumStaart ? `<span class="cel-staart">${esc(def.datumStaart(z))}</span>` : "") : leegCel("Geen datum")}</td>`;
    const cel = c.cel ? c.cel(z) : rijTitel(c.tekst(z));
    const knop = c.titel ? ` <button type="button" class="uitklap" aria-expanded="false" aria-label="${esc(def.knopLabel)}: ${cel.replace(/<[^>]+>/g, "").replace(/"/g, "&quot;")}">${ico("chevron")}</button>` : "";
    return `<td class="${c.tdCls || ""}">${cel}${knop}</td>`;
  }
  // def.consultaties (soorten): achter het aantal hoeveel ervan nu open staan voor reactie, met een link; die staan op Consultaties en niet in deze tabel (Tobias, 23 dec 2026)
  function inConsultatie(def) {
    if (!def.consultaties || (def.adres && !def.keuze)) return ""; // niet op de pagina van een dossier of Kamerlid
    const { CONSULTATIE_DEF, VORM } = window.MRWetgeving, n = CONSULTATIE_DEF.rijen().filter((x) => def.consultaties.includes(VORM[x.vorm]) && (!def.keuze || S.TH.alle.zaak(x).some((t) => def.keuze.includes(t)))).length;
    return n ? `<a class="linkknop" href="#${def.keuze ? `${def.adres}?${def.vast.replace(/type=[^&]+/, "type=consultaties")}&` : "consultaties?"}soort=${def.consultaties.map(encodeURIComponent).join(",")}">${nl(n)} in consultatie</a>` : "";
  }
  // kop: de titel, op één rij met het zoekveld; links: een schakelaar op een eigen rij onder de titel (themapagina), of met opRij naast de titel (Wetgeving, 11 dec 2026); voet: een stille regel onder de tabel
  function tabelPagina(def, kop, voet, zoekhint, links = "", opRij = false, boven = "") {
    const st = tabelStaat(def);
    const naast = links && opRij ? `<div class="kopnaast">${links}</div>` : "";
    // schakelaar op een eigen rij (themapagina): de schakelaar links en het zoekveld rechts op die rij (Tobias, 11 dec 2026)
    // def.soorten: een tweede schakelaar op die plek, onder die van de titelrij (EU-wetgeving)
    const rij2 = links && !opRij ? links : def.soorten, onder = rij2 ? `<div class="kopschakelaar">${rij2}</div>` : "";
    const tel = `<p class="small muted telregel tabeltel"><span id="wtel"></span>${inConsultatie(def)}<span id="wverder"></span></p>`;
    return { html: `<div class="kopbalk"><div class="kop">${kop}</div>${naast}${onder}${werkbalk(zoekhint, st.q, "", false)}</div>
      ${boven}
      ${tel}
      <div class="tablewrap"><table class="motietabel" data-tab="${def.tab}"><thead id="mkop">${tabelKoppen(def, st)}</thead><tbody id="mbody"></tbody></table></div>
      <div class="kaartvoet" id="tmeer" hidden><button type="button" class="knop licht"></button></div>
      ${voet ? `<p class="small muted">${voet}</p>` : ""}`, bind: () => bindTabel(def, st) };
  }
  // kruimelpad: waar je bent en hoe je terug gaat, als balk onder de kop (Tobias; route() zet het daar neer). Een stap zonder href is alleen tekst; de laatste is de pagina zelf
  const kruimel = (stappen) => `<nav class="kruimel" aria-label="Kruimelpad"><ol>${stappen.map(([t, h], i) => (i === stappen.length - 1 ? `<li aria-current="page">${esc(t)}</li>` : `<li>${h ? `<a href="${esc(h)}">${esc(t)}</a>` : esc(t)}</li>`)).join("")}</ol></nav>`;
  // het pad van een documentpagina, met de namen van het menu: Documenten / Wetten en regels / Wetsvoorstellen / verder
  const docPad = (tab, titel, ...verder) => { const kol = kolomVan(tab); return kruimel([["Documenten"], ...(kol ? [[kol.naam, "#" + kolomPad(kol)]] : []), [titel, "#" + tab], ...verder]); };
  const schakelaar = (label, opties, actief) => `<nav class="schakelaar" aria-label="${esc(label)}">
      ${opties.map(([k, l]) => `<a href="#${k}" data-tab="${k}" ${k === actief ? 'aria-current="page"' : ""}>${l}</a>`).join("")}
    </nav>`;

  // vast adres van een rij: de eigen pagina (moties, wetsvoorstellen) of #<tab>/<sleutel>; op een themapagina nog steeds dat van de echte lijst
  // (zonder eigen pagina: de lijst met die rij open)
  const itemHref = (def, z) => (def.pagina ? def.pagina(z) : `#${def.tab}${def.geenPagina ? "?open=" : "/"}${encodeURIComponent(def.sleutel(z))}`);
  // de details van een rij met "Gaat over" bovenaan (wetten, EU-recht, achtergronddocumenten in de titel), uit de platte titel van de rij (`tekst` van de titelkolom)
  function rijDetail(def, z) {
    const kol = def.kolommen.find((c) => c.titel), go = gaatOverHtml(S.regels.verwijzingen(hoofd(kol.tekst(z)), itemHref(def, z)));
    return metDeel(detailKader(go + def.detail(z)), itemHref(def, z), def.verwijzing(z));
  }
  // eigen pagina van een rij (#<tab>/<sleutel>) voor wie de site niet kent: titel, datum, thema's, wat het is, de details
  function itemPagina(def, id) {
    const pad = (naam) => docPad(def.tab, def.titel, [naam]), z = def.rijen().find((x) => String(def.sleutel(x)) === id);
    if (!z) return `${pad("Niet gevonden")}<h1>Niet gevonden</h1><p>Dit stuk staat niet tussen de ${esc(def.eenheid)} op deze site.</p>`;
    const naam = hoofd(def.kolommen.find((c) => c.titel).tekst(z)), th = def.filters.onderwerp ? def.filters.onderwerp.tags(z) : [];
    return { html: `${pad(naam)}
      <h1 class="wp-titel">${esc(naam)}</h1>
      <p class="wp-meta">${def.datum(z) ? `<span>${fmtKort(def.datum(z))}</span>` : ""}${tagChips(th)}</p>
      <div class="mp-body">${rijDetail(def, z)}</div>
      ${volledigBlok(def.volledig?.(z))}`, bind: () => { document.title = `${naam} · milieuradar`; vulTeksten($("#view")); bindVolledig(def.volledig?.(z)); } };
  }

  // de rijen als CSV, voor een spreadsheet: titel, elke kolom (een filterkolom met de woorden van het filter), datum, verwijzing en link
  const plat = (html) => { const e = document.createElement("template"); e.innerHTML = html; return e.content.querySelector(".leeg") ? "" : e.content.textContent; };
  // puntkomma's en een BOM: zo opent Excel in het Nederlands het goed. Een cel die met = + - @ begint krijgt een ' ervoor, anders leest Excel hem als formule
  const csvCel = (v) => `"${String(v ?? "").replace(/\s+/g, " ").trim().replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  function tabelCsv(def, rows) {
    const basis = location.origin + location.pathname;
    const kolommen = [...def.kolommen.map((c) => {
      const f = def.filters[c.filter];
      if (c.datum) return [c.kop, (z) => (def.datum(z) || "").slice(0, 10)];
      if (f) return [f.label, f.csv || ((z) => f.waarden(z).map((v) => plat(f.tekst(v))).join(", "))];
      return [c.titel ? "Titel" : c.kop, c.csv || (c.titel ? (z) => hoofd(c.tekst(z)) : (z) => plat(c.cel(z)))];
    }), ["Verwijzing", def.verwijzing], ["Link", (z) => basis + itemHref(def, z)]];
    return "\uFEFF" + [kolommen.map(([kop]) => kop), ...rows.map((z) => kolommen.map(([, van]) => van(z)))].map((r) => r.map(csvCel).join(";")).join("\r\n");
  }
  // _tabelTot: per tabel hoeveel rijen er staan, zodat terug na "Toon 100 meer" op dezelfde plek uitkomt
  const TABEL_STAP = 100, _tabelTot = new Map();
  function bindTabel(def, st) {
    const alle = def.rijen();
    let rows = [];
    const n = def.kolommen.length;
    // lange lijsten krijgen een kop per maand, tenzij bijna elke rij een eigen maand heeft (Wetgeving)
    // def.groep(rij): de naam van de groep waar een rij onder staat, in plaats van de maand (EU-wetgeving op een themapagina); rijen() staat dan al op groep
    const perMaand = def.datum && !def.groep && alle.length >= 100 && alle.length >= 5 * uniek(alle.map((z) => (def.datum(z) || "").slice(0, 7))).length;
    // wat: "q" (het zoekwoord), "filters" of allebei
    const wis = (wat) => { if (wat !== "filters") st.q = $("#wq").value = ""; if (wat !== "q") { st.van = st.tot = ""; for (const k of Object.keys(def.filters)) st[k] = []; } toepassen(); };
    const w = { filters: def.filters, st, rijen: alle, past: (z, behalve) => tabelPast(def, st, z, behalve),
      zoek: (q) => { st.q = q; toepassen(); }, zet: (k, vs) => { st[k] = vs; toepassen(); }, wis };

    // lange lijsten: TABEL_STAP rijen per keer, met "Toon 100 meer" eronder (Tobias, 24 dec 2026); blijft er hooguit een halve stap over, dan meteen alles
    const plek = `${def.adres || def.tab}?${def.vast || ""}`;
    let tot = _tabelTot.get(plek) || TABEL_STAP;
    const eind = () => (rows.length <= tot + TABEL_STAP / 2 ? rows.length : tot);
    const rijenHtml = (van) => {
      const grens = st.richting === "desc" && def.datum ? grensIndex(rows.map(def.datum)) : -1;
      const maand = (z) => (z ? (def.datum(z) || "").slice(0, 7) : null);
      return rows.slice(van, eind()).map((z, n0) => [z, n0 + van]).map(([z, i]) => (i === grens ? `<tr class="grens"><td colspan="${n}">${GRENS_LABEL}</td></tr>` : "")
        + (def.groep && def.groep(z) !== (rows[i - 1] && def.groep(rows[i - 1])) ? `<tr class="maand"><th colspan="${n}" scope="rowgroup">${esc(def.groep(z))}</th></tr>` : "")
        + (perMaand && maand(z) !== maand(rows[i - 1]) ? `<tr class="maand"><th colspan="${n}" scope="rowgroup">${maand(z) ? esc(hoofd(fmtDatum(maand(z)))) : "Zonder datum"}</th></tr>` : "")
        + `<tr class="row" data-i="${i}">${def.kolommen.map((c) => tabelCel(def, c, z)).join("")}</tr>`).join("");
    };
    const tekenMeer = () => { const over = rows.length - eind(); $("#tmeer").hidden = !over; $("#tmeer button").textContent = `Toon ${nl(over > TABEL_STAP * 1.5 ? TABEL_STAP : over)} meer`; };
    const tekenRijen = () => {
      $("#mbody").innerHTML = rijenHtml(0)
        || `<tr><td colspan="${n}" class="empty">${tabelGefilterd(def, st) ? def.nietGevonden?.(st.q) || nietsGevonden(`Geen ${def.eenheid}`, def, st) : `Geen ${def.eenheid} gevonden`}</td></tr>`;
      tekenMeer();
    };
    // op een themapagina: eigen adres plus vast deel (type=...)
    const schrijfAdres = () => {
      const q = tabelQuery(def, st);
      history.replaceState(null, "", `#${def.adres || def.tab}${def.vast ? `?${def.vast}${q ? "&" + q.slice(1) : ""}` : q}`);
    };
    let klaar = false, tekenDatum = null;
    const toepassen = () => {
      // def.opKeuze(onderwerpen): de getallen in de rijen tellen alleen die onderwerpen
      const keuze = keuzeVan(def, st);
      def.opKeuze?.(keuze);
      if (!keuze.length) st.sorteer = "";
      for (const c of def.kolommen) if (c.sorteer) $(`#mkop th[data-sorteer="${c.sorteer}"]`).innerHTML = sorteerKop(def, c, st);
      rows = alle.filter((z) => tabelPast(def, st, z)).sort(tabelVolgorde(def, st));
      // opnieuw tekenen klapt alles in; alleen de eerste keer komen de open rijen uit het adres
      if (klaar) { st.open = []; tot = TABEL_STAP; _tabelTot.delete(plek); }
      else tot = Math.max(tot, rows.findLastIndex((z) => st.open.includes(String(def.sleutel(z)))) + 1); // een open rij uit het adres staat er altijd
      tekenRijen();
      tekenWerkbalk(w);
      tekenDatum();
      meldAantal(rows.length);
      // zichtbaar aantal boven de tabel (UI-plan batch 6, bord G): "1.150 moties", gefilterd "23 van 1.150 moties"
      const eenheid = def.eenheid.replace(/^Vragen/, "vragen");
      // het totaal telt standaard verborgen rijen (def.verborgen) niet mee, tenzij hun filter aan staat
      const v = def.verborgen, totaal = v && !(st[v.filter] || []).length ? alle.filter((z) => !def.filters[v.filter].waarden(z).includes(v.waarde)).length : alle.length;
      $("#wtel").textContent = !rows.length || rows.length === totaal ? "" : `${nl(rows.length)} van ${nl(totaal)} ${eenheid}`;
      $("#dlmenu").hidden = !rows.length;
      $("#dluitleg").textContent = `${nl(rows.length)} ${eenheid} als CSV-bestand, voor Excel of Google Sheets.`;
      $("#wverder").innerHTML = rows.length ? zoekVerder(st.q) : "";
      schrijfAdres();
      // de schakelaar van een kolom (KOLOMMEN) neemt het filter Onderwerp mee naar de andere tab
      document.querySelectorAll("#view .schakelaar a[data-tab]").forEach((a) => { const q = tabelQuery(def, st, ["onderwerp"]); a.href = `#${a.dataset.tab}${a.dataset.tab.includes("?") ? q.replace("?", "&") : q}`; });
    };
    bindWerkbalk(w);
    tekenDatum = datumMenu(def, st, alle, toepassen);
    $("#dlknop").addEventListener("click", () => download(`milieuradar-${(def.adres || def.tab).replace(/\W+/g, "-")}-${VANDAAG}.csv`, tabelCsv(def, rows), "text/csv"));

    $("#tmeer button").addEventListener("click", () => {
      const van = eind();
      tot = van + TABEL_STAP;
      _tabelTot.set(plek, tot);
      $("#mbody").insertAdjacentHTML("beforeend", rijenHtml(van));
      tekenMeer();
      $(`#mbody tr[data-i="${van}"] button.uitklap`).focus({ preventScroll: true });
    });
    $("#mkop").addEventListener("click", (e) => {
      const knop = e.target.closest("button[data-sort]");
      if (!knop) return;
      st.sorteer = st.sorteer ? "" : knop.dataset.sort;
      toepassen();
      $(`#mkop button[data-sort="${knop.dataset.sort}"]`).focus();
    });
    // een klik op de rij klapt de details uit (niet bij tekst selecteren)
    $("#mbody").addEventListener("click", (e) => {
      const niets = e.target.closest("[data-wisniets]");
      if (niets) { wis(niets.dataset.wisniets); focusZoek($("#wq")); return; }
      const tr = e.target.closest("tr.row");
      if (!tr) return;
      const knop = e.target.closest("button.uitklap");
      if (!knop && (e.target.closest("a, button") || String(window.getSelection && window.getSelection()).trim())) return;
      const nxt = tr.nextElementSibling, open = nxt && nxt.classList.contains("detail") && !nxt.classList.contains("weg");
      if (open) { nxt.classList.add("weg"); setTimeout(() => nxt.remove(), 150); } // vervaagt eerst (--d-kort), zoals hij binnenkwam
      else {
        const d = document.createElement("tr"); d.className = "detail";
        const z = rows[+tr.dataset.i];
        d.innerHTML = `<td colspan="${n}">${rijDetail(def, z)}</td>`;
        tr.after(d);
        vulTeksten(d);
        def.naOpen?.(d, z);
      }
      tr.classList.toggle("open", !open);
      tr.querySelector("button.uitklap").setAttribute("aria-expanded", String(!open));
      const sl = String(def.sleutel(rows[+tr.dataset.i]));
      st.open = open ? st.open.filter((x) => x !== sl) : uniek([...st.open, sl]);
      schrijfAdres();
    });
    toepassen();
    // ?open=<sleutel>[,<sleutel>] (bv. vanaf Net binnen): die rijen opengeklapt, de bovenste in beeld; toepassen() heeft open al uit de URL gehaald
    const knoppen = rows.flatMap((z, i) => (st.open.includes(String(def.sleutel(z))) ? [$(`#mbody tr[data-i="${i}"] button.uitklap`)] : []));
    st.open = [];
    knoppen.forEach((k) => k.click());
    klaar = true;
    if (knoppen.length) setTimeout(() => knoppen[0].closest("tr").scrollIntoView({ block: "center" }), 0);
  }

  // Escape sluit een open filtermenu en zet de focus terug op de knop; een klik erbuiten sluit het
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = document.querySelector("details.facet[open]");
    if (open) { open.open = false; open.querySelector("summary").focus(); }
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("details.facet") && !e.target.closest("#dlknop")) return; // na Download gaat het menu ook dicht
    document.querySelectorAll("details.facet[open]").forEach((d) => { d.open = false; });
  });
  // met Tab uit het menu: dicht, zodat het niet over de tabel blijft hangen (3 dec 2026)
  document.addEventListener("focusout", (e) => {
    const d = e.target.closest?.("details.facet[open]");
    if (d && e.relatedTarget && !d.contains(e.relatedTarget)) d.open = false;
  });

  // Het menu Documenten (13 dec 2026, Tobias; app.js tekent het): vier kolommen, elk met een kop en al zijn pagina's eronder; een pagina is een bestaande route.
  // Een derde waarde is de korte naam in de schakelaar. Dit is de enige bron voor de menuregels, de tabs van de schakelaar op de titelrij en welke regel aria-current heeft.
  const KOLOMMEN = [
    { naam: "Wetten en regels", paginas: [["wetgeving/wetten", "Relevante wetten"], ["eu-wetgeving", "EU-wetgeving", "EU-wetten"], ["consultaties", "Consultaties"], ["wetgeving", "Wetsvoorstellen"], ["amendementen", "Amendementen"], ["amvbs", "AMvB's en regelingen", "AMvB's"]] },
    { naam: "Vanuit het kabinet", paginas: [["kabinetsplannen", "Kabinetsplannen"], ["begrotingen", "Begrotingen"], ["brieven", "Kamerbrieven"], ["toezeggingen", "Toezeggingen"], ["woo", "Woo-besluiten"]] },
    { naam: "Vanuit de Kamer", paginas: [["moties", "Moties"], ["vragen", "Kamervragen"], ["verzoeken", "Commissievragen"], ["initiatiefnotas", "Initiatiefnota's"], ["kamerleden", "Kamerleden"]] },
    // Debatten en Gesprekken staan niet in het menu (Tobias, 12 dec 2026): #debatten en #gesprekken blijven bereikbaar tot ze in Agenda, Geweest opgaan
    { naam: "Achtergrond en inbreng", paginas: [["rechtspraak", "Rechtspraak"], ["rapporten", "Rapporten"], ["positionpapers", "Position papers"], ["petities", "Petities"]] },
  ];
  // de overzichtspagina van een kolom: #documenten/vanuit-de-kamer (Tobias)
  const kolomPad = (k) => `documenten/${k.naam.toLowerCase().replace(/ /g, "-")}`;
  const kolomVan = (sleutel) => KOLOMMEN.find((k) => k.paginas.some(([r]) => r === sleutel));
  // Een pagina van een kolom (KOLOMMEN): de titel is de naam van de kolom, de schakelaar met zijn pagina's als tabs staat op de titelrij. Alle tabs van de kolom staan er altijd, ook als ze leeg zijn;
  // heeft de kolom één pagina, dan geen schakelaar. Zonder kolom (Debatten, Gesprekken): gewone titel.
  function kolomPagina(def, boven = "") {
    const [pt, pid] = location.hash.slice(1).split("?")[0].split("/");
    if (pid && pt === def.tab && !def.geenPagina) return itemPagina(def, decodeURIComponent(pid));
    const kol = kolomVan(def.tab);
    if (!kol) return tabelPagina(def, `${docPad(def.tab, def.titel)}<h1>${esc(def.titel)}</h1>`, def.voet, def.hint, "", false, boven);
    return tabelPagina(def, `${docPad(def.tab, def.titel)}<h1>${esc(kol.naam)}</h1>`, def.voet, def.hint, kol.paginas.length > 1 ? schakelaar(kol.naam, kol.paginas.map(([r, t, kort]) => [r, kort || t]), def.tab) : "", true, boven);
  }
  const fractieFilter = (label, indieners) => ({ label, csv: (z) => [...indieners(z)].sort((a, b) => (b.relatie === "Indiener") - (a.relatie === "Indiener")).map((i) => `${i.naam}${i.fractie ? ` (${i.fractie})` : ""}`).join(", "), waarden: (z) => uniek(indieners(z).map((i) => fractie(i.fractie)).filter(Boolean)), orde: opVolgorde([]), tekst: (v) => esc(v) });

  window.MRTabel = { nlSort, opVolgorde, leegCel, rijTitel, statusPunt, hashQuery, tagKolom, tagFilter, tagCel, tabelStaat, tabelQuery, tabelPast, tabelGefilterd, tabelVolgorde,
    werkbalk, tekenWerkbalk, bindWerkbalk, meldAantal, nietsGevonden, zoekVerder, lijstZoek, bindLijstZoek, tabelPagina, kruimel, docPad, itemHref, schakelaar, KOLOMMEN, kolomPad, kolomVan, kolomPagina, fractieFilter };
})();
