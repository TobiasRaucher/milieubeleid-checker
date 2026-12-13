/* MilieuRadar: de vaste thema-indeling (THEMAS), de regels die thema's voorstellen, de goedgekeurde mapping
   (data/themas-mapping.json) en één lijst van alle items die een thema kunnen krijgen.
   Werkt in de browser (window.MRThemas) en in Node (pipeline/themas_review.js, pipeline/themas_noscript.js). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MRThemas = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // De vaste taxonomie. Volgorde is de volgorde op de site. Geen kleur of icoon per thema (DESIGN.md, "Themes").
  const THEMAS = Object.freeze([
    { slug: "energie-klimaat", label: "Energie & klimaat", volgorde: 1,
      description: "Klimaatdoelen en de Klimaatwet, uitstoot van broeikasgassen, het energiesysteem, het stroomnet, gas, kernenergie en duurzame energie." },
    { slug: "industrie-circulaire-economie", label: "Industrie & circulaire economie", volgorde: 2,
      description: "Verduurzaming van de industrie en maatwerkafspraken, grondstoffen, afval en recycling, en chemische stoffen zoals pfas." },
    { slug: "mobiliteit-infrastructuur", label: "Mobiliteit & infrastructuur", volgorde: 3,
      description: "Wegverkeer, openbaar vervoer, luchtvaart en scheepvaart, en de infrastructuur waarover dat gaat." },
    { slug: "gebouwde-omgeving", label: "Gebouwde omgeving", volgorde: 4,
      description: "Woningen en gebouwen: bouwen, isoleren en verwarmen, en de verduurzaming van de bestaande voorraad." },
    { slug: "landbouw-natuur-stikstof", label: "Landbouw, natuur & stikstof", volgorde: 5,
      description: "Stikstof, mest en veehouderij, gewasbescherming, natuurherstel, Natura 2000 en biodiversiteit." },
    { slug: "water-bodem", label: "Water & bodem", volgorde: 6,
      description: "Waterkwaliteit, drinkwater en grondwater, de Kaderrichtlijn Water, bodemkwaliteit en bodemdaling." },
    { slug: "luchtkwaliteit", label: "Luchtkwaliteit", volgorde: 7,
      description: "Fijnstof, luchtverontreiniging en uitstoot van schadelijke stoffen naar de lucht, en de gevolgen voor gezondheid." },
    { slug: "oceanen", label: "Oceanen", volgorde: 8,
      description: "De Noordzee en de Waddenzee, visserij, mariene natuur, diepzeemijnbouw en internationale afspraken over de oceaan." },
    { slug: "adaptatie", label: "Adaptatie", volgorde: 9,
      description: "Aanpassen aan klimaatverandering: waterveiligheid en dijken, zeespiegelstijging, droogte, hitte en wateroverlast." },
    { slug: "sectoroverstijgend", label: "Sectoroverstijgend", volgorde: 10,
      description: "Beleid dat alle sectoren raakt: het stelsel van milieuwetten en de Omgevingswet, ruimtelijke ordening, vergunningverlening en handhaving, de EU-Milieuraad en brede verkenningen." },
  ]);
  const PER_SLUG = new Map(THEMAS.map((t) => [t.slug, t]));

  // tekst in kleine letters zonder accenten; de regels in data/themas.json gaan daarvan uit
  const norm = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // een eigen agendaregel (data/agenda.json) en een Kameractiviteit op dezelfde dag met hetzelfde begin van de titel zijn hetzelfde;
  // zelfde regel in pipeline/controle.py (agenda_sleutel)
  const agendaSleutel = (datum, titel) => `${datum || ""}|${norm(titel).slice(0, 20)}`;
  // fn(x) één keer per sleutel k(x)
  const onthoud = (fn, k) => { const m = new Map(); return (x) => { const id = k(x); if (!m.has(id)) m.set(id, fn(x)); return m.get(id); }; };
  // samenvatting (data/debatten.json) per activiteitnummer (activiteit en extraActiviteiten). Alleen op nummer: een samenvatting
  // zonder nummer hoort bij geen activiteit. Eén regel voor Agenda, thema's en zoeken (ook maak_ics.js en controle.py koppelen zo).
  const samenvattingPerActiviteit = (debatten) => new Map([...(debatten || [])].reverse().flatMap((d) => [d.activiteit, ...(d.extraActiviteiten || [])].filter(Boolean).map((n) => [n, d])));
  const sleutel = {
    zaak: (z) => "zaak:" + z.nummer,
    stuk: (s) => "stuk:" + s.id,
    verzoek: (v) => "verzoek:" + v.id,
    debat: (nummerOfId) => "debat:" + nummerOfId,
    agenda: (i) => "agenda:" + (i.datum || "zonder-datum") + "-" + norm(i.titel).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60),
  };

  // regels: { slug: { trefwoorden: [regex], alleenZonderAndere: [regex] } }
  // mapping: { "zaak:2026Z25015": { themas: [...], bron: "..." }, ... } (platte sleutels; velden met _ worden genegeerd)
  function maak(regels, mapping) {
    const R = (regels && regels.regels) || {};
    const lijst = THEMAS.map((t) => ({
      ...t,
      re: ((R[t.slug] || {}).trefwoorden || []).map((x) => new RegExp(x)),
      reZwak: ((R[t.slug] || {}).alleenZonderAndere || []).map((x) => new RegExp(x)),
    }));
    const M = mapping || {};
    const treffers = (re, tekst) => re.filter((r) => r.test(tekst)).map((r) => r.source);

    // Voorstel op basis van de regels, met de grond ervoor.
    // zekerheid: "titel" (trefwoord in de titel), "context" (in minstens twee overige teksten), "dossier" (in de dossiertitel),
    // "zwak" (één treffer in de overige teksten: niet toegekend, wel als suggestie), "geen".
    // dossiers: titels van de Kamerstukdossiers; tellen alleen als de titel zelf niets oplevert (begrotingen alleen als suggestie)
    function voorstel(titel, overig, dossiers) {
      const t = norm(titel), rest = (overig || []).filter(Boolean).map(norm);
      const uit = [], grond = {};
      for (const th of lijst) {
        const inTitel = treffers(th.re, t);
        const inRest = rest.filter((n) => th.re.some((r) => r.test(n))).length;
        if (inTitel.length) { uit.push({ slug: th.slug, z: "titel" }); grond[th.slug] = inTitel; }
        else if (inRest >= 2) { uit.push({ slug: th.slug, z: "context" }); grond[th.slug] = [...new Set(rest.flatMap((n) => treffers(th.re, n)))]; }
      }
      // trefwoorden die alleen tellen als geen ander thema in de titel staat (bv. "milieubeleid" zonder onderwerp)
      if (!uit.some((x) => x.z === "titel")) for (const th of lijst) {
        if (uit.some((x) => x.slug === th.slug)) continue;
        const zw = treffers(th.reZwak, t);
        if (zw.length) { uit.push({ slug: th.slug, z: "titel" }); grond[th.slug] = zw; }
      }
      if (uit.length) {
        const z = uit.some((x) => x.z === "titel") ? "titel" : "context";
        return { themas: sorteer(uit.map((x) => x.slug)), zekerheid: z, grond, suggestie: [] };
      }
      const dos = (dossiers || []).filter(Boolean).map(norm);
      // begrotingen en verzameldossiers van EU-raden (bv. "Raad voor Vervoer, Telecommunicatie en Energie", waar ook de Telecomraad onder valt)
      // zeggen te weinig over het onderwerp: alleen als suggestie
      const begroting = (n) => /begroting|^raad |^europese raad|milieuraad/.test(n);
      const inDossier = lijst.filter((th) => dos.some((n) => !begroting(n) && th.re.some((r) => r.test(n))));
      // sectoroverstijgend telt in een dossiertitel alleen als er geen ander thema in staat ("Wijziging van de Wet milieubeheer ... groen gas")
      if (inDossier.length > 1) inDossier.splice(0, inDossier.length, ...inDossier.filter((th) => th.slug !== "sectoroverstijgend"));
      if (inDossier.length) {
        for (const th of inDossier) grond[th.slug] = [...new Set(dos.flatMap((n) => treffers(th.re, n)))];
        return { themas: sorteer(inDossier.map((th) => th.slug)), zekerheid: "dossier", grond, suggestie: [] };
      }
      const zwak = lijst.filter((th) => [...rest, ...dos].some((n) => th.re.some((r) => r.test(n)))).map((th) => th.slug);
      return { themas: [], zekerheid: zwak.length ? "zwak" : "geen", grond: {}, suggestie: zwak };
    }
    const voor = (titel, overig, dossiers) => voorstel(titel, overig, dossiers).themas;
    // goedgekeurde mapping eerst; anders de regels
    function item(sl, titel, overig, dossiers) {
      const m = M[sl];
      if (m && Array.isArray(m.themas)) return sorteer(m.themas.filter((s) => PER_SLUG.has(s)));
      return voor(titel, overig, dossiers);
    }
    const bron = (sl) => (M[sl] ? M[sl].bron || "mapping" : "regels");
    return { lijst: THEMAS, voorstel, voor, item, bron, inMapping: (sl) => !!M[sl], naam: (s) => PER_SLUG.get(s)?.label || s, bestaat: (s) => PER_SLUG.has(s), thema: (s) => PER_SLUG.get(s) };
  }
  const sorteer = (slugs) => [...new Set(slugs)].sort((a, b) => (PER_SLUG.get(a)?.volgorde ?? 99) - (PER_SLUG.get(b)?.volgorde ?? 99));

  /* ---------- Alle items die een thema kunnen krijgen ----------
     Eén bron voor de site (Thema's), de review-CSV en de noscript-lijst, zodat de tellingen overal gelijk zijn.
     soort: wet, amendement, motie, brief, vraag, antwoord, vergadering, agenda, kerndocument.
     - kerndocument: de nieuwste editie per reeks uit kerndocumenten() (data/kerndocumenten.json plus data/tk/begrotingen.json)
     - wet: de wetsvoorstellen uit de Kamerdata (zoals de tab Wetgeving)
     - vergadering: samengevatte debatten plus uitgevoerde Kameractiviteiten zonder samenvatting (Terugblik op de tab Agenda)
     - agenda: geplande Kameractiviteiten plus eigen mijlpalen (data/agenda.json); sleutel debat: blijft gelijk als een geplande vergadering wordt gehouden
     momenten: datums vanaf vandaag die als "eerstvolgend moment" kunnen gelden, met een typelabel. */
  const dagNL = (iso) => (iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso)) : null);
  // "Antwoord op vragen van het lid X over Y" -> "Y" (namen van Kamerleden tellen niet als trefwoord)
  const stukTitel = (s) => (s.onderwerp || s.titel || "").replace(/^(antwoord(en)? op )?(de )?(schriftelijke )?vragen van (het lid|de leden) .*? over /i, "");
  // "Motie van het lid X over Y" -> "Y"; gedeeld door de site, de zoekfunctie en de review-CSV
  const korteTitel = (z) => { const t = z.onderwerp || z.titel || ""; return /^(nader )?(gewijzigde? )?(motie|amendement)\b/i.test(t) ? t.replace(/^.*? over /i, "").replace(/^over /i, "").trim() : t; };
  // Kamerstuk als tekst: "36169" of "21501-33"; meerdere: "36169, 21501-33"
  const kamerstuk = (d) => `${d.nummer}${d.toevoeging ? "-" + d.toevoeging : ""}`;
  const kamerstukLabel = (ds) => (ds || []).map(kamerstuk).join(", ");
  // soort van een Kamerbrief of Kamervraag voor de lezer: "Kamerbrief", "Antwoord Kamervragen", "Kamerbrief, Eerste Kamer"
  const STUK_SOORT = { "Brief regering": "Kamerbrief", "Schriftelijke vragen": "Kamervragen", "Mondelinge vragen": "Mondelinge vraag", "Antwoord schriftelijke vragen": "Antwoord Kamervragen", "Antwoord schriftelijke vragen (nader)": "Antwoord Kamervragen", "Verslag houdende een lijst van vragen en antwoorden": "Feitelijke vragen", "Verslag van een schriftelijk overleg": "Schriftelijk overleg" };
  const stukSoort = (x) => (x.kamer ? `${STUK_SOORT[x.soort]}, ${x.kamer}` : STUK_SOORT[x.soort] || x.soort);
  // GroenLinks-PvdA (en de oude losse namen) is voortgezet als PRO en telt daarom mee bij PRO; "Lid X" en "(…)" vallen weg
  const FRACTIE_ALIAS = { "groenlinks-pvda": "PRO", "gl-pvda": "PRO", groenlinks: "PRO", pvda: "PRO" };
  const fractie = (f) => { const n = String(f || "").replace(/\s*\(.*\)\s*$/, "").replace(/^Lid\s+/i, "").trim(); return FRACTIE_ALIAS[norm(n).trim()] || n; };
  const DEBAT_SOORTEN = ["Commissiedebat", "Plenair debat", "Tweeminutendebat", "Wetgevingsoverleg", "Notaoverleg", "Rondetafelgesprek", "Technische briefing", "Hoorzitting", "Dertigledendebat", "Debat"];
  const isDebat = (a) => DEBAT_SOORTEN.includes(a.Soort) || (a.Soort || "").startsWith("Plenair debat");
  // naam van een soort vergadering voor de lezer (site, zoeken en agenda.ics)
  const TYPE_NORM = { "Plenair debat (tweeminutendebat)": "Tweeminutendebat", "Plenair debat (interpellatie)": "Interpellatie", "Plenair debat (debat)": "Plenair debat", "Plenair debat (dertigledendebat)": "Dertigledendebat", "Plenair debat (initiatiefwetgeving)": "Plenair debat (wetgeving)", "Inbreng verslag (wetsvoorstel)": "Inbreng verslag" };
  const typeNaam = (s) => TYPE_NORM[s] || s || "Overig";
  // vaste opties van het filter Type op de Agenda (lijst van Tobias, 12 en 13 dec 2026): altijd alle vijftien, in deze volgorde
  const AGENDA_TYPES = ["Plenaire debatten", "Tweeminutendebatten", "Dertigledendebatten", "Wetsbehandelingen", "Vragenuur", "Stemmingen", "Spoeddebat", "Procedurevergadering", "Commissiedebat", "Nota- en wetgevingsoverleg (NO/WGO)", "Schriftelijk overleg", "Inbreng feitelijke vragen", "Inbreng verslag", "Technische briefing", "Rondetafelgesprek"];
  // twee groepen in het menu (Groene11 H2.1): de eerste zeven opties zijn plenair; "" (geen optie) hoort nergens bij
  const AGENDA_TYPE_GROEP = (v) => { const n = AGENDA_TYPES.indexOf(v); return n < 0 ? "" : n < 7 ? "Plenair" : "Commissies"; };
  const AGENDA_TYPE_REGEL = [[/vragenuur|mondelinge vragen/i, "Vragenuur"], [/^stemming/i, "Stemmingen"], [/spoeddebat/i, "Spoeddebat"]];
  const AGENDA_TYPE_VAST = { "Plenair debat": "Plenaire debatten", Interpellatie: "Spoeddebat", Debat: "Plenaire debatten", Tweeminutendebat: "Tweeminutendebatten", Dertigledendebat: "Dertigledendebatten", "Plenair debat (wetgeving)": "Wetsbehandelingen", Procedurevergadering: "Procedurevergadering", Commissiedebat: "Commissiedebat", Notaoverleg: "Nota- en wetgevingsoverleg (NO/WGO)", Wetgevingsoverleg: "Nota- en wetgevingsoverleg (NO/WGO)", "Inbreng schriftelijk overleg": "Schriftelijk overleg", "Inbreng feitelijke vragen": "Inbreng feitelijke vragen", "Inbreng verslag": "Inbreng verslag", "Technische briefing": "Technische briefing", Rondetafelgesprek: "Rondetafelgesprek", Gesprek: "Rondetafelgesprek", Hoorzitting: "Rondetafelgesprek" };
  // optie van het filter Type bij een genormaliseerd type (typeNaam); "" als geen optie past (eigen mijlpalen)
  const agendaType = (type) => (AGENDA_TYPE_REGEL.find(([re]) => re.test(type || "")) || [])[1] || AGENDA_TYPE_VAST[type] || "";

  /* ---------- Kerndocumenten ----------
     De handmatige lijst (data/kerndocumenten.json) plus de begrotingsstukken die fetch_tk.py opzoekt (data/tk/begrotingen.json),
     als één lijst documenten in dezelfde vorm. Gebruikt door de tab Kerndocumenten, de themapagina's, de zoekfunctie en de review-CSV. */
  const TK_DOC = (d) => `https://www.tweedekamer.nl/downloads/document?id=${encodeURIComponent(d)}`;
  const OB_DOSSIER = (n, t) => `https://zoek.officielebekendmakingen.nl/dossier/${n}${t ? "-" + t : ""}`;
  // thema per begrotingshoofdstuk (letters zoals in de Rijksbegroting)
  const HOOFDSTUK_THEMA = {
    XXIII: ["energie-klimaat"], M: ["energie-klimaat"], XIII: ["energie-klimaat", "industrie-circulaire-economie"],
    XIV: ["landbouw-natuur-stikstof"], XII: ["mobiliteit-infrastructuur", "water-bodem"], A: ["mobiliteit-infrastructuur"],
    J: ["water-bodem", "adaptatie"], XXII: ["gebouwde-omgeving"], VII: ["gebouwde-omgeving"],
  };
  const BEGR_SOORT = {
    miljoenennota: { titel: (j) => `Miljoenennota ${j}`, soort: "Nota", uitgever: "Ministerie van Financiën" },
    belastingplan: { titel: (j) => `Belastingplan ${j}`, soort: "Wetsvoorstel", uitgever: "Ministerie van Financiën", wet: true },
    voorjaarsnota: { titel: (j) => `Voorjaarsnota ${j}`, soort: "Nota", uitgever: "Ministerie van Financiën" },
    najaarsnota: { titel: (j) => `Najaarsnota ${j}`, soort: "Nota", uitgever: "Ministerie van Financiën" },
    "jaarverslag-rijk": { titel: (j) => `Financieel Jaarverslag van het Rijk ${j}`, soort: "Jaarverslag", uitgever: "Ministerie van Financiën" },
    begroting: { titel: (j, b) => `Begroting ${b.naam} ${j}`, soort: "Begroting", wet: true },
    jaarverslag: { titel: (j, b) => `Jaarverslag ${b.naam} ${j}`, soort: "Jaarverslag" },
  };
  // pagina van een stuk op tweedekamer.nl (een downloadlink zou het bestand meteen opslaan)
  const TK_DETAIL = (zaak, d) => `https://www.tweedekamer.nl/kamerstukken/detail?id=${encodeURIComponent(zaak)}&did=${encodeURIComponent(d)}`;
  const TK_WET = (ks) => `https://www.tweedekamer.nl/kamerstukken/wetsvoorstellen/detail?cfg=wetsvoorsteldetails&qry=wetsvoorstel%3A${encodeURIComponent(ks)}`;
  // bijlage van een Kamerbrief die als rapport is herkend (fetch_tk.py) en niet is afgewezen in data/rapporten.json
  const metRapport = (b, rapp) => !!b.rapport && ((rapp && rapp.beoordeeld) || {})[b.id]?.oordeel !== "nee";
  function kerndocumenten(kd, begr, rapp, stukken) {
    const uit = [];
    // groepen met verborgen: true (nu Europese Unie) staan nergens op de site: niet op de tab, de themapagina's of in de zoekfunctie
    const verborgen = new Set(((kd && kd.groepen) || []).filter((g) => g.verborgen).map((g) => g.id));
    for (const d of (kd && kd.documenten) || []) if (!verborgen.has(d.groep)) uit.push({ ...d, themas: d.themas || [], links: d.links || [] });
    // goedgekeurde rapporten uit bijlagen van Kamerbrieven (data/rapporten.json); een handmatig kerndocument met hetzelfde D-nummer gaat voor
    const handmatig = new Set(uit.flatMap((d) => [d.document, d.kenmerk]).filter(Boolean));
    const oordeel = (rapp && rapp.beoordeeld) || {};
    for (const s of stukken || []) {
      for (const b of s.bijlagen || []) {
        const o = oordeel[b.id];
        if (!b.rapport || !o || o.oordeel !== "ja" || handmatig.has(b.id)) continue;
        uit.push({
          id: "rapport-" + b.id, groep: "rapporten", soort: "Rapport", titel: b.titel.replace(/^rapport\s*[-:]\s*/i, ""), uitgever: o.uitgever || null,
          datum: s.datum, url: s.link, kenmerk: b.id, document: b.id, docId: b.docId, bestand: b.bestand, reeks: "rapport-" + b.id,
          themas: o.themas || [], links: [], brief: { id: s.id, titel: s.onderwerp || s.titel, link: s.link },
        });
      }
    }
    for (const b of begr || []) {
      const s = BEGR_SOORT[b.soort];
      if (!s || !b.document) continue;
      const ks = `${b.nummer}${b.hoofdstuk ? "-" + b.hoofdstuk : ""}`;
      // de titel opent de pagina op tweedekamer.nl: bij een begroting of Belastingplan het wetsvoorstel, anders het stuk zelf
      const stukUrl = b.zaak ? TK_DETAIL(b.zaak, b.document) : TK_DOC(b.document);
      const links = [{ tekst: "Kamerstukdossier", url: OB_DOSSIER(b.nummer, b.hoofdstuk) }];
      if (s.wet) links.unshift({ tekst: `${b.documentSoort || "Hoofddocument"} op tweedekamer.nl`, url: stukUrl });
      if (b.soort === "begroting") links.push({ tekst: "Rijksfinanciën", url: `https://www.rijksfinancien.nl/memorie-van-toelichting/${b.jaar}/OWB/${encodeURIComponent(b.hoofdstuk)}` });
      if (b.rekenkamer) links.push({ tekst: "Algemene Rekenkamer", url: TK_DOC(b.rekenkamer) });
      const deel = b.hoofdstuk ? "-" + b.hoofdstuk.toLowerCase() : "";
      uit.push({
        id: `${b.soort}${deel}-${b.jaar}`, groep: "begroting", soort: s.soort, titel: s.titel(b.jaar, b),
        afkorting: b.soort === "miljoenennota" ? "MN" : b.hoofdstuk ? `hoofdstuk ${b.hoofdstuk}` : null,
        uitgever: s.uitgever || (b.naam ? `${/fonds$/i.test(b.naam) ? "" : "Ministerie van "}${b.naam}` : null), datum: b.datum, url: s.wet ? TK_WET(ks) : stukUrl, docId: b.docId, bestand: b.bestand,
        kenmerk: `Kamerstuk ${b.nummer}${b.hoofdstuk ? " " + b.hoofdstuk : ""}`, document: b.document, documentSoort: b.documentSoort,
        reeks: `${b.soort}${deel}`, themas: b.hoofdstuk ? HOOFDSTUK_THEMA[b.hoofdstuk] || [] : ["sectoroverstijgend"],
        hoofdstuk: b.hoofdstuk || null, jaar: b.jaar, rol: b.soort === "begroting" || b.soort === "jaarverslag" ? b.soort : null, links,
      });
    }
    return uit;
  }
  // per reeks de nieuwste editie (datum, dan jaar), met de eerdere edities erbij
  function kerndocReeksen(docs) {
    const per = new Map();
    for (const d of docs) { const k = d.reeks || d.id; if (!per.has(k)) per.set(k, []); per.get(k).push(d); }
    const sl = (d) => `${d.jaar || ""}|${d.datum || ""}`;
    return [...per.values()].map((l) => { l.sort((a, b) => sl(b).localeCompare(sl(a))); return { ...l[0], eerder: l.slice(1) }; });
  }

  // eigen mijlpalen (data/agenda.json) die niet al als Kameractiviteit (gepland of uitgevoerd) of samenvatting op die dag staan
  // (agendaSleutel); één regel voor Agenda, thema's, zoeken en agenda.ics. Alleen met bron (url en brondatum), en een vage
  // datum ("2027-Q1") verdwijnt zodra die periode voorbij is: liever niets dan een verouderde verwachting (Tobias, 9 dec 2026).
  // data.vandaag alleen voor de tests.
  function eigenAgenda(data) {
    const vandaag = data.vandaag || dagNL(new Date());
    const bekend = new Set([...(data.activiteiten || []).filter((a) => a.Datum && (a.Status === "Gepland" || a.Status === "Uitgevoerd")).map((a) => agendaSleutel(dagNL(a.Datum), a.Onderwerp)),
      ...(data.debatten || []).map((d) => agendaSleutel(d.datum, d.titel))]);
    const uit = (data.agenda || []).filter((i) => i.url && i.brondatum && !bekend.has(agendaSleutel(i.datum, i.titel))
      && (/^\d{4}-\d{2}-\d{2}$/.test(i.datum || "") || sortKey(i.datum) >= vandaag));
    // plus het eerstvolgende wettelijke begrotingsmoment (Comptabiliteitswet 2016): bron is de wet, dus geen brondatum
    const bm = begrotingsMijlpaal(data, vandaag);
    return bm ? [...uit, bm] : uit;
  }

  /* ---------- Begrotingscyclus ----------
     Van Prinsjesdag tot de volgende: Prinsjesdag, de begrotingsbehandelingen, Najaarsnota, Verantwoordingsdag en Voorjaarsnota.
     Een datum komt uit de stukken in data/tk/begrotingen.json als die er is, anders uit de Comptabiliteitswet 2016 (derde dinsdag van
     september, 1 december, derde woensdag van mei, 1 juni; "uiterlijk" bij de twee die een uiterste datum zijn).
     vandaag: "JJJJ-MM-DD" (alleen de tests geven hem mee). */
  const nteDag = (jaar, maand, weekdag, n) => { const d = new Date(Date.UTC(jaar, maand - 1, 1)); d.setUTCDate(1 + ((weekdag - d.getUTCDay() + 7) % 7) + 7 * (n - 1)); return d.toISOString().slice(0, 10); };
  const CW = "https://wetten.overheid.nl/BWBR0039429/";
  const CW_NOTA = { artikel: "art. 2.26 lid 3", url: CW + "#Hoofdstuk2_Paragraaf4_Artikel2.26", citaat: "Onze Minister van Financiën biedt uiterlijk op 1 juni en op 1 december van het begrotingsjaar de Voorjaarsnota respectievelijk de Najaarsnota aan de Staten-Generaal aan." };
  function begrotingsMomenten(data, vandaag) {
    const jaarVan = (d) => +d.slice(0, 4);
    let Y = jaarVan(vandaag);
    if (nteDag(Y, 9, 2, 3) > vandaag) Y--;
    const begr = (soort, jaar) => (data.begrotingen || []).find((b) => b.soort === soort && b.jaar === jaar && b.datum && b.document) || null;
    const stap = (naam, datum, extra = {}) => {
      const bekend = !!(extra.doc || (extra.debatten || []).length);
      return { naam, datum, ...extra, bekend, klaar: !!datum && (bekend || datum < vandaag) && datum <= vandaag };
    };
    const mn = begr("miljoenennota", Y + 1), na = begr("najaarsnota", Y), jv = begr("jaarverslag-rijk", Y), vj = begr("voorjaarsnota", Y + 1);
    const van = nteDag(Y, 9, 2, 3), tot = nteDag(Y + 1, 9, 2, 3);
    // begrotingsbehandelingen van deze cyclus: één groep per begroting (naam tot de eerste " ("), met de eerste dag en het nummer van die dag
    const groepen = new Map();
    for (const a of [...(data.activiteiten || [])].sort((x, y) => String(x.Datum).localeCompare(String(y.Datum)))) {
      const d = dagNL(a.Datum);
      if (a.Soort !== "Plenair debat (wetgeving)" || !/^Begroting /.test(a.Onderwerp || "") || !d || d < van || d >= tot || a.Status === "Geannuleerd" || a.Status === "Verplaatst") continue;
      const naam = a.Onderwerp.split(" (")[0].replace(/^Begroting /, "");
      if (!groepen.has(naam)) groepen.set(naam, { naam, datum: d, nummer: a.Nummer, laatste: d });
      else groepen.get(naam).laatste = d;
    }
    const debatten = [...groepen.values()].map(({ naam, datum, nummer }) => ({ naam, datum, nummer })).sort((a, b) => a.datum.localeCompare(b.datum));
    const alleDagen = [...groepen.values()].flatMap((g) => [g.datum, g.laatste]).sort();
    return { jaar: Y, stappen: [
      stap("Prinsjesdag", mn ? mn.datum : van, { doc: mn, wet: { bron: "Comptabiliteitswet 2016", artikel: "art. 2.23 lid 1", url: CW + "#Hoofdstuk2_Paragraaf4_Artikel2.23", citaat: "De voorstellen van wet tot vaststelling van de begrotingsstaten worden ingediend op de derde dinsdag van september van het jaar voorafgaande aan het begrotingsjaar." } }),
      stap("Begrotingsbehandelingen", alleDagen[0] || "", { tot: alleDagen[alleDagen.length - 1] || "", debatten }),
      stap("Najaarsnota", na ? na.datum : `${Y}-12-01`, { doc: na, uiterlijk: !na, wet: { bron: "Comptabiliteitswet 2016", ...CW_NOTA } }),
      stap("Verantwoordingsdag", jv ? jv.datum : nteDag(Y + 1, 5, 3, 3), { doc: jv, wet: { bron: "Comptabiliteitswet 2016", artikel: "art. 2.37 lid 2", url: CW, citaat: "De jaarverslagen worden aangeboden op de derde woensdag van mei volgend op het jaar waarop de jaarverslagen betrekking hebben." } }),
      stap("Voorjaarsnota", vj ? vj.datum : `${Y + 1}-06-01`, { doc: vj, uiterlijk: !vj, wet: { bron: "Comptabiliteitswet 2016", ...CW_NOTA } }),
    ] };
  }
  // het eerstvolgende wettelijke begrotingsmoment dat nog geen stuk heeft (Verantwoordingsdag niet: dat is alleen een rapportage), als mijlpaal
  function begrotingsMijlpaal(data, vandaag) {
    const { jaar, stappen } = begrotingsMomenten(data, vandaag);
    const kies = (l) => l.find((s) => s.wet && s.naam !== "Verantwoordingsdag" && s.datum >= vandaag && !s.doc);
    const s = kies([stappen[0], stappen[2], stappen[4]]) || kies([begrotingsMomenten(data, nteDag(jaar + 1, 9, 2, 3)).stappen[0]]);
    if (!s) return null;
    const jr = s.datum.slice(0, 4);
    return { datum: s.datum, type: "Mijlpaal", titel: s.naam === "Prinsjesdag" ? `Prinsjesdag ${jr}: Miljoenennota en begrotingen` : `${s.naam} ${jr} naar de Kamer${s.uiterlijk ? " (uiterlijk)" : ""}`,
      bron: s.wet.bron, artikel: s.wet.artikel, url: s.wet.url, citaat: s.wet.citaat, sector: "" };
  }

  // commissieverzoek zonder aanhef: "Aan de minister van X - Verzoek om ..." -> "Verzoek om ..."
  const verzoekTitel = (v) => String(v.onderwerp || "").replace(/^Aan [^-]+?\s*-\s*/i, "");

  function bronItems(data) {
    const uit = [];
    const zaken = data.zaken || [], stukken = data.stukken || [], acts = data.activiteiten || [];
    const debatten = data.debatten || [];
    const agendapunten = (a) => (a ? (a.agendapunten || []).map((ap) => ap.onderwerp) : []);

    // wetten
    for (const z of zaken) {
      if (!/wetgeving/i.test(z.soort)) continue;
      uit.push({ sleutel: sleutel.zaak(z), soort: "wet", datum: z.gestartOp, titel: korteTitel(z), overig: [], dossiers: (z.dossiers || []).map((d) => d.titel), ref: z, vanThema: "zaak", momenten: [] });
    }
    // moties en amendementen: titel zonder "Motie van het lid X over"; de dossiertitel telt als overige tekst
    for (const z of zaken) {
      if (z.soort !== "Motie" && z.soort !== "Amendement") continue;
      uit.push({ sleutel: sleutel.zaak(z), soort: z.soort === "Motie" ? "motie" : "amendement", datum: z.gestartOp, titel: korteTitel(z), overig: [], dossiers: (z.dossiers || []).map((d) => d.titel), ref: z, vanThema: "zaak", momenten: [] });
    }
    // stukken
    for (const s of stukken) {
      uit.push({ sleutel: sleutel.stuk(s), soort: /^antwoord/i.test(s.soort) ? "antwoord" : /^(Schriftelijke|Mondelinge) vragen$/.test(s.soort) ? "vraag" : "brief", datum: s.datum, titel: stukTitel(s), overig: [], dossiers: (s.dossiers || []).map((d) => d.titel), ref: s, vanThema: "stuk", momenten: [] });
    }
    // commissieverzoeken staan in de tabel Kamervragen en tellen daar mee
    for (const v of data.verzoeken || []) {
      uit.push({ sleutel: sleutel.verzoek(v), soort: "vraag", datum: v.datum, titel: verzoekTitel(v), overig: [], dossiers: [], ref: v, vanThema: "verzoek", momenten: [] });
    }
    // vergaderingen: samenvattingen en uitgevoerde activiteiten zonder samenvatting
    const perNummer = new Map(acts.map((a) => [a.Nummer, a]));
    const samengevat = samenvattingPerActiviteit(debatten);
    for (const d of debatten) {
      const a = perNummer.get(d.activiteit);
      uit.push({ sleutel: sleutel.debat(d.activiteit || d.id), soort: "vergadering", datum: d.datum, titel: d.titel, overig: agendapunten(a), ref: d, vanThema: "debat", momenten: [] });
    }
    for (const a of acts) {
      if (!isDebat(a) || a.Status !== "Uitgevoerd" || !a.Datum || samengevat.has(a.Nummer)) continue;
      uit.push({ sleutel: sleutel.debat(a.Nummer), soort: "vergadering", datum: dagNL(a.Datum), titel: a.Onderwerp, overig: agendapunten(a), ref: a, vanThema: "act", momenten: [] });
    }
    // agenda: geplande activiteiten en eigen mijlpalen (eigenAgenda)
    for (const a of acts) {
      if (a.Status !== "Gepland") continue;
      const datum = dagNL(a.Datum);
      uit.push({ sleutel: sleutel.debat(a.Nummer), soort: "agenda", datum, titel: a.Onderwerp, overig: agendapunten(a), ref: a, vanThema: "act", momenten: datum ? [{ label: typeNaam(a.Soort), datum, titel: a.Onderwerp }] : [] });
    }
    for (const i of eigenAgenda(data)) {
      uit.push({ sleutel: sleutel.agenda(i), soort: "agenda", datum: i.datum, titel: i.titel, overig: [], ref: i, vanThema: "agenda", momenten: i.datum ? [{ label: i.type || "Mijlpaal", datum: i.datum, titel: i.titel }] : [] });
    }
    // kerndocumenten: alleen de nieuwste editie per reeks (de eerdere staan erbij op de tab Kerndocumenten)
    for (const d of kerndocReeksen(kerndocumenten(data.kerndocumenten, data.begrotingen, data.rapporten, data.stukken))) {
      uit.push({ sleutel: "kerndoc:" + d.id, soort: "kerndocument", datum: d.datum, titel: d.titel, overig: [], ref: d, vanThema: "kerndoc", momenten: [] });
    }
    return uit;
  }

  // Thema's per item, voor de site, de zoekfunctie, de review-CSV en de noscript-lijst: de goedgekeurde mapping
  // (data/themas-mapping.json) gaat voor een handmatig themas-veld, dat gaat voor de regels (data/themas.json).
  // Eén functie per soort item; bronItems() zegt per item welke (veld "vanThema").
  function themasVoor(T, data) {
    const ds = (x) => (x.dossiers || []).map((d) => d.titel);
    const onderwerpen = (a) => ((a && a.agendapunten) || []).map((ap) => ap.onderwerp);
    const geldig = (l) => sorteer(l.filter((s) => PER_SLUG.has(s)));
    let actPerNr = null, stukPerZaak = null;
    const TH = {
      zaak: onthoud((z) => T.item(sleutel.zaak(z), korteTitel(z), [], ds(z)), (z) => z.nummer),
      stuk: onthoud((x) => T.item(sleutel.stuk(x), stukTitel(x), [], ds(x)), (x) => x.id),
      verzoek: (v) => T.item(sleutel.verzoek(v), verzoekTitel(v), []),
      agenda: (i) => T.item(sleutel.agenda(i), i.titel, []),
      kerndoc: (d) => { const k = "kerndoc:" + d.id; return T.inMapping(k) ? T.item(k) : geldig(d.themas || []); },
      // een procedurevergadering heeft de thema's van de brieven op haar agenda, niet van alle agendapunten bij elkaar
      act: onthoud((a) => {
        if (a.Soort !== "Procedurevergadering") return T.item(sleutel.debat(a.Nummer), a.Onderwerp, onderwerpen(a));
        stukPerZaak ||= new Map((data.stukken || []).map((x) => [x.zaak, x]));
        return [...new Set((a.agendapunten || []).flatMap((ap) => (ap.zaken || []).map((n) => stukPerZaak.get(n)).filter(Boolean).flatMap(TH.stuk)))];
      }, (a) => a.Nummer),
      // samenvatting van een debat (data/debatten.json)
      debat: (d) => {
        const sl = sleutel.debat(d.activiteit || d.id);
        if (T.inMapping(sl)) return T.item(sl);
        if (d.themas && d.themas.length) return d.themas;
        actPerNr ||= new Map((data.activiteiten || []).map((a) => [a.Nummer, a]));
        return T.voor(d.titel, onderwerpen(actPerNr.get(d.activiteit)));
      },
    };
    TH.item = (x) => TH[x.vanThema](x.ref);
    return TH;
  }

  // soorten in de volgorde van de themapagina, met enkelvoud en meervoud voor de tellingen
  const SOORTEN = [
    { code: "wet", param: "wetten", groep: "Wetten", een: "wet", veel: "wetten" },
    { code: "amendement", param: "amendementen", groep: "Amendementen", een: "amendement", veel: "amendementen" },
    { code: "motie", param: "moties", groep: "Moties", een: "motie", veel: "moties" },
    { code: "brief", param: "kamerbrieven", groep: "Kamerbrieven", een: "brief", veel: "brieven" },
    { code: "vraag", param: "kamervragen", groep: "Kamervragen", een: "vraag", veel: "vragen" },
    { code: "antwoord", param: "antwoorden", groep: "Antwoorden op Kamervragen", een: "antwoord", veel: "antwoorden" },
    { code: "vergadering", param: "vergaderingen", groep: "Vergaderingen", een: "vergadering", veel: "vergaderingen" },
    { code: "agenda", param: "agenda", groep: "Agenda", een: "op de agenda", veel: "op de agenda" },
    { code: "kerndocument", param: "kerndocumenten", groep: "Kerndocumenten", een: "kerndocument", veel: "kerndocumenten" },
  ];

  // sorteersleutel voor vage datums ("2026-Q4" -> 2026-12-31 etc.)
  function sortKey(d) {
    if (!d) return "9999";
    let m;
    if ((m = /^(\d{4})-Q(\d)$/.exec(d))) return `${m[1]}-${String(m[2] * 3).padStart(2, "0")}-31`;
    if ((m = /^(\d{4})-voorjaar$/.exec(d))) return `${m[1]}-05-31`;
    if ((m = /^(\d{4})-(\d{2})$/.exec(d))) return `${d}-31`;
    return d.slice(0, 10);
  }

  // Eigen lijstpagina met die rij(en, gescheiden door een komma) opengeklapt; op een themapagina de tabel van dat thema
  // (#themas/<slug>?type=<param>&open=<sleutel>; Debatten, met het schriftelijk overleg, heeft geen themapagina). Eén regel voor Net binnen, Komt eraan, Agenda en de zoekresultaten.
  const LIJST_PAGINA = { moties: "moties", amendementen: "amendementen", kamerbrieven: "brieven", kamervragen: "vragen", wetten: "wetgeving", debatten: "debatten" };
  const lijstHref = (param, sleutel, slug) => {
    const open = sleutel ? `open=${sleutel.split(",").map(encodeURIComponent).join(",")}` : "";
    return slug && param !== "debatten" ? `#themas/${slug}?type=${param}${open ? "&" + open : ""}` : `#${LIJST_PAGINA[param]}${open ? "?" + open : ""}`;
  };
  // een motie of amendement heeft een eigen pagina (sinds 2 dec 2026), ook vanaf een themapagina
  const motieHref = (z) => `#${z.soort === "Amendement" ? "amendementen" : "moties"}/${encodeURIComponent(z.nummer)}`;
  // de pagina van een wetsvoorstel (#wetgeving/<Kamerstuknummer>)
  const wetHref = (z) => `#wetgeving/${encodeURIComponent(String(z.dossiers?.[0]?.nummer || ""))}`;
  // achternaam met tussenvoegsel, zoals in de tabellen: "J.P. (Jimmy) Dijk" -> "Dijk", "A. de Jong" -> "de Jong"
  const achternaam = (n) => String(n || "").replace(/^(?:[A-ZÀ-Ýa-z]{1,3}\.)+\s*(?:\([^)]*\)\s*)?/, "");

  // officiële pagina op tweedekamer.nl: motie of amendement via het D-nummer (tkLink uit de pipeline), een wetsvoorstel via
  // zijn Kamerstuknummer, anders zoeken op het zaaknummer. OpenTK (z.link) staat alleen nog als tweede link in de details.
  function tkUrl(z) {
    if (z.tkLink) return z.tkLink;
    const d = (z.dossiers || [])[0];
    if (/wetgeving/i.test(z.soort || "") && d) return TK_WET(kamerstuk(d));
    return `https://www.tweedekamer.nl/zoeken?q=${encodeURIComponent(z.nummer)}`;
  }

  return { THEMAS, SOORTEN, maak, tkUrl, kerndocumenten, kerndocReeksen, metRapport, norm, agendaSleutel, bronItems, themasVoor, sortKey, onthoud, samenvattingPerActiviteit, eigenAgenda, begrotingsMomenten, lijstHref, motieHref, wetHref, achternaam, korteTitel, stukTitel, stukSoort, kamerstukLabel, verzoekTitel, typeNaam, AGENDA_TYPES, AGENDA_TYPE_GROEP, agendaType, kamerstuk, fractie, isDebat, dagNL };
});
