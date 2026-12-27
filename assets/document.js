/* MilieuRadar: documentweergave. Opent pdf (pdf.js) en Word (docx-preview, JSZip) uit het gegevensmagazijn van de Kamer in
   een venster; de bibliotheken in vendor/ worden pas geladen bij het eerste document. Zie assets/CLAUDE.md, "Documentweergave".
   de pagina's gebruiken docKnop(), docRegel() en mlinks(); een klik op .doclees opent het venster. Daarnaast de tekst van moties en
   amendementen in een uitgeklapte rij (tekstBlok(), vulTeksten(); data/tk/teksten.json). */
(function () {
  "use strict";
  const { S, $, esc, nl, fmtKort, ico, extLink, citeerKnop, tekstKnop, DEEL_PLEK, laadTeksten, laadVolledig, zaakVanNr, zoekInvoer, zetVeld } = window.MRKern;

  // Documentweergave: pdf (pdf.js) en Word (docx-preview) rechtstreeks uit de open data van de Kamer.
  // Het gegevensmagazijn staat ophalen vanaf elke site toe (CORS), maar niet tonen in een iframe.
  const DOC_URL = (docId) => `https://gegevensmagazijn.tweedekamer.nl/OData/v4/2.0/Document/${encodeURIComponent(docId)}/resource`;
  const DOWNLOAD_URL = (dnr) => `https://www.tweedekamer.nl/downloads/document?id=${encodeURIComponent(dnr)}`;
  const downloadUrl = (d) => (d.id || d.document ? DOWNLOAD_URL(d.id || d.document) : DOC_URL(d.docId));
  const LEESBAAR = new Set(["PDF", "DOCX"]);
  // knop die het document opent; d: {docId, bestand, id (D-nummer), titel, link}
  const leesbaar = (d) => !!(d && d.docId && LEESBAAR.has(d.bestand));
  const docData = (d) => `data-doc="${esc(d.docId)}" data-bestand="${esc(d.bestand)}" data-dnr="${esc(d.id || d.document || "")}" data-titel="${esc(d.titel || "")}" data-link="${esc(d.link || "")}"${d.verwijzing ? ` data-verwijzing="${esc(d.verwijzing)}"` : ""}`;
  const docKnop = (d, label, stijl) => (leesbaar(d) ? `<button type="button" class="doclees knop ${stijl}" ${docData(d)}>${esc(label)}</button>` : "");
  // document in een lijst: de link opent het venster, het woord Download erachter slaat het bestand op; zonder leesbaar document een gewone link
  const docRegel = (d, label, na = "") => (leesbaar(d)
    ? `<a class="doclees" href="${esc(d.link || DOC_URL(d.docId))}" aria-haspopup="dialog" ${docData(d)}>${esc(label)}</a>${na} <a class="download" href="${esc(downloadUrl(d))}" target="_blank" rel="noopener" aria-label="Download ${esc(d.titel || label)}" title="Download">${ico("download")}</a>`
    : `${extLink(d.link, label)}${na}`);
  // knoppenrij in de details: precies één bosgroene knop (stijl "" bij docKnop); zonder leesbaar document is dat de eerste link
  const alsKnop = (links) => links.replaceAll("<a ", `<a class="knop licht" `); // de andere links zijn tweede knoppen (Tobias, 22 dec 2026)
  // tussen de eigen knoppen en de andere links komen Kopieer verwijzing en Kopieer link (metDeel() in kern.js)
  const mlinks = (knoppen, links, cls = "") => `<div class="mlinks${cls}">${knoppen ? `${knoppen}${DEEL_PLEK}${alsKnop(links)}` : alsKnop(links).replace("knop licht", "knop").replace(/<\/a>|$/, (a) => a + DEEL_PLEK)}</div>`;
  let pdfjs = null, viewerToken = 0;
  async function pdfLib() {
    if (!pdfjs) {
      pdfjs = await import(new URL("assets/vendor/pdf.min.mjs", location.href).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("assets/vendor/pdf.worker.min.mjs", location.href).href;
    }
    return pdfjs;
  }
  const laadScript = (src) => new Promise((ok, fout) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fout; document.head.append(s); });
  function viewer() {
    let dlg = $("#docview");
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.id = "docview"; dlg.className = "docview"; dlg.setAttribute("aria-labelledby", "dv-titel");
    dlg.innerHTML = `<div class="dv-kop"><div class="dv-kopt"><p class="dv-meta" id="dv-meta"></p><h2 id="dv-titel"></h2></div>
      <div class="dv-acties" id="dv-acties"></div>
      <button type="button" class="dv-sluit" aria-label="Sluiten" data-dvsluit>${ico("x")}</button></div>
      <div class="dv-body" id="dv-body" tabindex="-1"></div>`;
    document.body.append(dlg);
    dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-dvsluit]")) dlg.close(); });
    dlg.addEventListener("close", () => { viewerToken++; document.documentElement.classList.remove("dv-open"); setTimeout(() => { if (!dlg.open) $("#dv-body").innerHTML = ""; }, 200); }); // leeg na het vervagen (--d-menu)
    return dlg;
  }
  // Word-weergave als in Word (Tobias, 24 nov 2026): lettertype, grootte, vet, cursief, onderstreept en uitlijning uit het
  // document (docx-preview); Kamervragen genummerd, voetnoten bij de tekst, vanaf 3 tussenkoppen een inhoud in de zijbalk.
  // briefhoofd en voettekst staan op hun plek in Word (Tobias, 25 nov 2026)
  const DOCX_OPTIES = { className: "dvw", renderAltChunks: false, ignoreLastRenderedPageBreak: false, useBase64URL: true };
  // Carlito heeft de letterbreedtes van Calibri (Google Fonts, pas bij het eerste Word-document; Tobias, 25 nov 2026)
  const CARLITO = "https://fonts.googleapis.com/css2?family=Carlito:ital,wght@0,400;0,700;1,400;1,700&display=swap";
  let carlito;
  const laadCarlito = () => (carlito ||= new Promise((klaar) => {
    const l = Object.assign(document.createElement("link"), { rel: "stylesheet", href: CARLITO, onload: klaar, onerror: klaar });
    document.head.append(l);
  }).then(() => Promise.allSettled(["", "bold ", "italic ", "italic bold "].map((w) => document.fonts.load(`${w}16px Carlito`)))));
  const metTerugval = (f) => `${f.trim()}, ${/calibri|aptos/i.test(f) ? "Carlito" : /cambria/i.test(f) ? "Georgia" : "Verdana"}, sans-serif`;
  // Word rekent een regelafstand over de natuurlijke regelhoogte van het lettertype, css over de lettergrootte
  const regelhoogte = (f) => (/^\W*(arial|times)/i.test(f) ? 1.15 : /^\W*cambria/i.test(f) ? 1.17 : 1.22);
  const VOETNOOT = /voetnoot|footnote|eindnoot|endnote/i;
  // het bestand klaarmaken voor docx-preview: dat neemt ook het Aziatische lettertype (eastAsia) over als gewoon lettertype,
  // en kent geen grafieken; die krijgen een merkteken en worden na het tekenen een svg (wordGrafiek)
  // kop- en voettekst: paginanummers en zwevende kaders krijgen een merkteken, want docx-preview kent ze niet (kaderPlek)
  function kopVooraf(t) {
    const x = new DOMParser().parseFromString(t, "application/xml"), W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const alle = (el, naam) => [...el.getElementsByTagNameNS(W, naam)], at = (el, naam) => el?.getAttributeNS(W, naam) || "";
    const merk = (p, tekst) => {
      const r = x.createElementNS(W, "w:r"), w = x.createElementNS(W, "w:t");
      w.textContent = `@@${tekst}@@`; r.append(w);
      const na = alle(p, "pPr")[0];
      if (na?.parentNode === p) na.after(r); else p.prepend(r);
    };
    const plek = (soort, b, h, hor, ver, kx, ky) => `kader:${[soort, b, h, hor, ver, kx, ky].join(":")}`;
    // <w:fldSimple> is een veld in één element
    for (const f of alle(x, "fldSimple")) {
      const code = at(f, "instr").match(/\b(PAGE|NUMPAGES|SECTIONPAGES)\b/)?.[1], w = alle(f, "t");
      if (code && w.length) { w.forEach((y) => { y.textContent = ""; }); w[0].textContent = code === "PAGE" ? "@@blad@@" : "@@bladen@@"; }
      if (code) f.replaceWith(...f.children);
    }
    for (const fr of alle(x, "framePr")) {
      const p = fr.parentNode.parentNode;
      if (p.localName === "p") merk(p, plek("p", at(fr, "w"), at(fr, "h"), at(fr, "hAnchor"), at(fr, "vAnchor"), at(fr, "x"), at(fr, "y")));
    }
    for (const tp of alle(x, "tblpPr")) {
      const p = alle(tp.parentNode.parentNode, "p")[0];
      if (p) merk(p, plek("t", "", "", at(tp, "horzAnchor"), at(tp, "vertAnchor"), at(tp, "tblpX"), at(tp, "tblpY")));
      tp.remove();
    }
    let veld = null;
    for (const r of alle(x, "r")) {
      const kind = (naam) => [...r.children].find((k) => k.localName === naam); // niet dieper: een tekstvak zit ook in een run
      const c = kind("fldChar"), tekst = kind("t"), code = kind("instrText")?.textContent.match(/\b(PAGE|NUMPAGES|SECTIONPAGES)\b/)?.[1];
      if (c && at(c, "fldCharType") !== "separate") veld = at(c, "fldCharType") === "begin" ? {} : null;
      else if (code && veld) veld.code = code;
      else if (veld?.code && tekst) { tekst.textContent = veld.klaar ? "" : veld.code === "PAGE" ? "@@blad@@" : "@@bladen@@"; veld.klaar = true; }
    }
    return new XMLSerializer().serializeToString(x);
  }
  // tekstvak met "boven en onder" als terugloop: docx-preview zet het zwevend over de tekst eronder;
  // hier wordt het een kader (tabel met één cel) in de tekststroom, direct na zijn alinea, zoals Word het toont
  function tekstvakInStroom(t) {
    const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", x = new DOMParser().parseFromString(t, "application/xml");
    const eerste = (el, naam) => el.getElementsByTagNameNS("*", naam)[0];
    for (const ac of [...x.getElementsByTagNameNS("*", "AlternateContent")]) {
      const inhoud = ac.getElementsByTagNameNS(W, "txbxContent")[0];
      let p = ac.parentNode;
      while (p && p.localName !== "p") p = p.parentNode;
      if (!eerste(ac, "wrapTopAndBottom") || !inhoud || !p) continue;
      const b = Math.round((+eerste(ac, "extent")?.getAttribute("cx") || 0) / 635), ln = eerste(ac, "ln"); // EMU naar twips
      const lijn = ln && !eerste(ln, "noFill") ? `w:val="single" w:sz="${Math.max(2, Math.round((+ln.getAttribute("w") || 12700) / 1587.5))}" w:space="0" w:color="${eerste(ln, "srgbClr")?.getAttribute("val") || "000000"}"` : `w:val="nil"`;
      const tbl = new DOMParser().parseFromString(`<w:tbl xmlns:w="${W}"><w:tblPr><w:tblW w:w="${b}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right"].map((k) => `<w:${k} ${lijn}/>`).join("")}</w:tblBorders><w:tblCellMar><w:top w:w="72" w:type="dxa"/><w:left w:w="144" w:type="dxa"/><w:bottom w:w="72" w:type="dxa"/><w:right w:w="144" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${b}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${b}" w:type="dxa"/></w:tcPr></w:tc></w:tr></w:tbl>`, "application/xml").documentElement;
      eerste(tbl, "tc").append(...inhoud.childNodes);
      p.after(x.importNode(tbl, true));
      ac.remove();
    }
    return new XMLSerializer().serializeToString(x);
  }
  async function docxVooraf(buffer) {
    const zip = await window.JSZip.loadAsync(buffer), grafieken = [];
    const lees = (pad) => zip.file(pad)?.async("string");
    const xml = async (pad) => { const t = await lees(pad); return t && new DOMParser().parseFromString(t, "application/xml"); };
    const rels = await xml("word/_rels/document.xml.rels"), thema = await xml("word/theme/theme1.xml");
    const relatie = new Map([...(rels?.querySelectorAll("Relationship") || [])].map((x) => [x.getAttribute("Id"), x.getAttribute("Target")]));
    for (const f of zip.file(/^word\/[\w-]+\.xml$/)) {
      let t = (await f.async("string")).replace(/<w:rFonts\b[^>]*>/g, (x) => x.replace(/ w:eastAsia(Theme)?="[^"]*"/g, ""));
      if (f.name === "word/document.xml") {
        t = t.replace(/<w:drawing>(?:(?!<\/w:drawing>)[\s\S])*?<\/w:drawing>/g, (x) => {
          const id = x.match(/<c:chart\b[^>]*\br:id="([^"]+)"/)?.[1];
          if (!id) return x;
          const [, b, h] = x.match(/<wp:extent cx="(\d+)" cy="(\d+)"/) || [0, 5486400, 2743200];
          grafieken.push({ id, b: b / 9525, h: h / 9525 });
          return `<w:t>@@grafiek${grafieken.length - 1}@@</w:t>`;
        });
        if (t.includes("<wp:wrapTopAndBottom") && t.includes("<w:txbxContent")) t = tekstvakInStroom(t);
      }
      if (/\/(header|footer)\d*\.xml$/.test(f.name) || (f.name === "word/document.xml" && t.includes("<w:framePr"))) t = kopVooraf(t);
      zip.file(f.name, t);
    }
    for (const g of grafieken) g.xml = await xml(`word/${relatie.get(g.id)}`);
    return { bestand: await zip.generateAsync({ type: "arraybuffer" }), grafieken, thema };
  }
  // lijngrafiek uit Word, met de waarden, kleuren en assen uit het bestand
  // shortcut: alleen lijngrafieken (de enige soort in de bijlagen van nov 2026); andere soorten krijgen een zin
  function wordGrafiek({ xml, b, h }, thema) {
    const kind = (el, naam) => [...(el?.children || [])].find((x) => x.localName === naam);
    const alle = (el, naam) => [...(el?.getElementsByTagNameNS("*", naam) || [])];
    const val = (el, naam) => alle(el, naam)[0]?.getAttribute("val");
    const lijn = alle(xml, "lineChart")[0], soorten = [...(alle(xml, "plotArea")[0]?.children || [])].filter((x) => /Chart$/.test(x.localName));
    if (!lijn || soorten.length !== 1 || val(lijn, "grouping") !== "standard") return `<em>Deze grafiek kan hier niet worden getoond; hij staat in het bestand (Download).</em>`;
    const punten = (el) => alle(el, "pt").map((p) => ({ i: +p.getAttribute("idx"), v: alle(p, "v")[0]?.textContent, code: p.getAttribute("formatCode") || alle(el, "formatCode")[0]?.textContent || "" }));
    const kleur = (ln) => {
      const k = alle(ln, "srgbClr")[0]?.getAttribute("val"), sch = alle(ln, "schemeClr")[0]?.getAttribute("val");
      const hex = k || (sch && alle(alle(thema, sch)[0], "srgbClr")[0]?.getAttribute("val"));
      return /^[\da-f]{6}$/i.test(hex || "") ? `#${hex}` : "currentColor";
    };
    const reeksen = alle(lijn, "ser").map((s) => {
      const ln = alle(kind(s, "spPr"), "ln")[0];
      return { naam: alle(kind(s, "tx"), "v")[0]?.textContent || "", kleur: kleur(ln), streep: /dash/i.test(val(ln, "prstDash") || ""), cat: punten(kind(s, "cat")), ps: punten(kind(s, "val")).map((p) => ({ i: p.i, y: +p.v })).filter((p) => Number.isFinite(p.y)) };
    });
    const ys = reeksen.flatMap((s) => s.ps.map((p) => p.y));
    if (!ys.length) return "";
    const datum = (n) => new Date(Date.UTC(1899, 11, 30) + n * 864e5);
    const isDatum = (c) => /[dmy]/i.test(c.code.replace(/general|"[^"]*"/gi, "")) && Number.isFinite(+c.v);
    const cats = new Map((reeksen.find((s) => s.cat.length)?.cat || []).map((c) => [c.i, c])), n = Math.max(...reeksen.flatMap((s) => s.ps.map((p) => p.i))) + 1;
    const opDatum = alle(xml, "dateAx").length && [...cats.values()].every(isDatum);
    // de as begint bij 0, zoals in Word, behalve als de waarden dicht bij elkaar liggen
    const as = alle(xml, "valAx")[0], hoog = Math.max(...ys), laag = Math.min(...ys);
    const ruw = (hoog - (laag > hoog * 5 / 6 ? laag : Math.min(0, laag))) / 5 || 1, tien = 10 ** Math.floor(Math.log10(ruw));
    const stap = +(val(as, "majorUnit") || [1, 2, 5, 10].find((x) => x * tien >= ruw * 0.999) * tien);
    const y0 = +(val(as, "min") ?? Math.floor((laag > hoog * 5 / 6 ? laag : Math.min(0, laag)) / stap) * stap), y1 = +(val(as, "max") ?? Math.ceil(hoog / stap - 1e-9) * stap);
    const code = alle(as, "numFmt")[0]?.getAttribute("formatCode") || "", pct = code.includes("%"), dec = Math.max(0, -Math.floor(Math.log10(stap * (pct ? 100 : 1)) + 1e-9));
    const getal = (v) => `${code.includes("€") ? "€ " : ""}${(pct ? v * 100 : v).toLocaleString("nl-NL", { minimumFractionDigits: code.includes("€") ? Math.max(2, dec) : dec, maximumFractionDigits: Math.max(2, dec) })}${pct ? "%" : ""}`;
    const x0 = 56, x1 = b - 24, yb = h - 64, yt = 16;
    const px = (i) => { if (!opDatum) return x0 + ((i + 0.5) / n) * (x1 - x0); const d = [...cats.values()].map((c) => +c.v), a = Math.min(...d), z = Math.max(...d); return x0 + ((+cats.get(i)?.v - a) / (z - a || 1)) * (x1 - x0); };
    const py = (y) => yb - ((y - y0) / (y1 - y0 || 1)) * (yb - yt);
    const raster = Array.from({ length: Math.round((y1 - y0) / stap) + 1 }, (_, k) => y0 + k * stap)
      .map((v) => `<line x1="${x0}" x2="${x1}" y1="${py(v)}" y2="${py(v)}"/><text x="${x0 - 8}" y="${py(v) + 4}" text-anchor="end">${esc(getal(v))}</text>`).join("");
    let vorige = -Infinity;
    const assen = [...cats.values()].map((c) => {
      const x = px(c.i);
      if (x - vorige < 80) return ""; // labels die elkaar raken vallen weg
      vorige = x;
      return `<text x="${x}" y="${yb + 20}" text-anchor="middle">${esc(isDatum(c) ? fmtKort(datum(+c.v).toISOString().slice(0, 10)) : c.v)}</text>`;
    }).join("");
    const lijnen = reeksen.map((s) => `<polyline points="${s.ps.map((p) => `${px(p.i).toFixed(1)},${py(p.y).toFixed(1)}`).join(" ")}" stroke="${s.kleur}"${s.streep ? ` stroke-dasharray="8 4"` : ""}/>`).join("");
    const legenda = reeksen.map((s) => `<span><svg viewBox="0 0 24 4" width="24" height="4" aria-hidden="true"><line x2="24" y1="2" y2="2" stroke="${s.kleur}" stroke-width="3"${s.streep ? ` stroke-dasharray="6 3"` : ""}/></svg>${esc(s.naam)}</span>`).join("");
    return `<span class="dv-grafiek"><svg viewBox="0 0 ${b} ${h - 28}" role="img" aria-label="Lijngrafiek: ${esc(reeksen.map((s) => s.naam).join(", "))}"><g class="raster">${raster}</g>${assen}<g class="lijnen">${lijnen}</g></svg><span class="dv-legenda">${legenda}</span></span>`;
  }
  // paginanummers invullen en zwevende kaders van het briefhoofd zetten waar ze in Word staan (merktekens uit kopVooraf)
  function kaderPlek(sec, blad, bladen) {
    const c = getComputedStyle(sec), px = (tw) => `${(+tw || 0) / 15}px`;
    for (const sp of [...sec.querySelectorAll("span")].filter((x) => !x.children.length && x.textContent.includes("@@"))) {
      const m = sp.textContent.match(/@@kader:([^@]*)@@/);
      sp.textContent = sp.textContent.replace("@@blad@@", blad).replace("@@bladen@@", bladen).replace(/@@kader:[^@]*@@/, "");
      if (!m) continue;
      const [, b, , hor, ver, x, y] = m[1].split(":");
      const el = sp.closest("table") || sp.closest("p");
      if (el.closest(".dv-kader")) continue;
      // kaderalinea's met dezelfde plek horen bij elkaar: de volgende schuift in het kader van de vorige
      const vorig = el.previousElementSibling;
      if (vorig?.classList.contains("dv-kader") && vorig.dataset.plek === m[1]) { vorig.append(el); continue; }
      const kader = document.createElement("div");
      kader.className = "dv-kader"; kader.dataset.plek = m[1];
      const links = hor === "page" ? "0px" : c.paddingLeft;
      kader.style.left = `calc(${links} + ${px(x)})`;
      if (b) kader.style.width = px(b);
      if (ver === "page") kader.style.top = px(y);
      else if (ver === "margin") kader.style.top = `calc(${c.paddingTop} + ${px(y)})`;
      el.before(kader); kader.append(el);
    }
    // tekstvakken: "ten opzichte van de pagina" staat wel in de stijl, maar css kent het niet
    for (const vak of sec.querySelectorAll("svg[style*='mso-position']")) {
      const stijl = vak.getAttribute("style");
      if (/horizontal-relative:page/.test(stijl)) vak.style.left = "0";
      if (/vertical-relative:page/.test(stijl)) vak.style.top = "0";
    }
  }
  function docxHerstel(art, grafieken, thema) {
    for (const sp of art.querySelectorAll("span")) {
      const m = !sp.children.length && sp.textContent.match(/^@@grafiek(\d+)@@$/);
      if (m && grafieken[m[1]]) sp.outerHTML = wordGrafiek(grafieken[m[1]], thema);
    }
    for (const st of art.querySelectorAll("style")) {
      st.textContent = st.textContent
        // docx-preview geeft de standaardstijl alleen aan de alinea, niet aan de tekst erin: dan wint het lettertype van docDefaults
        .replace(/\.dvw p, (p\.[\w-]+) span \{/g, ".dvw p, .dvw p span, $1 span {")
        .replace(/\.dvw span \{(?=\s*font-family)/, ".dvw, .dvw span {")
        // "minstens 12pt" werd "100% + 12pt"
        .replace(/calc\(100% \+ ([\d.]+pt)\)/g, "max(1.2em, $1)")
        .replace(/line-height: ([\d.]+);/g, "line-height: calc($1 * var(--lr, 1.22));")
        .replace(/font-family: ([^;}]+);/g, (_, f) => `font-family: ${metTerugval(f)};`);
    }
    for (const el of art.querySelectorAll("*")) {
      if (/^(SCRIPT|IFRAME|OBJECT|EMBED|LINK|META|FORM|INPUT|BUTTON)$/i.test(el.tagName)) { el.remove(); continue; }
      for (const a of [...el.attributes]) {
        if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !/^(https?:|mailto:|#|data:image\/)/i.test(a.value))) el.removeAttribute(a.name);
      }
      if (el.tagName === "A" && /^(https?:|mailto:)/i.test(el.getAttribute("href") || "")) { el.target = "_blank"; el.rel = "noopener"; }
      if (el.style?.fontFamily) el.style.fontFamily = metTerugval(el.style.fontFamily);
      if (el.style?.lineHeight.includes("100% +")) el.style.lineHeight = el.style.lineHeight.replace(/calc\(100% \+ ([\d.]+pt)\)/, "max(1.2em, $1)");
      else if (/^[\d.]+$/.test(el.style?.lineHeight)) el.style.lineHeight = `calc(${el.style.lineHeight} * var(--lr, 1.22))`;
    }
    for (const p of art.querySelectorAll("p")) {
      // een regeleinde aan het eind van een alinea is in Word een witregel, in html niet
      let eind = p.lastChild;
      while (eind?.lastChild) eind = eind.lastChild;
      if (eind?.nodeName === "BR" && p.textContent.trim()) eind.after(document.createElement("br"));
      const sp = [...p.querySelectorAll("span")].find((x) => !x.children.length && x.textContent.trim());
      if (sp) p.style.setProperty("--lr", regelhoogte(getComputedStyle(sp).fontFamily));
    }
    const bladen = [...art.querySelectorAll("section.dvw")].filter((sec) => {
      const leeg = !sec.textContent.trim() && !sec.querySelector("img, svg");
      if (leeg) sec.remove();
      return !leeg;
    });
    for (const [i, sec] of bladen.entries()) {
      kaderPlek(sec, i + 1, bladen.length);
      const c = getComputedStyle(sec), tekst = Math.round(sec.offsetWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight));
      // wat in Word in de brede marge hangt (inhoudsopgave), begint hier op de tekstlijn
      for (const p of sec.querySelectorAll(":scope > article p")) {
        const k = getComputedStyle(p);
        if (parseFloat(k.textIndent) + parseFloat(k.marginInlineStart) < -24) p.style.textIndent = `${-parseFloat(k.marginInlineStart)}px`;
      }
      // bijgesneden figuur: docx-preview vergroot vanuit het midden, waardoor hij naast zijn plek valt
      for (const img of sec.querySelectorAll("img")) {
        const [t, r, b, l] = (img.style.clipPath.match(/[\d.]+(?=%)/g) || []).map(Number);
        if (l != null) img.style.transformOrigin = `${(l / (l + 100 - r) || 0) * 100}% ${(t / (t + 100 - b) || 0) * 100}%`;
      }
      // figuren en tabellen breder dan de tekst: kleiner, in verhouding
      for (const img of sec.querySelectorAll("img")) if (img.offsetWidth > tekst) (img.parentElement.tagName === "DIV" ? img.parentElement : img).style.zoom = tekst / img.offsetWidth;
      for (const t of sec.querySelectorAll(":scope > article table")) if (!t.parentElement.closest("table") && t.offsetWidth > tekst) t.style.zoom = tekst / t.offsetWidth;
    }
  }
  function wordExtra(body) {
    const art = body.querySelector(".dv-docx");
    const tekstVan = (p) => [...p.querySelectorAll("span")].filter((x) => !x.querySelector("span") && x.textContent.trim());
    // Kamervragen verwijzen vaak naar een nummering die niet in het bestand zit: dan zelf nummeren
    // shortcut: herkend aan de aanhef; uitbreiden als een ander soort stuk ook genummerd moet
    if (/Vragen van (het lid|de leden)/.test(art.querySelector("section")?.textContent.slice(0, 800))) {
      for (const p of art.querySelectorAll('p[class*="dvw-num-"]')) {
        if (p.textContent.trim() && getComputedStyle(p, "::before").content === "none") p.classList.add("dv-nr");
      }
    }

    // voetnoten: klik of muis op het cijfer toont de noot eronder; de lijst onderaan blijft staan
    // docx-preview geeft verwijzing en noot geen id: koppelen op volgorde binnen een blad
    // docx-preview begint elke sectie weer bij 1; Word nummert door (shortcut: w:numRestart negeren, nog niet gezien)
    let nr = 0;
    for (const sec of art.querySelectorAll("section.dvw")) {
      const noten = [...sec.querySelectorAll(":scope > ol > li")];
      const refs = [...sec.querySelectorAll("article sup")].filter((x) => /^\d+$/.test(x.textContent.trim()) && VOETNOOT.test(x.closest("span[class]")?.className || ""));
      refs.forEach((x, i) => { x.textContent = nr + i + 1; });
      if (noten.length) noten[0].parentElement.start = nr + 1;
      noten.forEach((li) => { const s = getComputedStyle(li.querySelector("span:not(:empty)") || li); li.style.fontFamily = s.fontFamily; li.style.fontSize = s.fontSize; }); // het cijfer in de letter van de noot
      nr += refs.length;
      if (refs.length !== noten.length) continue; // liever geen kaartje dan de verkeerde noot
      refs.forEach((x, i) => { x._noot = noten[i]; x.classList.add("dv-ref"); x.tabIndex = 0; });
    }
    const isRef = (el) => el.closest?.("sup.dv-ref");
    let noot = null, timer = 0;
    const sluit = () => { clearTimeout(timer); noot?.remove(); noot = null; };
    const toon = (a) => {
      if (noot && noot._van === a) return;
      sluit();
      noot = document.createElement("div");
      noot.className = "dv-noot dvw"; noot._van = a;
      noot.innerHTML = a._noot.innerHTML;
      const ra = a.getBoundingClientRect(), rb = art.getBoundingClientRect();
      noot.style.setProperty("--x", `${Math.round(Math.min(ra.left - rb.left, rb.width - 440))}px`);
      noot.style.setProperty("--y", `${Math.round(ra.bottom - rb.top + 4)}px`);
      art.append(noot);
    };
    art.addEventListener("click", (e) => {
      const a = isRef(e.target);
      if (a) toon(a); else if (!e.target.closest(".dv-noot")) sluit();
      // verwijzing binnen het document: geen hashwissel, die zou de router laten springen
      const hier = e.target.closest('a[href^="#"]');
      if (hier) { e.preventDefault(); art.querySelector(`#${CSS.escape(hier.getAttribute("href").slice(1))}`)?.scrollIntoView({ block: "start" }); }
    });
    art.addEventListener("mouseover", (e) => { const a = isRef(e.target); if (a || e.target.closest(".dv-noot")) { clearTimeout(timer); if (a) toon(a); } });
    art.addEventListener("mouseout", (e) => { if (isRef(e.target) || e.target.closest(".dv-noot")) { clearTimeout(timer); timer = setTimeout(sluit, 250); } });
    body.onkeydown = (e) => { if (e.key === "Escape" && noot) { e.preventDefault(); sluit(); } else if (e.key === "Enter" && isRef(e.target)) toon(isRef(e.target)); };

    // inhoud: koppen, of alinea's die alleen vette tekst zijn (tussenkoppen in Kamerbrieven)
    const koppen = [...art.querySelectorAll("section.dvw > article p")].filter((el) => {
      const t = el.textContent.trim();
      if (!t || el.closest("table, li, .dv-kader") || /dvw_(inhopg|toc)\d/i.test(el.className)) return false; // vette cellen, noten en de inhoudsopgave zijn geen tussenkop
      if (/dvw_(kop|heading)-?\d/i.test(el.className) || el.querySelector('[id^="_Toc"]')) return true; // _Toc: hier wijst de inhoudsopgave naar
      return t.length < 120 && /[a-z]{3}/.test(t) && tekstVan(el).every((x) => getComputedStyle(x).fontWeight >= 600);
    });
    if (koppen.length < 3) return;
    koppen.forEach((k, i) => { k.id = `dv-k${i}`; });
    art.insertAdjacentHTML("beforebegin", `<nav class="dv-inhoud" aria-label="Inhoud van het document"><p class="dv-inhoud-kop">Inhoud</p><ol>${koppen.map((k, i) =>
      `<li><a href="#dv-k${i}">${esc(k.textContent.trim())}</a></li>`).join("")}</ol></nav>`);
    body.classList.add("met-inhoud");
    const links = [...body.querySelectorAll(".dv-inhoud a")];
    body.querySelector(".dv-inhoud").addEventListener("click", (e) => {
      const a = e.target.closest("a");
      if (!a) return;
      e.preventDefault(); // geen hashwissel: die zou de router laten springen
      art.querySelector(a.getAttribute("href")).scrollIntoView({ block: "start" });
    });
    // de kop die nu bovenaan in beeld is licht op
    const markeer = () => {
      const top = body.getBoundingClientRect().top + 48;
      let i = -1; // boven de eerste kop: niets
      koppen.forEach((k, j) => { if (k.getBoundingClientRect().top <= top) i = j; });
      links.forEach((a, j) => (j === i ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    };
    body.onscroll = markeer;
    markeer();
  }
  async function toonDocument(k) {
    const dlg = viewer(), token = ++viewerToken;
    const { doc, bestand, dnr, titel, link, verwijzing } = k.dataset;
    // een knop in de rij van het stuk zelf citeert zoals die rij; een ander document heeft zijn eigen verwijzing, of titel en nummer
    const citaat = verwijzing || k.closest(".mlinks")?.querySelector('[data-deel="citeer"]')?.dataset.tekst || `"${titel || "Document"}"${dnr ? `, document ${dnr}` : ""}`;
    const body = $("#dv-body");
    $("#dv-titel").textContent = titel || "Document";
    $("#dv-meta").textContent = [bestand, dnr].filter(Boolean).join(" · ");
    $("#dv-acties").innerHTML = alsKnop(`${dnr ? extLink(DOWNLOAD_URL(dnr), "Download") : extLink(DOC_URL(doc), "Download")}${link ? extLink(link, "Op tweedekamer.nl") : ""}`) + citeerKnop(citaat);
    body.classList.remove("met-inhoud"); body.onscroll = body.onkeydown = null;
    document.documentElement.classList.add("dv-open");
    if (!dlg.open) {
      // het venster groeit uit de knop waarop is geklikt (en krimpt daar weer naartoe); plek berekend zonder layout van het venster
      const b = k.getBoundingClientRect(), vw = document.documentElement.clientWidth, w = Math.min(960, vw - 48);
      dlg.style.setProperty("--dv-oorsprong", `${Math.round(b.left + b.width / 2 - (vw - w) / 2)}px ${Math.round(b.top + b.height / 2 - 24)}px`);
      dlg.showModal();
    }
    // omtrek van het eerste blad (A4) op de plek waar het komt, zodat er niets verspringt
    const breed = Math.min(body.clientWidth - 48, 860);
    body.innerHTML = `<div class="dv-paginas"><div class="dv-pagina dv-laden" role="status" style="--w:${breed}px;--h:${Math.round(breed * 297 / 210)}px">Document laden</div></div>`;
    body.focus({ preventScroll: true });
    const fout = (melding) => { if (token === viewerToken) body.innerHTML = `<div class="dv-fout" role="status"><p>${melding}</p><p>${extLink(dnr ? DOWNLOAD_URL(dnr) : DOC_URL(doc), "Download het bestand")}${link ? ` of ${extLink(link, "bekijk het op tweedekamer.nl")}` : ""}.</p></div>` };
    // de server van de Kamer geeft bij een storing geen fout maar helemaal geen antwoord; komt het document alsnog, dan vervangt het de melding
    const wacht = setTimeout(() => fout("De documentserver van de Tweede Kamer reageert nu traag of niet."), 8000);
    try {
      if (bestand === "DOCX") {
        if (!window.JSZip) await laadScript("assets/vendor/jszip.min.js");
        if (!window.docx) await laadScript("assets/vendor/docx-preview.min.js");
        const r = await fetch(DOC_URL(doc));
        if (!r.ok) throw new Error(r.status);
        await laadCarlito();
        const art = document.createElement("article");
        art.className = "dv-docx";
        const { bestand: klaar, grafieken, thema } = await docxVooraf(await r.arrayBuffer());
        await window.docx.renderAsync(klaar, art, null, DOCX_OPTIES);
        if (token !== viewerToken) return;
        body.replaceChildren(art);
        docxHerstel(art, grafieken, thema);
        wordExtra(body);
        return;
      }
      const lib = await pdfLib();
      const pdf = await lib.getDocument({ url: DOC_URL(doc), isEvalSupported: false }).promise;
      if (token !== viewerToken) { pdf.destroy(); return; }
      $("#dv-meta").textContent = [bestand, dnr, `${nl(pdf.numPages)} ${pdf.numPages === 1 ? "pagina" : "pagina's"}`].filter(Boolean).join(" · ");
      const eerste = await pdf.getPage(1);
      const basis = eerste.getViewport({ scale: 1 });
      const schaal = breed / basis.width;
      body.innerHTML = `<div class="dv-paginas">${Array.from({ length: pdf.numPages }, (_, i) => `<div class="dv-pagina" data-p="${i + 1}" style="--w:${breed}px;--h:${Math.round(basis.height * schaal)}px" aria-label="Pagina ${i + 1}"></div>`).join("")}</div>`;
      const teken = async (el) => {
        const page = await pdf.getPage(+el.dataset.p);
        if (token !== viewerToken) return;
        const vp = page.getViewport({ scale: schaal }), dpr = Math.min(window.devicePixelRatio || 1, 2);
        const c = document.createElement("canvas");
        c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
        el.style.setProperty("--h", `${Math.round(vp.height)}px`);
        el.style.setProperty("--scale-factor", String(schaal));
        await page.render({ canvasContext: c.getContext("2d"), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
        if (token !== viewerToken) return;
        el.append(c);
        const laag = document.createElement("div"); laag.className = "textLayer"; el.append(laag);
        await new lib.TextLayer({ textContentSource: page.streamTextContent(), container: laag, viewport: vp }).render();
      };
      const io = new IntersectionObserver((items) => {
        for (const it of items) if (it.isIntersecting && !it.target.dataset.klaar) { it.target.dataset.klaar = "1"; io.unobserve(it.target); teken(it.target).catch(() => {}); }
      }, { root: body, rootMargin: "800px 0px" });
      body.querySelectorAll(".dv-pagina").forEach((el) => io.observe(el));
      dlg.addEventListener("close", () => { io.disconnect(); pdf.destroy(); }, { once: true });
    } catch (e) {
      console.warn("Document niet getoond:", e);
      fout("Het document kon hier niet worden getoond.");
    } finally {
      clearTimeout(wacht);
    }
  }
  document.addEventListener("click", (e) => {
    const k = e.target.closest(".doclees");
    if (!k || (k.href && (e.metaKey || e.ctrlKey || e.shiftKey))) return; // een link blijft in een nieuw tabblad te openen
    e.preventDefault(); e.stopPropagation();
    toonDocument(k);
  });

  /* ---------- Tekst van moties en amendementen in een uitgeklapte rij ---------- */
  // data/tk/teksten.json (pipeline/teksten.py): pas geladen als iemand voor het eerst een rij openklapt
  // het besluitende deel van een motie ("verzoekt de regering", "spreekt uit", ...) staat in inkt, de overwegingen in ink-2
  const DICTUM = /^(verzoekt|spreekt|roept|draagt|wijst|besluit|en gaat over)/i;
  const TEKST_ZICHTBAAR = 8;
  function tekstHtml(z) {
    const t = (S.data.teksten || {})[z.nummer];
    if (!t || !t.blokken || !t.blokken.length) return `<p class="muted">De tekst is nog niet beschikbaar${z.docId ? "; bekijk het origineel" : ""}.</p>`;
    const blok = ([soort, x]) => soort === "kop" ? `<p class="mt-kop">${esc(x)}</p>`
      : `<p${soort === "wijz" ? ` class="mt-wijz"` : DICTUM.test(x) ? ` class="mt-dictum${/^en gaat/i.test(x) ? " slot" : ""}"` : ""}>${esc(x)}</p>`;
    // amendement: eerst de toelichting (waar het om gaat), de wijziging zelf ingeklapt
    const tl = t.blokken.map((b) => b[0] === "kop" && b[1] === "Toelichting").lastIndexOf(true);
    const wijziging = tl > 0 ? t.blokken.slice(0, tl) : [];
    const bl = tl > 0 ? t.blokken.slice(tl) : t.blokken, rest = bl.length > TEKST_ZICHTBAAR + 2 ? bl.slice(TEKST_ZICHTBAAR) : [];
    const zicht = rest.length ? bl.slice(0, TEKST_ZICHTBAAR) : bl;
    const inklap = (label, xs) => `<details class="meer"><summary>${label}</summary><div class="mt-tekst">${xs.map(blok).join("")}</div></details>`;
    // voorlopige tekst (uit docx of pdf): geen bronregel (Tobias, 18 nov 2026)
    const bron = t.bron === "ob" ? `Officiële tekst · ${extLink(`https://zoek.officielebekendmakingen.nl/kst-${t.kamerstuk}.html`, `Kamerstuk ${t.kamerstuk.replace(/-(\d+)$/, ", nr. $1")}`)}` : "";
    return `<div class="mt-tekst">${zicht.map(blok).join("")}</div>
      ${rest.length ? inklap(`Toon de rest (${nl(rest.length)} ${rest.length === 1 ? "alinea" : "alinea's"})`, rest) : ""}
      ${wijziging.length ? inklap("Toon de wijziging zelf", wijziging) : ""}
      <div class="mt-voet">${bron ? `<p class="mt-bron">${bron}</p>` : ""}${tekstKnop([...t.blokken.map(([, x]) => x), `${window.MRTags.verwijzing(z)}\n${location.origin + location.pathname + window.MRTags.motieHref(z)}`].join("\n\n"))}</div>`;
  }
  function vulTeksten(el) {
    const plekken = [...el.querySelectorAll("[data-tekst]")];
    if (!plekken.length) return;
    laadTeksten().then(() => {
      for (const p of plekken) {
        const z = zaakVanNr(p.dataset.tekst);
        if (z) p.innerHTML = tekstHtml(z);
      }
    });
  }
  const tekstBlok = (z) => (z.soort === "Motie" || z.soort === "Amendement"
    ? `<div class="mt-plek" data-tekst="${esc(z.nummer)}">${S.data.teksten ? tekstHtml(z) : `<p class="muted">Tekst laden</p>`}</div>` : "");

  /* ---------- volledige tekst op de eigen pagina van een debat, Kamervraag of brief ----------
     Een definitie met volledig(z) geeft { kop, bron, sleutels } (of niets); itemPagina() in tabel.js zet het blok onder de details. Het zoekveld toont alleen de stukken
     met die woorden, en daarvan alleen de alinea's waar ze in staan, volgens dezelfde regels als de zoekpagina (MRZoek.lezer); "In verband" toont het stuk weer tussen de rest. */
  const volledigBlok = (v) => (v ? `<section class="vt" aria-labelledby="vt-kop"><div class="kopbalk"><h2 id="vt-kop">${esc(v.kop)}</h2>
      <div class="werkbalk">${zoekInvoer("vtq", "Zoek in deze tekst", "", "Zoek in deze tekst")}</div></div>
      <p class="small muted">${v.bron}</p><p class="small muted telregel" id="vtel" role="status"></p><ol class="list vtlijst" id="vtlijst"><li>Tekst laden</li></ol></section>` : "");
  // de delen van een tekst: een spreekbeurt, een vraag of antwoord, of een stuk brief onder één tussenkop
  function delenVan(v) {
    if (v.beurten) return v.beurten.map(([wie, rol, tijd, alineas]) => ({ links: wie, onder: [rol, tijd].filter(Boolean).join(" · "), alineas }));
    const uit = [];
    for (const [soort, tekst] of v.blokken) {
      if (soort === "kop" || !uit.length) uit.push({ links: "", kop: "", alineas: [] });
      const deel = uit[uit.length - 1];
      if (soort !== "kop") deel.alineas.push(tekst);
      else if (/^(Vraag|Antwoord)\b/.test(tekst)) deel.links = tekst;
      else deel.kop = tekst;
    }
    return uit;
  }
  function bindVolledig(v) {
    if (!v) return;
    const lijst = $("#vtlijst"), veld = $("#vtq"), tel = $("#vtel");
    veld.value = new URLSearchParams(location.hash.split("?")[1] || "").get("zoek") || "";
    zetVeld(veld, !!veld.value);
    Promise.all(v.sleutels.map(laadVolledig)).then((teksten) => {
      if (!lijst.isConnected) return;
      const delen = teksten.filter(Boolean).flatMap(delenVan), M = window.MRZoek;
      if (!delen.length) { lijst.innerHTML = "<li>De tekst kon niet worden geladen.</li>"; veld.disabled = true; return; }
      const alineas = (d, termen) => (d.kop ? `<p class="vt-kop">${M.markeer(d.kop, termen, esc)}</p>` : "") + d.alineas.map((a) => [a, M.markeer(a, termen, esc)]).filter(([a, html]) => !termen.size || html !== esc(a)).map(([, html]) => `<p>${html}</p>`).join("");
      const teken = () => {
        const q = veld.value.trim(), lees = M.lezer(q, S.data.synoniemen);
        let raak = q ? delen.map((d, i) => { const t = [d.kop, ...d.alineas].join(" "); return { d, i, ...lees(t, (d.woorden ||= M.stammen(t))) }; }).filter((r) => r.termen.size && r.frase) : [];
        const samen = raak.some((r) => r.alles);
        if (samen) raak = raak.filter((r) => r.alles);
        const toon = raak.length ? raak : delen.map((d, i) => ({ d, i, termen: new Set() }));
        tel.textContent = !q ? "" : raak.length ? `${nl(raak.length)} van ${nl(delen.length)} delen van de tekst${samen ? "" : "; de woorden staan nergens bij elkaar"}` : "Niets gevonden; dit is de hele tekst.";
        lijst.innerHTML = toon.map(({ d, i, termen }) => `<li data-deel="${i}"><div class="vt-wie">${d.links ? `<b>${esc(d.links)}</b>` : ""}${d.onder ? `<span>${esc(d.onder)}</span>` : ""}${raak.length ? `<button type="button" class="linkknop" data-verband="${i}">In verband</button>` : ""}</div><div class="vt-tekst">${alineas(d, termen)}</div></li>`).join("");
      };
      let timer = null;
      // de zoekterm staat in het adres, zoals bij een lijst
      const zetAdres = () => { const [pad, vraag] = location.hash.split("?"), P = new URLSearchParams(vraag), q = veld.value.trim(); if (q) P.set("zoek", q); else P.delete("zoek"); history.replaceState(null, "", pad + (P.size ? `?${P.toString().replace(/\+/g, "%20")}` : "")); };
      veld.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { if (veld.isConnected) { teken(); zetAdres(); } }, 200); });
      lijst.addEventListener("click", (e) => {
        const b = e.target.closest("[data-verband]");
        if (!b) return;
        veld.value = ""; zetVeld(veld, false); teken(); zetAdres();
        const li = lijst.querySelector(`[data-deel="${b.dataset.verband}"]`);
        li.tabIndex = -1; li.focus({ preventScroll: true }); li.scrollIntoView({ block: "center" });
      });
      teken();
    });
  }

  window.MRDocument = { volledigBlok, bindVolledig, alsKnop, docKnop, docRegel, mlinks, tekstBlok, vulTeksten };
})();
