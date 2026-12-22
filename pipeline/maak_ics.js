#!/usr/bin/env node
/* Maakt data/agenda.ics: een agendafeed (iCalendar) met geplande en recente Kameractiviteiten en mijlpalen met een vaste datum.
   Abonneer in Google Agenda, Apple Agenda of Outlook op:
     https://tobiasraucher.github.io/milieubeleid-checker/data/agenda.ics
   Dezelfde regels als de site (assets/tags.js, assets/regels.js): naam van de soort, commissie, samenvatting, ontdubbeling.
   Wordt gedraaid door de GitHub Action na fetch_tk.py, of lokaal:  node pipeline/maak_ics.js */
const fs = require("fs");
const path = require("path");
const T = require("../assets/tags.js");
const R = require("../assets/regels.js");

const ROOT = path.join(__dirname, "..");
const SITE = "https://tobiasraucher.github.io/milieubeleid-checker/";
const lees = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));

const esc = (t) => String(t ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r/g, "").replace(/\n/g, "\\n");
// regels langer dan 75 bytes vouwen (RFC 5545)
function vouw(regel) {
  if (Buffer.byteLength(regel) <= 75) return regel;
  const delen = [];
  let huidig = "";
  for (const ch of regel) {
    if (Buffer.byteLength(huidig + ch) > (delen.length ? 74 : 75)) { delen.push(huidig); huidig = ""; }
    huidig += ch;
  }
  delen.push(huidig);
  return delen.join("\r\n ");
}
const utc = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
const plusUur = (iso, n) => new Date(Date.parse(iso) + n * 36e5).toISOString();
const dagPlus = (dag, n) => { const d = new Date(dag + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function main() {
  const data = { activiteiten: lees("data/tk/activiteiten.json"), agenda: lees("data/agenda.json").items || [], stukken: lees("data/tk/stukken.json"), begrotingen: lees("data/tk/begrotingen.json"), debatten: lees("data/debatten.json").debatten || [] };
  const samenvatting = T.samenvattingPerActiviteit(data.debatten);
  const nu = new Date(), vanaf = new Date(nu - 60 * 864e5), stempel = utc(nu.toISOString());
  const r = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//milieuradar//Agenda//NL", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:milieuradar", "X-WR-CALDESC:Kameractiviteiten over milieu\\, klimaat\\, energie\\, water en natuur (milieuradar)",
    "X-WR-TIMEZONE:Europe/Amsterdam", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const a of data.activiteiten) {
    if (!["Gepland", "Uitgevoerd"].includes(a.Status) || !a.Datum || new Date(a.Datum) < vanaf) continue;
    const begin = a.Aanvangstijd || a.Datum, eind = a.Eindtijd || plusUur(begin, 2);
    const tekst = [R.commissieNaam(a)], sam = samenvatting.get(a.Nummer);
    if (sam) tekst.push(`Samenvatting: ${SITE}#agenda/d-${sam.id}`);
    if (a.tkLink) tekst.push(`Tweede Kamer: ${a.tkLink}`);
    const punten = (a.agendapunten || []).map((ap) => ap.onderwerp).filter(Boolean);
    if (punten.length) tekst.push("Agendapunten:\n- " + punten.slice(0, 15).join("\n- "));
    // inbrengtermijnen: de tijd is het einde van de termijn, dus een hele dag
    const heleDag = begin.slice(11, 16) === "00:00" || (a.Soort || "").startsWith("Inbreng");
    r.push("BEGIN:VEVENT", `UID:${a.Nummer}@milieuradar`, `DTSTAMP:${stempel}`,
      ...(heleDag ? [`DTSTART;VALUE=DATE:${begin.slice(0, 10).replace(/-/g, "")}`] : [`DTSTART:${utc(begin)}`, `DTEND:${utc(eind)}`]),
      vouw(`SUMMARY:${esc(`${T.typeNaam(a.Soort)}: ${a.Onderwerp || ""}`)}`), vouw(`DESCRIPTION:${esc(tekst.join("\n"))}`));
    if (a.zaal || a.Locatie) r.push(vouw(`LOCATION:${esc(a.zaal || a.Locatie)}`));
    if (a.tkLink) r.push(vouw(`URL:${a.tkLink}`));
    r.push("STATUS:CONFIRMED", "END:VEVENT");
  }
  // eigen mijlpalen met een vaste datum (bv. deadlines), niet als ze al als Kameractiviteit bestaan
  for (const i of T.eigenAgenda(data)) {
    const d = i.datum || "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < vanaf.toISOString().slice(0, 10)) continue;
    const uid = `${d}-${i.titel || ""}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
    r.push("BEGIN:VEVENT", `UID:${uid}@milieuradar`, `DTSTAMP:${stempel}`, `DTSTART;VALUE=DATE:${d.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${dagPlus(d, 1).replace(/-/g, "")}`,
      vouw(`SUMMARY:${esc(`${i.type || "Mijlpaal"}: ${i.titel || ""}`)}`));
    r.push(vouw(`URL:${i.url}`), vouw(`DESCRIPTION:${esc(`Volgens ${i.bron || "bron"}${i.artikel ? ", " + i.artikel : " van " + i.brondatum}: ${i.citaat || ""}\n${i.url}`)}`));
    r.push("TRANSP:TRANSPARENT", "END:VEVENT");
  }
  r.push("END:VCALENDAR");
  fs.writeFileSync(path.join(ROOT, "data", "agenda.ics"), r.join("\r\n") + "\r\n");
  console.log(`agenda.ics: ${r.filter((x) => x === "BEGIN:VEVENT").length} items`);
}

main();
