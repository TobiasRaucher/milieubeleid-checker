/* MilieuRadar: Documentpagina's: Kamervragen, Commissievragen, Kamerbrieven, Debatten, Gesprekken, Position papers, AMvB's, Petities en Initiatiefnota's, elk een definitie
   voor het tabelpatroon (tabel.js) met zijn uitgeklapte rij. Laadt na tabel.js, document.js en wetgeving.js.
   Regels per pagina, eerst lezen: agent_docs/paginas/documenten.md. */
(function () {
  "use strict";
  const { ANTWOORD_TERMIJN, GEEN_ANTWOORD, TOEZEGGING_STATUS, dagenTot, toezeggingStand, isBrief, vraagRijen: maakVraagRijen } = window.MRRegels;
  const { S, VANDAAG, actVanNr, dossierRegel, esc, extLink, fmtKort, hoofd, ico, indienerKort, klein, lijstBlok, naamFractie, nl, onthoud, opsomming, ppBij, samStempel, transcriptVan, uniek, vergaderVerwijzing, verslagVan, videoLink } = window.MRKern;
  const { docKnop, docRegel, mlinks } = window.MRDocument;
  const { toezeggingBrieven } = window.MRAgenda;
  const { achternaam, fractie, stukSoort, typeNaam, verwijzing, wooTitel } = window.MRTags;
  const { fractieFilter, hashQuery, itemHref, leegCel, nlSort, opVolgorde, statusPunt, tagFilter, tagKolom } = window.MRTabel;
  const { adviesFilter, adviesKolom, oordeelRegel, ontwerpDetail, CONSULTATIE_DEF } = window.MRWetgeving;
  // volledige tekst (volledigBlok() in document.js): op de eigen pagina van de rij; in de uitgeklapte rij een knop daarheen
  const OFFICIEEL = "Officiële tekst van officielebekendmakingen.nl, zonder voetnoten en bijlagen";
  const stukTekst = (kop, stukken) => { const s = stukken.filter((x) => x?.volledig).map((x) => x.id); return s.length ? { kop, bron: OFFICIEEL, sleutels: s } : null; };
  const tekstKnop = (def, z, label) => { const h = itemHref(def, z); return def.volledig(z) && location.hash.split("?")[0] !== h ? `<a class="knop licht" href="${esc(h)}">${label}</a>` : ""; };
  /* ---------- Vragen & Brieven ---------- */
  // Kamerbrieven, Kamervragen en antwoorden daarop (data/tk/stukken.json). Een vraag en haar antwoord delen het zaaknummer
  // en staan samen in één rij van de tabel Kamervragen. Antwoordtermijn: drie weken (Reglement van Orde).
  const stukkenInSector = () => (S.data.stukken || []).slice().sort((a, b) => (b.datum || "").localeCompare(a.datum || ""));
  const commissieKort = (v) => String(v.commissie || "").replace(/^(vaste |algemene )?commissie voor (de )?/i, "") || "onbekend";
  let _vragen = null;
  // rijen van de tabel Kamervragen (MRRegels.vraagRijen), één keer per geladen data
  const vraagRijen = () => (_vragen && _vragen.bron === S.data.stukken ? _vragen : (_vragen = { bron: S.data.stukken, rijen: maakVraagRijen(S.data.stukken, S.data.verzoeken, VANDAAG) })).rijen;
  const tagsVraag = (r, TH) => (r.verzoek ? TH.verzoek(r.verzoek) : uniek([r.vraag, r.verslag, ...r.antwoorden].filter(Boolean).flatMap(TH.stuk)));
  const VRAAG_STATUS = { Beantwoord: "afgedaan", Open: "openstaand", "Uitstel gemeld": "openstaand", "Termijn verstreken": "openstaand", [GEEN_ANTWOORD]: "ingetrokken" };
  // de vorm binnen Commissievragen blijft zichtbaar: een commissieverzoek of feitelijke vragen
  const vraagSoort = (r) => { const s = r.verslag && stukSoort(r.verslag); return r.verzoek ? "Commissieverzoek" : s === "Commissievraag" ? FV_SOORT : s || "Kamervraag"; };
  const vraagStatus = (r) => statusPunt(r.status, VRAAG_STATUS[r.status]);
  const commissieAfk = (v) => { const a = (S.data.activiteiten || []).find((x) => x.Voortouwnaam === v.commissie && x.Voortouwafkorting); return `Commissie ${a ? a.Voortouwafkorting : commissieKort(v)}`; };
  function vragenstellerKort(r) {
    if (r.verzoek) return `<span title="${esc(hoofd(r.verzoek.commissie || ""))}">${esc(commissieAfk(r.verzoek))}</span>`;
    if (r.verslag) return "Kamercommissie";
    return indienerKort(r) || leegCel("Vragensteller onbekend");
  }
  const ministerieKort = (ms) => (ms.length ? `<span title="${esc(ms.join("; "))}">${esc(ms[0])}${ms.length > 1 ? ` <span class="muted">+${ms.length - 1}</span>` : ""}</span>` : leegCel("Onbekend"));
  // titels lezen door op de kolomkop ("Vragen over...", "Kamerbrief over...")
  const overKlein = (t) => klein(String(t || "").trim().replace(/\s+/g, " ").replace(/^(vragen en antwoorden over|over|inzake) /i, ""));
  // bijlagen bij een Kamerbrief of antwoord (beslisnota, rapporten, analyses), uit de Kamerdata
  const metRapport = (b) => window.MRTags.metRapport(b, S.data.rapporten);
  // beslisnota's staan altijd bovenaan (Tobias, 24 nov 2026); in het venster gaat "Op tweedekamer.nl" naar de brief of het antwoord (link)
  const isBeslisnota = (b) => /beslisnota/i.test(b.titel);
  // verwijzing om te citeren: met het Kamerstuknummer als het stuk er een heeft ("27625-760"), anders met het zaak- of documentnummer
  const stukVerwijzing = (wat, x) => { const m = /^(.+)-([^-]+)$/.exec(x.kamerstuk || ""); return `${wat}, ${fmtKort(x.datum)}, ${m ? `Kamerstuk ${m[1]}, nr. ${m[2]}` : x.zaak ? `zaak ${x.zaak}` : `document ${x.id}`}`; };
  const stukCitaat = (x) => {
    const titel = hoofd(overKlein(x.onderwerp || x.titel)), antwoord = /^Antwoord/.test(x.soort);
    return stukVerwijzing(antwoord && /^Antwoord/.test(titel) ? titel : `${isBrief(x) ? "Kamerbrief" : antwoord ? "Antwoord op Kamervragen" : stukSoort(x)} "${titel}"`, x);
  };
  const bijlagenBlok = (stukken) => {
    const lijst = stukken.flatMap((x) => (x.bijlagen || []).map((b) => ({ ...b, link: x.link || b.link, verwijzing: `"${b.titel}", bijlage bij ${stukCitaat(x)}` }))).sort((a, b) => isBeslisnota(b) - isBeslisnota(a));
    return lijstBlok(lijst.length === 1 ? "Bijlage" : `Bijlagen (${lijst.length})`, lijst.map((b) => `${metRapport(b) ? `<span class="badge rapport">Rapport:</span> ` : ""}${docRegel(b, b.titel, b.bestand ? ` <span class="muted mono">${esc(b.bestand)}</span>` : "")}`));
  };
  function verzoekDetail(v) {
    // een gekoppelde brief: de rij op Kamerbrieven als die er is, anders tweedekamer.nl
    const antw = v.antwoorden.map((a) => {
      const b = (S.data.stukken || []).find((x) => x.zaak === a.zaak && x.soort === "Brief regering");
      return `<li><span class="datum">${fmtKort(a.datum)}</span> ${b ? `<a href="#brieven?open=${encodeURIComponent(b.id)}">${esc(a.onderwerp)}</a>` : extLink(a.link, a.onderwerp)}</li>`;
    });
    return `<p>Zaak <span class="mono">${esc(v.zaak)}</span> · document <span class="mono">${esc(v.id)}</span> · ${fmtKort(v.datum)}, van de ${esc(v.commissie || "commissie (onbekend)")}${v.gerichtAan.length ? `; gericht aan ${opsomming(v.gerichtAan.map(esc))}` : ""}</p>
      <div class="mstemming"><p class="mtelling">${antw.length ? "Kamerbrief met antwoord" : GEEN_ANTWOORD}</p>
        ${antw.length ? `<ul class="mstappen">${antw.join("")}</ul>` : ""}
        <p class="muted">De koppeling tussen verzoek en Kamerbrief komt van de Tweede Kamer en is niet volledig. Voor een verzoek geldt geen vaste antwoordtermijn.</p></div>
      ${mlinks(docKnop({ ...v, titel: v.onderwerp }, "Lees het verzoek", ""), extLink(v.link, "Op tweedekamer.nl"))}`;
  }
  // feitelijke vragen of schriftelijk overleg: één stuk met de vragen van de fracties en de antwoorden van het kabinet
  function verslagDetail(x) {
    const ds = x.dossiers || [];
    return `<p>Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.ondertekenaar ? `; antwoorden van ${esc(x.ondertekenaar)}${x.functie ? ` (${esc(x.functie)})` : ""}` : ""}</p>
      ${lijstBlok("Kamerstuk", ds.map((d) => dossierRegel(d)))}
      ${mlinks(docKnop({ ...x, titel: x.onderwerp || x.titel }, "Lees vragen en antwoorden", ""), extLink(x.link, "Op tweedekamer.nl"))}
      ${bijlagenBlok([x])}`;
  }
  // mondelinge vraag (vragenuur): geen schriftelijk antwoord; terugkijken op gehoord.de als dat bekend is (data/gehoord.json, vragenuur)
  function mondelingDetail(r, door, aan) {
    const v = r.vraag, gh = S.data.vragenuur[v.id];
    const lees = docKnop({ ...v, titel: v.onderwerp || r.titel }, "Lees de vraag", gh ? "licht" : "");
    const tk = extLink(v.link, "Vraag op tweedekamer.nl");
    return `<p>Zaak <span class="mono">${esc(r.zaak || "onbekend")}</span> · document <span class="mono">${esc(v.id)}</span> · gesteld ${fmtKort(v.datum)}${door.length ? `, door ${opsomming(door)}` : ""}${aan.length ? `; gericht aan ${opsomming(aan.map(esc))}` : ""}</p>
      ${lijstBlok("Antwoord", [`<span class="datum">${fmtKort(v.datum)}</span> Mondeling beantwoord in het vragenuur`])}
      ${mlinks(gh ? `${extLink(`https://gehoord.de/beraadslagingen/${gh}`, "Terugkijken op gehoord.de").replace("<a ", `<a class="knop" `)}${lees}` : lees, tk)}`;
  }
  const VRAAG_DEF = {
    tab: "vragen", pagina: (r) => `#${VRAAG_PAGINA_VAN[vraagSoort(r)]}/${encodeURIComponent(r.id)}`, eenheid: "Vragen en antwoorden", knopLabel: "Vraag en antwoord",
    verwijzing: (r) => stukVerwijzing(`${r.indieners.length ? `Kamervragen van ${opsomming(r.indieners.map((i) => `${achternaam(i.naam)}${i.fractie ? ` (${i.fractie})` : ""}`))}` : vraagSoort(r)} "${hoofd(r.titel.trim())}"`, r),
    rijen: vraagRijen, datum: (r) => r.datum, sleutel: (r) => r.id,
    // in een antwoord staan de vragen ook
    volledig: (r) => stukTekst("Vragen en antwoorden", r.antwoorden) || stukTekst("Vragen", [r.vraag]) || stukTekst("Vragen en antwoorden", [r.verslag]),
    zoektekst: (r) => `${r.titel} ${r.zaak || ""} ${r.kamerstuk || ""} ${r.indieners.map((i) => `${i.naam} ${i.fractie || ""}`).join(" ")} ${r.verzoek ? `${r.id} ${r.verzoek.commissie} ${r.verzoek.gerichtAan.join(" ")} ` : ""}${r.ministeries.join(" ")} ${[r.vraag, ...r.antwoorden].filter(Boolean).map((x) => `${x.id} ${x.ondertekenaar || ""} ${x.onderwerp || ""}`).join(" ")} ${r.dossiers.map((d) => `${d.nummer} ${d.titel || ""}`).join(" ")}`,
    filters: {
      onderwerp: tagFilter(tagsVraag),
      soort: { label: "Soort", waarden: (r) => [vraagSoort(r)], orde: opVolgorde(["Kamervraag", "Schriftelijk overleg", "Feitelijke vragen", "Commissieverzoek"]), tekst: (v) => esc(v) },
      status: { label: "Status", waarden: (r) => [r.status], orde: opVolgorde(["Beantwoord", "Open", "Uitstel gemeld", "Termijn verstreken", GEEN_ANTWOORD]), tekst: (v) => statusPunt(v, VRAAG_STATUS[v]) },
      fractie: { label: "Gesteld door", waarden: (r) => (r.verzoek ? [`Commissie ${commissieKort(r.verzoek)}`] : r.verslag ? ["Kamercommissie"] : uniek(r.indieners.map((i) => fractie(i.fractie)).filter(Boolean))),
        orde: (vs) => [...vs].sort((a, b) => a.startsWith("Commissie ") - b.startsWith("Commissie ") || nlSort.compare(a, b)), tekst: (v) => esc(v) },
      ministerie: { label: "Gericht aan", waarden: (r) => (r.ministeries.length ? r.ministeries : [""]), orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Vragen over...", thCls: "ond", tdCls: "ond", tekst: (r) => overKlein(r.titel) },
      { filter: "soort", tdCls: "uitslag", cel: vraagSoort },
      { filter: "status", tdCls: "uitslag", cel: vraagStatus },
      { filter: "fractie", tdCls: "indiener", cel: vragenstellerKort },
      { filter: "ministerie", tdCls: "ministerie", cel: (r) => ministerieKort(r.ministeries) },
      tagKolom(tagsVraag),
      { datum: true, kop: "Gesteld" },
    ],
    detail: (r) => {
      if (r.verzoek) return verzoekDetail(r.verzoek);
      if (r.verslag) return verslagDetail(r.verslag);
      const v = r.vraag;
      const door = r.indieners.map(naamFractie);
      const aan = v ? (v.ministeries || []).length ? v.ministeries : [v.ministerie].filter(Boolean) : [];
      if (r.mondeling) return mondelingDetail(r, door, aan);
      // het antwoord is de hoofdknop; zonder antwoord zijn dat de vragen
      const antwKnop = r.antwoorden.map((a, i) => docKnop({ ...a, titel: a.onderwerp || r.titel, verwijzing: stukCitaat(a) }, r.antwoorden.length > 1 ? `Lees antwoord ${i + 1}` : "Lees het antwoord", i ? "licht" : "")).join("");
      const antw = r.antwoorden.map((a) => `<li><span class="datum">${fmtKort(a.datum)}</span> ${a.soort.includes("nader") ? "Nader antwoord" : "Beantwoord"}${a.ondertekenaar ? ` door ${esc(a.ondertekenaar)}${a.functie ? ` (${esc(a.functie)})` : ""}` : ""}${v && a.datum && v.datum ? `, na ${nl(dagenTot(v.datum, a.datum))} dagen` : ""} · ${docRegel({ ...a, titel: a.onderwerp || r.titel, verwijzing: stukCitaat(a) }, "antwoord")}${a.kamerstuk ? ` · <span class="mono">${esc(a.kamerstuk)}</span>` : ""}</li>`);
      // uitgestelde beantwoording staat vóór het antwoord, ook als dat er al is
      const uitstel = r.uitstel.map((u) => `<li><span class="datum">${fmtKort(u.datum)}</span> Uitstel gemeld · ${docRegel({ ...u, titel: `Uitstel: ${r.titel}` }, "mededeling")}</li>`);
      return `<p>Zaak <span class="mono">${esc(r.zaak || "onbekend")}</span>${v ? ` · document <span class="mono">${esc(v.id)}</span> · gesteld ${fmtKort(v.datum)}` : ""}${door.length ? `, door ${opsomming(door)}` : ""}${aan.length ? `; gericht aan ${opsomming(aan.map(esc))}` : ""}</p>
        <div class="mstemming"><p class="mtelling">${r.antwoorden.length ? "Antwoord" : r.dagen > ANTWOORD_TERMIJN ? `Nog niet beantwoord, ${nl(r.dagen)} dagen na het stellen (termijn ${ANTWOORD_TERMIJN} dagen)` : `Nog niet beantwoord${r.dagen != null ? `, ${nl(r.dagen)} ${r.dagen === 1 ? "dag" : "dagen"} na het stellen` : ""}`}</p>
          ${uitstel.length + antw.length ? `<ul class="mstappen">${uitstel.join("")}${antw.join("")}</ul>` : ""}</div>
        ${v ? "" : `<p class="muted">De vraag zelf is van voor het begin van deze gegevens.</p>`}
        ${mlinks(`${antwKnop}${v ? docKnop({ ...v, titel: v.onderwerp || r.titel }, "Lees de vragen", antwKnop ? "licht" : "") : ""}${tekstKnop(VRAAG_DEF, r, "Zoek in de tekst")}`, `${v ? extLink(v.link, "Vragen op tweedekamer.nl") : ""}${r.antwoorden.map((a, i) => extLink(a.link, r.antwoorden.length > 1 ? `Antwoord ${i + 1} op tweedekamer.nl` : "Antwoord op tweedekamer.nl")).join("")}`)}
        ${bijlagenBlok(r.antwoorden)}`;
    },
  };
  const BRIEF_DEF = {
    tab: "brieven", titel: "Kamerbrieven", hint: "Zoek op onderwerp of Kamerstuk",
    voet: "Kamerbrieven van ministeries over milieu, klimaat, energie, water, natuur en leefomgeving.",
    eenheid: "Kamerbrieven", knopLabel: "Details", verwijzing: stukCitaat,
    rijen: () => stukkenInSector().filter(isBrief), volledig: (x) => stukTekst("Tekst", [x]),
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.onderwerp} ${x.titel} ${x.ondertekenaar || ""} ${x.ministerie || ""} ${x.kamerstuk || ""} ${x.id} ${(x.dossiers || []).map((d) => `${d.nummer} ${d.titel || ""}`).join(" ")} ${(x.bijlagen || []).map((b) => `${b.id} ${b.titel}`).join(" ")}`,
    filters: {
      onderwerp: tagFilter((x, TH) => TH.stuk(x)),
      ministerie: { label: "Ministerie", waarden: (x) => [x.ministerie || ""], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
      kamer: { label: "Kamer", waarden: (x) => [x.kamer || "Tweede Kamer"], orde: opVolgorde(["Tweede Kamer", "Eerste Kamer"]), tekst: (v) => esc(v) },
      rapport: { label: "Rapport?", waarden: (x) => [(x.bijlagen || []).some(metRapport) ? "ja" : "nee"], orde: opVolgorde(["ja", "nee"]), tekst: (v) => (v === "ja" ? "Bevat rapport" : "Zonder rapport") },
    },
    kolommen: [
      { titel: true, kop: "Kamerbrief over...", thCls: "ond", tdCls: "ond", tekst: (x) => overKlein(x.onderwerp || x.titel) },
      { filter: "ministerie", tdCls: "uitslag ministerie", cel: (x) => esc(x.ministerie || "Onbekend") },
      { filter: "kamer", tdCls: "uitslag", cel: (x) => esc(x.kamer || "Tweede Kamer") },
      { filter: "rapport", tdCls: "rapport", cel: (x) => ((x.bijlagen || []).some(metRapport) ? `${ico("vink")}<span class="sr-only">Bevat rapport</span>` : leegCel("Zonder rapport")) },
      tagKolom((x, TH) => TH.stuk(x)),
      { kop: "Kamerstuk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (x) => esc(x.kamerstuk || ((x.dossiers || [])[0] || {}).nummer || "") },
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => {
      const ds = x.dossiers || [];
      const verz = x.zaak ? (S.data.verzoeken || []).filter((v) => v.antwoorden.some((a) => a.zaak === x.zaak)) : [];
      return `<p>${x.kamer ? `${esc(x.ekSoort || "Kamerstuk")} aan de Eerste Kamer · ` : ""}Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.ondertekenaar ? `, ondertekend door ${esc(x.ondertekenaar)}${x.functie ? ` (${esc(x.functie)})` : ""}` : ""}</p>
        ${lijstBlok("Kamerstuk", ds.map((d) => dossierRegel(d)))}
        ${lijstBlok("Op verzoek van", verz.map((v) => `<span class="datum">${fmtKort(v.datum)}</span> Commissie ${esc(commissieKort(v))}: <a href="#vragen?open=${encodeURIComponent(v.id)}">${esc(window.MRTags.verzoekTitel(v))}</a>`))}
        ${lijstBlok("Besluit commissie", (x.besluiten || []).map((b) => `<span class="datum">${fmtKort(b.datum)}</span> <a href="#agenda/a-${encodeURIComponent(b.activiteit)}">Procedurevergadering ${esc(b.commissie)}</a>: ${b.teksten.map(esc).join(" ")}`))}
        ${mlinks(docKnop({ ...x, titel: x.onderwerp || x.titel }, "Lees de brief", "") + tekstKnop(BRIEF_DEF, x, "Zoek in de tekst"), extLink(x.link, x.kamer ? "Op officielebekendmakingen.nl" : "Op tweedekamer.nl"))}
        ${bijlagenBlok([x])}`;
    },
  };
  // Debatten (#debatten, sinds 12 dec 2026; plan nieuwe documentsoorten): gehouden debatten met de samenvatting, als die er is.
  // De volledige samenvatting blijft op de Agenda; hier de kern en de links. Verslagen en Handelingen komen later.
  const samenvattingVan = (a) => S.regels.samenvattingVan(a);
  const commissieNaam = window.MRRegels.commissieNaam;
  // Soorten die geen debat zijn maar een gesprek of briefing: eigen pagina Gesprekken en briefings (#gesprekken)
  const GESPREK_SOORTEN = ["Rondetafelgesprek", "Technische briefing", "Hoorzitting", "Gesprek"];
  const SO_SOORT = "Schriftelijk overleg";
  // Debatten: gehouden debatten plus de verslagen van schriftelijk overleg (een stuk, in dezelfde vorm als een activiteit; r.so is het stuk)
  const debatRijen = () => [
    ...(S.data.activiteiten || []).filter((a) => window.MRTags.isDebat(a) && !GESPREK_SOORTEN.includes(a.Soort) && a.Status === "Uitgevoerd" && a.Datum),
    ...(S.data.stukken || []).filter((x) => stukSoort(x) === SO_SOORT).map((x) => ({ so: x, Nummer: x.id, Datum: x.datum, Soort: SO_SOORT, Onderwerp: x.onderwerp || x.titel })),
  ];
  const gesprekRijen = () => (S.data.activiteiten || []).filter((a) => GESPREK_SOORTEN.includes(a.Soort) && a.Status === "Uitgevoerd" && a.Datum);
  const soortNaam = (a) => (a.so ? SO_SOORT : typeNaam(a.Soort));
  const commNaam = (a) => (a.so ? a.so.commissie || a.so.ministerie || "Kamercommissie" : commissieNaam(a));
  const tagsDebat = (a, TH) => (a.so ? TH.stuk(a.so) : TH.act(a));
  // Officieel verslag van een commissiedebat, wetgevingsoverleg of notaoverleg (data/tk/verslagen.json)
  function debatDetail(a, extra = "", gesprek = false) {
    const d = samenvattingVan(a), gehoord = (S.data.gehoord[a.Nummer] || []), v = verslagVan(a);
    return `<p>${esc(soortNaam(a))} · ${fmtKort(a.Datum)}${commNaam(a) ? ` · ${esc(commNaam(a))}` : ""}</p>
      ${d ? `<div>${samStempel(d)}<p>${esc(d.gist)}</p></div>` : gesprek ? "" : `<p class="muted">Nog niet samengevat.</p>`}
      ${lijstBlok("Verslag", v ? [`<span class="datum">${fmtKort(v.datum)}</span> Gepubliceerd · ${docRegel({ ...v, titel: v.onderwerp }, "verslag")}`] : [])}
      ${extra}
      ${mlinks(`<a class="knop" href="#agenda/a-${esc(a.Nummer)}">${d ? "Lees de samenvatting" : "Bekijk op de Agenda"}</a>${tekstKnop(DEBAT_DEF, a, "Lees het transcript")}`,
        [videoLink(a), ...(d?.bron ? [extLink(d.bron, "Transcript op gehoord.de")] : gehoord.map((g, i) => extLink(`https://gehoord.de/beraadslagingen/${g}`, `Transcript op gehoord.de${gehoord.length > 1 ? `, deel ${i + 1}` : ""}`))),
          extLink(a.tkLink, "Op tweedekamer.nl")].join(""))}`;
  }
  const DEBAT_DEF = {
    tab: "debatten", titel: "Debatten", hint: "Zoek op onderwerp, commissie of bewindspersoon",
    voet: "Gehouden debatten en schriftelijk overleg van de gevolgde commissies, met de samenvatting als die er is.",
    eenheid: "debatten", knopLabel: "Details", verwijzing: (a) => (a.so ? stukCitaat(a.so) : vergaderVerwijzing(a)),
    rijen: debatRijen,
    volledig: (a) => {
      if (a.so) return stukTekst("Tekst", [a.so]);
      const t = transcriptVan(a.Nummer);
      return t && { kop: "Transcript", bron: `Verslag van de Tweede Kamer, ${t.versie === "Gecorrigeerd" ? "gecorrigeerd" : "nog niet gecorrigeerd"} · ${fmtKort(t.datum)}`, sleutels: [a.Nummer] };
    },
    datum: (a) => a.Datum, sleutel: (a) => a.Nummer,
    zoektekst: (a) => `${a.Onderwerp} ${soortNaam(a)} ${a.Voortouwnaam || ""} ${a.so?.ministerie || ""} ${a.Nummer} ${(a.bewindspersonen || []).map((b) => b.naam || b).join(" ")} ${samenvattingVan(a)?.gist || ""}`,
    filters: {
      onderwerp: tagFilter(tagsDebat),
      soort: { label: "Soort", waarden: (a) => [soortNaam(a)], orde: opVolgorde([]), tekst: (v) => esc(v) },
      commissie: { label: "Commissie", waarden: (a) => [commNaam(a)], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
      samenvatting: { label: "Samenvatting", waarden: (a) => [samenvattingVan(a) ? "ja" : "nee"], orde: opVolgorde(["ja", "nee"]), tekst: (v) => (v === "ja" ? "Samengevat" : "Niet samengevat") },
      verslag: { label: "Verslag", waarden: (a) => [verslagVan(a) ? "ja" : "nee"], orde: opVolgorde(["ja", "nee"]), tekst: (v) => (v === "ja" ? "Met verslag" : "Zonder verslag") },
    },
    kolommen: [
      { titel: true, kop: "Debat over...", thCls: "ond", tdCls: "ond", tekst: (a) => overKlein(a.Onderwerp || soortNaam(a)) },
      { filter: "soort", tdCls: "uitslag", cel: (a) => esc(soortNaam(a)) },
      { filter: "commissie", tdCls: "uitslag ministerie", cel: (a) => esc(commNaam(a) || "Onbekend") },
      { filter: "samenvatting", tdCls: "rapport", cel: (a) => (samenvattingVan(a) ? `${ico("vink")}<span class="sr-only">Samengevat</span>` : leegCel("Niet samengevat")) },
      tagKolom(tagsDebat),
      { datum: true, kop: "Datum" },
    ],
    detail: (a) => (a.so ? verslagDetail(a.so) : debatDetail(a)),
  };
  // Gesprekken en briefings (#gesprekken, sinds 12 dec 2026): rondetafelgesprekken, hoorzittingen en briefings, met de position papers erbij
  const GESPREK_DEF = {
    ...DEBAT_DEF, tab: "gesprekken", titel: "Gesprekken en briefings",
    voet: "Rondetafelgesprekken, hoorzittingen, technische briefings en gesprekken van de gevolgde commissies.", hint: "Zoek op onderwerp of commissie",
    eenheid: "gesprekken en briefings", rijen: gesprekRijen,
    filters: Object.fromEntries(Object.entries(DEBAT_DEF.filters).filter(([k]) => k !== "samenvatting")),
    kolommen: DEBAT_DEF.kolommen.filter((k) => k.filter !== "samenvatting").map((k) => (k.titel ? { ...k, kop: "Gesprek over..." } : k)),
    detail: (a) => debatDetail(a, lijstBlok("Position papers", ppBij(a).map((x) => `<a href="#positionpapers?open=${encodeURIComponent(x.id)}">${esc(x.organisatie || x.persoon || x.onderwerp)}</a>`)), true),
  };
  // Position papers (#positionpapers, sinds 12 dec 2026; menu Inbreng): inbreng van organisaties bij gevolgde rondetafelgesprekken,
  // hoorzittingen en briefings (data/tk/positionpapers.json). Thema en commissie komen van het gesprek.
  const actRegel = (a) => `<span class="datum">${fmtKort(a.Datum)}</span> <a href="#agenda/a-${esc(a.Nummer)}">${esc(typeNaam(a.Soort))}: ${esc(a.Onderwerp)}</a>`;
  const ppGesprek = (x) => actVanNr(x.activiteit) || {};
  const PP_DEF = {
    tab: "positionpapers", titel: "Position papers", hint: "Zoek op organisatie of gesprek",
    voet: "Inbreng van organisaties en deskundigen bij rondetafelgesprekken, hoorzittingen en briefings van de gevolgde commissies.",
    eenheid: "position papers", knopLabel: "Details", verwijzing: (x) => `${x.organisatie || x.persoon}, position paper, ${fmtKort(x.datum)}, document ${x.id}`,
    rijen: () => S.data.positionpapers || [],
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.organisatie || ""} ${x.persoon || ""} ${x.onderwerp} ${ppGesprek(x).Onderwerp || ""} ${x.id}`,
    filters: {
      onderwerp: tagFilter((x, TH) => TH.act(ppGesprek(x))),
      gesprek: { label: "Gesprek", waarden: (x) => [ppGesprek(x).Onderwerp || ""], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
      commissie: { label: "Commissie", waarden: (x) => [commissieNaam(ppGesprek(x))], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Position paper van...", thCls: "ond", tdCls: "ond", tekst: (x) => x.organisatie || x.persoon },
      { filter: "gesprek", tdCls: "uitslag ministerie", cel: (x) => esc(ppGesprek(x).Onderwerp || "") },
      { filter: "commissie", tdCls: "uitslag ministerie", cel: (x) => esc(commissieNaam(ppGesprek(x))) },
      tagKolom((x, TH) => TH.act(ppGesprek(x))),
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => {
      const a = ppGesprek(x);
      return `<p>Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.organisatie && x.persoon ? ` · ingediend door ${esc(x.persoon)}` : !x.organisatie ? " · op persoonlijke titel" : ""}</p>
        <p>${esc(x.onderwerp)}</p>
        ${lijstBlok("Bij", a.Nummer ? [actRegel(a)] : [])}
        ${mlinks(docKnop({ ...x, titel: x.onderwerp }, "Lees het position paper", ""), extLink(x.link, "Op tweedekamer.nl"))}`;
    },
  };
  // AMvB's (#amvbs, sinds 12 dec 2026; deur Wetgeving): vastgestelde AMvB's uit het Staatsblad (data/tk/amvbs.json) en
  // ontwerpen die het kabinet in voorhang naar de Kamer stuurt (Kamerbrieven; sinds 13 dec 2026). Bij een voorhang kan de Kamer meestal vier weken reageren.
  // Ontwerpen uit de Wetgevingskalender en van internetconsultatie.nl staan er sinds 22 dec 2026 bij, en gesloten regelingen
  // sinds 23 dec 2026 (S.regels.ontwerpen("amvbs")); wat nog open is staat op Consultaties.
  const { plusDagen, amvbFase: amvbFaseOp, ONTWERP_FASEN, VOORHANG_DAGEN } = window.MRRegels;
  const amvbFase = (x) => amvbFaseOp(x, VANDAAG);
  const AMVB_DEF = {
    tab: "amvbs", titel: "AMvB's en regelingen", consultaties: ["AMvB", "Regeling"], hint: "Zoek op onderwerp of besluit",
    voet: "Algemene maatregelen van bestuur (AMvB's) en ministeriële regelingen over milieu, klimaat, energie, water, natuur en leefomgeving: ontwerpen die het kabinet voorbereidt (Wetgevingskalender en internetconsultatie.nl), ontwerpen in voorhang bij de Kamer en vastgestelde besluiten uit het Staatsblad. De datum is bij een ontwerp de laatste stap. Advies is het oordeel van de Raad van State over het ontwerp; het wordt openbaar als het besluit er is, en de tekst kan daarna zijn aangepast.",
    eenheid: "AMvB's en regelingen", knopLabel: "Details",
    // Staatsblad: "stb-2026-493" is Stb. 2026, 493; een bijlage of rectificatie ("stb-2026-396-b4") heeft het nummer van het besluit
    verwijzing: (x) => (x.ontwerp ? verwijzing(x) : x.voorhang ? stukCitaat(x) : `${x.titel}, ${x.id.replace(/^stb-(\d+)-(\d+).*$/, "Stb. $1, $2")}`),
    rijen: () => [...S.regels.ontwerpen("amvbs"), ...S.regels.voorhang(), ...(S.data.amvbs || [])],
    datum: (x) => x.datum, sleutel: (x) => (x.voorhang ? `v-${x.id}` : x.id),
    zoektekst: (x) => `${x.titel || ""} ${x.onderwerp || ""} ${x.besluit || ""} ${x.opschrift || ""} ${x.id}`,
    filters: {
      onderwerp: tagFilter((x, TH) => TH.stuk(x)),
      fase: { label: "Fase", waarden: (x) => [amvbFase(x)], orde: opVolgorde([...ONTWERP_FASEN.slice(1), "Vastgesteld"]), tekst: (v) => esc(v) },
      advies: adviesFilter((x) => x.advies),
    },
    kolommen: [
      { titel: true, kop: "Besluit over...", thCls: "ond", tdCls: "ond", tekst: (x) => x.onderwerp },
      { filter: "fase", tdCls: "uitslag", cel: (x) => esc(amvbFase(x)) },
      adviesKolom((x) => x.advies),
      tagKolom((x, TH) => TH.stuk(x)),
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => x.ontwerp ? ontwerpDetail(x) : x.voorhang ? `<p>Brief regering · ${fmtKort(x.datum)}</p>
        <p>Bij een voorhang kan de Kamer meestal vier weken reageren voordat het kabinet het besluit vaststelt: tot rond ${fmtKort(plusDagen(x.datum, VOORHANG_DAGEN))}.</p>
        ${mlinks(docKnop({ ...x, titel: x.onderwerp }, "Lees de brief", ""), extLink(x.link, "Op tweedekamer.nl"))}` : `<p>Staatsblad <span class="mono">${esc(x.id)}</span> · gepubliceerd ${fmtKort(x.datum)}</p>
        <p>${esc(x.titel)}</p>
        ${oordeelRegel(x.advies, "niet vaststellen", "besluit")}
        ${mlinks("", `${x.link ? extLink(x.link, "Op officielebekendmakingen.nl") : ""}${x.advies ? extLink(x.advies.link, "Lees het advies van de Raad van State") : ""}`)}`,
  };
  // Petities (#petities, sinds 12 dec 2026; deur Inbreng van buiten): petities die aan een commissie zijn aangeboden (data/tk/petities.json).
  const petitieCommissie = (x) => commissieNaam({ Voortouwnaam: x.commissie, Voortouwafkorting: x.commissie ? "-" : null });
  const PETITIE_DEF = {
    tab: "petities", titel: "Petities", hint: "Zoek op petitie of organisatie",
    voet: "Petities die organisaties en burgers aan een commissie van de Tweede Kamer aanbieden.",
    eenheid: "petities", knopLabel: "Details", verwijzing: (x) => `${x.organisatie ? `${x.organisatie}, petitie` : "Petitie"} "${hoofd(x.titel)}", ${fmtKort(x.datum)}, activiteit ${x.id}`,
    rijen: () => S.data.petities || [],
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.titel} ${x.organisatie || ""} ${x.onderwerp} ${x.id}`,
    filters: {
      onderwerp: tagFilter((x, TH) => TH.stuk(x)),
      commissie: { label: "Commissie", waarden: (x) => [petitieCommissie(x)], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Petitie...", thCls: "ond", tdCls: "ond", tekst: (x) => x.titel },
      { kop: "Aangeboden door", tdCls: "indiener", cel: (x) => (x.organisatie ? esc(x.organisatie) : leegCel("Onbekend")) },
      { filter: "commissie", tdCls: "uitslag ministerie", cel: (x) => esc(petitieCommissie(x)) },
      tagKolom((x, TH) => TH.stuk(x)),
      { datum: true, kop: "Aangeboden" },
    ],
    detail: (x) => `<p>Petitie-aanbieding · ${fmtKort(x.datum)}${x.commissie ? ` · ${esc(x.commissie)}` : ""}</p>
        <p>${esc(x.onderwerp)}</p>
        ${mlinks("", extLink(x.link, "Op tweedekamer.nl"))}`,
  };
  // Initiatiefnota's (#initiatiefnotas, sinds 12 dec 2026; menu Brieven en plannen): voorstellen van Kamerleden voor beleid,
  // besproken in een notaoverleg (data/tk/initiatiefnotas.json). Het bestand ontbreekt zolang er geen over onze onderwerpen zijn.
  const INITIATIEFNOTA_DEF = {
    tab: "initiatiefnotas", titel: "Initiatiefnota's", hint: "Zoek op onderwerp of Kamerlid",
    voet: "Initiatiefnota's: voorstellen voor beleid van Kamerleden, besproken in een notaoverleg.",
    eenheid: "initiatiefnota's", knopLabel: "Details", verwijzing: (x) => stukVerwijzing(`Initiatiefnota "${hoofd(x.onderwerp)}"`, { ...x, zaak: x.id }),
    rijen: () => S.data.initiatiefnotas || [],
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${x.onderwerp} ${x.kamerstuk || ""} ${x.id} ${x.indieners.map((i) => `${i.naam} ${i.fractie || ""}`).join(" ")}`,
    filters: {
      onderwerp: tagFilter((x, TH) => TH.stuk(x)),
      fractie: fractieFilter("Ingediend door", (x) => x.indieners),
    },
    kolommen: [
      { titel: true, kop: "Initiatiefnota over...", thCls: "ond", tdCls: "ond", tekst: (x) => overKlein(x.onderwerp.replace(/^initiatiefnota\b.*? over /i, "")) },
      { filter: "fractie", tdCls: "indiener", cel: (x) => indienerKort(x) || leegCel("Indiener onbekend") },
      tagKolom((x, TH) => TH.stuk(x)),
      { kop: "Kamerstuk", thCls: "rechts", tdCls: "kamerstuk rechts mono", cel: (x) => esc(x.kamerstuk || "") },
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => {
      const acts = x.activiteiten.map(actVanNr).filter(Boolean);
      return `<p>Zaak <span class="mono">${esc(x.id)}</span> · ingediend ${fmtKort(x.datum)}${x.indieners.length ? ` door ${x.indieners.map(naamFractie).join(", ")}` : ""}</p>
        ${lijstBlok("Kamerstuk", (x.dossiers || []).slice(0, 1).map(dossierRegel))}
        ${lijstBlok("Behandeling", acts.map(actRegel))}
        ${mlinks(x.document ? docKnop({ ...x.document, titel: x.onderwerp }, "Lees de initiatiefnota", "") : "", extLink(x.link, "Op tweedekamer.nl"))}`;
    },
  };
  // De vier soorten vragen hebben sinds 12 dec 2026 elk een eigen pagina (Tobias): één tabeldefinitie (VRAAG_DEF), per pagina alleen die soort.
  // Kamervragen en Commissieverzoeken staan in het menu onder "Vragen en verzoeken", Feitelijke vragen ook; Schriftelijk overleg is een soort op Debatten.
  const FV_SOORT = "Feitelijke vragen";
  const VRAAG_PAGINAS = {
    vragen: { soorten: ["Kamervraag"], titel: "Kamervragen", eenheid: "Kamervragen", hint: "Zoek op onderwerp, Kamerlid of ministerie",
      voet: `Schriftelijke en mondelinge vragen van Kamerleden met het antwoord van het kabinet in dezelfde rij. Mondelinge vragen worden dezelfde dag in het vragenuur beantwoord; voor schriftelijke vragen heeft het kabinet ${ANTWOORD_TERMIJN} dagen.` },
    // Commissieverzoeken en feitelijke vragen staan sinds 13 dec 2026 op één pagina, met Vorm als filter (Tobias)
    verzoeken: { soorten: ["Commissieverzoek", FV_SOORT], titel: "Commissievragen", eenheid: "vragen en verzoeken", hint: "Zoek op onderwerp, commissie of ministerie",
      voet: "Verzoeken van Kamercommissies aan bewindspersonen en lijsten met feitelijke vragen van een commissie, elk met de reactie of de antwoorden van het kabinet in dezelfde rij." },
  };
  const VRAAG_PAGINA_VAN = { [SO_SOORT]: "debatten", ...Object.fromEntries(Object.entries(VRAAG_PAGINAS).flatMap(([tab, p]) => p.soorten.map((s) => [s, tab]))) };
  const vraagDef = (tab) => {
    const p = VRAAG_PAGINAS[tab], { soort, ...filters } = VRAAG_DEF.filters;
    const kolommen = VRAAG_DEF.kolommen.filter((k) => k.filter !== "soort");
    // Vorm direct na de titel: op Kamervragen schriftelijk of mondeling (vragenuur), op Commissievragen de soort
    const vorm = tab === "vragen" ? (r) => (r.mondeling ? "Mondeling" : "Schriftelijk") : vraagSoort;
    filters.vorm = { label: "Vorm", waarden: (r) => [vorm(r)], orde: opVolgorde(tab === "vragen" ? ["Schriftelijk", "Mondeling"] : p.soorten), tekst: (v) => esc(v) };
    kolommen.splice(1, 0, { filter: "vorm", tdCls: "uitslag", cel: vorm });
    return { ...VRAAG_DEF, tab, titel: p.titel, voet: p.voet, hint: p.hint, eenheid: p.eenheid, filters, kolommen,
      rijen: () => vraagRijen().filter((r) => p.soorten.includes(vraagSoort(r))) };
  };
  // een rij openen op de verkeerde vragenpagina (oude links #vragen?open=…, ?soort=…): naar de pagina van die soort
  function vraagPaginaVoor(tab) {
    const q = hashQuery(), open = (q.open || [])[0], soort = (q.soort || [])[0];
    if (soort && VRAAG_PAGINA_VAN[soort]) return VRAAG_PAGINA_VAN[soort];
    const r = open && vraagRijen().find((x) => x.id === open);
    return r ? VRAAG_PAGINA_VAN[vraagSoort(r)] : tab === "feitelijk" ? "verzoeken" : tab;
  }

  // de pagina's van dit bestand; app.js zet ze in de router
  /* ---------- Toezeggingen ---------- */
  // Terug sinds 22 dec 2026 (Tobias): het register van de Kamer, met de termijn uit de tekst (termijn() in pipeline/activiteiten.py)
  const tzStand = (t) => toezeggingStand(t, (S.data.toezeggingBrieven || {})[t.nummer], VANDAAG);
  const TZ_KLEUR = { "Termijn verstreken": "openstaand", Openstaand: "openstaand", "Deels afgedaan": "openstaand", Afgedaan: "afgedaan" };
  const tzTekst = (t) => t.tekst.replace(/\s+/g, " ");
  // de tekst is soms een hele alinea: in de kolom en als paginatitel de eerste woorden, de rest staat in de rij
  const tzKort = (t) => { const s = tzTekst(t); return s.length <= 160 ? s : s.slice(0, 161).replace(/[,;:]?\s\S*$/, "") + " …"; };
  // de dag van de vergadering; de datum in het register is die van het invoeren, soms weken later
  const tzDag = (t) => (actVanNr(t.activiteit)?.Datum || t.datum).slice(0, 10);
  const tzAan = (t) => opsomming((t.aan || []).map(naamFractie));
  const TOEZEGGING_DEF = {
    tab: "toezeggingen", titel: "Toezeggingen", hint: "Zoek op onderwerp of naam",
    voet: "Uit het toezeggingenregister van de Tweede Kamer. De termijn staat niet in het register: die is afgeleid uit de tekst, steeds de laatste dag die past (\"voor de zomer\" is 31 juli). Termijn verstreken: die dag is voorbij, de toezegging staat nog open en er is geen brief bekend. Het register loopt soms achter.",
    eenheid: "toezeggingen", knopLabel: "Details",
    rijen: () => (S.data.toezeggingen || []).filter((t) => S.TH.alle.toezegging(t).length),
    datum: tzDag, sleutel: (t) => t.nummer,
    verwijzing: (t) => `Toezegging ${t.nummer}, ${t.bewindspersoon} (${t.ministerie}), ${fmtKort(tzDag(t))}: "${tzTekst(t)}"`,
    zoektekst: (t) => `${t.nummer} ${t.tekst} ${t.bewindspersoon} ${t.ministerie} ${(t.aan || []).map((a) => `${a.naam} ${a.fractie || ""}`).join(" ")}`,
    filters: {
      onderwerp: tagFilter((t, TH) => TH.toezegging(t)),
      status: { label: "Status", waarden: (t) => [tzStand(t)], orde: opVolgorde(TOEZEGGING_STATUS), tekst: (v) => statusPunt(v, TZ_KLEUR[v]) },
      ministerie: { label: "Ministerie", waarden: (t) => [t.ministerie || ""], orde: opVolgorde([]), tekst: (v) => esc(v || "Onbekend") },
    },
    kolommen: [
      { titel: true, kop: "Toezegging", thCls: "ond", tdCls: "ond", tekst: tzKort },
      { filter: "status", tdCls: "uitslag", cel: (t) => statusPunt(tzStand(t), TZ_KLEUR[tzStand(t)]) },
      { kop: "Termijn", tdCls: "datum", cel: (t) => (t.termijn ? `<span title="${esc(t.termijnTekst)}">${fmtKort(t.termijn)}</span>` : leegCel("Geen termijn in de tekst")) },
      { filter: "ministerie", tdCls: "ministerie", cel: (t) => `${esc(t.ministerie || "Onbekend")}<span class="cel-staart">${esc(t.bewindspersoon)}</span>` },
      tagKolom((t, TH) => TH.toezegging(t)),
      { datum: true, kop: "Toegezegd" },
    ],
    detail: (t) => {
      const a = actVanNr(t.activiteit), brieven = toezeggingBrieven(t);
      return `<p>Toezegging <span class="mono">${esc(t.nummer)}</span> · ${fmtKort(tzDag(t))}, door ${esc(t.bewindspersoon)}${t.functie ? ` (${esc(klein(t.functie))})` : ""}${tzAan(t) ? `; aan ${tzAan(t)}` : ""}</p>
        ${tzKort(t) === tzTekst(t) ? "" : `<p>${esc(t.tekst)}</p>`}
        ${lijstBlok("Termijn", t.termijn ? [`"${esc(t.termijnTekst)}": uiterlijk ${fmtKort(t.termijn)}`] : [])}
        ${a ? lijstBlok("Toegezegd in", [`<a href="#agenda/a-${esc(a.Nummer)}">${esc(typeNaam(a.Soort))}: ${esc(a.Onderwerp)}</a>`]) : ""}
        <div class="mstemming"><p class="mtelling">Kamerbrief</p>${brieven || `<p class="muted">Geen brief gevonden, ${nl(dagenTot(tzDag(t), VANDAAG))} dagen na de toezegging</p>`}</div>
        ${mlinks("", extLink(`https://www.tweedekamer.nl/kamerstukken/toezeggingen/detail?id=${encodeURIComponent(t.nummer)}`, "Op tweedekamer.nl"))}`;
    },
  };

  // Woo-besluiten (#woo, sinds 23 dec 2026): besluiten van ministeries op een verzoek om documenten (data/tk/woo.json), één rij per besluit met al zijn documenten.
  const WOO_DEF = {
    tab: "woo", titel: "Woo-besluiten", hint: "Zoek op onderwerp of ministerie",
    voet: "Besluiten van ministeries op verzoeken om documenten openbaar te maken (Wet open overheid).",
    eenheid: "Woo-besluiten", knopLabel: "Details", verwijzing: (x) => `Ministerie van ${x.ministerie}, besluit op Woo-verzoek "${wooTitel(x)}", ${fmtKort(x.datum)}, ${x.documenten[0].link}`,
    rijen: () => S.data.woo || [],
    datum: (x) => x.datum, sleutel: (x) => x.id,
    zoektekst: (x) => `${wooTitel(x)} ${x.ministerie} ${x.omschrijving}`,
    filters: {
      onderwerp: tagFilter((x, TH) => TH.stuk(x)),
      ministerie: { label: "Ministerie", waarden: (x) => [x.ministerie], orde: opVolgorde([]), tekst: (v) => esc(v) },
    },
    kolommen: [
      { titel: true, kop: "Besluit over...", thCls: "ond", tdCls: "ond", tekst: wooTitel },
      { filter: "ministerie", tdCls: "ministerie", cel: (x) => esc(x.ministerie) },
      tagKolom((x, TH) => TH.stuk(x)),
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => `<p>Woo-besluit · ${fmtKort(x.datum)} · ministerie van ${esc(x.ministerie)}</p>
        ${x.omschrijving ? `<p>${esc(x.omschrijving)}</p>` : ""}
        ${lijstBlok(x.documenten.length === 1 ? "Document" : `Documenten (${x.documenten.length})`, x.documenten.map((d) => `${extLink(d.link, d.titel)} <span class="muted">${fmtKort(d.datum)}</span>`))}
        ${mlinks("", extLink(x.documenten[0].link, "Op open.overheid.nl"))}`,
  };

  const DEFS = [vraagDef("vragen"), vraagDef("verzoeken"), BRIEF_DEF, DEBAT_DEF, GESPREK_DEF, PP_DEF, INITIATIEFNOTA_DEF, CONSULTATIE_DEF, AMVB_DEF, PETITIE_DEF, WOO_DEF, TOEZEGGING_DEF];

  window.MRDocumenten = { DEFS, vragenstellerKort, VRAAG_DEF, BRIEF_DEF, SO_SOORT, FV_SOORT, VRAAG_PAGINAS, vraagPaginaVoor };
})();
