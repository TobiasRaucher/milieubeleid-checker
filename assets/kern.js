/* MilieuRadar: gedeelde bouwstenen van de pagina's: de toestand S, datums, getallen, iconen, statuslabels, themachips
   en opzoeken van zaken. Gebruikt door app.js en de paginabestanden (tabel.js, agenda.js, zoekpagina.js, document.js, moties.js, wetgeving.js, documenten.js, kerndocumenten.js); laadt na themas.js. */
(function () {
  "use strict";
  const { dagNL, sortKey, achternaam, lijstHref, onthoud, korteTitel } = window.MRThemas;
  // data, T (thema's), TH (thema's per item) en regels (MRRegels.maak) worden in init() van app.js gezet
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
  // kop per dag in Net binnen en Komt eraan (Tobias, 11 dec 2026, UI-plan batch 9): Vandaag, Gisteren, Morgen, anders "Woensdag 9 dec 2026"; een vage datum als "December 2026"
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
  const ICO = { x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>', pijlop: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>', pijlneer: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    pijlrechts: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>', vink: '<path d="M20 6 9 17l-5-5"/>' };
  const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[n]}</svg>`;
  async function load(path, fallback) {
    try {
      const r = await fetch(path, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } catch (e) {
      console.warn("Kon niet laden:", path, e);
      return fallback;
    }
  }


  // status: stip plus woord (de stip draagt de kleur, het woord de betekenis)
  // een motie zonder uitslag heet "Nog niet gestemd" (grijze stip); "in behandeling" klonk alsof er iemand mee bezig is (Tobias, 2 dec 2026)
  function uitslagPill(u) {
    const w = !u || u === "in behandeling" ? "nog niet gestemd" : u;
    return `<span class="status ${w.replace(/\s+/g, "-")}"><span class="dot" aria-hidden="true"></span>${esc(hoofd(w))}</span>`;
  }

  const extLink = (url, tekst) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(tekst)}</a>`;
  const uniek = (arr) => [...new Set(arr)];


  // De soort vooraan een regel (DESIGN.md, "Rows"): een link naar zijn lijstpagina als die bestaat, anders gewone tekst.
  const SOORT_PAGINA = { Kamerbrief: "#brieven", Kamervragen: "#vragen", "Antwoord Kamervragen": "#vragen", "Feitelijke vragen": "#verzoeken?vorm=Feitelijke%20vragen", "Schriftelijk overleg": "#debatten?soort=Schriftelijk%20overleg", Commissieverzoek: "#verzoeken", Motie: "#moties", Amendement: "#amendementen", Wetsvoorstel: "#wetgeving", Stemmingen: "#moties" };
  const soortTag = (soort, href = SOORT_PAGINA[soort]) => (href ? `<a class="tag" href="${esc(href)}">${esc(soort)}</a>` : `<span class="tag">${esc(soort)}</span>`);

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
  // "Gaat over:" met de rijen van S.regels.verwijzingen (wetten, EU-recht, kerndocumenten in een titel); leeg als er geen zijn
  const gaatOverHtml = (rijen) => (rijen.length ? `<div class="mstemming gaatover"><p class="mtelling">Gaat over:</p><ul class="mstappen">${rijen.map((r) => `<li>${r.extern ? extLink(r.adres, r.tekst) : `<a href="${esc(r.adres)}">${esc(r.tekst)}</a>`}</li>`).join("")}</ul></div>` : "");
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


  // gekozen (een lijst, ook leeg): de chips zijn knoppen die de Agenda op dat thema filteren, ingedrukt als ze gekozen zijn
  function themaChips(ids, gekozen) {
    if (!ids || !ids.length) return "";
    return `<span class="tchips">${ids.map((id) => gekozen
      ? `<button type="button" class="tchip" data-vthema="${esc(id)}" aria-pressed="${gekozen.includes(id)}" title="Filter de agenda op ${esc(S.T.naam(id))}">${esc(S.T.naam(id))}</button>`
      : `<span class="tchip">${esc(S.T.naam(id))}</span>`).join("")}</span>`;
  }
  const opAgenda = () => location.hash.slice(1).split(/[/?]/)[0] === "agenda";

  // status van een toezegging uit het register van de Kamer; zonder status komt de toezegging uit onze samenvatting
  function statusPill(s) {
    if (!s) return `<span class="status uit-samenvatting" title="Uit onze samenvatting van het transcript; staat (nog) niet in het register van de Kamer"><span class="dot" aria-hidden="true"></span>Uit samenvatting</span>`;
    const cls = /^afgedaan/i.test(s) ? "afgedaan" : "openstaand";
    return `<span class="status ${cls}"><span class="dot" aria-hidden="true"></span>${esc(hoofd(s.toLowerCase()))}</span>`;
  }

  let tekstenBelofte = null;
  const laadTeksten = () => tekstenBelofte || (tekstenBelofte = load("data/tk/teksten.json", {}).then((t) => (S.data.teksten = t || {})));

  // naar een adres binnen de site, ook als het al het huidige is (wordt in app.js door de router gezet)
  const K = { naar: (h) => { location.hash = h; } };

  /* ---------- moties en amendementen in een regel (tabellen, Net binnen, Agenda) ---------- */
  const motiesEnAmendementen = () => S.data.zaken.filter((z) => (z.soort === "Motie" || z.soort === "Amendement"));
  // "J. de Vries (PVV)"
  const naamFractie = (i) => `${esc(i.naam)}${i.fractie ? ` (${esc(i.fractie)})` : ""}`;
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

  // wetsvoorstellen uit de open data van de Kamer (soort Wetgeving of Initiatiefwetgeving in de gevolgde Kamerstukdossiers) en hun Kamerstuknummer
  const wetsvoorstellenTK = () => S.data.zaken.filter((z) => (z.soort === "Wetgeving" || z.soort === "Initiatiefwetgeving"));
  const wetNr = (z) => String(z.dossiers[0]?.nummer || "");
  // het onderwerp van een motie of amendement als zin (Net binnen, Wetgeving) of, op de kolomkop "Motie over...", met kleine beginletter
  const onderwerpZin = (z) => hoofd(korteTitel(z).replace(/\s+/g, " "));
  const onderwerpKlein = (z) => klein(korteTitel(z).replace(/\s+/g, " "));

  // wat voor stuk dit is, voor wie de site niet kent (op de eigen pagina van een stuk; sleutel is de tab)
  const UITLEG = {
    moties: "Een motie is een verzoek of uitspraak van de Tweede Kamer aan het kabinet. Het kabinet laat weten wat het met een aangenomen motie doet.",
    amendementen: "Een amendement is een voorstel van Kamerleden om de tekst van een wetsvoorstel te wijzigen.",
    wetgeving: "Een wetsvoorstel wordt eerst door de Tweede Kamer en daarna door de Eerste Kamer behandeld voordat het wet wordt.",
    brieven: "Een Kamerbrief is een brief van een minister of staatssecretaris aan de Kamer, bijvoorbeeld over nieuw beleid of de voortgang ervan.",
    vragen: "Kamerleden stellen schriftelijke vragen aan het kabinet; het kabinet hoort binnen drie weken te antwoorden.",
    verzoeken: "Een commissie van de Tweede Kamer vraagt het kabinet om informatie of een reactie.",
    debatten: "Een vergadering van de Tweede Kamer of een van haar commissies.",
    gesprekken: "Een gesprek waarin Kamerleden zich laten informeren door deskundigen en organisaties.",
    positionpapers: "Schriftelijke inbreng van een organisatie of deskundige voor een gesprek in de Tweede Kamer.",
    amvbs: "Een algemene maatregel van bestuur is regelgeving van het kabinet op basis van een wet; de Kamer kan bij een voorhang vooraf reageren.",
    petities: "Een petitie is een verzoek van burgers of organisaties, aangeboden aan een commissie van de Tweede Kamer.",
    initiatiefnotas: "Een initiatiefnota is een beleidsvoorstel van een of meer Kamerleden.",
  };
  const uitleg = (tab) => (UITLEG[tab] ? `<p class="uitleg muted">${esc(UITLEG[tab])}</p>` : "");
  // Kopieer link en Delen (alleen als de browser delen kent): href is het vaste adres van het stuk (#moties/<zaak>)
  const deelKnoppen = (href) => {
    const url = esc(location.origin + location.pathname + href);
    return `<span class="deel"><button type="button" class="linkknop" data-deel="kopieer" data-url="${url}">Kopieer link</button>${navigator.share ? `<button type="button" class="linkknop" data-deel="deel" data-url="${url}">Delen</button>` : ""}</span>`;
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-deel]");
    if (!b) return;
    const url = b.dataset.url;
    if (b.dataset.deel === "deel") navigator.share({ title: document.title, url }).catch(() => {}); // AbortError: gebruiker sloot het venster
    else navigator.clipboard.writeText(url).then(() => { b.textContent = "Link gekopieerd"; setTimeout(() => { b.textContent = "Kopieer link"; }, 2000); }).catch(() => {});
  });

  window.MRKern = Object.assign(K, { UITLEG, uitleg, deelKnoppen, S, minKort, $, esc, MAANDEN_KORT, MAANDEN, VANDAAG, NIEUW_VANAF, grensIndex, termijn, WEEKDAGEN, GRENS_LABEL, fmtDatum, fmtKort, fmtDag, dagKop, bronSpan, fmtTijdstip, nl, hoofd, klein, ico, sortKey, load, uitslagPill, uniek, soortTag, extLink, zaakVanNr, actVanNr, verslagVan, ppVanId, ppBij, minderBeweging, opsomming, telwoord, gaatOverHtml, per, dagKort, stemStatus, themaChips, opAgenda, statusPill, onthoud, laadTeksten, motiesEnAmendementen, eersteIndiener, naamFractie, indienerKort, APPRECIATIES, appreciatie, stukHref, wetsvoorstellenTK, wetNr, onderwerpZin, onderwerpKlein });
})();
