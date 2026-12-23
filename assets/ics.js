/* MilieuRadar: de Agenda als agendabestand (iCalendar, RFC 5545), voor Google Agenda, Apple Agenda en Outlook.
   Eén code voor "Download agenda" op de Agenda (window.MRIcs) en voor data/agenda.ics (pipeline/maak_ics.js, in node). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./tags.js"), require("./regels.js"));
  else root.MRIcs = factory(root.MRTags, root.MRRegels);
})(typeof self !== "undefined" ? self : this, function (MRTags, MRRegels) {
  "use strict";
  const { typeNaam } = MRTags, { commissieNaam, tijdNL } = MRRegels;
  const SITE = "https://tobiasraucher.github.io/milieubeleid-checker/";

  const esc = (t) => String(t ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r/g, "").replace(/\n/g, "\\n");
  const bytes = (t) => new TextEncoder().encode(t).length;
  // regels langer dan 75 bytes vouwen
  function vouw(regel) {
    if (bytes(regel) <= 75) return regel;
    const delen = [];
    let huidig = "";
    for (const ch of regel) {
      if (bytes(huidig + ch) > (delen.length ? 74 : 75)) { delen.push(huidig); huidig = ""; }
      huidig += ch;
    }
    return [...delen, huidig].join("\r\n ");
  }
  const utc = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const kaal = (dag) => dag.replace(/-/g, "");
  const plusUur = (iso, n) => new Date(Date.parse(iso) + n * 36e5).toISOString();
  const dagErna = (dag) => { const d = new Date(dag + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
  // Nederlandse tijd ("2027-01-12", "14:00") als tijdstip: winter- of zomertijd is de verschuiving waarbij de klok weer klopt
  const vanNL = (dag, tijd) => [1, 2].map((u) => plusUur(`${dag}T${tijd}:00Z`, -u)).find((iso) => tijdNL(iso) === tijd);
  // "Tweeminutendebat: Tweeminutendebat Natuur" zegt twee keer hetzelfde
  const naam = (type, titel) => ((titel || "").toLowerCase().startsWith(type.toLowerCase()) ? titel : `${type}: ${titel || ""}`).trim();

  // van en tot: tijdstippen, of alleen van als dag (JJJJ-MM-DD) voor een hele dag
  const item1 = ({ uid, van, tot, titel, tekst, plek, url, vrij }) => ["BEGIN:VEVENT", `UID:${uid}@milieuradar`,
    ...(tot ? [`DTSTART:${utc(van)}`, `DTEND:${utc(tot)}`] : [`DTSTART;VALUE=DATE:${kaal(van)}`, `DTEND;VALUE=DATE:${kaal(dagErna(van))}`]),
    vouw(`SUMMARY:${esc(titel)}`), vouw(`DESCRIPTION:${esc(tekst.filter(Boolean).join("\n"))}`),
    ...(plek ? [vouw(`LOCATION:${esc(plek)}`)] : []), ...(url ? [vouw(`URL:${url}`)] : []), vrij ? "TRANSP:TRANSPARENT" : "STATUS:CONFIRMED", "END:VEVENT"];

  // een Kameractiviteit; sam: de samenvatting erbij, als die er is
  function activiteit(a, sam) {
    const van = a.Aanvangstijd || a.Datum, punten = (a.agendapunten || []).map((p) => p.onderwerp).filter(Boolean);
    const inbreng = MRRegels.isInbreng(a), heleDag = inbreng || van.slice(11, 16) === "00:00"; // inbrengtermijn: de tijd is het einde, dus een hele dag
    return item1({ uid: a.Nummer, van: heleDag ? van.slice(0, 10) : van, tot: heleDag ? "" : a.Eindtijd || plusUur(van, 2), titel: naam(typeNaam(a.Soort), a.Onderwerp),
      tekst: [inbreng && van.slice(11, 16) !== "00:00" && `Uiterlijk ${tijdNL(van)}`, commissieNaam(a), sam && `Samenvatting: ${SITE}#agenda/d-${sam.id}`, a.tkLink && `Tweede Kamer: ${a.tkLink}`,
        punten.length && "Agendapunten:\n- " + punten.slice(0, 15).join("\n- ")],
      plek: a.zaal || a.Locatie, url: a.tkLink });
  }
  // een eigen mijlpaal (data/agenda.json) met een vaste dag
  const mijlpaal = (i) => item1({ uid: `${i.datum}-${i.titel || ""}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60), van: i.datum, titel: `${i.type || "Mijlpaal"}: ${i.titel || ""}`,
    tekst: [`Volgens ${i.bron || "bron"}${i.artikel ? ", " + i.artikel : " van " + i.brondatum}: ${i.citaat || ""}`, i.url], url: i.url, vrij: true });
  // een item van de Agenda (MRRegels tijdlijn() en stemItems()); null als het niet in een agenda hoort: een dinsdag waarvan de Kamer de agenda nog niet heeft gepubliceerd
  function item(i) {
    if (i.a) return activiteit(i.a, i.sam);
    if (i.soort === "mijlpaal") return mijlpaal(i);
    if (i.soort === "plaatshouder") return null;
    const van = i.tijd && vanNL(i.datum, i.tijd), url = SITE + (i.soort === "consultatie" ? i.url : `#agenda/${i.id}`);
    return item1({ uid: i.id, van: van || i.datum, tot: van && (i.eind ? vanNL(i.datum, i.eind) : plusUur(van, 1)), titel: naam(i.type, i.titel), tekst: [i.commissie, url], url });
  }
  // het hele bestand; items: wat activiteit(), mijlpaal() en item() teruggeven
  function kalender(items, nu = new Date()) {
    const stempel = `DTSTAMP:${utc(nu.toISOString())}`;
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//milieuradar//Agenda//NL", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "X-WR-CALNAME:milieuradar", vouw(`X-WR-CALDESC:${esc("Kameractiviteiten over milieu, klimaat, energie, water en natuur (milieuradar)")}`),
      "X-WR-TIMEZONE:Europe/Amsterdam", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H",
      ...items.flatMap(([begin, uid, ...rest]) => [begin, uid, stempel, ...rest]), "END:VCALENDAR"].join("\r\n") + "\r\n";
  }
  return { activiteit, mijlpaal, item, kalender };
});
