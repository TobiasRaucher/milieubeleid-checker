/* MilieuRadar: de zoekpagina (#zoeken) en het zoekveld met suggesties in de kop. De index zelf staat in assets/zoek.js.
   app.js gebruikt zoeken(), renderZoekResultaten(), bindZoekveld() en zoekVraag(). */
(function () {
  "use strict";
  const { S, $, esc, nl, hoofd, fmtKort, sortKey, dagKort, MAANDEN, VANDAAG, soortTag, soortKol, uitslagPill, statusPill, zaakVanNr, laadTeksten, laadVolledig, load, tekstHref, lidHref } = window.MRKern;
  const { plusDagen } = window.MRRegels;
  const { THEMAS, agendaType } = window.MRTags;
  const { tagCel } = window.MRTabel; // één onderwerp plus "+n", zoals in de tabellen (UI-plan batch 4)
  // Zoekresultaat: vergaderingen naar de Agenda op dat type (geweest: Terugblik), documenten naar hun lijstpagina
  const NIET_SAM = / \(niet samengevat\)$/;
  const zoekSoortTag = (d) => (["agenda", "debatten"].includes(d.cat)
    ? soortTag(d.soort.replace(NIET_SAM, ""), "#agenda?" + new URLSearchParams([["type", agendaType(d.soort.replace(NIET_SAM, ""))], ["terugblik", d.cat === "debatten" ? "1" : ""]].filter(([, v]) => v)).toString().replace(/\+/g, "%20"))
    : soortTag(d.antwoord ? "Antwoord" : d.soort));
  // De index (assets/zoek.js) wordt pas gebouwd bij de eerste zoekopdracht.
  // Alles wat de resultaten bepaalt staat in de URL: #zoeken?q=…&cat=moties&periode=maand&wie=f:pvv
  let _zoek = null;
  // de woorden van de volledige teksten staan per maand in een bestand (pipeline/woorden.js), vanaf het begin van de Kamerperiode
  const laadWoorden = () => {
    const maanden = [];
    for (let [j, m] = S.data.config.startdatum.split("-").map(Number); `${j}-${String(m).padStart(2, "0")}` <= VANDAAG.slice(0, 7); m === 12 ? (j++, m = 1) : m++) maanden.push(`${j}-${String(m).padStart(2, "0")}`);
    return Promise.all(maanden.map((m) => load(`data/tk/woorden/${m}.json`, { docs: [], woorden: {} }))).then((w) => (S.data.woorden = w));
  };
  // de index neemt de motieteksten en die woorden mee zodra ze geladen zijn (samen 2,6 MB met gzip, pas bij de eerste zoekopdracht); daarna opnieuw bouwen
  let _laadt = null;
  const zoekIndex = () => {
    if (!S.data.woorden) _laadt ||= Promise.all([laadTeksten(), laadWoorden()]).then(() => { _zoek = null; if (location.hash.startsWith("#zoeken")) renderZoekResultaten(); else if (document.activeElement === $("#zoekveld")) $("#zoekveld").dispatchEvent(new Event("input")); });
    return _zoek || (_zoek = window.MRZoek.maak({ ...S.data, T: S.T }, S.data.synoniemen));
  };
  const zoekParams = () => new URLSearchParams(location.hash.split("?")[1] || "");
  function zoekVraag() { return zoekParams().get("q") || ""; }
  function zoekUrl(wijzig = {}) {
    const p = zoekParams();
    for (const [k, v] of Object.entries(wijzig)) { if (v) p.set(k, v); else p.delete(k); }
    const s = p.toString().replace(/%3A/gi, ":");
    return "#zoeken" + (s ? "?" + s : "");
  }
  // nieuwe zoekvraag of filter: weer de eerste 30 resultaten en de eerste 5 van Komt eraan
  const zoekVanVoren = () => { S.zoekMax = 30; S.zoekKomendAlles = false; };
  function zetZoek(wijzig) {
    history.replaceState(null, "", zoekUrl(wijzig));
    zoekVanVoren();
    renderZoekResultaten();
  }
  // Treffers alleen in de volledige tekst. Voor een woordgroep tussen aanhalingstekens kent de index alleen de losse woorden: dan de nieuwste teksten zelf nalezen.
  // shortcut: hoogstens de 300 nieuwste teksten; worden oudere gemist, dan moet woorden.js ook woordparen bewaren
  const FRASE_MAX = 300;
  const _frase = new Map(); // zoekvraag -> sleutels van de teksten met die woordgroep, of null zolang ze laden
  function inVolledig(uit, q) {
    if (!uit.frasen.length || !uit.tekst.length) return uit.tekst;
    if (!_frase.has(q)) {
      _frase.set(q, null);
      const lees = window.MRZoek.lezer(q, S.data.synoniemen), kandidaten = [...uit.tekst].sort((a, b) => (b.doc.datum || "").localeCompare(a.doc.datum || "")).slice(0, FRASE_MAX);
      Promise.all(kandidaten.map((r) => laadVolledig(r.sleutel).then((v) => v && alineasVan(v).some((a) => lees(a.tekst, LEEG).frase) && r.sleutel)))
        .then((s) => { _frase.set(q, new Set(s)); if (zoekVraag().trim() === q) renderZoekResultaten(); });
    }
    return uit.tekst.filter((r) => _frase.get(q)?.has(r.sleutel));
  }
  const LEEG = new Set();
  // alinea's van een volledige tekst, bij een debat met de spreker ervoor
  const alineasVan = (v) => (v.beurten ? v.beurten.flatMap(([wie, rol, , alineas]) => alineas.map((tekst) => ({ wie: wie && `${wie}${rol ? ` (${rol})` : ""}`, tekst }))) : v.blokken.map(([, tekst]) => ({ tekst })));
  // het fragment bij zo'n treffer: de alinea met de meeste gezochte woorden (met een woordgroep: de alinea waar die in staat), uit de tekst zelf
  function vulFragmenten(el, Z, q) {
    const lees = window.MRZoek.lezer(q, S.data.synoniemen);
    for (const p of el.querySelectorAll("[data-volledig]")) laadVolledig(p.dataset.volledig).then((v) => {
      let best = null;
      for (const a of v ? alineasVan(v) : []) { const l = lees(a.tekst), n = l.frase ? l.termen.size : 0; if (n > (best?.n || 0)) best = { ...a, n, termen: l.termen }; }
      p.innerHTML = best ? `${best.wie ? `${esc(best.wie)}: ` : ""}${Z.fragment({ tekst: best.tekst }, best.termen, esc)}` : "";
    });
  }
  const ZOEK_PERIODES = [["", "Alle jaren"], ["kamer", "Deze Kamerperiode"], ["maand", "Afgelopen maand"]];
  const periodeVan = (p) => (p === "maand" ? plusDagen(VANDAAG, -30) : p === "kamer" ? S.data.config.startdatum : "");

  // geplande stemming over een motie of amendement zonder uitslag
  // een wetsvoorstel toont in de zoekresultaten zijn fase, zoals op Wetgeving
  const zoekStatus = (d) => { if (d.ontwerp) return S.regels.wetStatus(S.regels.ontwerp(d.nummer), VANDAAG); const z = d.cat === "wetgeving" && zaakVanNr(d.nummer); return z ? S.regels.wetStatus(z) : d.uitslag; };
  // ("in behandeling" is geen uitslag: S.regels.stemStand)
  const stemOp = (d) => { const z = d.cat === "moties" && zaakVanNr(d.nummer), st = z && S.regels.stemStand(z, VANDAAG); return st && st.gepland ? st.dag : ""; };
  // wanneer iets gebeurt: geplande stemming, anders de datum; agenda zonder datum telt als toekomst
  // het adres van de pagina met de volledige tekst van een zoekresultaat (volledig() in documenten.js)
  function tekstAdres(d, sleutel, q) {
    if (d.cat !== "stukken") return tekstHref(`#debatten/${encodeURIComponent(sleutel)}`, q);
    const [tab, rij] = /^#([a-z]+)\?open=(.+)$/.exec(d.link).slice(1);
    return tekstHref(`#${tab}/${rij}`, q);
  }
  const zoekWanneer = (d) => { const st = stemOp(d); return st >= VANDAAG ? st : d.datum ? sortKey(d.datum) : d.cat === "agenda" ? "9999" : ""; };
  const zoekDatum = (d) => (d.datum === VANDAAG ? `<span class="badge alarm">Vandaag</span>` : d.datum ? `<span class="datum">${fmtKort(d.datum)}</span>` : d.cat === "agenda" ? `<span class="datum">datum volgt</span>` : "");

  // moties en amendementen met dezelfde titel (gewijzigd, ter vervanging, opnieuw ingediend) worden één rij; de nieuwste voorop
  function voegSamen(res) {
    const groep = new Map(), uit = [];
    const nieuwer = (a, b) => (zoekWanneer(a.doc) || "").localeCompare(zoekWanneer(b.doc) || "");
    for (const r of res) {
      if (r.doc.cat !== "moties" || r.exact) { uit.push(r); continue; }
      const k = r.doc.soort + "|" + window.MRZoek.tokens(r.doc.titel).join(" ");
      const g = groep.get(k);
      if (!g) { const n = { ...r, ook: [] }; groep.set(k, n); uit.push(n); continue; }
      g.score = Math.max(g.score, r.score); g.inTitel = g.inTitel || r.inTitel;
      if (nieuwer(r, g) > 0) { g.ook.push({ doc: g.doc }); g.doc = r.doc; g.termen = new Set([...g.termen, ...r.termen]); }
      else g.ook.push({ doc: r.doc });
    }
    for (const r of uit) if (r.ook) r.ook.sort((a, b) => nieuwer(b, a));
    return uit;
  }

  // header: een lijst met suggesties onder het zoekveld (combobox); Enter opent de resultatenpagina.
  // Op de resultatenpagina zelf werkt de pagina direct bij en is er geen lijst.
  function bindZoekveld() {
    const veld = $("#zoekveld"), form = $("#zoekform");
    const lijst = document.createElement("div");
    lijst.id = "zoeksuggesties"; lijst.className = "zsug"; lijst.setAttribute("role", "listbox"); lijst.setAttribute("aria-label", "Suggesties"); lijst.hidden = true;
    form.appendChild(lijst);
    veld.setAttribute("role", "combobox"); veld.setAttribute("aria-autocomplete", "list"); veld.setAttribute("aria-controls", lijst.id); veld.setAttribute("aria-expanded", "false");
    let timer = null, actief = -1, opties = [];
    const opZoekpagina = () => location.hash.startsWith("#zoeken");
    const sluit = () => { lijst.hidden = true; veld.setAttribute("aria-expanded", "false"); veld.removeAttribute("aria-activedescendant"); actief = -1; };
    const zetActief = (i) => {
      actief = i;
      lijst.querySelectorAll("[role=option]").forEach((o, n) => o.setAttribute("aria-selected", String(n === i)));
      if (i >= 0) { veld.setAttribute("aria-activedescendant", "zsug-" + i); $("#zsug-" + i).scrollIntoView({ block: "nearest" }); } else veld.removeAttribute("aria-activedescendant");
    };
    const open = (o) => {
      sluit();
      if (o.extern) { window.open(o.href, "_blank", "noopener"); return; }
      naar(o.href);
    };
    const { naar } = window.MRKern;
    const naarResultaten = (q) => { sluit(); zoekVanVoren(); naar("#zoeken" + (q ? "?q=" + encodeURIComponent(q) : "")); };
    const toon = () => {
      const q = veld.value.trim();
      if (opZoekpagina()) {
        sluit();
        history.replaceState(null, "", zoekUrl({ q }));
        zoekVanVoren();
        if ($("#zoekres")) renderZoekResultaten(); else naar(location.hash);
        return;
      }
      if (q.length < 2) { sluit(); return; }
      const Z = zoekIndex(), uit = Z.zoek(q), res = voegSamen(uit.resultaten);
      opties = res.slice(0, 6).map(({ doc: d, termen }) => ({ href: d.link, extern: d.extern,
        html: `<span class="zsug-meta"><span class="tag">${esc(d.soort.replace(NIET_SAM, ""))}</span>${zoekDatum(d)}</span><span class="zsug-titel">${Z.markeer(d.titel, termen, esc)}</span>` }));
      opties.unshift(...window.MRZoek.ledenBij(q, S.data.kamerleden).slice(0, 3).map((l) => ({ href: lidHref(l), html: `<span class="zsug-meta"><span class="tag">Kamerlid</span><span>${esc(l.fracties.at(-1).fractie)}</span></span><span class="zsug-titel">${esc(l.volledig)}</span>` })));
      // de onderwerpen bovenaan: zo leidt zoeken terug naar de pagina's van de site (Tobias)
      opties.unshift(...window.MRZoek.onderwerpenBij(q, S.T).map((t) => ({ href: window.MRTags.onderwerpHref(t.slug), html: `<span class="zsug-meta"><span class="tag">Onderwerp</span></span><span class="zsug-titel">${esc(t.label)}</span>` })));
      // hetzelfde aantal als op de zoekpagina: bij weinig treffers ook wat alleen in een volledige tekst staat (een woordgroep telt daar pas na nalezen)
      const n = res.length + (res.length < window.MRZoek.TEKST_VANAF && !uit.frasen.length ? uit.tekst.length : 0);
      opties.push({ href: "#zoeken?q=" + encodeURIComponent(q), alle: true,
        html: n ? `Toon ${n === 1 ? "het resultaat" : `alle ${nl(n)} resultaten`} voor <b>${esc(q)}</b>` : `Geen directe treffers voor <b>${esc(q)}</b>; open de zoekpagina voor suggesties` });
      lijst.innerHTML = opties.map((o, i) => `<div role="option" id="zsug-${i}" class="zsug-optie${o.alle ? " zsug-alle" : ""}" aria-selected="false" data-i="${i}">${o.html}</div>`).join("");
      lijst.hidden = false; veld.setAttribute("aria-expanded", "true"); actief = -1;
    };
    veld.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(toon, opZoekpagina() ? 200 : 120); });
    veld.addEventListener("focus", () => { if (!opZoekpagina() && veld.value.trim().length >= 2) toon(); });
    veld.addEventListener("blur", () => setTimeout(sluit, 120));
    lijst.addEventListener("mousedown", (e) => e.preventDefault());
    lijst.addEventListener("click", (e) => { const o = e.target.closest("[data-i]"); if (o) open(opties[+o.dataset.i]); });
    form.addEventListener("submit", (e) => {
      e.preventDefault(); clearTimeout(timer);
      if (!lijst.hidden && actief >= 0) { open(opties[actief]); return; }
      // een exact nummer (37052, 2026Z26588, 2026D61503) opent meteen zijn item
      const ex = !opZoekpagina() && zoekIndex().zoek(veld.value).resultaten[0];
      if (ex?.exact) { open({ href: ex.doc.link, extern: ex.doc.extern }); return; }
      if (opZoekpagina()) toon(); else naarResultaten(veld.value.trim());
    });
    veld.addEventListener("keydown", (e) => {
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !lijst.hidden) {
        e.preventDefault();
        const n = opties.length;
        zetActief(e.key === "ArrowDown" ? (actief + 1) % n : (actief - 1 + n) % n);
      } else if (e.key === "Escape") {
        if (!lijst.hidden) { e.preventDefault(); sluit(); return; }
        veld.value = ""; if (opZoekpagina()) toon();
      }
    });
  }
  function zoeken() {
    return { html: `<h1>Zoeken</h1><div id="zoekres" aria-live="polite"></div>`, bind: renderZoekResultaten };
  }
  // dezelfde soorten en namen als het menu Documenten; vergaderingen en toezeggingen vallen onder Agenda
  const ZOEK_CATS = [["", "Alles"], ["agenda", "Agenda"], ["dossiers", "Kamerdossiers"], ["wetgeving", "Wetgeving"], ["moties", "Moties"], ["amendementen", "Amendementen"], ["kamervragen", "Vragen"], ["kamerbrieven", "Kamerbrieven"], ["achtergrond", "Achtergrond"], ["woo", "Woo-besluiten"]];

  function renderZoekResultaten() {
    const el = $("#zoekres");
    if (!el) return;
    const P = zoekParams();
    const q = (P.get("q") || "").trim();
    const h1 = $("#view > h1");
    if (h1) h1.textContent = q ? `Zoekresultaten: ${q}` : "Zoeken"; // Tobias, 11 dec 2026
    if (!q) {
      el.innerHTML = `<div class="card zoektips">
        <p>Zoek in alle debatten, samenvattingen, wetsvoorstellen, moties, amendementen, Kamerbrieven en de agenda. </p>
        <ul>
          <li>Zoek op onderwerp, Kamerlid, fractie, bewindspersoon of Kamerstuknummer (bv. <code>36169</code>).</li>
          <li>Afkortingen werken ook: <code>KRW</code> vindt Kaderrichtlijn Water.</li>
          <li>Zet woorden tussen aanhalingstekens voor een exacte woordgroep: <code>"groen gas"</code>.</li>
          <li>Kleine tikfouten en meervouden worden herkend.</li>
        </ul></div>`;
      return;
    }
    const Z = zoekIndex();
    let cat = P.get("cat") || "";
    const periode = ZOEK_PERIODES.some(([p]) => p === P.get("periode")) ? P.get("periode") || "" : "";
    const uit = Z.zoek(q, { wie: P.get("wie") || "" });
    if (P.get("wie") && !uit.wie) history.replaceState(null, "", zoekUrl({ wie: "" }));
    // treffers alleen in de volledige tekst staan tussen de andere als er weinig andere zijn; anders zet een knop ze aan of uit (tekst=1 of 0 in het adres)
    const gewoon = voegSamen(uit.resultaten), inTekst = inVolledig(uit, q), wilTekst = P.get("tekst");
    const metTekst = inTekst.length > 0 && (wilTekst ? wilTekst === "1" : gewoon.length < window.MRZoek.TEKST_VANAF);
    const alle = metTekst ? [...gewoon, ...inTekst] : gewoon;
    const isKomend = (r) => r.doc.cat !== "dossiers" && zoekWanneer(r.doc) >= VANDAAG;
    const vanaf = periodeVan(periode);
    const binnen = vanaf ? alle.filter((r) => isKomend(r) || (r.doc.datum && sortKey(r.doc.datum) >= vanaf)) : alle;
    const tel = Object.fromEntries(ZOEK_CATS.map(([c]) => [c, c ? binnen.filter((r) => r.doc.menu === c).length : binnen.length]));
    if (cat && !tel[cat]) cat = "";
    const lijst = cat ? binnen.filter((r) => r.doc.menu === cat) : binnen;

    const item = ({ doc: d, termen, ook, sleutel }) => {
      // een treffer in de volledige tekst opent de pagina met die tekst, op de gezochte woorden
      const link = sleutel ? `href="${esc(tekstAdres(d, sleutel, q))}"` : d.extern ? `href="${esc(d.link)}" target="_blank" rel="noopener"` : `href="${esc(d.link)}"`;
      const stem = stemOp(d);
      return `<li>${soortKol(zoekSoortTag(d))}
        <a class="ztitel" ${link}>${Z.markeer(d.titel, termen, esc)}${d.extern ? `<span class="sr-only"> (opent nieuwe pagina)</span>` : ""}</a>
        <div class="zmeta">${zoekDatum(d)}${NIET_SAM.test(d.soort) ? "<span>Niet samengevat</span>" : ""}${d.uitslag || d.ontwerp ? uitslagPill(zoekStatus(d)) : ""}${d.cat === "toezeggingen" ? statusPill(d.status) : ""}${d.niveau === "kort" ? `<span class="badge stil">Kort</span>` : ""}${stem >= VANDAAG ? `<span>Stemming ${esc(dagKort(stem))}</span>` : ""}${d.indiener ? `<span>${esc(d.indiener)}</span>` : ""}${ook && ook.length && d.kamerstuk ? `<span>Kamerstuk ${esc(d.kamerstuk)}</span>` : ""}${d.ministerie ? `<span>${esc(d.ministerie)}</span>` : ""}</div>
        ${sleutel ? `<div class="zfrag" data-volledig="${esc(sleutel)}">Tekst laden</div>` : `<div class="zfrag">${Z.fragment(d, termen, esc)}</div>`}
        ${ook && ook.length ? `<ul class="zook">${ook.map(({ doc: o }) => `<li><span class="muted">Ook:</span> <a href="${esc(o.link)}"${o.extern ? ` target="_blank" rel="noopener"` : ""}>${esc(o.soort)}${o.indiener ? ` ${esc(o.indiener)}` : ""}${o.kamerstuk ? `, Kamerstuk ${esc(o.kamerstuk)}` : ""}${o.extern ? `<span class="sr-only"> (opent nieuwe pagina)</span>` : ""}</a>${o.uitslag ? uitslagPill(zoekStatus(o)) : ""}${o.datum ? `<span class="datum">${fmtKort(o.datum)}</span>` : ""}</li>`).join("")}</ul>` : ""}
        ${d.tags && d.tags.length ? `<div class="ztags">${tagCel(d.tags)}</div>` : ""}
      </li>`;
    };
    const ul = (l) => `<ul class="list zoeklijst">${l.map(item).join("")}</ul>`;
    // zoek je op de naam van een Kamerlid, dan staat dat bovenaan, vóór de stukken
    const leden = cat ? [] : window.MRZoek.ledenBij(q, S.data.kamerleden);
    const ledenBlok = leden.length ? `<section class="zsectie" aria-labelledby="zlid"><h3 id="zlid" class="zkop">${leden.length === 1 ? "Kamerlid" : "Kamerleden"}</h3><div class="card"><ul class="list zoeklijst">${leden.map((l) => `<li>${soortKol(soortTag("Kamerlid", "#kamerleden"))}
        <a class="ztitel" href="${esc(lidHref(l))}">${esc(l.volledig)}</a><div class="zmeta"><span>${esc(l.fracties.at(-1).fractie)}</span>${l.nu ? "" : `<span>Kamerlid tot ${fmtKort(l.fracties.at(-1).tot)}</span>`}</div></li>`).join("")}</ul></div></section>` : "";
    let blokken = ledenBlok, rest = lijst;
    // precies een nummer: dat item staat bovenaan, voor Komt eraan, en niet nog eens in de rest (Tobias, 22 dec 2026)
    const exact = lijst.find((r) => r.exact);
    if (exact) blokken += `<section class="zsectie" aria-labelledby="zexact"><h3 id="zexact" class="zkop">Precies dit nummer</h3><div class="card">${ul([exact])}</div></section>`;
    const komend = lijst.filter((r) => r !== exact && isKomend(r)).sort((a, b) => zoekWanneer(a.doc).localeCompare(zoekWanneer(b.doc)) || b.score - a.score);
    // Komt eraan: wat vanaf vandaag gepland staat (agenda, vergaderingen, stemmingen), eerstvolgende eerst; agenda zonder datum achteraan.
    // Daarna de rest, nieuwste eerst.
    const komendSet = new Set(komend), geweest = lijst.filter((r) => r !== exact && !komendSet.has(r));
    // de drie beste treffers staan boven de lijst op datum, en niet nog eens erin (Tobias)
    const beste = window.MRZoek.beste(uit, geweest);
    if (beste.length) blokken += `<section class="zsectie" aria-labelledby="zbeste"><h3 id="zbeste" class="zkop">Beste treffers</h3><div class="card">${ul(beste)}</div></section>`;
    rest = geweest.filter((r) => !beste.includes(r)).sort((a, b) => (b.doc.datum || "").localeCompare(a.doc.datum || "") || b.score - a.score);
    if (komend.length) {
      const toon = S.zoekKomendAlles ? komend : komend.slice(0, 5);
      blokken += `<section class="zsectie" aria-labelledby="zkomend"><h3 id="zkomend" class="zkop">Komt eraan <span class="n">${nl(komend.length)}</span></h3>
        <div class="card">${ul(toon)}${komend.length > toon.length ? `<div class="kaartvoet"><button type="button" class="knop licht" id="zkomendmeer">Toon alle ${nl(komend.length)}</button></div>` : ""}</div></section>`;
    }
    if (rest.length) {
      const zicht = rest.slice(0, S.zoekMax);
      // per maand, nieuwste eerst
      const groepen = [];
      for (const r of zicht) {
        const m = /^(\d{4})-(\d{2})/.exec(r.doc.datum || "");
        const kop = m ? `${MAANDEN[+m[2] - 1]} ${m[1]}` : "Zonder datum";
        if (!groepen.length || groepen[groepen.length - 1].kop !== kop) groepen.push({ kop, l: [] });
        groepen[groepen.length - 1].l.push(r);
      }
      const inhoud = groepen.map((g) => `<h4 class="zmaand">${esc(hoofd(g.kop))}</h4>${ul(g.l)}`).join("");
      const metKop = komend.length;
      blokken += `<section class="zsectie" aria-labelledby="zeerder">${metKop ? `<h3 id="zeerder" class="zkop">Eerder <span class="n">${nl(rest.length)}</span></h3>` : `<h3 id="zeerder" class="${blokken ? "zkop" : "sr-only"}">Resultaten <span class="n">${nl(rest.length)}</span></h3>`}
        <div class="card">${inhoud}
        ${rest.length > S.zoekMax ? `<div class="kaartvoet"><button type="button" class="knop licht" id="zmeer">Toon meer <span class="n">${nl(rest.length - S.zoekMax)} over</span></button></div>` : ""}</div></section>`;
    }

    // niets gevonden: zeggen waardoor, en wat wel werkt
    const leeg = () => {
      const tips = [];
      const knop = (wijzig, tekst) => `<button type="button" class="chip" data-zzet='${esc(JSON.stringify(wijzig))}'>${tekst}</button>`;
      if (uit.wie) { const n = voegSamen(Z.zoek(q).resultaten).length; if (n) tips.push(`<p>Niets waarbij ${esc(uit.wie.label)} indiener, vragensteller of spreker is. ${knop({ wie: "" }, `Toon alle ${nl(n)} resultaten`)}</p>`); }
      if (periode && alle.length) tips.push(`<p>Niets in deze periode. ${knop({ periode: "" }, `Toon alle ${nl(alle.length)} resultaten`)}</p>`);
      if (!alle.length) {
        if (uit.frasen.length) { const zq = q.replace(/"/g, ""); const n = Z.zoek(zq).resultaten.length; if (n) tips.push(`<p>Niets met precies deze woordgroep. ${knop({ q: zq }, `Zoek zonder aanhalingstekens <span class="n">${nl(n)}</span>`)}</p>`); }
        const sug = Z.suggesties(q);
        const spelling = sug.filter((s) => s.soort === "spelling"), woord = sug.filter((s) => s.soort === "woord");
        if (spelling.length) tips.push(`<p>Bedoelde je ${spelling.map((s) => knop({ q: s.q }, `${esc(s.q)} <span class="n">${nl(s.n)}</span>`)).join(" ")}</p>`);
        if (woord.length) tips.push(`<p>Niets met al deze woorden samen. Wel resultaten voor ${woord.map((s) => knop({ q: s.q }, `${esc(s.q)} <span class="n">${nl(s.n)}</span>`)).join(" ")}</p>`);
        tips.push(`<p class="muted">Zoek op een korter woord, een Kamerstuknummer (bv. <code>36169</code>) of een naam, of kijk per onderwerp:</p>
          <div class="filters">${THEMAS.map((t) => `<a class="chip" href="#onderwerpen/${esc(t.slug)}">${esc(t.label)}</a>`).join("")}</div>`);
      }
      return `<div class="card empty zleeg">${tips.join("") || "Geen resultaten. Probeer een ander of korter woord."}</div>`;
    };

    // ook met resultaten: bij alleen gedeeltelijke treffers of alleen tikfouttreffers een betere spelling voorstellen
    const spelling = binnen.length && (uit.modus === "OR" || uit.tikfout) ? Z.suggesties(q).filter((x) => x.soort === "spelling") : [];
    // weinig treffers op meer woorden samen: ook de losse woorden aanbieden
    const los = !spelling.length && binnen.length && alle.length < 10 && !uit.wie && !uit.frasen.length && !uit.typeFilter
      ? Z.suggesties(q).filter((x) => x.soort === "woord").map((x) => ({ ...x, n: voegSamen(Z.zoek(x.q).resultaten).length })).filter((x) => x.n > alle.length) : [];
    const wieChips = uit.wieOpties.slice(0, 3).map((w) => {
      const aan = uit.wie && uit.wie.k === w.k;
      return `<button type="button" class="chip" data-zwie="${esc(w.k)}" aria-pressed="${aan}" title="Alleen items waarbij ${esc(w.label)} indiener, vragensteller of spreker is">Alleen ${esc(w.label)}${w.fractie ? ` <span class="n">${esc(w.fractie)}</span>` : ""}</button>`;
    }).join("");
    const tekstChip = inTekst.length ? `<button type="button" class="chip" data-ztekst="${metTekst ? 0 : 1}" aria-pressed="${metTekst}" title="Ook waar deze woorden alleen in de tekst van een debat, Kamervraag of brief staan">Ook in de volledige tekst <span class="n">${nl(inTekst.length)}</span></button>` : "";
    const periodeOpen = !!el.querySelector(".facet[open]"); // blijft open na een keuze, zoals elk filter
    el.innerHTML = `
      <div class="zfilterrij">
        <div class="schakelaar" role="group" aria-label="Soort resultaat">
          ${ZOEK_CATS.map(([c, l]) => `<button type="button" data-zcat="${c}" aria-pressed="${cat === c}" ${!tel[c] && c ? "disabled" : ""}>${esc(l)} <span class="n">${nl(tel[c])}</span></button>`).join("")}
        </div>
      </div>
      <div class="zoekkop">
        <div class="zoekkop-l">
          <p class="small muted telregel">${nl(binnen.length)} ${binnen.length === 1 ? "resultaat" : "resultaten"} voor <b>${esc(q)}</b>.
            ${uit.modus === "OR" ? " Niets gevonden met al deze woorden; dit zijn resultaten met een deel ervan." : ""}
            ${uit.typeFilter ? ` Alleen <b>${esc(uit.typeFilter)}</b>, omdat dat woord in je zoekvraag staat.` : ""}
            ${uit.frasen.length && uit.tekst.length > FRASE_MAX ? ` In volledige teksten is deze woordgroep gezocht in de ${nl(FRASE_MAX)} nieuwste.` : ""}
            ${uit.wie ? ` Alleen waar <b>${esc(uit.wie.label)}</b> indiener, vragensteller of spreker is.` : ""}
            ${spelling.length ? ` Bedoelde je ${spelling.map((x) => `<button type="button" class="linkknop" data-zzet='${esc(JSON.stringify({ q: x.q }))}'>${esc(x.q)}</button>`).join(" of ")}?` : ""}
            ${los.length ? ` Zoek ook op ${los.map((x) => `<button type="button" class="linkknop" data-zzet='${esc(JSON.stringify({ q: x.q, cat: "" }))}'>${esc(x.q)}</button> (${nl(x.n)})`).join(" of ")}.` : ""}</p>
          ${wieChips || tekstChip ? `<div class="agendamodus" role="group" aria-label="Persoon, fractie of volledige tekst">${wieChips}${tekstChip}</div>` : ""}
        </div>
        <details class="facet${periodeOpen ? " al-open" : ""}"${periodeOpen ? " open" : ""}>
          <summary>${periode ? `<span class="facet-n">${esc(ZOEK_PERIODES.find(([p]) => p === periode)[1])}</span>` : "Periode"}</summary>
          <div class="facet-menu rechts" role="radiogroup" aria-label="Periode">${ZOEK_PERIODES.map(([p, l]) => `<label><input type="radio" name="zperiode" value="${p}"${periode === p ? " checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>
        </details>
      </div>
      ${lijst.length ? blokken : ledenBlok + leeg()}`;
    const houdFocus = (sel) => { const b = $(sel); if (b) b.focus({ preventScroll: true }); };
    el.querySelectorAll("[data-zcat]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); zetZoek({ cat: b.dataset.zcat }); houdFocus(`button[data-zcat="${b.dataset.zcat}"]`); }));
    el.querySelector(".facet").addEventListener("change", (e) => { zetZoek({ periode: e.target.value }); houdFocus("[name=zperiode]:checked"); });
    el.querySelectorAll("[data-zwie]").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.zwie; zetZoek({ wie: uit.wie && uit.wie.k === k ? "" : k }); houdFocus(`[data-zwie="${k}"]`); }));
    el.querySelectorAll("[data-ztekst]").forEach((b) => b.addEventListener("click", () => { zetZoek({ tekst: b.dataset.ztekst }); houdFocus("[data-ztekst]"); }));
    vulFragmenten(el, Z, q);
    el.querySelectorAll("[data-zzet]").forEach((b) => b.addEventListener("click", () => { const w = JSON.parse(b.dataset.zzet); if (w.q != null) $("#zoekveld").value = w.q; zetZoek(w); }));
    const meer = $("#zmeer"); if (meer) meer.addEventListener("click", () => { S.zoekMax += 30; renderZoekResultaten(); });
    const km = $("#zkomendmeer"); if (km) km.addEventListener("click", () => { S.zoekKomendAlles = true; renderZoekResultaten(); });
  }

  window.MRZoekpagina = { zoeken, renderZoekResultaten, bindZoekveld, zoekVraag };
})();
