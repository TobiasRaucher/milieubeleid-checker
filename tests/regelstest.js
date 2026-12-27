#!/usr/bin/env node
/* Test van assets/regels.js (fase van een wetsvoorstel, moties bij vergaderingen) en de gedeelde helpers in assets/tags.js.
   Draait met kale node: node tests/regelstest.js */
"use strict";
const fs = require("fs"), path = require("path");
const T = require("../assets/tags.js"), R = require("../assets/regels.js");
let fout = 0;
const is = (a, b, wat) => { if (JSON.stringify(a) !== JSON.stringify(b)) { fout++; console.log(`FOUT ${wat}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); } };

// helpers
is(T.korteTitel({ onderwerp: "Motie van het lid Bontenbal over over de warmtewet " }), "de warmtewet", "korteTitel");
is(T.korteTitel({ onderwerp: "Wijziging van de Energiewet" }), "Wijziging van de Energiewet", "korteTitel wet");
is(T.kamerstuk({ nummer: 21501, toevoeging: "33" }), "21501-33", "kamerstuk");
is(["GroenLinks-PvdA", "gl-pvda", "Lid Omtzigt", "PVV (fractie)"].map(T.fractie), ["PRO", "PRO", "Omtzigt", "PVV"], "fractie");

// periode in een tabel: getypte datums, en rijen met een volle, vage of geen datum
is(["1 sep 2026", " 01 September 2026", "3 mrt 2026", "3 maart 2026", "1-9-2026", "1/9/2026", "2026-09-01", "29 feb 2028"].map(R.leesDatum), ["2026-09-01", "2026-09-01", "2026-03-03", "2026-03-03", "2026-09-01", "2026-09-01", "2026-09-01", "2028-02-29"], "leesDatum");
is(["31 feb 2026", "1 sep", "0-9-2026", "1-13-2026", "1 foo 2026", "2026-02-30", "x", ""].map(R.leesDatum), Array(8).fill(""), "leesDatum: geen bestaande dag");
is([["2026-09-01", "2026-09-01", "2026-10-31"], ["2026-10-31T23:00:00", "2026-09-01", "2026-10-31"], ["2026-11-01", "2026-09-01", "2026-10-31"], ["2026-08-31", "2026-09-01", ""], ["2027-01-01", "2026-09-01", ""], ["2020-01-01", "", "2026-10-31"], ["2024-09", "2024-09-15", "2024-09-20"], ["", "2026-09-01", ""], ["", "", ""]].map((x) => R.inPeriode(...x)), [true, true, false, false, true, true, true, false, true], "inPeriode");

// Kamerleden: dezelfde persoon op voorletters en achternaam (zelfde paren in tests/pipelinetest.py), rollen, fractie van toen
is(["C.A. (Chris) Jansen", "I. Kostić", "S.C. Kröger, fungerend voorzitter van de vaste commissie", "J.M. Zwinkels woordvoerder", "D.J.G. Graus,"].map(T.lidSleutel), ["c.a. jansen", "i. kostic", "s.c. kroger", "j.m. zwinkels", "d.j.g. graus"], "lidSleutel");
{
  const f = (fractie) => [{ fractie, van: "2025-11-12", tot: null }], i = (naam, fractie, relatie) => ({ naam, fractie, relatie });
  const D = { kamerleden: [{ id: "1", naam: "C.A. Jansen", fracties: f("PVV") }, { id: "2", naam: "R.J. Dekker", fracties: f("FVD") }, { id: "3", naam: "J.M.M. Schilder", fracties: f("Groep Keijzer") }],
    zaken: [["M1", "Motie", null, [i("C.A. (Chris) Jansen", "PVV", "Indiener"), i("J.M.M. Schilder", "PVV", "Medeindiener")]], ["M2", "Motie", "aangenomen", [i("J.M.M. Schilder", "PVV", "Indiener")]], ["A1", "Amendement", "vervangen", [i("C.A. Jansen", "PVV", "Indiener")]]]
      .map(([nummer, soort, uitslag, indieners]) => ({ nummer, soort, uitslag, indieners, onderwerp: "x", gestartOp: "2026-02-01", dossiers: [], besluiten: [], stemtelling: uitslag === "aangenomen" ? { datum: "2026-02-10" } : null })),
    stukken: [{ id: "V1", zaak: "Z1", soort: "Schriftelijke vragen", datum: "2026-03-01", onderwerp: "x", indieners: [i("R.J. Dekker", "FVD", "Eerste ondertekenaar"), i("C.A. Jansen", "PVV", "Mede ondertekenaar")] }],
    activiteiten: [["D1", "Uitgevoerd"], ["D2", "Geannuleerd"]].map(([Nummer, Status]) => ({ Id: Nummer, Nummer, Status, Soort: "Commissiedebat", Onderwerp: "x", Datum: "2026-03-02T10:00:00", deelnemers: [i("C.A. Jansen", "PVV"), i("C.A. Jansen", "PVV")] })), wetstukken: {}, stemmingen: {}, agenda: [], debatten: [] };
  const r = R.maak(D, T.tagsVoor(T.maak({ tags: {} }), D)), n = (id) => Object.values(r.lidWerk(id)).map((l) => l.length);
  is([r.lidVan(i("S. Dekker", "VVD")), r.lidVan(i("R.J. Dekker", null)), r.lidVan(i("J.M.M. Schilder", "PVV"))?.id], [null, null, "3"], "lidVan: niet op achternaam, geen bewindspersoon, wel na een overstap");
  is([n("1"), n("2"), n("3")], [[1, 1, 0, 1], [0, 0, 0, 1], [0, 2, 0, 0]], "lidWerk: debatten, moties, amendementen, vragen; ook als medeindiener, niet geannuleerd of vervangen");
  is([r.rolVan(D.zaken[0], "3"), r.rolVan(D.stukken[0], "1"), r.rolVan(D.zaken[0], "2")], ["Medeindiener", "Medeindiener", ""], "rolVan");
  is(r.geschiedenis("2026-04-01", { lid: "3" }).map((x) => [x.soort, x.datum, x.mede, x.zaken.map((z) => z.nummer).join()]), [["Ingediend", "2026-02-01", true, "M1"], ["Ingediend", "2026-02-01", false, "M2"]], "tijdlijn van een Kamerlid: ingediend en meegetekend apart, op de dag van indienen, geen stemming");
  is(r.geschiedenis("2026-04-01", { lid: "1" }).filter((x) => x.stuk).map((x) => x.mede), [true], "tijdlijn van een Kamerlid: meegetekende Kamervraag");
  is(T.fractie("Keijzer"), T.fractie("Groep Keijzer"), "één naam voor Groep Keijzer");
}

// verwijzing om te citeren
{
  const v = (soort, onderwerp, meer) => T.verwijzing({ soort, onderwerp, volgnummer: 7, dossiers: [{ nummer: 21501, toevoeging: "08" }], indieners: [{ naam: "A.B. van der Plas", relatie: "Indiener" }, { naam: "C. Flach", relatie: "Medeindiener" }], ...meer });
  is([v("Motie", "Motie van het lid Huidekooper c.s. over pfas"), v("Motie", "Gewijzigde motie van de leden Van den Berg en Flach over kernenergie"), v("Amendement", "Amendement van het lid Inge van Dijk c.s. over de WBSO"), v("Motie", "Motie Van der Plas over x")],
    ["Motie-Huidekooper c.s., Kamerstuk 21501-08, nr. 7", "Motie-Van den Berg/Flach, Kamerstuk 21501-08, nr. 7", "Amendement-Inge van Dijk c.s., Kamerstuk 21501-08, nr. 7", "Motie-van der Plas c.s., Kamerstuk 21501-08, nr. 7"], "verwijzing motie");
  is([v("Wetgeving", "x", { titel: "Wijziging van de Wet milieubeheer (Wet schone lucht (WSL))" }), v("Wetgeving", "x", { titel: "Ontwerpwet", ontwerp: true }), v("Wetgeving", "x", { titel: "Wijziging van …", opschrift: "wijziging van de Mijnbouwwet", ontwerp: true })],
    ["Wet schone lucht (WSL), Kamerstuk 21501-08", "Ontwerpwet, ontwerp", "Wijziging van de Mijnbouwwet, ontwerp"], "verwijzing wetsvoorstel");
  const kd = (groep, titel, kenmerk, meer, dag) => T.achtergrondVerwijzing({ groep, titel, kenmerk, ...meer }, dag);
  is([kd("rapporten", "KEV 2026", "2026D43480", { uitgever: "PBL" }, "14 sep 2026"), kd("begroting", "Begroting IenW", "Kamerstuk 37020 XII", { uitgever: "IenW" }, "15 sep 2026"), kd("kabinet", "Troonrede 2026", null, { uitgever: "Rijksoverheid" }, "15 sep 2026"),
    kd("rechtspraak", "Urgenda tegen de Staat", "ECLI:NL:HR:2019:2007", { uitgever: "Hoge Raad" }, "20 dec 2019"), kd("wet", "Klimaatwet", "BWBR0042394", { uitgever: "wetten.overheid.nl" }), kd("eu", "Richtlijn luchtkwaliteit", "Richtlijn (EU) 2024/2881")],
  ['PBL, "KEV 2026", 14 sep 2026, document 2026D43480', 'IenW, "Begroting IenW", 15 sep 2026, Kamerstuk 37020-XII', 'Rijksoverheid, "Troonrede 2026", 15 sep 2026',
    "Hoge Raad, 20 dec 2019, ECLI:NL:HR:2019:2007 (Urgenda tegen de Staat)", "Klimaatwet, BWBR0042394", "Richtlijn luchtkwaliteit, Richtlijn (EU) 2024/2881"], "verwijzing achtergronddocument, wet, uitspraak, EU-wet");
}

// zoekveld boven een lijst
is(["natuur stikstof", "Kostic", " KOSTIĆ  ", "natuur water"].map((q) => T.bevatWoorden("Stikstof en natuur Kostić (PvdD)", q)), [true, true, true, false], "bevatWoorden");
// met synoniemen: beide kanten op, een woordgroep, een kort synoniem alleen als heel woord, en de andere woorden tellen nog mee
T.zetSynoniemen([["kev", "klimaat- en energieverkenning"], ["ets", "emissiehandel"]]);
is([["De Klimaat- en Energieverkenning 2026", "KEV"], ["Reactie op de KEV", "klimaat- en energieverkenning"], ["Fietsen naar het werk", "emissiehandel"], ["Het ETS voor de luchtvaart", "emissiehandel luchtvaart"], ["Het ETS voor de luchtvaart", "emissiehandel water"]]
  .map(([tekst, q]) => T.bevatWoorden(tekst, q)), [true, true, false, true, false], "bevatWoorden met synoniemen");
T.zetSynoniemen([]);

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
// advies van de Raad van State over het voorstel zelf, niet over een nota van wijziging
const advies = (...l) => R.maak({ zaken: [], activiteiten: [], stemmingen: {}, wetstukken: { 36000: l.map((titel, i) => ({ titel, soort: "Advies Afdeling advisering Raad van State en Nader rapport", document: `D${i}` })) } }).wetAdvies(wet({}))?.document || null;
is([advies("Advies bij de Tweede nota van wijziging", "Advies"), advies("Advies bij de nota van wijziging"), advies()], ["D1", null, null], "wetAdvies");
is([R.DICTUM["niet, tenzij"].zin("niet indienen"), R.DICTUM.niet.zin("niet vaststellen")], ["bezwaren; niet indienen, tenzij het is aangepast", "bezwaren; niet vaststellen"], "DICTUM");
// de balk op de wetspagina: een stap meer dan WET_FASEN (index = wetFase + 1)
is(R.WET_STAPPEN.map((s) => s.naam), ["Kabinet", "Schriftelijke ronde", "Debat", "Stemming Tweede Kamer", "Eerste Kamer", "Staatsblad"], "WET_STAPPEN");
is(R.WET_STAPPEN.every((s) => s.uitleg && !s.uitleg.includes("\u2014")), true, "WET_STAPPEN uitleg");
// de dag waarop elke fase begon: debat op de dag van het debat, stemming en Eerste Kamer op de stemdag, niets voor een latere fase
{
  const z = wet({ gestartOp: "2026-09-01", uitslag: "aangenomen", besluiten: [{ soort: "Stemmen - aangenomen", datum: "2026-11-17" }, { soort: "Agenderen - stemmingen", datum: "2026-11-12" }] });
  is(R.maak({ zaken: [z], activiteiten: [debat], wetstukken: {}, stemmingen: {} }).wetFaseDatums(z), ["2026-09-01", "2026-11-10", "2026-11-12", "2026-11-17", ""], "wetFaseDatums");
  is(R.maak({ zaken: [], activiteiten: [], wetstukken: {}, stemmingen: {} }).wetFaseDatums(wet({ gestartOp: "2026-09-01" })), ["2026-09-01", "", "", "", ""], "wetFaseDatums voorbereiding");
}
// stappen: een verstreken inbrengtermijn valt weg (staat als besluit), de volgende stap is de geplande stemming
{
  const inbreng = { Nummer: "A2", Soort: "Inbreng verslag (wetsvoorstel)", Status: "Gepland", Datum: "2026-11-01T14:00:00+01:00", Onderwerp: "Wijziging (36 000)" };
  const z = wet({ gestartOp: "2026-10-01", besluiten: [{ soort: "Leveren inbreng", datum: "2026-11-01" }, { soort: "Ter informatie", datum: "2026-11-02", tekst: "x" }] });
  const st = R.maak({ zaken: [z], activiteiten: [debat, inbreng], wetstukken: {}, stemmingen: { W1: "2026-12-08" }, stemActiviteit: { W1: "2026A9" } }).wetStappen(z, "2026-12-02");
  is(st.map((x) => [x.datum, x.soort, x.tekst]), [["2026-10-01", "ingediend", "Wetsvoorstel ingediend."], ["2026-11-01", "besluit", "Inbreng voor het verslag geleverd."],
    ["2026-11-10", "activiteit", "Plenair debat"], ["2026-12-08", "stemming", "Stemmingen"]], "wetStappen");
  is(st.find((x) => x.gepland).activiteit, "2026A9", "volgende stap");
}

// motie hoort bij de enige plenaire vergadering met haar dossier op de dag van indienen of de dag ervoor
const motie = { nummer: "M1", soort: "Motie", gestartOp: "2026-11-11", dossiers: [{ nummer: 36000 }] };
const bij = (m, acts) => R.maak({ zaken: [m], activiteiten: acts, stemmingen: {} }).ingediendBij(m);
const koppel = (acts, m = motie) => bij(m, acts)?.act?.Nummer || null;
is(koppel([debat]), "A1", "motie gekoppeld");
is(koppel([debat, { ...debat, Nummer: "A2" }]), null, "twijfel: twee vergaderingen");
is(koppel([{ ...debat, Datum: "2026-11-08T10:00:00+01:00" }]), null, "te vroeg");
// de dag zelf gaat voor de dag ervoor (een begroting die twee dagen duurt)
is(koppel([debat, { ...debat, Nummer: "A2", Datum: "2026-11-11T10:00:00+01:00" }]), "A2", "dag zelf gaat voor dag ervoor");
// amendement: de eerste vergadering met het dossier vanaf de dag voor het indienen
is(koppel([debat], { ...motie, soort: "Amendement", gestartOp: "2026-11-01" }), "A1", "amendement op datum");
// begrotingen zijn allemaal 37020: met toevoeging telt die (stuk 37020-XIV-42 of "(37020-XXII)" in het onderwerp); alleen het nummer telt als de vergadering geen toevoeging noemt
{
  const am = { nummer: "AM1", soort: "Amendement", gestartOp: "2026-11-24", dossiers: [{ nummer: 37020, toevoeging: "XXIII" }] };
  const vro = { ...debat, Nummer: "V", Datum: "2026-12-01T10:00:00+01:00", Onderwerp: "Begroting VRO (37020-XXII)" };
  const kgg = { ...debat, Nummer: "K", Datum: "2026-11-25T10:00:00+01:00", Onderwerp: "Begroting KGG", agendapunten: [{ stukken: [{ kamerstuk: "37020-XXIII-12" }] }] };
  is([koppel([vro], am), koppel([vro, kgg], am), koppel([{ ...vro, Onderwerp: "Begrotingen (37020)" }], am)], [null, "K", "V"], "begroting: toevoeging telt");
  // een gewijzigd amendement na het debat hoort bij het debat van het amendement dat het vervangt
  const org = { ...am, volgnummer: 12 }, gew = { ...am, nummer: "AM2", gestartOp: "2026-12-02", onderwerp: "Gewijzigd amendement ter vervanging van nr. 12", vervangt: "AM1" };
  is(R.maak({ zaken: [org, gew], activiteiten: [kgg], stemmingen: {} }).ingediendBij(gew)?.act?.Nummer, "K", "gewijzigd amendement: debat van het origineel");
}
// een gewijzigde motie zonder eigen vergadering: die van de motie die ze vervangt (ook als die alleen bij de Kamer staat)
{
  const org = { ...motie, nummer: "M0", volgnummer: 1855, dossiers: [{ nummer: 21501, toevoeging: "32" }], ingediendBij: { Nummer: "A9", tkLink: "https://x" } };
  const gew = { ...org, nummer: "M2", gestartOp: "2026-12-08", volgnummer: 1861, ingediendBij: null, onderwerp: "Gewijzigde motie van het lid X over Y (t.v.v. 21501-32-1855)", vervangt: "M0" };
  is(R.maak({ zaken: [org, gew], activiteiten: [], stemmingen: {} }).ingediendBij(gew)?.act?.Nummer, "A9", "gewijzigde motie: vergadering van het origineel");
  // de motielijst van een vergadering: alleen de nieuwste versie, ook als alleen het origineel aan de vergadering hangt
  const oud = { ...motie, nummer: "M0", uitslag: "vervangen" }, nieuw = { ...motie, nummer: "M2", gestartOp: "2026-12-08", uitslag: "aangenomen", vervangt: "M0" };
  is(R.maak({ zaken: [nieuw, oud], activiteiten: [debat], stemmingen: {} }).motiesBij(["A1"]).map((z) => z.nummer), ["M2"], "motielijst: nieuwste versie");
  const later = { ...debat, Nummer: "A2", Datum: "2026-12-08T10:00:00+01:00" }, r = R.maak({ zaken: [{ ...nieuw, ingediendBij: later }, oud], activiteiten: [debat, later], stemmingen: {} });
  is(["A1", "A2"].map((a) => r.motiesBij([a]).map((z) => z.nummer)), [["M0"], ["M2"]], "motielijst: bij een later debat gewijzigd, dan blijft de oude bij het eerste debat");
}
// waar de Kamer zelf zegt dat de motie is ingediend gaat voor de datum; staat die vergadering niet op de site, dan haar eigen gegevens
const extern = { Nummer: "A9", Soort: "Wetgevingsoverleg", Onderwerp: "Begroting", Datum: "2026-11-10T10:00:00+01:00", tkLink: "https://x" };
is(koppel([debat, { ...debat, Nummer: "A2", Datum: "2026-11-01T10:00:00+01:00" }], { ...motie, ingediendBij: { ...extern, Nummer: "A2" } }), "A2", "ingediendBij gaat voor de datum");
is(bij({ ...motie, ingediendBij: extern }, [debat]), { act: extern, opSite: false }, "ingediendBij buiten de site: geen gok");
is(bij({ ...motie, ingediendBij: { tekst: "Moties ingediend bij de Vaststelling" } }, [debat]), { tekst: "Moties ingediend bij de Vaststelling" }, "ingediendBij als tekst: geen gok");
is(bij({ ...motie, gestartOp: "2026-12-01" }, [debat]), null, "niets bekend");
// tweeminutendebat: ook het commissiedebat, en de motie staat bij het commissiedebat in de lijst
{
  const cd = { Nummer: "C1", Soort: "Commissiedebat", Datum: "2026-11-05T10:00:00+01:00", Onderwerp: "Klimaat en energie" };
  const tmd = { Nummer: "T1", Soort: "Plenair debat", Datum: "2026-11-11T10:00:00+01:00", Onderwerp: "Tweeminutendebat Klimaat en energie (CD 5/11)" };
  const r = R.maak({ zaken: [{ ...motie, ingediendBij: tmd }], activiteiten: [cd, tmd], stemmingen: {} });
  is(r.ingediendBij({ ...motie, ingediendBij: tmd }).cd?.Nummer, "C1", "tweeminutendebat bij commissiedebat");
  is(r.motiesBij(["C1"]).map((z) => z.nummer), ["M1"], "moties bij het commissiedebat");
}
// stemStand: "in behandeling" is geen uitslag; gepland vanaf vandaag; met telling gestemd
{
  const r = R.maak({ zaken: [], activiteiten: [], stemmingen: { M1: "2026-12-08" }, stemActiviteit: { M1: "2026A9" } });
  is(r.stemStand({ ...motie, uitslag: "in behandeling" }, "2026-12-02"), { uitslag: null, dag: "2026-12-08", gestemd: false, gepland: true, activiteit: "2026A9" }, "stemStand gepland");
  is(r.stemStand({ ...motie, uitslag: "in behandeling" }, "2026-12-09").gepland, false, "stemStand voorbij");
  is(r.stemStand({ ...motie, uitslag: "aangenomen", stemtelling: { datum: "2026-12-01" } }, "2026-12-02"), { uitslag: "aangenomen", dag: "2026-12-01", gestemd: true, gepland: false, activiteit: "2026A9" }, "stemStand gestemd");
}

// Net binnen: binnen één dag Wetgeving, Stemming, Ingediend, Stuk; ingediende moties per vergadering één item; niets uit de toekomst
{
  const TH = { zaak: () => [], stuk: () => [] }, dag = "2026-12-01", bijA = { Nummer: "A7", Soort: "Plenair debat", Datum: dag + "T10:00:00+01:00", tkLink: "x" };
  const zaken = [{ nummer: "M1", soort: "Motie", gestartOp: dag, dossiers: [], stemtelling: { datum: dag } },
    { nummer: "M2", soort: "Motie", gestartOp: dag, dossiers: [], ingediendBij: bijA }, { nummer: "M3", soort: "Motie", gestartOp: dag, dossiers: [], ingediendBij: bijA },
    { nummer: "M4", soort: "Motie", gestartOp: "2026-12-09", dossiers: [] }, { nummer: "W1", soort: "Wetgeving", gestartOp: dag, dossiers: [] }];
  const nb = R.maak({ zaken, activiteiten: [], stukken: [{ id: "D1", soort: "Brief regering", datum: dag }] }, { ...TH, alle: TH }).netBinnen("2026-12-02");
  is(nb.map((i) => [i.soort, i.param, i.n]), [["Wetgeving", "wetten", 1], ["Stemming", "moties", 1], ["Ingediend", "moties", 2], ["Stuk", "kamerbrieven", 1]], "netBinnen volgorde en groepen");
  is(nb[2].bij.act.Nummer, "A7", "netBinnen: ingediend bij");
  const gestemd = (n, datum, x) => ({ nummer: n, soort: "Motie", gestartOp: dag, dossiers: [], stemtelling: { datum }, ...x });
  const ns = R.maak({ zaken: [gestemd("S1", dag, { ingediendBij: bijA }), gestemd("S2", dag, { ingediendBij: bijA }), gestemd("S3", "2026-12-02", { ingediendBij: bijA }), gestemd("S4", dag), gestemd("S5", dag)], activiteiten: [], stukken: [] }, { ...TH, alle: TH }).netBinnen("2026-12-02");
  is(ns.map((i) => i.zaken.map((z) => z.nummer)), [["S3"], ["S1", "S2"], ["S4"], ["S5"]], "netBinnen: stemmingen per dag en vergadering samen, zonder vergadering apart");
  const nm = R.maak({ zaken: [{ ...gestemd("T0", dag, { ingediendBij: bijA }), stemtelling: undefined, uitslag: "ingetrokken" }, gestemd("T1", dag, { ingediendBij: bijA }), { ...gestemd("T2", dag, { ingediendBij: bijA }), stemtelling: undefined, soort: "Amendement" }], activiteiten: [], stukken: [] }, { ...TH, alle: TH }).netBinnen("2026-12-02");
  is(nm.map((i) => [i.soort, i.n, i.zaken.map((z) => z.nummer)]), [["Stemming", 2, ["T1", "T0"]], ["Ingediend", 1, ["T2"]]], "netBinnen: wat die dag niet in stemming kwam staat bij de stemming over dezelfde vergadering");
}

// Tijdlijn: Net binnen plus gehouden vergaderingen, wetstemmingen, verzoeken en alle edities van achtergronddocumenten; een dossier alleen op nummer
{
  const op = (x) => x.th || [], TH = Object.fromEntries(["zaak", "stuk", "act", "debat", "agenda", "verzoek", "achtergrond", "dossier"].map((k) => [k, op])), th = ["water"], d14 = [{ nummer: 37020, toevoeging: "XIV" }];
  const act = (Nummer, x) => ({ Nummer, Soort: "Commissiedebat", Status: "Uitgevoerd", Datum: "2026-12-01T10:00:00+01:00", Onderwerp: "Water", th, ...x });
  const r = R.maak({ stemmingen: {}, debatten: [], agenda: [], vandaag: "2026-12-10",
    zaken: [{ nummer: "W1", soort: "Wetgeving", gestartOp: "2026-11-01", stemtelling: { datum: "2026-12-02" }, uitslag: "aangenomen", dossiers: [{ nummer: 37052 }], besluiten: [], th }],
    activiteiten: [act("A1", { Onderwerp: "Begroting (37020-XIV)" }), act("A2", { Onderwerp: "Begroting (37020-XII)" }), act("A3", { Soort: "Procedurevergadering" }), act("A4", { Status: "Gepland", Datum: "2026-12-20T10:00:00+01:00" })],
    stukken: [{ id: "D1", soort: "Brief regering", datum: "2026-12-03", dossiers: d14, th }, { id: "D2", soort: "Brief regering", datum: "2026-12-03", dossiers: [{ nummer: 37020, toevoeging: "XII" }] }],
    verzoeken: [{ id: "V1", datum: "2026-12-04", th }],
    achtergrond: { groepen: [{ id: "rapporten" }], documenten: [{ id: "k26", groep: "rapporten", reeks: "k", datum: "2026-09-01", titel: "K 2026", th }, { id: "k25", groep: "rapporten", reeks: "k", datum: "2025-09-01", titel: "K 2025", th }] } }, { ...TH, alle: TH });
  const kort = (l) => l.map((i) => `${i.soort} ${i.vergadering?.a.Nummer || i.zaak?.nummer || i.stuk?.id || i.verzoek?.id || i.doc.id}`);
  is(kort(r.geschiedenis("2026-12-10", { keuze: ["water"] })), ["Verzoek V1", "Stuk D1", "Wetstemming W1", "Vergadering A1", "Vergadering A2", "Wetgeving W1", "Achtergrond k26", "Achtergrond k25"], "tijdlijn van een thema");
  is(kort(r.geschiedenis("2026-12-10", { nr: "37020-XIV" })), ["Stuk D1", "Vergadering A1"], "tijdlijn van een dossier: met toevoeging");
  is(kort(r.netBinnen("2026-12-10", ["water"])), ["Stuk D1", "Wetstemming W1", "Wetgeving W1"], "netBinnen: ook de stemming over een wetsvoorstel");
}
// Agenda: opeenvolgende lege weken in hetzelfde reces zijn één kop; een week met items of buiten het reces niet
{
  const reces = [{ naam: "Kerstreces", van: "2026-12-18", tot: "2027-01-11" }], leeg = new Map(), vol = new Map([["2027-01-12", [1]]]);
  const weken = [["2026-12-21", new Map([["2026-12-22", []]])], ["2026-12-28", leeg], ["2027-01-04", leeg], ["2027-01-11", vol]];
  is(R.weekKoppen(weken, reces).map((k) => k.weken), [["2026-12-21"], ["2026-12-28", "2027-01-04"], ["2027-01-11"]], "weekKoppen komend");
  const dag = (d) => d.slice(5), k = reces[0];
  is(R.recesNaam(k, "2026-12-14", "2026-12-20", dag), "Kerstreces vanaf 12-18", "recesNaam: begint in de week");
  is(R.recesNaam(k, "2026-12-28", "2027-01-10", dag), "Kerstreces", "recesNaam: hele weken");
  is(R.recesNaam(k, "2027-01-11", "2027-01-17", dag), "Kerstreces t/m 01-11", "recesNaam: eindigt in de week");
  is(R.recesNaam(k, "2026-12-14", "2027-01-17", dag), "Kerstreces 12-18 t/m 01-11", "recesNaam: begint en eindigt erin");
  is(R.weekKoppen([...weken].reverse(), reces).map((k) => k.weken)[1], ["2026-12-28", "2027-01-04"], "weekKoppen geweest: oudste eerst");
}

// Net binnen: een groep moties heeft het onderwerp van de vergadering als titel
for (const [naam, titel, soort] of [
  ["Plenair debat (overig): Debat over de Europese top van 17 en 18 december 2026, do 10 dec", "Europese top van 17 en 18 december 2026", "Plenair debat, do 10 dec"],
  ["Plenair debat (wetgeving): Begroting Infrastructuur en Waterstaat (36800-XII) en Mobiliteitsfonds (36800-A) voortzetting", "Begroting Infrastructuur en Waterstaat en Mobiliteitsfonds", "Plenair debat"],
  ["Plenair debat (wetgeving): Wijziging van de Omgevingswet (spoedwet stikstof) (37052) (antwoord 1e termijn en rest)", "Wijziging van de Omgevingswet (spoedwet stikstof)", "Plenair debat"],
  ["Wetgevingsoverleg: Wijziging van de Wet milieubeheer (Wet bijmengverplichting groen gas) (voortzetting; tweede termijn)", "Wet bijmengverplichting groen gas", "Wetgevingsoverleg"],
  ["Tweeminutendebat bestaanszekerheid Caribisch Nederland (CD 23/4), wo 9 sep", "Bestaanszekerheid Caribisch Nederland", "Tweeminutendebat, wo 9 sep"],
  ["Tweeminutendebat Energieraad (formeel) d.d. 29 oktober 2026", "Energieraad (formeel) d.d. 29 oktober 2026", "Tweeminutendebat"],
  ["Plenair debat", "Plenair debat", ""], ["", "", ""],
]) is(R.vergaderOnderwerp(naam), [titel, soort], `vergaderOnderwerp: ${naam}`);

// echte data: elke status bestaat
const lees = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", p), "utf8"));
const data = { zaken: lees("data/tk/zaken.json"), activiteiten: lees("data/tk/activiteiten.json"), wetstukken: lees("data/tk/wetstukken.json"), ...R.stemTabellen(lees("data/tk/stemmingen.json")) };
// Agenda en Komt eraan (tijdlijn): inbrengtermijn als "tot", zonder datum niet erin, samenvatting bij de hoofdactiviteit,
// een eigen mijlpaal die ook Kameractiviteit is één keer
{
  const TH = { act: () => [], debat: () => [], agenda: () => [] };
  const acts = [
    { Nummer: "A1", Soort: "Inbreng verslag (wetsvoorstel)", Status: "Gepland", Datum: "2026-12-03T14:00:00+01:00", Aanvangstijd: "2026-12-03T14:00:00+01:00", Onderwerp: "Wet X" },
    { Nummer: "A2", Soort: "Commissiedebat", Status: "Gepland", Datum: null, Onderwerp: "Zonder datum" },
    { Nummer: "A3", Soort: "Commissiedebat", Status: "Uitgevoerd", Datum: "2026-11-05T10:00:00+01:00", Onderwerp: "Water" },
    { Nummer: "A4", Soort: "Tweeminutendebat", Status: "Uitgevoerd", Datum: "2026-11-06T00:00:00+01:00", Onderwerp: "Water (CD 5/11)" },
  ];
  const debatten = [{ id: "s1", activiteit: "A3", extraActiviteiten: ["A4"], datum: "2026-11-05" }];
  const bron = { url: "https://x", brondatum: "2026-11-01" };
  const agenda = [{ datum: "2026-11-05", titel: "Water", ...bron }, { datum: "2026-Q4", titel: "Consultatie", ...bron }];
  const { vast, vaag } = R.maak({ activiteiten: acts, debatten, agenda, vandaag: "2026-12-01" }, { ...TH, alle: TH }).tijdlijn();
  const per = Object.fromEntries(vast.map((i) => [i.a ? i.a.Nummer : i.titel, i]));
  is(per.A1.tijd, "tot 14:00", "inbreng tot");
  is("A2" in per, false, "zonder datum niet op de agenda");
  is([per.A3.id, per.A4.id, per.A4.tijd], ["d-s1", "a-A4", ""], "samenvatting bij hoofdactiviteit, 00:00 is geen tijd");
  is([vast.filter((i) => !i.artikel).length, vaag.map((i) => i.titel)], [3, ["Consultatie"]], "eigen mijlpaal één keer");
}
// filter Ministerie: zonder bewindspersoon (procedurevergadering) geldt het ministerie van de commissie, alleen als dat een bekend ministerie is
{
  const TH = { act: () => [], debat: () => [], agenda: () => [] };
  const d = { Status: "Uitgevoerd", Datum: "2026-12-09T10:00:00+01:00" };
  const acts = [
    { ...d, Nummer: "P1", Soort: "Procedurevergadering", Onderwerp: "Procedurevergadering KGG", Voortouwnaam: "vaste commissie voor Klimaat en Groene Groei" },
    { ...d, Nummer: "P2", Soort: "Commissiedebat", Onderwerp: "Klimaat", Voortouwnaam: "vaste commissie voor Klimaat en Groene Groei", ministeries: ["Klimaat en Groene Groei", "Financiën"] },
    { ...d, Nummer: "P3", Soort: "Procedurevergadering", Onderwerp: "EU", Voortouwnaam: "vaste commissie voor Europese Zaken" },
  ];
  const per = Object.fromEntries(R.maak({ activiteiten: acts, debatten: [], agenda: [], vandaag: "2026-12-10" }, { ...TH, alle: TH }).tijdlijn().vast.filter((i) => i.a).map((i) => [i.a.Nummer, i.ministerie]));
  is([per.P1, per.P2, per.P3], [["Klimaat en Groene Groei"], ["Klimaat en Groene Groei", "Financiën"], []], "ministerie van de commissie");
}

// eigen mijlpaal: alleen met bron; een vage periode die voorbij is verdwijnt, een vaste datum blijft (Geweest)
{
  const bron = { url: "https://x", brondatum: "2026-11-01" };
  const agenda = [{ datum: "2026-Q3", titel: "Q3", ...bron }, { datum: "2026-11", titel: "Nov", ...bron }, { datum: "2026-12", titel: "Dec", ...bron },
    { datum: "2026-11-20", titel: "Vast", ...bron }, { datum: "2027-Q1", titel: "Zonder bron" }, { datum: "2027-Q1", titel: "Zonder brondatum", url: "https://x" }];
  is(T.eigenAgenda({ agenda, vandaag: "2026-12-09" }).filter((i) => !i.artikel).map((i) => i.titel), ["Dec", "Vast"], "mijlpaal: bron verplicht, voorbije periode weg");
  // behaald: een brief van na de bron met alle woorden in de titel haalt de mijlpaal weg; ontwerp, uitstel of een oudere brief niet
  const nas = { datum: "2026-12", titel: "NAS", behaald: ["klimaatadaptatiestrategie"], ...bron };
  const over = (onderwerp, datum = "2026-12-18", soort = "Brief regering") => T.eigenAgenda({ agenda: [nas], stukken: [{ soort, datum, onderwerp }], vandaag: "2026-12-22" }).some((i) => i.titel === "NAS");
  is([over("Nationale Klimaatadaptatiestrategie"), over("Ontwerp-Nationale Klimaatadaptatiestrategie 2026"), over("Uitstel Nationale Klimaatadaptatiestrategie"),
    over("Nationale Klimaatadaptatiestrategie", "2026-10-01"), over("Nationale Klimaatadaptatiestrategie", "2026-12-18", "Schriftelijke vragen")], [false, true, true, true, true], "mijlpaal: behaald verdwijnt");
  const vj = { datum: "2027-voorjaar", titel: "VJ", behaald: ["voorjaarsnota", "2027"], ...bron };
  is(T.eigenAgenda({ agenda: [vj], begrotingen: [{ soort: "voorjaarsnota", jaar: 2027, titel: "Voorjaarsnota 2027", datum: "2027-04-16", document: "D" }], vandaag: "2027-04-20" }).some((i) => i.titel === "VJ"), false, "mijlpaal: behaald door begrotingsstuk");
// begrotingscyclus: van Prinsjesdag tot Prinsjesdag, datums uit de stukken of uit de Comptabiliteitswet 2016
{
  const b = (soort, jaar, datum) => ({ soort, jaar, datum, document: "D" + soort + jaar });
  const act = (Nummer, Datum, Onderwerp, Status = "Uitgevoerd") => ({ Nummer, Datum, Onderwerp, Status, Soort: "Plenair debat (wetgeving)" });
  const begrotingen = [b("miljoenennota", 2027, "2026-09-15"), b("najaarsnota", 2026, "2026-11-27")];
  const activiteiten = [act("A2", "2026-11-04T10:15:00+01:00", "Begroting Klimaat en Groene Groei (37 020-XXIII) (1e TK)"), act("A1", "2026-10-28T10:45:00+01:00", "Begroting Infrastructuur en Waterstaat (37020-XII) 1e TK"),
    act("A3", "2026-10-29T19:00:00+01:00", "Begroting Infrastructuur en Waterstaat (37020-XII) voortzetting"), act("A4", "2026-11-12T10:00:00+01:00", "Begroting Defensie (37020-X)", "Geannuleerd"),
    act("A5", "2026-03-10T10:00:00+01:00", "Begroting Infrastructuur en Waterstaat (36800-XII)")];
  const m = T.begrotingsMomenten({ begrotingen, activiteiten }, "2026-12-13");
  is([m.jaar, m.stappen.map((s) => s.naam)], [2026, ["Prinsjesdag", "Begrotingsbehandelingen", "Najaarsnota", "Verantwoordingsdag", "Voorjaarsnota"]], "begrotingscyclus: stappen");
  is(m.stappen.map((s) => [s.datum, s.klaar, !!s.uiterlijk]), [["2026-09-15", true, false], ["2026-10-28", true, false], ["2026-11-27", true, false], ["2027-05-19", false, false], ["2027-06-01", false, true]], "begrotingscyclus: datums en klaar");
  is([m.stappen[1].tot, m.stappen[1].debatten], ["2026-11-04", [{ naam: "Infrastructuur en Waterstaat", datum: "2026-10-28", nummer: "A1" }, { naam: "Klimaat en Groene Groei", datum: "2026-11-04", nummer: "A2" }]], "begrotingscyclus: behandelingen");
  const mijl = T.eigenAgenda({ agenda: [], begrotingen, activiteiten, vandaag: "2026-12-13" }).filter((i) => i.artikel);
  is(mijl.map((i) => [i.datum, i.titel, i.artikel]), [["2027-06-01", "Voorjaarsnota 2027 naar de Kamer (uiterlijk)", "art. 2.26 lid 3"]], "begrotingsmijlpaal: Voorjaarsnota");
  // voor Prinsjesdag 2026: de cyclus van 2025; alles is voorbij, dus de mijlpaal is Prinsjesdag 2026 (derde dinsdag van september)
  const v = T.begrotingsMomenten({ begrotingen: [], activiteiten: [] }, "2026-08-01");
  is([v.volgende, T.begrotingsMomenten({ begrotingen: [], activiteiten: [] }, v.volgende).stappen.map((s) => s.klaar)], ["2026-09-15", [false, false, false, false, false]], "na de Voorjaarsnota staat de volgende begrotingscyclus er");
  is([v.jaar, v.stappen[0].datum, v.stappen[0].klaar], [2025, "2025-09-16", true], "begrotingscyclus: voor Prinsjesdag");
  is(T.eigenAgenda({ agenda: [], begrotingen: [], activiteiten: [], vandaag: "2026-08-01" }).filter((i) => i.artikel).map((i) => [i.datum, i.titel]), [["2026-09-15", "Prinsjesdag 2026: Miljoenennota en begrotingen"]], "begrotingsmijlpaal: Prinsjesdag");
  // een Voorjaarsnota die er al is geeft geen mijlpaal meer
  is(T.eigenAgenda({ agenda: [], begrotingen: [b("voorjaarsnota", 2026, "2026-04-18")], vandaag: "2026-04-20" }).filter((i) => i.artikel).map((i) => i.titel), ["Prinsjesdag 2026: Miljoenennota en begrotingen"], "begrotingsmijlpaal: stuk er al");
}
}

// Komt eraan en Agenda: dezelfde volgorde (k); een vage mijlpaal op haar plek, een eigen tijd telt, de eerstvolgende stemming erbij;
// een samenvatting zonder activiteitnummer hoort bij geen vergadering
{
  const TH = { act: () => ["x"], debat: () => ["x"], agenda: () => ["x"], zaak: (z) => (z.nummer === "M2" ? ["y"] : ["x"]) };
  const act = (n, datum, extra = {}) => ({ Nummer: n, Soort: "Commissiedebat", Status: "Gepland", Datum: datum, Aanvangstijd: datum, Onderwerp: "Debat " + n, ...extra });
  const acts = [act("B1", "2027-01-12T10:00:00+01:00"), act("B2", "2026-12-03T10:00:00+01:00"), act("B3", "2026-12-03T00:00:00+01:00"),
    act("B4", "2026-12-03T10:00:00+01:00", { Soort: "Inbreng schriftelijk overleg" }), act("B5", "2026-10-14T10:00:00+01:00", { Status: "Uitgevoerd" })];
  const bron = { url: "https://x", brondatum: "2026-11-01" };
  const agenda = [{ datum: "2026-Q4", titel: "Consultatie", ...bron }, { datum: "2026-12-03", tijd: "15:00", titel: "Deadline", ...bron }];
  const debatten = [{ id: "los", datum: "2026-10-14", type: "Commissiedebat", titel: "Niet in onze data" }];
  const zaken = [{ nummer: "M1", soort: "Motie" }, { nummer: "M2", soort: "Amendement" }, { nummer: "M3", soort: "Motie", uitslag: "aangenomen" }];
  const M = R.maak({ activiteiten: acts, agenda, debatten, zaken, vandaag: "2026-12-01", stemmingen: { M1: "2026-12-08", M2: "2026-12-08", M3: "2026-12-08" }, stemTijd: { M1: "15:00" } }, { ...TH, alle: TH });
  const titels = (l) => l.map((i) => i.titel);
  is(titels(M.komend("2026-12-01")), ["Najaarsnota 2026 naar de Kamer (uiterlijk)", "Debat B4", "Debat B2", "Deadline", "Debat B3", "1 motie en 1 amendement", "Consultatie", "Debat B1"], "Komt eraan in Agenda-volgorde");
  is(titels(M.komend("2026-12-01", ["y"])), ["1 amendement"], "Komt eraan per thema, ook de stemming");
  const dag = M.tijdlijn().vast.filter((i) => i.datum === "2026-12-03");
  is(titels(dag), ["Debat B4", "Debat B2", "Deadline", "Debat B3"], "Agenda: zelfde volgorde op een dag");
  is([M.samenvattingVan(acts[4]), M.tijdlijn().vast.some((i) => i.id === "d-los")], [undefined, true], "samenvatting zonder nummer staat los");
}

// Plenaire dinsdag (data/tk/plenair.json): één item p-<datum> voor Vragenuur, Stemmingen en Regeling; plaatshouders voor dinsdagen zonder gepubliceerde agenda
{
  const TH = { act: () => [], debat: () => [], agenda: () => [], stuk: () => ["t"], zaak: () => ["z"] };
  const deel = (soort, tijd, eind, status, extra = {}) => ({ soort, nummer: "N", tijd, eind, status, aantal: 3, punten: [], video: null, ...extra });
  const plenair = [
    { datum: "2026-12-22", delen: [deel("Vragenuur", "14:00", "15:00", "Gepland"), deel("Stemmingen", "16:00", "16:30", "Gepland")] },
    { datum: "2026-12-15", delen: [deel("Vragenuur", "14:00", "15:00", "Gepland", { video: "https://d/v" }), deel("Regeling van werkzaamheden", "15:30", "16:00", "Gepland", { aantal: 1, punten: [{ volgorde: 1, onderwerp: "Koninklijke boodschappen:", noot: null, zaken: [] }] }), deel("Stemmingen", "23:00", "23:20", "Gepland")] },
    { datum: "2026-12-08", delen: [deel("Vragenuur", "14:00", "15:00", "Uitgevoerd"), deel("Stemmingen", "12:00", "12:30", "Uitgevoerd", { aantal: 2 }), deel("Stemmingen", "22:00", "22:10", "Uitgevoerd", { aantal: 1 })] },
  ];
  const act = (n, datum) => ({ Nummer: n, Soort: "Commissiedebat", Status: "Gepland", Datum: datum, Aanvangstijd: datum, Onderwerp: "Debat " + n });
  const acts = [act("C1", "2026-12-16T10:00:00+01:00"), act("C2", "2027-01-20T10:00:00+01:00")];
  const zaken = [{ nummer: "M1", soort: "Motie", uitslag: "aangenomen" }, { nummer: "M2", soort: "Amendement" }, { nummer: "M3", soort: "Motie", uitslag: "verworpen" }, { nummer: "M4", soort: "Motie" }, { nummer: "M5", soort: "Motie" }];
  const stemmingen = { M1: "2026-12-08", M2: "2026-12-08", M3: "2026-12-10", M4: "2026-12-22", M5: "2027-01-12" };
  const vraag = (id, datum) => ({ id, soort: "Mondelinge vragen", datum, onderwerp: "Vraag " + id });
  const basis = { activiteiten: acts, debatten: [], agenda: [], zaken, stemmingen, vandaag: "2026-12-15", recessen: { recessen: [{ van: "2026-12-26", tot: "2027-01-08", naam: "Kerstreces" }] },
    stukken: [vraag("V1", "2026-12-08"), vraag("V2", "2026-12-15"), vraag("V3", "2026-12-01")] };
  const M = R.maak({ ...basis, plenair }, { ...TH, alle: TH });
  const vast = M.tijdlijn().vast, per = Object.fromEntries(vast.filter((i) => /^(plenair|plaatshouder)$/.test(i.soort)).map((i) => [i.datum, i]));
  is(vast.filter((i) => /^(plenair|plaatshouder)$/.test(i.soort)).map((i) => i.id), ["p-2026-12-08", "p-2026-12-15", "p-2026-12-22", "p-2027-01-12", "p-2027-01-19"], "plenair: één item per dinsdag, plaatshouders op vrije dinsdagen (niet in reces, niet na de laatste activiteit)");
  is(vast.filter((i) => i.soort === "vragenuur").map((i) => i.id), ["v-2026-12-01"], "plenair: geen los Vragenuur op een dag uit plenair.json; een dinsdag die ontbreekt houdt de oude regel");
  const d15 = per["2026-12-15"];
  is([d15.titel, d15.type, d15.types, d15.tijd, d15.eind, d15.gepland, d15.commissie], ["Vragenuur, stemmingen en regeling van werkzaamheden", "Plenaire vergadering", ["Vragenuur", "Stemmingen"], "14:00", "16:00", true, "Plenaire vergadering"], "plenair: titel, types en eind (een late stemming rekt de regel niet op)");
  is(d15.delen.find((d) => d.soort === "Vragenuur").vragen.map((x) => x.id), ["V2"], "plenair: Vragenuur krijgt zijn vragen");
  is(per["2026-12-22"].titel, "Vragenuur en stemmingen", "plenair: een ontbrekend onderdeel verandert de titel");
  is(per["2026-12-22"].delen.find((d) => d.soort === "Stemmingen").zaken.map((z) => z.nummer), ["M4"], "plenair: zaken met stemdatum die dag");
  const d8 = per["2026-12-08"];
  is([d8.delen.map((d) => d.soort), d8.delen[1].rondes.map((r) => r.tijd), d8.delen[1].aantal, d8.delen[1].zaken.map((z) => z.nummer), d8.gepland, d8.eind], [["Vragenuur", "Stemmingen"], ["12:00", "22:00"], 3, ["M1", "M2"], false, "15:00"], "plenair: twee rondes stemmingen zijn één onderdeel; geweest");
  is([d8.tags, d8.onderwerpen.length > 0], [["t", "z"], true], "plenair: tags van vragen en zaken samen");
  const p = per["2027-01-12"];
  is([p.soort, p.tijd, p.eind, p.delen, p.tags, p.gepland, p.types, p.titel], ["plaatshouder", "14:00", "", [], [], true, ["Vragenuur", "Stemmingen"], "Vragenuur, stemmingen en regeling van werkzaamheden"], "plaatshouder: vorm");
  is(["2026-12-29", "2027-01-05"].some((d) => per[d]), false, "geen plaatshouder in een reces");
  is(R.maak({ ...basis, plenair: [...plenair, { datum: "2026-12-29", delen: [deel("Vragenuur", "14:00", "15:00", "Gepland")] }] }, { ...TH, alle: TH }).tijdlijn().vast.some((i) => i.id === "p-2026-12-29" && i.soort === "plenair"), true, "een gepubliceerde dinsdag in een reces blijft staan");
  // stemmingen: een donderdag blijft los; dagen uit plenair.json niet; een dinsdag die ontbreekt houdt zijn stemmingsregel
  is(M.stemItems("2026-12-15", [], { geweest: true }).map((i) => i.id), ["s-2026-12-10"], "stemItems Geweest: donderdag los, dinsdag in plenair.json niet");
  is(M.stemItems("2026-12-15").map((i) => i.id), ["s-2027-01-12"], "stemItems Komend: alleen een dag die plenair.json mist");
  // Komt eraan: de eerstvolgende gepubliceerde dinsdag één keer, geen plaatshouders
  is(M.komend("2026-12-15").filter((i) => /^(plenair|plaatshouder)$/.test(i.soort)).map((i) => i.id), ["p-2026-12-15"], "Komt eraan: één plenaire dag, geen plaatshouder");
  is(M.komend("2026-12-16").filter((i) => /^(plenair|plaatshouder)$/.test(i.soort)).map((i) => i.id), ["p-2026-12-22"], "Komt eraan: de eerstvolgende gepubliceerde dag");
  // zonder plenair.json: geen plaatshouders en de oude regels
  const half = R.maak({ ...basis, plenair: [{ datum: "2026-12-08", delen: [deel("Regeling van werkzaamheden", "15:30", "16:00", "Uitgevoerd")] }] }, { ...TH, alle: TH });
  is([half.stemItems("2026-12-15", [], { geweest: true }).some((i) => i.id === "s-2026-12-08"), half.tijdlijn().vast.some((i) => i.id === "v-2026-12-08")], [true, true], "plenair zonder stemmingen of vragenuur: die dag houdt zijn eigen regels");
  const leeg = R.maak({ ...basis, plenair: [] }, { ...TH, alle: TH }).tijdlijn().vast;
  is([leeg.some((i) => /^(plenair|plaatshouder)$/.test(i.soort)), leeg.filter((i) => i.soort === "vragenuur").length], [false, 3], "plenair.json leeg: geen plaatshouders, oude Vragenuur-regels");
  // filters: Type via types, Commissie via commissieWaarden
  is([R.commissieWaarden(d15), R.soortTekst(d15)], [["Plenair"], "Plenaire vergadering"], "plenair: Commissie en soortTekst");
}

// wetten en EU-recht in een titel: Relevante wetten en EUR-Lex (CELEX: jaar/nummer of, bij oude verordeningen, nummer/jaar)
{
  const celexVan = (t) => R.wetDelen(t, [{ id: "wm", titel: "Wet milieubeheer" }]).map((d) => d[2].replace(/.*CELEX:/, ""));
  is(celexVan("Wijziging van de Wet milieubeheer ter uitvoering van Verordening (EG) nr. 1907/2006, Verordening (EU) nr. 168/2013, richtlijn 2018/2002 en Richtlijn 98/70/EG"),
    ["#wetgeving/wetten/wm", "32006R1907", "32013R0168", "32018L2002", "31998L0070"], "wetDelen en CELEX");
}
// EU-wetgeving: welke titel een EU-wet noemt, de termijn in de tabel, lopende voorstellen, en de link in "Gaat over" naar de eigen rij
{
  const rep = { id: "eu-reparatie", groep: "eu", soort: "Richtlijn", titel: "Richtlijn recht op reparatie", alias: ["recht op reparatie"], celex: ["32024L1799"], tags: [],
    termijnen: [{ datum: "2030-12-31", tekst: "doel" }, { datum: "2026-10-01", tekst: "tweede deel", omzetting: true }, { datum: "2026-07-31", tekst: "omzetting", omzetting: true }] };
  const nitraat = R.euNoemt({ titel: "Nitraatrichtlijn (mest)", celex: ["31991L0676"], afkorting: "RED" });
  is(["Uitvoering van richtlijn 91/676/EEG", "wijziging van de nitraatrichtlijn", "RED III", "red het klimaat", "Nitraatrichtlijnen", "Verordening (EU) 2024/1 en tot wijziging van Richtlijn 91/676/EEG", "Richtlijn 191/676"].map(nitraat),
    [true, true, true, false, false, false, false], "euNoemt");
  const wet = { status: "Wetsvoorstel in behandeling" }, plan = { status: "Plan in voorbereiding" };
  is([[wet], [plan], []].map((open) => { const t = R.euTermijn(rep, open, "2026-12-22"); return [t.datum, !!t.gemist]; }), [["2026-07-31", true], ["2030-12-31", false], ["2030-12-31", false]], "euTermijn");
  is([R.euTermijn(rep, [wet], "2026-07-31").gemist, R.euTermijn({}, [wet], "2026-07-31")], [undefined, null], "euTermijn: op de dag zelf niet gemist, zonder termijnen leeg");
  const europa = { herzien: { "32024L1799": [{ celex: "52025PC0002", datum: "2025-01-01", titel: "Vereenvoudiging" }, { celex: "52026PC0100", datum: "2026-01-01", titel: "" }] } };
  is([R.euHerzien(rep, europa).map((v) => R.comNummer(v.celex)), R.euHerzien({}, europa), /COM\(2025\) 2 omnibus/.test(R.euZoektekst(rep, europa))], [["COM(2026) 100", "COM(2025) 2"], [], true], "euHerzien en euZoektekst");
  const zaak = (nummer, uitslag, onderwerp) => ({ nummer: "Z" + nummer, soort: "Wetgeving", uitslag, onderwerp, titel: onderwerp, gestartOp: "2026-01-01", besluiten: [], indieners: [], dossiers: [{ nummer }] });
  const r = R.maak({ config: {}, stukken: [], activiteiten: [], stemmingen: {}, kalender: [], zaken: [zaak(1, "in behandeling", "Implementatie van richtlijn (EU) 2024/1799"), zaak(2, "verworpen", "Wet recht op reparatie"), zaak(3, "in behandeling", "Iets anders"), zaak(4, "in behandeling", "Nog iets")],
    achtergrond: { groepen: [{ id: "eu", label: "EU-wetgeving" }], documenten: [{ ...rep, bij: ["4"], plan: [{ tekst: "Voorbij", datum: "2026-11" }, { tekst: "Komt nog", datum: "2027-Q1" }] }] } });
  is(r.euStand(r.euWetten("2026-12-22")[0], "2026-12-22").map((o) => [o.status, o.adres || o.tekst]), [["Wetsvoorstel in behandeling", "#wetgeving/1"], ["Wetsvoorstel in behandeling", "#wetgeving/4"], ["Plan in voorbereiding", "Komt nog"]], "euStand");
  is(["Verordening", "Richtlijn", "Voorstel", "Besluit", "Advies"].map((soort) => R.euGroep({ soort })), [0, 1, 2, 3, 3], "euGroep: elke soort heeft een pagina");
  is(r.verwijzingen("Uitvoering van richtlijn (EU) 2024/1799 en Richtlijn 2008/98/EG").map((x) => [x.adres.replace(/.*CELEX:/, ""), x.extern]), [["#eu-wetgeving?open=eu-reparatie", false], ["32008L0098", true]], "Gaat over: EU-wet op de site");
}
// Kamervragen: termijn van 21 dagen
{
  const st = (r) => R.vraagStand({ antwoorden: [], uitstel: [], ...r }, "2026-12-02").status;
  is([st({ datum: "2026-11-20" }), st({ datum: "2026-11-01" }), st({ datum: "2026-11-01", uitstel: [{}] }), st({ datum: "2026-11-01", antwoorden: [{}] })],
    ["Open", "Termijn verstreken", "Uitstel gemeld", "Beantwoord"], "vraagStand");
}

// Kamervragen: vraag en antwoorden in één rij, zonder vraag het eerste antwoord; een verzoek is nooit open; links gaan naar die rij
{
  const stukken = [
    { id: "D1", zaak: "Z1", soort: "Schriftelijke vragen", datum: "2026-11-01", onderwerp: "Vraag over water" },
    { id: "D2", zaak: "Z1", soort: "Antwoord schriftelijke vragen", datum: "2026-11-20" },
    { id: "D4", zaak: "Z2", soort: "Antwoord schriftelijke vragen (nader)", datum: "2026-11-25", onderwerp: "Antwoord op vragen van het lid A.B. Jansen over lucht" },
    { id: "D3", zaak: "Z2", soort: "Antwoord schriftelijke vragen", datum: "2026-11-10", onderwerp: "Antwoord op vragen van het lid A.B. Jansen over lucht" },
    { id: "D5", zaak: "Z3", soort: "Brief regering", datum: "2026-11-12" }];
  const rijen = R.vraagRijen(stukken, [{ id: "V1", datum: "2026-11-30", antwoorden: [], ministeries: [] }], "2026-12-02");
  is(rijen.map((r) => [r.id, r.status]), [["V1", R.GEEN_ANTWOORD], ["D3", "Beantwoord"], ["D1", "Beantwoord"]], "vraagRijen");
  is(rijen[1].indieners, [{ naam: "Jansen" }], "vragensteller uit de titel");
  const rij = R.stukRij(stukken);
  is([rij(stukken[1]), rij(stukken[2]), rij(stukken[4])], [["kamervragen", "D1"], ["kamervragen", "D3"], ["kamerbrieven", "D5"]], "stukRij volgt vraagRijen");
}

// een mondelinge vraag (vragenuur) is dezelfde dag beantwoord en heeft geen termijn
{
  const [r] = R.vraagRijen([{ id: "M1", zaak: "Z9", soort: "Mondelinge vragen", datum: "2026-11-17", onderwerp: "Vraag in het vragenuur" }], [], "2026-12-02");
  is([r.status, r.mondeling, r.dagen], ["Beantwoord", true, null], "mondelinge vraag");
}

// agendabestand (assets/ics.js): tijden in winter- en zomertijd, inbreng als hele dag, dubbele naam weg, regels van hoogstens 75 bytes
{
  const ICS = require("../assets/ics.js"), uit = (x) => ICS.kalender([x], new Date("2026-12-22T10:00:00Z")).replace(/\r\n /g, "");
  const heeft = (tekst, ...delen) => delen.filter((d) => !tekst.includes(d));
  is(heeft(uit(ICS.item({ id: "p-2027-01-12", soort: "plenair", datum: "2027-01-12", tijd: "14:00", eind: "16:00", type: "Plenaire vergadering", titel: "Vragenuur, stemmingen" })),
    "UID:p-2027-01-12@milieuradar\r\nDTSTAMP:20261222T100000Z\r\n", "DTSTART:20270112T130000Z", "DTEND:20270112T150000Z", "SUMMARY:Plenaire vergadering: Vragenuur\\, stemmingen"), [], "ics: wintertijd");
  is(heeft(uit(ICS.item({ id: "s-2027-07-01", soort: "stemming", datum: "2027-07-01", tijd: "23:30", type: "Stemmingen", titel: "2 moties" })), "DTSTART:20270701T213000Z", "DTEND:20270701T223000Z"), [], "ics: zomertijd, zonder eind een uur");
  is(heeft(uit(ICS.item({ id: "s-2027-07-02", soort: "stemming", datum: "2027-07-02", tijd: "", type: "Stemmingen", titel: "1 motie" })), "DTSTART;VALUE=DATE:20270702", "DTEND;VALUE=DATE:20270703"), [], "ics: zonder tijd een hele dag");
  is(ICS.item({ id: "p-2027-01-19", soort: "plaatshouder", datum: "2027-01-19", tijd: "14:00" }), null, "ics: ongepubliceerde dinsdag niet");
  const a = { Nummer: "A1", Soort: "Procedurevergadering", Onderwerp: "Procedurevergadering commissie Klimaat en Groene Groei", Datum: "2027-01-19T17:00:00+01:00", Eindtijd: "2027-01-19T17:30:00+01:00", Voortouwnaam: "vaste commissie voor Klimaat en Groene Groei", agendapunten: [{ onderwerp: "Één lang agendapunt over geïntegreerde coördinatie, met veel meer dan vijfenzeventig bytes" }] };
  is(heeft(uit(ICS.item({ a })), "SUMMARY:Procedurevergadering commissie", "DTSTART:20270119T160000Z", "DTEND:20270119T163000Z"), [], "ics: activiteit");
  is(ICS.kalender([ICS.item({ a })]).split("\r\n").filter((r) => Buffer.byteLength(r) > 75), [], "ics: gevouwen");
  is(heeft(uit(ICS.activiteit({ ...a, Soort: "Inbreng schriftelijk overleg" })), "DTSTART;VALUE=DATE:20270119", "Uiterlijk 17:00\\n"), [], "ics: inbrengtermijn");
}

// vergaderingen zonder datum; bij plenaire debatten: aanvraagdatum uit de Noot, 12 weken voor dertigleden- en meerderheidsdebatten
{
  const act = (n, soort, noot, x = {}) => ({ Nummer: n, Soort: soort, Status: "Gepland", Voortouwafkorting: "TK", Onderwerp: n, Noot: noot, ...x });
  const acts = [act("A1", "Plenair debat (dertigledendebat)", 'Aangevraagd tijdens de <a href="x">Regeling van werkzaamheden</a> van 8 december 2026'),
    act("A2", "Plenair debat (tweeminutendebat)", "Toegevoegd tijdens de Regeling van werkzaamheden van 1 oktober 2026 (CD 30/9)"),
    act("A3", "Plenair debat (debat)", "Toegevoegd tijdens de Regeling van werkzaamheden van 1 september 2026"),
    act("A4", "Plenair debat (debat)", "Regeling van werkzaamheden van 2 december 2026", { Datum: "2026-12-16T10:00:00+01:00" }),
    act("A5", "Commissiedebat", null, { Voortouwafkorting: "I&W" }), act("A6", "Commissiedebat", null, { Status: "Verplaatst" }),
    act("A7", "Notaoverleg", null, { Onderwerp: "Klimaatadaptatie" }), act("A8", "Notaoverleg", null, { Onderwerp: "Klimaatadaptatie", Datum: "2027-02-08T10:00:00+01:00" })];
  const av = R.maak({ zaken: [], activiteiten: acts, wetstukken: {}, stemmingen: {} }, { act: () => [], alle: { act: () => [] } }).aangevraagd();
  is(av.map((i) => [i.a.Nummer, i.aangevraagd, i.vervalt]), [["A1", "2026-12-08", "2027-03-02"], ["A2", "2026-10-01", ""], ["A3", "2026-09-01", "2026-11-24"], ["A5", "", ""]], "aangevraagd: ook commissies, niet als dezelfde vergadering al een datum heeft");
}

// regels van de overzichten bij een agendapunt (overzichtAct, overzichtLink): alleen bij precies één treffer, nooit op tijd alleen
{
  const act = (n, soort, onderwerp, x = {}) => ({ Nummer: n, Soort: soort, Status: "Gepland", Onderwerp: onderwerp, ...x });
  const acts = [act("R1", "Rondetafelgesprek", "EU-pakket Klimaatweerbaarheid", { Datum: "2027-01-21T14:00:00+01:00" }),
    act("E1", "Commissiedebat", "Energieraad (formeel)", { Datum: "2027-03-10T13:00:00+01:00" }),
    act("V1", "Notaoverleg", "Nota Ruimte (tot nader order uitgesteld)", { Datum: "2026-12-16T16:00:00+01:00", Status: "Verplaatst" }),
    act("CD1", "Commissiedebat", "Grondbeleid"), act("TM1", "Plenair debat (tweeminutendebat)", "Tweeminutendebat Grondbeleid (CD 11/11)", { Noot: "Regeling van werkzaamheden van 1 december 2026" }),
    act("D1", "Plenair debat (debat)", "Debat over droogte in Nederland en de voorbereiding daarop voor de toekomst", { Noot: "Regeling van werkzaamheden van 1 december 2026" }),
    act("X1", "Commissiedebat", "Duplicaat titel nummer een"), act("X2", "Commissiedebat", "Duplicaat titel nummer een")];
  const r = R.maak({ zaken: [{ soort: "Wetgeving", dossiers: [{ nummer: 36935 }] }], activiteiten: acts, wetstukken: {}, stemmingen: {} }, { act: () => [], alle: { act: () => [] } });
  const nr = (l) => r.overzichtAct(l)?.Nummer || null;
  is(nr("do 21-01-2027 14.00 - 16.15 Rondetafelgesprek EU-pakket Klimaatweerbaarheid (IenW)"), "R1", "overzicht: met datum");
  is(nr("(ovb) do 21-01-2027 14.00 - 16.15: Rondetafelgesprek EU-pakket Klimaatweerbaarheid"), "R1", "overzicht: dubbele punt na de tijd");
  is(nr("do 21-01-2027 15.00 - 16.15 Rondetafelgesprek EU-pakket Klimaatweerbaarheid"), null, "overzicht: andere tijd");
  is(nr("Tweeminutendebat Grondbeleid (CD 11/11)"), "TM1", "overzicht: tweeminutendebat naast commissiedebat met dezelfde titel");
  is(nr("Commissiedebat Grondbeleid"), "CD1", "overzicht: commissiedebat naast tweeminutendebat");
  is(nr("8. Debat over droogte in Nederland en de voorbereiding daarop voor de toekomst (Bromet) (minister IenW)"), "D1", "overzicht: nummer en haakjes weg");
  is(nr("wo 10-03-2027 13.00 - 16.00 Wet open overheid"), null, "overzicht: geen soort");
  is(nr("wo 10-03-2027 13.00 - 16.00 Commissiedebat Wet open overheid"), null, "overzicht: zelfde tijd als een Energieraad is geen treffer");
  is(nr("Commissiedebat Duplicaat titel nummer een"), null, "overzicht: twee treffers");
  is(r.overzichtLink("do 21-01-2027 14.00 - 16.15 Rondetafelgesprek EU-pakket Klimaatweerbaarheid"), { href: "#agenda/a-R1" }, "overzichtLink: agenda");
  is(r.overzichtLink("woe 16-12-2026 16.00 - 21.00 Notaoverleg Nota Ruimte"), { href: "https://berthub.eu/tkconv/activiteit.html?nummer=V1", extern: true }, "overzichtLink: verplaatst naar tweedekamer.nl");
  is(r.overzichtLink("Tweeminutendebat Grondbeleid (CD 11/11)"), { href: "#agenda?aangevraagd=1&q=Tweeminutendebat%20Grondbeleid%20(CD%2011%2F11)" }, "overzichtLink: aangevraagd");
  is(r.overzichtLink("- 36 935 (Voorstel van wet van de leden Keijzer)")?.href, "#wetgeving/36935", "overzichtLink: Kamerstuk op de site");
  is(r.overzichtLink("- 36 992 (Wijziging van Boek 7)"), null, "overzichtLink: Kamerstuk niet op de site");
}

is(R.vervaltAangehouden({ uitslag: "aangehouden", besluiten: [{ soort: "Stemmen - aangehouden", datum: "2026-10-01" }, { soort: "Stemmen - aangehouden (al tijdens debat)", datum: "2026-12-09" }] }), "2027-03-03", "vervalt aangehouden motie");
{
  const rec = [{ naam: "Kerstreces", van: "2026-12-18", tot: "2027-01-11" }];
  is(R.naReces("2026-12-24", rec), "2027-01-12", "naReces binnen");
  is(R.naReces("2026-12-18", rec), "2027-01-12", "naReces eerste dag");
  is(R.naReces("2027-01-11", rec), "2027-01-12", "naReces laatste dag");
  is(R.naReces("2026-12-17", rec), "2026-12-17", "naReces ervoor");
  is(R.naReces("2027-01-12", rec), "2027-01-12", "naReces erna");
  is(R.recesOp("2026-12-25", rec)?.naam, "Kerstreces", "recesOp");
  is(R.recesOp("2026-12-25"), null, "recesOp zonder recessen");
  is(R.vervaltAangehouden({ uitslag: "aangehouden", besluiten: [{ soort: "Stemmen - aangehouden", datum: "2026-10-01" }] }, rec), "2027-01-12", "aangehouden vervalt na reces");
}
is(R.vervaltAangehouden({ uitslag: "aangenomen", besluiten: [] }), "", "niet aangehouden");

// achtergronddocumenten in een titel (docDelen): volledige titel zonder jaar, afkorting alleen in hoofdletters en niet WKR, editie van het genoemde jaar
{
  const docs = [{ id: "kev-2026", groep: "rapporten", titel: "Klimaat- en Energieverkenning 2026", afkorting: "KEV", eerder: [{ titel: "Klimaat- en Energieverkenning 2025" }] },
    { id: "wkr-x", groep: "rapporten", titel: "Advies X", afkorting: "WKR" }, { id: "mn", groep: "begroting", titel: "Miljoenennota 2027", afkorting: "MN" }];
  const dd = (t) => R.docDelen(t, docs).map(([i, n, a]) => [t.slice(i, n), a]);
  is(dd("Brief over de KEV 2025 en de kev"), [["KEV 2025", "#rapporten?open=kev-2026"]], "docDelen afkorting en editie");
  is(dd("Over de klimaat- en energieverkenning (KEV)").map((x) => x[0]), ["klimaat- en energieverkenning"], "docDelen titel, elk document één keer");
  is(dd("De WKR en de Miljoenennota 2030").map((x) => x[0]), ["Miljoenennota"], "docDelen WKR en MN niet, jaar zonder editie niet mee");
  is(dd("Gekev en KEVs"), [], "docDelen woordgrens");
}

// "Gaat over" (verwijzingen): wet, EU-recht (extern), achtergronddocument, elk adres één keer, zelf overgeslagen, op volgorde in de titel
{
  const reeksen = { wetten: [{ id: "wm", groep: "wet", titel: "Wet milieubeheer" }], docs: [{ id: "kev-2026", groep: "rapporten", titel: "Klimaat- en Energieverkenning 2026", afkorting: "KEV" }] };
  const v = (t, zelf) => R.verwijzingen(t, reeksen, zelf).map((x) => [x.tekst, x.adres, x.extern]);
  is(v("Wijziging van de Wet milieubeheer"), [["Wet milieubeheer", "#wetgeving/wetten/wm", false]], "verwijzingen wet");
  is(v("Wijziging van de Wet milieubeheer en Verordening (EU) 2018/1999").map((x) => [x[0], x[2]]), [["Wet milieubeheer", false], ["Verordening (EU) 2018/1999", true]], "verwijzingen EU-recht extern, op volgorde");
  is(v("Brief over de KEV 2026"), [["KEV 2026", "#rapporten?open=kev-2026", false]], "verwijzing achtergronddocument");
  is(v("Wijziging van de Wet milieubeheer en de Wet milieubeheer").length, 1, "verwijzingen: elk adres één keer");
  is(v("Wijziging van de Wet milieubeheer", "#wetgeving/wetten/wm"), [], "verwijzingen: zelf overgeslagen");
  is(v("Een titel zonder verwijzing"), [], "verwijzingen: niets");
}

// ontwerpen uit de Wetgevingskalender: fase, de voorhangbrief erbij in plaats van een eigen rij, en de consultatie als stap bij een wetsvoorstel
{
  const fase = (stappen, rest = {}, vandaag = "2026-12-22") => R.amvbFase({ ontwerp: true, kalender: "u", brieven: [], stappen, ...rest }, vandaag);
  is([fase({ start: "2026-12-01", eind: "2026-12-22" }), fase({ start: "2026-12-01", eind: "2026-12-21" }), fase({ start: "2027-01-05" }), fase({ start: "2026-12-01" }), fase({ start: "2026-10-01" }), fase({}), fase({}, { kalender: null }),
    fase({ start: "2026-12-01", eind: "2027-01-01", bijRvS: "2026-12-20" }), fase({ bijRvS: "2026-01-01", advies: "2026-02-01" }), fase({ eind: "2026-01-01" }, { brieven: [{ datum: "2026-12-10" }] })],
  ["In consultatie", "In voorbereiding", "In voorbereiding", "In consultatie", "In voorbereiding", "In voorbereiding", "In consultatie", "Bij Raad van State", "Advies uitgebracht", "In voorhang"], "fase van een ontwerp");
  const config = { voorhang: { woorden: ["voorhang"], niet: [] } }, brief = (id, datum) => ({ id, datum, soort: "Brief regering", onderwerp: `Voorhang ${id}` });
  const r = R.maak({ config, stukken: [brief("A", "2026-12-10"), brief("B", "2026-12-11")], zaken: [], activiteiten: [], stemmingen: {}, kalender: [
    { id: "WGK1", soort: "Amvb", titel: "Besluit A", stappen: { eind: "2026-01-01" }, datum: "2026-01-01", brieven: ["A"] }, { id: "WGK2", kamerstuk: "36000", stappen: { start: "2025-01-01", eind: "2025-02-01" }, link: "u" }] });
  is([r.ontwerpen("amvbs").map((x) => [x.id, x.datum, x.brieven.length]), r.ontwerpen("wetgeving"), r.voorhang().map((x) => x.id)], [[["WGK1", "2026-12-10", 1]], [], ["B"]], "ontwerpen en voorhang");
  // de wetten in een tekst: hele namen, de langste eerst, afkortingen precies zo geschreven, niet de klimaatwet van de EU of een ander land
  const wz = R.wetZoeker([{ id: "ww", titel: "Waterwet" }, { id: "dw", titel: "Drinkwaterwet" }, { id: "kw", titel: "Klimaatwet" }, { id: "ow", titel: "Omgevingswet" }, { id: "ab", titel: "Aanvullingswet bodem Omgevingswet" }, { id: "wm", titel: "Wet milieubeheer", afkorting: "Wm" }]);
  const wie = (t) => wz(t).map((x) => x[2]).join();
  is(["de Drinkwaterwet", "Waterwet en Drinkwaterwet", "de Europese klimaatwet", "de klimaatwet", "Nederlandse en Europese Klimaatwet, de Klimaatwet", "de Aanvullingswet bodem Omgevingswet", "artikel 8.40 Wm", "WM of wm", "Wm.B. Jansen", "Wet  milieubeheer"].map(wie),
    ["dw", "ww,dw", "", "kw", "kw", "ab", "wm", "", "", "wm"], "wetZoeker");
  const { genoemd } = require("../pipeline/wetteksten.js"), lang = `Dit is ${"heel ".repeat(100)}lang, met de Klimaatwet erin, en ${"nog ".repeat(100)}meer.`;
  is([...genoemd([["Volgens art. 2 van de Klimaatwet mag dit. Dat weet iedereen! De Klimaatwet en de Klimaatwet.", "De heer X", "PVV"]], wz)], [["kw", [["Volgens art. 2 van de Klimaatwet mag dit.", "De heer X", "PVV"], ["De Klimaatwet en de Klimaatwet.", "De heer X", "PVV"]]]], "genoemd: de zin met de wet, met spreker");
  const [kort] = genoemd([[lang]], wz).get("kw")[0];
  is([kort.length < 330, kort.includes("Klimaatwet"), kort.startsWith("… "), kort.endsWith(" …")], [true, true, true, true], "genoemd: een lange zin afgekapt rond de wet");
  // elk ontwerp staat op één pagina: Consultaties tot en met de laatste dag, daarna de pagina van zijn soort; de sluiting staat op de Agenda zolang hij open is
  const o = (id, soort, eind, rest = {}) => ({ id, soort, titel: id, stappen: { start: "2026-12-01", eind }, datum: "2026-12-01", brieven: [], ...rest });
  const q = R.maak({ config, stukken: [], zaken: [], activiteiten: [], stemmingen: {}, debatten: [], agenda: [], vandaag: "2026-12-23", kalender: [o("w1", "Wet", "2026-12-23"), o("w2", "Wet", "2026-12-22"), o("a1", "Amvb", "2027-01-01"), o("a2", "Amvb", "2026-12-22"),
    o("r1", "Regeling", "2027-01-02"), o("r2", "Regeling", "2026-12-22"), o("r3", "Regeling", "2027-01-02", { dicht: true })] }, T.tagsVoor(T.maak({ tags: {}, themas: {}, commissies: {} }), { stukken: [] }));
  is(["consultaties", "wetgeving", "amvbs"].map((t) => q.ontwerpen(t).map((x) => x.id)), [["w1", "a1", "r1"], ["w2"], ["a2", "r2", "r3"]], "ontwerpen: elk op één pagina");
  is([R.amvbFase(q.ontwerp("r2"), "2026-12-23"), R.amvbFase(q.ontwerp("a2"), "2026-12-23")], ["Consultatie gesloten", "In voorbereiding"], "fase na de consultatie");
  is(q.komend("2026-12-23").filter((i) => i.soort === "consultatie").map((i) => [i.datum, i.type, i.url]), [["2026-12-23", "Consultatie sluit", "#consultaties/w1"], ["2027-01-01", "Consultatie sluit", "#consultaties/a1"], ["2027-01-02", "Consultatie sluit", "#consultaties/r1"]], "consultaties in Komt eraan");
  is(r.wetStappen(wet({ gestartOp: "2026-01-01", besluiten: [] }), "2026-12-22").map((x) => [x.datum, x.soort, x.eind]), [["2025-01-01", "consultatie", "2025-02-01"], ["2026-01-01", "ingediend", undefined]], "consultatie bij een wetsvoorstel");
}
// AMvB in voorhang: brieven uit config.json ("voorhang"), een per onderwerp en dag, het voorvoegsel "Voorhang " weg
{
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "pipeline/config.json"), "utf8"));
  const brief = (id, onderwerp, datum, soort = "Brief regering") => ({ id, soort, onderwerp, datum });
  const stukken = [brief("1", "Voorhang ontwerpbesluit Omgevingsregeling", "2026-11-20"), brief("2", "Voorhang ontwerpbesluit Omgevingsregeling", "2026-11-20"),
    brief("3", "Voorhang ontwerpbesluit overslaan; kennisgeving overslaan", "2026-11-21"), brief("4", "Brief over het weer", "2026-11-22"), brief("5", "Voorhang AMvB", "2026-11-23", "Schriftelijke vragen")];
  const rijen = R.maak({ stukken, config }).voorhang();
  is(rijen.map((x) => [x.id, x.onderwerp, x.voorhang]), [["1", "Ontwerpbesluit Omgevingsregeling", true]], "voorhang: selectie, dubbele, uitsluiting, voorvoegsel");
  is(R.maak({ stukken }).voorhang(), [], "voorhang: zonder config niets");
  is(R.amvbFase({}, "2026-12-13"), "Vastgesteld", "amvbFase Staatsblad");
  const x = { voorhang: true, datum: "2026-11-15" }; // 15 nov + 28 dagen = 13 dec
  is([R.amvbFase(x, "2026-12-13"), R.amvbFase(x, "2026-12-14")], ["In voorhang", "Voorhang voorbij"], "amvbFase grens van 28 dagen");
}

// agenda-indeling: soort in het enkelvoud en de waarden van het filter Commissie
{
  const cd = { type: "Commissiedebat", a: { Voortouwnaam: "vaste commissie voor Klimaat en Groene Groei", Voortouwafkorting: "K&GG" } };
  is(R.commissieWaarden({ type: "Plenair debat", a: { Voortouwafkorting: "TK" } }), ["Plenair"], "commissieWaarden plenair");
  is(R.commissieWaarden(cd), ["Klimaat en Groene Groei"], "commissieWaarden commissiedebat");
  is(R.commissieWaarden({ type: "Plenair debat (wetgeving)", a: { Voortouwnaam: "vaste commissie voor Infrastructuur en Waterstaat", Voortouwafkorting: "I&W" } }), ["Plenair", "Infrastructuur en Waterstaat"], "commissieWaarden wetsbehandeling");
  is(R.soortTekst({ type: "Plenair debat" }), "Plenair debat", "soortTekst plenair debat");
  is(R.soortTekst({ type: "Tweeminutendebat" }), "Tweeminutendebat", "soortTekst meervoud naar enkelvoud");
  is(R.soortTekst({ type: "Plenair debat (wetgeving)" }), "Wetsbehandeling", "soortTekst wetsbehandeling");
  is([R.soortTekst({ type: "Notaoverleg" }), R.soortTekst({ type: "Wetgevingsoverleg" })], ["Notaoverleg", "Wetgevingsoverleg"], "soortTekst NO/WGO houdt eigen naam");
  is(R.soortTekst({ type: "Mijlpaal", soort: "mijlpaal" }), "Mijlpaal", "soortTekst eigen mijlpaal");
}

const M = R.maak(data, {}), toegestaan = new Set([...R.WET_FASEN.slice(0, 3).map((f) => f[0].toLowerCase() + f.slice(1)), "Eerste Kamer", ...R.AFGEDAAN]);
const wetten = data.zaken.filter((z) => /wetgeving/i.test(z.soort));
for (const z of wetten) if (!toegestaan.has(M.wetStatus(z))) { fout++; console.log(`FOUT status ${z.nummer}: ${M.wetStatus(z)}`); }

// onderwerpen (assets/tags.js, data/tags.json)
{
  const lees = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", p), "utf8"));
  const regels = lees("data/tags.json"), slugs = T.TAGS.map((t) => t.slug);
  is(slugs.length, 38, "38 onderwerpen");
  is(new Set(slugs).size, slugs.length, "onderwerpen: slugs uniek");
  is(T.TAGS.filter((t) => T.THEMAS.filter((th) => th.slug === t.thema).length !== 1).map((t) => t.slug), [], "elk onderwerp hoort bij precies één thema");
  is(Object.keys(regels.tags), slugs, "tags.json heeft de slugs van TAGS, in dezelfde volgorde");
  let kapot = [];
  for (const [s, r] of Object.entries(regels.tags)) for (const x of [...r.trefwoorden, ...r.dossiers, ...(r.vangnet || [])]) { try { new RegExp(x); } catch (e) { kapot.push(`${s}: ${x}`); } }
  is(kapot, [], "elke regel is een geldige reguliere expressie");
  for (const [bestand, lijst] of [["data/achtergrond.json", lees("data/achtergrond.json").documenten], ["data/rapporten.json", Object.values(lees("data/rapporten.json").beoordeeld || {})]]) {
    is((lijst || []).filter((d) => "themas" in d).length, 0, `${bestand}: geen veld themas meer`);
    is((lijst || []).flatMap((d) => d.tags || []).filter((t) => !slugs.includes(t) && !T.THEMAS.some((th) => th.slug === t)), [], `${bestand}: elke tag bestaat`);
  }
  const E = T.maak(regels);
  {
    const TH = T.tagsVoor(E, { stukken: [] }), pv = (afk, ap = []) => ({ Nummer: "P" + afk, Soort: "Procedurevergadering", Onderwerp: "Procedurevergadering", Voortouwafkorting: afk, agendapunten: ap });
    is(Object.values(regels.commissies).filter((th) => !T.THEMAS.some((t) => t.slug === th)), [], "tags.json: elke commissie wijst naar een thema");
    is([TH.act(pv("K&GG")), TH.alle.act(pv("K&GG"))], [[], ["energie-klimaat"]], "vergadering zonder onderwerp: thema van de commissie, zonder tag");
    is(TH.alle.act(pv("BiZa")), ["sectoroverstijgend"], "Binnenlandse Zaken zonder onderwerp: sectoroverstijgend");
    is(TH.alle.act(pv("SZW")), [], "commissie zonder thema: geen onderwerp");
  }
  is(E.voor("Motie over het stroomnet", []), ["stroomnet"], "onderwerp: trefwoord in de titel");
  is(E.voor("Debat", ["Netcongestie en het stroomnet", "Iets anders"]), [], "onderwerp: een agendapunt is niet genoeg");
  is(E.voor("Debat", ["Netcongestie en het stroomnet", "Aansluiten op het net"]), ["stroomnet"], "onderwerp: twee agendapunten");
  is(E.voor("Brief over de warmtewet", [], ["32813 Klimaatwet"]), ["klimaatbeleid", "warmte-en-isolatie"], "onderwerp: dossier naast een trefwoord in de titel");
  is(E.voor("Verslag", [], ["21501-08 Milieuraad"]), ["europa"], "onderwerp: 21501-08 geeft europa");
  is(E.voor("Verslag", [], ["121501 Iets"]), [], "onderwerp: dossiernummer alleen aan het begin");
  is(E.voor("Vragen over een fietspad", []), ["verkeer"], "onderwerp: fiets");
  is(E.voor("Motie over de energietransitie", []), ["klimaatbeleid"], "thema: brede term zonder enige tag geeft de vangnettag");
  is(E.voor("Motie over energie en het stroomnet", []), ["stroomnet"], "thema: niet apart als een van zijn tags past");
  is(E.voor("Brief over milieu en energie", []), ["klimaatbeleid"], "thema: zwakke term alleen als niets anders past");
  is(E.voor("Brief over het milieu", []), [], "thema: de naam van een thema is nooit een tag");
  is(E.voorstel("Energieraad", []).tags, ["europa"], "thema: geen vangnettag naast een andere tag");
  is(E.voorstel("Energieraad", []).alle, ["europa", "energie-klimaat", "sectoroverstijgend"], "thema: de brede term telt wel voor het thema");
  is(E.voor("Blanco verslag", [], ["36945-J Jaarverslag en slotwet Deltafonds 2025"]), ["klimaatadaptatie"], "vangnet: fonds");
  is(E.voor("Motie over de kosten per regeling", [], ["37020-XIV Vaststelling van de begrotingsstaten van LVVN"]), ["begroting-en-belastingen"], "vangnet: begroting");
  is(E.voor("Motie over het stroomnet", [], ["37020-XIV Vaststelling van de begrotingsstaten van LVVN"]), ["stroomnet"], "vangnet: begroting telt niet naast een tag");
  is(Object.values(regels.themas).map((t) => t.vangnet).filter((t) => t && !slugs.includes(t)), [], "vangnet: elke tag bestaat");
  is(E.voor("Verslag", [], ["99999 Wijziging van de wet over energie"]), ["klimaatbeleid"], "thema: dossiertitel als de tekst niets oplevert");
  is(E.voor("Brief over de agenda", [], ["99999 Overleg"]), [], "onderwerp: geen treffer geeft []");
}

// vervolg op een aangenomen motie en de status van een toezegging
{
  const m = (dag, vervolg, uitslag = "aangenomen") => R.vervolgStand({ uitslag, vervolg, stemtelling: { datum: dag } }, "2026-12-22");
  is([m("2026-06-25", []), m("2026-06-24", []), m("2026-09-24", []), m("2026-09-22", []), m("2026-01-10", [{ id: "x" }]), m("2026-01-10", [], "verworpen"), m("2026-01-10", undefined)],
    ["Geen brief na 90 dagen", "Geen brief na 180 dagen", "", "Geen brief na 90 dagen", "Brief", "", ""], "vervolgStand");
  const t = (status, termijn, brieven = [], eigen) => R.toezeggingStand({ status, termijn, brieven }, eigen, "2026-12-22");
  is([t("Openstaand", "2026-12-21"), t("Openstaand", "2026-12-22"), t("Openstaand", null), t("Openstaand", "2026-07-31", [], ["2026D1"]), t("Openstaand", "2026-07-31", [{ id: "x" }]), t("Deels Afgedaan", "2026-07-31"), t("Afgedaan", "2026-07-31")],
    ["Termijn verstreken", "Openstaand", "Openstaand", "Openstaand", "Openstaand", "Deels afgedaan", "Afgedaan"], "toezeggingStand");
}

// Kamerstukdossiers (MRTags.dossiers)
{
  const t = (x) => T.dossierTitel(x);
  is(t("Vaststelling van de begrotingsstaten van het Ministerie van Landbouw, Visserij, Voedselzekerheid en Natuur (XIV) en het Diergezondheidsfonds (F) voor het jaar 2027"), "Begroting Landbouw, Visserij, Voedselzekerheid en Natuur en het Diergezondheidsfonds 2027", "dossierTitel ministerie");
  is(t("Vaststelling van de begrotingsstaten van Klimaat en Groene Groei (XXIII) voor het jaar 2027"), "Begroting Klimaat en Groene Groei 2027", "dossierTitel zonder 'het Ministerie van'");
  is(t("Vaststelling van de begrotingsstaat van het Deltafonds voor het jaar 2027"), "Begroting Deltafonds 2027", "dossierTitel fonds");
  is(t("Wijziging van de begrotingsstaat van het Deltafonds voor het jaar 2026 (wijziging samenhangende met de Voorjaarsnota)"), "Wijziging van de begrotingsstaat van het Deltafonds voor het jaar 2026 (wijziging samenhangende met de Voorjaarsnota)", "dossierTitel past niet");
  is([T.dossierNr({ nummer: "37020 XIV" }), T.dossierNr({ nummer: 37020, toevoeging: "XIV" })], ["37020-XIV", "37020-XIV"], "dossierNr Eerste en Tweede Kamer gelijk");
  // een nieuwe documentsoort van de Kamer moet eerst een naam krijgen in STUK_SOORT (tags.js); een schriftelijk overleg is een vergadering
  is([...new Set(JSON.parse(fs.readFileSync(path.join(__dirname, "../data/tk/stukken.json"))).map((s) => T.stukSoort(s).split(",")[0]))].filter((x) => !["Kamerbrief", "Kamervraag", "Commissievraag", "Schriftelijk overleg"].includes(x)), [], "documentsoorten: elk stuk heeft een soort uit de vaste lijst");
  const k = (nummer, toevoeging) => [{ nummer, toevoeging, titel: "x" }];
  is([...T.dossiers({ zaken: [{ soort: "Wetgeving", dossiers: k(37020, "XIV") }, { soort: "Motie", dossiers: k(37020, "XXIII") }], stukken: [{ kamer: "Eerste Kamer", dossiers: k("37020 XIV") }] }).values()].map((d) => [d.nr, d.aantal, d.wet]), [["37020-XIV", 2, true], ["37020-XXIII", 1, false]], "dossiers: alleen het eigen nummer van een wetsvoorstel");
  const stukken = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/tk/stukken.json"), "utf8")), alle = { zaken: data.zaken, stukken };
  const ds = T.dossiers(alle), uit = [], bestanden = [...data.zaken, ...stukken];
  // elk dossier van een zaak of stuk staat in de lijst; het aantal is de som van de tabellen op zijn pagina (assets/dossiers.js)
  for (const x of bestanden) for (const d of x.dossiers || []) if (!ds.has(T.dossierNr(d))) uit.push(T.dossierNr(d));
  const tabellen = [data.zaken.filter((z) => z.soort === "Amendement"), data.zaken.filter((z) => z.soort === "Motie"), stukken.filter(R.isBrief), R.vraagRijen(stukken, [], "2026-12-15")];
  for (const d of ds.values()) { const n = tabellen.flat().filter((x) => T.inDossier(x, d.nr)).length; if (!d.wet && n !== d.aantal) uit.push(`${d.nr}: ${n} in de tabellen, ${d.aantal} geteld`); }
  is(uit, [], "dossiers compleet en aantallen gelijk");
  // onderwerpen van een dossier: alles van titel en bestanden telt voor het filter; een rij toont die van de titel of van een kwart van de bestanden
  const kern = T.maak({ tags: { stikstof: { trefwoorden: ["stikstof"] }, mest: { trefwoorden: ["mest"] }, water: { trefwoorden: ["water"] } } });
  const brief = (id, titel) => ({ id, soort: "Brief regering", titel, onderwerp: titel, dossiers: k(1) }), d5 = { stukken: ["mest", "mest", "mest", "mest", "stikstof"].map((x, i) => brief("D" + i, x)) };
  const dt = T.tagsVoor(kern, d5), rij = { nr: "1", titel: "Water", officieel: "Water" };
  is([dt.dossier(rij), dt.alle.dossier(rij).filter((x) => ["stikstof", "mest", "water"].includes(x)).sort()], [["mest", "water"], ["mest", "stikstof", "water"]], "onderwerpen van een dossier uit titel en bestanden");
}

console.log(fout ? `regelstest: ${fout} fout(en)` : `regelstest: goed (${wetten.length} wetsvoorstellen)`);
process.exit(fout ? 1 : 0);
