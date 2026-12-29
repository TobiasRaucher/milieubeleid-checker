/* Testset voor de zoekfunctie: draai met `node tests/zoektest.js`.
   Elke regel: zoekvraag, en een stukje titel dat in de top-N moet staan. Voeg een regel toe zodra een zoekopdracht
   een verkeerd resultaat gaf; zo merken we het als een latere wijziging iets breekt. */
const fs = require("fs"), path = require("path");
const Z = require("../assets/zoek.js");
const T = require("../assets/tags.js");
const lees = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", p), "utf8"));
const D = {
  debatten: lees("data/debatten.json").debatten, zaken: lees("data/tk/zaken.json"),
  stukken: lees("data/tk/stukken.json"), verzoeken: lees("data/tk/verzoeken.json"), activiteiten: lees("data/tk/activiteiten.json"), agenda: lees("data/agenda.json").items, toezeggingen: lees("data/tk/toezeggingen.json"),
  achtergrond: lees("data/achtergrond.json"), begrotingen: lees("data/tk/begrotingen.json"), rapporten: lees("data/rapporten.json"), kalender: lees("data/tk/kalender.json"), woo: lees("data/tk/woo.json"), positionpapers: lees("data/tk/positionpapers.json"), petities: lees("data/tk/petities.json"), amvbs: lees("data/tk/amvbs.json"), kamerleden: lees("data/tk/kamerleden.json"), europa: lees("data/tk/europa.json"), teksten: lees("data/tk/teksten.json"),
  T: T.maak(lees("data/tags.json")),
  woorden: fs.readdirSync(path.join(__dirname, "../data/tk/woorden")).map((f) => lees("data/tk/woorden/" + f)),
};
const z = Z.maak(D, lees("data/zoeksynoniemen.json"));

// Kamerleden: hele naam, voorletters of alleen de achternaam; nooit een losse achternaam in een langere vraag
{
  const leden = lees("data/tk/kamerleden.json"), wie = (q) => Z.ledenBij(q, leden).map((l) => l.volledig);
  const goed = [["Caroline van der Plas", ["Caroline van der Plas"]], ["C.A.M. van der Plas stikstof", ["Caroline van der Plas"]], ["plas", ["Caroline van der Plas"]], ["ines kostic", ["Ines Kostić"]], ["plas dras in de polder", []], ["", []]];
  for (const [q, verwacht] of goed) if (JSON.stringify(wie(q)) !== JSON.stringify(verwacht)) { console.log(`FOUT Kamerlid zoeken "${q}": ${wie(q)}`); process.exitCode = 1; }
  // de roepnaam staat niet in de stukken, maar mag in de vraag
  const n = (q) => z.zoek(q).resultaten.length;
  for (const [q, zelfde] of [["Ines Kostić stikstof", "kostic stikstof"], ["Chris Jansen", "C.A. Jansen"]]) if (!n(q) || n(q) !== n(zelfde)) { console.log(`FOUT "${q}" vindt ${n(q)} stukken, "${zelfde}" ${n(zelfde)}`); process.exitCode = 1; }
}

