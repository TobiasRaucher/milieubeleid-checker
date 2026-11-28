/* MilieuRadar: regels over het werk van de Kamer (fase van een wetsvoorstel, moties bij vergaderingen, samenvatting bij een
   vergadering). Geen DOM: dezelfde code draait in de browser (window.MRRegels) en in node (tests/regelstest.js).
   maak(data) krijgt de geladen data (zoals S.data in app.js) en geeft functies terug die hun uitkomst onthouden. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./themas.js"));
  else root.MRRegels = factory(root.MRThemas);
})(typeof self !== "undefined" ? self : this, function (MRThemas) {
  "use strict";
  const { dagNL } = MRThemas;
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

    return { wetStb, wetActiviteiten, wetFase, wetStatus, motieKoppeling, samenvattingVan };
  }

  return { maak, stemTabellen, kamerstukkenVan, plusDagen, WET_FASEN, AFGEDAAN };
});
