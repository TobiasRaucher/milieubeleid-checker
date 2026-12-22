/* De woorden van de volledige teksten in data/tk/volledig/, voor de zoekfunctie: node pipeline/woorden.js
   Een bestand per maand in data/tk/woorden/ (JJJJ-MM.json): { docs: [sleutel, ...], woorden: { stam: "plekken in docs" } }, de plekken als verschil met de
   vorige, in 36-tallig stelsel. Per maand, zodat een run alleen de maand met nieuwe teksten verandert. De site laadt ze bij de eerste zoekopdracht. */
const fs = require("fs"), path = require("path");
const { stammen } = require("../assets/zoek.js");
const TK = path.join(__dirname, "..", "data", "tk"), UIT = path.join(TK, "woorden");
const lees = (p) => JSON.parse(fs.readFileSync(p, "utf8"));

function index(teksten) { // [[sleutel, tekst], ...]
  const woorden = new Map();
  teksten.forEach(([, tekst], i) => { for (const w of stammen(tekst)) if (w.length > 1) (woorden.get(w) || woorden.set(w, []).get(w)).push(i); });
  const regels = [...woorden].sort(([a], [b]) => (a < b ? -1 : 1)).map(([w, nrs]) => `${JSON.stringify(w)}:"${nrs.map((n, i) => (n - (nrs[i - 1] ?? 0)).toString(36)).join(" ")}"`);
  return `{"docs":${JSON.stringify(teksten.map(([s]) => s))},"woorden":{\n${regels.join(",\n")}\n}}\n`;
}
module.exports = { index };

if (require.main === module) {
  const maand = new Map([...lees(path.join(TK, "stukken.json")).map((x) => [x.id, x.datum]), ...lees(path.join(TK, "activiteiten.json")).map((a) => [a.Nummer, a.Datum])]
    .filter(([, d]) => d).map(([s, d]) => [s, d.slice(0, 7)]));
  const per = new Map();
  for (const f of fs.readdirSync(path.join(TK, "volledig")).sort()) {
    const s = f.slice(0, -5);
    if (maand.has(s)) (per.get(maand.get(s)) || per.set(maand.get(s), []).get(maand.get(s))).push(s);
  }
  fs.mkdirSync(UIT, { recursive: true });
  for (const [m, sleutels] of per) {
    const pad = path.join(UIT, m + ".json"), oud = fs.existsSync(pad) ? lees(pad).docs : [];
    // wat er al stond houdt zijn plek, zodat git alleen de verschillen bewaart
    const nu = new Set(sleutels), docs = [...oud.filter((s) => nu.has(s)), ...sleutels.filter((s) => !oud.includes(s))];
    fs.writeFileSync(pad, index(docs.map((s) => {
      const v = lees(path.join(TK, "volledig", s + ".json"));
      return [s, v.beurten ? v.beurten.map((b) => b[3].join(" ")).join(" ") : v.blokken.map((b) => b[1]).join(" ")];
    })));
  }
  for (const f of fs.readdirSync(UIT)) if (!per.has(f.slice(0, -5))) fs.unlinkSync(path.join(UIT, f));
  console.log(`woorden: ${[...per.values()].flat().length} teksten in ${per.size} maanden`);
}