const TESTS = [
  // [zoekvraag, verwachte titel (deel, kleine letters), top-N]
  ["bonaire", "klimaatzaak bonaire", 2],
  // achtergronddocumenten
  ["kev", "klimaat- en energieverkenning", 3],
  // EU-wetgeving: op naam, afkorting, andere naam en nummer
  ["nitraatrichtlijn", "nitraatrichtlijn", 3],
  ["red iii", "richtlijn hernieuwbare energie", 20], // ruimer sinds 26 dec 2026: steeds meer brieven met RED III in de titel staan terecht hoger
  ["ets2", "ets2", 5],
  ["verpakkingenverordening", "verpakkingenverordening", 2],
  ["just transition fund", "fonds voor een rechtvaardige transitie", 3],
  ["2024/1799", "richtlijn recht op reparatie", 3],
  // rapporten (bijlagen bij Kamerbrieven, data/rapporten.json)
  ["ibo woningvoorraad", "eindrapport ibo energietransitie", 3],
  ["rli zorg voor water", "zorg voor water", 3],
  ["rapport milieudelicten", "strafrechtelijke sancties", 3],
  ["miljoenennota", "miljoenennota", 2],
  ["coalitieakkoord", "coalitieakkoord", 3],
  ["begroting landbouw", "begroting landbouw", 3],
  ["klimaat- en energiefonds", "klimaat- en energiefonds", 3],
  ["belastingplan 2027", "belastingplan 2027", 2],
  ["klimaatwet bonaire", "bonaire", 2],
  ["krw", "kaderrichtlijn water", 5],
  ["kaderrichtlijn water", "kaderrichtlijn water", 3],
  ["netcongestie", "netcongestie", 2],
  ["kernenergie", "kernenergie", 3],
  ["woo tata steel", "tata steel", 3],
  ["kerncentrale borssele", "borssele", 3],
  ["groen gas", "bijmengverplichting groen gas", 3],
  ["bijmengverplichting", "bijmengverplichting groen gas", 3],
  ["stikstof", "stikstof", 3],
  ["stiksof", "stikstof", 3],
  ["debatten water", "water", 5],
  ["drinkwater pfas", "water", 2],
  ["voortgang klimaatbeleid", "voortgang klimaatbeleid", 2],
  ["energieën", "energie", 10],
  ["co₂-opslag", "co2-opslag", 3],
  ["36169", "klimaatwet", 2],
  // vergadernummer van een samengevat debat (Tobias, 26 nov 2026)
  ["2026A06066", "ets-herziening", 1],
  // de technische briefing "Natura 2000-gebied Hollandse kust" is op 17 nov 2026 geannuleerd (en dus niet meer in de index)
  ["vogelrichtlijn hollandse kust", "hollandse kust", 3],
  // alleen in de tekst van de motie: "Natura 2000" staat niet in het onderwerp
  ["natura 2000 hollandse kust", "hollandse kust", 3],
  ["\"groen gas\"", "groen gas", 3],
  ["van oosterhout", "van oosterhout", 5],
  // samengestelde woorden
  ["depositie", "stikstofdepositie", 5],
  ["wet klimaat", "klimaatwet", 3],
  // partijnamen
  ["partij voor de dieren natuur", "natuur", 5],
  // commissieverzoeken (in de tabel Kamervragen)
  ["pan nederland natuurherstelverordening", "pan nederland", 3],
  ["greenpeace vonnis klimaatzaak bonaire", "vonnis klimaatzaak bonaire", 3],
  // inbreng van buiten: op organisatie, gesprek en titel
  ["vleesnl", "position paper vleesnl", 1],
  ["albert heijn biologische landbouw", "position paper albert heijn", 1],
  ["petitie verzorgingsplaatsen familiebedrijven", "verzorgingsplaatsen voor familiebedrijven", 1],
  // vastgestelde AMvB's: op naam en Staatsbladnummer
  ["amvb energiebesluit", "energiemarkten en energiesystemen (energiebesluit)", 5],
  ["stb 2025 347", "energiemarkten en energiesystemen (energiebesluit)", 1],
  // Financiën (sector financien, 24 nov 2026)
  ["ekv", "exportkrediet", 3],
  ["csrd", "duurzaamheidsrapportering", 5],
  // thema's
  ["adaptatie", "water", 16], // ruimer sinds 24 nov en 16 dec 2026: nieuwe stukken over adaptatie zelf staan terecht hoger
];
// soortwoorden: alle resultaten moeten van die soort zijn
const SOORT_TESTS = [
  ["motie stikstof", (d) => d.soort === "Motie"],
  ["commissieverzoek schiphol", (d) => d.soort === "Commissievraag" && d.verzoek],
  ["kamerbrief netcongestie", (d) => d.soort === "Kamerbrief" || d.soort === "Kamerbrief, Eerste Kamer"],
  ["commissiedebat water", (d) => /^Commissiedebat/.test(d.soort)],
  ["toezegging drinkwater", (d) => d.soort === "Toezegging"],
  ["kamervragen wolf", (d) => d.soort === "Kamervraag"],
  ["position papers kaderrichtlijn water", (d) => d.soort === "Position paper" && d.link.startsWith("#positionpapers?open=")],
  ["petities luchtvaart", (d) => d.soort === "Petitie" && d.link.startsWith("#petities?open=")],
  ["antwoorden wolf", (d) => d.soort === "Kamervraag" && d.antwoord],
];
let fout = 0;
for (const [q, verwacht, n] of TESTS) {
  const top = z.zoek(q).resultaten.slice(0, n).map((r) => (r.doc.titel || "").toLowerCase());
  const ok = top.some((t) => t.includes(verwacht));
  if (!ok) fout++;
  console.log(`${ok ? "ok  " : "FOUT"} ${q.padEnd(28)} verwacht "${verwacht}" in top ${n}${ok ? "" : "\n       kreeg: " + top.join(" | ")}`);
}
for (const [q, test] of SOORT_TESTS) {
  const res = z.zoek(q).resultaten;
  const ok = res.length > 0 && res.every((r) => test(r.doc));
  if (!ok) fout++;
  console.log(`${ok ? "ok  " : "FOUT"} ${q.padEnd(28)} alleen de juiste soort (${res.length} resultaten)`);
}
// partij-alias: "groenlinks" moet ook PRO vinden
{
  const res = z.zoek("groenlinks").resultaten;
  const ok = res.some((r) => /\bPRO\b/.test(r.doc.personen || ""));
  if (!ok) fout++;
  console.log(`${ok ? "ok  " : "FOUT"} ${"groenlinks".padEnd(28)} vindt ook PRO`);
}
// tikfoutcorrectie alleen als er niets anders is: "kernenergie" mag geen kolencentrales opleveren
{
  const res = z.zoek("kernenergie").resultaten;
  const ok = res.length > 0 && res.every((r) => !r.zwak) && !res.some((r) => [...r.termen].every((t) => t.startsWith("kolencentral")));
  if (!ok) fout++;
  console.log(`${ok ? "ok  " : "FOUT"} ${"kernenergie".padEnd(28)} geen treffers alleen via tikfoutcorrectie`);
}
// namen en fracties in de zoekvraag worden een keuze "Alleen ..."; GroenLinks telt als PRO
// een zoekresultaat heeft dezelfde onderwerpen als de site (MRTags.tagsVoor)
const TH = T.tagsVoor(D.T, D);
const getagd = D.zaken.find((x) => TH.zaak(x).length);
// documentsoorten: één lijst (tags.js); daarbuiten alleen vergaderingen, eigen mijlpalen en toezeggingen
const SOORTEN = ["Wetsvoorstel", "AMvB", "Regeling", "Amendement", "Motie", "Kabinetsplan", "Begroting", "Kamerbrief", "Kamervraag", "Commissievraag", "Rapport", "Wet", "Rechtspraak", "EU-wetgeving", "Schriftelijk overleg", "Dossier", "Woo-besluit", "Position paper", "Petitie"];
const { index } = require("../pipeline/woorden.js");
// een klein stel volledige teksten, los van de echte data
const klein = Z.maak({ stukken: [["A1", "Vragen over de haven"], ["A2", "Vragen over het Waddengebied"], ["A3", "Vragen over natuur"]].map(([id, onderwerp]) => ({ id, soort: "Antwoord schriftelijke vragen", zaak: id, onderwerp, datum: "2026-10-01" })),
  woorden: [JSON.parse(index([["A1", "De stikstofdepositie van garnalenkotters."], ["weg", "garnalenkotters"], ["A2", "Een kotter vangt garnalen. Kaderrichtlijn Water."]])), JSON.parse(index([["A3", "Niets over kotters, wel over waterkwaliteit."]]))] }, { groepen: [["KRW", "Kaderrichtlijn Water"]] });
