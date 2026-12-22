#!/usr/bin/env node
/* Maakt data/agenda.ics: een agendafeed (iCalendar) met geplande en recente Kameractiviteiten en mijlpalen met een vaste datum.
   Abonneer in Google Agenda, Apple Agenda of Outlook op:
     https://tobiasraucher.github.io/milieubeleid-checker/data/agenda.ics
   Hoe een item eruitziet staat in assets/ics.js, net als voor "Download agenda" op de site; hier alleen welke items.
   Wordt gedraaid door de GitHub Action na fetch_tk.py, of lokaal:  node pipeline/maak_ics.js */
const fs = require("fs");
const path = require("path");
const T = require("../assets/tags.js");
const ICS = require("../assets/ics.js");

const ROOT = path.join(__dirname, "..");
const lees = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));

const data = { activiteiten: lees("data/tk/activiteiten.json"), agenda: lees("data/agenda.json").items || [], stukken: lees("data/tk/stukken.json"), begrotingen: lees("data/tk/begrotingen.json"), debatten: lees("data/debatten.json").debatten || [] };
const samenvatting = T.samenvattingPerActiviteit(data.debatten), vanaf = new Date(Date.now() - 60 * 864e5);
const items = [
  ...data.activiteiten.filter((a) => ["Gepland", "Uitgevoerd"].includes(a.Status) && a.Datum && new Date(a.Datum) >= vanaf).map((a) => ICS.activiteit(a, samenvatting.get(a.Nummer))),
  // eigen mijlpalen met een vaste datum (bv. deadlines), niet als ze al als Kameractiviteit bestaan
  ...T.eigenAgenda(data).filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.datum || "") && i.datum >= vanaf.toISOString().slice(0, 10)).map(ICS.mijlpaal),
];
fs.writeFileSync(path.join(ROOT, "data", "agenda.ics"), ICS.kalender(items));
console.log(`agenda.ics: ${items.length} items`);
