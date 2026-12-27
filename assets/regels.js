/* MilieuRadar: regels over het werk van de Kamer (fase van een wetsvoorstel, moties bij vergaderingen, samenvatting bij een
   vergadering). Geen DOM: dezelfde code draait in de browser (window.MRRegels) en in node (tests/regelstest.js).
   maak(data) krijgt de geladen data (zoals S.data in app.js) en geeft functies terug die hun uitkomst onthouden. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./tags.js"));
  else root.MRRegels = factory(root.MRTags);
})(typeof self !== "undefined" ? self : this, function (MRTags) {
  "use strict";
  const { dagNL, typeNaam, sortKey, onthoud, samenvattingPerActiviteit, eigenAgenda, AGENDA_TYPE_GROEP, agendaType } = MRTags;
  const plusDagen = (dag, n) => { const d = new Date(dag + "T12:00:00"); d.setDate(d.getDate() + n); return dagNL(d); };

  // periode in een tabel: een getypte datum ("1 sep 2026", "1 september 2026", "1-9-2026" of "2026-09-01") als JJJJ-MM-DD; geen bestaande dag: ""
  const MAAND = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
  function leesDatum(t) {
    const s = String(t).trim().toLowerCase(), iso = /^\d{4}-\d\d-\d\d$/.test(s) ? s.split("-").reverse() : null;
    const [, d, m, j] = iso ? ["", ...iso] : /^(\d{1,2})[\s./-]+(\d{1,2}|[a-z]{3,})[\s./-]+(\d{4})$/.exec(s) || [];
    if (!j) return "";
    const mnd = +m || (m === "mrt" ? 3 : MAAND.findIndex((x) => x.startsWith(m)) + 1), dag = `${j}-${String(mnd).padStart(2, "0")}-${d.padStart(2, "0")}`;
    return new Date(Date.UTC(j, mnd - 1, d)).toISOString().slice(0, 10) === dag ? dag : "";
  }
  // valt een datum (ook een vage, "2024-09") in de periode; van en tot mogen leeg zijn, zonder datum valt een rij buiten elke periode
  const inPeriode = (d, van, tot) => { const x = (d || "").slice(0, 10), n = x.length; return !(van || tot) || (!!n && x >= van.slice(0, n) && (!tot || x <= tot.slice(0, n))); };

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
  // aangehouden motie: vervalt als er niet is gestemd in de eerste vergadering twaalf weken na het besluit tot aanhouden (RvO art. 8.23 lid 2);
  // valt die dag in een reces (data/recessen.json), dan de eerste dag erna; een ander besluit van de Kamer staat niet in de data.
  // Leeg als de motie niet is aangehouden.
  const recesOp = (dag, recessen = []) => recessen.find((r) => r.van <= dag && dag <= r.tot) || null;
  const naReces = (dag, recessen = []) => { const r = recesOp(dag, recessen); return r ? plusDagen(r.tot, 1) : dag; };
  const vervaltAangehouden = (z, recessen = []) => {
    if (z.uitslag !== "aangehouden") return "";
    const d = (z.besluiten || []).filter((b) => /^Stemmen - aangehouden/.test(b.soort || "") && b.datum).map((b) => b.datum.slice(0, 10)).sort().pop();
    return d ? naReces(plusDagen(d, 84), recessen) : "";
  };
  const isInbreng = (a) => /^Inbreng/.test(a.Soort || "");
  // een inbrengtermijn sluit op die tijd: "tot 14:00"
  const actTijd = (a) => { const t = klok(a); return isInbreng(a) && t ? "tot " + t : t; };
  const commissieNaam = (a) => (a.Voortouwafkorting === "TK" || !a.Voortouwnaam) ? "Plenaire vergadering" : a.Voortouwnaam.replace(/^(vaste |algemene )?commissie voor /i, "");
  // een plenaire vergadering (Stemmingen) op tweedekamer.nl
  const tkPlenair = (id) => `https://www.tweedekamer.nl/debat_en_vergadering/plenaire_vergaderingen/details/activiteit?id=${encodeURIComponent(id)}`;
  const tkActLink = (a) => a.tkLink || `https://berthub.eu/tkconv/activiteit.html?nummer=${a.Nummer}`;
  // AMvB in voorhang (pagina AMvB's): de Kamer kan meestal vier weken reageren; de fase volgt uit de datum van de brief
  const VOORHANG_DAGEN = 28;
  const amvbFase = (x, vandaag) => (x.ontwerp ? ontwerpFase(x, vandaag) : !x.voorhang ? "Vastgesteld" : plusDagen(x.datum, VOORHANG_DAGEN) >= vandaag ? "In voorhang" : "Voorhang voorbij");
  // fase van een ontwerp (MRRegels.maak().ontwerpen()). Zonder einddatum telt een consultatie acht weken als open; een ontwerp van
  // internetconsultatie.nl (zonder kalender) is open zolang het daar in de lijst staat (daarna: dicht). Een regeling stelt de minister zelf vast, zonder verdere stappen
  const ONTWERP_FASEN = ["In consultatie", "In voorbereiding", "Consultatie gesloten", "In voorhang", "Voorhang voorbij", "Bij Raad van State", "Advies uitgebracht"], CONSULTATIE_DAGEN = 56;
  function ontwerpFase(x, vandaag) {
    const s = x.stappen;
    if (s.advies) return "Advies uitgebracht";
    if (s.bijRvS) return "Bij Raad van State";
    if (x.brieven.length) return amvbFase({ voorhang: true, datum: x.brieven[0].datum }, vandaag);
    const eind = s.eind || (s.start ? plusDagen(s.start, CONSULTATIE_DAGEN) : x.kalender ? "" : vandaag);
    return !x.dicht && (s.start || "") <= vandaag && eind >= vandaag ? "In consultatie" : (x.vorm || x.soort) === "Regeling" ? "Consultatie gesloten" : "In voorbereiding";
  }
  // elk ontwerp staat op één pagina (Tobias, 23 dec 2026): Consultaties zolang je kunt reageren, daarna Wetsvoorstellen of AMvB's en regelingen. x: een item uit kalender.json
  const ontwerpHref = (x) => `#${x.tab}/${x.id}`;
  const ontwerpTab = (x, vandaag) => (!x.brieven.length && ontwerpFase(x, vandaag) === "In consultatie" ? "consultaties" : x.soort === "Wet" ? "wetgeving" : "amvbs");

  // de meta onder een agendaregel (Tobias, 13 dec 2026): soort in het enkelvoud, en de waarden van het filter Commissie
  const ENKELVOUD = { "Plenaire debatten": "Plenair debat", Tweeminutendebatten: "Tweeminutendebat", Dertigledendebatten: "Dertigledendebat", Wetsbehandelingen: "Wetsbehandeling" };
  // de naam uit het filter Type (enkelvoud); NO/WGO houdt de eigen naam (Notaoverleg of Wetgevingsoverleg)
  const soortTekst = (i) => { const t = agendaType(i.type); return ENKELVOUD[t] || (t && !t.includes("NO/WGO") ? t : i.type); };
  // filter Commissie (13 dec 2026, Tobias; bron: Groene11 "Hoe werkt de Tweede Kamer", H2.1): "Plenair" voor wat in de zaal gebeurt,
  // plus de voortouwcommissie (ook bij een plenaire wetsbehandeling); de vier milieucommissies altijd, in de volgorde van het handboek
  const COMMISSIES_VAST = ["Plenair", "Landbouw, Visserij, Voedselzekerheid en Natuur", "Klimaat en Groene Groei", "Infrastructuur en Waterstaat", "Volkshuisvesting en Ruimtelijke Ordening"];
  function commissieWaarden(i) {
    const c = i.a ? commissieNaam(i.a) : i.commissie;
    const plenair = AGENDA_TYPE_GROEP(agendaType(i.type)) === "Plenair" || c === "Plenaire vergadering";
    return [...(plenair ? ["Plenair"] : []), ...(c && c !== "Plenaire vergadering" ? [c] : [])];
  }
  const isDatum = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
  // volgorde op Agenda en in Komt eraan: dag, tijd ("tot 14:00" telt als 14:00), zonder tijd achteraan de dag; bij gelijke tijd
  // een inbrengtermijn (en een stemming) eerst. Vergelijken op code (opK): "~" komt na de cijfers.
  const volgordeKey = (dag, tijd = "", eerst = false) => `${dag}T${String(tijd).replace(/^tot /, "") || "~"}${eerst ? "" : "~"}`;
  const opK = (a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0);

  // Kamerstuknummers op de agenda van een vergadering (stukken bij de agendapunten en "36 936" of "36936" in het onderwerp),
  // met toevoeging erbij als die bekend is ("37020" en "37020-XIV" voor stuk 37020-XIV-42 of "(37020-XIV)" in het onderwerp)
  function kamerstukkenVan(a) {
    const s = new Set();
    for (const ap of a.agendapunten || []) for (const st of ap.stukken || []) if (st.kamerstuk) {
      const d = st.kamerstuk.split("-");
      s.add(d[0]); if (d.length === 3) s.add(`${d[0]}-${d[1]}`);
    }
    for (const m of (a.Onderwerp || "").replace(/(\d{2}) (\d{3})/g, "$1$2").matchAll(/\b(\d{5})(?!\d)(?:-([A-Za-z0-9]+)\b(?!-))?/g)) { s.add(m[1]); if (m[2]) s.add(`${m[1]}-${m[2]}`); }
    return s;
  }
  // staat dossier d (een zaak) op de agenda (kamerstukkenVan)? Met toevoeging telt die: alle begrotingen zijn 37020.
  // Noemt de vergadering alleen het nummer, zonder enige toevoeging, dan telt het nummer.
  const dossierOpAgenda = (ks, d) => !d.toevoeging ? ks.has(String(d.nummer))
    : ks.has(`${d.nummer}-${d.toevoeging}`) || (ks.has(String(d.nummer)) && ![...ks].some((k) => k.startsWith(`${d.nummer}-`)));

  // Fasen zoals op tweedekamer.nl; welke fase geldt volgt uit onze besluiten, vergaderingen en stemmingen
  // (de Kamer zelf zet elk open wetsvoorstel op Voorbereiding).
  // na aanneming in de Tweede Kamer: fase Eerste Kamer tot de wet in het Staatsblad staat (data/tk/wetstukken.json, kamer: "Staatsblad")
  // stappen van een wetsvoorstel in gewone taal: besluiten zonder inhoud voor de lezer vallen weg, vaste soorten krijgen een eigen zin
  const STAP_WEG = /^LVIS|^Controversieel - niet|^Ter informatie|^Aanhouden - tot de volgende/;
  const STAP_TEKST = {
    "Leveren inbreng": "Inbreng voor het verslag geleverd.",
    "Aanmelden voor plenaire behandeling": "Aangemeld voor plenaire behandeling.",
    "Agenderen - plenair debat": "Op de lijst gezet voor een plenair debat.",
    "Stemmen - aangenomen": "Aangenomen door de Tweede Kamer.",
    "Stemmen - zonder stemming aannemen": "Aangenomen door de Tweede Kamer, zonder stemming.",
    "Stemmen - verworpen": "Verworpen door de Tweede Kamer.",
  };
  const WET_FASEN = ["Schriftelijke ronde", "Debat", "Stemming Tweede Kamer", "Eerste Kamer", "Afgedaan"]; // dezelfde namen als WET_STAPPEN (Tobias, 13 dec 2026)
  // De balk op de wetspagina (index = wetFase + 1): alleen stappen waar een campaigner invloed kan hebben; WET_FASEN (tabelstatus) heeft dezelfde namen
  const WET_STAPPEN = [
    { naam: "Kabinet", uitleg: "Het kabinet schrijft het voorstel, vraagt reacties via een internetconsultatie en advies aan de Raad van State." },
    { naam: "Schriftelijke ronde", uitleg: "Fracties stellen schriftelijk vragen in het verslag; het kabinet antwoordt in de nota naar aanleiding van het verslag." },
    { naam: "Debat", uitleg: "De Kamer bespreekt het voorstel. Kamerleden dienen amendementen en moties in." },
    { naam: "Stemming Tweede Kamer", uitleg: "De Tweede Kamer stemt over de amendementen, de moties en het voorstel." },
    { naam: "Eerste Kamer", uitleg: "De Eerste Kamer kan het voorstel alleen nog aannemen of verwerpen." },
    { naam: "Staatsblad", uitleg: "De wet wordt gepubliceerd en kan in werking treden." },
  ];
  // het oordeel van de Raad van State (dictum in de data, uit de vaste slotzin van het advies; pipeline/raadvanstate.py), van licht naar zwaar.
  // naam: kolom en filter; zin: op de pagina.
  // wat: wat de Raad afraadt ("niet indienen", bij een initiatiefwetsvoorstel "niet in behandeling nemen", bij een AMvB "niet vaststellen")
  const DICTUM = {
    "geen opmerkingen": { naam: "Geen opmerkingen", zin: () => "geen opmerkingen" },
    "opmerkingen": { naam: "Opmerkingen", zin: () => "opmerkingen; houd daar rekening mee" },
    "niet, tenzij": { naam: "Niet, tenzij aangepast", zin: (wat) => `bezwaren; ${wat}, tenzij het is aangepast` },
    "niet": { naam: "Afgeraden", zin: (wat) => `bezwaren; ${wat}` },
  };
  const AFGEDAAN = ["aangenomen", "verworpen", "ingetrokken", "vervallen"];

  // de wet waar het voorstel over gaat vet (Tobias, 23 nov 2026): elke wet na "wijziging van (de)", anders de citeertitel tussen haakjes aan het eind
  // shortcut: titels als "Goedkeuring van het Verdrag ..." blijven zonder vet
  const WET_RE = /([A-Z][^,()]*?)(?=,|(?<!-) en | in verband| ter | tot | ten | voor | om | met | teneinde | betreffende | houdende | inzake | vanwege |\s*\(|\s*$)/y, CITEER_RE = /\(([^()]*wet[^()]*)\)\s*$/i;
  // Nederlandse wetten linken naar Relevante wetten, EU-recht naar EUR-Lex; de rest van de titel linkt naar het wetsvoorstel (Tobias, 24 nov 2026)
  const eurLex = MRTags.EUR_LEX;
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
  // de wetten in een titel: [begin, eind, adres, "EUR-Lex" | "Relevante wetten"]; zonder adres alleen vet.
  // wetten: de Relevante wetten ({id, titel, alias}) uit data/achtergrond.json
  function wetDelen(t, wetten) {
    const relevanteWet = (naam) => wetten.find((d) => [d.titel, ...(d.alias || [])].some((x) => x.toLowerCase() === naam.toLowerCase()));
    const uit = [], gehad = new Set(), // elke wet één keer
       voeg = (i, n, href, waar) => { if (n > i && !uit.some((x) => i < x[1] && n > x[0])) uit.push([i, n, href, waar]); };
    const wet = (i, naam) => { const g = relevanteWet(naam); if (g && gehad.has(g.id)) return; if (g) gehad.add(g.id); voeg(i, i + naam.length, g && `#wetgeving/wetten/${encodeURIComponent(g.id)}`, "Relevante wetten"); };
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

  // de achtergronddocumenten (plannen, rapporten, begrotingen, uitspraken) in een titel: [begin, eind, adres, "Achtergrond"]. docs: de reeksen
  // ({id, groep, titel, alias, afkorting, eerder}) van groepen op een eigen tab; bezet: al gevonden delen (wetDelen). Voorzichtig: de volledige titel
  // zonder jaar of haakjes (minstens 11 tekens, zodat Najaarsnota meedoet, hoofdletters maakt niet uit) of een afkorting van één woord in hoofdletters; elk document één keer.
  const DOC_NIET = new Set(["WKR"]); // een organisatie, geen document
  const jaarVan = (d) => d.jaar || (/(\d{4})(?:-\d{4})?$/.exec(d.titel) || [])[1];
  function docDelen(t, docs, bezet = []) {
    const kans = [];
    for (const d of docs) {
      const adres = MRTags.achtergrondHref(d), jaren = new Set([d, ...(d.eerder || [])].map((e) => String(jaarVan(e))));
      for (const naam of [d.titel, ...(d.alias || [])]) {
        const kort = naam.replace(/ \(.*$/, "").replace(/\s+\d{4}(?:-\d{4})?$/, "").trim();
        if (kort.length >= 11) kans.push({ kort, i: "i", adres, jaren, id: d.id });
      }
      if (/^[A-Z]{3,}$/.test(d.afkorting || "") && !DOC_NIET.has(d.afkorting)) kans.push({ kort: d.afkorting, i: "", adres, jaren, id: d.id });
    }
    const uit = [], gehad = new Set();
    for (const k of kans.sort((a, b) => b.kort.length - a.kort.length)) {
      if (gehad.has(k.id)) continue;
      const re = new RegExp(`(?<![\\wë])${k.kort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?![\\wë])`, k.i + "g");
      for (const m of t.matchAll(re)) {
        let n = m.index + m[0].length;
        const jaar = /^\s+((?:19|20)\d\d)(?![\d\/-])/.exec(t.slice(n)); // "KEV 2025": de editie van dat jaar, als er een is
        if (jaar && k.jaren.has(jaar[1])) n += jaar[0].length;
        if ([...bezet, ...uit].some((x) => m.index < x[1] && n > x[0])) continue;
        uit.push([m.index, n, k.adres, "Achtergrond"]); gehad.add(k.id);
        break;
      }
    }
    return uit.sort((a, b) => a[0] - b[0]);
  }

  /* ---------- EU-wetgeving (#eu-wetgeving) ---------- */
  // de knoppen op de pagina en de koppen op een themapagina, in deze volgorde (Tobias, 22 dec 2026): [naam in het adres, label]
  const EU_GROEPEN = [["Verordening", "Verordeningen"], ["Richtlijn", "Richtlijnen"], ["Voorstel", "Voorstellen"], ["Besluit", "Besluiten en adviezen"]];
  const euGroep = (d) => EU_GROEPEN.findIndex(([s]) => s === (d.soort === "Advies" ? "Besluit" : d.soort));
  const EU_STATUS = ["Wetsvoorstel in behandeling", "Wetsvoorstel in voorbereiding", "AMvB in voorbereiding", "Plan in voorbereiding", "Kabinetsstandpunt", ""];
  // noemt een titel deze EU-wet: het nummer ("2024/1799", oud "91/676"), een andere naam (hele woorden) of de afkorting (precies zo geschreven).
  // Wat een voorstel alleen meeneemt ("... en tot wijziging van Verordening ...") telt niet.
  const EU_STAART = /,? (?:en )?tot (?:wijziging|intrekking|vervanging) van (?:de )?(?:richtlijn|verordening).*$/i;
  function euNoemt(d) {
    const veilig = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]").replace(/\s+/g, "\\s+");
    const nummers = (d.celex || []).map((c) => /^3(\d{4})[A-Z](\d+)$/.exec(c)).filter(Boolean).flatMap(([, j, n]) => { const k = String(+n); return [`${j}/${k}`, `${k}/${j}`, ...(j < "2000" ? [`${j.slice(2)}/${k}`] : [])]; });
    const naam = new RegExp(`(?<![\\wë])(?:${[d.titel.replace(/ \(.*$/, ""), ...(d.alias || [])].map(veilig).join("|")})(?![\\wë])`, "i");
    const nr = nummers.length && new RegExp(`(?<![\\d/])(?:${nummers.join("|")})(?!\\d)`), afk = (d.afkorting || "").length >= 3 && new RegExp(`(?<![\\wë])${veilig(d.afkorting)}(?![\\wë])`);
    return (titel) => { const t = (titel || "").replace(EU_STAART, ""); return naam.test(t) || !!(nr && nr.test(t)) || !!(afk && afk.test(t)); };
  }
  // waar een tekst een relevante wet noemt (Tobias, 23 dec 2026; pipeline/wetteksten.js en de pagina per wet): [begin, eind, id]. Hele woorden, de langste naam eerst
  // ("Aanvullingswet bodem Omgevingswet" is niet de Omgevingswet), afkortingen precies zo geschreven. Niet de klimaatwet van de EU of een ander land, en niet de Woningwet BES (een andere wet).
  const WET_ELDERS = /(?:\b(?:europese|eu|deense|duitse|schotse|britse|franse|spaanse|zweedse|finse|ierse|noorse|belgische|vlaamse)[- ](?:\w+ )?)$/i;
  function wetZoeker(wetten) {
    const namen = wetten.flatMap((d) => [d.titel, ...(d.alias || [])].map((n) => [n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), "i", d.id]).concat(d.afkorting ? [[d.afkorting, "", d.id]] : []))
      .sort((a, b) => b[0].length - a[0].length).map(([n, i, id]) => [new RegExp(`(?<![\\wë-])${n}(?![\\wë]|\\.[A-Z]|\\s+BES\\b)`, "g" + i), id]);
    return (t) => {
      const uit = [];
      for (const [re, id] of namen) for (const m of t.matchAll(re)) {
        const van = m.index, tot = van + m[0].length;
        if (!uit.some((x) => van < x[1] && tot > x[0]) && !WET_ELDERS.test(t.slice(Math.max(0, van - 30), van))) uit.push([van, tot, id]);
      }
      return uit.sort((a, b) => a[0] - b[0]);
    };
  }
  // "52025PC0981" -> "COM(2025) 981"
  const comNummer = (celex) => celex.replace(/^5(\d{4})PC0*(\d+).*$/, "COM($1) $2");
  // lopende voorstellen van de Commissie die deze wet wijzigen (europa: data/tk/europa.json), nieuwste eerst
  const euHerzien = (d, europa) => [...new Map((d.celex || []).flatMap((c) => (europa?.herzien || {})[c] || []).map((v) => [v.celex, v])).values()].sort((a, b) => b.datum.localeCompare(a.datum));
  // waarop een EU-wet te vinden is (tabel en zoekfunctie), met de nummers van de lopende voorstellen; "omnibus" bij een voorstel dat regels vereenvoudigt
  const euZoektekst = (d, europa) => [d.titel, d.kort, d.afkorting, ...(d.alias || []), d.type, d.soort, d.kenmerk, d.verplicht, ...(d.termijnen || []).map((t) => t.tekst), ...(d.plan || []).map((p) => p.tekst),
    ...euHerzien(d, europa).map((v) => `${comNummer(v.celex)}${/vereenvoudig|administratieve lasten/i.test(v.titel) ? " omnibus" : ""}`)].filter(Boolean).join(" ");
  // de datum in de kolom EU-termijn: verstreken omzetting zolang er in Nederland nog een voorstel loopt (gemist), anders de eerstvolgende, anders de laatste
  function euTermijn(d, open, vandaag) {
    const t = [...(d.termijnen || [])].sort((a, b) => MRTags.sortKey(a.datum).localeCompare(MRTags.sortKey(b.datum))), voorbij = (x) => MRTags.sortKey(x.datum) < vandaag;
    const gemist = open.some((o) => o.status !== "Plan in voorbereiding" && o.status !== "Kabinetsstandpunt") && t.find((x) => x.omzetting && voorbij(x));
    return gemist ? { ...gemist, gemist: true } : t.find((x) => !voorbij(x)) || t.at(-1) || null;
  }

  // "Gaat over" bij een titel: de wetten, het EU-recht en de achtergronddocumenten erin als rijen { tekst, adres, extern }, op volgorde in de titel.
  // reeksen: { wetten, docs } (achtergrond() in maak); zelf: het adres van de rij waar het in staat (geen link naar jezelf); elk adres één keer
  function verwijzingen(titel, reeksen, zelf) {
    const eu = new Map(reeksen.docs.filter((d) => d.groep === "eu").flatMap((d) => (d.celex || []).map((c) => [eurLex(c), `#eu-wetgeving?open=${encodeURIComponent(d.id)}`])).reverse());
    const t = (titel || "").replace(/\s+/g, " ").trim(), gehad = new Set();
    const wetten = wetDelen(t, reeksen.wetten).map(([i, n, adres, waar]) => (eu.has(adres) ? [i, n, eu.get(adres), "EU-wetgeving"] : [i, n, adres, waar]));
    return [...wetten, ...docDelen(t, reeksen.docs, wetten)].sort((a, b) => a[0] - b[0])
      .filter(([, , adres]) => adres && adres !== zelf && !gehad.has(adres) && gehad.add(adres))
      .map(([i, n, adres, waar]) => ({ tekst: t.slice(i, n), adres, extern: waar === "EUR-Lex" }));
  }

  // Kamervragen: het kabinet heeft 21 dagen om te antwoorden; r: {vraag, antwoorden, uitstel, datum} (een rij van vraagRijen())
  const ANTWOORD_TERMIJN = 21;
  const dagenTot = (van, tot) => Math.round((Date.parse(tot) - Date.parse(van)) / 864e5);
  // aangenomen motie en de Kamerbrieven van na de stemming (z.vervolg, pipeline/zaken.py): "Brief", of na 90 en 180 dagen zonder brief; anders ""
  const VERVOLG = ["Brief", "Geen brief na 90 dagen", "Geen brief na 180 dagen"];
  function vervolgStand(z, vandaag) {
    if (!z.vervolg || z.uitslag !== "aangenomen" || !z.stemtelling?.datum) return "";
    const n = dagenTot(z.stemtelling.datum, vandaag);
    return z.vervolg.length ? VERVOLG[0] : n > 180 ? VERVOLG[2] : n > 90 ? VERVOLG[1] : "";
  }
  // status van een toezegging: die van het register, en "Termijn verstreken" als de termijn uit de tekst voorbij is en er geen brief bekend is
  // (in het register of, eigen, in data/toezeggingen.json; het register loopt achter)
  const TOEZEGGING_STATUS = ["Termijn verstreken", "Openstaand", "Deels afgedaan", "Afgedaan"];
  function toezeggingStand(t, eigen, vandaag) {
    if (t.status !== "Openstaand") return t.status === "Deels Afgedaan" ? "Deels afgedaan" : t.status;
    return t.termijn && t.termijn < vandaag && !(t.brieven || []).length && !(eigen || []).length ? "Termijn verstreken" : "Openstaand";
  }
  function vraagStand(r, vandaag) {
    if (r.mondeling) return { dagen: null, status: "Beantwoord" }; // dezelfde dag mondeling in het vragenuur beantwoord
    const dagen = r.antwoorden.length || !r.datum ? null : dagenTot(r.datum, vandaag);
    return { dagen, status: r.antwoorden.length ? "Beantwoord" : r.uitstel.length ? "Uitstel gemeld" : dagen > ANTWOORD_TERMIJN ? "Termijn verstreken" : "Open" };
  }

  // TH: tags per item (MRTags.tagsVoor); alleen nodig voor de Agenda (tijdlijn, stemItems, komend)
  // Kamerleden zonder voorletters, zoals in de motietabel: "van het lid A.B. (Anne) Jansen" -> "van het lid Jansen".
  // Alleen in titels die "het lid" of "de leden" noemen, en alleen direct na lid/leden/en/komma (niet "Inzet C.W. Artikel 2.25").
  const zonderVoorletters = (t) => (/\b(het lid|de leden)\b/i.test(t)
    ? t.replace(/(\b(?:lid|leden|en)\s+|,\s*)(?:[A-ZÀ-Ý][a-z]{0,2}\.)+\s*(?:\([^)]*\)\s*)?(?=\p{Lu}|[a-z]{1,3}\s)/gu, "$1")
    : t);
  // De naam van een vergadering (ingediendNaam) in een onderwerp voor de titel en de soort met de dag voor eronder:
  // "Plenair debat (overig): Debat over de Europese top (36915-1) 1e TK, di 16 dec" -> ["Europese top", "Plenair debat, di 16 dec"].
  // Weg: nummers ("(37052)", "(CD 8/12)") en de fase van de behandeling ("(antwoord 1e termijn en rest)"); een naam als "(MIRT)" of "(formeel)" blijft.
  // Eindigt een lange titel op de naam van de wet, "(Wet ...)", dan is dat de titel.
  const vergaderOnderwerp = (naam) => {
    const [, soort, rest, dag = ""] = /^(Tweeminutendebat(?= )|[^:(]+?(?= \([a-z]+\): |: ))(?: \([a-z]+\))?:? (.+?)(, (?:ma|di|wo|do|vr|za|zo) \d{1,2} [a-z]{3})?$/.exec(naam) || [];
    if (!rest) return [naam, ""];
    const t = rest.replace(/^Aansluitend: /, "")
      .replace(/\s*\((?:CD |Kamerstuk |\d{2} ?\d{3}\b|\d{4}Z\d)[^)]*\)/g, "").replace(/\s*\([^)]*\b(?:termijn|1e TK|voortzet+ing)\b[^)]*\)/gi, "")
      .replace(/ (?:(?:antwoord )?1e (?:TK|termijn)(?: \+ rest)?|voortzet+ing)$/, "").replace(/^Debat over (?:de |het )?/, "");
    const wet = /\(((?:[A-Z][a-z]*wet|Wet) [^()]+)\)$/.exec(t);
    return [(wet ? wet[1] : t).replace(/^./, (c) => c.toUpperCase()), soort + dag];
  };
  // "Antwoord op vragen van het lid Kostić over ..." -> ["Kostić"] (alleen als de vraag zelf niet in de data staat)
  const vragenstellersUitTitel = (t) => { const m = /vragen van (?:het lid|de leden) (.+?) (?:over|inzake|naar aanleiding van) /i.exec(t || ""); return m ? m[1].split(/,\s*| en /).map((n) => n.trim()).filter(Boolean) : []; };
  // een verzoek heeft geen termijn, en de koppeling met een antwoord is niet volledig: dus nooit "open" of "verstreken"
  const GEEN_ANTWOORD = "Geen antwoord bekend";
  const isVraag = (x) => x.soort === "Schriftelijke vragen" || x.soort === "Mondelinge vragen";
  // verslag van een commissie met vragen van fracties en antwoorden van het kabinet: feitelijke vragen, schriftelijk overleg
  const isVerslag = (x) => /^Verslag/.test(x.soort || "");
  // Kamerbrief: wat het kabinet uit zichzelf stuurt; vragen, antwoorden en verslagen staan op Vragen en antwoorden (Tobias, 11 dec 2026)
  const isBrief = (x) => !isVraag(x) && !isVerslag(x) && !/^Antwoord/.test(x.soort || "");
  // De tabel Kamervragen: een vraag en haar antwoorden (zelfde zaak) in één rij, met als id de vraag, anders het eerste antwoord;
  // plus een rij per commissieverzoek en per verslag (feitelijke vragen, schriftelijk overleg: vragen en antwoorden in één stuk). Nieuwste eerst.
  function vraagRijen(stukken, verzoeken, vandaag) {
    const per = new Map();
    for (const x of [...(stukken || [])].sort((a, b) => (b.datum || "").localeCompare(a.datum || ""))) {
      if (!isVraag(x) && !/^Antwoord/.test(x.soort || "")) continue;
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
      r.titel = v ? v.onderwerp || v.titel : MRTags.stukTitel(a);
      r.indieners = v ? v.indieners || [] : vragenstellersUitTitel(zonderVoorletters(a.onderwerp || a.titel)).map((naam) => ({ naam }));
      r.ministeries = v ? (v.ministeries && v.ministeries.length ? v.ministeries : [v.ministerie].filter(Boolean)) : [...new Set(r.antwoorden.map((x) => x.ministerie).filter(Boolean))];
      r.link = (v || a).link;
      r.uitstel = (v && v.uitstel) || [];
      r.mondeling = !!v && v.soort === "Mondelinge vragen";
      ({ dagen: r.dagen, status: r.status } = vraagStand(r, vandaag));
      r.dossiers = [...(v ? v.dossiers || [] : []), ...r.antwoorden.flatMap((x) => x.dossiers || [])];
      r.kamerstuk = r.antwoorden.map((x) => x.kamerstuk).find(Boolean) || (v && v.kamerstuk) || null;
      return r;
    });
    for (const x of (stukken || []).filter(isVerslag)) rijen.push({
      id: x.id, zaak: x.zaak, verslag: x, vraag: null, antwoorden: [], uitstel: [], datum: x.datum, titel: x.onderwerp || x.titel,
      indieners: [], ministeries: [x.ministerie].filter(Boolean), link: x.link, dagen: null, dossiers: x.dossiers || [], kamerstuk: x.kamerstuk, status: "Beantwoord" });
    for (const x of verzoeken || []) rijen.push({
      id: x.id, zaak: x.zaak, verzoek: x, vraag: null, antwoorden: [], uitstel: [], datum: x.datum, titel: MRTags.verzoekTitel(x),
      indieners: [], ministeries: x.ministeries, link: x.link, dagen: null, dossiers: [], kamerstuk: null,
      status: x.antwoorden.length ? "Beantwoord" : GEEN_ANTWOORD });
    return rijen.sort((a, b) => (b.datum || "").localeCompare(a.datum || ""));
  }
  // rij van een stuk op de site: een Kamerbrief op Kamerbrieven, een vraag of antwoord in zijn rij van vraagRijen().
  // Geeft (x) => [param, sleutel] voor MRTags.lijstHref.
  function stukRij(stukken) {
    const rij = new Map(vraagRijen(stukken, [], "").flatMap((r) => [r.vraag, r.verslag, ...r.antwoorden].filter(Boolean).map((x) => [x.id, r.id])));
    // een verslag van schriftelijk overleg staat op Debatten (sinds 12 dec 2026)
    return (x) => (isBrief(x) ? ["kamerbrieven", x.id] : x.soort === "Verslag van een schriftelijk overleg" ? ["debatten", x.id] : ["kamervragen", rij.get(x.id) || x.id]);
  }

  // Regels van de "ter informatie"-overzichten bij een agendapunt koppelen aan een activiteit (overzichtAct in maak()).
  // norm: kleine letters, zonder accenten; haakjes weg tenzij houd; al het andere dan a-z en 0-9 wordt een spatie.
  const norm = (s, houd) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(houd ? /$^/ : /\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const OV_SOORT = /^(procedurevergadering|commissiedebat|notaoverleg|wetgevingsoverleg|tweeminutendebat|dertigledendebat|debat|rondetafelgesprek|technische briefing|inbreng(?: [a-z0-9]+)?|gesprek)\b/;
  // ook met een dubbele punt of sterretje na de tijd (LVVN: "14.00 - 17.00: Commissiedebat ...")
  const OV_DATUM = /(?:^|\s)(\d{2})-(\d{2})-(\d{4})\s+(\d{1,2})[.:](\d{2})\*?(?:\s*[-–]\s*\d{1,2}[.:]\d{2}\*?)?:?\s+(.+)$/;
  // de titel zonder soort en zonder beginwoord over, de of het
  const kaal = (n) => n.replace(OV_SOORT, "").trim().replace(/^((over|de|het) )+/, "");

  const FEED_ORDE = { Wetgeving: 0, Wetstemming: 1, Stemming: 2, Vergadering: 3, Ingediend: 4, Stuk: 5, Verzoek: 6, Achtergrond: 7 };

  function maak(data, TH) {
    const stemmingen = data.stemmingen || {}, activiteiten = data.activiteiten || [], zaken = data.zaken || [];
    const wetStb = (z) => ((data.wetstukken || {})[String(z.dossiers[0]?.nummer)] || []).find((d) => d.kamer === "Staatsblad");
    const wetActiviteiten = onthoud((z) => {
      const nr = String(z.dossiers[0]?.nummer || "");
      const act = activiteiten.filter((a) => a.Datum && !["Geannuleerd", "Verplaatst"].includes(a.Status) && a.Soort !== "Procedurevergadering" && kamerstukkenVan(a).has(nr));
      // z.debatten (pipeline): ook debatten van vóór deze Kamerperiode of bij een commissie die de agenda niet volgt
      const bekend = new Set(act.map((a) => a.Nummer));
      return [...act, ...(z.debatten || []).filter((a) => !bekend.has(a.Nummer))];
    }, (z) => z.nummer);
    // het advies van de Raad van State over het wetsvoorstel zelf (niet dat over een latere nota van wijziging), of null
    const wetAdvies = (z) => ((data.wetstukken || {})[String(z.dossiers[0]?.nummer)] || []).find((d) => /^Advies Afdeling advisering/.test(d.soort || "") && !/nota van wijziging/i.test(d.titel || "")) || null;
    function wetFase(z) {
      // shortcut: een wet die de Eerste Kamer verwerpt, blijft in fase Eerste Kamer; pas aan als dat voorkomt
      if (z.uitslag === "aangenomen") return wetStb(z) ? 4 : 3;
      if (AFGEDAAN.includes(z.uitslag)) return 4;
      const soorten = z.besluiten.map((b) => b.soort || "");
      if (stemmingen[z.nummer] || z.uitslag === "aangehouden" || soorten.some((s) => /^Agenderen - stemmingen|^Stemmen - uitstellen/.test(s))) return 2;
      if (soorten.includes("Behandeling wordt voortgezet") || wetActiviteiten(z).some((a) => /^Plenair debat|^Wetgevingsoverleg|^Notaoverleg/.test(a.Soort) && a.Status === "Uitgevoerd")) return 1;
      return 0;
    }
    // De dag waarop een wetsvoorstel elke fase (WET_FASEN) bereikte; "" voor een fase die (nog) niet bereikt of onbekend is
    function wetFaseDatums(z) {
      const fase = wetFase(z), b = (rx) => z.besluiten.filter((x) => x.datum && rx.test(x.soort || "")).map((x) => x.datum).sort()[0] || "";
      const eerst = (...ds) => ds.filter(Boolean).sort()[0] || "";
      const debat = wetActiviteiten(z).filter((a) => /^Plenair debat|^Wetgevingsoverleg|^Notaoverleg/.test(a.Soort) && a.Status === "Uitgevoerd").map((a) => dagNL(new Date(a.Datum)));
      const stem = b(/^Stemmen - (aangenomen|verworpen|zonder)/);
      const d = [z.gestartOp || "", eerst(b(/^Behandeling wordt voortgezet/), ...debat), eerst(b(/^Agenderen - stemmingen|^Stemmen - uitstellen/), stem),
        z.uitslag === "aangenomen" ? stem : "", wetStb(z)?.datum || (AFGEDAAN.includes(z.uitslag) && z.uitslag !== "aangenomen" ? stem : "")];
      return d.map((x, i) => (i <= fase ? x : ""));
    }
    // De stappen van een wetsvoorstel als data (app.js tekent ze): Kamerstukken (of "ingediend"), besluiten, vergaderingen
    // en de geplande stemming. soort: ingediend, stuk, eerstekamer, staatsblad, besluit, activiteit of stemming. Oudste eerst.
    let _acts = null;
    function wetStappen(z, vandaag) {
      const nr = z.dossiers[0]?.nummer, stukken = (data.wetstukken || {})[String(nr)] || [];
      const ic = (data.kalender || []).find((x) => nr && x.kamerstuk === String(nr));
      const s = stukken.length ? [] : [{ datum: z.gestartOp, soort: "ingediend", tekst: "Wetsvoorstel ingediend." }];
      if (ic) s.push({ datum: ic.stappen.start, soort: "consultatie", tekst: "Internetconsultatie", eind: ic.stappen.eind, link: ic.link });
      for (const d of stukken) s.push({ datum: d.datum, soort: d.kamer === "Staatsblad" ? "staatsblad" : d.kamer === "Eerste Kamer" ? "eerstekamer" : "stuk", tekst: d.titel, stuk: d, kenmerk: `${nr}-${d.volgnummer}` });
      for (const b of z.besluiten) {
        const t = STAP_TEKST[b.soort] || (b.tekst || "").trim();
        if (b.datum && t && !STAP_WEG.test(b.soort || "") && !/^Behandeld\.?$/.test(t)) s.push({ datum: b.datum, soort: "besluit", tekst: t });
      }
      _acts ||= new Set(activiteiten.map((a) => a.Nummer));
      for (const a of wetActiviteiten(z)) {
        const dag = dagNL(new Date(a.Datum)), inbreng = isInbreng(a);
        if (inbreng && dag < vandaag) continue; // een verstreken inbrengtermijn staat al als besluit ("Inbreng geleverd")
        s.push({ datum: dag, soort: "activiteit", tekst: typeNaam(a.Soort), act: a, opAgenda: _acts.has(a.Nummer), gepland: a.Status !== "Uitgevoerd" && dag >= vandaag,
          tijd: actTijd(a), wie: a.Voortouwnaam || a.Voortouwafkorting ? commissieNaam(a) : "", inbreng });
      }
      const stem = stemmingen[z.nummer];
      if (stem >= vandaag && !AFGEDAAN.includes(z.uitslag) && !s.some((x) => x.datum === stem && /Stemming/.test(x.tekst)))
        s.push({ datum: stem, soort: "stemming", tekst: "Stemmingen", activiteit: (data.stemActiviteit || {})[z.nummer], gepland: true });
      const gezien = new Set();
      return s.filter((x) => { const k = `${x.datum}|${x.soort}|${x.act?.Nummer || x.stuk?.document || x.tekst}`; return x.datum && !gezien.has(k) && gezien.add(k); })
        .sort((a, b) => a.datum.localeCompare(b.datum));
    }
    // "Eerste Kamer" is een naam en houdt zijn hoofdletters
    const wetStatus = (z, vandaag) => { if (z.ontwerp) return ontwerpFase(z, vandaag).replace(/^./, (c) => c.toLowerCase()); const f = wetFase(z); return f === 4 ? z.uitslag : f === 3 ? WET_FASEN[3] : WET_FASEN[f][0].toLowerCase() + WET_FASEN[f].slice(1); };

    // Waar een motie of amendement is ingediend. Zegt de Kamer het zelf (z.ingediendBij uit de pipeline, ook alleen als tekst),
    // dan geldt dat. Anders (met de toevoeging van het dossier erbij: alle begrotingen zijn 37020):
    // - een motie hoort bij een plenaire vergadering (of wetgevings-/notaoverleg) op de dag van indienen, of anders de dag ervoor,
    //   als het Kamerstukdossier van de motie op de agenda van die vergadering staat;
    // - een amendement (meestal dagen voor het debat ingediend) bij de eerste zo'n vergadering vanaf de dag voor het indienen,
    //   tot en met de stemming, met het Kamerstukdossier op de agenda.
    // Twijfelgevallen (twee vergaderingen) worden niet gekoppeld. Een tweeminutendebat "X (CD d/m)" hoort bij het commissiedebat X van die datum.
    let _mk = null;
    function koppeling() {
      if (_mk) return _mk;
      const plenair = activiteiten.filter((a) => a.Datum && (/^Plenair/.test(a.Soort) || ["Wetgevingsoverleg", "Notaoverleg"].includes(a.Soort)));
      const perDag = new Map();
      for (const a of plenair) { const d = dagNL(a.Datum); if (!perDag.has(d)) perDag.set(d, []); perDag.get(d).push(a); }
      const dagen = [...perDag.keys()].sort();
      const actNr = new Map(activiteiten.map((a) => [a.Nummer, a]));
      const opDag = (d, dn) => (perDag.get(d) || []).filter((a) => { const ks = kamerstukkenVan(a); return dn.some((x) => dossierOpAgenda(ks, x)); });
      const opDatum = (z) => {
        const dn = z.dossiers;
        if (z.soort === "Motie") { const zelf = opDag(z.gestartOp, dn); return zelf.length ? zelf : opDag(plusDagen(z.gestartOp, -1), dn); }
        const van = plusDagen(z.gestartOp, -1), tot = stemmingen[z.nummer] || "9999";
        for (const d of dagen) { if (d < van || d > tot) continue; const hit = opDag(d, dn); if (hit.length) return hit; }
        return [];
      };
      const perAct = new Map(), actVanZaak = new Map();
      for (const z of zaken) {
        if ((z.soort !== "Motie" && z.soort !== "Amendement") || !z.gestartOp) continue;
        const hit = z.ingediendBij ? [actNr.get(z.ingediendBij.Nummer)].filter(Boolean) : opDatum(z);
        if (hit.length !== 1) continue;
        actVanZaak.set(z.nummer, hit[0]);
      }
      // een gewijzigde motie of een gewijzigd amendement zonder eigen vergadering hoort bij die van de versie die het vervangt (`vervangt` uit de pipeline)
      for (const z of zaken) {
        if (z.vervangt && !actVanZaak.has(z.nummer) && actVanZaak.has(z.vervangt)) actVanZaak.set(z.nummer, actVanZaak.get(z.vervangt));
      }
      // de motielijst van een vergadering: alleen moties (een amendement staat bij zijn wetsvoorstel). Een vervangen motie alleen als de nieuwe versie
      // niet bij dezelfde vergadering hoort (aangehouden en bij een later debat gewijzigd): anders telt ze dubbel
      const nieuwere = new Map(zaken.filter((z) => z.vervangt).map((z) => [z.vervangt, z.nummer]));
      for (const z of zaken) {
        const a = z.soort === "Motie" && actVanZaak.get(z.nummer);
        if (a && !(z.uitslag === "vervangen" && actVanZaak.get(nieuwere.get(z.nummer)) === a)) { if (!perAct.has(a.Nummer)) perAct.set(a.Nummer, []); perAct.get(a.Nummer).push(z); }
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
        if (cd) { tmdNaarCd.set(t.Nummer, cd); if (!cdNaarTmd.has(cd.Nummer)) cdNaarTmd.set(cd.Nummer, []); cdNaarTmd.get(cd.Nummer).push(t.Nummer); }
      }
      return (_mk = { perAct, actVanZaak, tmdNaarCd, cdNaarTmd });
    }
    // { act, opSite: true, cd } bij een vergadering op de site (cd: het commissiedebat van een tweeminutendebat);
    // { act, opSite: false } bij een vergadering die de Kamer noemt maar niet op de site staat (act met tkLink, uit de pipeline);
    // { tekst } als de Kamer alleen een tekst geeft (gewijzigde motie); anders null
    function ingediendBij(z) {
      const k = koppeling(), a = k.actVanZaak.get(z.nummer), b = z.ingediendBij;
      if (a) return { act: a, opSite: true, cd: k.tmdNaarCd.get(a.Nummer) || null };
      if (b?.Nummer) return { act: b, opSite: false };
      if (b?.tekst) return { tekst: b.tekst };
      // de vergadering van de vervangen versie staat niet op de site: haar eigen gegevens
      const org = z.vervangt && zaken.find((o) => o.nummer === z.vervangt);
      return org ? ingediendBij(org) : null;
    }
    // de moties die bij deze vergaderingen zijn ingediend; bij een commissiedebat ook die van zijn tweeminutendebatten
    function motiesBij(nummers) {
      const { perAct, cdNaarTmd } = koppeling();
      const alle = [...new Set(nummers.filter(Boolean).flatMap((n) => [n, ...(cdNaarTmd.get(n) || [])]))];
      return [...new Set(alle.flatMap((n) => perAct.get(n) || []))];
    }
    // waar een motie of amendement staat: uitslag ("in behandeling" is er geen), de dag van de stemming (gehouden of gepland),
    // gestemd (er is een telling), gepland (nog geen uitslag en de stemming is vandaag of later) en de plenaire Stemmingen
    function stemStand(z, vandaag) {
      const uitslag = z.uitslag && z.uitslag !== "in behandeling" ? z.uitslag : null, dag = z.stemtelling?.datum || stemmingen[z.nummer] || null;
      return { uitslag, dag, gestemd: !!z.stemtelling, gepland: !uitslag && !!dag && dag >= vandaag, activiteit: (data.stemActiviteit || {})[z.nummer] || null };
    }

    // de rij van een Kamerbrief, vraag of antwoord op de site (stukRij), één keer per geladen data
    let _rij = null;
    // de Kamerstukdossiers (MRTags.dossiers), één keer; dossierHref: de pagina van een dossier of zijn wetsvoorstel, "" als het niet op de site staat
    let _dossiers = null;
    const dossiers = () => _dossiers ||= MRTags.dossiers(data);
    const dossierHref = (d) => { const x = dossiers().get(MRTags.dossierNr(d)); return !x ? "" : x.wet ? `#wetgeving/${x.nr.split("-")[0]}` : `#dossiers/${encodeURIComponent(x.nr)}`; };

    const rijVan = (x) => (_rij ||= stukRij(data.stukken || []))(x);

    // Net binnen: wat er net is gebeurd, nieuwste eerst. Alleen datums op de dag nauwkeurig en niet in de toekomst; geen tijden in de data,
    // dus binnen één dag Wetgeving, Wetstemming, Stemming, Ingediend, Stuk (FEED_ORDE). Ingediende moties en amendementen zonder stemming: één item per
    // vergadering (of dag) en soort (Tobias, 24 nov 2026). param: de lijstpagina (lijstHref); n: hoeveel het item telt. keuze: alleen deze tags of thema's.
    const opKeuze = (keuze) => (soort, x) => !keuze.length || TH.alle[soort](x).some((t) => keuze.includes(t));
    const netBinnen = (vandaag, keuze = []) => gebeurd(vandaag, opKeuze(keuze));
    // past(soort, x): hoort deze zaak of dit stuk erbij
    // lid (tijdlijn van een Kamerlid): ook een motie waarover is gestemd staat op de dag van indienen, en wat het lid meetekende krijgt `mede` en een eigen item
    function gebeurd(vandaag, past, lid = "") {
      const isMede = (x) => !!lid && rolVan(x, lid) === "Medeindiener";
      const isDag = (d) => isDatum(d) && d <= vandaag;
      const lijst = (z) => (z.soort === "Amendement" ? "amendementen" : "moties");
      const items = [], ingediend = new Map(), gestemd = new Map();
      for (const z of zaken) {
        if (z.soort === "Wetgeving" || z.soort === "Initiatiefwetgeving") {
          if (!past("zaak", z)) continue;
          if (isDag(z.gestartOp)) items.push({ soort: "Wetgeving", datum: z.gestartOp, param: "wetten", n: 1, zaak: z, mede: isMede(z) });
          if (!lid && isDag(z.stemtelling?.datum)) items.push({ soort: "Wetstemming", datum: z.stemtelling.datum, param: "wetten", n: 1, zaak: z });
          continue;
        }
        if ((z.soort !== "Motie" && z.soort !== "Amendement") || z.uitslag === "vervangen" || !past("zaak", z)) continue;
        if (!lid && z.stemtelling) { // per stemdag, vergadering en soort één item; zonder bekende vergadering elk apart
          if (!isDag(z.stemtelling.datum)) continue;
          const bij = ingediendBij(z), k = `${z.stemtelling.datum}|${bij?.act?.Nummer || bij?.tekst || z.nummer}|${z.soort}`;
          if (!gestemd.has(k)) { const g = { soort: "Stemming", datum: z.stemtelling.datum, param: lijst(z), n: 0, zaken: [], bij }; gestemd.set(k, g); items.push(g); }
          const g = gestemd.get(k); g.zaken.push(z); g.n++;
          continue;
        }
        if (!isDag(z.gestartOp)) continue;
        const bij = ingediendBij(z), mede = isMede(z), k = `${bij?.act?.Nummer || bij?.tekst || z.gestartOp}|${z.soort}|${mede}`;
        if (!ingediend.has(k)) { const g = { soort: "Ingediend", datum: z.gestartOp, param: lijst(z), n: 0, zaken: [], bij, mede }; ingediend.set(k, g); items.push(g); }
        const g = ingediend.get(k); g.zaken.push(z); g.n++;
      }
      // op die dag ook gestemd over moties uit dezelfde vergadering: één regel, ook met wat is ingetrokken, aangehouden of nog niet gestemd (Tobias)
      for (const g of ingediend.values()) {
        const s = gestemd.get(`${g.datum}|${g.bij?.act?.Nummer || g.bij?.tekst}|${g.zaken[0].soort}`);
        if (s) { s.zaken.push(...g.zaken); s.n += g.n; items.splice(items.indexOf(g), 1); }
      }
      for (const x of data.stukken || []) if (isDag(x.datum) && past("stuk", x)) items.push({ soort: "Stuk", datum: x.datum, param: rijVan(x)[0], n: 1, stuk: x, mede: isMede(x) });
      return items.sort(opFeed);
    }
    const opFeed = (a, b) => b.datum.localeCompare(a.datum) || FEED_ORDE[a.soort] - FEED_ORDE[b.soort];
    // Tijdlijn van een thema (keuze: tags of thema's) of een Kamerstukdossier (nr): Net binnen zonder einde, plus wat daar niet in staat: gehouden
    // vergaderingen (geen procedurevergaderingen), commissieverzoeken en achtergronddocumenten met alle edities
    // (Tobias, 22 dec 2026). Een dossier heeft alleen wat zijn nummer noemt; bij een vergadering is dat de agenda (dossierOpAgenda).
    // Van een Kamerlid (lid): wat het indiende of meetekende, op de dag van indienen, en de vergaderingen waar het deelnemer was. Geen stemmingen: de Kamer stemt per fractie.
    function geschiedenis(vandaag, { keuze = [], nr = "", lid = "" }) {
      const [nummer, toevoeging] = nr.split(/-(.+)/), isDag = (d) => isDatum(d) && d <= vandaag;
      const past = lid ? (_, x) => !!rolVan(x, lid) : nr ? (_, x) => MRTags.inDossier(x, nr) : opKeuze(keuze);
      const items = gebeurd(vandaag, past, lid);
      for (const i of tijdlijn().vast) {
        if (i.gepland || !isDag(i.datum) || (i.soort !== "vergadering" && i.soort !== "samenvatting") || i.a?.Soort === "Procedurevergadering") continue;
        if (lid ? neemtDeel(i.a, lid) : nr ? i.a && dossierOpAgenda(kamerstukkenVan(i.a), { nummer, toevoeging }) : i.onderwerpen.some((t) => keuze.includes(t))) items.push({ soort: "Vergadering", datum: i.datum, vergadering: i });
      }
      if (!nr && !lid) {
        for (const w of data.woo || []) if (isDag(w.datum) && past("stuk", w)) items.push({ soort: "Woo", datum: w.datum, woo: w });
        for (const v of data.verzoeken || []) if (isDag(v.datum) && past("verzoek", v)) items.push({ soort: "Verzoek", datum: v.datum, verzoek: v });
        for (const rij of achtergrond().reeksen) for (const doc of [rij, ...(rij.eerder || [])]) if (isDag(doc.datum) && past("achtergrond", doc)) items.push({ soort: "Achtergrond", datum: doc.datum, doc, rij });
      }
      return items.sort(opFeed);
    }

    // Kamerleden (data/tk/kamerleden.json). lidVan(i): het Kamerlid bij een naam uit de stukken ({ naam, fractie }), of null. Zonder fractie is het een
    // bewindspersoon, ook als die eerder Kamerlid was. Nooit op achternaam alleen (R.J. Dekker is niet S. Dekker).
    const _leden = new Map((data.kamerleden || []).map((l) => [MRTags.lidSleutel(l.naam), l]));
    const lidVan = (i) => (i?.fractie && _leden.get(MRTags.lidSleutel(i.naam))) || null;
    // de rol van een Kamerlid (id) bij een motie, amendement, wetsvoorstel of Kamervraag: Indiener, Medeindiener (ook wie een vraag meetekende) of ""
    const rolVan = (x, id) => { const i = (x.indieners || []).find((i) => lidVan(i)?.id === id); return !i ? "" : /^mede/i.test(i.relatie || "") ? "Medeindiener" : "Indiener"; };
    const neemtDeel = (a, id) => (a?.deelnemers || []).some((d) => lidVan(d)?.id === id);
    // wat een Kamerlid deed: { debatten, moties, amendementen, vragen }, elk [{ x, datum, tags, alle }]. Als indiener of medeindiener, zonder vervangen
    // versies; debatten zijn gehouden vergaderingen, ook gesprekken, waarbij de Kamer het lid als deelnemer noemt
    let _werk = null;
    const lidWerk = (id) => (_werk ||= (() => {
      const uit = new Map([..._leden.values()].map((l) => [l.id, { debatten: [], moties: [], amendementen: [], vragen: [] }]));
      const zet = (namen, soort, bron, x, datum) => {
        const wie = new Set((namen || []).map(lidVan).filter(Boolean));
        if (!wie.size) return;
        const item = { x, datum: datum.slice(0, 10), tags: TH[bron](x), alle: TH.alle[bron](x) };
        for (const l of wie) uit.get(l.id)[soort].push(item);
      };
      for (const a of data.activiteiten || []) if (a.Status === "Uitgevoerd" && a.Datum && (MRTags.isDebat(a) || a.Soort === "Gesprek")) zet(a.deelnemers, "debatten", "act", a, a.Datum);
      for (const z of zaken) if (/^(Motie|Amendement)$/.test(z.soort) && z.uitslag !== "vervangen") zet(z.indieners, z.soort === "Motie" ? "moties" : "amendementen", "zaak", z, z.gestartOp);
      for (const x of data.stukken || []) if (isVraag(x)) zet(x.indieners, "vragen", "stuk", x, x.datum);
      return uit;
    })()).get(id);

    // de teksten die een relevante wet noemen (data/tk/wetteksten/<id>.json, pipeline/wetteksten.js), nieuwste eerst. param: het onderdeel op de pagina van de wet
    const wetTeksten = (lijst) => {
      const van = { zaak: new Map(zaken.map((z) => [z.nummer, z])), stuk: new Map((data.stukken || []).map((x) => [x.id, x])), debat: new Map(tijdlijn().vast.filter((i) => i.a).map((i) => [i.a.Nummer, i])) };
      return lijst.map((r) => {
        const x = r.soort === "ontwerp" ? ontwerp(r.id) : van[r.soort].get(r.id);
        if (!x) return null;
        const param = r.soort === "debat" ? "debatten" : r.soort === "stuk" ? rijVan(x)[0] : { Motie: "moties", Amendement: "amendementen" }[x.soort] || "wetten";
        return { soort: "Wettekst", param, bron: r.soort, x, datum: String((r.soort === "stuk" || r.soort === "debat" ? x.datum : x.gestartOp) || "").slice(0, 10), titel: !!r.titel, zinnen: r.zinnen };
      }).filter((i) => i && i.datum).sort((a, b) => b.datum.localeCompare(a.datum));
    };

    // de achtergronddocumenten (data/achtergrond.json plus begrotingen, rapporten en stukken): één keer; reeksen = de nieuwste editie per reeks.
    // Voor "Gaat over": de wetten uit groep "wet", de documenten uit de groepen met een eigen tab (zonder pagina)
    let _achtergrond = null;
    const achtergrond = () => _achtergrond ||= (() => {
      const alle = MRTags.achtergrond(data.achtergrond, data.begrotingen, data.rapporten, data.stukken);
      const groepen = ((data.achtergrond || {}).groepen || []).filter((g) => !g.verborgen), tabs = new Set(groepen.filter((g) => !g.pagina).map((g) => g.id));
      const reeksen = MRTags.achtergrondReeksen(alle);
      return { alle, groepen, reeksen, verwijs: { wetten: reeksen.filter((d) => d.groep === "wet"), docs: reeksen.filter((d) => tabs.has(d.groep)) } };
    })();
    // EU-wetgeving: wat er in Nederland nog loopt bij een EU-wet: { status, stap, datum, tekst, adres }. Afgeronde wetsvoorstellen tellen niet mee.
    const _eu = new Map();
    function euStand(d, vandaag) {
      if (_eu.has(d.id)) return _eu.get(d.id);
      const noemt = euNoemt(d), bij = new Set(d.bij || []);
      const past = (x, nr) => bij.has(nr) || [x.titel, x.opschrift, x.onderwerp].some((t) => t && noemt(t));
      const wet = (status) => (x) => ({ status, stap: wetStatus(x, vandaag), datum: x.gestartOp, tekst: /wet\b/i.test(x.citeertitel || "") ? x.citeertitel : x.titel, adres: x.ontwerp ? ontwerpHref(x) : `#wetgeving/${x.dossiers[0]?.nummer}` });
      const uit = [
        ...zaken.filter((z) => /wetgeving/i.test(z.soort) && !AFGEDAAN.includes(wetStatus(z, vandaag)) && past(z, String(z.dossiers[0]?.nummer))).map(wet(EU_STATUS[0])),
        ...alleOntwerpen().filter((x) => x.vorm === "Wet" && past(x, x.id)).map(wet(EU_STATUS[1])),
        ...alleOntwerpen().filter((x) => x.vorm === "Amvb" && past(x, x.id)).map((x) => ({ status: EU_STATUS[2], stap: ontwerpFase(x, vandaag).toLowerCase().replace("raad van state", "Raad van State"), datum: x.datum, tekst: x.titel, adres: ontwerpHref(x) })),
        ...(d.plan || []).filter((p) => !p.datum || MRTags.sortKey(p.datum) >= vandaag).map((p) => ({ status: EU_STATUS[3], stap: "", datum: p.datum, tekst: p.tekst, adres: p.url, plan: p })),
        ...(d.standpunt ? [{ status: EU_STATUS[4], stap: "", datum: d.standpunt.datum, tekst: d.standpunt.tekst, adres: d.standpunt.url, plan: d.standpunt }] : []),
      ];
      _eu.set(d.id, uit);
      return uit;
    }
    // de EU-wetten op volgorde van de tabel: per soort, wat in Nederland nog loopt voorop, dan op naam
    const euWetten = (vandaag) => achtergrond().reeksen.filter((d) => d.groep === "eu").sort((a, b) => euGroep(a) - euGroep(b)
      || !euStand(a, vandaag).length - !euStand(b, vandaag).length || a.titel.localeCompare(b.titel, "nl"));
    const verwijzingenVan = (titel, zelf) => verwijzingen(titel, achtergrond().verwijs, zelf);

    let _sam = null;
    const samenvattingVan = (a) => (_sam ||= samenvattingPerActiviteit(data.debatten)).get(a.Nummer);

    // Agenda (en Komt eraan): geplande en uitgevoerde Kameractiviteiten met een datum, samenvattingen zonder (gevonden) activiteit
    // en eigen mijlpalen (data/agenda.json). vast: op een dag, op tijd; vaag: eigen mijlpalen met een vage datum ("2026-Q4").
    // Een eigen mijlpaal die ook als Kameractiviteit bestaat (agendaSleutel), staat er één keer: als die activiteit.
    // k: de volgorde op Agenda en in Komt eraan (volgordeKey)
    // Plenaire dinsdag (data/tk/plenair.json, pipeline): één item p-<datum> voor Vragenuur, Stemmingen en Regeling van werkzaamheden.
    // Een dinsdag die de Kamer nog niet heeft gepubliceerd en geen reces is, krijgt een plaatshouder tot de laatste activiteit in de data;
    // zonder plenair.json (leeg of ontbreekt) geen plaatshouders.
    const plenair = data.plenair || [], plenairDagen = new Set(plenair.map((p) => p.datum));
    // een dag zonder dit onderdeel in plenair.json houdt zijn eigen regel voor stemmingen of vragen (1 sep 2026)
    const inPlenair = (dag, soort) => plenair.some((p) => p.datum === dag && p.delen.some((d) => d.soort === soort));
    const laatsteStem = (z) => (z.besluiten || []).filter((b) => /^Stemmen - /.test(b.soort || "") && b.datum).map((b) => b.datum.slice(0, 10)).sort().pop();
    const PLEN_VOLGORDE = ["Vragenuur", "Stemmingen", "Regeling van werkzaamheden"];
    const plenTitel = (soorten) => { const n = PLEN_VOLGORDE.filter((s) => soorten.includes(s)).map((s) => s.toLowerCase()), t = n.length > 1 ? `${n.slice(0, -1).join(", ")} en ${n.at(-1)}` : n[0] || "plenaire vergadering"; return t[0].toUpperCase() + t.slice(1); };
    function plenairItems(vandaag, vragenPerDag, acts) {
      if (!plenair.length) return [];
      const stemPerDag = new Map();
      for (const z of zaken) {
        if (z.soort !== "Motie" && z.soort !== "Amendement") continue;
        const dag = stemmingen[z.nummer] || laatsteStem(z);
        if (dag && plenairDagen.has(dag)) stemPerDag.set(dag, [...(stemPerDag.get(dag) || []), z]);
      }
      const uit = plenair.map((p) => {
        const delen = [];
        for (const d of p.delen || []) {
          const ronde = { tijd: d.tijd || "", eind: d.eind || "", status: d.status, video: d.video || null };
          const eerder = d.soort === "Stemmingen" && delen.find((x) => x.soort === "Stemmingen");
          if (eerder) { eerder.rondes.push(ronde); eerder.aantal += d.aantal || 0; continue; } // twee rondes stemmingen: één deel
          delen.push({ ...d, rondes: [ronde], ...(d.soort === "Vragenuur" ? { vragen: vragenPerDag.get(p.datum) || [] } : d.soort === "Stemmingen" ? { zaken: stemPerDag.get(p.datum) || [] } : {}) });
        }
        const rondes = delen.flatMap((d) => d.rondes), vroeg = rondes.filter((r) => r.tijd && r.tijd < "17:00");
        const tijd = rondes.map((r) => r.tijd).filter(Boolean).sort()[0] || "", eind = vroeg.map((r) => r.eind).filter(Boolean).sort().pop() || "";
        const vragen = delen.flatMap((d) => d.vragen || []), zk = delen.flatMap((d) => d.zaken || []), soorten = delen.map((d) => d.soort);
        return { id: "p-" + p.datum, datum: p.datum, k: volgordeKey(p.datum, tijd), tijd, eind: eind > tijd ? eind : "", type: "Plenaire vergadering", types: ["Vragenuur", "Stemmingen"].filter((t) => soorten.includes(t)),
          titel: plenTitel(soorten), commissie: "Plenaire vergadering", ministerie: [...new Set(vragen.map((x) => x.ministerie).filter(Boolean))],
          tags: [...new Set([...vragen.flatMap((x) => TH.stuk(x)), ...zk.flatMap((z) => TH.zaak(z))])], onderwerpen: [...new Set([...vragen.flatMap((x) => TH.alle.stuk(x)), ...zk.flatMap((z) => TH.alle.zaak(z))])],
          gepland: p.datum >= vandaag && rondes.some((r) => r.status === "Gepland"), delen, soort: "plenair", url: "" };
      });
      const laatste = acts.map((a) => dagNL(new Date(a.Datum))).sort().pop() || "";
      let dag = vandaag;
      while (new Date(dag + "T12:00:00").getDay() !== 2) dag = plusDagen(dag, 1);
      for (; dag <= laatste; dag = plusDagen(dag, 7)) {
        if (plenairDagen.has(dag) || recesOp(dag, data.recessen?.recessen)) continue;
        uit.push({ id: "p-" + dag, datum: dag, k: volgordeKey(dag, "14:00"), tijd: "14:00", eind: "", type: "Plenaire vergadering", types: ["Vragenuur", "Stemmingen"], titel: plenTitel(PLEN_VOLGORDE),
          commissie: "Plenaire vergadering", ministerie: [], tags: [], onderwerpen: [], gepland: true, delen: [], soort: "plaatshouder", url: "" });
      }
      return uit;
    }
    let _ti = null;
    // De items van de Agenda. `soort` zegt wat het is; wat een soort doet (anker, voorbij, uitklappen) staat in SOORTEN in agenda.js:
    // vergadering en inbreng (met de activiteit in `a`), samenvatting (zonder activiteit), mijlpaal (data/agenda.json), vragenuur, plenair (een dinsdag),
    // plaatshouder (een dinsdag die de Kamer nog niet heeft gepubliceerd), consultatie (de sluitingsdatum), stemming (stemItems) en aanvraag (aangevraagd). `type` is de tekst op de site.
    function tijdlijn() {
      if (_ti) return _ti;
      const acts = (data.activiteiten || []).filter((a) => a.Datum && (a.Status === "Gepland" || a.Status === "Uitgevoerd"));
      const nummers = new Set(acts.map((a) => a.Nummer));
      const getoond = new Set();
      // zonder bewindspersoon (procedurevergadering, briefing, inbreng) geldt het ministerie van de commissie, als dat een bekend ministerie is
      const bekend = new Set(acts.flatMap((a) => a.ministeries || []));
      const ministeriesVan = (a) => a.ministeries && a.ministeries.length ? a.ministeries : [commissieNaam(a)].filter((m) => bekend.has(m));
      const items = acts.map((a) => {
        const sam = samenvattingVan(a);
        // hoort een samenvatting bij meer activiteiten, dan staat ze bij de hoofdactiviteit; de andere verwijzen ernaar
        const hier = !!sam && !getoond.has(sam.id) && (!sam.activiteit || sam.activiteit === a.Nummer || !nummers.has(sam.activiteit));
        if (hier) getoond.add(sam.id);
        const tijd = klok(a), inbreng = isInbreng(a);
        // eindtijd onder de begintijd, zodat je ziet wat tegelijk loopt (Tobias, 23 nov 2026); niet bij een inbrengtermijn
        const eind = !inbreng && tijd && a.Eindtijd && dagNL(new Date(a.Eindtijd)) === dagNL(new Date(a.Datum)) ? tijdNL(a.Eindtijd) : "";
        const datum = dagNL(new Date(a.Datum));
        return { id: hier ? "d-" + sam.id : "a-" + a.Nummer, datum, k: volgordeKey(datum, tijd, inbreng), tijd: actTijd(a), eind: eind > tijd ? eind : "", soort: inbreng ? "inbreng" : "vergadering",
          type: typeNaam(a.Soort), titel: a.Onderwerp, commissie: commissieNaam(a), ministerie: [...new Set([...ministeriesVan(a), ...((sam && sam.ministeries) || [])])],
          a, sam, samHier: hier, gepland: a.Status === "Gepland", tags: sam ? TH.debat(sam) : TH.act(a), onderwerpen: sam ? TH.alle.debat(sam) : TH.alle.act(a), url: tkActLink(a) };
      });
      for (const d of data.debatten || []) {
        if (getoond.has(d.id) || !isDatum(d.datum)) continue;
        items.push({ id: "d-" + d.id, soort: "samenvatting", datum: d.datum, k: volgordeKey(d.datum), tijd: "", type: typeNaam(d.type), titel: d.titel, commissie: d.commissie || "",
          ministerie: d.ministeries || [], sam: d, samHier: true, gepland: false, tags: TH.debat(d), onderwerpen: TH.alle.debat(d), url: d.tkLink || "" });
      }
      const eigen = eigenAgenda(data).map((i) => ({
        id: "", datum: i.datum, k: volgordeKey(sortKey(i.datum), i.tijd), tijd: i.tijd || "", type: i.type || "Mijlpaal", titel: i.titel, soort: "mijlpaal", url: i.url, bron: i.bron, brondatum: i.brondatum, artikel: i.artikel, citaat: i.citaat,
        commissie: "", ministerie: [], tags: TH.agenda(i), onderwerpen: TH.alle.agenda(i), gepland: true }));
      // vragenuur: elke dinsdag om 14:00, één regel per dag met de mondelinge vragen over milieu eronder (de activiteit Vragenuur zelf
      // haalt de pipeline niet op: die gaat niet per onderwerp)
      const vandaag = data.vandaag || dagNL(new Date()); // data.vandaag: alleen voor de tests
      const perDag = new Map();
      for (const x of data.stukken || []) {
        if (x.soort !== "Mondelinge vragen" || !isDatum(x.datum)) continue;
        if (!perDag.has(x.datum)) perDag.set(x.datum, []);
        perDag.get(x.datum).push(x);
      }
      for (const [datum, vragen] of perDag) {
        if (inPlenair(datum, "Vragenuur")) continue; // die dag staat in de plenaire dag (p-<datum>)
        const n = vragen.length;
        items.push({ id: "v-" + datum, datum, k: volgordeKey(datum, "14:00"), tijd: "14:00", type: "Vragenuur", titel: n === 1 ? vragen[0].onderwerp || vragen[0].titel : `${n} mondelinge vragen`,
          commissie: "Plenaire vergadering", ministerie: [...new Set(vragen.map((x) => x.ministerie).filter(Boolean))], tags: [...new Set(vragen.flatMap((x) => TH.stuk(x)))], onderwerpen: [...new Set(vragen.flatMap((x) => TH.alle.stuk(x)))],
          gepland: datum >= vandaag, vragen, soort: "vragenuur", url: "" });
      }
      items.push(...plenairItems(vandaag, perDag, acts));
      // de laatste dag om te reageren op een consultatie (Tobias, 23 dec 2026); na die dag staat het ontwerp er niet meer
      for (const x of ontwerpen("consultaties")) if (x.stappen.eind) items.push({ id: "c-" + x.id, datum: x.stappen.eind, k: volgordeKey(x.stappen.eind), tijd: "", type: "Consultatie sluit", titel: x.titel,
        commissie: "", ministerie: x.ministerie ? [x.ministerie] : [], tags: TH.zaak(x), onderwerpen: TH.alle.zaak(x), gepland: true, soort: "consultatie", url: ontwerpHref(x) });
      return (_ti = { vast: [...items, ...eigen.filter((i) => isDatum(i.datum))].sort(opK), vaag: eigen.filter((i) => !isDatum(i.datum)).sort(opK) });
    }

    // Plenaire stemmingen: moties en amendementen zonder uitslag met een stemmingsdatum vanaf vandaag, als één item per dag
    // (vroegste tijd van die dag); met { geweest: true } de stemdagen voor vandaag (voor Geweest; datum uit de stemmingen, anders
    // het laatste besluit "Stemmen - ..."). keuze beperkt de telling tot die tags of thema's; tags en onderwerpen (met de thema's, voor het filter): van alle getelde moties.
    function stemItems(vandaag, keuze = [], { geweest = false } = {}) {
      const perDag = new Map();
      for (const z of zaken) {
        if (z.soort !== "Motie" && z.soort !== "Amendement") continue;
        const dag = geweest ? stemmingen[z.nummer] || laatsteStem(z) : stemmingen[z.nummer];
        if (!dag || inPlenair(dag, "Stemmingen") || (geweest ? dag >= vandaag : !stemStand(z, vandaag).gepland)) continue;
        const th = TH.alle.zaak(z);
        if (keuze.length && !th.some((x) => keuze.includes(x))) continue;
        const t = perDag.get(dag) || { m: 0, a: 0, tijd: "", tags: new Set(), onderwerpen: new Set(), zaken: [] };
        if (z.soort === "Amendement") t.a++; else t.m++;
        TH.zaak(z).forEach((x) => t.tags.add(x));
        th.forEach((x) => t.onderwerpen.add(x));
        t.zaken.push(z);
        const tijd = (data.stemTijd || {})[z.nummer];
        if (tijd && (!t.tijd || tijd < t.tijd)) t.tijd = tijd;
        perDag.set(dag, t);
      }
      const deel = (n, een, meer) => (n ? `${n.toLocaleString("nl-NL")} ${n === 1 ? een : meer}` : "");
      return [...perDag].sort((a, b) => a[0].localeCompare(b[0])).map(([dag, t]) => ({ id: "s-" + dag, datum: dag, k: volgordeKey(dag, t.tijd, true), tijd: t.tijd,
        type: "Stemmingen", titel: [deel(t.m, "motie", "moties"), deel(t.a, "amendement", "amendementen")].filter(Boolean).join(" en "), zaken: t.zaken,
        commissie: "Plenaire vergadering", ministerie: [], tags: [...t.tags], onderwerpen: [...t.onderwerpen], gepland: !geweest, soort: "stemming" }));
    }
    // het commissiedebat van een tweeminutendebat en de tweeminutendebatten van een commissiedebat (als activiteiten)
    function tweeminuten(nummer) {
      const { tmdNaarCd, cdNaarTmd } = koppeling();
      const actNr = new Map(activiteiten.map((a) => [a.Nummer, a]));
      return { cd: tmdNaarCd.get(nummer) || null, tmds: (cdNaarTmd.get(nummer) || []).map((n) => actNr.get(n)).filter(Boolean) };
    }
    // Aangevraagd: plenaire debatten zonder datum (sinds 12 dec 2026; plan "Meer Kamerprocessen"): de Kamer zet ze op de lijst bij de
    // Regeling van werkzaamheden (datum in Noot). Een dertigleden- of meerderheidsdebat vervalt na 12 weken, tenzij verlengd (Reglement van Orde, art. 12.8);
    // valt dat in een reces, dan de eerste dag erna. Tweeminutendebatten vervallen niet. Zelfde vorm als de items van tijdlijn() (voor de filters).
    const MND = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
    const recessen = data.recessen?.recessen || [];
    // Ook commissievergaderingen zonder datum (22 dec 2026, Tobias), behalve als dezelfde vergadering al met datum is ingepland (de Kamer laat de oude regel staan).
    function aangevraagd() {
      const sleutel = (a) => `${a.Soort} ${norm(a.Onderwerp)}`, ingepland = new Set(activiteiten.filter((a) => a.Datum && a.Status === "Gepland").map(sleutel));
      return activiteiten.filter((a) => !a.Datum && a.Status === "Gepland" && ((a.Soort || "").startsWith("Plenair debat") ? /Regeling van werkzaamheden/i.test(a.Noot || "") : !ingepland.has(sleutel(a))))
        .map((a) => {
          const m = /van (\d{1,2}) ([a-z]+) (\d{4})/i.exec(String(a.Noot).replace(/<[^>]+>/g, ""));
          const dag = m && MND.includes(m[2].toLowerCase()) ? `${m[3]}-${String(MND.indexOf(m[2].toLowerCase()) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
          const vervalt = dag && /dertigleden|\(debat\)/.test(a.Soort) ? naReces(plusDagen(dag, 84), recessen) : "";
          return { id: "a-" + a.Nummer, soort: "aanvraag", aangevraagd: dag, vervalt, type: typeNaam(a.Soort), titel: a.Onderwerp, commissie: commissieNaam(a),
            ministerie: a.ministeries || [], tags: TH.act(a), onderwerpen: TH.alle.act(a), a, gepland: true, url: tkActLink(a) };
        }).sort((x, y) => y.aangevraagd.localeCompare(x.aangevraagd) || x.commissie.localeCompare(y.commissie) || x.titel.localeCompare(y.titel));
    }
    // De activiteit bij een regel van een overzicht (soort, titel; met datum en tijd, of zonder datum een geplande), of null.
    // Alleen bij precies één treffer; nooit op tijd alleen raden (anders linkt "Wet open overheid" aan een Energieraad).
    let _ov = null;
    function overzichtAct(regel) {
      const m = OV_DATUM.exec(regel), n = norm(m ? m[6] : String(regel).replace(/^(?:-\s+)?(?:(?:\d+|##)\.\s+)?/, "")), soort = OV_SOORT.exec(n)?.[0], titel = kaal(n);
      if (!soort || !titel) return null;
      _ov ||= activiteiten.map((a) => ({ a, kaal: kaal(norm(a.Onderwerp)), plat: norm(`${a.Soort} ${a.Onderwerp}`, true), dt: a.Datum ? `${dagNL(new Date(a.Datum))} ${tijdNL(a.Aanvangstijd || a.Datum)}` : "" }));
      const dt = m && `${m[3]}-${m[2]}-${m[1]} ${m[4].padStart(2, "0")}:${m[5]}`;
      const gelijk = (k) => k && (k === titel || (k.length >= 12 && titel.length >= 12 && (k.startsWith(titel) || titel.startsWith(k))));
      const treffers = _ov.filter((e) => gelijk(e.kaal) && (m ? e.dt === dt : e.a.Status === "Gepland" && e.a.Soort !== "Procedurevergadering" && e.plat.includes(soort)));
      return treffers.length === 1 ? treffers[0].a : null;
    }
    // waar de regel naartoe linkt: de Agenda, bij een aangevraagd debat zonder datum de zoekopdracht daarop, anders (verplaatst of zonder datum)
    // tweedekamer.nl; een regel met een Kamerstuknummer naar dat dossier of wetsvoorstel als de site het heeft. null: gewone tekst.
    let _aanv = null;
    function overzichtLink(regel) {
      const a = overzichtAct(regel);
      if (a) {
        if (a.Datum && (a.Status === "Gepland" || a.Status === "Uitgevoerd")) return { href: `#agenda/a-${a.Nummer}` };
        if ((_aanv ||= new Set(aangevraagd().map((i) => i.a))).has(a)) return { href: `#agenda?aangevraagd=1&q=${encodeURIComponent(a.Onderwerp)}` };
        return { href: tkActLink(a), extern: true };
      }
      const k = /^(?:-\s+)?(\d{2}) ?(\d{3})\b/.exec(regel), h = k && dossierHref({ nummer: k[1] + k[2] });
      return h ? { href: h } : null;
    }

    // Komt eraan: wat vanaf vandaag gepland staat op de Agenda (zonder procedurevergaderingen), eigen mijlpalen zonder precieze datum
    // en de eerstvolgende stemming; in de volgorde van de Agenda. keuze: alleen deze tags of thema's.
    function komend(vandaag, keuze = []) {
      const { vast, vaag } = tijdlijn();
      let plen = false; // van de plenaire dinsdagen alleen de eerstvolgende gepubliceerde, geen plaatshouders
      return [...vast.filter((i) => i.gepland && i.datum >= vandaag && i.a?.Soort !== "Procedurevergadering"), ...vaag, ...stemItems(vandaag, keuze).slice(0, 1)]
        .filter((i) => !keuze.length || i.onderwerpen.some((x) => keuze.includes(x))).filter((i) => i.soort !== "plaatshouder" && (i.soort !== "plenair" || (!plen && (plen = true)))).sort(opK);
    }

    // Kamerbrieven met een ontwerp in voorhang (woorden uit config.json, "voorhang"); een brief telt één keer per onderwerp en dag
    // (dezelfde brief staat soms onder twee Kamerstukken)
    let voorhangRijen = null;
    // wetten, AMvB's en regelingen (vorm "Wet", "Amvb", "Regeling") die het kabinet voorbereidt (data/tk/kalender.json), in de vorm van een zaak, zodat de tabellen
    // ze gewoon tonen; tab: de pagina waar het ontwerp nu staat. Voorhangbrieven over hetzelfde besluit horen erbij (nieuwste eerst) en zijn dan geen eigen rij
    let _ontwerpen = null;
    const alleOntwerpen = () => _ontwerpen ||= (data.kalender || []).filter((x) => !x.kamerstuk).map((x) => {
      const brieven = (data.stukken || []).filter((s) => x.brieven.includes(s.id)).sort((a, b) => b.datum.localeCompare(a.datum));
      const datum = [x.datum, brieven[0]?.datum].filter(Boolean).sort().at(-1) || null;
      return { ...x, ontwerp: true, vorm: x.soort, tab: ontwerpTab(x, data.vandaag || dagNL(new Date())), nummer: x.id, soort: "Wetgeving", onderwerp: x.titel, indieners: [], dossiers: [], brieven, datum, gestartOp: datum };
    });
    const ontwerpen = (tab) => alleOntwerpen().filter((x) => x.tab === tab), ontwerp = (id) => alleOntwerpen().find((x) => x.id === id);
    const bijOntwerp = new Set((data.kalender || []).flatMap((x) => x.brieven || []));
    const voorhang = () => voorhangRijen ||= (() => {
      const { woorden = [], niet = [] } = (data.config || {}).voorhang || {}, ja = new RegExp(woorden.join("|"), "i"), nee = new RegExp(niet.join("|"), "i"), gezien = new Set();
      return (data.stukken || []).filter((x) => {
        const t = `${x.onderwerp || ""} ${x.titel || ""}`, k = `${x.onderwerp}|${x.datum}`;
        if (x.soort !== "Brief regering" || !woorden.length || !ja.test(t) || (niet.length && nee.test(t)) || bijOntwerp.has(x.id) || gezien.has(k)) return false;
        gezien.add(k); return true;
      }).map((x) => ({ ...x, voorhang: true, onderwerp: (x.onderwerp || x.titel).replace(/^Voorhang\s+/i, "").replace(/^./, (c) => c.toUpperCase()) }));
    })();

    return { wetStb, wetAdvies, wetActiviteiten, wetFase, wetFaseDatums, wetStatus, wetStappen, ingediendBij, motiesBij, stemStand, rijVan, dossiers, dossierHref, netBinnen, geschiedenis, samenvattingVan, achtergrond, lidVan, rolVan, neemtDeel, lidWerk, verwijzingen: verwijzingenVan, tijdlijn, stemItems, komend, aangevraagd, overzichtAct, overzichtLink, tweeminuten, voorhang, ontwerpen, ontwerp, wetTeksten, euStand, euWetten };
  }

  // De weken van de Agenda ([maandag, dagen], in volgorde) als koppen: opeenvolgende weken zonder items in hetzelfde reces zijn er samen één
  // (Tobias, 22 dec 2026). weken: de maandagen, oudste eerst.
  function weekKoppen(lijst, recessen) {
    const uit = [];
    for (const [w, dagen] of lijst) {
      const reces = [0, 1, 2, 3, 4, 5, 6].map((k) => recesOp(plusDagen(w, k), recessen)).find(Boolean) || null, vorige = uit.at(-1);
      if (reces && !dagen.size && vorige?.reces === reces && !vorige.dagen.size) vorige.weken = [...vorige.weken, w].sort();
      else uit.push({ weken: [w], dagen, reces });
    }
    return uit;
  }

  // naam van het reces in een weekkop; valt maar een deel van de getoonde dagen (van t/m tot) in het reces, dan met de dagen erbij
  function recesNaam(reces, van, tot, dag) {
    const begin = reces.van > van, eind = reces.tot < tot;
    return reces.naam + (begin && eind ? ` ${dag(reces.van)} t/m ${dag(reces.tot)}` : begin ? ` vanaf ${dag(reces.van)}` : eind ? ` t/m ${dag(reces.tot)}` : "");
  }

  return { maak, vergaderOnderwerp, isInbreng, EU_GROEPEN, euGroep, EU_STATUS, euNoemt, euTermijn, euHerzien, euZoektekst, comNummer, DICTUM, weekKoppen, recesNaam, amvbFase, ontwerpTab, wetZoeker, ONTWERP_FASEN, VOORHANG_DAGEN, soortTekst, commissieWaarden, COMMISSIES_VAST, ENKELVOUD, vervaltAangehouden, naReces, recesOp, volgordeKey, opK, stemTabellen, kamerstukkenVan, plusDagen, leesDatum, inPeriode, tijdNL, actTijd, commissieNaam, tkActLink, tkPlenair, wetDelen, docDelen, verwijzingen, ANTWOORD_TERMIJN, dagenTot, VERVOLG, vervolgStand, TOEZEGGING_STATUS, toezeggingStand, vraagStand, zonderVoorletters, GEEN_ANTWOORD, isVraag, isBrief, vraagRijen, stukRij, WET_FASEN, WET_STAPPEN, AFGEDAAN };
});
