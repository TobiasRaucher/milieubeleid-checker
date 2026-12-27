/* MilieuRadar: gedeelde bouwstenen van de pagina's: de toestand S, datums, getallen, iconen, statuslabels, tagchips
   en opzoeken van zaken. Gebruikt door app.js en de paginabestanden (tabel.js, agenda.js, zoekpagina.js, document.js, moties.js, wetgeving.js, documenten.js, achtergrond.js); laadt na tags.js. */
(function () {
  "use strict";
  const { dagNL, sortKey, achternaam, lijstHref, onderwerpHref, onthoud, korteTitel, kamerstuk, dossierTitel, typeNaam } = window.MRTags;
  // data, T (tags en thema's), TH (tags per item) en regels (MRRegels.maak) worden in init() van app.js gezet
  const S = { data: null, T: null, TH: null, regels: null, zoekMax: 30, zoekKomendAlles: false };
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MAANDEN_KORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const MAANDEN = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

  const VANDAAG = dagNL(new Date());
  // rode lijn in Net binnen en in tabellen (nieuwste eerst): alles vanaf de vorige werkdag is nieuw, op maandag dus vanaf vrijdag
  const NIEUW_VANAF = (() => { const d = new Date(VANDAAG + "T12:00:00"); do d.setDate(d.getDate() - 1); while (d.getDay() === 0 || d.getDay() === 6); return dagNL(d); })();
  // index van het eerste oudere item in een lijst die nieuwste eerst staat, of -1 (geen lijn als er niets nieuws boven staat)
  const grensIndex = (datums) => { const i = datums.findIndex((d) => String(d || "").slice(0, 10) < NIEUW_VANAF); return i > 0 ? i : -1; };
  // "vandaag", "morgen", "over 2 dagen"; alleen binnen twee weken, anders "" (de datum zegt dan genoeg)
  const overDagen = (dag) => { const n = Math.round((Date.parse(dag) - Date.parse(VANDAAG)) / 864e5); return n === 0 ? "vandaag" : n === 1 ? "morgen" : n > 1 && n <= 14 ? `over ${n} dagen` : ""; };
  // label bij "Volgende stap" van een wetsvoorstel; rood alleen op de dag zelf (DESIGN.md)
  function termijn(woord, dag) {
    const wanneer = overDagen(dag);
    return wanneer ? `<span class="badge termijn${wanneer === "vandaag" ? " alarm" : ""}">${hoofd(`${woord} ${wanneer}`.trim())}</span>` : "";
  }
  const WEEKDAGEN = ["Zondag", "Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag"];
  // de lijn zelf: over de hele breedte, met links wat erboven staat en rechts wat eronder
  const GRENS_LABEL = `<span>↑ Nieuw sinds ${fmtDag(NIEUW_VANAF).toLowerCase()}</span><span>Eerder ↓</span>`;

  function fmtDatum(d) {
    if (!d) return "datum onbekend";
    let m;
    if ((m = /^(\d{4})-Q(\d)$/.exec(d))) return `Q${m[2]} ${m[1]}`;
    if ((m = /^(\d{4})-voorjaar$/.exec(d))) return `voorjaar ${m[1]}`;
    if ((m = /^(\d{4})-(\d{2})$/.exec(d))) return `${MAANDEN[+m[2] - 1]} ${m[1]}`;
    if ((m = /^(\d{4})$/.exec(d))) return m[1];
    if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d))) return `${+m[3]} ${MAANDEN[+m[2] - 1]} ${m[1]}`;
    return d;
  }
  // Korte datum, het vaste formaat voor meta, tabellen en bronstempels: "11 nov 2026".
  // De lange vorm (fmtDatum, "11 november 2026") alleen binnen lopende zinnen.
  function fmtKort(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || "");
    return m ? `${+m[3]} ${MAANDEN_KORT[+m[2] - 1]} ${m[1]}` : fmtDatum(d);
  }
  // kop per dag in Net binnen (en de namen Vandaag en Morgen in Komt eraan) (Tobias, 11 dec 2026, UI-plan batch 9): Vandaag, Gisteren, Morgen, anders "Woensdag 9 dec 2026"; een vage datum als "December 2026"
  const dagErbij = (n) => { const d = new Date(VANDAAG + "T12:00:00"); d.setDate(d.getDate() + n); return d.toLocaleDateString("sv-SE"); };
  const dagKop = (d) => !/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? hoofd(fmtDatum(d)) : d === VANDAAG ? "Vandaag" : d === dagErbij(-1) ? "Gisteren" : d === dagErbij(1) ? "Morgen"
    : fmtDag(d);
  // "Woensdag 9 dec", met jaartal alleen buiten het lopende jaar (Tobias, 13 dec 2026: jaar weg waar onnodig)
  function fmtDag(d) { const t = fmtKort(d); return `${WEEKDAGEN[new Date(d + "T12:00:00").getDay()]} ${d.slice(0, 4) === VANDAAG.slice(0, 4) ? t.slice(0, -5) : t}`; }
  // bron van een eigen mijlpaal: "volgens Kamerbrief van 4 dec 2026", met de zin zelf bij aanwijzen (data/agenda.json)
  const bronSpan = (i) => (i.brondatum || i.artikel ? `<span${i.citaat ? ` title="${esc(i.citaat)}"` : ""}>volgens ${esc(i.bron || "bron")}${i.artikel ? `, ${esc(i.artikel)}` : ` van ${fmtKort(i.brondatum)}`}</span>` : "");
  // "12 nov 2026 21:59" in Nederlandse tijd (zelfde datumformaat als de rest van de site)
  function fmtTijdstip(d) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false })
      .formatToParts(d).map((x) => [x.type, x.value]));
    return `${fmtKort(`${p.year}-${p.month}-${p.day}`)} ${p.hour}:${p.minute}`;
  }
  // getallen in Nederlandse notatie: 1.092
  const nl = (n) => (typeof n === "number" ? n.toLocaleString("nl-NL") : n);
  // eerste letter hoofdletter (labels in zinsvorm)
  const hoofd = (s) => { s = String(s ?? ""); return s.charAt(0).toUpperCase() + s.slice(1); };
  // eerste letter klein, behalve bij een afkorting ("PFAS", "CO2"): daar staat na de eerste letter nog een hoofdletter of cijfer
  const klein = (s) => { s = String(s ?? ""); return /^\S[^\s]*[A-Z0-9]/.test(s.split(" ")[0]) ? s : s.charAt(0).toLowerCase() + s.slice(1); };
  // lucide-iconen, 16px, lijn 1,5 (stijl in .ico)
  const ICO = { zoek: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>', pijlop: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>', pijlneer: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    vorige: '<path d="m15 18-6-6 6-6"/>', volgende: '<path d="m9 18 6-6-6-6"/>',
    pijlrechts: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', vink: '<path d="M20 6 9 17l-5-5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    kopieer: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    citeer: '<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/><path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>' };
  const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`;
  async function load(path, fallback, nogEens = true) {
    try {
      const r = await fetch(path, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } catch (e) {
      if (nogEens) return load(path, fallback, false); // een verbroken verbinding is vaak meteen weer goed
      console.warn("Kon niet laden:", path, e);
      return fallback;
    }
  }
  const laadFout = (kop) => `<div class="card empty laadfout"><h2>${kop}</h2><p>Controleer je verbinding en probeer het opnieuw.</p><button type="button" class="knop" onclick="location.reload()">Opnieuw proberen</button></div>`;


  // status: stip plus woord (de stip draagt de kleur, het woord de betekenis)
  // een motie zonder uitslag heet "Nog niet gestemd" (grijze stip); "in behandeling" klonk alsof er iemand mee bezig is (Tobias, 2 dec 2026)
  function uitslagPill(u) {
    const w = !u || u === "in behandeling" ? "nog niet gestemd" : u;
    return `<span class="status ${w.replace(/\s+/g, "-")}"><span class="dot" aria-hidden="true"></span>${esc(hoofd(w))}</span>`;
  }

  const extLink = (url, tekst) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(tekst)}</a>`;
  const uniek = (arr) => [...new Set(arr)];


  // De soort vooraan een regel (DESIGN.md, "Rows"): een link naar zijn lijstpagina als die bestaat, anders gewone tekst.
  const SOORT_PAGINA = { Dossier: "#dossiers", "Position paper": "#positionpapers", Petitie: "#petities", AMvB: "#amvbs", Kamerbrief: "#brieven", Kamervraag: "#vragen", Antwoord: "#vragen", Commissievraag: "#verzoeken", "Schriftelijk overleg": "#debatten?soort=Schriftelijk%20overleg", Motie: "#moties", Amendement: "#amendementen", Wetsvoorstel: "#wetgeving", "Consultatie sluit": "#consultaties", Stemmingen: "#moties",
    Wet: "#wetgeving/wetten", Kabinetsplan: "#kabinetsplannen", Begroting: "#begrotingen", Rapport: "#rapporten", Rechtspraak: "#rechtspraak", "EU-wetgeving": "#eu-wetgeving" };
  const soortTag = (soort, href = SOORT_PAGINA[soort]) => (href ? `<a class="tag" href="${esc(href)}">${esc(soort)}</a>` : `<span class="tag">${esc(soort)}</span>`);
  // de soort in een vaste kolom links van een regel met verschillende soorten (Tobias, 22 dec 2026)
  const soortKol = (tag) => `<div class="soortkol">${tag}</div>`;

  // opzoektabel op sleutel, onthouden op de lijst zelf: wordt de data opnieuw geladen, dan is het een andere lijst en bouwt hij opnieuw
  const _per = new WeakMap(), LEEG = new Map();
  const per = (naam, lijst, sleutel) => {
    if (!lijst) return LEEG;
    let m = _per.get(lijst); if (!m) _per.set(lijst, m = {});
    return m[naam] ||= new Map(lijst.map((x) => [sleutel(x), x]));
  };
  const zaakVanNr = (n) => per("zaak", S.data.zaken, (z) => z.nummer).get(n);
  const actVanNr = (n) => per("act", S.data.activiteiten, (a) => a.Nummer).get(n);
  const verslagVan = (a) => per("verslag", S.data.verslagen, (v) => v.activiteit).get(a.Nummer);
  const ppVanId = (id) => id && per("pp", S.data.positionpapers, (x) => x.id).get(id);
  // position papers bij een vergadering, ook die van een verplaatste of geannuleerde keer van hetzelfde gesprek (de Kamer zet "(VERPLAATST NAAR ...)" achter het onderwerp)
  const kaalOnderwerp = (o) => (o || "").replace(/\s*\((VERPLAATST|GEANNULEERD|UITGESTELD)\b[^)]*\)\s*$/i, "").trim().toLowerCase();
  const ppBij = (a) => (a.Nummer ? (S.data.positionpapers || []).filter((x) => {
    if (x.activiteit === a.Nummer) return true;
    const b = actVanNr(x.activiteit);
    return !!b && b.Status !== "Gepland" && b.Status !== "Uitgevoerd" && b.Soort === a.Soort && b.Voortouwafkorting === a.Voortouwafkorting && kaalOnderwerp(b.Onderwerp) === kaalOnderwerp(a.Onderwerp);
  }) : []);
  const minderBeweging = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // "A, B en C"
  const opsomming = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} en ${xs[xs.length - 1]}` : xs.join(""));
  // "1 motie", "4 moties"
  const telwoord = (n, een, meer) => `${nl(n)} ${n === 1 ? een : meer}`;
  // de uitgeklapte inhoud van een rij: het kader, en een blok daarin met een kopje en een lijst (regels: html per regel); zonder regels geen blok
  const detailKader = (html) => `<div class="mdetail">${html}</div>`;
  const lijstBlok = (kop, regels, cls = "") => (regels.length ? `<div class="mstemming${cls}"><p class="mtelling">${kop}</p><ul class="mstappen">${regels.map((r) => `<li>${r}</li>`).join("")}</ul></div>` : "");
  // "Gaat over:" met de rijen van S.regels.verwijzingen (wetten, EU-recht, achtergronddocumenten in een titel); leeg als er geen zijn
  const gaatOverHtml = (rijen) => lijstBlok("Gaat over:", rijen.map((r) => (r.extern ? extLink(r.adres, r.tekst) : `<a href="${esc(r.adres)}">${esc(r.tekst)}</a>`)), " gaatover");
  // "di 17 nov"
  const dagKort = (dag) => `${WEEKDAGEN[new Date(dag + "T12:00:00").getDay()].slice(0, 2).toLowerCase()} ${+dag.slice(8)} ${MAANDEN_KORT[+dag.slice(5, 7) - 1]}`;
  // ministeries voluit, ook in de grijze regel (Tobias, 11 dec 2026: geen afkortingen die niet iedereen kent)
  const minKort = (m) => esc(m);
  // uitslag als die er is, anders de stemmingsdatum (S.regels.stemStand)
  function stemStatus(nr, uitslag) {
    const z = nr && zaakVanNr(nr), st = S.regels.stemStand({ ...z, nummer: nr, uitslag: uitslag && uitslag !== "in behandeling" ? uitslag : z?.uitslag }, VANDAAG);
    if (st.uitslag) return uitslagPill(st.uitslag);
    if (st.dag) return `<span class="status"><span class="dot" aria-hidden="true"></span>${st.gepland ? "Stemming" : "Gestemd"} ${esc(dagKort(st.dag))}</span>`;
    return "";
  }


  // gekozen (een lijst, ook leeg): de chips zijn knoppen die de Agenda op dat onderwerp filteren, ingedrukt als ze gekozen zijn
  // elders opent een chip de pagina van zijn thema met die tag gekozen
  const tagChip = (id, extra = "") => `<a class="tchip" href="${esc(onderwerpHref(id))}"${extra}>${esc(S.T.naam(id))}</a>`;
  function tagChips(ids, gekozen) {
    if (!ids || !ids.length) return "";
    // op de Agenda filtert een chip op het thema van zijn tag
    const thema = (id) => S.T.thema(id)?.thema || id;
    return `<span class="tchips">${ids.map((id) => gekozen
      ? `<button type="button" class="tchip" data-vtag="${esc(thema(id))}" aria-pressed="${gekozen.includes(thema(id))}" title="Filter de agenda op ${esc(S.T.naam(thema(id)))}">${esc(S.T.naam(id))}</button>`
      : tagChip(id)).join("")}</span>`;
  }
  const opAgenda = () => location.hash.slice(1).split(/[/?]/)[0] === "agenda";

  // herkomst van een samenvatting: hetzelfde stempel overal waar AI-tekst staat, altijd boven de tekst (DESIGN.md, "Item types, status and AI")
  const samStempel = (d) => `<p class="peil">${d.niveau === "kort" ? "Korte AI-samenvatting" : "AI-samenvatting"} · ${esc(d.samengevatDoor)} · ${fmtKort(d.samengevatOp)} · uit het automatische transcript, geen officiële bron</p>`;
  // status van een toezegging uit het register van de Kamer; zonder status komt de toezegging uit onze samenvatting
  function statusPill(s) {
    if (!s) return `<span class="status uit-samenvatting" title="Uit onze samenvatting van het transcript; staat (nog) niet in het register van de Kamer"><span class="dot" aria-hidden="true"></span>Uit samenvatting</span>`;
    const cls = /^afgedaan/i.test(s) ? "afgedaan" : "openstaand";
    return `<span class="status ${cls}"><span class="dot" aria-hidden="true"></span>${esc(hoofd(s.toLowerCase()))}</span>`;
  }

  // opname van een vergadering op Debat Direct (veld video, uit de pipeline), en het verslag dat de Kamer er woord voor woord van maakt (data/tk/transcripten.json)
  const videoLink = (a) => (a?.video ? extLink(a.video, "Terugkijken op Debat Direct") : "");
  const transcriptVan = (nummer) => S.data.transcripten?.debatten?.[nummer];

  let tekstenBelofte = null;
  const laadTeksten = () => tekstenBelofte || (tekstenBelofte = load("data/tk/teksten.json", {}).then((t) => (S.data.teksten = t || {})));

  // de volledige tekst van één debat, Kamervraag of brief (data/tk/volledig/<sleutel>.json), pas geladen als iemand hem opent
  const _volledig = new Map();
  const laadVolledig = (sleutel) => _volledig.get(sleutel) || _volledig.set(sleutel, load(`data/tk/volledig/${encodeURIComponent(sleutel)}.json`, null)).get(sleutel);
  // zoeken op een pagina (Tobias): een knop die op zijn plek een veld wordt; met een zoekterm staat het veld open, leeg gaat het weer dicht. tekst: wat de knop zegt; hint: waarop je zoekt
  const zoekInvoer = (id, hint, q = "", tekst = "Zoek op deze pagina") => `<span class="zoekinvoer${q ? " open" : ""}"><button type="button" class="knop licht" title="${esc(hint)}">${ico("zoek")}<span>${tekst}</span></button><span class="zoekveld">${ico("zoek")}<input type="search" id="${id}" placeholder="${esc(hoofd(hint.replace(/^Zoek op /, "")))}" title="${esc(hint)}" aria-label="${esc(hint)}" value="${esc(q)}" autocomplete="off"></span></span>`;
  const zetVeld = (veld, open) => veld.closest(".zoekinvoer").classList.toggle("open", open);
  // de cursor in het veld, of op de knop als het veld dicht is
  const focusZoek = (veld) => { const z = veld.closest(".zoekinvoer"); (z.classList.contains("open") ? veld : z.querySelector(".knop")).focus(); };
  document.addEventListener("click", (e) => { const v = e.target.closest(".zoekinvoer > .knop")?.parentElement.querySelector("input"); if (v) { zetVeld(v, true); v.focus(); } });
  document.addEventListener("focusout", (e) => { if (e.target.matches?.(".zoekinvoer input") && !e.target.value) zetVeld(e.target, false); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !e.target.matches?.(".zoekinvoer input")) return;
    e.preventDefault();
    if (e.target.value) { e.target.value = ""; e.target.dispatchEvent(new Event("input", { bubbles: true })); }
    else { zetVeld(e.target, false); focusZoek(e.target); }
  });
  // adres van een item met zijn volledige tekst, met het zoekveld daarin al ingevuld
  const tekstHref = (href, q) => `${href}?zoek=${encodeURIComponent(q)}`;

  // naar een adres binnen de site, ook als het al het huidige is (wordt in app.js door de router gezet)
  const K = { naar: (h) => { location.hash = h; } };

  /* ---------- moties en amendementen in een regel (tabellen, Net binnen, Agenda) ---------- */
  const motiesEnAmendementen = () => S.data.zaken.filter((z) => (z.soort === "Motie" || z.soort === "Amendement"));
  // gewijzigde moties en amendementen (Tobias): de pipeline zet `vervangt` bij het nieuwe en uitslag "vervangen" bij het oude (markeer_vervangen()).
  // Lijsten tonen alleen de nieuwste versie; die noemt de eerdere versies, een vervangen versie noemt de nieuwste.
  let _versies = null;
  const versies = () => _versies ||= (() => {
    const door = new Map();
    for (const z of S.data.zaken) {
      const oud = z.vervangt && zaakVanNr(z.vervangt);
      if (oud && oud.uitslag === "vervangen") door.set(oud.nummer, z);
    }
    const nieuwste = (z) => { let n = z; for (let i = 0; i < 20 && door.has(n.nummer); i++) n = door.get(n.nummer); return n; };
    const eerder = new Map();
    for (const nr of door.keys()) { const oud = zaakVanNr(nr), nw = nieuwste(oud); eerder.set(nw.nummer, [...(eerder.get(nw.nummer) || []), oud].sort((a, b) => (a.volgnummer || 0) - (b.volgnummer || 0))); }
    return { nieuwste: (z) => (door.has(z.nummer) ? nieuwste(z) : null), eerder: (z) => eerder.get(z.nummer) || [] };
  })();
  const vervangenDoor = (z) => versies().nieuwste(z), eerdereVersies = (z) => versies().eerder(z);
  const isVervangen = (z) => z.uitslag === "vervangen";
  // "nr. 24" als link naar de motie of het amendement
  const versieLink = (z) => `<a href="${esc(MRTags.motieHref(z))}">nr. ${esc(z.volgnummer)}</a>`;
  // "J. de Vries (PVV)", met een link naar de pagina van het Kamerlid als die er is; geeft html, dus niet in een titel van een lijst of een attribuut
  const lidHref = (l, vraag = "") => `#kamerleden/${encodeURIComponent(l.id)}${vraag}`;
  const naamFractie = (i) => { const l = S.regels.lidVan(i); return `${l ? `<a href="${lidHref(l)}">${esc(i.naam)}</a>` : esc(i.naam)}${i.fractie ? ` (${esc(i.fractie)})` : ""}`; };
  const eersteIndiener = (z) => z.indieners.find((i) => /^indiener|eerste/i.test(i.relatie || "")) || z.indieners[0];
  // "I. el Abassi" -> "el Abassi"; "J.P. (Jimmy) Dijk" -> "Dijk"
  function indienerKort(z) {
    const i = eersteIndiener(z);
    if (!i) return "";
    const naam = achternaam(i.naam), mede = z.indieners.length > 1;
    const fr = i.fractie && i.fractie !== naam ? ` (${esc(i.fractie)})` : "";
    const alle = z.indieners.map((x) => `${x.naam}${x.fractie ? ` (${x.fractie})` : ""}`).join(", ");
    return `<span title="${esc(alle)}">${esc(naam)}${fr}${mede ? ` <span class="muted">c.s.</span>` : ""}</span>`;
  }
  // appreciatie van het kabinet: de vijf vaste oordelen plus twee varianten; de rest (nog niet bekend, niet beschikbaar) is leeg
  const APPRECIATIES = ["Oordeel Kamer", "Overgenomen", "Ontraden", "Ontraden, tenzij gewijzigd", "Overbodig", "Ontijdig", "Verzocht aan te houden"];
  function appreciatie(z) {
    const a = (z.kabinetsappreciatie || "").trim();
    if (/^verzocht/i.test(a)) return "Verzocht aan te houden";
    return APPRECIATIES.includes(a) ? a : "";
  }
  // de rij van een Kamerbrief, vraag of antwoord op de site (S.regels.rijVan)
  const stukHref = (x, slug) => lijstHref(...S.regels.rijVan(x), slug);

  // een Kamerstukdossier in een uitgeklapte rij: nummer en titel, met een link naar het dossier (of zijn wetsvoorstel) als dat op de site staat
  const dossierRegel = (d) => { const h = S.regels.dossierHref(d), t = esc(dossierTitel(d.titel || "")); return `<span class="mono">${esc(kamerstuk(d))}</span> ${h && t ? `<a href="${esc(h)}">${t}</a>` : t}`; };

  // wetsvoorstellen uit de open data van de Kamer (soort Wetgeving of Initiatiefwetgeving in de gevolgde Kamerstukdossiers) en hun Kamerstuknummer
  const wetsvoorstellenTK = () => S.data.zaken.filter((z) => (z.soort === "Wetgeving" || z.soort === "Initiatiefwetgeving"));
  const wetNr = (z) => String(z.dossiers[0]?.nummer || "");
  // het onderwerp van een motie of amendement als zin (Net binnen, Wetgeving) of, op de kolomkop "Motie over...", met kleine beginletter
  const onderwerpZin = (z) => hoofd(korteTitel(z).replace(/\s+/g, " "));
  const onderwerpKlein = (z) => klein(korteTitel(z).replace(/\s+/g, " "));

  // "Commissiedebat: Klimaat", maar "Tweeminutendebat Kernenergie" niet dubbel
  const vergaderNaam = (a) => { const t = typeNaam(a.Soort), o = String(a.Onderwerp || "").trim(); return o && !o.toLowerCase().startsWith(t.toLowerCase()) ? `${t}: ${o}` : o || t; };
  const vergaderVerwijzing = (a) => `${vergaderNaam(a)}, ${fmtKort(dagNL(new Date(a.Datum)))}, activiteit ${a.Nummer}`;

  // Kopieer verwijzing en Kopieer link, altijd met het woord erbij (Tobias, 22 dec 2026): href is het vaste adres van het stuk (#moties/<zaak>), verwijzing de tekst om te citeren
  const deelKnop = (doe, woord, data) => `<button type="button" class="knop licht" data-deel="${doe}" ${data}>${ico(doe)}<span>${woord}</span></button>`;
  const citeerKnop = (verwijzing) => deelKnop("citeer", "Kopieer verwijzing", `data-tekst="${esc(verwijzing)}"`);
  // de tekst zelf (moties en amendementen, tekstHtml() in document.js): het kopieericoon is alleen hiervoor, een link heeft de schakel (Tobias)
  const tekstKnop = (tekst) => deelKnop("kopieer", "Kopieer tekst", `data-tekst="${esc(tekst)}"`);
  const deelKnoppen = (href, verwijzing) => `<span class="deel">${citeerKnop(verwijzing)}${deelKnop("link", "Kopieer link", `data-url="${esc(location.origin + location.pathname + href)}"`)}</span>`;
  // mlinks() (document.js) laat in de knoppenrij een plek open voor die twee: na de knoppen van MilieuRadar, voor de andere links
  const DEEL_PLEK = "<!--deel-->";
  const metDeel = (html, href, verwijzing) => html.replace(DEEL_PLEK, () => deelKnoppen(href, verwijzing));
  // rechts van de zoekknop, op elke pagina met een lijst: Kopieer link (de lijst zoals hij nu gefilterd is, zonder de rijen die toevallig openstaan) en Download.
  // Download opent eerst een menu dat zegt wat voor bestand het is (#dluitleg, gevuld door de pagina); pas de knop daarin (#dlknop) slaat het op
  // Kopieer link staat uiterst rechts: die is er altijd, Download niet (Geweest, Aangevraagd, een lege lijst; zonder bestand: een Tijdlijn en Overzicht van een thema)
  const lijstKnoppen = (bestand = "") => `<span class="lijstknoppen">${bestand ? `<details class="facet" id="dlmenu"><summary aria-label="${bestand}" title="${bestand}">${ico("download")}</summary><div class="facet-menu rechts"><p id="dluitleg"></p><button type="button" class="knop" id="dlknop">${bestand}</button></div></details>` : ""}<button type="button" class="knop licht" data-deel="link" aria-label="Kopieer link naar deze lijst" title="Kopieer link naar deze lijst">${ico("link")}</button></span>`;
  const lijstAdres = () => location.href.replace(/([?&])open=[^&]*&?/, "$1").replace(/[?&]$/, "");
  // melding onder in beeld; het vak staat er vanaf het begin, anders leest een schermlezer de eerste melding niet voor
  const MELDING = document.createElement("div");
  MELDING.className = "melding"; MELDING.setAttribute("role", "status");
  document.body.append(MELDING);
  let _meldingTimer = null;
  function meld(html, ms) {
    const laag = document.querySelector("dialog[open]") || document.body; // een open documentvenster ligt boven de pagina
    if (MELDING.parentNode !== laag) laag.append(MELDING);
    MELDING.innerHTML = html;
    MELDING.classList.add("aan");
    clearTimeout(_meldingTimer);
    _meldingTimer = setTimeout(() => MELDING.classList.remove("aan"), ms);
  }
  function download(naam, tekst, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([tekst], { type: `${type};charset=utf-8` }));
    a.download = naam;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function kopieer(b) {
    const doe = b.dataset.deel, tekst = b.dataset.tekst, url = b.dataset.url || lijstAdres(), icoon = (n) => { const i = b.querySelector(".ico"); if (i) i.outerHTML = ico(n); };
    try {
      await navigator.clipboard.writeText(tekst || url); // zonder https of toestemming: een fout
      icoon("vink"); setTimeout(() => icoon(doe), 2000);
      meld(`${ico("vink")}<span>${{ citeer: "Verwijzing", kopieer: "Tekst" }[doe] || "Link"} gekopieerd naar het klembord</span>`, 3000);
    } catch (e) {
      meld(doe === "kopieer" ? "<span>Kopiëren lukte niet. Selecteer de tekst zelf.</span>" : tekst ? `<span>Kopiëren lukte niet. Selecteer de tekst zelf: ${esc(tekst)}</span>` : `<span>Kopiëren lukte niet. <a href="${esc(url)}">Open de pagina</a> en kopieer het adres uit de adresbalk.</span>`, 10000);
    }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-deel]"); // button: een deel van een volledige tekst heeft ook data-deel
    if (b) kopieer(b);
  });

  window.MRKern = Object.assign(K, { zoekInvoer, zetVeld, focusZoek, lidHref, soortKol, meld, download, deelKnoppen, citeerKnop, tekstKnop, DEEL_PLEK, metDeel, vergaderNaam, vergaderVerwijzing, lijstKnoppen, laadFout, dossierRegel, S, minKort, $, esc, MAANDEN_KORT, MAANDEN, VANDAAG, NIEUW_VANAF, grensIndex, termijn, WEEKDAGEN, GRENS_LABEL, fmtDatum, fmtKort, fmtDag, dagKop, bronSpan, fmtTijdstip, nl, hoofd, klein, ico, sortKey, load, uitslagPill, uniek, soortTag, extLink, zaakVanNr, actVanNr, verslagVan, ppVanId, ppBij, minderBeweging, opsomming, telwoord, gaatOverHtml, detailKader, lijstBlok, per, dagKort, stemStatus, tagChip, tagChips, opAgenda, samStempel, statusPill, onthoud, laadTeksten, laadVolledig, tekstHref, videoLink, transcriptVan, motiesEnAmendementen, vervangenDoor, eerdereVersies, isVervangen, versieLink, eersteIndiener, naamFractie, indienerKort, APPRECIATIES, appreciatie, stukHref, wetsvoorstellenTK, wetNr, onderwerpZin, onderwerpKlein });
})();
