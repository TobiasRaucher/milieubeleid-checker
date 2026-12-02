/* MilieuRadar: regels over het werk van de Kamer (fase van een wetsvoorstel, moties bij vergaderingen, samenvatting bij een
   vergadering). Geen DOM: dezelfde code draait in de browser (window.MRRegels) en in node (tests/regelstest.js).
   maak(data) krijgt de geladen data (zoals S.data in app.js) en geeft functies terug die hun uitkomst onthouden. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./themas.js"));
  else root.MRRegels = factory(root.MRThemas);
})(typeof self !== "undefined" ? self : this, function (MRThemas) {
  "use strict";
  const { dagNL, typeNaam, agendaSleutel, sortKey } = MRThemas;
  const plusDagen = (dag, n) => { const d = new Date(dag + "T12:00:00"); d.setDate(d.getDate() + n); return dagNL(d); };
  const onthoud = (fn, sleutel) => { const m = new Map(); return (z) => { const k = sleutel(z); let t = m.get(k); if (!t) m.set(k, (t = fn(z))); return t; }; };

  // stemmingen.json: {zaak: {datum, tijd, activiteit}} als drie platte tabellen
  function stemTabellen(stemmingen) {
    const datum = {}, activiteit = {}, tijd = {};
    for (const [nr, v] of Object.entries(stemmingen || {})) {
      if (v && v.datum) { datum[nr] = v.datum; tijd[nr] = v.tijd; if (v.activiteit) activiteit[nr] = v.activiteit; }
    }
    return { stemmingen: datum, stemActiviteit: activiteit, stemTijd: tijd };
  }

  // tijd in Nederland ("14:00"); "00:00" in de Kamerdata betekent: geen tijd bekend
  const tijdNL = (iso) => iso ? new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "";
  const klok = (a) => ((x) => (x === "00:00" ? "" : x))(tijdNL(a.Aanvangstijd || a.Datum));
  const isInbreng = (a) => /^Inbreng/.test(a.Soort || "");
  // een inbrengtermijn sluit op die tijd: "tot 14:00"
  const actTijd = (a) => { const t = klok(a); return isInbreng(a) && t ? "tot " + t : t; };
  const commissieNaam = (a) => (a.Voortouwafkorting === "TK" || !a.Voortouwnaam) ? "Plenaire vergadering" : a.Voortouwnaam.replace(/^(vaste |algemene )?commissie voor /i, "");
  const tkActLink = (a) => a.tkLink || `https://berthub.eu/tkconv/activiteit.html?nummer=${a.Nummer}`;
  const isDatum = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");

  // Kamerstuknummers op de agenda van een vergadering (stukken bij de agendapunten en "36 936" of "36936" in het onderwerp)
  function kamerstukkenVan(a) {
    const s = new Set();
    for (const ap of a.agendapunten || []) for (const st of ap.stukken || []) if (st.kamerstuk) s.add(st.kamerstuk.split("-")[0]);
    for (const m of (a.Onderwerp || "").replace(/(\d{2}) (\d{3})/g, "$1$2").matchAll(/\b(\d{5})\b/g)) s.add(m[1]);
    return s;
  }

  // Fasen zoals op tweedekamer.nl; welke fase geldt volgt uit onze besluiten, vergaderingen en stemmingen
  // (de Kamer zelf zet elk open wetsvoorstel op Voorbereiding).
  // na aanneming in de Tweede Kamer: fase Eerste Kamer tot de wet in het Staatsblad staat (data/tk/wetstukken.json, kamer: "Staatsblad")
  const WET_FASEN = ["Voorbereiding", "Debat", "Stemming", "Eerste Kamer", "Afgedaan"];
  const AFGEDAAN = ["aangenomen", "verworpen", "ingetrokken", "vervallen"];

  // de wet waar het voorstel over gaat vet (Tobias, 23 nov 2026): elke wet na "wijziging van (de)", anders de citeertitel tussen haakjes aan het eind
  // shortcut: titels als "Goedkeuring van het Verdrag ..." blijven zonder vet
  const WET_RE = /([A-Z][^,()]*?)(?=,|(?<!-) en | in verband| ter | tot | ten | voor | om | met | teneinde | betreffende | houdende | inzake | vanwege |\s*\(|\s*$)/y, CITEER_RE = /\(([^()]*wet[^()]*)\)\s*$/i;
  // Nederlandse wetten linken naar Geldende wetten, EU-recht naar EUR-Lex; de rest van de titel linkt naar het wetsvoorstel (Tobias, 24 nov 2026)
  const eurLex = (celex) => `https://eur-lex.europa.eu/legal-content/NL/TXT/?uri=CELEX:${celex}`;
  // EU-recht dat titels zonder nummer noemen
  const EU_NAMEN = [[/Nitraatrichtlijn/, "31991L0676"], [/Gasrichtlijn/, "32009L0073"], [/richtlijn milieuaansprakelijkheid/, "32004L0035"], [/Europese klimaatwet/, "32021R1119"],
    [/verordening ontbossingsvrije grondstoffen en producten/, "32023R1115"], [/herziening van de richtlijn luchtkwaliteit/, "32024L2881"], [/herziening van de Richtlijn industriële emissies/, "32024L1785"],
    [/PIE-verordening/, "32024R1244"], [/richtlijn hernieuwbare energie/, "32018L2001"]];
  const EU_NR = String.raw`(?:nr\. )?(?:\((?:EU|EG)\) )?(?:nr\. )?(\d+)\/(\d+)(?:\/(?:EU|EG|EEG))?`;
  const EU_RE = new RegExp(String.raw`(?:uitvoerings|gedelegeerde )?(richtlijn|verordening|besluit)(?:en)? ${EU_NR}`, "gi"), EU_VOLGENDE = new RegExp(`(?:, | en )(${EU_NR})`, "y");
  // de rest van de officiële naam ("van het Europees Parlement ... betreffende ..."), tot wat er niet meer bij hoort
  const EU_NAAM = / (?:van het Europees|van de Raad|betreffende|inzake|over) .*?(?=\s*[()]|,? en tot |,?\s*tot (?:wijziging|intrekking|vervanging)|,? (?:en )?ter (?:uitvoering|ondersteuning|gedeeltelijke|aanvullende)| (?:en )?ten behoeve| en in verband| wat betreft|\s*$)/y;
  // jaar/nummer: richtlijnen ("2008/98", "2018/2002") en alles met (EU) ("2023/955"); nummer/jaar: verordeningen van vóór 2015
  // ("168/2013", ook "(EG) nr. 1907/2006", waar het nummer op een jaartal lijkt)
  const jaartal = (x) => /^(19|20)\d\d$/.test(x);
  const celex = (soort, a, b, tekst) => {
    const jaarAchter = jaartal(a) && jaartal(b) ? !/^r/i.test(soort) && !/\(EU\)/.test(tekst) : b.length === 4 && !jaartal(a), [j, n] = jaarAchter && a.length !== 2 ? [b, a] : [a, b];
    return `3${j.length === 2 ? "19" + j : j}${{ r: "L", v: "R", b: "D" }[soort[0].toLowerCase()]}${n.padStart(4, "0")}`;
  };
  // de wetten in een titel: [begin, eind, adres, "EUR-Lex" | "Geldende wetten"]; zonder adres alleen vet.
  // wetten: de Geldende wetten ({id, titel, alias}) uit data/kerndocumenten.json
  function wetDelen(t, wetten) {
    const geldendeWet = (naam) => wetten.find((d) => [d.titel, ...(d.alias || [])].some((x) => x.toLowerCase() === naam.toLowerCase()));
    const uit = [], gehad = new Set(), // elke wet één keer
       voeg = (i, n, href, waar) => { if (n > i && !uit.some((x) => i < x[1] && n > x[0])) uit.push([i, n, href, waar]); };
    const wet = (i, naam) => { const g = geldendeWet(naam); if (g && gehad.has(g.id)) return; if (g) gehad.add(g.id); voeg(i, i + naam.length, g && `#wetgeving/wetten?open=${encodeURIComponent(g.id)}`, "Geldende wetten"); };
    // na "wijziging van (de)" en "en van de": het rijtje wetten; een bekende naam mag een komma of "en" bevatten
    const bekend = wetten.flatMap((d) => [d.titel, ...(d.alias || [])]).sort((a, b) => b.length - a.length);
    for (const s of t.matchAll(/(?:wijziging (?:van )?|en van |\) en )(?:de |het )?/gi)) {
      for (let i = s.index + s[0].length; ;) {
        WET_RE.lastIndex = i;
        const naam = bekend.find((n) => t.slice(i, i + n.length).toLowerCase() === n.toLowerCase() && !/[\wë]/.test(t[i + n.length] || "")) || (WET_RE.exec(t) || [])[1];
        if (!naam || !/wet/i.test(naam)) break;
        wet(i, t.slice(i, i + naam.length));
        const v = /^(?:, en |, | en )(?:van )?(?:de |het )?/.exec(t.slice(i + naam.length));
        if (!v) break;
        i += naam.length + v[0].length;
      }
    }
    const c = !uit.length && CITEER_RE.exec(t);
    if (c) wet(c.index + 1, c[1]);
    for (const m of t.matchAll(EU_RE)) {
      let i = m.index, n = i + m[0].length, href = eurLex(celex(m[1], m[2], m[3], m[0]));
      for (let v; ;) {
        EU_VOLGENDE.lastIndex = n;
        if (!(v = EU_VOLGENDE.exec(t))) break;
        voeg(i, n, href, "EUR-Lex");
        n += v[0].length; i = n - v[1].length; href = eurLex(celex(m[1], v[2], v[3], m[0]));
      }
      EU_NAAM.lastIndex = n;
      const rest = EU_NAAM.exec(t);
      voeg(i, n + (rest ? rest[0].length : 0), href, "EUR-Lex");
    }
    for (const [re, nr] of EU_NAMEN) { const m = re.exec(t); if (m) voeg(m.index, m.index + m[0].length, eurLex(nr), "EUR-Lex"); }
    return uit.sort((a, b) => a[0] - b[0]);
  }

  // Kamervragen: het kabinet heeft 21 dagen om te antwoorden; r: {vraag, antwoorden, uitstel, datum} (een rij van vraagRijen() in app.js)
  const ANTWOORD_TERMIJN = 21;
  const dagenTot = (van, tot) => Math.round((Date.parse(tot) - Date.parse(van)) / 864e5);
  function vraagStand(r, vandaag) {
    const dagen = r.antwoorden.length || !r.datum ? null : dagenTot(r.datum, vandaag);
    return { dagen, status: r.antwoorden.length ? "Beantwoord" : r.uitstel.length ? "Uitstel gemeld" : dagen > ANTWOORD_TERMIJN ? "Termijn verstreken" : "Open" };
  }

  function maak(data) {
    const stemmingen = data.stemmingen || {}, activiteiten = data.activiteiten || [], zaken = data.zaken || [];
    const wetStb = (z) => ((data.wetstukken || {})[String(z.dossiers[0]?.nummer)] || []).find((d) => d.kamer === "Staatsblad");
    const wetActiviteiten = onthoud((z) => {
      const nr = String(z.dossiers[0]?.nummer || "");
      const act = activiteiten.filter((a) => a.Datum && !["Geannuleerd", "Verplaatst"].includes(a.Status) && a.Soort !== "Procedurevergadering" && kamerstukkenVan(a).has(nr));
      // z.debatten (pipeline): ook debatten van vóór deze Kamerperiode of bij een commissie die de agenda niet volgt
      const bekend = new Set(act.map((a) => a.Nummer));
      return [...act, ...(z.debatten || []).filter((a) => !bekend.has(a.Nummer))];
    }, (z) => z.nummer);
    function wetFase(z) {
      // shortcut: een wet die de Eerste Kamer verwerpt, blijft in fase Eerste Kamer; pas aan als dat voorkomt
      if (z.uitslag === "aangenomen") return wetStb(z) ? 4 : 3;
      if (AFGEDAAN.includes(z.uitslag)) return 4;
      const soorten = z.besluiten.map((b) => b.soort || "");
      if (stemmingen[z.nummer] || z.uitslag === "aangehouden" || soorten.some((s) => /^Agenderen - stemmingen|^Stemmen - uitstellen/.test(s))) return 2;
      if (soorten.includes("Behandeling wordt voortgezet") || wetActiviteiten(z).some((a) => /^Plenair debat|^Wetgevingsoverleg|^Notaoverleg/.test(a.Soort) && a.Status === "Uitgevoerd")) return 1;
      return 0;
    }
    // "Eerste Kamer" is een naam en houdt zijn hoofdletters
    const wetStatus = (z) => { const f = wetFase(z); return f === 4 ? z.uitslag : f === 3 ? WET_FASEN[3] : WET_FASEN[f].toLowerCase(); };

    // Een motie hoort bij een plenaire vergadering (of wetgevings-/notaoverleg) op de dag van indienen of de dag ervoor,
    // als het Kamerstukdossier van de motie op de agenda van die vergadering staat. Twijfelgevallen worden niet gekoppeld.
    // Een tweeminutendebat "X (CD d/m)" wordt gekoppeld aan het commissiedebat X van die datum.
    let _mk = null;
    function motieKoppeling() {
      if (_mk) return _mk;
      const plenair = activiteiten.filter((a) => a.Datum && (/^Plenair/.test(a.Soort) || ["Wetgevingsoverleg", "Notaoverleg"].includes(a.Soort)));
      const perDag = new Map();
      for (const a of plenair) { const d = dagNL(a.Datum); if (!perDag.has(d)) perDag.set(d, []); perDag.get(d).push(a); }
      const opAgenda = (a, dn) => [...kamerstukkenVan(a)].some((n) => dn.has(n));
      const perAct = new Map(), actVanMotie = new Map();
      for (const z of zaken) {
        if (z.soort !== "Motie" || !z.gestartOp) continue;
        const dn = new Set(z.dossiers.map((x) => String(x.nummer)));
        const hit = [...(perDag.get(z.gestartOp) || []), ...(perDag.get(plusDagen(z.gestartOp, -1)) || [])].filter((a) => opAgenda(a, dn));
        if (hit.length !== 1) continue;
        const nr = hit[0].Nummer;
        if (!perAct.has(nr)) perAct.set(nr, []);
        perAct.get(nr).push(z);
        actVanMotie.set(z.nummer, hit[0]);
      }
      // Een amendement wordt meestal dagen voor het debat ingediend: koppel aan de eerste plenaire vergadering (of wetgevings-/
      // notaoverleg) vanaf de dag voor het indienen, tot en met de stemming, met het Kamerstukdossier op de agenda.
      // Alleen als er op die eerste dag precies één zo'n vergadering is.
      const actVanZaak = new Map(actVanMotie), dagen = [...perDag.keys()].sort();
      for (const z of zaken) {
        if (z.soort !== "Amendement" || !z.gestartOp) continue;
        const dn = new Set(z.dossiers.map((x) => String(x.nummer)));
        const van = plusDagen(z.gestartOp, -1), tot = stemmingen[z.nummer] || "9999";
        for (const d of dagen) {
          if (d < van || d > tot) continue;
          const hit = perDag.get(d).filter((a) => opAgenda(a, dn));
          if (!hit.length) continue;
          if (hit.length === 1) actVanZaak.set(z.nummer, hit[0]);
          break;
        }
      }
      // tweeminutendebat -> commissiedebat
      const tmdNaarCd = new Map(), cdNaarTmd = new Map();
      const normT = (s) => (s || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/^tweeminutendebat\s*/, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
      const cds = activiteiten.filter((a) => a.Soort === "Commissiedebat" && a.Datum);
      for (const t of activiteiten.filter((a) => /tweeminutendebat/i.test(a.Soort) || /^Tweeminutendebat/i.test(a.Onderwerp || ""))) {
        const m = /\(CD (\d{1,2})\/(\d{1,2})\)/.exec(t.Onderwerp || "");
        if (!m) continue;
        const naam = normT(t.Onderwerp);
        const cd = cds.filter((c) => { const d = new Date(c.Datum); return d.getDate() === +m[1] && d.getMonth() + 1 === +m[2] && c.Datum <= (t.Datum || "9999"); })
          .find((c) => { const n = normT(c.Onderwerp); return n && (n.startsWith(naam.slice(0, 12)) || naam.startsWith(n.slice(0, 12))); });
        if (cd) { tmdNaarCd.set(t.Nummer, cd.Nummer); if (!cdNaarTmd.has(cd.Nummer)) cdNaarTmd.set(cd.Nummer, []); cdNaarTmd.get(cd.Nummer).push(t.Nummer); }
      }
      return (_mk = { perAct, actVanMotie, actVanZaak, tmdNaarCd, cdNaarTmd });
    }

    // samenvatting bij een vergadering: op activiteitnummer, anders een samenvatting zonder nummer op dezelfde dag en soort
    const samenvattingVan = (a) => (data.debatten || []).find((d) => d.activiteit === a.Nummer || (d.extraActiviteiten || []).includes(a.Nummer)) ||
      (data.debatten || []).find((d) => !d.activiteit && d.datum === (a.Datum ? dagNL(a.Datum) : "") && d.type === a.Soort);

    // Agenda (en Komt eraan): geplande en uitgevoerde Kameractiviteiten met een datum, samenvattingen zonder (gevonden) activiteit
    // en eigen mijlpalen (data/agenda.json). vast: op een dag, op tijd; vaag: eigen mijlpalen met een vage datum ("2026-Q4").
    // Een eigen mijlpaal die ook als Kameractiviteit bestaat (agendaSleutel), staat er één keer: als die activiteit.
    // TH: thema's per item (MRThemas.themasVoor).
    let _ti = null;
    function tijdlijn(TH) {
      if (_ti) return _ti;
      const acts = (data.activiteiten || []).filter((a) => a.Datum && (a.Status === "Gepland" || a.Status === "Uitgevoerd"));
      const nummers = new Set(acts.map((a) => a.Nummer));
      const getoond = new Set();
      const items = acts.map((a) => {
        const sam = samenvattingVan(a);
        // hoort een samenvatting bij meer activiteiten, dan staat ze bij de hoofdactiviteit; de andere verwijzen ernaar
        const hier = !!sam && !getoond.has(sam.id) && (!sam.activiteit || sam.activiteit === a.Nummer || !nummers.has(sam.activiteit));
        if (hier) getoond.add(sam.id);
        const tijd = klok(a), inbreng = isInbreng(a);
        // eindtijd onder de begintijd, zodat je ziet wat tegelijk loopt (Tobias, 23 nov 2026); niet bij een inbrengtermijn
        const eind = !inbreng && tijd && a.Eindtijd && dagNL(new Date(a.Eindtijd)) === dagNL(new Date(a.Datum)) ? tijdNL(a.Eindtijd) : "";
        return { id: hier ? "d-" + sam.id : "a-" + a.Nummer, datum: dagNL(new Date(a.Datum)), t: a.Aanvangstijd || a.Datum, tijd: actTijd(a), eind: eind > tijd ? eind : "", inbreng,
          type: typeNaam(a.Soort), titel: a.Onderwerp, commissie: commissieNaam(a), ministerie: [...new Set([...(a.ministeries || []), ...((sam && sam.ministeries) || [])])],
          a, sam, samHier: hier, gepland: a.Status === "Gepland", thema: sam ? TH.debat(sam) : TH.act(a), url: tkActLink(a) };
      });
      for (const d of data.debatten || []) {
        if (getoond.has(d.id) || !isDatum(d.datum)) continue;
        items.push({ id: "d-" + d.id, datum: d.datum, t: d.datum, tijd: "", type: typeNaam(d.type), titel: d.titel, commissie: d.commissie || "",
          ministerie: d.ministeries || [], sam: d, samHier: true, gepland: false, thema: TH.debat(d), url: d.tkLink || "" });
      }
      const sleutels = new Set(items.map((x) => agendaSleutel(x.datum, x.titel)));
      const eigen = (data.agenda || []).filter((i) => !sleutels.has(agendaSleutel(i.datum, i.titel))).map((i) => ({
        id: "", datum: i.datum, t: i.datum || "", tijd: i.tijd || "", type: i.type || "Mijlpaal", titel: i.titel, eigen: true, url: i.url,
        commissie: "", ministerie: [], thema: TH.agenda(i), gepland: true }));
      return (_ti = { vast: [...items, ...eigen.filter((i) => isDatum(i.datum))].sort((a, b) => a.t.localeCompare(b.t)),
        vaag: eigen.filter((i) => !isDatum(i.datum)).sort((a, b) => sortKey(a.datum).localeCompare(sortKey(b.datum))) });
    }

    return { wetStb, wetActiviteiten, wetFase, wetStatus, motieKoppeling, samenvattingVan, tijdlijn };
  }

  return { maak, stemTabellen, kamerstukkenVan, plusDagen, tijdNL, actTijd, commissieNaam, tkActLink, wetDelen, ANTWOORD_TERMIJN, dagenTot, vraagStand, WET_FASEN, AFGEDAAN };
});