const inTekst = (q) => klein.zoek(q).tekst.map((r) => r.sleutel).sort().join();
const extra = [
  ["volledige tekst: woord, meervoud, eind van een samenstelling, synoniem", () => inTekst("kotters") === "A1,A2,A3" && inTekst("garnalenkotter") === "A1" && inTekst("depositie") === "A1" && inTekst("krw") === "A2"],
  ["volledige tekst: een kort woord vindt geen langere woorden, een tikfout niets", () => inTekst("water") === "A2" && inTekst("garnalnkotters") === ""],
  ["volledige tekst: het ene woord in de titel, het andere in de tekst; wat al gevonden is staat er niet dubbel", () => inTekst("haven depositie") === "A1" && inTekst("haven") === ""],
  ["zoeken binnen een tekst: alle woorden, een deel, een woordgroep", () => { const l = (q, t) => { const r = Z.lezer(q, { groepen: [] })(t); return [r.alles, r.termen.size, r.frase].join(); }; return l("groen gas", "Gas dat groen is") === "true,2,true" && l("groen gas", "alleen gas") === "false,1,true" && l('"groen gas"', "Gas dat groen is") === "false,2,false"; }],
  ["echte volledige teksten doorzoekbaar", () => z.zoek("netbeheerders").tekst.length > 50],
  ["documentsoorten volgens de lijst", () => z.docs.filter((d) => !["agenda", "debatten", "toezeggingen"].includes(d.cat)).every((d) => SOORTEN.includes(d.soort.replace(/, Eerste Kamer$/, "")))],
  ["EU-wet opent op de site; omnibus en COM-nummer vinden de wet die wordt herzien", () => { const eu = (v) => z.zoek(v).resultaten.filter((r) => r.doc.soort === "EU-wetgeving"); return eu("kaderrichtlijn water")[0]?.doc.link === "#eu-wetgeving?open=eu-krw" && eu("omnibus").length > 3 && eu("COM(2025) 986").length > 0; }],
  ["zoekresultaat heeft dezelfde onderwerpen als de site", () => { const r = z.zoek(getagd.nummer).resultaten.find((x) => x.doc.id === "zaak:" + getagd.nummer); return r && r.doc.tags.join() === TH.zaak(getagd).join(); }],
  ["Eerste Kamer-brief onder Kamerbrieven", () => { const x = D.stukken.find((s) => s.kamer); return z.zoek("kamerbrief " + x.id).resultaten.some((r) => r.doc.id === "stuk:" + x.id && r.doc.menu === "kamerbrieven"); }],
  ["pvv stikstof herkent PVV", () => z.zoek("pvv stikstof").wieOpties[0]?.k === "f:pvv"],
  ["groenlinks herkent PRO", () => z.zoek("groenlinks wind").wieOpties.some((w) => w.k === "f:pro")],
  ["van oosterhout herkend", () => z.zoek("van oosterhout kernenergie").wieOpties.some((w) => w.k === "p:van oosterhout")],
  ["oosterhout zonder tussenvoegsel", () => z.zoek("oosterhout").wieOpties.some((w) => w.k === "p:van oosterhout")],
  ["Alleen PVV filtert", () => { const r = z.zoek("pvv stikstof", { wie: "f:pvv" }).resultaten; return r.length > 0 && r.every((x) => x.doc.wie.includes("f:pvv")); }],
  ["alleen een naam: alles van die fractie", () => z.zoek("pvv", { wie: "f:pvv" }).resultaten.length > 20],
  // "Bedoelde je ...?"
  ["kernenrgie -> kernenergie", () => z.suggesties("kernenrgie zeehondjes").some((x) => x.soort === "spelling" && x.q.startsWith("kernenergie"))],
  ["woorden los als niets samen", () => z.suggesties("stikstof xqzwv").length === 0 || z.suggesties("stikstof xqzwv").some((x) => x.q === "stikstof")],
  ["energieverkenning geen energierekening", () => { const r = z.zoek("klimaat- en energieverkenning").resultaten; return r.length > 0 && !r.some((x) => /energierekening/i.test(x.doc.titel)); }],
  ["tikfout in één woord blijft werken", () => z.zoek("stiksof water").resultaten.length > 0],
  // synoniemen tellen één keer: een stuk met kernenergie in de titel staat in de top 10
  // een exact nummer zet zijn item voorop: Kamerstuk van een wetsvoorstel, zaak, document
  ["ontwerp uit de Wetgevingskalender", () => D.kalender.filter((x) => x.kalender).slice(0, 5).every((x) => z.zoek(x.id).resultaten[0]?.doc.link === `#${require("../assets/regels.js").ontwerpTab(x, T.dagNL(new Date()))}/${x.id}`)],
  ["Kamerstuk 37052 -> wetsvoorstel", () => { const r = z.zoek("37052").resultaten[0]; return r?.exact && r.doc.link === "#wetgeving/37052"; }],
  ["\"Kamerstuk 37 052\" zoals de Kamer het schrijft", () => { const r = z.zoek("Kamerstuk 37 052").resultaten[0]; return r?.exact && r.doc.link === "#wetgeving/37052"; }],
  ["Kamerstuk 33576 -> dossier", () => { const r = z.zoek("33576").resultaten[0]; return r?.exact && r.doc.link === "#dossiers/33576"; }],
  ["21501-08 -> dossier", () => { const r = z.zoek("21501-08").resultaten[0]; return r?.exact && r.doc.titel === "Milieuraad"; }],
  ["dossier natuurbeleid: alleen dossiers", () => { const r = z.zoek("dossier natuurbeleid").resultaten; return r.length > 0 && r.every((x) => x.doc.soort === "Dossier"); }],
  ["32813-1608, ook met \"Kamerstuk\" en \"nr.\": die brief", () => { const x = D.stukken.find((s) => /^\d{5}-\d+$/.test(s.kamerstuk || "")), [a, b] = x.kamerstuk.split("-"); return [x.kamerstuk, `${a} nr. ${b}`, `Kamerstuk ${a} nr ${b}`].every((q) => { const r = z.zoek(q).resultaten[0]; return r?.exact && r.doc.id === "stuk:" + x.id; }); }],
  ["precies de titel van een wet: die wet voorop", () => ["klimaatwet", "omgevingswet", "warmtewet"].every((q) => z.zoek(q).resultaten[0].doc.titel.toLowerCase() === q)],
  ["\"debat\" vindt ook geplande vergaderingen", () => z.zoek("debat stikstof").resultaten.some((r) => /^act:/.test(r.doc.id))],
  ["roepnaam van een bewindspersoon telt niet als zoekwoord", () => { const n = (q) => z.zoek(q).resultaten.length; return n("Sophie Hermans") > 0 && n("Sophie Hermans") === n("Hermans"); }],
  ["Kops vindt geen kop", () => z.zoek("kops").resultaten.every((r) => /kops/i.test(JSON.stringify(r.doc)))],
  ["windmolens = windturbines", () => { const n = (q) => z.zoek(q).resultaten.length; return n("windmolens") > 0 && n("windmolens") === n("windturbines"); }],
  ["beste treffers: drie, niet bij een naam", () => { const b = (q) => { const r = z.zoek(q); return Z.beste(r, r.resultaten).length; }; return b("klimaatwet") === 3 && b("kops") === 0 && Z.beste({}, [1, 2, 3, 4, 5]).length === 0; }],
  ["onderwerpen bij een zoekvraag", () => [["pfas", "Chemische stoffen"], ["windmolens", "Wind en zon"], ["stikstof", "Stikstof"], ["kops", undefined], ["de", undefined]].every(([q, l]) => Z.onderwerpenBij(q, D.T)[0]?.label === l)],
  ["zaaknummer -> die motie", () => { const m = D.zaken.find((x) => x.soort === "Motie"); const r = z.zoek(m.nummer.toLowerCase()).resultaten[0]; return r?.exact && r.doc.id === "zaak:" + m.nummer; }],
  ["documentnummer -> dat stuk", () => { const x = D.stukken.find((s) => !s.kamer); const r = z.zoek(x.id).resultaten[0]; return r?.exact && r.doc.id === "stuk:" + x.id; }],
  ["kernenergie: titeltreffers bovenaan", () => z.zoek("kernenergie").resultaten.slice(0, 10).filter((r) => r.inTitel).length >= 8],
];
for (const [naam, f] of extra) {
  const ok = !!f();
  if (!ok) fout++;
  console.log(`${ok ? "ok  " : "FOUT"} ${naam}`);
}
const totaal = TESTS.length + SOORT_TESTS.length + 2 + extra.length;
console.log(`\n${totaal - fout}/${totaal} geslaagd (${z.aantal} documenten in de index)`);
process.exit(fout || process.exitCode ? 1 : 0);
