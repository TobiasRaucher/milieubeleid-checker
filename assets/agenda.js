/* MilieuRadar: de pagina Agenda (#agenda): een tijdlijn van geplande en uitgevoerde vergaderingen met samenvattingen,
   eigen mijlpalen en plenaire stemmingen; plus "Komt eraan" op de voorpagina en de themapagina's.
   De items komen uit MRRegels (S.regels.tijdlijn); filters zoals de tabellen (assets/tabel.js). Laadt na tabel.js.
   Regels per pagina, eerst lezen: agent_docs/paginas/agenda.md. */
(function () {
  "use strict";
  const { S, $, esc, VANDAAG, MAANDEN_KORT, WEEKDAGEN, fmtDatum, ico, fmtKort, dagKop, bronSpan, nl, hoofd, uitslagPill, soortTag, soortKol, meld, download, extLink, zaakVanNr, actVanNr, verslagVan, ppVanId, ppBij, minderBeweging, opsomming, telwoord, gaatOverHtml, stemStatus, tagChips, samStempel, statusPill, onthoud, indienerKort, eersteIndiener, naamFractie, appreciatie, stukHref, dagKort, deelKnoppen, vergaderVerwijzing, videoLink, transcriptVan } = window.MRKern;
  // tijd van een agendaregel: een bereik "10:00–14:00"; een inbrengtermijn ("tot 14:00" in de regels) leest als "uiterlijk 14:00"
  const tijdTekst = (i) => (i.tijd || "").startsWith("tot ") ? "uiterlijk " + i.tijd.slice(4) : (i.tijd || "") + (i.tijd && i.eind ? "–" + i.eind : "");
  const tijdHtml = (i) => (i.tijd || "").startsWith("tot ") ? `<span class="tl-pre">uiterlijk</span> ${esc(i.tijd.slice(4))}`
    : esc(i.tijd || "") + (i.tijd && i.eind ? `<span class="tl-eind">–${esc(i.eind)}</span>` : "");
  const { dagNL, korteTitel, kamerstuk, tkUrl, motieHref, wetHref, AGENDA_TYPES, AGENDA_TYPE_GROEP, agendaType } = window.MRTags;
  const { plusDagen, weekKoppen, recesNaam, recesOp, tijdNL, opK, commissieNaam, soortTekst, commissieWaarden, COMMISSIES_VAST } = window.MRRegels;
  const { alsKnop, docRegel } = window.MRDocument;
  const { nlSort, hashQuery, tabelStaat, tabelQuery, tabelPast, tabelGefilterd, werkbalk, tekenWerkbalk, bindWerkbalk, meldAantal, nietsGevonden, zoekVerder } = window.MRTabel;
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
  // onder de titel de commissie, met de waarden van het filter Commissie (Tobias, 13 dec 2026); niet als ze al in de titel staat
  // ("Procedurevergadering Infrastructuur en Waterstaat") en zonder "Plenair" bij een plenaire vergadering (Tobias, 16 dec 2026)
  const isPlenair = (i) => i.soort === "plenair" || i.soort === "plaatshouder";
  const isPV = (i) => i.type === "Procedurevergadering";
  const wieMeta = (i) => (isPlenair(i) ? "" : i.soort === "consultatie" ? i.ministerie.map((m) => `<span>${esc(m)}</span>`).join("") : commissieWaarden(i).filter((t) => !isPV(i) || !i.titel.toLowerCase().includes(t.toLowerCase())).map((t) => `<span>${esc(t)}</span>`).join(""));
  // de soort staat al in de kolom ernaast: "Procedurevergadering commissie Klimaat en Groene Groei" wordt "Commissie Klimaat en Groene Groei"
  const titelVan = (i) => (isPV(i) ? hoofd(i.titel.replace(/^Procedurevergadering\s+(?=\S)/, "")) : i.titel);
  // vandaag en de eindtijd (of het tijdstip van de stemmingen) is voorbij: geweest, ook als de Kamer hem nog op Gepland heeft staan (3 dec 2026)
  const nuVoorbij = (i, nu = new Date()) => i.datum === VANDAAG && !!SOORTEN[i.soort].klaar?.(i, nu);
  const isVoorbij = (i, nu) => !i.gepland || nuVoorbij(i, nu);
  const komendNu = (keuze) => S.regels.komend(VANDAAG, keuze).filter((i) => !nuVoorbij(i));
  // de datum zoals op Agenda, bij elk item
  // met jaartal vanaf een jaar vooruit
  const overJaar = (d) => d >= +VANDAAG.slice(0, 4) + 1 + VANDAAG.slice(4);
  const komtDag = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) && !/^(Vandaag|Morgen)$/.test(dagKop(d)) ? dagKort(d) + (overJaar(d) ? ` ${d.slice(0, 4)}` : "") : dagKop(d));
  // Komt eraan (MRRegels komend()): een strook boven Net binnen met alles wat gepland staat, vier in beeld (Tobias); de pijlen in de kop schuiven hem op
  const komtEraan = (slug, keuze) => komendNu(keuze).map((i) => agendaLi(i, slug)).join("") || `<li class="empty">Niets gepland</li>`;
  const dagMaand = (d) => `${+d.slice(8)} ${MAANDEN_KORT[+d.slice(5, 7) - 1]}`;
  // tijdens een reces staat dat naast de kop Komt eraan (Tobias): anders lijkt het of er items ontbreken
  const komtReces = () => { const r = recesOp(VANDAAG, S.data.recessen?.recessen); return r ? `<span class="muted reces">${esc(r.naam)} t/m ${dagMaand(r.tot)}</span>` : ""; };
  const KOMT_KNOPPEN = `<div class="komtknoppen"><button type="button" class="knop licht" data-stap="-1" aria-label="Terug in Komt eraan" title="Terug">${ico("vorige")}</button><button type="button" class="knop licht" data-stap="1" aria-label="Verder vooruit in Komt eraan" title="Verder vooruit">${ico("volgende")}</button></div>`;
  // een klik schuift op tot het laatste item in beeld het eerste is (Tobias). Per adres onthouden voor terug in de browser; begin: daar beginnen
  const _komtBij = new Map(), komtBij = () => _komtBij.get(location.hash) || 0;
  function bindKomt(begin) {
    const ul = $(".list.komt"), lis = [...ul.children], knoppen = $(".komtknoppen"), [terug, verder] = knoppen.children;
    const breed = () => (lis[1] ? lis[1].offsetLeft - lis[0].offsetLeft : ul.clientWidth), inBeeld = () => Math.round(ul.clientWidth / breed());
    let eerste = begin;
    const zet = () => {
      const nu = Math.round(ul.scrollLeft / breed()), n = inBeeld();
      knoppen.hidden = lis.length <= n;
      terug.disabled = nu <= 0; verder.disabled = nu + n >= lis.length;
      lis.forEach((li, i) => { li.inert = i < nu || i >= nu + n; }); // wat buiten beeld is slaat Tab over
      return nu;
    };
    ul.scrollLeft = begin * breed();
    zet();
    new ResizeObserver(zet).observe(ul); // in een ander venster past er meer of minder in beeld
    ul.addEventListener("scroll", () => { _komtBij.set(location.hash, zet()); }, { passive: true });
    ul.addEventListener("scrollend", () => { eerste = zet(); });
    knoppen.addEventListener("click", (e) => {
      const knop = e.target.closest("button"), n = inBeeld();
      if (!knop) return;
      eerste = Math.max(0, Math.min(lis.length - n, eerste + knop.dataset.stap * Math.max(1, n - 1)));
      ul.scrollTo({ left: eerste * breed(), behavior: minderBeweging() ? "auto" : "smooth" });
    });
  }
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
  const beslotenBadge = (i) => (i.soort === "vergadering" && i.a.Besloten ? `<span class="badge stil">Besloten</span>` : "");
  // een item in Komt eraan: dag en tijd, dan onder elkaar de soort, de titel en de commissie (Tobias)
  // een Kameractiviteit of stemming opent op de Agenda (op een themapagina met dat filter); een eigen mijlpaal gaat naar zijn bron
  function agendaLi(i, slug) {
    // "Tweeminutendebat Voedselzekerheid": de soort staat er al boven
    const naam = esc(i.type === "Tweeminutendebat" ? hoofd(i.titel.replace(/^Tweeminutendebat\s+(?=\S)/, "")) : i.titel);
    const hier = SOORTEN[i.soort].anker?.(i);
    const titel = hier ? `<a class="ltitel" href="#agenda/${esc(hier)}${slug ? `?onderwerp=${esc(slug)}` : ""}">${naam}</a>`
      : i.url ? `<a class="ltitel" href="${esc(i.url)}"${i.url.startsWith("#") ? "" : ' target="_blank" rel="noopener"'}>${naam}</a>` : `<span class="ltitel">${naam}</span>`;
    return `<li><div class="datumkol"><span class="dag">${esc(komtDag(i.datum))}</span>${i.tijd ? `<span>${esc(tijdTekst(i))}</span>` : ""}</div>${i.soort === "stemming" ? soortTag(i.type) : agendaTypeTag(i.type, soortTekst(i))}${titel}<div class="regelmeta">${wieMeta(i)}${i.soort === "mijlpaal" ? bronSpan(i) : ""}${beslotenBadge(i)}</div></li>`;
  }
  const NIET_GESTEMD = "nog niet gestemd";
  const standVan = (z) => { const st = S.regels.stemStand(z, VANDAAG); return st.uitslag ? "" : st.dag || NIET_GESTEMD; };
  // een motie of amendement opent op Moties of Amendementen (slug: op de tabel van dat thema) als opengeklapte rij; ook in Net binnen
  // de titel, en eronder op één regel, even belangrijk: indiener, stemverhouding, uitslag of stemdag (Tobias)
  // kop: wat al boven de lijst staat, de stemdag of "nog niet gestemd"; telling: met de stemverhouding
  const motieItems = (ms, slug, kop, telling) => ms.map((z) => `<li><a href="${esc(motieHref(z, slug))}">${esc(hoofd(korteTitel(z)))}</a><div class="regelmeta"><span>${indienersTekst(z)}</span>${telling && z.stemtelling?.voor + z.stemtelling?.tegen ? `<span>Voor ${z.stemtelling.voor} / Tegen ${z.stemtelling.tegen}</span>` : ""}${kop && kop === standVan(z) ? "" : stemStatus(z.nummer, z.uitslag) || uitslagPill(z.uitslag)}</div></li>`).join("");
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
  const geweest = (i) => i.datum < VANDAAG || isVoorbij(i);

  // filters van de werkbalk; onderwerpen in de vaste volgorde uit TAGS, de rest op aantal
  const opAantal = (vs, tel) => [...vs].sort((a, b) => tel.get(b) - tel.get(a) || nlSort.compare(a, b));
  // brief aan de commissie (Groene11, H7.3): alleen deze commissies hebben hier een adres
  const COMMISSIE_MAIL = { "Landbouw, Visserij, Voedselzekerheid en Natuur": "cie.lvvn", "Infrastructuur en Waterstaat": "cie.iw", "Klimaat en Groene Groei": "cie.kgg", "Volkshuisvesting en Ruimtelijke Ordening": "cie.vro", "Economische Zaken": "cie.ez", Defensie: "cie.def" };
  function commissieRegel(c) {
    if (c === "Plenair") return `<span>De plenaire agenda voor volgende week verschijnt meestal vrijdag rond 15:00</span>${extLink("https://www.tweedekamer.nl/debat_en_vergadering/plenaire_vergaderingen", "Plenaire agenda op tweedekamer.nl")}`;
    const pv = (S.data.activiteiten || []).filter((a) => a.Soort === "Procedurevergadering" && a.Status === "Gepland" && a.Datum.slice(0, 10) >= VANDAAG && commissieNaam(a) === c).sort((a, b) => a.Datum.localeCompare(b.Datum))[0];
    const mail = COMMISSIE_MAIL[c] && `${COMMISSIE_MAIL[c]}@tweedekamer.nl`;
    return [pv && `<span>Volgende procedurevergadering: <a href="#agenda/a-${esc(pv.Nummer)}">${dagKort(pv.Datum.slice(0, 10))}</a></span>`, mail && `<span>Brief aan de commissie: <a href="mailto:${mail}">${mail}</a></span>`].filter(Boolean).join("");
  }
  // de Agenda filtert alleen op de tien thema's (Tobias, 15 dec 2026); een tag wordt het thema ervan
  const isThema = (v) => S.T.thema(v)?.thema === v;
  const AGENDA_FILTERS = {
    type: { label: "Type", waarden: (i) => i.types || arr(agendaType(i.type)), orde: () => AGENDA_TYPES, tekst: (v) => esc(v), groep: AGENDA_TYPE_GROEP },
    commissie: { label: "Commissie", waarden: commissieWaarden, orde: (vs, tel) => [...COMMISSIES_VAST, ...opAantal([...vs].filter((v) => !COMMISSIES_VAST.includes(v)), tel)], tekst: (v) => esc(v) },
    onderwerp: { label: "Onderwerp", waarden: (i) => { const t = (i.onderwerpen || []).filter(isThema); return t.length || isPlenair(i) ? t : [""]; }, // een plenaire dinsdag zonder milieustemmingen of -vragen is geen "Geen onderwerp"
      orde: (vs) => [...MRTags.THEMAS.map((t) => t.slug), ""].filter((v) => vs.has(v)), tekst: (v) => esc(v ? S.T.naam(v) : "Geen onderwerp") },
  };
  // dezelfde filterstand als de tabellen (assets/tabel.js), plus Terugblik
  const AGENDA_DEF = { filters: AGENDA_FILTERS, zoektekst: (i) => `${i.titel} ${i.commissie} ${i.type}` };
  // drie weergaven, in deze volgorde (Tobias): Geweest (?terugblik=1), Komend (de standaard) en Aangevraagd (vergaderingen zonder datum, ?aangevraagd=1)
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
  const afWis = (wat) => { if (wat !== "q") for (const f in AGENDA_FILTERS) S.af[f] = []; if (wat !== "filters") S.af.q = $("#wq").value = ""; afToepassen(); };

  // uitgeklapte samenvattingen blijven open als de lijst opnieuw wordt getekend (filter, eerder laden)
  const samOpen = new Set();
  // de inhoud van een regel wordt pas getekend als hij opengaat (Geweest heeft ruim 600 regels): id van de inhoud => functie die de html geeft
  const _inhoud = new Map();
  const vulInhoud = (id) => { const maak = _inhoud.get(id), el = document.getElementById(id); if (maak && el) { _inhoud.delete(id); el.innerHTML = maak(); } };
  window.addEventListener("beforeprint", () => [..._inhoud.keys()].forEach(vulInhoud)); // afdrukken toont alles uitgeklapt
  function zetOpen(k, open) {
    if (open) vulInhoud("b-" + k.id);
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

  // de uitklapknop en de inhoud eronder; id is die van het item (zetOpen onthoudt daarop wat open staat)
  // inhoud: functie die de html geeft
  const uitklapBlok = (id, toon, verberg, inhoud, cls = "") => {
    const open = samOpen.has(id);
    if (!open) _inhoud.set("b-" + id, inhoud);
    return `<button type="button" class="toggle knop${cls}" aria-expanded="${open}" aria-controls="b-${esc(id)}"><span class="dicht">Toon ${toon}</span><span class="opn">Verberg ${verberg}</span><span class="pijltje" aria-hidden="true"></span></button>
      <div class="body-wrap"><div class="body" id="b-${esc(id)}">${open ? inhoud() : ""}</div></div>`;
  };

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
      ${werkbalk("Zoek in de agenda", S.af.q, "", true, "Download agenda")}</div><h2 class="sr-only">Vergaderingen en mijlpalen</h2><div id="agendawrap"></div>`, bind };
  }
  const agendaWerkbalk = () => ({ filters: AGENDA_FILTERS, st: S.af, rijen: [], past: afPast,
    zoek: (q) => { S.af.q = q; afToepassen(); }, zet: (f, vs) => { S.af[f] = vs; afToepassen(); }, wis: () => afWis() });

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
      a.voorzitter ? `<div><h5>Voorzitter</h5><div>${naamFractie(a.voorzitter)}</div></div>` : "",
      (d.deskundigen || []).length ? `<div><h5>Deskundigen</h5>${d.deskundigen.map((x) => `<div>${esc(x.naam)}<div class="small muted">${esc(x.organisatie || "")}</div></div>`).join("")}</div>` : "",
      (a.deelnemers || []).length ? `<div><h5>Deelnemers</h5>${a.deelnemers.filter((x, i, l) => l.findIndex((y) => y.naam === x.naam) === i).map((x) => `<div>${naamFractie(x)}${!x.fractie && x.functie ? ` <span class="small muted">${esc(x.functie)}</span>` : ""}</div>`).join("")}</div>` : "",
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
  // terugkijken en nalezen: de opname, het verslag van de Kamer (met zoekveld, op de pagina van het debat) en gehoord.de
  const transcriptLink = (nummer) => (transcriptVan(nummer) ? `<a href="#debatten/${encodeURIComponent(nummer)}">Lees het transcript</a>` : "");
  const nalezen = (a) => videoLink(a) + transcriptLink(a.Nummer) + gehoordLinks(a);
  const vergaderKnoppen = (a) => (a.Nummer ? deelKnoppen(`#agenda/a-${encodeURIComponent(a.Nummer)}`, vergaderVerwijzing(a)) : "");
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
    const n = heeftAgenda(a) ? puntenVan(a).length : 0, deelnemers = deelnemersBlok(a), transcript = nalezen(a), tz = a.Nummer ? toezeggingenVan([a.Nummer]) : [], pp = ppBij(a);
    if (!n && !ms.length && !tz.length && !pp.length && !(deelnemers && transcript)) return "";
    // de delen van de knop: [tekst bij Toon, tekst bij Verberg]; alleen wat er is, zonder deelnemers
    const delen = [n && ["agenda", "agenda"], ms.length && [telwoord(ms.length, "motie", "moties"), "moties"], pp.length && [telwoord(pp.length, "position paper", "position papers"), "position papers"], tz.length && [telwoord(tz.length, "toezegging", "toezeggingen"), "toezeggingen"]].filter(Boolean);
    // drie of meer delen passen niet in de vaste breedte van de knop: de eerste twee "en meer"
    const kort = (d) => (d.length > 2 ? `${d[0]}, ${d[1]} en meer` : opsomming(d));
    const toon = !delen.length ? "deelnemers" : delen.length > 1 ? kort(delen.map((d) => d[0])) : n ? `agenda (${telwoord(n, "punt", "punten")})` : ms.length ? `${delen[0][0]} (${ms.filter((z) => z.uitslag === "aangenomen").length} aangenomen)` : delen[0][0];
    const wat = kort(delen.map((d) => d[1] || d[0])) || "deelnemers";
    return uitklapBlok(id, toon, wat, () => {
      const inhoud0 = (n ? `<section><h4>Agendapunten${a.agendaGewijzigd ? ` (laatste wijziging: ${fmtKort(a.agendaGewijzigd)})` : ""}</h4>${deelAgenda(a, n)}${agendapuntenBlok(a)}</section>` : "") + (tz.length ? `<section><h4>Toezeggingen</h4>${toezeggingenLijst(tz)}</section>` : "") + (ms.length ? `<section><h4>Moties</h4>${motieLijst(ms)}</section>` : "");
      const inhoud = inhoud0 && gaatOverHtml(S.regels.verwijzingen(a.Onderwerp)) + inhoud0;
      const ppSec = ppSectie(ppLos(a));
      const zij = `${deelnemers ? `<section><h4>Deelnemers</h4><div class="deelnemers">${deelnemers}</div></section>` : ""}`;
      return `${!inhoud && !ppSec ? `<div class="deelnemers">${deelnemers}</div>` : zij ? `<div class="sam-raster"><div class="sam-hoofd">${inhoud}${ppSec}</div><div class="sam-zij">${zij}</div></div>` : `<div>${inhoud}${ppSec}</div>`}
          <div class="uitvoet">${a.besluitenlijst ? docRegel(a.besluitenlijst, "Besluitenlijst") : ""}${verslagRegel(a)}${a.zaal && commissieNaam(a) !== "Plenaire vergadering" ? `<span>Zaal: ${esc(a.zaal)}</span>` : ""}${vergaderKnoppen(a)}${alsKnop(`${url ? extLink(url, "Op tweedekamer.nl") : ""}${transcript}`)}</div>`;
    }, " licht");
  }

  // een stemdag: alle moties en amendementen waarover wordt gestemd, met indiener en appreciatie, per Kamerstukdossier
  function stemLijst(zaken, gepland, kop = "h4") { // in een plenaire dag staan de dossiers onder het kopje van het onderdeel (h5)
    const groepen = new Map();
    for (const z of zaken) { const d = z.dossiers[0]?.titel || "Overig"; if (!groepen.has(d)) groepen.set(d, []); groepen.get(d).push(z); }
    const rij = (z) => { const appr = appreciatie(z); return `<li>${motieA(z, tkUrl(z))}${z.soort === "Amendement" ? "Amendement: " : ""}${esc(hoofd(korteTitel(z)))}</a><div class="regelmeta"><span>${indienerKort(z)}</span>${appr ? `<span>Kabinet: ${esc(appr)}</span>` : ""}${gepland ? "" : uitslagPill(z.uitslag)}</div></li>`; };
    return [...groepen].map(([d, zs]) => `<section><${kop}>${esc(d)}</${kop}><ul class="motielijst">${zs.map(rij).join("")}</ul></section>`).join("");
  }
  function stemBlok(i) {
    // de aantallen staan al in de titel; met allebei erbij is de knop te breed
    const wat = i.titel.includes(" en ") ? "moties en amendementen" : esc(i.titel);
    return uitklapBlok(i.id, wat, wat, () => stemLijst(i.zaken, i.gepland));
  }

  // een vragenuur: de mondelinge vragen over milieu van die dinsdag, met indiener, ministerie en terugkijken op gehoord.de
  function vragenLijst(vragen) {
    const rij = (x) => { const gh = S.data.vragenuur[x.id], wie = indienerKort({ indieners: x.indieners || [] }); return `<li><a href="${esc(MRTags.lijstHref("kamervragen", x.id))}">${esc(hoofd(x.onderwerp || x.titel))}</a><div class="regelmeta">${[wie, x.ministerie && `aan ${esc(x.ministerie)}`].filter(Boolean).map((t) => `<span>${t}</span>`).join("")}${gh ? extLink(`https://gehoord.de/beraadslagingen/${gh}`, "Terugkijken op gehoord.de") : ""}</div></li>`; };
    return `<section><ul class="motielijst">${vragen.map(rij).join("")}</ul></section>`;
  }
  function vragenBlok(i) {
    const n = i.vragen.length, wat = `${n} mondelinge ${n === 1 ? "vraag" : "vragen"}`;
    return uitklapBlok(i.id, wat, wat, () => vragenLijst(i.vragen));
  }

  // Plenaire dag (p-<datum>): Vragenuur, Stemmingen en Regeling van werkzaamheden in één rij; per onderdeel een kopje met de tijd en Debat Direct.
  // Een onderdeel heeft rondes (twee rondes stemmingen staan bij elkaar); een Debat Direct-link staat er alleen met een echt adres (video).
  const rondeStand = (datum, r, nu) => (datum < VANDAAG || r.status === "Uitgevoerd" ? "voorbij" : datum > VANDAAG ? "komt" : r.eind && r.eind < tijdNL(nu) ? "voorbij" : r.tijd && r.tijd <= tijdNL(nu) ? "loopt" : "komt");
  const zaakLinkHref = (z) => (/^(Motie|Amendement)$/.test(z.soort) ? motieHref(z) : /wetgeving/i.test(z.soort) && z.dossiers?.[0] ? wetHref(z) : "");
  function plenairBlok(i, nu = new Date()) {
    const wacht = (t) => !t && i.datum >= VANDAAG; // de Kamer heeft voor deze dag nog niets gepubliceerd
    const deel = (d) => {
      const tijden = d.rondes.map((r) => r.tijd).filter(Boolean).join(" en ");
      const links = d.rondes.filter((r) => r.video).map((r) => { const st = rondeStand(i.datum, r, nu); return `<a href="${esc(r.video)}" target="_blank" rel="noopener">${st === "loopt" ? "Live op Debat Direct" : st === "voorbij" ? "Terugkijken op Debat Direct" : "Debat Direct"}${d.rondes.length > 1 && r.tijd ? `, ${r.tijd}` : ""}</a>`; }).join("");
      let inhoud = "";
      if (d.soort === "Vragenuur") {
        const n = d.vragen.length, t = Math.max(d.aantal || 0, n);
        inhoud = (n ? `<p class="small muted">${n} van de ${t} mondelinge vragen ${n === 1 ? "gaat" : "gaan"} over milieu</p>` : `<p class="small muted">${wacht(t) ? "De mondelinge vragen staan hier na het vragenuur" : "Geen mondelinge vragen over milieu"}</p>`) + (n ? vragenLijst(d.vragen) : "");
      } else if (d.soort === "Stemmingen") {
        const n = d.zaken.length, t = Math.max(d.aantal || 0, n);
        inhoud = (n ? `<p class="small muted">${n} van de ${t} moties en amendementen volgen we op deze site</p>` : `<p class="small muted">${wacht(t) ? "De stemmingen staan hier zodra de Kamer ze publiceert" : "Geen moties of amendementen over milieu"}</p>`) + stemLijst(d.zaken, i.gepland, "h5");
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
    return uitklapBlok(i.id, "onderdelen", "onderdelen", () => i.delen.map(deel).join(""));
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

  const samenvattingBlok = (d, url = "") => uitklapBlok("d-" + d.id, "samenvatting", "samenvatting", () => samenvattingHtml(d, url));
  function samenvattingHtml(d, url) {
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
    return `<div class="sam-raster"><div class="sam-hoofd">
        ${samStempel(d)}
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
        <div class="uitvoet">${verslagRegel({ Nummer: d.activiteit })}${vergaderKnoppen(a)}${alsKnop(`${videoLink({ video: a.video || d.video })}${transcriptLink(d.activiteit)}${url ? extLink(url, "Op tweedekamer.nl") : ""}${d.bron ? extLink(d.bron, "Transcript op gehoord.de") : ""}`)}</div>`;
  }

  // Wat elk soort item (i.soort, regels.js) op de Agenda doet; een nieuw soort is een regel hier:
  // anker: het deel na #agenda/ waar een link naartoe gaat (zonder anker geen link); klaar: is het vandaag al voorbij;
  // komt: kan het "Eerstvolgend" zijn, en moet het nog beginnen; uitklap: de knop met de uitgeklapte inhoud ("" als er niets uit te klappen is).
  const vergadering = {
    anker: (i) => "a-" + i.a.Nummer,
    klaar: (i, nu) => new Date(i.a.Eindtijd || i.a.Datum) < nu,
    komt: (i, nu) => new Date(i.a.Datum) >= nu,
    // hoort een samenvatting bij meer vergaderingen, dan staat ze bij één; de andere verwijzen ernaar
    uitklap: (i) => (i.sam ? (i.samHier ? samenvattingBlok(i.sam, i.url) : "") : agendaBlok(i.a, i.id, i.gepland ? [] : S.regels.motiesBij([i.a.Nummer]), i.url)),
  };
  const SOORTEN = {
    vergadering,
    inbreng: vergadering, // de deadline telt ook als Eerstvolgend (Tobias, 22 dec 2026)
    samenvatting: { uitklap: (i) => samenvattingBlok(i.sam, i.url) },
    mijlpaal: {},
    vragenuur: { anker: (i) => i.id, uitklap: vragenBlok },
    plenair: { anker: (i) => i.id, klaar: (i, nu) => !!i.eind && i.eind < tijdNL(nu), komt: (i, nu) => i.datum > VANDAAG || i.tijd >= tijdNL(nu), uitklap: plenairBlok },
    plaatshouder: {},
    consultatie: {},
    stemming: { anker: (i) => i.id, klaar: (i, nu) => !!i.tijd && i.tijd < tijdNL(nu), komt: (i, nu) => i.datum > VANDAAG || !i.tijd || i.tijd >= tijdNL(nu), uitklap: stemBlok },
  };

  // "Live op Debat Direct" rechts in de regel, alleen vandaag: bij een plenaire dag de eerste ronde die nog niet voorbij is (zonder adres geen link),
  // anders een openbare vergadering die nog niet voorbij is (geen inbrengtermijn)
  function liveLink(i, nu) {
    if (i.datum !== VANDAAG) return "";
    const link = (href, tekst) => `<div class="tl-live"><a href="${esc(href)}" target="_blank" rel="noopener">${tekst}</a></div>`;
    if (i.soort === "plenair") {
      const r = i.delen.flatMap((d) => d.rondes).sort((x, y) => x.tijd.localeCompare(y.tijd)).find((r) => rondeStand(i.datum, r, nu) !== "voorbij");
      return r?.video ? link(r.video, rondeStand(i.datum, r, nu) === "loopt" ? "Live op Debat Direct" : "Debat Direct") : "";
    }
    return i.soort === "vergadering" && !i.a.Besloten && !isVoorbij(i, nu) ? link(i.a.video || "https://debatdirect.tweedekamer.nl/", "Live op Debat Direct") : "";
  }
  // een regel: tijd (met Eerstvolgend), soort, inhoud (titel, meta met onderwerpen) en rechts de uitklapknop; de uitgeklapte inhoud over de volle breedte
  function agendaRegel(i, nu, eerst) {
    const extra = SOORTEN[i.soort].uitklap?.(i, nu) || "", mijlpaal = i.soort === "mijlpaal";
    // een regel die uitklapt: de titel klapt uit, de link naar de Kamer staat in de inhoud
    const titel = i.url && !extra ? `<a href="${esc(i.url)}" ${i.url.startsWith("#") ? "" : 'target="_blank" rel="noopener"'}>${esc(titelVan(i))}</a>` : esc(titelVan(i));
    return `<li class="tl-item${isVoorbij(i, nu) ? " voorbij" : ""}${mijlpaal ? " mijlpaal" : ""}${extra ? " debat" : ""}${extra && samOpen.has(i.id) ? " open" : ""}"${i.id ? ` id="${esc(i.id)}"` : ""}>
        <div class="tl-tijd">${tijdHtml(i)}${i === eerst ? `<span class="badge alarm">Eerstvolgend</span>` : ""}</div>
        ${soortKol(soortTag(soortTekst(i), ""))}
        <div class="tl-inhoud">
          <div class="tl-titel">${titel}</div>
          <div class="tl-meta">${wieMeta(i)}${mijlpaal ? bronSpan(i) : ""}${i.soort === "plaatshouder" ? `<span>agenda nog niet gepubliceerd</span>` : ""}${tweeminutenSpan(i.a)}${beslotenBadge(i)}${i.samHier && i.sam.niveau === "kort" ? `<span class="badge stil" title="Korte samenvatting: alleen de hoofdlijn">Kort</span>` : ""}${i.tags.length && i.soort !== "stemming" ? tagChips(i.tags, S.af.onderwerp) : ""}</div>
          ${i.sam && !i.samHier ? `<div class="tl-verwijs small"><a href="#agenda/d-${esc(i.sam.id)}">Samenvatting bij ${esc(i.sam.titel)}</a></div>` : ""}
        </div>
        ${liveLink(i, nu)}
        ${extra}</li>`;
  }

  // Komend en Geweest: de items per week en per dag. Inbrengtermijnen staan op de dag van de deadline (Tobias, 13 dec 2026: een apart blok
  // bovenin maakte de overgang onoverzichtelijk)
  function tijdlijnHtml(items, terug, start, nu, eerst) {
    const weken = new Map(), recessen = (S.data.recessen || {}).recessen || [], dezeWeek = maandagVan(VANDAAG);
    const week = (w) => { if (!weken.has(w)) weken.set(w, new Map()); return weken.get(w); };
    const dagLijst = (dag) => { const dagen = week(maandagVan(dag)); if (!dagen.has(dag)) dagen.set(dag, []); return dagen.get(dag); };
    for (const i of items) dagLijst(i.datum).push(i);
    if (!terug) dagLijst(VANDAAG); // vandaag staat er altijd
    // recessen (data/recessen.json): alleen in de weekkop, geen eigen rij (Tobias, 17 dec 2026); een week van een reces staat er ook zonder vergaderingen,
    // behalve met een filter: dan alleen weken met resultaten (Tobias, 22 dec 2026)
    if (!afGefilterd()) for (const r of recessen) if (terug ? r.van < VANDAAG && r.tot >= start : r.tot >= VANDAAG) {
      for (let w = maandagVan(!terug && r.van < VANDAAG ? VANDAAG : r.van); w <= (terug && r.tot > VANDAAG ? VANDAAG : r.tot); w = plusDagen(w, 7)) week(w); // Geweest: geen weken die nog moeten komen
    }
    const opDag = (m) => [...m].sort(([a], [b]) => (terug ? b.localeCompare(a) : a.localeCompare(b)));
    const LABEL = { [dezeWeek]: "Deze week", [plusDagen(dezeWeek, 7)]: "Volgende week", [plusDagen(dezeWeek, -7)]: "Vorige week" };
    const dagHtml = ([dag, l]) => {
      const isV = dag === VANDAAG, klaar = isV && l.every((i) => isVoorbij(i, nu)); // rood alleen zolang er vandaag nog iets komt
      return `<div class="tl-dag ${isV ? "vandaag" : ""}${klaar ? " klaar" : ""} ${dag < VANDAAG ? "verleden" : ""}" ${isV ? 'id="vandaag"' : ""}>
            <div class="tl-datum"><span class="dag">${dagKort(dag)}</span>${isV ? `<span class="vandaag-label">Vandaag</span>` : ""}</div>
            <ul class="tl-lijst">${l.length ? l.sort(opK).map((i) => agendaRegel(i, nu, eerst)).join("") : `<li class="tl-item leeg muted">${afGefilterd() ? "Vandaag niets gevonden" : "Geen vergaderingen vandaag"}</li>`}</ul>
          </div>`;
    };
    return weekKoppen(opDag(weken), recessen).map(({ weken: ws, dagen, reces }) => {
      const w = ws[0], laatste = ws.at(-1), eind = plusDagen(laatste, 6), samen = ws.length > 1;
      const n = [...dagen.values()].reduce((s, l) => s + l.length, 0);
      return `<section class="tl-week ${w < dezeWeek ? "verleden" : ""}">
        <h3 class="tl-weekkop">Week ${weekNr(w)}${samen ? `${ws.length > 2 ? " t/m" : " en"} ${weekNr(laatste)}` : ""}${LABEL[w] && !samen ? ` <span class="weeklabel">${LABEL[w]}</span>` : ""} <span class="muted">${dagMaand(w)} t/m ${dagMaand(eind)} ${eind.slice(0, 4)}</span>${reces ? ` <span class="muted small">${esc(recesNaam(reces, w, eind, dagMaand))}</span>` : ""}${n ? ` <span class="muted small">${n} ${n === 1 ? "item" : "items"}</span>` : ""}</h3>
        ${opDag(dagen).map(dagHtml).join("")}
      </section>`;
    }).join("");
  }
  // elders: hoeveel er met hetzelfde zoekwoord en dezelfde filters in de andere weergave staat (Komend of Geweest)
  const nietsHier = (elders = 0) => nietsGevonden("Niets", AGENDA_DEF, S.af) + (elders ? ` <a class="chip" href="${esc(afUrl(S.af.terug ? "" : "terug"))}" data-modus="${S.af.terug ? "" : "terug"}">${nl(elders)} in ${S.af.terug ? "Komend" : "Geweest"}</a>` : "");
  // Aangevraagd: plenaire debatten die de Kamer heeft aangevraagd en nog niet heeft ingepland, nieuwste aanvraag eerst; daaronder de commissievergaderingen zonder datum
  function aangevraagdHtml(items) {
    const termijnSpan = (i) => (!i.vervalt ? "" : i.vervalt >= VANDAAG ? `<span>vervalt ${fmtKort(i.vervalt)}, tenzij verlengd</span>` : `<span>12 weken voorbij, mogelijk verlengd</span>`);
    const plenair = (i) => i.a.Voortouwafkorting === "TK";
    const groep = (naam, l) => (l.length ? `<h3 class="groepkop">${naam}</h3><ul class="list aanvragen">${l.map((i) => `<li>${soortKol(soortTag(i.type))}<a class="ltitel" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.titel)}</a><div class="regelmeta">${i.aangevraagd ? `<span class="datum">aangevraagd ${fmtKort(i.aangevraagd)}</span>` : ""}${plenair(i) ? "" : wieMeta(i)}${termijnSpan(i)}${tweeminutenSpan(i.a)}</div>${tagChips(i.tags, S.af.onderwerp)}</li>`).join("")}</ul>` : "");
    return `${items.length ? groep("Plenaire debatten", items.filter(plenair)) + groep("Commissievergaderingen", items.filter((i) => !plenair(i)))
      : `<p class="empty">${afGefilterd() ? nietsHier() : "Geen vergaderingen zonder datum"}</p>`}`;
  }
  const zonderDagHtml = (items) => (items.length ? `<h3 class="groepkop">Mijlpalen zonder vaste dag</h3><ul class="list">${items.map((i) => `<li>${soortKol(soortTag(i.type))}${i.url ? `<a class="ltitel" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.titel)}</a>` : `<span class="ltitel">${esc(i.titel)}</span>`}<div class="regelmeta"><span class="datum">${fmtDatum(i.datum)}</span>${bronSpan(i)}</div>${tagChips(i.tags, S.af.onderwerp)}</li>`).join("")}</ul>` : "");

  function renderAgenda() {
    const el = $("#agendawrap");
    if (!el) return;
    const { terug, aan } = S.af, { vast, vaag } = tijdlijnItems(), nu = new Date(), start = S.data.config.startdatum || "2025-11-12";
    // het zichtbare bereik; daarover gaan ook de aantallen in de filtermenu's.
    // plenaire stemmingen als eigen regel per dag (ook in Geweest); de aantallen volgen het filter Onderwerp, zonder commissie
    const weergave = (terug) => [...S.regels.stemItems(VANDAAG, S.af.onderwerp, { geweest: terug }), ...vast.filter((i) => (terug ? geweest(i) : i.datum >= VANDAAG))];
    const bereik = aan ? S.regels.aangevraagd() : weergave(terug);
    const items = bereik.filter((i) => afPast(i));
    const niets = () => nietsHier(weergave(!terug).filter((i) => afPast(i)).length);

    // de schakelaar staat naast de titel (UI-plan batch 2); de filters gaan mee naar de andere weergave
    $("#agendaknoppen").innerHTML = `<nav class="schakelaar" aria-label="Weergave">
        ${[["terug", "Geweest"], ["", "Komend"], ["aangevraagd", "Aangevraagd"]].map(([m, naam]) => `<a href="${esc(afUrl(m))}" data-modus="${m}"${m === afModus() ? ' aria-current="page"' : ""}>${naam}</a>`).join("\n        ")}</nav>`;
    tekenWerkbalk({ ...agendaWerkbalk(), rijen: bereik });
    meldAantal(items.length);

    _inhoud.clear();
    // één regel boven elke weergave (Tobias, 22 dec 2026): links aantal en links zoals boven elke tabel, rechts wat bij de ene gekozen commissie hoort
    const commissie = S.af.commissie.length === 1 && commissieRegel(S.af.commissie[0]);
    const aantal = aan || afGefilterd() ? `<p>${afGefilterd() ? `${nl(items.length)} van ` : ""}${nl(bereik.length)} ${aan ? "vergaderingen zonder datum" : "items"}${items.length ? zoekVerder(S.af.q) : ""}</p>` : "";
    const telregel = aantal ? `<div class="telregel tabeltel agendatel small muted">${aantal}${commissie ? `<p>${commissie}</p>` : ""}</div>` : "";
    const afspraken = aan || terug ? [] : items.map(MRIcs.item).filter(Boolean); // minder dan de items: zonder vaste dag of nog niet gepubliceerd telt niet mee
    $("#dlmenu").hidden = !afspraken.length;
    $("#dluitleg").textContent = `${nl(afspraken.length)} ${afspraken.length === 1 ? "afspraak" : "afspraken"} als .ics-bestand, voor Outlook, Google of Apple Agenda. Verplaatst de Kamer een vergadering, dan verandert die niet mee in je eigen agenda.`;
    if (aan) el.innerHTML = telregel + aangevraagdHtml(items);
    else {
      const eerst = terug ? null : items.filter((i) => i.gepland && SOORTEN[i.soort].komt?.(i, nu)).sort(opK)[0];
      el.innerHTML = `${telregel}
      <div class="tijdlijn">${(items.length || !afGefilterd()) && tijdlijnHtml(items, terug, start, nu, eerst) || `<p class="empty">${afGefilterd() ? niets() : "Niets in deze periode"}</p>`}</div>
      ${terug ? `<p class="small muted">Begin van de Kamerperiode (${fmtKort(start)})</p><a class="knop naar-ander" href="${esc(afUrl(""))}" data-modus="">Naar komende vergaderingen</a>` : zonderDagHtml(vaag.filter((i) => afPast(i)))}`;
    }
    $("#dlknop").onclick = () => download(`milieuradar-agenda-${VANDAAG}.ics`, MRIcs.kalender(afspraken), "text/calendar");
    el.querySelectorAll("[data-wisniets]").forEach((b) => b.addEventListener("click", () => { afWis(b.dataset.wisniets); focusZoek($("#wq")); }));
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

  window.MRAgenda = { toezeggingBrieven, agenda, komtEraan, komtReces, KOMT_KNOPPEN, komtBij, bindKomt, motieItems, NIET_GESTEMD };
})();
