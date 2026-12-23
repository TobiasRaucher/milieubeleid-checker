/* Welke teksten welke geldende wet noemen, met de zin zelf: node pipeline/wetteksten.js (na fetch_tk.py)
   Een bestand per wet in data/tk/wetteksten/<id>.json: [{ soort, id, titel?, zinnen: [[zin, spreker?, fractie?, versie?], ...] }]; soort "zaak" (nummer), "ontwerp"
   (een wetsvoorstel in voorbereiding), "stuk" (id) of "debat" (activiteitnummer), titel: true als de titel de wet noemt. De site laadt een bestand pas op de pagina van die wet (#wetgeving/wetten/<id>). */
const fs = require("fs"), path = require("path");
const { wetZoeker, isInbreng } = require("../assets/regels.js");
const { korteTitel } = require("../assets/tags.js");
const DATA = path.join(__dirname, "..", "data"), TK = path.join(DATA, "tk"), UIT = path.join(TK, "wetteksten");
const lees = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const MAX = 320; // tekens: een langere zin wordt rond de naam afgekapt

// zinnen van een alinea; niet na een afkorting ("art. 2", "nr. 3", "d.d. 4 mei") of een voorletter
const zinnen = (t) => t.replace(/\s+/g, " ").trim().split(/(?<=[.!?…]["”’')]?)(?<!\b(?:art|artt|nr|nrs|blz|bijv|resp|jo|dhr|mw|mr|dr|ir|drs|prof|incl|excl|ca|vgl|lid|d\.d|o\.a|m\.b\.t|i\.v\.m|t\.a\.v|[A-Z])\.) (?=["“‘'(]?[A-Z0-9])/);
const kort = (z, van, tot) => {
  if (z.length <= MAX) return z;
  let a = Math.max(0, van - Math.floor((MAX - (tot - van)) / 2)), b = Math.min(z.length, a + MAX);
  a = Math.max(0, Math.min(a, b - MAX));
  if (a) a = z.indexOf(" ", a) + 1;
  if (b < z.length) b = z.lastIndexOf(" ", b);
  return `${a ? "… " : ""}${z.slice(a, b)}${b < z.length ? " …" : ""}`;
};
// alineas: [[tekst, ...wie], ...] -> Map(wet -> [[zin, ...wie], ...]), elke zin één keer per wet
function genoemd(alineas, zoek) {
  const uit = new Map();
  for (const [t, ...wie] of alineas) {
    if (!zoek(t).length) continue;
    for (const z of zinnen(t)) {
      const gehad = new Set();
      for (const [van, tot, id] of zoek(z)) if (!gehad.has(id)) { gehad.add(id); (uit.get(id) || uit.set(id, []).get(id)).push([kort(z, van, tot), ...wie]); }
    }
  }
  return uit;
}
module.exports = { genoemd, zinnen };

if (require.main === module) {
  const wetten = lees(path.join(DATA, "kerndocumenten.json")).documenten.filter((d) => d.groep === "wet"), zoek = wetZoeker(wetten);
  const teksten = lees(path.join(TK, "teksten.json")), per = new Map(wetten.map((d) => [d.id, []]));
  const vol = (id) => { const p = path.join(TK, "volledig", id + ".json"); return fs.existsSync(p) ? lees(p) : {}; };
  const voeg = (soort, id, titel, alineas) => {
    const g = genoemd(alineas, zoek), t = new Set(zoek(titel || "").map((x) => x[2]));
    for (const w of new Set([...t, ...g.keys()])) per.get(w).push({ soort, id, ...(t.has(w) && { titel: true }), zinnen: g.get(w) || [] });
  };
  const blokken = (v) => (v?.blokken || []).map((b) => [b[1]]);
  for (const z of lees(path.join(TK, "zaken.json"))) if (z.uitslag !== "vervangen") voeg("zaak", z.nummer, /wetgeving/i.test(z.soort) ? `${z.titel} ${z.citeertitel || ""}` : korteTitel(z), blokken(teksten[z.nummer]));
  for (const x of lees(path.join(TK, "kalender.json"))) if (!x.kamerstuk && x.soort === "Wet") voeg("ontwerp", x.id, `${x.titel} ${x.opschrift || ""}`, []);
  for (const x of lees(path.join(TK, "stukken.json"))) voeg("stuk", x.id, x.onderwerp || x.titel, blokken(vol(x.id)));
  for (const a of lees(path.join(TK, "activiteiten.json"))) if (a.Status === "Uitgevoerd" && !isInbreng(a)) {
    const v = vol(a.Nummer);
    voeg("debat", a.Nummer, a.Onderwerp, (v.beurten || []).flatMap(([a, b, c, t]) => t.map((x) => [x, a, b, c])));
  }
  fs.rmSync(UIT, { recursive: true, force: true });
  fs.mkdirSync(UIT, { recursive: true });
  for (const [id, l] of per) fs.writeFileSync(path.join(UIT, id + ".json"), `[\n${l.map((x) => JSON.stringify(x)).join(",\n")}\n]\n`);
  console.log(`wetteksten: ${[...per.values()].flat().length} vermeldingen, ${[...per.values()].filter((l) => l.length).length} van ${per.size} wetten`);
}
