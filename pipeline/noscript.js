#!/usr/bin/env node
/* MilieuRadar: schrijft de lijst van thema's en hun onderwerpen met tellingen in het <noscript>-blok van index.html,
   zodat de indeling ook zonder JavaScript leesbaar is. Draait in de Action na fetch_tk.py; los: node pipeline/noscript.js
   Met --zonder: schrijft niets, meldt alleen hoeveel items geen onderwerp hebben (voor controle.py).
   Tellingen komen uit dezelfde bron als de pagina Onderwerpen (MRTags.bronItems + data/tags.json).
   Bekende beperking: zonder JavaScript werken de hash-links (#onderwerpen/<slug>) niet, dus de lijst heeft geen links. */
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../assets/tags.js");

const ROOT = path.join(__dirname, "..");
const lees = (p, fb) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8")); } catch (e) { return fb; } };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const nl = (n) => n.toLocaleString("nl-NL");

const data = {
  zaken: lees("data/tk/zaken.json", []), stukken: lees("data/tk/stukken.json", []), verzoeken: lees("data/tk/verzoeken.json", []), activiteiten: lees("data/tk/activiteiten.json", []),
  debatten: lees("data/debatten.json", { debatten: [] }).debatten, agenda: lees("data/agenda.json", { items: [] }).items,
  kerndocumenten: lees("data/kerndocumenten.json", {}), begrotingen: lees("data/tk/begrotingen.json", []), rapporten: lees("data/rapporten.json", {}),
};
const T = M.maak(lees("data/tags.json", {}));
const TH = M.tagsVoor(T, data);
const per = new Map([...M.THEMAS, ...M.TAGS].map((t) => [t.slug, []]));
let zonder = 0;
const gezien = new Set();
for (const x of M.bronItems(data)) {
  if (gezien.has(x.sleutel)) continue;
  gezien.add(x.sleutel);
  if (!TH.item(x).length) zonder++;
  for (const s of TH.alle.item(x)) per.get(s).push(x);
}
if (process.argv.includes("--zonder")) {
  console.log(`${nl(zonder)} van ${nl(gezien.size)} items zonder onderwerp (${(zonder / gezien.size * 100).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%); regels in data/tags.json`);
  process.exit(0);
}
const telRegel = (l) => M.SOORTEN.map((s) => { const n = l.filter((x) => x.soort === s.code).length; return n ? `${nl(n)} ${n === 1 ? s.een : s.veel}` : ""; }).filter(Boolean).join(" · ");

const IN = "        ";
const blok = [
  `${IN}<p class="note">milieuradar heeft JavaScript nodig om alle gegevens te tonen. Hieronder de thema's en hun onderwerpen met het aantal items.</p>`,
  `${IN}<h2>Onderwerpen</h2>`,
  `${IN}<ul class="noscript-onderwerpen">`,
  ...M.THEMAS.map((t) => { const l = per.get(t.slug), tags = M.TAGS.filter((x) => x.thema === t.slug); return `${IN}  <li><b>${esc(t.label)}</b>: ${l.length ? `${nl(l.length)} ${l.length === 1 ? "item" : "items"} (${esc(telRegel(l))})` : "nog geen items"}. ${esc(t.description)}${tags.length > 1 ? ` Onderwerpen: ${tags.map((x) => `${esc(x.label)} (${nl(per.get(x.slug).length)})`).join(", ")}.` : ""}</li>`; }),
  `${IN}</ul>`,
  `${IN}<h2>Dossiers</h2>`,
  `${IN}<p>${nl([...M.dossiers(data).values()].filter((d) => !d.wet).length)} officiële Kamerstukdossiers met minstens één bestand op deze site.</p>`,
].join("\n");

const pad = path.join(ROOT, "index.html");
const html = fs.readFileSync(pad, "utf8");
const re = /(<!-- onderwerpen:begin[^>]*-->)[\s\S]*?(\n[ \t]*<!-- onderwerpen:end -->)/;
if (!re.test(html)) { console.error("Markers <!-- onderwerpen:begin --> en <!-- onderwerpen:end --> niet gevonden in index.html"); process.exit(1); }
const nieuw = html.replace(re, (_, a, b) => `${a}\n${blok}${b}`);
if (nieuw !== html) { fs.writeFileSync(pad, nieuw); console.log("noscript-lijst bijgewerkt"); } else console.log("noscript-lijst ongewijzigd");
