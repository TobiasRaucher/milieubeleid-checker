/* MilieuRadar: de pagina Agenda (#agenda): een tijdlijn van geplande en uitgevoerde vergaderingen met samenvattingen,
   eigen mijlpalen en plenaire stemmingen; plus "Komt eraan" op de voorpagina en de themapagina's.
   De items komen uit MRRegels (S.regels.tijdlijn); filters zoals de tabellen (assets/tabel.js). Laadt na tabel.js. */
(function () {
  "use strict";
  const { S, $, esc, VANDAAG, MAANDEN_KORT, WEEKDAGEN, fmtDatum, fmtKort, dagKop, bronSpan, nl, hoofd, uitslagPill, soortTag, extLink, zaakVanNr, actVanNr, verslagVan, ppVanId, ppBij, minderBeweging, opsomming, telwoord, gaatOverHtml, stemStatus, tagChips, statusPill, onthoud, indienerKort, eersteIndiener, naamFractie, appreciatie, stukHref, dagKort } = window.MRKern;
  // tijd van een agendaregel: een bereik "10:00–14:00"; een inbrengtermijn ("tot 14:00" in de regels) leest als "uiterlijk 14:00"
  const tijdTekst = (i) => (i.tijd || "").startsWith("tot ") ? "uiterlijk " + i.tijd.slice(4) : (i.tijd || "") + (i.tijd && i.eind ? "–" + i.eind : "");
  const tijdHtml = (i) => (i.tijd || "").startsWith("tot ") ? `<span class="tl-pre">uiterlijk</span> ${esc(i.tijd.slice(4))}`
    : esc(i.tijd || "") + (i.tijd && i.eind ? `<span class="tl-eind">–${esc(i.eind)}</span>` : "");
  const { dagNL, korteTitel, kamerstuk, tkUrl, motieHref, wetHref, AGENDA_TYPES, AGENDA_TYPE_GROEP, agendaType } = window.MRTags;
  const { plusDagen, recesOp, tijdNL, opK, commissieNaam, soortTekst, commissieWaarden, COMMISSIES_VAST } = window.MRRegels;
  const { docRegel } = window.MRDocument;
  const { nlSort, hashQuery, tabelStaat, tabelQuery, tabelPast, tabelGefilterd, werkbalk, tekenWerkbalk, bindWerkbalk, meldAantal } = window.MRTabel;
  // alleen de Agenda gebruikt deze
  let _stukId = null;
  const stukVanId = (id) => (_stukId ||= new Map((S.data.stukken || []).map((x) => [x.id, x]))).get(id);
  const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  function indienersTekst(z) {
    const eerste = eersteIndiener(z);
    if (!eerste) return "";
    const mede = z.indieners.length - 1;
    return `${naamFractie(eerste)}${mede > 0 ? ` c.s. (+${mede})` : ""}`;
  }
  const motieA = (z, extern) => (z && (z.soort === "Motie" || z.soort === "Amendement")
    ? `<a href="${esc(motieHref(z))}">`
    : `<a href="${esc(extern)}" target="_blank" rel="noopener">`);
  // commissiedebat <-> tweeminutendebat (S.regels.tweeminuten): link naar het andere debat; een nog niet ingepland tweeminutendebat naar Aangevraagd
  function tweeminutenSpan(a) {
    if (!a) return "";
    const { cd, tmds } = S.regels.tweeminuten(a.Nummer);
    if (cd) return `<span>Na commissiedebat van <a href="#agenda/a-${esc(cd.Nummer)}">${dagKort(dagNL(new Date(cd.Datum)))}</a></span>`;
    const t = tmds[0];
    if (!t) return "";
    return `<span>${t.Datum ? `Tweeminutendebat <a href="#agenda/a-${esc(t.Nummer)}">${dagKort(dagNL(new Date(t.Datum)))}</a>` : `<a href="#agenda?aangevraagd=1">Tweeminutendebat aangevraagd</a>`}</span>`;
  }

  // de tag toont het echte type; de link filtert op de vaste optie waar het onder valt (agendaType)
  const agendaTypeTag = (type, tekst = type) => (agendaType(type) ? soortTag(tekst, `#agenda?type=${encodeURIComponent(agendaType(type))}`) : soortTag(tekst));
  // onder de titel alleen wat het is en welke commissie, met de waarden van de filters Type en Commissie (Tobias, 13 dec 2026)
  // soort en commissie, zonder wat al in de titel staat ("Procedurevergadering Infrastructuur en Waterstaat") en zonder "Plenair" achter "Plenaire vergadering" (Tobias, 16 dec 2026)
  const soortEnWie = (i, tag) => {
    const inTitel = (t) => i.type === "Procedurevergadering" && i.titel.toLowerCase().includes(t.toLowerCase());
    return (inTitel(i.type) ? "" : tag) + (i.plenair ? "" : commissieWaarden(i).filter((t) => !inTitel(t)).map((t) => `<span>${esc(t)}</span>`).join(""));
  };
  // Komt eraan (MRRegels komend()): ruim gevuld (KOMT_MAX); na het tekenen haalt passKomtEraan() regels weg tot de kaart niet langer is dan Net binnen.
  const KOMT_MAX = 15;
  // vandaag en de eindtijd (of het tijdstip van de stemmingen) is voorbij: geweest, ook als de Kamer hem nog op Gepland heeft staan (3 dec 2026)
  const nuVoorbij = (i, nu = new Date()) => i.datum === VANDAAG && (i.a ? new Date(i.a.Eindtijd || i.a.Datum) < nu : i.plenair ? !!(i.eind && i.eind < tijdNL(nu)) : !!(i.stem && i.tijd && i.tijd < tijdNL(nu)));
  const komendNu = (keuze) => S.regels.komend(VANDAAG, keuze).filter((i) => !nuVoorbij(i));
  // met een kop per dag, zoals Net binnen; de regels tonen dan alleen nog de tijd
  const komtEraan = (slug, keuze) => { let vorige = ""; return komendNu(keuze).slice(0, KOMT_MAX).map((i) => (i.datum === vorige ? "" : `<li class="dagkop">${dagKop(vorige = i.datum)}</li>`) + agendaLi(i, slug)).join("") || `<li class="empty">Niets gepland</li>`; };
  /* ---------- Debatten ---------- */
  const activiteitVan = (d) => actVanNr(d.activiteit);

  // een stuk op de agenda; is het onderwerp gelijk aan het agendapunt, dan niet nog eens; bij moties en amendementen de uitslag of de stemmingsdatum
  // "Alle moties" achter een stuk: alleen als er bij dat Kamerstuk moties zijn
  const heeftMoties = onthoud((ks) => (S.data.zaken || []).some((z) => z.soort === "Motie" && z.dossiers.some((d) => kamerstuk(d) === ks)), (ks) => ks);
  function stukRegel(st, puntTitel, alleMoties) {
    const wie = st.ondertekenaar ? ` - ${esc(st.ondertekenaar)}${st.functie ? ", " + esc(st.functie) : ""}` : "";
    const onderwerp = (st.onderwerp || "").trim();
    const herhaalt = puntTitel && onderwerp.toLowerCase() === String(puntTitel).trim().toLowerCase();
    const pp = ppVanId(st.document);
    if (pp) return ppRegel(pp);
    const motie = /^(motie|amendement)/i.test(st.soort || "");
    const stem = motie ? stemStatus(st.zaak) : "";
    // een brief of vraag die op de site staat (zelfde documentnummer): naar onze eigen rij, niet naar tweedekamer.nl
    const eigen = !motie && stukVanId(st.document);
    const open = eigen ? `<a href="${esc(stukHref(eigen))}">` : motieA(stukMotie(st), st.link);
    return `<li>${stem ? `<div class="stukstem">${stem}</div>` : ""}${open}${esc(st.soort || "Document")}${st.kamerstuk ? ` (${esc(st.kamerstuk)})` : ""}</a>${st.datum ? ` d.d. ${fmtDatum(st.datum)}` : ""}${wie}${onderwerp && !herhaalt ? `: ${esc(onderwerp)}` : ""}${alleMoties ? ` ·&nbsp;<a href="#moties?q=${encodeURIComponent(alleMoties)}" aria-label="Alle moties bij Kamerstuk ${esc(alleMoties)}">Alle&nbsp;moties</a>` : ""}</li>`;
  }
  /* ---------- Agenda ---------- */
  // een Kameractiviteit of stemming opent op de Agenda (op een themapagina met dat filter); een eigen mijlpaal gaat naar zijn bron
  function agendaLi(i, slug) {
    const hier = i.a ? "a-" + i.a.Nummer : i.stem || i.vragenuur || (i.plenair && !i.plaatshouder) ? i.id : "";
    const titel = hier ? `<a class="ltitel" href="#agenda/${esc(hier)}${slug ? `?onderwerp=${esc(slug)}` : ""}">${esc(i.titel)}</a>`
      : i.url ? `<a class="ltitel" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.titel)}</a>` : `<span class="ltitel">${esc(i.titel)}</span>`;
    return `<li>${titel}<div class="regelmeta"><span class="datum">${fmtKort(i.datum)}</span>${i.tijd ? `<span>${esc(tijdTekst(i))}</span>` : ""}${soortEnWie(i, i.stem ? soortTag(i.type) : agendaTypeTag(i.type, soortTekst(i)))}${i.eigen ? bronSpan(i) : ""}</div></li>`;
  }
  const NIET_GESTEMD = "nog niet gestemd";
  const standVan = (z) => { const st = S.regels.stemStand(z, VANDAAG); return st.uitslag ? "" : st.dag || NIET_GESTEMD; };
  // een motie of amendement opent op Moties of Amendementen (slug: op de tabel van dat thema) als opengeklapte rij; ook in Net binnen
  // titel, indiener en daaronder de stemming of uitslag (Tobias, 9 dec 2026)
  // kop: wat al boven de lijst staat, de stemdag of "nog niet gestemd"; telling: met de stemverhouding
  const motieItems = (ms, slug, kop, telling) => ms.map((z) => `<li><a href="${esc(motieHref(z, slug))}">${esc(hoofd(korteTitel(z)))}</a><span class="small muted">${indienersTekst(z)}${telling && z.stemtelling.voor + z.stemtelling.tegen ? ` · Voor ${z.stemtelling.voor} / Tegen ${z.stemtelling.tegen}` : ""}</span>${kop && kop === standVan(z) ? "" : stemStatus(z.nummer, z.uitslag) || uitslagPill(z.uitslag)}</li>`).join("");
  function motieLijst(ms) {
    if (!ms.length) return "";
    const aangenomen = ms.filter((z) => z.uitslag === "aangenomen").length;
    return `<div class="small muted">${ms.length} ${ms.length === 1 ? "motie" : "moties"} ingediend, ${aangenomen} aangenomen</div>
      <ul class="motielijst">${motieItems(ms)}</ul>`;
  }

  /* ---------- Agenda: tijdlijn van vergaderingen, met samenvattingen ---------- */
  // Eén pagina voor wat komt en wat is geweest: geplande en uitgevoerde Kameractiviteiten, samengevatte vergaderingen
  // en eigen mijlpalen (data/agenda.json). Standaard vanaf vandaag, bovenaan beginnend; Terugblik toont alleen wat is geweest, nieuwste eerst.
  // Filters staan in de URL: #agenda?onderwerp=stroomnet&type=Commissiedebat&terugblik=1.
  // #agenda/d-<samenvatting-id> en #agenda/a-<activiteitnummer> openen die dag, met de samenvatting uitgeklapt.
  function maandagVan(dag) { const d = new Date(dag + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dagNL(d); }
  function weekNr(dag) { const d = new Date(dag + "T12:00:00"); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const j = new Date(d.getFullYear(), 0, 4); return 1 + Math.round(((d - j) / 864e5 - 3 + ((j.getDay() + 6) % 7)) / 7); }
  const tijdlijnItems = () => S.regels.tijdlijn();
  const geweest = (i) => i.datum < VANDAAG || (!i.gepland && !i.eigen) || nuVoorbij(i);

  // filters van de werkbalk; onderwerpen in de vaste volgorde uit TAGS, de rest op aantal
  const opAantal = (vs, tel) => [...vs].sort((a, b) => tel.get(b) - tel.get(a) || nlSort.compare(a, b));
  // brief aan de commissie (Groene11, H7.3): alleen deze commissies hebben hier een adres
  const COMMISSIE_MAIL = { "Landbouw, Visserij, Voedselzekerheid en Natuur": "cie.lvvn", "Infrastructuur en Waterstaat": "cie.iw", "Klimaat en Groene Groei": "cie.kgg", "Volkshuisvesting en Ruimtelijke Ordening": "cie.vro", "Economische Zaken": "cie.ez", Defensie: "cie.def" };
  function commissieRegel(c) {
    if (c === "Plenair") return `De plenaire agenda voor volgende week verschijnt meestal vrijdag rond 15:00. ${extLink("https://www.tweedekamer.nl/debat_en_vergadering/plenaire_vergaderingen", "Plenaire agenda op tweedekamer.nl")}`;
    const pv = (S.data.activiteiten || []).filter((a) => a.Soort === "Procedurevergadering" && a.Status === "Gepland" && a.Datum.slice(0, 10) >= VANDAAG && commissieNaam(a) === c).sort((a, b) => a.Datum.localeCompare(b.Datum))[0];
    const mail = COMMISSIE_MAIL[c] && `${COMMISSIE_MAIL[c]}@tweedekamer.nl`;
    return [pv && `Volgende procedurevergadering: <a href="#agenda/a-${esc(pv.Nummer)}">${dagKort(pv.Datum.slice(0, 10))}</a>`, mail && `Brief aan de commissie: <a href="mailto:${mail}">${mail}</a>`].filter(Boolean).join(" · ");
  }
  // de Agenda filtert alleen op de tien thema's (Tobias, 15 dec 2026); een tag wordt het thema ervan
  const isThema = (v) => S.T.thema(v)?.thema === v;
  const AGENDA_FILTERS = {
    type: { label: "Type", waarden: (i) => i.types || arr(agendaType(i.type)), orde: () => AGENDA_TYPES, tekst: (v) => esc(v), groep: AGENDA_TYPE_GROEP },
    commissie: { label: "Commissie", waarden: commissieWaarden, orde: (vs, tel) => [...COMMISSIES_VAST, ...opAantal([...vs].filter((v) => !COMMISSIES_VAST.includes(v)), tel)], tekst: (v) => esc(v) },
    onderwerp: { label: "Onderwerp", waarden: (i) => { if (i.plaatshouder) return []; const t = (i.onderwerpen || []).filter(isThema); return t.length ? t : [""]; },
      orde: (vs) => [...MRTags.THEMAS.map((t) => t.slug), ""].filter((v) => vs.has(v)), tekst: (v) => esc(v ? S.T.naam(v) : "Geen onderwerp") },
  };
  // dezelfde filterstand als de tabellen (assets/tabel.js), plus Terugblik
  const AGENDA_DEF = { filters: AGENDA_FILTERS, zoektekst: (i) => `${i.titel} ${i.commissie} ${i.type}` };
  // drie weergaven (sinds 12 dec 2026): Komend, Aangevraagd (plenaire debatten zonder datum, ?aangevraagd=1) en Geweest (?terugblik=1)
  function leesAF() {
    const q = hashQuery();
    S.af = { ...tabelStaat(AGENDA_DEF), terug: (q.terugblik || [])[0] === "1", aan: (q.aangevraagd || [])[0] === "1" && (q.terugblik || [])[0] !== "1" };
    S.af.onderwerp = [...new Set(S.af.onderwerp.map((v) => (v && S.T.thema(v)?.thema) || v))];
  }
  const afModus = () => (S.af.terug ? "terug" : S.af.aan ? "aangevraagd" : "");
  function afUrl(modus = afModus()) {
    const q = tabelQuery(AGENDA_DEF, S.af), p = { terug: "terugblik=1", aangevraagd: "aangevraagd=1" }[modus];
    return "#agenda" + q + (p ? `${q ? "&" : "?"}${p}` : "");
  }
  const afGefilterd = () => tabelGefilterd(AGENDA_DEF, S.af);
  function afToepassen() { history.replaceState(null, "", afUrl()); renderAgenda(); }
  const afPast = (i, behalve) => tabelPast(AGENDA_DEF, S.af, i, behalve);
  const afWis = () => { for (const f in AGENDA_FILTERS) S.af[f] = []; S.af.q = ""; const v = $("#wq"); if (v) v.value = ""; afToepassen(); };

  // uitgeklapte samenvattingen blijven open als de lijst opnieuw wordt getekend (filter, eerder laden)
  const samOpen = new Set();
  function zetOpen(k, open) {
    k.classList.toggle("open", open);
    k.querySelector(".toggle").setAttribute("aria-expanded", String(open));
    if (open) samOpen.add(k.id); else samOpen.delete(k.id);
    // bij inklappen de vergadering in beeld houden, zodat je niet ergens verderop in de lijst belandt
    if (!open && k.getBoundingClientRect().top < 0) k.scrollIntoView({ block: "start" });
  }
  // de knop of een klik ergens op de vergadering (niet op een link, knop of in de uitgeklapte inhoud)
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".debat .toggle");
    const rij = !t && e.target.closest(".tl-item.debat");
    if (rij && (e.target.closest("a, button, summary, details, .body-wrap") || String(window.getSelection && window.getSelection()).trim())) return;
    const k = t ? t.closest(".debat") : rij;
    if (!k) return;
    zetOpen(k, !k.classList.contains("open"));
  });

  function agenda() {
    leesAF();
    let sub = location.hash.split("?")[0].split("/")[1] || "";
    let doel = null;
    if (sub) {
      const { vast } = tijdlijnItems();
      // oude adressen van een Vragenuur of Stemmingen openen de plenaire dag, als die dat onderdeel heeft
      const p = sub.replace(/^[vs]-/, "p-"), soort = sub[0] === "v" ? "Vragenuur" : "Stemmingen";
      if (p !== sub && vast.some((i) => i.id === p && i.delen.some((d) => d.soort === soort))) sub = p;
      doel = vast.find((i) => i.id === sub) || vast.find((i) => i.a && "a-" + i.a.Nummer === sub) || null;
      if (doel && doel.sam && !doel.samHier) doel = vast.find((i) => i.sam === doel.sam && i.samHier) || doel;
      // een vergadering die is geweest staat in Terugblik
      if ((doel ? doel.datum : /^s-/.test(sub) && sub.slice(2)) < VANDAAG && !S.af.terug) { S.af.terug = true; S.af.aan = false; history.replaceState(null, "", location.hash.split("?")[0] + afUrl().slice("#agenda".length)); }
    }
    const bind = () => {
      bindWerkbalk(agendaWerkbalk());
      renderAgenda();
      const el = document.getElementById(doel ? doel.id : /^s-/.test(sub) ? sub : "");
      if (el) { if (el.classList.contains("debat")) zetOpen(el, true); el.scrollIntoView({ block: "start" }); }
    };
    // titel, Komend/Geweest, filters en zoekveld op één rij (Tobias, 11 dec 2026)
    return { html: `<div class="kopbalk"><div class="kop"><h1>Agenda</h1></div><div class="kopnaast" id="agendaknoppen"></div>
      ${werkbalk("Zoek in de agenda", S.af.q)}</div><div id="agendawrap"></div>`, bind };
  }
  const agendaWerkbalk = () => ({ filters: AGENDA_FILTERS, st: S.af, rijen: [], past: afPast,
    zoek: (q) => { S.af.q = q; afToepassen(); }, zet: (f, vs) => { S.af[f] = vs; afToepassen(); }, wis: afWis });

  // agendapunten met de te behandelen stukken (op Kamerstuknummer); per agendapunt achter het eerste stuk van een Kamerstuk een link naar alle moties daarbij
  // alle agendapunten, ook algemene punten zonder stukken (Tobias, 13 dec 2026: "algemene punten naast milieupunten")
  const puntenVan = (a) => a?.agendapunten || [];
  // noot bij een agendapunt (pipeline: noot_tekst), bv. het programma van een rondetafelgesprek: regels, "- " is een opsomming
  const nootHtml = (ap) => {
    const regels = (ap.noot || "").split("\n").filter((r, i) => !(i === 0 && r.trim().toLowerCase() === (ap.onderwerp || "").trim().toLowerCase()));
    let uit = "", lijst = [];
    const sluit = () => { if (lijst.length) uit += `<ul class="stukken">${lijst.map((r) => `<li>${tekst(r)}</li>`).join("")}</ul>`; lijst = []; };
    // een overzicht zonder zaken (ter informatie): een regel die een activiteit of dossier op de site is, krijgt een link (S.regels.overzichtLink)
    const tekst = (r) => { const l = (ap.zaken || []).length ? null : S.regels.overzichtLink(r); return !l ? esc(r) : l.extern ? extLink(l.href, r) : `<a href="${esc(l.href)}">${esc(r)}</a>`; };
    for (const r of regels) { if (r.startsWith("- ")) lijst.push(r.slice(2)); else { sluit(); uit += `<div class="small">${tekst(r)}</div>`; } }
    sluit();
    return uit;
  };
  const opKamerstuk = (x, y) => (x.kamerstuk || "~").localeCompare(y.kamerstuk || "~", "nl", { numeric: true });
  // een motie of amendement uit onze data die als stuk bij een agendapunt staat: die staat daar in de vorm van motieLijst()
  const stukMotie = (st) => (/^(motie|amendement)/i.test(st.soort || "") && zaakVanNr(st.zaak)) || null;
  // nummers van de moties die al in de agendapunten staan; het losse blok Moties toont alleen de rest
  const inPunten = (a) => new Set(heeftAgenda(a) ? puntenVan(a).flatMap((ap) => (ap.stukken || []).map(stukMotie).filter(Boolean).map((z) => z.nummer)) : []);
  // procedurevergadering: per agendapunt het besluit (of het voorstel, bij een geplande vergadering) en de brief op de site
  let _stukZaak = null;
  const stukVanZaak = (n) => (_stukZaak ||= new Map(S.data.stukken.map((x) => [x.zaak, x]))).get(n);
  const besluitPunt = (ap) => {
    // de eigen brief, motie, amendement of wetsvoorstel op de site, anders de pagina van de Kamer (ap.link uit de pipeline)
    const x = (ap.zaken || []).map(stukVanZaak).find(Boolean), z = (ap.zaken || []).map(zaakVanNr).find((z) => z && (/^(Motie|Amendement)$/.test(z.soort) || (/wetgeving/i.test(z.soort) && z.dossiers?.[0])));
    const titel = esc((ap.onderwerp || "").replace(/:\s*$/, "")), href = x ? stukHref(x) : z ? (/^(Motie|Amendement)$/.test(z.soort) ? motieHref(z) : wetHref(z)) : "";
    return `<li><b>${href ? `<a href="${esc(href)}">${titel}</a>` : ap.link ? extLink(ap.link, (ap.onderwerp || "").replace(/:\s*$/, "")) : titel}</b>${nootHtml(ap)}${ap.besluiten.length ? `<div class="small">${ap.voorstel ? "Voorstel" : "Besluit"}: ${ap.besluiten.map(esc).join(" ")}</div>` : ""}</li>`;
  };
  // een procedurevergadering toont alleen de punten over milieu: zeg hoeveel van het geheel (Tobias, 11 dec 2026)
  const deelAgenda = (a, n) => (a.puntenTotaal > n ? `<p class="small muted">${n} van de ${a.puntenTotaal} agendapunten geselecteerd: algemene- en milieu-punten. ${extLink(a.tkLink, "Alle punten op tweedekamer.nl")}</p>` : "");
  function agendapuntenBlok(a) {
    const aps = puntenVan(a);
    if (!aps.length) return "";
    const punt = (ap) => {
      if (ap.besluiten) return besluitPunt(ap);
      const st = [...(ap.stukken || [])].sort(opKamerstuk), ms = st.map(stukMotie).filter(Boolean), rest = st.filter((x) => !stukMotie(x)), gehad = new Set();
      const dossier = (x) => { const ks = (x.kamerstuk || "").replace(/-[^-]+$/, ""); return ks && !gehad.has(ks) && gehad.add(ks) && heeftMoties(ks) ? ks : ""; };
      return `<li><b>${esc((ap.onderwerp || "").replace(/:\s*$/, ""))}</b>${nootHtml(ap)}${rest.length ? `<div class="small muted">Te behandelen:</div><ul class="stukken">${rest.map((x) => stukRegel(x, ap.onderwerp, dossier(x))).join("")}</ul>` : ""}${motieLijst(ms)}</li>`;
    };
    // de nummers van de Kamer, zodat een punt op tweedekamer.nl terug te vinden is (ook als er punten tussen weg zijn)
    return `<ol class="agendapunten">${aps.map((ap) => (Number.isInteger(ap.volgorde) ? punt(ap).replace(/^\s*<li/, `<li value="${ap.volgorde}"`) : punt(ap))).join("")}</ol>`;
  }
  function deelnemersBlok(a, d = {}) {
    const bewinds = a.bewindspersonen || [];
    return [
      bewinds.length ? `<div><h5>${bewinds.length > 1 ? "Bewindspersonen" : "Bewindspersoon"}</h5>${bewinds.map((b) => `<div>${esc(b.naam)}<div class="small muted">${esc(b.functie || "")}</div></div>`).join("")}</div>` : "",
      a.voorzitter ? `<div><h5>Voorzitter</h5><div>${esc(a.voorzitter.naam)}${a.voorzitter.fractie ? ` (${esc(a.voorzitter.fractie)})` : ""}</div></div>` : "",
      (d.deskundigen || []).length ? `<div><h5>Deskundigen</h5>${d.deskundigen.map((x) => `<div>${esc(x.naam)}<div class="small muted">${esc(x.organisatie || "")}</div></div>`).join("")}</div>` : "",
      (a.deelnemers || []).length ? `<div><h5>Deelnemers</h5>${a.deelnemers.filter((x, i, l) => l.findIndex((y) => y.naam === x.naam) === i).map((x) => `<div>${esc(x.naam)}${x.fractie ? ` (${esc(x.fractie)})` : x.functie ? ` <span class="small muted">${esc(x.functie)}</span>` : ""}</div>`).join("")}</div>` : "",
    ].join("");
  }
  // uitklapbare agenda bij een vergadering zonder samenvatting; niet als het enige punt de titel herhaalt zonder stukken
  function heeftAgenda(a) {
    const aps = puntenVan(a);
    if (!aps.length) return false;
    return !(aps.length === 1 && !(aps[0].stukken || []).length && (aps[0].onderwerp || "").trim().toLowerCase() === (a.Onderwerp || "").trim().toLowerCase());
  }
  // uitklapbare agenda en/of moties bij een vergadering zonder samenvatting: één knop per rij; is die er niet, dan de deelnemers en het transcript
  // transcript op gehoord.de (data/gehoord.json); een vergadering in delen heeft meer links
  const gehoordLinks = (a) => {
    const ids = S.data.gehoord[a.Nummer] || [];
    // vandaag en nog geen nummer bekend: het overzicht, waar alle debatten van de dag staan (Tobias, 25 nov 2026)
    if (!ids.length && a.Datum && dagNL(new Date(a.Datum)) === VANDAAG && !a.Besloten && !/^Inbreng/.test(a.Soort)) return extLink("https://gehoord.de/beraadslagingen", "Debatten van vandaag op gehoord.de");
    return ids.map((g, i) => extLink(`https://gehoord.de/beraadslagingen/${g}`, `Transcript op gehoord.de${ids.length > 1 ? `, deel ${i + 1}` : ""}`)).join("");
  };
  // officieel verslag (data/tk/verslagen.json), net als de besluitenlijst een regel in de voet
  const verslagRegel = (a) => {
    const v = verslagVan(a);
    return v && (v.link || v.docId) ? docRegel({ ...v, titel: v.onderwerp }, "Verslag") : "";
  };
  // position papers bij een gesprek (data/tk/positionpapers.json): links in de agendapunten, één regel per paper (Tobias, 13 dec 2026):
  // "Position paper T. Bouman d.d. 18 juni 2026" als link naar onze pagina, daarna "t.b.v. rondetafelgesprek ... d.d. ..." als tekst
  const ppRegel = (x) => {
    const m = /^(.*?)\s+(t\.b\.v\.\s.*)$/i.exec((x.onderwerp || "").trim());
    const kop = (m ? m[1] : `Position paper ${x.organisatie || x.persoon || ""}`).trim();
    return `<li><a href="#positionpapers?open=${encodeURIComponent(x.id)}">${esc(kop)}${x.datum ? ` d.d. ${fmtDatum(x.datum)}` : ""}</a>${m ? ` ${esc(m[2])}` : ""}</li>`;
  };
  // papers die niet al bij een agendapunt staan, als eigen blok links onder de agendapunten
  const ppLos = (a) => { const al = new Set(puntenVan(a).flatMap((ap) => (ap.stukken || []).map((st) => st.document))); return ppBij(a).filter((x) => !al.has(x.id)); };
  const ppSectie = (pp) => (pp.length ? `<section><h4>Position papers</h4><ul class="stukken">${pp.map(ppRegel).join("")}</ul></section>` : "");
  function agendaBlok(a, id, ms = [], url = "") {
    const al = inPunten(a); ms = ms.filter((z) => !al.has(z.nummer));
    const n = heeftAgenda(a) ? puntenVan(a).length : 0, open = samOpen.has(id), deelnemers = deelnemersBlok(a), transcript = gehoordLinks(a), tz = a.Nummer ? toezeggingenVan([a.Nummer]) : [], pp = ppBij(a);
    if (!n && !ms.length && !tz.length && !pp.length && !(deelnemers && transcript)) return "";
    // de delen van de knop: [tekst bij Toon, tekst bij Verberg]; alleen wat er is, zonder deelnemers
    const delen = [n && ["agenda", "agenda"], ms.length && [telwoord(ms.length, "motie", "moties"), "moties"], pp.length && [telwoord(pp.length, "position paper", "position papers")], tz.length && [telwoord(tz.length, "toezegging", "toezeggingen"), "toezeggingen"]].filter(Boolean);
    const dicht = !delen.length ? "Toon deelnemers" : delen.length > 1 ? `Toon ${opsomming(delen.map((d) => d[0]))}` : n ? `Toon agenda (${telwoord(n, "punt", "punten")})` : ms.length ? `Toon ${delen[0][0]} (${ms.filter((z) => z.uitslag === "aangenomen").length} aangenomen)` : `Toon ${delen[0][0]}`;
    const wat = opsomming(delen.map((d) => d[1] || d[0])) || "deelnemers";
    const inhoud0 = (n ? `<section><h4>Agendapunten${a.agendaGewijzigd ? ` (laatste wijziging: ${fmtKort(a.agendaGewijzigd)})` : ""}</h4>${deelAgenda(a, n)}${agendapuntenBlok(a)}</section>` : "") + (tz.length ? `<section><h4>Toezeggingen</h4>${toezeggingenLijst(tz)}</section>` : "") + (ms.length ? `<section><h4>Moties</h4>${motieLijst(ms)}</section>` : "");
    const inhoud = inhoud0 && gaatOverHtml(S.regels.verwijzingen(a.Onderwerp)) + inhoud0;
    const ppSec = ppSectie(ppLos(a));
    const zij = `${deelnemers ? `<section><h4>Deelnemers</h4><div class="deelnemers">${deelnemers}</div></section>` : ""}`;
    return `<button type="button" class="toggle knop licht" aria-expanded="${open}" aria-controls="b-${esc(id)}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">${dicht}</span><span class="opn">Verberg ${wat}</span></button>
      <div class="body-wrap"><div class="body" id="b-${esc(id)}">
        ${!inhoud && !ppSec ? `<div class="deelnemers">${deelnemers}</div>` : zij ? `<div class="sam-raster"><div class="sam-hoofd">${inhoud}${ppSec}</div><div class="sam-zij">${zij}</div></div>` : `<div>${inhoud}${ppSec}</div>`}
        <div class="uitvoet">${a.besluitenlijst ? docRegel(a.besluitenlijst, "Besluitenlijst") : ""}${verslagRegel(a)}${url ? extLink(url, "Bekijk op tweedekamer.nl") : ""}${a.zaal && commissieNaam(a) !== "Plenaire vergadering" ? `<span>Zaal: ${esc(a.zaal)}</span>` : ""}${transcript}</div>
      </div></div>`;
  }

  // een stemdag: alle moties en amendementen waarover wordt gestemd, met indiener en appreciatie, per Kamerstukdossier
  function stemLijst(zaken, gepland, kop = "h4") { // in een plenaire dag staan de dossiers onder het kopje van het onderdeel (h5)
    const groepen = new Map();
    for (const z of zaken) { const d = z.dossiers[0]?.titel || "Overig"; if (!groepen.has(d)) groepen.set(d, []); groepen.get(d).push(z); }
    const rij = (z) => { const appr = appreciatie(z); return `<li>${motieA(z, tkUrl(z))}${z.soort === "Amendement" ? "Amendement: " : ""}${esc(hoofd(korteTitel(z)))}</a><span class="small muted">${indienerKort(z)}${appr ? ` · Kabinet: ${esc(appr)}` : ""}</span>${gepland ? "" : uitslagPill(z.uitslag)}</li>`; };
    return [...groepen].map(([d, zs]) => `<section><${kop}>${esc(d)}</${kop}><ul class="motielijst stemdag">${zs.map(rij).join("")}</ul></section>`).join("");
  }
  function stemBlok(i) {
    const open = samOpen.has(i.id);
    return `<button type="button" class="toggle knop" aria-expanded="${open}" aria-controls="b-${esc(i.id)}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">Toon ${esc(i.titel)}</span><span class="opn">Verberg ${esc(i.titel)}</span></button>
      <div class="body-wrap"><div class="body" id="b-${esc(i.id)}">
        ${stemLijst(i.zaken, i.gepland)}
      </div></div>`;
  }

  // een vragenuur: de mondelinge vragen over milieu van die dinsdag, met indiener, ministerie en terugkijken op gehoord.de
  function vragenLijst(vragen) {
    const rij = (x) => { const gh = S.data.vragenuur[x.id], wie = indienerKort({ indieners: x.indieners || [] }); return `<li><a href="${esc(MRTags.lijstHref("kamervragen", x.id))}">${esc(hoofd(x.onderwerp || x.titel))}</a><span class="small muted">${[wie, x.ministerie && `aan ${esc(x.ministerie)}`].filter(Boolean).join(" · ")}</span>${gh ? extLink(`https://gehoord.de/beraadslagingen/${gh}`, "Terugkijken op gehoord.de") : ""}</li>`; };
    return `<section><ul class="motielijst stemdag">${vragen.map(rij).join("")}</ul></section>`;
  }
  function vragenBlok(i) {
    const open = samOpen.has(i.id), n = i.vragen.length, wat = `${n} mondelinge ${n === 1 ? "vraag" : "vragen"}`;
    return `<button type="button" class="toggle knop" aria-expanded="${open}" aria-controls="b-${esc(i.id)}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">Toon ${wat}</span><span class="opn">Verberg ${wat}</span></button>
      <div class="body-wrap"><div class="body" id="b-${esc(i.id)}">
        ${vragenLijst(i.vragen)}
      </div></div>`;
  }

  // Plenaire dag (p-<datum>): Vragenuur, Stemmingen en Regeling van werkzaamheden in één rij; per onderdeel een kopje met de tijd en Debat Direct.
  // Een onderdeel heeft rondes (twee rondes stemmingen staan bij elkaar); een Debat Direct-link staat er alleen met een echt adres (video).
  const rondeStand = (datum, r, nu) => (datum < VANDAAG || r.status === "Uitgevoerd" ? "voorbij" : datum > VANDAAG ? "komt" : r.eind && r.eind < tijdNL(nu) ? "voorbij" : r.tijd && r.tijd <= tijdNL(nu) ? "loopt" : "komt");
  const zaakLinkHref = (z) => (/^(Motie|Amendement)$/.test(z.soort) ? motieHref(z) : /wetgeving/i.test(z.soort) && z.dossiers?.[0] ? wetHref(z) : "");
  function plenairBlok(i, nu = new Date()) {
    const open = samOpen.has(i.id);
    const deel = (d) => {
      const tijden = d.rondes.map((r) => r.tijd).filter(Boolean).join(" en ");
      const links = d.rondes.filter((r) => r.video).map((r) => { const st = rondeStand(i.datum, r, nu); return `<a href="${esc(r.video)}" target="_blank" rel="noopener">${st === "loopt" ? "Live op Debat Direct" : st === "voorbij" ? "Terugkijken op Debat Direct" : "Debat Direct"}${d.rondes.length > 1 && r.tijd ? `, ${r.tijd}` : ""}</a>`; }).join("");
      let inhoud = "";
      if (d.soort === "Vragenuur") {
        const n = d.vragen.length, t = Math.max(d.aantal || 0, n);
        inhoud = (n ? `<p class="small muted">${n} van de ${t} mondelinge vragen ${n === 1 ? "gaat" : "gaan"} over milieu</p>` : `<p class="small muted">Geen mondelinge vragen over milieu</p>`) + (n ? vragenLijst(d.vragen) : "");
      } else if (d.soort === "Stemmingen") {
        const n = d.zaken.length, t = Math.max(d.aantal || 0, n);
        inhoud = (n ? `<p class="small muted">${n} van de ${t} moties en amendementen volgen we op deze site</p>` : `<p class="small muted">Geen moties of amendementen over milieu</p>`) + stemLijst(d.zaken, i.gepland, "h5");
      } else if (d.soort === "Regeling van werkzaamheden") {
        const punt = (ap) => {
          const act = S.regels.overzichtAct((ap.onderwerp || "").replace(/^Toevoegen:\s*/i, "")), titel = esc((ap.onderwerp || "").replace(/:\s*$/, ""));
          const zs = (ap.zaken || []).map(zaakVanNr).filter((z) => z && zaakLinkHref(z));
          return `<li value="${ap.volgorde}"><b>${act ? `<a href="#agenda/a-${esc(act.Nummer)}">${titel}</a>` : titel}</b>${nootHtml(ap)}${zs.length ? `<ul class="stukken">${zs.map((z) => `<li><a href="${esc(zaakLinkHref(z))}">${esc(hoofd(korteTitel(z)))}</a></li>`).join("")}</ul>` : ""}</li>`;
        };
        inhoud = (d.punten || []).length ? `<ol class="agendapunten">${d.punten.map(punt).join("")}</ol>` : `<p class="small muted">Nog geen agenda gepubliceerd</p>`;
      }
      return `<section><h4>${esc(d.soort)}${tijden ? `, ${tijden}` : ""}</h4>${links ? `<div class="links">${links}</div>` : ""}${inhoud}</section>`;
    };
    return `<button type="button" class="toggle knop" aria-expanded="${open}" aria-controls="b-${esc(i.id)}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">Toon onderdelen</span><span class="opn">Verberg onderdelen</span></button>
      <div class="body-wrap"><div class="body" id="b-${esc(i.id)}">
        ${i.delen.map(deel).join("")}
      </div></div>`;
  }

  // brieven bij een toezegging: uit het register, anders onze eigen koppeling (data/toezeggingen.json) zolang het register nog openstaand zegt
  function toezeggingBrieven(t) {
    const uitRegister = (t.brieven || []).length > 0;
    const brieven = uitRegister ? t.brieven : ((S.data.toezeggingBrieven || {})[t.nummer] || []).map((id) => ({ id }));
    return brieven.map((b) => {
      const s = stukVanId(b.id);
      if (!s && !b.onderwerp) return "";
      // het register geeft geen zaaknummer, en kamerstukken/detail werkt alleen met zaak én document: zoeken op het documentnummer
      const regel = s ? docRegel(s, MRTags.stukTitel(s)) : extLink(`https://www.tweedekamer.nl/zoeken?q=${encodeURIComponent(b.id)}`, hoofd(b.onderwerp));
      return `<div class="small">${uitRegister ? "Stuk van" : "Nog niet verwerkt in het register; brief van"} ${fmtKort((s || b).datum)}: ${regel}</div>`;
    }).join("");
  }

  const toezeggingenVan = (nummers) => (S.data.toezeggingen || []).filter((t) => nummers.includes(t.activiteit));
  const toezeggingenLijst = (ts) => `<ul class="tzlijst">${ts.map((t) => `<li>${statusPill(t.status)} ${esc(t.tekst)} <span class="small muted">(${esc(t.bewindspersoon)})</span>${toezeggingBrieven(t)}</li>`).join("")}</ul><div class="small muted">Uit het toezeggingenregister van de Kamer.</div>`;

  function samenvattingBlok(d, url = "") {
    const s = d.samenvatting || {};
    const a = activiteitVan(d) || {};
    const lijst = (a2) => `<ul>${a2.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
    const blok = (t, inhoud) => (inhoud ? `<section><h4>${t}</h4>${inhoud}</section>` : "");
    const agendapunten = agendapuntenBlok(a);
    const deelnemers = deelnemersBlok(a, d);
    const standpunten = (s.partijen || []).map((p) => `<div class="party"><b>${esc(p.fractie)}</b> <span class="muted small">${esc(p.spreker)}</span><div>${esc(p.positie)}</div>${p.link ? `<a class="small" href="${esc(p.link)}" target="_blank" rel="noopener">Terugluisteren</a>` : ""}</div>`).join("")
      + ((s.kabinet || []).length ? `<div class="party"><b>Kabinet</b> <span class="muted small">${esc(d.bewindspersoon || "")}</span>${lijst(s.kabinet)}</div>` : "");
    const officieel = toezeggingenVan([d.activiteit, ...(d.extraActiviteiten || [])]);
    const toezeggingen = (officieel.length ? toezeggingenLijst(officieel)
      : (s.toezeggingen || []).length ? lijst(s.toezeggingen) : "") +
      ((s.doorgeleid || []).length ? `<div class="small muted">Doorgeleid:</div>${lijst(s.doorgeleid)}` : "");
    const id = esc(d.id), open = samOpen.has("d-" + d.id);
    return `<button type="button" class="toggle knop" aria-expanded="${open}" aria-controls="b-${id}"><span class="pijltje" aria-hidden="true"></span><span class="dicht">Toon samenvatting</span><span class="opn">Verberg samenvatting</span></button>
      <div class="body-wrap"><div class="body" id="b-${id}">
        <div class="sam-raster"><div class="sam-hoofd">
        ${d.video ? `<div class="links"><a href="${esc(d.video)}" target="_blank" rel="noopener">Terugkijken op Debat Direct</a></div>` : ""}
        ${blok("Aanzet", d.aanzet ? `<p>${esc(d.aanzet)}</p>` : "")}
        ${blok("Kern", `<p>${esc(d.gist)}</p>${(s.kern || []).length ? lijst(s.kern) : ""}`)}
        ${blok("Standpunten fracties", standpunten)}
        ${blok("Toezeggingen", toezeggingen || `<p class="muted">Geen toezeggingen</p>`)}
        ${blok("Moties", (s.moties ? `<p>${esc(s.moties)}</p>` : "") + motieLijst(S.regels.motiesBij([d.activiteit, ...(d.extraActiviteiten || [])]).filter((z) => !inPunten(a).has(z.nummer))))}
        ${blok("Vervolg", (s.vervolg || []).length ? lijst(s.vervolg) : "")}
        ${a.Nummer ? ppSectie(ppLos(a)) : ""}
        </div><div class="sam-zij">
        ${blok("Agendapunten", agendapunten)}
        ${blok("Deelnemers", deelnemers ? `<div class="deelnemers">${deelnemers}</div>` : "")}
        </div></div>
        <div class="peil voetregel">${d.niveau === "kort" ? "Korte samenvatting" : "Samenvatting"} · ${esc(d.samengevatDoor)} · ${fmtKort(d.samengevatOp)} · op basis van het automatische transcript</div>
        <div class="uitvoet">${verslagRegel({ Nummer: d.activiteit })}${url ? extLink(url, "Bekijk op tweedekamer.nl") : ""}${d.bron ? extLink(d.bron, "Transcript op gehoord.de") : ""}</div>
      </div></div>`;
  }

  function renderAgenda() {
    const el = $("#agendawrap");
    if (!el) return;
    const { vast, vaag } = tijdlijnItems();
    const start = S.data.config.startdatum || "2025-11-12";
    const terug = S.af.terug, aan = S.af.aan;
    // binnen het zichtbare bereik; daarover gaan ook de aantallen in de filtermenu's
    // plenaire stemmingen als eigen regel per dag (ook in Geweest); de aantallen volgen het filter Onderwerp, zonder commissie
    const stemRegels = S.regels.stemItems(VANDAAG, S.af.onderwerp, { geweest: terug });
    const bereik = terug ? [...stemRegels, ...vast.filter(geweest)] : [...stemRegels, ...vast.filter((i) => i.datum >= VANDAAG)];
    const aanBereik = aan ? S.regels.aangevraagd() : [];
    const items = (aan ? aanBereik : bereik).filter((i) => afPast(i));
    const nu = new Date();
    const eerst = terug || aan ? null : [...stemRegels.filter((i) => i.datum > VANDAAG || !i.tijd || i.tijd >= tijdNL(nu)), ...vast.filter((i) => i.gepland && !i.eigen && !i.inbreng && ((i.a && new Date(i.a.Datum) >= nu) || (i.plenair && !i.plaatshouder && (i.datum > VANDAAG || i.tijd >= tijdNL(nu)))))]
      .filter((i) => afPast(i)).sort(opK)[0];
    // per week, per dag
    const weken = new Map();
    const voeg = (dag, item) => {
      const w = maandagVan(dag);
      if (!weken.has(w)) weken.set(w, new Map());
      const dagen = weken.get(w);
      if (!dagen.has(dag)) dagen.set(dag, []);
      if (item) dagen.get(dag).push(item);
    };
    // inbrengtermijnen staan in de tijdlijn op de dag van de deadline (Tobias, 13 dec 2026: een apart blok bovenin maakte de overgang onoverzichtelijk)
    if (!aan) { for (const i of items) voeg(i.datum, i); if (!terug) voeg(VANDAAG, null); }
    // recessen (data/recessen.json): een rij op de eerste dag in beeld, buiten filters en tellingen
    const recessen = S.data.recessen || { recessen: [] };
    const recesRij = new Map();
    if (!aan) for (const r of recessen.recessen) if (terug ? r.van < VANDAAG && r.tot >= start : r.tot >= VANDAAG) { const dag = terug ? r.van : r.van > VANDAAG ? r.van : VANDAAG; recesRij.set(dag, r); voeg(dag, null); for (let w = maandagVan(dag); w <= r.tot; w = plusDagen(w, 7)) if (!weken.has(w)) weken.set(w, new Map()); }
    const dezeWeek = maandagVan(VANDAAG);
    const volgorde = (a, b) => (terug ? b.localeCompare(a) : a.localeCompare(b));
    // een regel: tijd (met Eerstvolgend), inhoud (meta met onderwerpen, titel) en rechts de uitklapknop; de uitgeklapte inhoud over de volle breedte
    const regel = (i) => {
      const voorbij = (!i.gepland && !i.eigen) || nuVoorbij(i, nu);
      const extern = i.url && !i.url.startsWith("#");
      const metSam = !!(i.sam && i.samHier);
      const ms = !i.sam && !i.gepland && i.a ? S.regels.motiesBij([i.a.Nummer]) : [];
      const extra = metSam ? samenvattingBlok(i.sam, i.url) : i.stem ? stemBlok(i) : i.vragenuur ? vragenBlok(i) : i.plenair && !i.plaatshouder ? plenairBlok(i, nu) : !i.sam && i.a ? agendaBlok(i.a, i.id, ms, i.url) : "";
      // live meekijken: openbare vergadering van vandaag die nog niet voorbij is (geen inbrengtermijn)
      const live = i.a && i.datum === VANDAAG && !i.a.Besloten && !i.inbreng && i.a.Status === "Gepland" && new Date(i.a.Eindtijd || i.a.Datum) >= nu;
      // vandaag: de eerste ronde die nog niet voorbij is, met zijn Debat Direct-adres (zonder adres geen link)
      const eersteRonde = i.plenair && i.datum === VANDAAG ? i.delen.flatMap((d) => d.rondes).sort((x, y) => x.tijd.localeCompare(y.tijd)).find((r) => rondeStand(i.datum, r, nu) !== "voorbij") : null;
      const uitklap = !!extra;
      // een regel die uitklapt: de titel klapt uit, de link naar de Kamer staat in de inhoud
      const titel = i.url && !uitklap ? `<a href="${esc(i.url)}" ${extern ? 'target="_blank" rel="noopener"' : ""}>${esc(i.titel)}</a>` : esc(i.titel);
      return `<li class="tl-item${voorbij ? " voorbij" : ""}${i.eigen ? " mijlpaal" : ""}${uitklap ? " debat" : ""}${uitklap && samOpen.has(i.id) ? " open" : ""}"${i.id ? ` id="${esc(i.id)}"` : ""}>
        <div class="tl-tijd">${tijdHtml(i)}${i === eerst ? `<span class="badge alarm">Eerstvolgend</span>` : ""}</div>
        <div class="tl-inhoud">
          <div class="tl-titel">${titel}</div>
          <div class="tl-meta">${soortEnWie(i, `<span class="tag">${esc(soortTekst(i))}</span>`)}${i.eigen ? bronSpan(i) : ""}${i.plaatshouder ? `<span>agenda nog niet gepubliceerd</span>` : ""}${tweeminutenSpan(i.a)}${i.a?.Besloten && !i.inbreng ? `<span class="badge stil">Besloten</span>` : ""}${metSam && i.sam.niveau === "kort" ? `<span class="badge stil" title="Korte samenvatting: alleen de hoofdlijn">Kort</span>` : ""}${i.tags.length && !i.stem ? tagChips(i.tags, S.af.onderwerp) : ""}</div>
          ${i.sam && !metSam ? `<div class="tl-verwijs small"><a href="#agenda/d-${esc(i.sam.id)}">Samenvatting bij ${esc(i.sam.titel)}</a></div>` : ""}
        </div>
        ${eersteRonde?.video ? `<div class="tl-live"><a href="${esc(eersteRonde.video)}" target="_blank" rel="noopener">${rondeStand(i.datum, eersteRonde, nu) === "loopt" ? "Live op Debat Direct" : "Debat Direct"}</a></div>` : ""}
        ${live ? `<div class="tl-live"><a href="https://debatdirect.tweedekamer.nl/" target="_blank" rel="noopener">Live op Debat Direct</a></div>` : ""}
        ${extra}</li>`;
    };
    const recesHtml = (r) => `<li class="tl-item"><div class="tl-tijd"></div><div class="tl-inhoud"><div class="tl-titel"><a href="${esc(recessen.bron)}" target="_blank" rel="noopener">${esc(r.naam)}</a></div>
      <div class="tl-meta"><span class="tag">Reces</span><span>t/m ${dagKort(r.tot)} ${r.tot.slice(0, 4)}</span></div></div></li>`;
    const weekHtml = [...weken.entries()].sort((a, b) => volgorde(a[0], b[0])).map(([w, dagen]) => {
      const eind = plusDagen(w, 6);
      const label = w === dezeWeek ? "Deze week" : w === plusDagen(dezeWeek, 7) ? "Volgende week" : w === plusDagen(dezeWeek, -7) ? "Vorige week" : "";
      const reces = [0, 1, 2, 3, 4, 5, 6].map((k) => recesOp(plusDagen(w, k), recessen.recessen)).find(Boolean);
      const n = [...dagen.values()].reduce((s, l) => s + l.length, 0);
      return `<section class="tl-week ${w < dezeWeek ? "verleden" : ""}">
        <h3 class="tl-weekkop">Week ${weekNr(w)}${label ? ` <span class="weeklabel">${label}</span>` : ""} <span class="muted">${+w.slice(8)} ${MAANDEN_KORT[+w.slice(5, 7) - 1]} t/m ${+eind.slice(8)} ${MAANDEN_KORT[+eind.slice(5, 7) - 1]} ${eind.slice(0, 4)}</span>${reces ? ` <span class="muted small">${esc(reces.naam)}</span>` : ""}${n ? ` <span class="muted small">${n} ${n === 1 ? "item" : "items"}</span>` : ""}</h3>
        ${[...dagen.entries()].sort((a, b) => volgorde(a[0], b[0])).map(([dag, l]) => {
          const isV = dag === VANDAAG;
          // rood alleen zolang er vandaag nog iets komt
          const klaar = isV && l.every((i) => (!i.gepland && !i.eigen) || nuVoorbij(i, nu));
          return `<div class="tl-dag ${isV ? "vandaag" : ""}${klaar ? " klaar" : ""} ${dag < VANDAAG ? "verleden" : ""}" ${isV ? 'id="vandaag"' : ""}>
            <div class="tl-datum"><span class="dag">${dagKort(dag)}</span>${isV ? `<span class="vandaag-label">Vandaag</span>` : ""}</div>
            <ul class="tl-lijst">${recesRij.has(dag) ? recesHtml(recesRij.get(dag)) : ""}${l.length || recesRij.has(dag) ? l.sort(opK).map(regel).join("") : `<li class="tl-item leeg muted">${afGefilterd() ? "Niets met deze filters vandaag" : "Geen vergaderingen vandaag"}</li>`}</ul>
          </div>`;
        }).join("")}
      </section>`;
    }).join("");

    // de schakelaar staat naast de titel (UI-plan batch 2); de filters gaan mee naar de andere weergave
    $("#agendaknoppen").innerHTML = `<nav class="schakelaar" aria-label="Weergave">
        <a href="${esc(afUrl(""))}" data-modus=""${terug || aan ? "" : ' aria-current="page"'}>Komend</a>
        <a href="${esc(afUrl("aangevraagd"))}" data-modus="aangevraagd"${aan ? ' aria-current="page"' : ""}>Aangevraagd</a>
        <a href="${esc(afUrl("terug"))}" data-modus="terug"${terug ? ' aria-current="page"' : ""}>Geweest</a></nav>`;
    tekenWerkbalk({ ...agendaWerkbalk(), rijen: aan ? aanBereik : bereik });
    meldAantal(items.length);

    const vaagHier = terug || aan ? [] : vaag.filter((i) => afPast(i));
    const termijnSpan = (i) => (!i.vervalt ? "" : i.vervalt >= VANDAAG ? `<span>vervalt ${fmtKort(i.vervalt)}, tenzij verlengd</span>` : `<span>12 weken voorbij, mogelijk verlengd</span>`);
    if (aan) {
      // Aangevraagd: plenaire debatten die de Kamer heeft aangevraagd en nog niet heeft ingepland, nieuwste aanvraag eerst
      el.innerHTML = `<p class="small muted telregel tabeltel">${afGefilterd() ? `${nl(items.length)} van ${nl(aanBereik.length)}` : nl(items.length)} aangevraagde debatten zonder datum</p>
        ${items.length ? `<ul class="list aanvragen">${items.map((i) => `<li><a class="ltitel" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.titel)}</a><div class="regelmeta">${i.aangevraagd ? `<span class="datum">aangevraagd ${fmtKort(i.aangevraagd)}</span>` : ""}${soortTag(i.type)}${termijnSpan(i)}${tweeminutenSpan(i.a)}</div>${tagChips(i.tags, S.af.onderwerp)}</li>`).join("")}</ul>`
          : `<p class="empty">${afGefilterd() ? `Niets met deze filters <button type="button" class="linkknop" data-wisalles>Filters wissen</button>` : "Geen aangevraagde debatten zonder datum"}</p>`}`;
    } else el.innerHTML = `
      ${afGefilterd() ? `<p class="small muted telregel">${nl(items.length)} ${items.length === 1 ? "item" : "items"} ${terug ? "sinds het begin van de Kamerperiode" : "vanaf vandaag"}${S.af.commissie.length === 1 && commissieRegel(S.af.commissie[0]) ? `<br>${commissieRegel(S.af.commissie[0])}` : ""}</p>` : ""}
      <div class="tijdlijn">${weekHtml || `<p class="empty">${afGefilterd() ? `Niets met deze filters <button type="button" class="linkknop" data-wisalles>Filters wissen</button>` : "Niets in deze periode"}</p>`}</div>
      ${terug ? `<p class="small muted">Begin van de Kamerperiode (${fmtKort(start)})</p><a class="knop naar-ander" href="${esc(afUrl(""))}" data-modus="">Naar komende vergaderingen</a>` : ""}
      ${vaagHier.length ? `<h3 class="groepkop">Mijlpalen zonder vaste dag</h3><ul class="list">${vaagHier.map((i) => `<li>${i.url ? `<a class="ltitel" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.titel)}</a>` : `<span class="ltitel">${esc(i.titel)}</span>`}<div class="regelmeta"><span class="datum">${fmtDatum(i.datum)}</span>${soortTag(i.type)}${bronSpan(i)}</div>${tagChips(i.tags, S.af.onderwerp)}</li>`).join("")}</ul>` : ""}`;
    const wisAlles = el.querySelector("[data-wisalles]");
    if (wisAlles) wisAlles.addEventListener("click", afWis);
    document.querySelectorAll("#agendaknoppen [data-modus], #agendawrap [data-modus]").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault();
      if (b.dataset.modus === afModus()) return;
      S.af.terug = b.dataset.modus === "terug"; S.af.aan = b.dataset.modus === "aangevraagd";
      afToepassen();
      window.scrollTo(0, 0);
      $(`#agendaknoppen [data-modus="${b.dataset.modus}"]`).focus({ preventScroll: true });
    }));
  }


  // tagchips: op de Agenda een filter aan of uit
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-vtag]");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.vtag;
    S.af.onderwerp = S.af.onderwerp.includes(id) ? S.af.onderwerp.filter((x) => x !== id) : [...S.af.onderwerp, id];
    afToepassen();
    const f = $(".werkbalk");
    if (f && f.getBoundingClientRect().top < 0) f.scrollIntoView({ block: "start", behavior: minderBeweging() ? "auto" : "smooth" });
  }, true);

  window.MRAgenda = { agenda, komtEraan, komendNu, motieItems, NIET_GESTEMD };
})();
