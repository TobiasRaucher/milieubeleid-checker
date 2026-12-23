/* MilieuRadar: Wetgeving (#wetgeving, #wetgeving/wetten, #wetgeving/<Kamerstuk>): de tabel met wetsvoorstellen, Geldende wetten en de pagina per wetsvoorstel.
   Laadt na kerndocumenten.js en moties.js. */
(function () {
  "use strict";
  const { AFGEDAAN, DICTUM, WET_FASEN, WET_STAPPEN, amvbFase, isVraag, tkPlenair } = window.MRRegels;
  const { S, VANDAAG, detailKader, dagKort, esc, extLink, fmtKort, gaatOverHtml, hoofd, indienerKort, isVervangen, lijstBlok, metDeel, motiesEnAmendementen, naamFractie, nl, onderwerpKlein, opsomming, stemStatus, telwoord, termijn, tagChips, uitslagPill, wetNr, wetsvoorstellenTK, zaakVanNr } = window.MRKern;
  const { docKnop, docRegel, mlinks, vulTeksten } = window.MRDocument;
  const { kamerstukLabel, tkUrl, verwijzing, wetHref } = window.MRTags;
  const { kdData, kdDetail, kdVerwijzing } = window.MRKerndocumenten;
  const { kolomPagina, kruimel, leegCel, opVolgorde, tagFilter, tagKolom } = window.MRTabel;
  const { motieDetail } = window.MRMoties;
  /* ---------- Wetgeving ---------- */
  // Wetsvoorstellen uit de open data van de Kamer (soort Wetgeving of Initiatiefwetgeving in de gevolgde Kamerstukdossiers).
  const wetSoort = (z) => (z.soort === "Initiatiefwetgeving" ? "Initiatiefwetsvoorstel" : "Regering");
  // een stap van wetStappen() (MRRegels) als regel op de pagina
  function stapHtml(x) {
    if (x.soort === "staatsblad") return `Gepubliceerd in het Staatsblad: ${extLink(x.stuk.link, x.tekst)}`;
    if (x.soort === "eerstekamer") return `Eerste Kamer: ${extLink(x.stuk.link, x.tekst)} <span class="muted mono">${esc(x.kenmerk)}</span>`;
    if (x.soort === "stuk") return docRegel({ ...x.stuk, id: x.stuk.document }, x.tekst, ` <span class="muted mono">${esc(x.kenmerk)}</span>`);
    if (x.soort === "consultatie") return `${x.link ? extLink(x.link, x.tekst) : x.tekst}${x.eind ? `, tot en met ${fmtKort(x.eind)}` : ""}`;
    if (x.soort === "activiteit") return x.opAgenda ? `<a href="#agenda/a-${esc(x.act.Nummer)}">${esc(x.tekst)}</a>` : extLink(x.act.tkLink, x.tekst);
    if (x.soort === "stemming") return x.activiteit ? extLink(tkPlenair(x.activiteit), x.tekst) : esc(x.tekst);
    return esc(x.tekst);
  }
  const wetStappen = (z) => S.regels.wetStappen(z, VANDAAG).map((x) => ({ ...x, html: stapHtml(x), label: x.inbreng ? termijn("Sluit", x.datum) : "" }));
  // de wetten in een titel (MRRegels.wetDelen), met de Geldende wetten uit Kerndocumenten
  const wetDelen = (t) => window.MRRegels.wetDelen(t, kdData().reeksen.filter((d) => d.groep === "wet"));
  // de titel met de wetten (en EU-recht) vet; in een lijst één link naar het wetsvoorstel, zonder href (de pagina zelf) platte tekst.
  // Geen links in een titel (Tobias, 11 dec 2026): die staan onder "Gaat over"
  const wetTekst = (z) => (z.titel || z.onderwerp || "").replace(/\s+/g, " ").trim();
  const wetTitel = (z, href = wetHref(z)) => {
    const t = wetTekst(z);
    let pos = 0, html = "";
    for (const [i, n] of wetDelen(t)) { html += `${esc(t.slice(pos, i))}<strong>${esc(t.slice(i, n))}</strong>`; pos = n; }
    html += esc(t.slice(pos));
    return href ? `<a class="ltitel wet" href="${href}">${html}</a>` : html;
  };
  // "Gaat over" (de wetten, het EU-recht en de kerndocumenten in een titel) staat bovenaan elke uitgeklapte rij: tabel.js tekent hem uit de rij
  // (kolom met `tekst`), op de wetspagina en in de uitgeklapte agenda staat hij hier en in agenda.js
  const wettenInTitel = (z) => gaatOverHtml(S.regels.verwijzingen(wetTekst(z)));
  // Raad van State: kolom en filter (naam van het oordeel), en de regel op de pagina en in de uitgeklapte rij
  const GEEN_ADVIES = "Geen advies bekend", NIET_OPENBAAR = "Advies nog niet openbaar", ZONDER_OORDEEL = "Advies zonder vaste slotzin";
  // het advies over een ontwerp wordt openbaar als het voorstel bij de Kamer ligt of het besluit in het Staatsblad staat
  const adviesNaam = (d, z) => (!d ? (z.stappen?.advies ? NIET_OPENBAAR : GEEN_ADVIES) : DICTUM[d.dictum]?.naam || ZONDER_OORDEEL);
  // van: het advies bij een rij, of null; ook voor de tabel AMvB's (documenten.js)
  const adviesFilter = (van) => ({ label: "Advies", waarden: (z) => [adviesNaam(van(z), z)], orde: opVolgorde([...Object.values(DICTUM).map((d) => d.naam), ZONDER_OORDEEL, NIET_OPENBAAR, GEEN_ADVIES]), tekst: (v) => esc(v) });
  const adviesKolom = (van) => ({ filter: "advies", cel: (z) => { const n = adviesNaam(van(z), z); return [GEEN_ADVIES, NIET_OPENBAAR, ZONDER_OORDEEL].includes(n) ? leegCel(n) : esc(n); } });
  const oordeelRegel = (d, wat, ding) => (DICTUM[d?.dictum] ? `<p>Raad van State over het ontwerp: <strong>${esc(DICTUM[d.dictum].zin(wat))}</strong>. Het ${ding} kan daarna zijn aangepast.</p>` : "");
  const adviesRegel = (z) => oordeelRegel(S.regels.wetAdvies(z), z.soort === "Initiatiefwetgeving" ? "niet in behandeling nemen" : "niet indienen", "voorstel");
  const adviesKnop = (z) => { const d = S.regels.wetAdvies(z); return d ? docKnop({ ...d, id: d.document, verwijzing: `Advies van de Raad van State bij ${verwijzing(z)}, ${fmtKort(d.datum)}` }, "Lees het advies van de Raad van State", "licht") : ""; };
  // uitgeklapte rij en eigen pagina van een ontwerp (S.regels.ontwerpen()): wat het is, het verloop tot nu toe, de bronnen; ook voor AMvB's en regelingen
  const VORM = { Wet: "Wetsvoorstel", Amvb: "AMvB", Regeling: "Regeling" }, ONTWERP_VAN = { Wet: "Ontwerp van een wet", Amvb: "Ontwerp van een AMvB", Regeling: "Ontwerp van een regeling" };
  function ontwerpDetail(x) {
    const s = x.stappen, stap = (d, t) => (d ? [[d, t]] : []);
    const verloop = [...stap(s.start || s.eind, s.start ? `Internetconsultatie${s.eind ? `, tot en met ${fmtKort(s.eind)}` : ""}` : `Internetconsultatie ${s.eind >= VANDAAG ? "sluit" : "gesloten"}`),
      ...stap(s.ministerraad, "Akkoord van de ministerraad"), ...(x.brieven.length ? [] : stap(s.voorhang, "In voorhang bij de Eerste en Tweede Kamer")),
      ...x.brieven.map((b) => [b.datum, docRegel({ ...b, titel: b.onderwerp }, "Kamerbrief bij het ontwerp (voorhang)")]),
      ...stap(s.bijRvS, "Naar de Raad van State voor advies"), ...stap(s.advies, "Advies van de Raad van State uitgebracht (nog niet openbaar)")].sort((a, b) => a[0].localeCompare(b[0]));
    const isOpen = amvbFase(x, VANDAAG) === "In consultatie";
    return `<p>${ONTWERP_VAN[x.vorm]}${x.ministerie ? ` · ministerie van ${esc(x.ministerie)}` : ""}${x.kalender ? ` · <span class="mono">${esc(x.id)}</span>` : ""}</p>
      ${x.opschrift && x.opschrift !== x.titel ? `<p>${esc(hoofd(x.opschrift))}</p>` : ""}
      ${(s.eind || !x.kalender) && isOpen ? `<p>Open voor reacties op internetconsultatie.nl${s.eind ? ` tot en met ${fmtKort(s.eind)}` : ""}.</p>` : ""}
      ${x.vorm === "Regeling" ? `<p>Een regeling stelt de minister zelf vast; de Kamer stemt er niet over.</p>` : ""}
      ${lijstBlok("Verloop", verloop.map(([d, t]) => `<span class="datum">${fmtKort(d)}</span> ${t}`))}
      ${mlinks(isOpen && x.link ? `<a class="knop" href="${esc(x.link)}" target="_blank" rel="noopener">Reageer op internetconsultatie.nl</a>` : "", `${!isOpen && x.link ? extLink(x.link, "Bekijk de internetconsultatie") : ""}${x.kalender ? extLink(x.kalender, "Op wetgevingskalender.overheid.nl") : ""}`)}`;
  }
  // Consultaties (#consultaties, 23 dec 2026, Tobias): alles waarop je nu kunt reageren, eerst wat het eerst sluit. Daarna staat een ontwerp op Wetsvoorstellen of
  // AMvB's en regelingen (S.regels.ontwerpen(tab)); zo staat elk ontwerp op één pagina
  const CONSULTATIE_DEF = {
    tab: "consultaties", titel: "Consultaties", hint: "Zoek op titel of ministerie",
    voet: "Ontwerpen van wetten, AMvB's en regelingen over milieu, klimaat, energie, water, natuur en leefomgeving waarop iedereen nu kan reageren, van internetconsultatie.nl en uit de Wetgevingskalender. Na de sluiting staat een ontwerp op Wetsvoorstellen of op AMvB's en regelingen.",
    verwijzing, eenheid: "consultaties", knopLabel: "Details",
    // zonder datum laat tabelVolgorde deze volgorde staan
    rijen: () => S.regels.ontwerpen("consultaties").sort((a, b) => (a.stappen.eind || "9").localeCompare(b.stappen.eind || "9")),
    datum: () => "", sleutel: (x) => x.id,
    zoektekst: (x) => `${x.titel} ${x.opschrift || ""} ${x.id} ${x.ministerie || ""} ${VORM[x.vorm]}`,
    filters: {
      soort: { label: "Soort", waarden: (x) => [VORM[x.vorm]], orde: opVolgorde(Object.values(VORM)), tekst: (v) => esc(v) },
      ministerie: { label: "Ministerie", waarden: (x) => [x.ministerie || "Meer dan één ministerie"], orde: opVolgorde([]), tekst: (v) => esc(v) },
      onderwerp: tagFilter((x, TH) => TH.zaak(x)),
    },
    kolommen: [
      { titel: true, kop: "Consultatie", thCls: "ond", tdCls: "ond", tekst: wetTekst, cel: (x) => wetTitel(x, "") },
      { filter: "soort", cel: (x) => esc(VORM[x.vorm]) },
      { filter: "ministerie", cel: (x) => (x.ministerie ? esc(x.ministerie) : leegCel("Meer dan één ministerie")) },
      tagKolom((x, TH) => TH.zaak(x)),
      { kop: "Open tot en met", thCls: "rechts", tdCls: "datum rechts", cel: (x) => (x.stappen.eind ? fmtKort(x.stappen.eind) : leegCel("Einddatum niet bekend")) },
    ],
    detail: ontwerpDetail,
  };
  const WET_DEF = {
    tab: "wetgeving", titel: "Wetsvoorstellen", hint: "Zoek op titel, nummer of indiener",
    voet: "Wetsvoorstellen sinds 2019 over milieu, klimaat, energie, water, natuur en leefomgeving, uit de open data van de Tweede Kamer, en ontwerpen die het kabinet nog voorbereidt, uit de Wetgevingskalender en van internetconsultatie.nl. De datum is de dag van indiening, bij een ontwerp de laatste stap. Advies is het oordeel van de Raad van State over het ontwerp; de tekst kan daarna zijn aangepast.",
    pagina: (z) => (z.ontwerp ? `#wetgeving/${z.id}` : wetHref(z)), consultaties: ["Wetsvoorstel"], verwijzing, eenheid: "wetsvoorstellen", knopLabel: "Details",
    rijen: () => [...S.regels.ontwerpen("wetgeving"), ...wetsvoorstellenTK()],
    datum: (z) => z.gestartOp, sleutel: (z) => z.nummer,
    zoektekst: (z) => `${z.titel} ${z.opschrift || z.onderwerp} ${z.citeertitel || ""} ${z.nummer} ${kamerstukLabel(z.dossiers)} ${z.indieners.map((i) => i.naam).join(" ")}`,
    filters: {
      onderwerp: tagFilter((z, TH) => TH.zaak(z)),
      status: { label: "Status", waarden: (z) => [S.regels.wetStatus(z, VANDAAG)], orde: opVolgorde(["in voorbereiding", "bij Raad van State", "advies uitgebracht", "schriftelijke ronde", "debat", "stemming Tweede Kamer", "Eerste Kamer", ...AFGEDAAN]), tekst: (v) => uitslagPill(v) },
      advies: adviesFilter((z) => S.regels.wetAdvies(z)),
      soort: { label: "Indiener", waarden: (z) => [wetSoort(z)], orde: opVolgorde(["Regering", "Initiatiefwetsvoorstel"]), tekst: (v) => esc(v === "Regering" ? "Regering" : "Kamerleden (initiatief)") },
    },
    kolommen: [
      { titel: true, kop: "Wetsvoorstel", thCls: "ond", tdCls: "ond", tekst: wetTekst, cel: (z) => (z.ontwerp ? wetTitel(z, "") : wetTitel(z)) },
      { filter: "status", tdCls: "uitslag", cel: (z) => uitslagPill(S.regels.wetStatus(z, VANDAAG)) },
      adviesKolom((z) => S.regels.wetAdvies(z)),
      { filter: "soort", tdCls: "indiener", cel: (z) => (z.soort === "Initiatiefwetgeving" ? indienerKort(z) : "Regering") },
      tagKolom((z, TH) => TH.zaak(z)),
      { kop: "Kamerstuk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (z) => (z.ontwerp ? leegCel("Nog geen Kamerstuk") : esc(kamerstukLabel(z.dossiers))) },
      { datum: true, kop: "Datum" },
    ],
    // uitgeklapte rij: kenmerken, fase en volgende stap; het hele verloop staat op de eigen pagina
    detail: (z) => {
      if (z.ontwerp) return ontwerpDetail(z);
      const door = z.indieners.map(naamFractie);
      const ks = z.dossiers[0];
      return `<p>Zaak <span class="mono">${esc(z.nummer)}</span>${ks ? ` · Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span>` : ""} · ingediend ${fmtKort(z.gestartOp)}${door.length ? `, door ${opsomming(door)}` : ""}</p>
        ${faseBlok(z)}
        ${mlinks(`<a class="knop" href="${wetHref(z)}">Alles over dit wetsvoorstel</a>${adviesKnop(z)}`, extLink(tkUrl(z), "Op tweedekamer.nl"))}`;
    },
  };
  function faseBlok(z) {
    const fase = S.regels.wetFase(z), volgende = wetStappen(z).find((x) => x.gepland), dat = S.regels.wetFaseDatums(z);
    // onder een afgeronde fase de dag waarop die begon; onder de huidige de volgende datum als die bekend is
    const onder = (i) => (i === fase && fase < 4 ? (volgende ? `volgende: ${fmtKort(volgende.datum)}` : "") : dat[i] ? fmtKort(dat[i]) : "");
    // stap 0 (Kabinet) is altijd klaar; stap i hoort bij wetFase i-1
    const eind = z.uitslag && z.uitslag !== "aangenomen" ? z.uitslag[0].toUpperCase() + z.uitslag.slice(1) : "";
    const li = (st, i) => {
      const f = i - 1, naam = i === 5 && fase === 4 && eind ? eind : st.naam;
      return `<li class="${f < fase || fase === 4 || i === 0 ? "klaar" : f === fase ? "nu" : ""}"${f === fase ? ` aria-current="step"` : ""} title="${esc(st.uitleg)}">${esc(naam)}${i && onder(f) ? `<span class="wf-datum">${onder(f)}</span>` : ""}</li>`;
    };
    return `<div class="mstemming">
      <ol class="wfasen" aria-label="Fase">${WET_STAPPEN.map(li).join("")}</ol>
      ${volgende ? `<div class="wp-stap"><p class="k">Volgende stap</p><p class="wp-stapnaam">${volgende.html}</p>
        <p class="wp-stapmeta"><span class="datum">${hoofd(dagKort(volgende.datum))}${volgende.tijd ? ` ${volgende.tijd}` : ""}</span>${volgende.wie ? `<span>${esc(volgende.wie)}</span>` : ""}${volgende.label || termijn("", volgende.datum)}</p></div>`
        : fase === 3 ? `<p>Aangenomen door de Tweede Kamer; nu bij de Eerste Kamer.</p>`
        : S.regels.wetStb(z) ? `<p>Aangenomen door de Eerste Kamer en gepubliceerd in het Staatsblad (${fmtKort(S.regels.wetStb(z).datum)}).</p>` : ""}
      ${adviesRegel(z)}
    </div>`;
  }

  /* Pagina per wetsvoorstel (#wetgeving/<Kamerstuknummer>): fase, dan één tijdlijn per dag (oudste boven) met de stappen,
     Kamerstukken, vergaderingen, eigen mijlpalen (agenda.json met "kamerstuk") en moties en amendementen per stemdag;
     onderaan Kamervragen die het Kamerstuknummer of de titel noemen ("Mogelijk gerelateerd"). */
  function stemBlokken(z) {
    const nr = wetNr(z), perDag = new Map();
    for (const x of motiesEnAmendementen().filter((x) => !isVervangen(x) && x.dossiers.some((d) => String(d.nummer) === nr))) {
      const dag = S.regels.stemStand(x, VANDAAG).dag || x.gestartOp;
      if (!perDag.has(dag)) perDag.set(dag, []);
      perDag.get(dag).push(x);
    }
    return [...perDag].map(([dag, xs]) => {
      xs.sort((a, b) => (a.soort === b.soort ? (a.volgnummer || 0) - (b.volgnummer || 0) : a.soort === "Amendement" ? -1 : 1));
      const gestemd = xs.some((x) => x.stemtelling), gepland = !gestemd && xs.some((x) => S.data.stemmingen[x.nummer] === dag);
      const am = xs.filter((x) => x.soort === "Amendement").length, mo = xs.length - am;
      const wat = [am && telwoord(am, "amendement", "amendementen"), mo && telwoord(mo, "motie", "moties")].filter(Boolean).join(" en ");
      return { datum: dag, gepland, html: `${gestemd ? "Gestemd over" : gepland ? "Stemming over" : "Ingediend:"} ${wat}
        <ul class="wtl-zaken">${xs.map((x) => `<li><details class="wtl-zaak" data-zaak="${esc(x.nummer)}"><summary>${stemStatus(x.nummer, x.uitslag) || uitslagPill(x.uitslag)}<span>${esc(x.soort)} over ${esc(onderwerpKlein(x))} <span class="muted">${indienerKort(x)}</span></span></summary><div class="wtl-detail"></div></details></li>`).join("")}</ul>` };
    });
  }
  // een motie of amendement in de tijdlijn klapt open met dezelfde inhoud als de rij op Moties
  document.addEventListener("toggle", (e) => {
    const d = e.target;
    if (!d.matches?.("details.wtl-zaak") || !d.open || d.dataset.klaar) return;
    const z = zaakVanNr(d.dataset.zaak);
    if (!z) return;
    d.dataset.klaar = "1";
    const plek = d.querySelector(".wtl-detail");
    plek.innerHTML = detailKader(motieDetail(z));
    vulTeksten(plek);
  }, true);
  function wetPagina(nr) {
    const terug = kruimel([["Documenten"], ["Wetsvoorstellen", "#wetgeving"]]);
    const z = wetsvoorstellenTK().find((x) => wetNr(x) === nr);
    if (!z) return `${terug}<h1>Wetsvoorstel niet gevonden</h1><p>Kamerstuk ${esc(nr)} staat niet tussen de wetsvoorstellen op deze site. ${extLink(tkUrl({ soort: "Wetgeving", dossiers: [{ nummer: nr }] }), "Zoek het op tweedekamer.nl")}</p>`;
    const mijlpalen = window.MRTags.eigenAgenda(S.data).filter((m) => String(m.kamerstuk || "") === nr && /^\d{4}-\d{2}-\d{2}/.test(m.datum || ""))
      .map((m) => ({ datum: m.datum.slice(0, 10), gepland: m.datum.slice(0, 10) >= VANDAAG, html: `${esc(m.type || "Mijlpaal")}: ${extLink(m.url, m.titel)} (volgens ${esc(m.bron || "bron")} van ${fmtKort(m.brondatum)})` }));
    const items = [...wetStappen(z), ...stemBlokken(z), ...mijlpalen].filter((x) => x.datum).sort((a, b) => a.datum.localeCompare(b.datum));
    const dagen = new Map();
    for (const x of items) { if (!dagen.has(x.datum)) dagen.set(x.datum, []); dagen.get(x.datum).push(x); }
    // per jaar een kop die blijft staan bij scrollen, met Kamerstuk en fase: zo weet je waar je bent in een lange tijdlijn
    const jaren = new Map();
    for (const dag of dagen) { const j = dag[0].slice(0, 4); if (!jaren.has(j)) jaren.set(j, []); jaren.get(j).push(dag); }
    // Kamervragen die het Kamerstuknummer ("37052" of "37 052") of de (citeer)titel noemen; een vraag en haar antwoord samen
    const rx = new RegExp(`\\b${nr.slice(0, 2)} ?${nr.slice(2)}\\b`), titels = [z.citeertitel, z.titel].filter(Boolean).map((t) => t.toLowerCase());
    const vragen = (S.data.stukken || []).filter(isVraag).filter((q) => {
      const t = `${q.onderwerp || ""} ${q.titel || ""}`;
      return rx.test(t) || titels.some((x) => t.toLowerCase().includes(x));
    });
    // de nieuwste leesbare tekst van het voorstel (ook "Gewijzigd voorstel van wet")
    const voorstel = [...(S.data.wetstukken[nr] || [])].filter((d) => /voorstel van wet/i.test(d.titel) && docKnop(d, "x")).sort((a, b) => b.datum.localeCompare(a.datum))[0];
    const door = z.soort === "Initiatiefwetgeving" ? opsomming(z.indieners.map(naamFractie)) : "Regering";
    // kerncijfers: één strook, het getal eerst; moties en amendementen openen hun tabel gefilterd op het Kamerstuk
    const mea = motiesEnAmendementen().filter((x) => !isVervangen(x) && x.dossiers.some((d) => String(d.nummer) === nr)), am = mea.filter((x) => x.soort === "Amendement").length;
    const cijfer = (n, een, meer, href) => `<${href ? `a href="${href}"` : "div"} class="stat"><div class="num">${nl(n)}</div><div class="lbl">${n === 1 ? een : meer}</div></${href ? "a" : "div"}>`;
    const stats = `<div class="stats vier wp-stats">${cijfer(wetStappen(z).filter((x) => x.soort === "stuk").length, "Kamerstuk", "Kamerstukken")}${cijfer(mea.length - am, "motie", "moties", `#moties?q=${nr}`)}${cijfer(am, "amendement", "amendementen", `#amendementen?q=${nr}`)}${cijfer(vragen.length, "Kamervraag", "Kamervragen")}</div>`;
    return `${terug}
      <h1 class="wp-titel">${wetTitel(z, "")}</h1>
      <p class="wp-meta"><span>Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span></span><span>ingediend ${fmtKort(z.gestartOp)}</span><span>${door}</span>${tagChips(S.TH.zaak(z))}</p>
      ${wettenInTitel(z)}
      ${stats}
      <div class="wp-fase">${faseBlok(z)}</div>
      ${metDeel(mlinks(`${voorstel ? docKnop({ ...voorstel, id: voorstel.document }, "Lees het wetsvoorstel", "") : ""}${adviesKnop(z)}`, extLink(tkUrl(z), "Op tweedekamer.nl"), " wp-links"), wetHref(z), verwijzing(z))}
      <h2>Wetgevingsproces</h2>
      ${[...jaren].map(([j, ds]) => `<section class="wtl-jaar"><h3 class="tl-weekkop">${j}<span class="muted">Kamerstuk ${esc(nr)} · ${WET_FASEN[S.regels.wetFase(z)]}</span></h3>
        <ol class="wtl">${ds.map(([d, xs]) => `<li><span class="datum">${fmtKort(d)}</span><ul>${xs.map((x) => `<li>${x.html}${x.gepland ? ` <span class="muted">(gepland)</span>` : ""}</li>`).join("")}</ul></li>`).join("")}</ol></section>`).join("")}
      ${vragen.length ? `<h2>Mogelijk gerelateerd</h2><p class="wp-uitleg">Kamervragen die het Kamerstuknummer of de titel van dit wetsvoorstel noemen.</p>
        <ul class="mstappen">${vragen.map((q) => `<li><span class="datum">${fmtKort(q.datum)}</span> <a href="#vragen?open=${encodeURIComponent(q.id)}">${esc(q.onderwerp || q.titel)}</a></li>`).join("")}</ul>` : ""}`;
  }
  // Geldende wetten: de kerndocumenten uit groepen met pagina "wetgeving" (Wettelijk kader in data/kerndocumenten.json)
  function wettenDef() {
    const K = kdData(), groepen = new Set(K.groepen.filter((g) => g.pagina === "wetgeving").map((g) => g.id));
    return {
      tab: "wetgeving/wetten", titel: "Geldende wetten", hint: "Zoek op naam of BWBR-nummer",
      voet: "Geldende wetten die het kader vormen voor het milieubeleid; de knop in een uitgeklapte wet opent de geldende tekst op wetten.overheid.nl.",
      geenPagina: true, verwijzing: kdVerwijzing, eenheid: "wetten", knopLabel: "Details", gedeeld: ["onderwerp"],
      // op alfabet (Tobias, 26 nov 2026): zonder datum laat tabelVolgorde deze volgorde staan
      rijen: () => K.reeksen.filter((d) => groepen.has(d.groep)).sort((a, b) => a.titel.localeCompare(b.titel, "nl")),
      datum: () => "", sleutel: (d) => d.id,
      zoektekst: (d) => [d.titel, d.afkorting, d.kenmerk, d.uitgever].filter(Boolean).join(" "),
      filters: { onderwerp: tagFilter((d, TH) => TH.kerndoc(d)) },
      kolommen: [
        { titel: true, kop: "Wet", thCls: "ond", tdCls: "ond", tekst: (d) => d.titel },
        tagKolom((d, TH) => TH.kerndoc(d)),
        { kop: "Kenmerk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (d) => (d.kenmerk ? esc(d.kenmerk) : leegCel("Geen kenmerk")) },
      ],
      detail: kdDetail,
    };
  }
  function wetgeving() {
    const los = /^wetgeving\/(\d+)$/.exec(location.hash.slice(1).split("?")[0]);
    if (los) return wetPagina(los[1]);
    if (location.hash.slice(1).split("?")[0] === "wetgeving/wetten") return kolomPagina(wettenDef());
    return kolomPagina(WET_DEF);
  }


  window.MRWetgeving = { WET_DEF, CONSULTATIE_DEF, VORM, adviesFilter, adviesKolom, oordeelRegel, ontwerpDetail, wettenDef, wetgeving };
})();
