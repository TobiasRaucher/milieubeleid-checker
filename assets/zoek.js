/* MilieuRadar: zoekfunctie.
   Bouwt een zoekindex (MiniSearch) over samenvattingen, wetsvoorstellen, moties en amendementen, stukken van ministeries en
   Kameractiviteiten, toezeggingen, position papers, petities, de agenda en de achtergronddocumenten. Werkt in de browser (window.MRZoek) en in Node (tests/zoektest.js).

   Wat de zoekfunctie nauwkeurig maakt:
   - normalisatie: kleine letters, geen accenten (energieën = energieen), "co₂" = "co2", "36 169" = "36169", "I&W" = "ienw";
   - Nederlandse stamvorming (Snowball): debatten = debat, maatregelen = maatregel;
   - stopwoorden (de, het, van, ...) tellen niet mee;
   - synoniemen en afkortingen uit data/zoeksynoniemen.json (KRW = Kaderrichtlijn Water);
   - voorvoegsels (stik → stikstof) en kleine tikfouten (stiksof → stikstof);
   - weging: een treffer in de titel telt zwaarder dan in de tekst;
   - "tussen aanhalingstekens" zoekt een exacte woordgroep;
   - samengestelde woorden worden in de index ook gesplitst (klimaatwet → klimaat + wet), zodat "wet" ook "Klimaatwet" vindt;
   - soortwoorden werken als filter: "motie stikstof" toont alleen moties;
   - onderwerpen (data/tags.json) tellen mee, zodat "adaptatie" ook vergaderingen daarover vindt;
   - de volledige tekst van debatten, Kamervragen en brieven telt mee als D.woorden is geladen, als aparte lijst (`tekst`);
   - alle woorden moeten voorkomen; levert dat niets op, dan volstaat een deel van de woorden.
*/
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./vendor/minisearch.min.js"), require("./tags.js"), require("./regels.js"));
  else root.MRZoek = factory(root.MiniSearch, root.MRTags, root.MRRegels);
})(typeof self !== "undefined" ? self : this, function (MiniSearch, MRTags, MRRegels) {
  "use strict";

  /* ---------- normalisatie ---------- */
  // MRTags.norm (kleine letters zonder accenten), plus I&W, Kamerstuknummers en apostroffen
  function norm(s) {
    return MRTags.norm(s)
      .replace(/i\s*&\s*w/g, "ienw")
      .replace(/\b(\d{2}) (\d{3})\b/g, "$1$2")
      .replace(/[’']/g, "");
  }
  const WOORD = /[a-z0-9]+/g;
  const tokens = (s) => norm(s).match(WOORD) || [];

  const STOP = new Set(("de het een en van in op te voor met over aan bij door dat die dit deze is zijn was wordt worden om of als uit naar tot ook er " +
    "niet geen wel nog maar dan zo al om hun haar hij zij ze we wij u je jij men iets meer hoe wat wie waar wanneer welke heeft hebben had kan kunnen " +
    "moet moeten zal zullen zou zouden nu toe tegen onder per").split(" "));

  /* ---------- Nederlandse stamvorming (Snowball Dutch, met kleine aanvullingen voor -ies/-ieen) ---------- */
  const isV = (c) => "aeiouyè".includes(c);
  function stam(w) {
    if (w.length < 3 || /\d/.test(w)) return w;
    w = w.replace(/ieen$/, "ie").replace(/ies$/, "ie");
    const a = w.split("");
    if (a[0] === "y") a[0] = "Y";
    for (let i = 1; i < a.length; i++) {
      if (a[i] === "y" && isV(a[i - 1])) a[i] = "Y";
      else if (a[i] === "i" && isV(a[i - 1]) && i + 1 < a.length && isV(a[i + 1])) a[i] = "I";
    }
    w = a.join("");
    const regio = (s, van) => { for (let i = van + 1; i < s.length; i++) if (isV(s[i - 1]) && !isV(s[i])) return i + 1; return s.length; };
    const p1 = regio(w, 0);
    const r1 = Math.max(p1, 3), r2 = regio(w, p1);
    const eind = (s) => w.endsWith(s);
    const geldigEn = (p) => p > 0 && !isV(w[p - 1]) && w.slice(p - 3, p) !== "gem";
    const geldigS = (p) => p > 0 && !isV(w[p - 1]) && w[p - 1] !== "j";
    const ontdubbel = () => { if (/(kk|dd|tt)$/.test(w)) w = w.slice(0, -1); };
    let eGevonden = false;
    // stap 1
    if (eind("heden")) { if (w.length - 5 >= r1) w = w.slice(0, -5) + "heid"; }
    else if (eind("ene") || eind("en")) { const p = w.length - (eind("ene") ? 3 : 2); if (p >= r1 && geldigEn(p)) { w = w.slice(0, p); ontdubbel(); } }
    else if (eind("se") || eind("s")) { const p = w.length - (eind("se") ? 2 : 1); if (p >= r1 && geldigS(p)) w = w.slice(0, p); }
    // stap 2
    const stap2 = () => { if (eind("e")) { const p = w.length - 1; if (p >= r1 && !isV(w[p - 1])) { w = w.slice(0, p); eGevonden = true; ontdubbel(); } } };
    stap2();
    // stap 3a
    if (eind("heid")) {
      const p = w.length - 4;
      if (p >= r2 && w[p - 1] !== "c") {
        w = w.slice(0, p);
        if (eind("en")) { const q = w.length - 2; if (q >= r1 && geldigEn(q)) { w = w.slice(0, q); ontdubbel(); } }
      }
    }
    // stap 3b
    if (eind("end") || eind("ing")) {
      const p = w.length - 3;
      if (p >= r2) {
        w = w.slice(0, p);
        if (eind("ig") && w.length - 2 >= r2 && w[w.length - 3] !== "e") w = w.slice(0, -2); else ontdubbel();
      }
    } else if (eind("ig")) { const p = w.length - 2; if (p >= r2 && w[p - 1] !== "e") w = w.slice(0, p); }
    else if (eind("lijk")) { const p = w.length - 4; if (p >= r2) { w = w.slice(0, p); stap2(); } }
    else if (eind("baar")) { const p = w.length - 4; if (p >= r2) w = w.slice(0, p); }
    else if (eind("bar")) { const p = w.length - 3; if (p >= r2 && eGevonden) w = w.slice(0, p); }
    // stap 4: maan -> man
    const n = w.length;
    if (n >= 4) {
      const c = w[n - 4], v1 = w[n - 3], v2 = w[n - 2], d = w[n - 1];
      if (!isV(c) && v1 === v2 && "aeou".includes(v1) && !isV(d) && d !== "I") w = w.slice(0, n - 2) + d;
    }
    return w.replace(/Y/g, "y").replace(/I/g, "i");
  }
  const term = (t) => (STOP.has(t) ? null : stam(t));

  /* ---------- de zoekvraag ---------- */
  // synoniemgroepen als lijsten van tokenreeksen
  const groepenVan = (synoniemen) => ((synoniemen && synoniemen.groepen) || []).map((g) => g.map((v) => tokens(v)).filter((t) => t.length));
  function vindGroep(tk, i, groepen) {
    // langste variant die op positie i begint
    let best = null;
    for (const g of groepen) for (const v of g) {
      if (v.length && v.every((t, k) => tk[i + k] === t) && (!best || v.length > best.len)) best = { g, len: v.length };
    }
    return best;
  }
  // de woorden van een vraag als delen: een woord, of een synoniemgroep
  function delenVan(tk, groepen) {
    const delen = [];
    for (let i = 0; i < tk.length;) {
      const gr = vindGroep(tk, i, groepen);
      if (gr) {
        delen.push({ combineWith: "OR", queries: gr.g.map((v) => (v.length > 1 ? { combineWith: "AND", queries: v.filter((t) => !STOP.has(t)) } : v[0])) });
        i += gr.len;
      } else {
        if (!STOP.has(tk[i])) delen.push(tk[i]);
        i++;
      }
    }
    return delen;
  }
  const frasenVan = (q) => [...String(q).matchAll(/"([^"]+)"/g)].map((m) => tokens(m[1]).join(" ")).filter(Boolean);

  /* ---------- volledige teksten (transcripten, Kamervragen, brieven; data/tk/volledig) ----------
     Strenger dan de gewone index, want in een debat van drie uur komt bijna elk woord wel voor: het woord zelf (op stam), of vanaf zes letters
     het begin of eind van een samenstelling (depositie in stikstofdepositie); geen tikfouten. */
  const TEKST_VANAF = 10; // zijn er minder gewone treffers, dan toont de zoekpagina die in de volledige tekst vanzelf
  const raakt = (t, w) => w === t || (t.length >= 6 && (w.startsWith(t) || w.endsWith(t)));
  const varianten = (deel) => (typeof deel === "string" ? [deel] : deel.queries).map((v) => (typeof v === "string" ? [v] : v.queries).map(term).filter(Boolean)).filter((v) => v.length);
  const stammen = (tekst) => new Set(tokens(tekst).map(term).filter(Boolean));
  // zoeken binnen één tekst (de pagina van een debat of Kamervraag), met dezelfde regels: geeft per stuk tekst de gevonden woorden en of alles erin staat
  function lezer(q, synoniemen) {
    const frasen = frasenVan(q), delen = delenVan(tokens(String(q).replace(/"/g, " ")), groepenVan(synoniemen)).map(varianten);
    return (tekst, woorden = stammen(tekst)) => {
      const termen = new Set();
      let n = 0;
      for (const vs of delen) {
        const raak = vs.map((v) => v.map((t) => [...woorden].filter((w) => raakt(t, w)))).filter((v) => v.every((w) => w.length));
        if (raak.length) n++;
        raak.flat(2).forEach((w) => termen.add(w));
      }
      const t = frasen.length ? ` ${tokens(tekst).join(" ")} ` : "";
      return { termen, frase: frasen.every((f) => t.includes(` ${f} `)), alles: delen.length > 0 && n === delen.length && frasen.every((f) => t.includes(` ${f} `)) };
    };
  }

  // markeer woorden waarvan de stam een gevonden term is
  function markeer(tekst, termen, esc) {
    const t = String(tekst ?? "");
    let uit = "", last = 0;
    for (const m of t.matchAll(/[\p{L}\p{N}]+/gu)) {
      const w = term(norm(m[0]).replace(/[^a-z0-9]/g, ""));
      uit += esc(t.slice(last, m.index));
      uit += w && termen.has(w) ? `<mark>${esc(m[0])}</mark>` : esc(m[0]);
      last = m.index + m[0].length;
    }
    return uit + esc(t.slice(last));
  }

  /* ---------- documenten ----------
     cat: soort document voor het zoeken (gewicht, soortwoorden); menu: de groep op de resultatenpagina, zoals het menu Documenten */
  const { korteTitel, fractie } = MRTags;
  // ontdubbeld samenvoegen: agendapunten en hun stukken hebben vaak dezelfde tekst; dubbel indexeren telde dubbel mee
  const j = (arr) => [...new Set(arr.filter(Boolean).map((x) => String(x).trim()))].join(" · ");
  const zonderVoorletters = (naam) => String(naam || "").replace(/^(?:(?:[A-Z][a-z]{0,2}|IJ)\.\s*)+/, "").trim();
  const hoofdletter = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const dossierTekst = (ds) => j((ds || []).map((x) => `${x.nummer} ${x.titel || ""}`));
  // wie: personen (achternaam met tussenvoegsel) en fracties die bij een item horen, als sleutels "p:<naam>" en "f:<fractie>"
  const pSleutel = (naam) => "p:" + tokens(zonderVoorletters(naam)).join(" ");
  const fSleutel = (fr) => "f:" + norm(fractie(fr)).trim();
  // namen voor de chip "Alleen ...": sleutel -> {label, fractie, n}; wordt per index opnieuw gevuld
  let WIE = new Map();
  function wieVan(personen, fracties) {
    const uit = new Set();
    personen.forEach((n, i) => {
      if (!n || !tokens(zonderVoorletters(n)).length) return;
      const k = pSleutel(n), oud = WIE.get(k), achter = zonderVoorletters(n);
      WIE.set(k, { label: (achter.charAt(0).toUpperCase() + achter.slice(1)).replace(/[()]/g, ""), fractie: fracties[i] ? fractie(fracties[i]) : oud?.fractie || "", n: (oud?.n || 0) + 1 });
      uit.add(k);
    });
    for (const f of fracties) if (f) { const k = fSleutel(f), oud = WIE.get(k); WIE.set(k, { label: fractie(f), fractie: "", n: (oud?.n || 0) + 1 }); uit.add(k); }
    return [...uit];
  }
  const dag = (iso) => (iso ? String(iso).slice(0, 10) : "");

  // zinnen die in elke motie staan en dus niets zeggen over de inhoud
  const VASTE_ZIN = /^(de kamer,?|gehoord de beraadslaging,?|en gaat over tot de orde van de dag\.?)$/i;
  function bouwDocumenten(D) {
    WIE = new Map();
    const docs = [];
    const T = D.T;
    // onderwerpen: dezelfde als op de site (MRTags.tagsVoor)
    const TH = T && MRTags.tagsVoor(T, D);
    const add = (d) => {
      const doc = { titel: "", kern: "", tekst: "", volledig: "", dossier: "", personen: "", sectoren: [], wie: [], ...d };
      if (T && !doc.tags) doc.tags = T.voor(doc.titel, []);
      if (T) doc.tagnamen = (doc.tags || []).map((id) => T.naam(id)).join(" ");
      docs.push(doc);
    };
    const actPerNr = new Map((D.activiteiten || []).map((a) => [a.Nummer, a]));
    const samengevat = MRTags.samenvattingPerActiviteit(D.debatten);

    for (const d of D.debatten || []) {
      const s = d.samenvatting || {};
      const a = actPerNr.get(d.activiteit) || {};
      add({
        id: "debat:" + d.id, cat: "debatten", menu: "agenda", soort: d.type || "Debat", datum: d.datum, sectoren: d.sector ? [d.sector] : [],
        titel: d.titel, kern: j([d.gist, d.aanzet]),
        tekst: j([...(s.partijen || []).map((p) => p.positie), ...(s.kabinet || []), ...(s.toezeggingen || []), ...(s.kern || []), s.moties,
          ...(s.vervolg || []), ...(a.agendapunten || []).map((ap) => ap.onderwerp), d.commissie, a.Voortouwnaam, d.activiteit, ...(d.extraActiviteiten || [])]),
        personen: j([...(s.partijen || []).map((p) => `${p.fractie} ${p.spreker}`), d.bewindspersoon, ...(d.deskundigen || []).map((x) => `${x.naam} ${x.organisatie || ""}`),
          ...(a.bewindspersonen || []).map((b) => b.naam)]),
        wie: wieVan([...(s.partijen || []).map((p) => p.spreker), d.bewindspersoon, ...(a.bewindspersonen || []).map((b) => b.naam)], (s.partijen || []).map((p) => p.fractie)),
        link: "#agenda/d-" + d.id, niveau: d.niveau,
        tags: TH && TH.debat(d),
      });
    }
    for (const z of D.zaken || []) {
      const isWet = z.soort === "Wetgeving" || z.soort === "Initiatiefwetgeving";
      add({
        id: "zaak:" + z.nummer, cat: isWet ? "wetgeving" : "moties", menu: isWet ? "wetgeving" : z.soort === "Amendement" ? "amendementen" : "moties", soort: isWet ? "Wetsvoorstel" : z.soort, datum: z.stemtelling?.datum || z.gestartOp,
        sectoren: z.sectoren || [], titel: isWet ? (z.titel || z.onderwerp) : korteTitel(z),
        // de titel van het Kamerstukdossier in een eigen, licht wegend veld: een motie bij de begroting gaat niet over alles in de begroting
        tekst: j([z.onderwerp, z.nummer, z.kabinetsappreciatie, isWet ? z.citeertitel : ""]),
        // volledige tekst van een motie of amendement (data/tk/teksten.json, als die al geladen is), zonder de vaste zinnen
        volledig: j(((D.teksten || {})[z.nummer]?.blokken || []).map((b) => b[1]).filter((x) => !VASTE_ZIN.test(x))),
        dossier: dossierTekst(z.dossiers) + (z.titel && !(z.dossiers || []).some((x) => x.titel === z.titel) && !isWet ? " · " + z.titel : ""),
        personen: j((z.indieners || []).map((i) => `${i.naam} ${i.fractie || ""}`)),
        wie: wieVan((z.indieners || []).map((i) => i.naam), (z.indieners || []).map((i) => i.fractie)),
        indiener: (() => { const i = (z.indieners || []).find((x) => /^indiener|eerste/i.test(x.relatie || "")) || (z.indieners || [])[0]; return i ? `${hoofdletter(MRTags.achternaam(i.naam))}${i.fractie ? ` (${i.fractie})` : ""}${z.indieners.length > 1 ? " c.s." : ""}` : ""; })(),
        kamerstuk: MRTags.kamerstukLabel(z.dossiers), nummer: z.nummer,
        // wetsvoorstel: de eigen pagina per Kamerstuk; moties en amendementen: hun rij op Moties of Amendementen, opengeklapt
        link: isWet ? (z.dossiers?.[0] ? MRTags.wetHref(z) : MRTags.tkUrl(z)) : MRTags.motieHref(z),
        extern: isWet && !z.dossiers?.[0], uitslag: z.uitslag, tags: TH && TH.zaak(z),
      });
    }
    // ontwerpen van wetten, AMvB's en regelingen (data/tk/kalender.json): hun eigen pagina bij Consultaties, Wetsvoorstellen of AMvB's en regelingen
    for (const x of D.kalender || []) if (!x.kamerstuk) add({
      id: "ontwerp:" + x.id, cat: "wetgeving", menu: "wetgeving", soort: { Wet: "Wetsvoorstel", Amvb: "AMvB" }[x.soort] || x.soort, ontwerp: x.soort, nummer: x.id, datum: x.datum, titel: x.titel, sectoren: x.sectoren,
      tekst: j([x.opschrift, x.id, x.ministerie && "ministerie van " + x.ministerie]), ministerie: x.ministerie, consultatie: !!(x.link || x.stappen.start || x.stappen.eind),
      link: `#${MRRegels.ontwerpTab(x, MRTags.dagNL(new Date()))}/${x.id}`, extern: false,
    });
    // vastgestelde AMvB's uit het Staatsblad; het woord AMvB staat niet in hun titel
    for (const x of D.amvbs || []) add({
      id: "amvb:" + x.id, cat: "wetgeving", menu: "wetgeving", soort: "AMvB", datum: x.datum, titel: hoofdletter(x.onderwerp), tekst: j(["AMvB", x.besluit, x.id]),
      link: "#amvbs?open=" + x.id, extern: false, tags: TH && TH.stuk(x),
    });
    // de rij van een stuk op Kamerbrieven of Kamervragen (een vraag en haar antwoorden delen één rij)
    const rij = MRRegels.stukRij(D.stukken || []);
    for (const x of D.stukken || []) {
      add({
        id: "stuk:" + x.id, cat: "stukken", menu: MRRegels.isBrief(x) ? "kamerbrieven" : "kamervragen", soort: MRTags.stukSoort(x), antwoord: /^Antwoord/.test(x.soort), datum: x.datum, sectoren: x.sectoren || [],
        titel: x.onderwerp || x.titel, tekst: j([x.titel !== (x.onderwerp || x.titel) ? x.titel : "", x.kamerstuk, x.id, x.ministerie && "ministerie van " + x.ministerie, ...(x.bijlagen || []).map((b) => b.titel)]),
        dossier: dossierTekst(x.dossiers),
        nr: x.kamerstuk, personen: j([x.ondertekenaar, x.functie, ...(x.indieners || []).map((i) => `${i.naam} ${i.fractie || ""}`)]), ministerie: x.ministerie,
        link: MRTags.lijstHref(...rij(x)), extern: false,
        wie: wieVan([...(x.indieners || []).map((i) => i.naam), x.ondertekenaar], (x.indieners || []).map((i) => i.fractie)), zaak: x.zaak, tags: TH && TH.stuk(x),
      });
    }
    // commissieverzoeken: een rij in de tabel Kamervragen
    for (const v of D.verzoeken || []) {
      add({
        id: "verzoek:" + v.id, cat: "stukken", menu: "kamervragen", soort: "Commissievraag", verzoek: true, datum: v.datum, sectoren: v.sectoren, titel: MRTags.verzoekTitel(v),
        tekst: j([v.commissie, v.id, v.zaak, ...v.ministeries.map((m) => "ministerie van " + m)]), personen: j(v.gerichtAan), ministerie: v.ministeries[0],
        link: MRTags.lijstHref("kamervragen", v.id), extern: false, wie: wieVan(v.gerichtAan, []), zaak: v.zaak, tags: TH && TH.verzoek(v),
      });
    }
    for (const a of D.activiteiten || []) {
      if (samengevat.has(a.Nummer) || !["Gepland", "Uitgevoerd"].includes(a.Status)) continue;
      const gepland = a.Status === "Gepland";
      add({
        id: "act:" + a.Nummer, cat: gepland ? "agenda" : "debatten", menu: "agenda", soort: MRTags.typeNaam(a.Soort) + (gepland || a.Soort === "Procedurevergadering" ? "" : " (niet samengevat)"),
        datum: dag(a.Datum), sectoren: a.sectoren || [], titel: a.Onderwerp,
        tekst: j([...(a.agendapunten || []).flatMap((ap) => [ap.onderwerp, ...(ap.besluiten || []), ...(ap.stukken || []).map((st) => st.onderwerp)]), a.Voortouwnaam, a.Nummer]),
        personen: j((a.bewindspersonen || []).map((b) => b.naam)),
        wie: wieVan((a.bewindspersonen || []).map((b) => b.naam), []),
        link: "#agenda/a-" + a.Nummer, tags: TH && TH.act(a),
      });
    }
    for (const t of D.toezeggingen || []) {
      const tags = TH && TH.toezegging(t), opPagina = !TH || TH.alle.toezegging(t).length > 0; // zonder onderwerp niet op de pagina Toezeggingen
      add({
        id: "tz:" + t.nummer, cat: "toezeggingen", menu: "agenda", tags, soort: "Toezegging", datum: t.datum, titel: t.tekst,
        tekst: j([t.ministerie && "ministerie van " + t.ministerie, t.status]), personen: j([t.bewindspersoon, t.functie]), wie: wieVan([t.bewindspersoon], []),
        link: opPagina ? "#toezeggingen?open=" + t.nummer : "#agenda/a-" + t.activiteit, status: t.status,
      });
    }
    for (const i of MRTags.eigenAgenda(D)) {
      add({
        id: "agenda:" + (i.datum || "") + ":" + (i.titel || "").slice(0, 40), cat: "agenda", menu: "agenda", soort: i.type || "Agenda", datum: i.datum,
        sectoren: i.sectoren || (i.sector ? [i.sector] : []), titel: i.titel, tekst: [i.citaat, i.bron].filter(Boolean).join(" "), link: i.url, extern: !!i.url, tags: TH && TH.agenda(i),
      });
    }
    // achtergronddocumenten (alle edities; begrotingsstukken uit de Kamerdata inbegrepen)
    {
      for (const k of MRTags.achtergrond(D.achtergrond, D.begrotingen, D.rapporten, D.stukken)) {
        add({
          id: "achtergrond:" + k.id, cat: "achtergrond", menu: "achtergrond", soort: MRTags.achtergrondSoort(k), datum: k.datum, titel: k.titel,
          tekst: k.groep === "eu" ? MRRegels.euZoektekst(k, D.europa) : j([k.soort, k.afkorting, k.kenmerk, k.document, k.uitgever, k.documentSoort]), personen: "",
          link: k.groep === "eu" ? MRTags.achtergrondHref(k) : k.groep === "wet" ? `#wetgeving/wetten/${encodeURIComponent(k.id)}` : k.url, extern: k.groep !== "eu" && k.groep !== "wet", tags: TH && TH.achtergrond(k),
        });
      }
    }
    // Kamerstukdossiers, op titel en nummer; wetsvoorstellen staan er al als wetsvoorstel in
    for (const d of MRTags.dossiers(D).values()) if (!d.wet) add({
      id: "dossier:" + d.nr, cat: "dossiers", menu: "dossiers", soort: "Dossier", datum: d.laatste, titel: d.titel, tekst: j([d.nr, d.officieel !== d.titel && d.officieel]), link: "#dossiers/" + encodeURIComponent(d.nr), extern: false, tags: TH && TH.dossier(d),
    });
    // Woo-besluiten, op titel en omschrijving; niet de openbaar gemaakte documenten zelf
    for (const w of D.woo || []) add({
      id: "woo:" + w.id, cat: "woo", menu: "woo", soort: "Woo-besluit", datum: w.datum, titel: MRTags.wooTitel(w), tekst: j([w.omschrijving, w.ministerie]), link: "#woo?open=" + encodeURIComponent(w.id), extern: false, tags: TH && TH.stuk(w),
    });
    // position papers en petities: hun rij op de eigen pagina; onderwerp en commissie van een position paper komen van het gesprek
    for (const x of D.positionpapers || []) {
      const a = actPerNr.get(x.activiteit) || {};
      add({
        id: "paper:" + x.id, cat: "inbreng", menu: "achtergrond", soort: "Position paper", datum: x.datum, titel: x.onderwerp, tekst: j([a.Onderwerp, a.Voortouwnaam, x.id]), personen: j([x.organisatie, x.persoon].filter((n) => n && !x.onderwerp.includes(n))),
        link: "#positionpapers?open=" + x.id, extern: false, tags: TH && TH.act(a),
      });
    }
    for (const x of D.petities || []) add({
      id: "petitie:" + x.id, cat: "inbreng", menu: "achtergrond", soort: "Petitie", datum: x.datum, titel: hoofdletter(x.titel), tekst: j([x.onderwerp, x.commissie, x.id]), personen: x.organisatie || "",
      link: "#petities?open=" + x.id, extern: false, tags: TH && TH.stuk(x),
    });
    // dubbele id's (zelfde agendaregel) overslaan
    const gezien = new Set();
    return docs.filter((d) => (gezien.has(d.id) ? false : (gezien.add(d.id), true)));
  }

  const KORT = new Set(["wet", "gas", "net", "zee", "bos", "co2", "ets", "mest", "afval"]);
  const GEEN_STAART = new Set(["heid", "lijk", "baar", "isch", "ende", "atie", "ing", "teit", "ering", "ingen", "elijk"]);
  // soortwoorden in de zoekvraag worden een filter (alleen als er nog andere zoekwoorden over zijn)
  const SOORTWOORDEN = [
    [["motie", "moties"], "moties", (d) => d.soort === "Motie"],
    [["amendement", "amendementen"], "amendementen", (d) => d.soort === "Amendement"],
    [["kamerbrief", "kamerbrieven", "brief", "brieven"], "Kamerbrieven", (d) => d.menu === "kamerbrieven"],
    [["kamervragen", "kamervraag", "vragen"], "Kamervragen en antwoorden", (d) => d.soort === "Kamervraag"],
    [["commissieverzoek", "commissieverzoeken"], "commissieverzoeken", (d) => d.verzoek],
    [["commissievraag", "commissievragen"], "Commissievragen", (d) => d.soort === "Commissievraag"],
    [["antwoord", "antwoorden"], "antwoorden op Kamervragen", (d) => d.antwoord],
    [["commissiedebat", "commissiedebatten"], "commissiedebatten", (d) => /^Commissiedebat/.test(d.soort)],
    [["tweeminutendebat", "tweeminutendebatten"], "tweeminutendebatten", (d) => /Tweeminutendebat/.test(d.soort)],
    [["briefing", "briefings"], "technische briefings", (d) => /briefing/i.test(d.soort)],
    [["rondetafelgesprek", "rondetafelgesprekken", "rondetafel"], "rondetafelgesprekken", (d) => /Rondetafel/.test(d.soort)],
    // ook wat nog moet komen: een geplande vergadering, geen consultatie of mijlpaal (Tobias)
    [["debat", "debatten", "vergadering", "vergaderingen"], "vergaderingen", (d) => d.cat === "debatten" || /^act:/.test(d.id)],
    [["wetsvoorstel", "wetsvoorstellen"], "wetsvoorstellen", (d) => /^Wetsvoorstel/.test(d.soort)],
    [["internetconsultatie", "internetconsultaties", "consultatie", "consultaties"], "internetconsultaties", (d) => d.consultatie],
    [["dossier", "dossiers"], "dossiers", (d) => d.cat === "dossiers"],
    [["woo", "wob"], "Woo-besluiten", (d) => d.cat === "woo"],
    [["position", "paper", "papers"], "position papers", (d) => d.soort === "Position paper"],
    [["petitie", "petities"], "petities", (d) => d.soort === "Petitie"],
    [["agenda"], "agenda", (d) => d.cat === "agenda"],
    [["toezegging", "toezeggingen"], "toezeggingen", (d) => d.cat === "toezeggingen"],
  ];
  const CAT_GEWICHT = { debatten: 1.25, wetgeving: 1.4, moties: 1, stukken: 1, dossiers: 1.2, agenda: 1.05, toezeggingen: 1, achtergrond: 1.3 };

  function maak(D, synoniemen) {
    const docs = bouwDocumenten(D);
    const perId = new Map(docs.map((d) => [d.id, d]));
    // een volledige tekst heet naar het document (D-nummer) of het debat (activiteitnummer, dat ook bij een samenvatting hoort)
    const samenvatting = MRTags.samenvattingPerActiviteit(D.debatten), sleutelVan = new Map();
    const tekstId = (sleutel) => {
      const id = ["stuk:" + sleutel, "act:" + sleutel, "debat:" + samenvatting.get(sleutel)?.id].find((x) => perId.has(x));
      if (id && !sleutelVan.has(id)) sleutelVan.set(id, sleutel);
      return id;
    };
    // woordenschat voor het splitsen van samenstellingen
    const freq = new Map();
    for (const d of docs) for (const t of tokens([d.titel, d.kern, d.tekst].join(" "))) freq.set(t, (freq.get(t) || 0) + 1);
    const _split = new Map();
    function splits(tok) {
      if (tok.length < 6 || /\d/.test(tok)) return [];
      if (_split.has(tok)) return _split.get(tok);
      let uit = [];
      const kopVorm = (kop) => [kop, kop.replace(/s$/, ""), kop.replace(/en$/, ""), kop.replace(/e$/, "")].find((k) => k.length >= 3 && !STOP.has(k) && (freq.get(k) || 0) >= 2);
      // eerst: kop en staart komen allebei als los woord voor (langste staart eerst)
      for (let i = 3; i <= tok.length - 3 && !uit.length; i++) {
        const kop = tok.slice(0, i), staart = tok.slice(i);
        if (!((freq.get(staart) || 0) >= (staart.length >= 6 ? 1 : 2) && (staart.length >= 4 || KORT.has(staart)) && !GEEN_STAART.has(staart))) continue;
        const k = kopVorm(kop);
        if (k) uit = [k, staart];
      }
      // dan: een veelvoorkomende kop met een lange staart die zelf niet los voorkomt (stikstof + depositie)
      for (let i = tok.length - 6; i >= 4 && !uit.length; i--) {
        const kop = tok.slice(0, i), staart = tok.slice(i);
        const k = kopVorm(kop);
        if (k && (freq.get(k) || 0) >= 5 && !GEEN_STAART.has(staart) && !/^s/.test(staart)) uit = [k, staart];
      }
      _split.set(tok, uit);
      return uit;
    }
    const indexTokens = (s) => { const t = tokens(s); return t.concat(t.flatMap(splits)); };
    const ms = new MiniSearch({
      fields: ["titel", "kern", "tekst", "volledig", "dossier", "personen", "tagnamen"],
      tokenize: (s) => indexTokens(s),
      processTerm: (t) => term(t),
      searchOptions: {
        tokenize: (s) => tokens(s),
        boost: { titel: 4, personen: 2, kern: 1.5, tekst: 1, volledig: 0.5, dossier: 0.3, tagnamen: 0.7 },
        prefix: (t) => t.length >= 4,
        fuzzy: (t) => (t.length >= 5 ? 0.2 : false),
        // afgeleide woorden (kernenergie -> kernenergiewet, tikfouten) tellen minder dan het woord zelf
        weights: { fuzzy: 0.35, prefix: 0.3 },
        boostDocument: (id) => CAT_GEWICHT[perId.get(id)?.cat] || 1,
      },
    });
    ms.addAll(docs);
    const wieMap = WIE;

    const groepen = groepenVan(synoniemen);

    // namen in de zoekvraag: achternamen (met of zonder tussenvoegsel) en fracties met hun synoniemen (groenlinks -> PRO)
    const TUSSEN = new Set(["van", "der", "den", "de", "het", "ter", "ten", "te", "in", "t", "op"]);
    const wieVarianten = [];
    for (const [k, v] of wieMap) {
      if (k.startsWith("p:")) {
        const t = k.slice(2).split(" ");
        if (t.join("").length >= 3) wieVarianten.push({ k, toks: t });
        let i = 0; while (i < t.length - 1 && TUSSEN.has(t[i])) i++;
        if (i > 0 && t.slice(i).join("").length >= 5) wieVarianten.push({ k, toks: t.slice(i) });
      } else {
        const t = tokens(v.label);
        wieVarianten.push({ k, toks: t });
        for (const g of groepen) if (g.some((x) => x.join(" ") === t.join(" "))) for (const x of g) wieVarianten.push({ k, toks: x });
      }
    }
    function vindWie(tk) {
      const uit = new Map();
      for (const { k, toks } of wieVarianten) {
        for (let i = 0; i + toks.length <= tk.length; i++) {
          if (toks.every((t, n) => tk[i + n] === t)) {
            const o = uit.get(k);
            if (!o || toks.length > o.len) uit.set(k, { k, start: i, len: toks.length, ...wieMap.get(k) });
          }
        }
      }
      // fracties eerst, dan wie het vaakst voorkomt
      return [...uit.values()].sort((a, b) => (a.k[0] === "f" ? -1 : 0) - (b.k[0] === "f" ? -1 : 0) || b.n - a.n);
    }

    // één deel van de vraag: een woord, of een synoniemgroep. Binnen een groep telt de beste variant, niet de som
    // (anders scoorde een stuk dat kerncentrale, kernenergie en nucleair noemt drie keer).
    function zoekDeel(deel, filter) {
      const varianten = typeof deel === "string" ? [deel] : deel.queries;
      // direct: elk woord van de variant komt (op voor- of achtervoegsel na) zelf voor, niet alleen via tikfoutcorrectie
      const past = (q, m) => q && (m.startsWith(q) || q.startsWith(m));
      const woorden = (v) => (typeof v === "string" ? [term(v)] : (v.queries || []).flatMap(woorden));
      const uit = new Map();
      for (const v of varianten) {
        const vw = woorden(v).filter(Boolean);
        for (const r of ms.search(v, { filter })) {
          const velden = Object.values(r.match).flat();
          const o = uit.get(r.id);
          const d = vw.every((q) => r.terms.some((m) => past(q, m)));
          if (!o) uit.set(r.id, { score: r.score, terms: new Set(r.terms), velden: new Set(velden), direct: d });
          else { o.score = Math.max(o.score, r.score); r.terms.forEach((t) => o.terms.add(t)); velden.forEach((x) => o.velden.add(x)); o.direct = o.direct || d; }
        }
      }
      return uit;
    }
    // de documenten waarvan de volledige tekst een deel van de vraag bevat: id -> gevonden woorden (D.woorden: per maand een index, pipeline/woorden.js)
    const teksten = (D.woorden || []).map((m) => ({ woorden: m.woorden, ids: m.docs.map(tekstId) }));
    const _plek = new Map();
    function plekken(t) {
      if (_plek.has(t)) return _plek.get(t);
      const uit = new Map();
      for (const { woorden, ids } of teksten) {
        for (const w of t.length >= 6 ? Object.keys(woorden).filter((w) => raakt(t, w)) : Object.hasOwn(woorden, t) ? [t] : []) {
          let nr = 0;
          for (const stap of woorden[w].split(" ")) { nr += parseInt(stap, 36); const id = ids[nr]; if (id) uit.set(id, (uit.get(id) || new Set()).add(w)); }
        }
      }
      _plek.set(t, uit);
      return uit;
    }
    function tekstDeel(deel) {
      const uit = new Map();
      for (const v of varianten(deel)) {
        const maps = v.map(plekken);
        for (const [id] of maps[0]) if (maps.every((m) => m.has(id))) uit.set(id, new Set([...(uit.get(id) || []), ...maps.flatMap((m) => [...m.get(id)])]));
      }
      return uit;
    }
    // stukken die pas voldoen als hun volledige tekst meetelt; een woordgroep tussen aanhalingstekens moet de pagina in de tekst zelf nakijken
    function alleenInTekst(delen, maps, gevonden, past, frasen) {
      if (!teksten.length) return [];
      const perDeel = delen.map((d, i) => {
        const m = tekstDeel(d);
        if (!frasen) for (const [id, o] of maps[i]) if (o.direct) m.set(id, new Set([...(m.get(id) || []), ...o.terms]));
        return m;
      });
      return [...perDeel[0].keys()].filter((id) => !gevonden.has(id) && sleutelVan.has(id) && past(perId.get(id)) && perDeel.every((m) => m.has(id)))
        .map((id) => ({ doc: perId.get(id), sleutel: sleutelVan.get(id), score: 0, termen: new Set(perDeel.flatMap((m) => [...m.get(id)])), inTitel: false, zwak: false }));
    }
    function combineer(maps, modus) {
      const ids = modus === "AND" ? [...maps[0].keys()].filter((id) => maps.every((m) => m.has(id))) : [...new Set(maps.flatMap((m) => [...m.keys()]))];
      return ids.map((id) => {
        let score = 0, n = 0, zwak = false; const terms = new Set(), velden = new Set();
        for (const m of maps) { const o = m.get(id); if (!o) continue; n++; score += o.score; zwak = zwak || !o.direct; o.terms.forEach((t) => terms.add(t)); o.velden.forEach((v) => velden.add(v)); }
        return { id, score: modus === "OR" ? score * n : score, terms: [...terms], velden, zwak };
      }).sort((a, b) => b.score - a.score);
    }

    // het nummer van een Kamerbrief of antwoord: "32813-1608", ook als "Kamerstuk 32813 nr. 1608"
    const perNr = new Map(docs.filter((d) => d.nr).reverse().map((d) => [d.nr.toUpperCase(), d]));
    const exactDoc = (nr) => perId.get("dossier:" + nr) || perNr.get(nr) || (/^\d{5}$/.test(nr) ? docs.find((d) => d.cat === "wetgeving" && d.link === "#wetgeving/" + nr)
      : /^\d{4}Z\d+$/.test(nr) ? perId.get("zaak:" + nr) || docs.find((d) => d.zaak === nr)
      : /^\d{4}D\d+$/.test(nr) ? perId.get("stuk:" + nr) : null);
    // de stukken noemen geen roepnaam: "caroline van der plas" wordt "van der plas"; delen twee leden een achternaam, dan met voorletters ("c.a. jansen")
    const achter = (l) => MRTags.achternaam(l.naam), leden = D.kamerleden || [];
    const opNaam = leden.map((l) => [tokens(l.volledig), tokens(leden.some((x) => x !== l && achter(x) === achter(l)) ? l.naam : achter(l))])
      .concat(((synoniemen && synoniemen.bewindspersonen) || []).map((n) => [tokens(n), tokens(n).slice(tokens(n.split(" ")[0]).length)]));
    function zonderRoepnaam(tk) {
      for (const [vol, kort] of opNaam) {
        const i = tk.findIndex((_, n) => vol.every((t, k) => tk[n + k] === t));
        if (i >= 0) return [...tk.slice(0, i), ...kort, ...tk.slice(i + vol.length)];
      }
      return tk;
    }
    // een achternaam waarvan de stam een gewoon woord is (Kops: kop, en via koop ook koopwoningen) moet er letterlijk staan
    const naamWoorden = new Set(leden.map((l) => tokens(achter(l))).filter((t) => t.length === 1 && stam(t[0]) !== t[0] && freq.has(stam(t[0]))).map((t) => t[0]));
    function zoek(q, opts = {}) {
      // precies een nummer (Kamerstuk van een wetsvoorstel, Kamerbrief, zaak of document): dat item voorop, als "exact" (Enter opent het)
      // ook zoals de Kamer het schrijft: "Kamerstuk 37 052", "32813, nr. 1608"
      const nr = String(q).trim().toUpperCase().replace(/^KAMERSTUK\s+/, "").replace(/^(\d{2}) (\d{3})\b/, "$1$2").replace(/^(\d{5}(?:-[IVXLC]+)?)[ ,]+(?:NR\.? ?)?(\d+|[A-Z]+)$/, "$1-$2"), ex = exactDoc(nr);
      if (ex) q = nr;
      const sector = opts.sector || "alle";
      const frasen = frasenVan(q);
      let tk = zonderRoepnaam(tokens(String(q).replace(/"/g, " ")));
      let typeFilter = null, typeTest = null;
      const zonderStop = tk.filter((t) => !STOP.has(t));
      for (const [woorden, label, test] of SOORTWOORDEN) {
        if (zonderStop.some((t) => woorden.includes(t)) && zonderStop.some((t) => !woorden.includes(t))) {
          typeFilter = label; typeTest = test; tk = tk.filter((t) => !woorden.includes(t)); break;
        }
      }
      // namen: als keuze aangeboden; gekozen (opts.wie) worden ze een filter en geen zoekwoord meer
      const wieOpties = vindWie(tk);
      const alleenNaam = wieOpties.some((w) => w.len === tk.length); // de hele vraag is een naam: dan springt geen stuk eruit
      const wie = opts.wie ? wieOpties.find((w) => w.k === opts.wie) || null : null;
      // niet gekozen: een naam van meer woorden met nog andere zoekwoorden telt niet als zoekwoord ("dieren" uit Partij voor de Dieren
      // vond dierenwelzijn), maar stukken van die persoon of fractie gaan voor (Tobias, 27 nov 2026)
      const naam = !wie && wieOpties.find((w) => w.len > 1 && w.len < tk.length);
      if (wie || naam) { const w = wie || naam; tk = tk.filter((t, i) => i < w.start || i >= w.start + w.len); }
      const letterlijk = [...frasen, ...tk.filter((t) => naamWoorden.has(t))];
      const delen = delenVan(tk, groepen);
      const past = (d) => (sector === "alle" || (d.sectoren || []).includes(sector)) && (!typeTest || typeTest(d)) && (!wie || d.wie.includes(wie.k));
      if (!delen.length) {
        if (!wie) return { resultaten: [], tekst: [], modus: "AND", frasen, typeFilter, wieOpties, leeg: true };
        // alleen een naam: alles van die persoon of fractie
        return { modus: "AND", frasen, typeFilter, wieOpties, wie, tekst: [],
          resultaten: docs.filter(past).map((d) => ({ doc: d, score: 1, termen: new Set(), inTitel: false, zwak: false })) };
      }
      const filter = (r) => {
        const d = perId.get(r.id);
        if (!past(d)) return false;
        if (letterlijk.length) {
          const t = " " + tokens([d.titel, d.kern, d.tekst, d.volledig, d.dossier, d.personen].join(" ")).join(" ") + " ";
          if (!letterlijk.every((f) => t.includes(" " + f + " "))) return false;
        }
        return true;
      };
      let modus = "AND";
      const maps = delen.map((d) => zoekDeel(d, filter));
      let res = combineer(maps, "AND");
      const tekst = letterlijk.length > frasen.length ? [] : alleenInTekst(delen, maps, new Set(res.filter((r) => !r.zwak).map((r) => r.id)), past, frasen.length);
      if (!res.length && !tekst.length && delen.length > 1) { modus = "OR"; res = combineer(maps, "OR"); }
      // een treffer is "zwak" als een woord uit de vraag alleen via tikfoutcorrectie past (kerncentrales -> kolencentrales,
      // energieverkenning -> energierekening); die tonen we alleen als er niets anders is (de vraag bevat dan zelf een tikfout)
      let resultaten = res.map((r) => ({ doc: perId.get(r.id), score: r.score, termen: new Set(r.terms), inTitel: r.velden.has("titel"), zwak: r.zwak }));
      const tikfout = !tekst.length && resultaten.length > 0 && resultaten.every((r) => r.zwak);
      if (!tikfout) resultaten = resultaten.filter((r) => !r.zwak);
      if (naam) resultaten.sort((a, b) => b.doc.wie.includes(naam.k) - a.doc.wie.includes(naam.k));
      // wat precies zo heet gaat voor: "omgevingswet" is eerst de Omgevingswet zelf (Tobias)
      const heet = tokens(q).join(" "), zoHeet = (r) => tokens(r.doc.titel).join(" ") === heet;
      resultaten.sort((a, b) => zoHeet(b) - zoHeet(a));
      if (ex) resultaten = [{ doc: ex, score: Infinity, termen: new Set([nr.toLowerCase()]), inTitel: false, zwak: false, exact: true }, ...resultaten.filter((r) => r.doc !== ex)];
      return { modus, frasen, typeFilter, wieOpties, wie, alleenNaam, resultaten, tekst: ex ? tekst.filter((r) => r.doc !== ex) : tekst, tikfout };
    }

    // bij nul resultaten: "Bedoelde je ...?" (dichtstbijzijnde bekende woorden) en welke losse woorden wel iets opleveren
    function afstand(a, b, max) {
      if (Math.abs(a.length - b.length) > max) return max + 1;
      let vorig = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        const rij = [i]; let min = i;
        for (let k = 1; k <= b.length; k++) {
          rij[k] = Math.min(vorig[k] + 1, rij[k - 1] + 1, vorig[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
          if (rij[k] < min) min = rij[k];
        }
        if (min > max) return max + 1;
        vorig = rij;
      }
      return vorig[b.length];
    }
    // wat de zoekpagina zonder keuze toont: minder dan TEKST_VANAF gewone treffers, dan ook die in de volledige tekst
    const aantal = (q) => { const { resultaten: r, tekst: t } = zoek(q); return r.length < TEKST_VANAF ? r.length + t.length : r.length; };
    function suggesties(q) {
      const tk = tokens(String(q).replace(/"/g, " ")).filter((t) => !STOP.has(t));
      const uit = [];
      let veranderd = false;
      const nieuw = tk.map((t) => {
        if (/\d/.test(t) || ms.search(t, { fuzzy: false }).length) return t;
        const max = t.length >= 8 ? 3 : 2;
        let best = null;
        for (const [w, f] of freq) {
          if (w.length < 3 || /\d/.test(w)) continue;
          const d = afstand(t, w, max);
          if (d <= max && (!best || d < best.d || (d === best.d && f > best.f))) best = { w, d, f };
        }
        if (best) { veranderd = true; return best.w; }
        return t;
      });
      if (veranderd) { const vq = nieuw.join(" "); const n = aantal(vq); if (n) uit.push({ q: vq, n, soort: "spelling" }); }
      if (tk.length > 1) for (const t of tk) { const n = aantal(t); if (n && !uit.some((u) => u.q === t)) uit.push({ q: t, n, soort: "woord" }); }
      return uit;
    }

    // tekstfragment rond de eerste treffer (uit kern, tekst, de volledige tekst of personen)
    function fragment(doc, termen, esc, lengte = 220) {
      for (const veld of ["kern", "tekst", "volledig", "personen"]) {
        const t = String(doc[veld] || "");
        for (const m of t.matchAll(/[\p{L}\p{N}]+/gu)) {
          const w = term(norm(m[0]).replace(/[^a-z0-9]/g, ""));
          if (w && termen.has(w)) {
            let a = Math.max(0, m.index - 70), b = Math.min(t.length, a + lengte);
            if (a > 0) a = t.indexOf(" ", a) + 1 || a;
            if (b < t.length) b = t.lastIndexOf(" ", b) > a ? t.lastIndexOf(" ", b) : b;
            return (a > 0 ? "… " : "") + markeer(t.slice(a, b), termen, esc) + (b < t.length ? " …" : "");
          }
        }
      }
      const k = String(doc.kern || "");
      return k ? esc(k.length > lengte ? k.slice(0, lengte).replace(/\s+\S*$/, "") + " …" : k) : "";
    }

    return { zoek, markeer, fragment, suggesties, docs, aantal: docs.length, wieInfo: (k) => wieMap.get(k) };
  }

  // de Kamerleden bij een zoekvraag: de hele naam (met roepnaam of voorletters) ergens in de vraag, of alleen de achternaam (met of zonder tussenvoegsel)
  // als dat de hele vraag is ("vos" in "de vos en de wolf" is geen Kamerlid). Zittende leden voorop
  function ledenBij(q, leden) {
    const plat = (s) => tokens(s).join(" "), heel = plat(q);
    if (!heel) return [];
    return (leden || []).filter((l) => [l.volledig, l.naam].some((n) => ` ${heel} `.includes(` ${plat(n)} `)) || [MRTags.achternaam(l.naam), l.sorteer].some((n) => plat(n) === heel))
      .sort((a, b) => b.nu - a.nu);
  }

  // de onderwerpen bij een zoekvraag, voor de suggesties: op naam (precies zo, een heel woord, het begin van een woord), anders zoals een titel zijn onderwerp krijgt ("pfas": Chemische stoffen)
  function onderwerpenBij(q, T) {
    const tk = tokens(q).filter((t) => !STOP.has(t));
    if (!T || tk.join("").length < 3) return [];
    const plek = (t) => { const l = tokens(t.label); return l.join(" ") === tokens(q).join(" ") ? 0 : tk.every((w) => l.includes(w)) ? 1 : tk.every((w) => l.some((x) => x.startsWith(w))) ? 2 : 3; };
    const opNaam = [...T.lijst, ...MRTags.THEMAS].filter((t) => plek(t) < 3).sort((a, b) => plek(a) - plek(b));
    const uit = new Map([...opNaam, ...T.voor(q, []).map((s) => T.lijst.find((t) => t.slug === s))].map((t) => [t.label, t]));
    return [...uit.values()].slice(0, 2);
  }

  // de beste treffers boven de lijst op datum (Tobias): de eerste drie, zoals ze uit zoek() komen; niet bij weinig treffers of als de hele vraag een naam is
  const beste = (uit, lijst) => (lijst.length > 5 && !uit.alleenNaam ? lijst.slice(0, 3) : []);

  return { TEKST_VANAF, beste, onderwerpenBij, ledenBij, maak, stam, tokens, norm, stammen, lezer, markeer };
});
