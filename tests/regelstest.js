#!/usr/bin/env node
/* Test van assets/regels.js (fase van een wetsvoorstel, moties bij vergaderingen) en de gedeelde helpers in assets/themas.js.
   Draait met kale node: node tests/regelstest.js */
"use strict";
const fs = require("fs"), path = require("path");
const T = require("../assets/themas.js"), R = require("../assets/regels.js");
let fout = 0;
const is = (a, b, wat) => { if (JSON.stringify(a) !== JSON.stringify(b)) { fout++; console.log(`FOUT ${wat}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); } };

// helpers
is(T.korteTitel({ onderwerp: "Motie van het lid Bontenbal over over de warmtewet " }), "de warmtewet", "korteTitel");
is(T.korteTitel({ onderwerp: "Wijziging van de Energiewet" }), "Wijziging van de Energiewet", "korteTitel wet");
is(T.kamerstuk({ nummer: 21501, toevoeging: "33" }), "21501-33", "kamerstuk");
is(["GroenLinks-PvdA", "gl-pvda", "Lid Omtzigt", "PVV (fractie)"].map(T.fractie), ["PRO", "PRO", "Omtzigt", "PVV"], "fractie");

// fase van een wetsvoorstel
const wet = (x) => ({ nummer: "W1", soort: "Wetgeving", dossiers: [{ nummer: 36000 }], besluiten: [], ...x });
const debat = { Nummer: "A1", Soort: "Plenair debat", Status: "Uitgevoerd", Datum: "2026-11-10T10:00:00+01:00", Onderwerp: "Wijziging (36 000)" };
const fase = (z, data = {}) => R.maak({ zaken: [z], activiteiten: [], wetstukken: {}, stemmingen: {}, ...data }).wetFase(z);
is(fase(wet({})), 0, "voorbereiding");
is(fase(wet({}), { activiteiten: [debat] }), 1, "debat");
is(fase(wet({}), { stemmingen: { W1: "2026-11-17" } }), 2, "stemming");
is(fase(wet({ uitslag: "aangenomen" })), 3, "Eerste Kamer");
is(fase(wet({ uitslag: "aangenomen" }), { wetstukken: { 36000: [{ kamer: "Staatsblad" }] } }), 4, "Staatsblad");
is(fase(wet({ uitslag: "verworpen" })), 4, "verworpen");

// motie hoort bij de enige plenaire vergadering met haar dossier op de dag van indienen of de dag ervoor
const motie = { nummer: "M1", soort: "Motie", gestartOp: "2026-11-11", dossiers: [{ nummer: 36000 }] };
const koppel = (acts) => R.maak({ zaken: [motie], activiteiten: acts, stemmingen: {} }).motieKoppeling().actVanMotie.get("M1")?.Nummer || null;
is(koppel([debat]), "A1", "motie gekoppeld");
is(koppel([debat, { ...debat, Nummer: "A2" }]), null, "twijfel: twee vergaderingen");
is(koppel([{ ...debat, Datum: "2026-11-08T10:00:00+01:00" }]), null, "te vroeg");

// echte data: elke status bestaat
const lees = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", p), "utf8"));
const data = { zaken: lees("data/tk/zaken.json"), activiteiten: lees("data/tk/activiteiten.json"), wetstukken: lees("data/tk/wetstukken.json"), ...R.stemTabellen(lees("data/tk/stemmingen.json")) };
const M = R.maak(data), toegestaan = new Set([...R.WET_FASEN.slice(0, 3).map((f) => f.toLowerCase()), "Eerste Kamer", ...R.AFGEDAAN]);
const wetten = data.zaken.filter((z) => /wetgeving/i.test(z.soort));
for (const z of wetten) if (!toegestaan.has(M.wetStatus(z))) { fout++; console.log(`FOUT status ${z.nummer}: ${M.wetStatus(z)}`); }

console.log(fout ? `regelstest: ${fout} fout(en)` : `regelstest: goed (${wetten.length} wetsvoorstellen)`);
process.exit(fout ? 1 : 0);
