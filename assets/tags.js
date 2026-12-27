/* MilieuRadar: de vaste indeling in tien thema's (THEMAS) met 38 onderwerpen (TAGS, elk bij precies één thema), de regels die
   een item zijn onderwerpen geven (data/tags.json, alleen regels, geen handmatige mapping) en één lijst van alle items
   die een onderwerp kunnen krijgen. Een thema heeft eigen, bredere termen plus alle items van zijn onderwerpen.
   Werkt in de browser (window.MRTags) en in Node (pipeline/noscript.js, tests). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MRTags = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // De vaste taxonomie. Volgorde is de volgorde op de site. Geen kleur of icoon per thema (agent_docs/paginas/onderwerpen.md).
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
    { slug: "luchtkwaliteit", label: "Lucht en gezondheid", volgorde: 7,
      description: "Fijnstof, luchtverontreiniging en uitstoot van schadelijke stoffen naar de lucht, en de gevolgen voor gezondheid." },
    { slug: "oceanen", label: "Oceanen", volgorde: 8,
      description: "De Noordzee en de Waddenzee, visserij, mariene natuur, diepzeemijnbouw en internationale afspraken over de oceaan." },
    { slug: "adaptatie", label: "Klimaatadaptatie", volgorde: 9,
      description: "Aanpassen aan klimaatverandering: waterveiligheid en dijken, zeespiegelstijging, droogte, hitte en wateroverlast." },
    { slug: "sectoroverstijgend", label: "Sectoroverstijgend", volgorde: 10,
      description: "Beleid dat alle sectoren raakt: het stelsel van milieuwetten en de Omgevingswet, ruimtelijke ordening, vergunningverlening en handhaving, de EU-Milieuraad en brede verkenningen." },
  ]);
  const PER_SLUG = new Map(THEMAS.map((t) => [t.slug, t]));
  // De 38 onderwerpen, in de volgorde van de site; `thema` is de slug van het thema waar ze onder vallen. Regels: data/tags.json.
  const TAGS = Object.freeze([
    { slug: "klimaatbeleid", label: "Klimaatbeleid", thema: "energie-klimaat" },
    { slug: "co2", label: "CO2", thema: "energie-klimaat" },
    { slug: "stroomnet", label: "Stroomnet", thema: "energie-klimaat" },
    { slug: "datacenters", label: "Datacenters", thema: "energie-klimaat" },
    { slug: "wind-en-zon", label: "Wind en zon", thema: "energie-klimaat" },
    { slug: "kernenergie", label: "Kernenergie", thema: "energie-klimaat" },
    { slug: "fossiel", label: "Fossiel", thema: "energie-klimaat" },
    { slug: "groningen", label: "Groningen", thema: "energie-klimaat" },
    { slug: "waterstof", label: "Waterstof", thema: "energie-klimaat" },
    { slug: "biobrandstof", label: "Biobrandstof", thema: "energie-klimaat" },
    { slug: "energieprijzen", label: "Energieprijzen", thema: "energie-klimaat" },
    { slug: "industrie", label: "Industrie", thema: "industrie-circulaire-economie" },
    { slug: "afval", label: "Afval", thema: "industrie-circulaire-economie" },
    { slug: "circulaire-economie", label: "Circulaire economie", thema: "industrie-circulaire-economie" },
    { slug: "chemische-stoffen", label: "Chemische stoffen", thema: "industrie-circulaire-economie" },
    { slug: "duurzame-economie", label: "Duurzame economie", thema: "industrie-circulaire-economie" },
    { slug: "luchtvaart", label: "Luchtvaart", thema: "mobiliteit-infrastructuur" },
    { slug: "verkeer", label: "Verkeer", thema: "mobiliteit-infrastructuur" },
    { slug: "warmte-en-isolatie", label: "Warmte en isolatie", thema: "gebouwde-omgeving" },
    { slug: "ruimtelijke-ordening", label: "Ruimtelijke ordening", thema: "gebouwde-omgeving" },
    { slug: "stikstof", label: "Stikstof", thema: "landbouw-natuur-stikstof" },
    { slug: "mest", label: "Mest", thema: "landbouw-natuur-stikstof" },
    { slug: "landbouw", label: "Landbouw", thema: "landbouw-natuur-stikstof" },
    { slug: "gewasbescherming", label: "Gewasbescherming", thema: "landbouw-natuur-stikstof" },
    { slug: "dieren", label: "Dieren", thema: "landbouw-natuur-stikstof" },
    { slug: "natuur", label: "Natuur", thema: "landbouw-natuur-stikstof" },
    { slug: "water", label: "Water", thema: "water-bodem" },
    { slug: "bodem", label: "Bodem", thema: "water-bodem" },
    { slug: "lucht-en-gezondheid", label: "Lucht en gezondheid", thema: "luchtkwaliteit" },
    { slug: "zee", label: "Oceanen", thema: "oceanen" },
    { slug: "klimaatadaptatie", label: "Klimaatadaptatie", thema: "adaptatie" },
    { slug: "vergunningen", label: "Vergunningen", thema: "sectoroverstijgend" },
    { slug: "handhaving", label: "Handhaving", thema: "sectoroverstijgend" },
    { slug: "europa", label: "Europa", thema: "sectoroverstijgend" },
    { slug: "begroting-en-belastingen", label: "Begroting en belastingen", thema: "sectoroverstijgend" },
    { slug: "caribisch-nederland", label: "Caribisch Nederland", thema: "sectoroverstijgend" },
    { slug: "defensie", label: "Defensie", thema: "sectoroverstijgend" },
    { slug: "regeldruk", label: "Regeldruk", thema: "sectoroverstijgend" },
  ].map((t) => Object.freeze(t)));
  // tags en thema's op slug; alleen tags komen op een item, een thema staat erin om zijn naam en pagina te vinden
  const PER_TAG = new Map([...TAGS.map((t, i) => [t.slug, { ...t, volgorde: i }]), ...THEMAS.map((t) => [t.slug, { ...t, thema: t.slug, volgorde: TAGS.length + t.volgorde }])]);

  // tekst in kleine letters zonder accenten; de regels in data/tags.json gaan daarvan uit
  const norm = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // zoekveld boven een lijst: elk woord van de zoekterm staat ergens in de tekst; hoofdletters en accenten tellen niet mee ("Kostic" vindt Kostić).
  // Synoniemen (data/zoeksynoniemen.json, gezet door app.js) tellen mee zoals in de hele site: "KEV" vindt ook Klimaat- en Energieverkenning; een kort synoniem alleen als heel woord (ets niet in fietsen)
  let synoniemen = [], laatst = { q: null };
  const zetSynoniemen = (groepen) => { synoniemen = (groepen || []).map((g) => g.map(norm)); laatst = { q: null }; };
  const syn = (v) => `(?<![a-z0-9])${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${v.length < 5 ? "(?![a-z0-9])" : ""}`;
  function woordTesten(q) {
    let rest = ` ${norm(q).trim().split(/\s+/).join(" ")} `;
    const testen = [];
    for (const g of synoniemen) {
      const v = g.filter((x) => rest.includes(` ${x} `)).sort((a, b) => b.length - a.length)[0];
      if (!v) continue;
      rest = rest.replace(` ${v} `, " ");
      const re = new RegExp(g.map(syn).join("|"));
      testen.push((t) => t.includes(v) || re.test(t));
    }
    return testen.concat(rest.split(" ").filter(Boolean).map((w) => (t) => t.includes(w)));
  }
  const bevatWoorden = (tekst, q) => { if (laatst.q !== q) laatst = { q, testen: woordTesten(q) }; const t = norm(tekst); return laatst.testen.every((f) => f(t)); };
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

  // regels: { tags: { slug: { trefwoorden: [regex], dossiers: [regex], vangnet: [regex] } }, themas: { slug: { trefwoorden, alleenZonderAndere, vangnet: tag } } } (data/tags.json)
  function maak(regels) {
    const R = (regels && regels.tags) || {};
    const lijst = TAGS.map((t) => ({
      ...t,
      re: ((R[t.slug] || {}).trefwoorden || []).map((x) => new RegExp(x)),
      reDossier: ((R[t.slug] || {}).dossiers || []).map((x) => new RegExp(x)),
      reVangnet: ((R[t.slug] || {}).vangnet || []).map((x) => new RegExp(x)),
    }));
    const themas = Object.entries((regels && regels.themas) || {}).map(([slug, x]) => ({
      slug, re: x.trefwoorden.map((y) => new RegExp(y)), reZwak: (x.alleenZonderAndere || []).map((y) => new RegExp(y)), vangnet: x.vangnet,
    }));
    const treffers = (re, tekst) => re.filter((r) => r.test(tekst)).map((r) => r.source);

    // Een tag past als een trefwoord in de titel staat, in minstens twee overige teksten (agendapunten), of als een van de
    // dossiers ("21501-08 Milieuraad": nummer, toevoeging en titel) bij de dossierpatronen past; het dossier telt altijd mee.
    // Daarna de thema's met hun eigen, bredere termen: die bepalen mee wat op de pagina van een thema staat (alle). Heeft het item
    // geen enkele tag, dan krijgt het de vangnettag van zijn thema, en anders die van zijn begroting of fonds (Tobias, 15 dec 2026).
    // Geeft { tags, grond: per tag de patronen die pasten, alle: de tags en daarna de thema's (van de tags en van de brede termen) }.
    function voorstel(titel, overig, dossiers) {
      const t = norm(titel), rest = (overig || []).filter(Boolean).map(norm), dos = (dossiers || []).filter(Boolean).map(norm);
      const grond = {};
      const inAlle = (re, teksten) => [...new Set(teksten.flatMap((n) => treffers(re, n)))];
      const inTekst = (re) => [...treffers(re, t), ...(rest.filter((n) => re.some((r) => r.test(n))).length >= 2 ? inAlle(re, rest) : [])];
      for (const th of lijst) {
        const g = [...inTekst(th.re), ...inAlle(th.reDossier, dos)];
        if (g.length) grond[th.slug] = g;
      }
      const breed = {};
      for (const th of themas) { const g = inTekst(th.re); if (g.length) breed[th.slug] = g; }
      // zwakke termen ("milieu") en de titel van het dossier tellen alleen als de tekst zelf niets oplevert; begrotingen en
      // verzameldossiers (EU-raden, "stikstof en PFAS") zeggen te weinig over het onderwerp
      const leeg = () => !Object.keys(breed).length && !lijst.some((th) => inTekst(th.re).length);
      if (leeg()) for (const th of themas) { const g = treffers(th.reZwak, t); if (g.length) breed[th.slug] = g; }
      if (leeg()) {
        const d = dos.filter((n) => !/begroting|^\S+ raad |europese raad|milieuraad|stikstof en pfas|grondstoffenvoorzieningszekerheid/.test(n));
        for (const th of themas) { const g = inAlle(th.re, d); if (g.length) breed[th.slug] = g; }
        // sectoroverstijgend telt in een dossiertitel alleen als er geen ander thema in staat
        if (Object.keys(breed).length > 1) delete breed.sectoroverstijgend;
      }
      if (!Object.keys(grond).length) for (const th of themas) if (th.vangnet && breed[th.slug]) grond[th.vangnet] = breed[th.slug];
      if (!Object.keys(grond).length) for (const th of lijst) { const g = inAlle(th.reVangnet, dos); if (g.length) grond[th.slug] = g; }
      const tags = sorteer(Object.keys(grond));
      return { tags, grond, alle: metThemas([...tags, ...Object.keys(breed)]) };
    }
    const voor = (titel, overig, dossiers) => voorstel(titel, overig, dossiers).tags;
    // thema van een vergadering zonder onderwerp, naar de commissie met het voortouw (Tobias, 17 dec 2026; data/tags.json, "commissies")
    const commissie = (afk) => ((regels && regels.commissies) || {})[afk];
    return { lijst: TAGS, voorstel, voor, commissie, naam: (s) => PER_TAG.get(s)?.label || s, bestaat: (s) => PER_TAG.has(s), thema: (s) => PER_TAG.get(s) };
  }
  const sorteer = (slugs) => [...new Set(slugs)].sort((a, b) => (PER_TAG.get(a)?.volgorde ?? 99) - (PER_TAG.get(b)?.volgorde ?? 99));

  // tags en thema's, met bij elke tag ook zijn thema
  const metThemas = (slugs) => sorteer([...slugs, ...slugs.map((s) => PER_TAG.get(s).thema)]);

  /* ---------- Alle items die een thema kunnen krijgen ----------
     Eén bron voor de site (Thema's) en de noscript-lijst, zodat de tellingen overal gelijk zijn.
     soort: wet, amendement, motie, brief, vraag, antwoord, vergadering, agenda, achtergrond.
     - achtergrond: de nieuwste editie per reeks uit achtergrond() (data/achtergrond.json plus data/tk/begrotingen.json)
     - wet: de wetsvoorstellen uit de Kamerdata (zoals de tab Wetgeving)
     - vergadering: samengevatte debatten plus uitgevoerde Kameractiviteiten zonder samenvatting (Terugblik op de tab Agenda)
     - agenda: geplande Kameractiviteiten plus eigen mijlpalen (data/agenda.json); sleutel debat: blijft gelijk als een geplande vergadering wordt gehouden
     momenten: datums vanaf vandaag die als "eerstvolgend moment" kunnen gelden, met een typelabel. */
  const dagNL = (iso) => (iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso)) : null);
  // "Antwoord op vragen van het lid X over Y" -> "Y" (namen van Kamerleden tellen niet als trefwoord)
  const stukTitel = (s) => (s.onderwerp || s.titel || "").replace(/^(antwoord(en)? op )?(de )?(schriftelijke )?vragen van (het lid|de leden) .*? over /i, "");
  // een Woo-besluit: het onderwerp, met "tweede deelbesluit" erachter
  const wooTitel = (x) => x.onderwerp + (x.deelbesluit ? ` (${x.deelbesluit} ${x.deelbesluit === "gedeeltelijk" ? "besluit" : "deelbesluit"})` : "");
  // "Motie van het lid X over Y" -> "Y"; gedeeld door de site en de zoekfunctie
  const korteTitel = (z) => { const t = z.onderwerp || z.titel || ""; return /^(nader )?(gewijzigde? )?(motie|amendement)\b/i.test(t) ? t.replace(/^.*? over /i, "").replace(/^over /i, "").trim() : t; };
  // Kamerstuk als tekst: "36169" of "21501-33"; meerdere: "36169, 21501-33"
  const kamerstuk = (d) => `${d.nummer}${d.toevoeging ? "-" + d.toevoeging : ""}`;
  const kamerstukLabel = (ds) => (ds || []).map(kamerstuk).join(", ");
  // Documentsoort voor de lezer, één lijst voor de hele site (Tobias, 15 dec 2026): Wet, Wetsvoorstel, Amendement, Motie, AMvB, Kabinetsplan, Begroting,
  // Kamerbrief, Kamervraag, Commissievraag, Initiatiefnota, Rapport, Position paper, Rechtspraak, Petitie. Een vergadering toont haar eigen soort ("Commissiedebat").
  const STUK_SOORT = { "Brief regering": "Kamerbrief", "Schriftelijke vragen": "Kamervraag", "Mondelinge vragen": "Kamervraag", "Antwoord schriftelijke vragen": "Kamervraag", "Antwoord schriftelijke vragen (nader)": "Kamervraag", "Verslag houdende een lijst van vragen en antwoorden": "Commissievraag", "Verslag van een schriftelijk overleg": "Schriftelijk overleg" };
  const ACHTERGROND_SOORT = { kabinet: "Kabinetsplan", begroting: "Begroting", rapporten: "Rapport", wet: "Wet", rechtspraak: "Rechtspraak", eu: "EU-wetgeving" };
  const achtergrondSoort = (d) => ACHTERGROND_SOORT[d.groep] || d.soort || "Document";
  // de pagina van een groep uit data/achtergrond.json; de groep wet staat op Relevante wetten
  const ACHTERGROND_PAGINA = { kabinet: "kabinetsplannen", begroting: "begrotingen", rapporten: "rapporten", rechtspraak: "rechtspraak", eu: "eu-wetgeving" };
  const achtergrondHref = (d) => `#${ACHTERGROND_PAGINA[d.groep]}?open=${encodeURIComponent(d.id)}`;
  const stukSoort = (x) => (x.kamer ? `${STUK_SOORT[x.soort]}, ${x.kamer}` : STUK_SOORT[x.soort] || x.soort);
  // GroenLinks-PvdA (en de oude losse namen) is voortgezet als PRO en telt daarom mee bij PRO; "Lid X" en "(…)" vallen weg
  const FRACTIE_ALIAS = { "groenlinks-pvda": "PRO", "gl-pvda": "PRO", groenlinks: "PRO", pvda: "PRO", keijzer: "Groep Keijzer" };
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

  /* ---------- Achtergrond ----------
     De handmatige lijst (data/achtergrond.json) plus de begrotingsstukken die fetch_tk.py opzoekt (data/tk/begrotingen.json),
     als één lijst documenten in dezelfde vorm; het handmatige veld `tags` (slugs uit TAGS) staat in beide data-bestanden.
     Gebruikt door de pagina van hun groep, de themapagina's en de zoekfunctie. */
  const TK_DOC = (d) => `https://www.tweedekamer.nl/downloads/document?id=${encodeURIComponent(d)}`;
  const EUR_LEX = (celex) => `https://eur-lex.europa.eu/legal-content/NL/TXT/?uri=CELEX:${celex}`;
  const OB_DOSSIER = (n, t) => `https://zoek.officielebekendmakingen.nl/dossier/${n}${t ? "-" + t : ""}`;
  // onderwerpen per begrotingshoofdstuk (letters zoals in de Rijksbegroting); elk begrotingsstuk krijgt ook begroting-en-belastingen
  const HOOFDSTUK_TAGS = {
    XXIII: ["klimaatbeleid"], M: ["klimaatbeleid"], XIII: ["industrie"], XIV: ["landbouw", "natuur"], XII: ["verkeer", "water"],
    A: ["verkeer"], J: ["water", "klimaatadaptatie"], XXII: ["ruimtelijke-ordening"], VII: ["ruimtelijke-ordening"],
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
  function achtergrond(kd, begr, rapp, stukken) {
    const uit = [];
    // groepen met verborgen: true staan nergens op de site: niet op de tab, de themapagina's of in de zoekfunctie
    const verborgen = new Set(((kd && kd.groepen) || []).filter((g) => g.verborgen).map((g) => g.id));
    for (const d of (kd && kd.documenten) || []) if (!verborgen.has(d.groep)) uit.push({ ...d, url: d.url || (d.celex && EUR_LEX(d.celex[0])), tags: d.tags || [], links: d.links || [] });
    // goedgekeurde rapporten uit bijlagen van Kamerbrieven (data/rapporten.json); een handmatig achtergronddocument met hetzelfde D-nummer gaat voor
    const handmatig = new Set(uit.flatMap((d) => [d.document, d.kenmerk]).filter(Boolean));
    const oordeel = (rapp && rapp.beoordeeld) || {};
    for (const s of stukken || []) {
      for (const b of s.bijlagen || []) {
        const o = oordeel[b.id];
        if (!b.rapport || !o || o.oordeel !== "ja" || handmatig.has(b.id)) continue;
        uit.push({
          id: "rapport-" + b.id, groep: "rapporten", soort: "Rapport", titel: b.titel.replace(/^rapport\s*[-:]\s*/i, ""), uitgever: o.uitgever || null,
          datum: s.datum, url: s.link, kenmerk: b.id, document: b.id, docId: b.docId, bestand: b.bestand, reeks: "rapport-" + b.id,
          tags: o.tags || [], links: [], brief: { id: s.id, titel: s.onderwerp || s.titel, link: s.link },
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
        reeks: `${b.soort}${deel}`, tags: sorteer([...(HOOFDSTUK_TAGS[b.hoofdstuk] || []), "begroting-en-belastingen"]),
        hoofdstuk: b.hoofdstuk || null, jaar: b.jaar, rol: b.soort === "begroting" || b.soort === "jaarverslag" ? b.soort : null, links,
      });
    }
    return uit;
  }
  // per reeks de nieuwste editie (datum, dan jaar), met de eerdere edities erbij
  function achtergrondReeksen(docs) {
    const per = new Map();
    for (const d of docs) { const k = d.reeks || d.id; if (!per.has(k)) per.set(k, []); per.get(k).push(d); }
    const sl = (d) => `${d.jaar || ""}|${d.datum || ""}`;
    return [...per.values()].map((l) => { l.sort((a, b) => sl(b).localeCompare(sl(a))); return { ...l[0], eerder: l.slice(1) }; });
  }

  // eigen mijlpalen (data/agenda.json) die niet al als Kameractiviteit (gepland of uitgevoerd) of samenvatting op die dag staan
  // (agendaSleutel); één regel voor Agenda, thema's, zoeken en agenda.ics. Alleen met bron (url en brondatum), en een vage
  // datum ("2027-Q1") verdwijnt zodra die periode voorbij is: liever niets dan een verouderde verwachting (Tobias, 9 dec 2026).
  // Behaald (Tobias, 22 dec 2026): staan alle woorden uit "behaald" in de titel van een brief of begrotingsstuk van na de bron, dan
  // verdwijnt de mijlpaal. Een ontwerp, uitstel of reactie op een verzoek telt niet.
  // data.vandaag alleen voor de tests.
  const NIET_BEHAALD = /\b(ontwerp|concept)|uitstel|uitgesteld|vertraging|verzoek/i;
  function isBehaald(i, data) {
    return !!(i.behaald || []).length && [...(data.stukken || []).filter((s) => /^Brief/.test(s.soort)), ...(data.begrotingen || [])].some((s) => {
      const t = `${s.titel || ""} ${s.onderwerp || ""}`.toLowerCase();
      return s.datum > i.brondatum && !NIET_BEHAALD.test(s.onderwerp || s.titel || "") && i.behaald.every((w) => t.includes(w.toLowerCase()));
    });
  }
  function eigenAgenda(data) {
    const vandaag = data.vandaag || dagNL(new Date());
    const bekend = new Set([...(data.activiteiten || []).filter((a) => a.Datum && (a.Status === "Gepland" || a.Status === "Uitgevoerd")).map((a) => agendaSleutel(dagNL(a.Datum), a.Onderwerp)),
      ...(data.debatten || []).map((d) => agendaSleutel(d.datum, d.titel))]);
    const uit = (data.agenda || []).filter((i) => i.url && i.brondatum && !isBehaald(i, data) && !bekend.has(agendaSleutel(i.datum, i.titel))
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
    return { jaar: Y, volgende: tot, stappen: [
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

  /* ---------- Dossiers ----------
     De officiële Kamerstukdossiers van alle zaken en stukken op de site, per nummer met toevoeging ("21501-08"): titel, aantal bestanden
     en de laatste dag met activiteit. wet: het dossier van een wetsvoorstel; dat staat onder Wetgeving en niet op de pagina Kamerdossiers. */
  // de Eerste Kamer schrijft "37020 XIV", de Tweede Kamer 37020 met toevoeging XIV
  const dossierNr = (d) => kamerstuk(d).replace(/\s+/g, "-");
  // "Vaststelling van de begrotingsstaten van het Ministerie van X (XXIII) voor het jaar 2027" -> "Begroting X 2027"; de rest houdt zijn officiële titel
  const dossierTitel = (titel) => {
    const m = /^Vaststelling van de begrotingssta(?:at|ten) (?:van|voor) (.+) voor het jaar (\d{4})$/.exec(titel);
    return m ? `Begroting ${m[1].replace(/ \([^)]*\)/g, "").replace(/de begrotingsstaat van /, "").replace(/^(het )?(Ministerie van )?/, "")} ${m[2]}` : titel;
  };
  const inDossier = (x, nr) => (x.dossiers || []).some((d) => dossierNr(d) === nr);
  function dossiers(data) {
    const wetten = new Set((data.zaken || []).filter((z) => /wetgeving/i.test(z.soort)).flatMap((z) => (z.dossiers || []).map(dossierNr)));
    const per = new Map();
    for (const x of [...(data.zaken || []), ...(data.stukken || [])]) {
      const dag = x.stemtelling?.datum || x.gestartOp || x.datum || "";
      for (const d of x.dossiers || []) {
        const nr = dossierNr(d), oud = per.get(nr) || { nr, aantal: 0, laatste: "", wet: wetten.has(nr) };
        // de titel is soms op twee manieren geschreven: die van de Tweede Kamer gaat voor, daarna die bij het nieuwste bestand
        const rang = `${x.kamer ? 0 : 1}${dag}`;
        if (d.titel && rang > (oud.rang || "")) { oud.officieel = d.titel.replace(/\s+/g, " ").trim(); oud.rang = rang; }
        per.set(nr, { ...oud, aantal: oud.aantal + 1, laatste: dag > oud.laatste ? dag : oud.laatste });
      }
    }
    for (const d of per.values()) d.titel = dossierTitel(d.officieel ||= `Kamerstuk ${d.nr}`);
    return per;
  }

  // dossiers van een zaak of stuk als "21501-08 Milieuraad": de regels voor onderwerpen lezen nummer en titel
  const dossierTekst = (x) => (x.dossiers || []).map((d) => `${kamerstuk(d)} ${d.titel || ""}`);

  function bronItems(data) {
    const uit = [];
    const zaken = data.zaken || [], stukken = data.stukken || [], acts = data.activiteiten || [];
    const debatten = data.debatten || [];
    const agendapunten = (a) => (a ? (a.agendapunten || []).map((ap) => ap.onderwerp) : []);

    // wetten
    for (const z of zaken) {
      if (!/wetgeving/i.test(z.soort)) continue;
      uit.push({ sleutel: sleutel.zaak(z), soort: "wet", datum: z.gestartOp, titel: korteTitel(z), overig: [], dossiers: dossierTekst(z), ref: z, vanThema: "zaak", momenten: [] });
    }
    // moties en amendementen: titel zonder "Motie van het lid X over"; de dossiertitel telt als overige tekst
    for (const z of zaken) {
      if ((z.soort !== "Motie" && z.soort !== "Amendement") || z.uitslag === "vervangen") continue; // alleen de nieuwste versie van een amendement
      uit.push({ sleutel: sleutel.zaak(z), soort: z.soort === "Motie" ? "motie" : "amendement", datum: z.gestartOp, titel: korteTitel(z), overig: [], dossiers: dossierTekst(z), ref: z, vanThema: "zaak", momenten: [] });
    }
    // stukken
    for (const s of stukken) {
      uit.push({ sleutel: sleutel.stuk(s), soort: /^antwoord/i.test(s.soort) ? "antwoord" : /^(Schriftelijke|Mondelinge) vragen$/.test(s.soort) ? "vraag" : "brief", datum: s.datum, titel: stukTitel(s), overig: [], dossiers: dossierTekst(s), ref: s, vanThema: "stuk", momenten: [] });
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
    // achtergronddocumenten: alleen de nieuwste editie per reeks (de eerdere staan erbij op de pagina van hun groep)
    for (const d of achtergrondReeksen(achtergrond(data.achtergrond, data.begrotingen, data.rapporten, data.stukken))) {
      uit.push({ sleutel: "achtergrond:" + d.id, soort: "achtergrond", datum: d.datum, titel: d.titel, overig: [], ref: d, vanThema: "achtergrond", momenten: [] });
    }
    return uit;
  }

  // Onderwerpen per item, voor de site, de zoekfunctie en de noscript-lijst: een handmatig `tags`-veld (achtergronddocumenten, rapporten)
  // of de regels (data/tags.json). Eén functie per soort item; bronItems() zegt per item welke (veld "vanThema").
  // TH.zaak(z) geeft de tags (wat een rij toont); TH.alle.zaak(z) geeft de tags en de thema's (waarop een pagina of filter selecteert).
  function tagsVoor(T, data) {
    const ds = dossierTekst;
    const onderwerpen = (a) => ((a && a.agendapunten) || []).map((ap) => ap.onderwerp);
    let actPerNr = null, stukPerZaak = null, perDossier = null;
    const act = (nr) => (actPerNr ||= new Map((data.activiteiten || []).map((a) => [a.Nummer, a]))).get(nr);
    const V = {
      zaak: onthoud((z) => T.voorstel(korteTitel(z), [], ds(z)), (z) => z.nummer),
      stuk: onthoud((x) => T.voorstel(stukTitel(x), [], ds(x)), (x) => x.id),
      verzoek: onthoud((v) => T.voorstel(verzoekTitel(v), []), (v) => v.id),
      agenda: (i) => T.voorstel(i.titel, []),
      // een Kamerstukdossier (dossiers()): alle onderwerpen van zijn titel en zijn bestanden; tags (wat een rij toont) alleen die van de titel of van
      // minstens een kwart van de bestanden, de meest voorkomende eerst
      dossier: onthoud((d) => {
        if (!perDossier) {
          perDossier = new Map();
          for (const [f, l] of [[V.zaak, data.zaken], [V.stuk, data.stukken]]) for (const x of l || []) for (const nr of new Set((x.dossiers || []).map(dossierNr))) {
            if (!perDossier.has(nr)) perDossier.set(nr, []);
            perDossier.get(nr).push(f(x));
          }
        }
        const eigen = T.voorstel(d.titel, [], [`${d.nr} ${d.officieel}`]), l = perDossier.get(d.nr) || [], n = new Map(eigen.tags.map((t) => [t, 0]));
        for (const v of l) for (const t of v.tags) n.set(t, (n.get(t) || 0) + 1);
        return { tags: [...n.keys()].filter((t) => eigen.tags.includes(t) || n.get(t) >= l.length / 4).sort((a, b) => n.get(b) - n.get(a)), alle: sorteer([...eigen.alle, ...l.flatMap((v) => v.alle)]) };
      }, (d) => d.nr),
      // met de hand ingevuld; een thema (sectoroverstijgend) mag ook, maar is geen tag
      achtergrond: (d) => { const l = (d.tags || []).filter((s) => PER_TAG.has(s)); return { tags: sorteer(l.filter((s) => PER_TAG.get(s).thema !== s)), alle: metThemas(l) }; },
      // een procedurevergadering heeft de onderwerpen van de brieven op haar agenda, niet van alle agendapunten bij elkaar
      act: onthoud((a) => {
        let r;
        if (a.Soort !== "Procedurevergadering") r = T.voorstel(a.Onderwerp, onderwerpen(a));
        else {
          stukPerZaak ||= new Map((data.stukken || []).map((x) => [x.zaak, x]));
          const l = (a.agendapunten || []).flatMap((ap) => (ap.zaken || []).map((n) => stukPerZaak.get(n)).filter(Boolean).map(V.stuk));
          r = { tags: sorteer(l.flatMap((v) => v.tags)), alle: sorteer(l.flatMap((v) => v.alle)) };
        }
        // geen onderwerp (een procedurevergadering zonder brieven, een gesprek): het thema van de commissie, zonder tag
        const th = !r.alle.length && T.commissie && T.commissie(a.Voortouwafkorting);
        return th ? { tags: [], alle: [th] } : r;
      }, (a) => a.Nummer),
      // een toezegging: de tekst, anders de titel van de vergadering. Een debat dat alleen over belastingen gaat ("Fiscaliteit") zegt niets: box 3 is geen
      // milieubeleid. Zonder onderwerp staat ze niet op de pagina Toezeggingen
      toezegging: onthoud((t) => {
        const r = T.voorstel(t.tekst, []), a = r.alle.length ? null : act(t.activiteit);
        if (!a) return r;
        const n = T.voorstel(a.Onderwerp, []);
        return n.tags.some((s) => s !== "begroting-en-belastingen") ? n : r;
      }, (t) => t.nummer),
      // samenvatting van een debat (data/debatten.json)
      debat: onthoud((d) => {
        return T.voorstel(d.titel, onderwerpen(act(d.activiteit)));
      }, (d) => d.id),
    };
    const maakTH = (veld) => { const TH = Object.fromEntries(Object.entries(V).map(([k, f]) => [k, (x) => f(x)[veld]])); TH.item = (x) => TH[x.vanThema](x.ref); return TH; };
    return { ...maakTH("tags"), alle: maakTH("alle") };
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
    { code: "achtergrond", param: "achtergrond", groep: "Achtergrond", een: "achtergronddocument", veel: "achtergronddocumenten" },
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
  // (#onderwerpen/<slug>?type=<param>&open=<sleutel>; Debatten, met het schriftelijk overleg, heeft geen themapagina). Eén regel voor Net binnen, Komt eraan, Agenda en de zoekresultaten.
  const LIJST_PAGINA = { moties: "moties", amendementen: "amendementen", kamerbrieven: "brieven", kamervragen: "vragen", wetten: "wetgeving", debatten: "debatten", woo: "woo" };
  const lijstHref = (param, sleutel, slug) => {
    const open = sleutel ? `open=${sleutel.split(",").map(encodeURIComponent).join(",")}` : "";
    return slug && param !== "debatten" ? `#onderwerpen/${slug}?type=${param}${open ? "&" + open : ""}` : `#${LIJST_PAGINA[param]}${open ? "?" + open : ""}`;
  };
  // een motie of amendement heeft een eigen pagina (sinds 2 dec 2026), ook vanaf een themapagina
  const motieHref = (z) => `#${z.soort === "Amendement" ? "amendementen" : "moties"}/${encodeURIComponent(z.nummer)}`;
  // de pagina van een thema, of van het thema van een tag met die tag gekozen
  const onderwerpHref = (s) => { const t = PER_TAG.get(s); return `#onderwerpen/${t.thema}${t.thema === s ? "" : `?onderwerp=${s}`}`; };
  // de pagina van een wetsvoorstel (#wetgeving/<Kamerstuknummer>)
  const wetHref = (z) => `#wetgeving/${encodeURIComponent(String(z.dossiers?.[0]?.nummer || ""))}`;
  // een naam als sleutel, om te zien of twee namen dezelfde persoon zijn: voorletters én achternaam, zonder accenten, zonder roepnaam tussen haakjes en
  // zonder wat er na een komma staat. Zelfde regel als sleutel() in pipeline/kamerleden.py
  const lidSleutel = (n) => norm(String(n || "").replace(/\([^)]*\)|,.*$|\bwoordvoerder\b/gi, " ")).replace(/\s+/g, " ").trim();
  // achternaam met tussenvoegsel, zoals in de tabellen: "J.P. (Jimmy) Dijk" -> "Dijk", "A. de Jong" -> "de Jong"
  const achternaam = (n) => String(n || "").replace(/^(?:[A-ZÀ-Ýa-z]{1,3}\.)+\s*(?:\([^)]*\)\s*)?/, "");

  // verwijzing om te citeren, zoals ministeries die schrijven: "Motie-Huidekooper c.s., Kamerstuk 21501-08, nr. 1070"; twee indieners in de titel: "Motie-Flach/Jumelet".
  // De namen komen uit de titel ("van het lid X c.s."), want de lijst met indieners noemt ook iedereen die alleen meetekende
  function verwijzing(z) {
    const d = (z.dossiers || [])[0], stuk = d ? `Kamerstuk ${kamerstuk(d)}` : `zaak ${z.nummer}`;
    if (!/^(Motie|Amendement)$/.test(z.soort)) {
      const titel = String((z.ontwerp && z.opschrift) || z.titel || z.onderwerp).trim(); // de titel van een ontwerp kan zijn ingekort ("…"), het opschrift niet
      return `${z.citeertitel || (/\(((?:[^()]|\([^()]*\))*?wet(?:[^()]|\([^()]*\))*)\)\s*$/i.exec(titel) || [])[1] || titel.replace(/^./, (c) => c.toUpperCase())}, ${z.ontwerp ? "ontwerp" : stuk}`;
    }
    const m = /\b(?:motie|amendement) van (?:het lid|de leden) (.+?)( c\.s\.)? (?:over|houdende|inzake|ter|tot|voor|waarmee|dat|om) /i.exec(z.onderwerp || ""), eerste = (z.indieners || []).find((i) => i.relatie === "Indiener") || (z.indieners || [])[0];
    const namen = m ? m[1].split(/, | en /).join("/") : eerste ? achternaam(eerste.naam) : "onbekend", cs = m ? m[2] : z.indieners?.length > 1;
    return `${z.soort}-${namen}${cs ? " c.s." : ""}, ${stuk}, nr. ${z.volgnummer}`;
  }

  // hetzelfde voor een achtergronddocument, relevante wet, EU-wet of uitspraak; dag is de datum in woorden ("14 sep 2026")
  function achtergrondVerwijzing(d, dag) {
    const k = d.kenmerk || d.document || "", nr = k.replace(/^(Kamerstuk \d+) ([A-Z]+)$/, "$1-$2").replace(/^\d{4}D\d+$/, "document $&");
    const delen = d.groep === "rechtspraak" ? [d.uitgever, dag, `${nr} (${d.titel})`] : d.groep === "wet" || d.groep === "eu" ? [d.titel, nr] : [d.uitgever, `"${d.titel}"`, dag, nr];
    return delen.filter(Boolean).join(", ");
  }

  // officiële pagina op tweedekamer.nl: motie of amendement via het D-nummer (tkLink uit de pipeline), een wetsvoorstel via
  // zijn Kamerstuknummer, anders zoeken op het zaaknummer. 
  function tkUrl(z) {
    if (z.tkLink) return z.tkLink;
    const d = (z.dossiers || [])[0];
    if (/wetgeving/i.test(z.soort || "") && d) return TK_WET(kamerstuk(d));
    return `https://www.tweedekamer.nl/zoeken?q=${encodeURIComponent(z.nummer)}`;
  }

  return { achtergrondVerwijzing, ACHTERGROND_PAGINA, achtergrondHref, THEMAS, TAGS, SOORTEN, maak, tkUrl, achtergrond, achtergrondReeksen, metRapport, norm, lidSleutel, bevatWoorden, zetSynoniemen, agendaSleutel, bronItems, tagsVoor, sortKey, onthoud, samenvattingPerActiviteit, eigenAgenda, begrotingsMomenten, lijstHref, onderwerpHref, motieHref, wetHref, achternaam, verwijzing, korteTitel, stukTitel, wooTitel, stukSoort, achtergrondSoort, kamerstukLabel, verzoekTitel, typeNaam, AGENDA_TYPES, AGENDA_TYPE_GROEP, agendaType, kamerstuk, dossierNr, dossierTitel, dossiers, inDossier, OB_DOSSIER, EUR_LEX, fractie, isDebat, dagNL };
});
