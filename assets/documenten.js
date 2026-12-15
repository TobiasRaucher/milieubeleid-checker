/* MilieuRadar: Documentpagina's: Kamervragen, Commissievragen, Kamerbrieven, Debatten, Gesprekken, Position papers, AMvB's, Petities en Initiatiefnota's, elk een definitie
   voor het tabelpatroon (tabel.js) met zijn uitgeklapte rij. Laadt na tabel.js en document.js. */
(function () {
  "use strict";
  const { ANTWOORD_TERMIJN, GEEN_ANTWOORD, dagenTot, isBrief, vraagRijen: maakVraagRijen } = window.MRRegels;
  const { S, VANDAAG, actVanNr, esc, extLink, fmtKort, hoofd, ico, indienerKort, klein, naamFractie, nl, onthoud, opsomming, ppBij, uniek, verslagVan } = window.MRKern;
  const { docKnop, docRegel, mlinks } = window.MRDocument;
  const { fractie, kamerstuk, stukSoort, typeNaam } = window.MRTags;
  const { fractieFilter, hashQuery, kolomPagina, leegCel, nlSort, opVolgorde, statusPunt, tagFilter, tagKolom } = window.MRTabel;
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
  const bijlagenBlok = (stukken) => {
    const lijst = stukken.flatMap((x) => (x.bijlagen || []).map((b) => ({ ...b, link: x.link || b.link }))).sort((a, b) => isBeslisnota(b) - isBeslisnota(a));
    return lijst.length ? `<div class="mstemming"><p class="mtelling">${lijst.length === 1 ? "Bijlage" : `Bijlagen (${lijst.length})`}</p><ul class="mstappen">${lijst.map((b) => `<li>${metRapport(b) ? `<span class="badge rapport">Rapport:</span> ` : ""}${docRegel(b, b.titel, b.bestand ? ` <span class="muted mono">${esc(b.bestand)}</span>` : "")}</li>`).join("")}</ul></div>` : "";
  };
  function verzoekDetail(v) {
    // een gekoppelde brief: de rij op Kamerbrieven als die er is, anders tweedekamer.nl
    const antw = v.antwoorden.map((a) => {
      const b = (S.data.stukken || []).find((x) => x.zaak === a.zaak && x.soort === "Brief regering");
      return `<li><span class="datum">${fmtKort(a.datum)}</span> ${b ? `<a href="#brieven?open=${encodeURIComponent(b.id)}">${esc(a.onderwerp)}</a>` : extLink(a.link, a.onderwerp)}</li>`;
    });
    return `<div class="mdetail">
      <p>Zaak <span class="mono">${esc(v.zaak)}</span> · document <span class="mono">${esc(v.id)}</span> · ${fmtKort(v.datum)}, van de ${esc(v.commissie || "commissie (onbekend)")}${v.gerichtAan.length ? `; gericht aan ${opsomming(v.gerichtAan.map(esc))}` : ""}</p>
      <div class="mstemming"><p class="mtelling">${antw.length ? "Kamerbrief met antwoord" : GEEN_ANTWOORD}</p>
        ${antw.length ? `<ul class="mstappen">${antw.join("")}</ul>` : ""}
        <p class="muted">De koppeling tussen verzoek en Kamerbrief komt van de Tweede Kamer en is niet volledig. Voor een verzoek geldt geen vaste antwoordtermijn.</p></div>
      ${mlinks(docKnop({ ...v, titel: v.onderwerp }, "Lees het verzoek", ""), extLink(v.link, "Bekijk op tweedekamer.nl"))}
    </div>`;
  }
  // feitelijke vragen of schriftelijk overleg: één stuk met de vragen van de fracties en de antwoorden van het kabinet
  function verslagDetail(x) {
    const ds = x.dossiers || [];
    return `<div class="mdetail">
      <p>Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.ondertekenaar ? `; antwoorden van ${esc(x.ondertekenaar)}${x.functie ? ` (${esc(x.functie)})` : ""}` : ""}</p>
      ${ds.length ? `<div class="mstemming"><p class="mtelling">Kamerstuk</p><ul class="mstappen">${ds.map((d) => `<li><span class="mono">${esc(kamerstuk(d))}</span> ${esc(d.titel || "")}</li>`).join("")}</ul></div>` : ""}
      ${mlinks(docKnop({ ...x, titel: x.onderwerp || x.titel }, "Lees vragen en antwoorden", ""), extLink(x.link, "Bekijk op tweedekamer.nl"))}
      ${bijlagenBlok([x])}
    </div>`;
  }
  // mondelinge vraag (vragenuur): geen schriftelijk antwoord; terugkijken op gehoord.de als dat bekend is (data/gehoord.json, vragenuur)
  function mondelingDetail(r, door, aan) {
    const v = r.vraag, gh = S.data.vragenuur[v.id];
    const lees = docKnop({ ...v, titel: v.onderwerp || r.titel }, "Lees de vraag", gh ? "licht" : "");
    const tk = extLink(v.link, "Vraag op tweedekamer.nl");
    return `<div class="mdetail">
      <p>Zaak <span class="mono">${esc(r.zaak || "onbekend")}</span> · document <span class="mono">${esc(v.id)}</span> · gesteld ${fmtKort(v.datum)}${door.length ? `, door ${opsomming(door)}` : ""}${aan.length ? `; gericht aan ${opsomming(aan.map(esc))}` : ""}</p>
      <div class="mstemming"><p class="mtelling">Antwoord</p><ul class="mstappen"><li><span class="datum">${fmtKort(v.datum)}</span> Mondeling beantwoord in het vragenuur</li></ul></div>
      ${mlinks(gh ? `${extLink(`https://gehoord.de/beraadslagingen/${gh}`, "Terugkijken op gehoord.de").replace("<a ", `<a class="knop" `)}${lees}` : lees, tk)}
    </div>`;
  }
  const VRAAG_DEF = {
    tab: "vragen", pagina: (r) => `#${VRAAG_PAGINA_VAN[vraagSoort(r)]}/${encodeURIComponent(r.id)}`, eenheid: "Vragen en antwoorden", knopLabel: "Vraag en antwoord",
    rijen: vraagRijen, datum: (r) => r.datum, sleutel: (r) => r.id,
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
      const antwKnop = r.antwoorden.map((a, i) => docKnop({ ...a, titel: a.onderwerp || r.titel }, r.antwoorden.length > 1 ? `Lees antwoord ${i + 1}` : "Lees het antwoord", i ? "licht" : "")).join("");
      const antw = r.antwoorden.map((a) => `<li><span class="datum">${fmtKort(a.datum)}</span> ${a.soort.includes("nader") ? "Nader antwoord" : "Beantwoord"}${a.ondertekenaar ? ` door ${esc(a.ondertekenaar)}${a.functie ? ` (${esc(a.functie)})` : ""}` : ""}${v && a.datum && v.datum ? `, na ${nl(dagenTot(v.datum, a.datum))} dagen` : ""} · ${docRegel({ ...a, titel: a.onderwerp || r.titel }, "antwoord")}${a.kamerstuk ? ` · <span class="mono">${esc(a.kamerstuk)}</span>` : ""}</li>`);
      // uitgestelde beantwoording staat vóór het antwoord, ook als dat er al is
      const uitstel = r.uitstel.map((u) => `<li><span class="datum">${fmtKort(u.datum)}</span> Uitstel gemeld · ${docRegel({ ...u, titel: `Uitstel: ${r.titel}` }, "mededeling")}</li>`);
      return `<div class="mdetail">
        <p>Zaak <span class="mono">${esc(r.zaak || "onbekend")}</span>${v ? ` · document <span class="mono">${esc(v.id)}</span> · gesteld ${fmtKort(v.datum)}` : ""}${door.length ? `, door ${opsomming(door)}` : ""}${aan.length ? `; gericht aan ${opsomming(aan.map(esc))}` : ""}</p>
        <div class="mstemming"><p class="mtelling">${r.antwoorden.length ? "Antwoord" : r.dagen > ANTWOORD_TERMIJN ? `Nog niet beantwoord, ${nl(r.dagen)} dagen na het stellen (termijn ${ANTWOORD_TERMIJN} dagen)` : `Nog niet beantwoord${r.dagen != null ? `, ${nl(r.dagen)} ${r.dagen === 1 ? "dag" : "dagen"} na het stellen` : ""}`}</p>
          ${uitstel.length + antw.length ? `<ul class="mstappen">${uitstel.join("")}${antw.join("")}</ul>` : ""}</div>
        ${v ? "" : `<p class="muted">De vraag zelf is van voor het begin van deze gegevens.</p>`}
        ${mlinks(`${antwKnop}${v ? docKnop({ ...v, titel: v.onderwerp || r.titel }, "Lees de vragen", antwKnop ? "licht" : "") : ""}`, `${v ? extLink(v.link, "Vragen op tweedekamer.nl") : ""}${r.antwoorden.map((a, i) => extLink(a.link, r.antwoorden.length > 1 ? `Antwoord ${i + 1} op tweedekamer.nl` : "Antwoord op tweedekamer.nl")).join("")}`)}
        ${bijlagenBlok(r.antwoorden)}
      </div>`;
    },
  };
  const BRIEF_DEF = {
    tab: "brieven", eenheid: "Kamerbrieven", knopLabel: "Details",
    rijen: () => stukkenInSector().filter(isBrief),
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
      return `<div class="mdetail">
        <p>${x.kamer ? `${esc(x.ekSoort || "Kamerstuk")} aan de Eerste Kamer · ` : ""}Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.ondertekenaar ? `, ondertekend door ${esc(x.ondertekenaar)}${x.functie ? ` (${esc(x.functie)})` : ""}` : ""}</p>
        ${ds.length ? `<div class="mstemming"><p class="mtelling">Kamerstuk</p><ul class="mstappen">${ds.map((d) => `<li><span class="mono">${esc(kamerstuk(d))}</span> ${esc(d.titel || "")}</li>`).join("")}</ul></div>` : ""}
        ${verz.length ? `<div class="mstemming"><p class="mtelling">Op verzoek van</p><ul class="mstappen">${verz.map((v) => `<li><span class="datum">${fmtKort(v.datum)}</span> Commissie ${esc(commissieKort(v))}: <a href="#vragen?open=${encodeURIComponent(v.id)}">${esc(window.MRTags.verzoekTitel(v))}</a></li>`).join("")}</ul></div>` : ""}
        ${(x.besluiten || []).length ? `<div class="mstemming"><p class="mtelling">Besluit commissie</p><ul class="mstappen">${x.besluiten.map((b) => `<li><span class="datum">${fmtKort(b.datum)}</span> <a href="#agenda/a-${encodeURIComponent(b.activiteit)}">Procedurevergadering ${esc(b.commissie)}</a>: ${b.teksten.map(esc).join(" ")}</li>`).join("")}</ul></div>` : ""}
        ${mlinks(docKnop({ ...x, titel: x.onderwerp || x.titel }, "Lees de brief", ""), extLink(x.link, x.kamer ? "Bekijk op officielebekendmakingen.nl" : "Bekijk op tweedekamer.nl"))}
        ${bijlagenBlok([x])}
      </div>`;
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
    return `<div class="mdetail">
      <p>${esc(soortNaam(a))} · ${fmtKort(a.Datum)}${commNaam(a) ? ` · ${esc(commNaam(a))}` : ""}</p>
      ${d ? `<p>${esc(d.gist)}</p>` : gesprek ? "" : `<p class="muted">Nog niet samengevat.</p>`}
      ${v ? `<div class="mstemming"><p class="mtelling">Verslag</p><ul class="mstappen"><li><span class="datum">${fmtKort(v.datum)}</span> Gepubliceerd · ${docRegel({ ...v, titel: v.onderwerp }, "verslag")}</li></ul></div>` : ""}
      ${extra}
      ${mlinks(`<a class="knop" href="#agenda/a-${esc(a.Nummer)}">${d ? "Lees de samenvatting" : "Bekijk op de Agenda"}</a>`,
        [...(d?.bron ? [extLink(d.bron, "Transcript op gehoord.de")] : gehoord.map((g, i) => extLink(`https://gehoord.de/beraadslagingen/${g}`, `Transcript op gehoord.de${gehoord.length > 1 ? `, deel ${i + 1}` : ""}`))),
          extLink(a.tkLink, "Bekijk op tweedekamer.nl")].join(""))}
    </div>`;
  }
  const DEBAT_DEF = {
    tab: "debatten", eenheid: "debatten", knopLabel: "Details",
    rijen: debatRijen,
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
    ...DEBAT_DEF, tab: "gesprekken", eenheid: "gesprekken en briefings", rijen: gesprekRijen,
    filters: Object.fromEntries(Object.entries(DEBAT_DEF.filters).filter(([k]) => k !== "samenvatting")),
    kolommen: DEBAT_DEF.kolommen.filter((k) => k.filter !== "samenvatting").map((k) => (k.titel ? { ...k, kop: "Gesprek over..." } : k)),
    detail: (a) => {
      const pp = ppBij(a);
      return debatDetail(a, pp.length ? `<div class="mstemming"><p class="mtelling">Position papers</p><ul class="mstappen">${pp.map((x) => `<li><a href="#positionpapers?open=${encodeURIComponent(x.id)}">${esc(x.organisatie || x.persoon || x.onderwerp)}</a></li>`).join("")}</ul></div>` : "", true);
    },
  };
  // Position papers (#positionpapers, sinds 12 dec 2026; menu Inbreng): inbreng van organisaties bij gevolgde rondetafelgesprekken,
  // hoorzittingen en briefings (data/tk/positionpapers.json). Thema en commissie komen van het gesprek.
  const ppGesprek = (x) => actVanNr(x.activiteit) || {};
  const PP_DEF = {
    tab: "positionpapers", eenheid: "position papers", knopLabel: "Details",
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
      { filter: "gesprek", tdCls: "uitslag", cel: (x) => esc(ppGesprek(x).Onderwerp || "") },
      { filter: "commissie", tdCls: "uitslag ministerie", cel: (x) => esc(commissieNaam(ppGesprek(x))) },
      tagKolom((x, TH) => TH.act(ppGesprek(x))),
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => {
      const a = ppGesprek(x);
      return `<div class="mdetail">
        <p>Document <span class="mono">${esc(x.id)}</span> · ${fmtKort(x.datum)}${x.organisatie && x.persoon ? ` · ingediend door ${esc(x.persoon)}` : !x.organisatie ? " · op persoonlijke titel" : ""}</p>
        <p>${esc(x.onderwerp)}</p>
        ${a.Nummer ? `<div class="mstemming"><p class="mtelling">Bij</p><ul class="mstappen"><li><span class="datum">${fmtKort(a.Datum)}</span> <a href="#agenda/a-${esc(a.Nummer)}">${esc(typeNaam(a.Soort))}: ${esc(a.Onderwerp)}</a></li></ul></div>` : ""}
        ${mlinks(docKnop({ ...x, titel: x.onderwerp }, "Lees het position paper", ""), extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>`;
    },
  };
  function positionpapersPagina() {
    return kolomPagina("positionpapers", PP_DEF, "Position papers", "Inbreng van organisaties en deskundigen bij rondetafelgesprekken, hoorzittingen en briefings van de gevolgde commissies.", "Zoek op organisatie of gesprek");
  }
  // AMvB's (#amvbs, sinds 12 dec 2026; deur Wetgeving): vastgestelde AMvB's uit het Staatsblad (data/tk/amvbs.json) en
  // ontwerpen die het kabinet in voorhang naar de Kamer stuurt (Kamerbrieven; sinds 13 dec 2026). Bij een voorhang kan de Kamer meestal vier weken reageren.
  const { plusDagen, amvbFase: amvbFaseOp, VOORHANG_DAGEN } = window.MRRegels;
  const amvbFase = (x) => amvbFaseOp(x, VANDAAG);
  const AMVB_DEF = {
    tab: "amvbs", eenheid: "AMvB's", knopLabel: "Details",
    rijen: () => [...S.regels.voorhang(), ...(S.data.amvbs || [])],
    datum: (x) => x.datum, sleutel: (x) => (x.voorhang ? `v-${x.id}` : x.id),
    zoektekst: (x) => `${x.titel || ""} ${x.onderwerp || ""} ${x.besluit || ""} ${x.id}`,
    filters: {
      onderwerp: tagFilter((x, TH) => TH.stuk(x)),
      fase: { label: "Fase", waarden: (x) => [amvbFase(x)], orde: opVolgorde(["In voorhang", "Voorhang voorbij", "Vastgesteld"]), tekst: (v) => esc(v) },
    },
    kolommen: [
      { titel: true, kop: "Besluit over...", thCls: "ond", tdCls: "ond", tekst: (x) => x.onderwerp },
      { filter: "fase", tdCls: "uitslag", cel: (x) => esc(amvbFase(x)) },
      tagKolom((x, TH) => TH.stuk(x)),
      { datum: true, kop: "Datum" },
    ],
    detail: (x) => x.voorhang ? `<div class="mdetail">
        <p>Brief regering · ${fmtKort(x.datum)}</p>
        <p>Bij een voorhang kan de Kamer meestal vier weken reageren voordat het kabinet het besluit vaststelt: tot rond ${fmtKort(plusDagen(x.datum, VOORHANG_DAGEN))}.</p>
        ${mlinks(docKnop({ ...x, titel: x.onderwerp }, "Lees de brief", ""), extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>` : `<div class="mdetail">
        <p>Staatsblad <span class="mono">${esc(x.id)}</span> · gepubliceerd ${fmtKort(x.datum)}</p>
        <p>${esc(x.titel)}</p>
        ${mlinks("", x.link ? extLink(x.link, "Bekijk op officielebekendmakingen.nl") : "")}
      </div>`,
  };
  function amvbsPagina() {
    return kolomPagina("amvbs", AMVB_DEF, "AMvB's", "Algemene maatregelen van bestuur over milieu, klimaat, energie, water, natuur en leefomgeving: ontwerpen in voorhang bij de Kamer en vastgestelde besluiten uit het Staatsblad.", "Zoek op onderwerp of besluit");
  }
  // Petities (#petities, sinds 12 dec 2026; deur Inbreng van buiten): petities die aan een commissie zijn aangeboden (data/tk/petities.json).
  const petitieCommissie = (x) => commissieNaam({ Voortouwnaam: x.commissie, Voortouwafkorting: x.commissie ? "-" : null });
  const PETITIE_DEF = {
    tab: "petities", eenheid: "petities", knopLabel: "Details",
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
    detail: (x) => `<div class="mdetail">
        <p>Petitie-aanbieding · ${fmtKort(x.datum)}${x.commissie ? ` · ${esc(x.commissie)}` : ""}</p>
        <p>${esc(x.onderwerp)}</p>
        ${mlinks("", extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>`,
  };
  function petitiesPagina() {
    return kolomPagina("petities", PETITIE_DEF, "Petities", "Petities die organisaties en burgers aan een commissie van de Tweede Kamer aanbieden.", "Zoek op petitie of organisatie");
  }
  // Initiatiefnota's (#initiatiefnotas, sinds 12 dec 2026; menu Brieven en plannen): voorstellen van Kamerleden voor beleid,
  // besproken in een notaoverleg (data/tk/initiatiefnotas.json). Het bestand ontbreekt zolang er geen over onze onderwerpen zijn.
  const INITIATIEFNOTA_DEF = {
    tab: "initiatiefnotas", eenheid: "initiatiefnota's", knopLabel: "Details",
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
      return `<div class="mdetail">
        <p>Zaak <span class="mono">${esc(x.id)}</span> · ingediend ${fmtKort(x.datum)}${x.indieners.length ? ` door ${x.indieners.map(naamFractie).join(", ")}` : ""}</p>
        ${x.kamerstuk ? `<div class="mstemming"><p class="mtelling">Kamerstuk</p><ul class="mstappen"><li><span class="mono">${esc(x.kamerstuk)}</span> ${esc(((x.dossiers || [])[0] || {}).titel || "")}</li></ul></div>` : ""}
        ${acts.length ? `<div class="mstemming"><p class="mtelling">Behandeling</p><ul class="mstappen">${acts.map((a) => `<li><span class="datum">${fmtKort(a.Datum)}</span> <a href="#agenda/a-${esc(a.Nummer)}">${esc(typeNaam(a.Soort))}: ${esc(a.Onderwerp)}</a></li>`).join("")}</ul></div>` : ""}
        ${mlinks(x.document ? docKnop({ ...x.document, titel: x.onderwerp }, "Lees de initiatiefnota", "") : "", extLink(x.link, "Bekijk op tweedekamer.nl"))}
      </div>`;
    },
  };
  function initiatiefnotasPagina() {
    return kolomPagina("initiatiefnotas", INITIATIEFNOTA_DEF, "Initiatiefnota's", "Initiatiefnota's: voorstellen voor beleid van Kamerleden, besproken in een notaoverleg.", "Zoek op onderwerp of Kamerlid");
  }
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
  const _vraagDefs = {};
  const vraagDef = (tab) => (_vraagDefs[tab] ||= (() => {
    const p = VRAAG_PAGINAS[tab], { soort, ...filters } = VRAAG_DEF.filters;
    const kolommen = VRAAG_DEF.kolommen.filter((k) => k.filter !== "soort");
    // Vorm direct na de titel: op Kamervragen schriftelijk of mondeling (vragenuur), op Commissievragen de soort
    const vorm = tab === "vragen" ? (r) => (r.mondeling ? "Mondeling" : "Schriftelijk") : vraagSoort;
    filters.vorm = { label: "Vorm", waarden: (r) => [vorm(r)], orde: opVolgorde(tab === "vragen" ? ["Schriftelijk", "Mondeling"] : p.soorten), tekst: (v) => esc(v) };
    kolommen.splice(1, 0, { filter: "vorm", tdCls: "uitslag", cel: vorm });
    return { ...VRAAG_DEF, tab, eenheid: p.eenheid, filters, kolommen,
      rijen: () => vraagRijen().filter((r) => p.soorten.includes(vraagSoort(r))) };
  })());
  // een rij openen op de verkeerde vragenpagina (oude links #vragen?open=…, ?soort=…): naar de pagina van die soort
  function vraagPaginaVoor(tab) {
    const q = hashQuery(), open = (q.open || [])[0], soort = (q.soort || [])[0];
    if (soort && VRAAG_PAGINA_VAN[soort]) return VRAAG_PAGINA_VAN[soort];
    const r = open && vraagRijen().find((x) => x.id === open);
    return r ? VRAAG_PAGINA_VAN[vraagSoort(r)] : tab === "feitelijk" ? "verzoeken" : tab;
  }
  function debattenPagina() {
    return kolomPagina("debatten", DEBAT_DEF, "Debatten", "Gehouden debatten en schriftelijk overleg van de gevolgde commissies, met de samenvatting als die er is.", "Zoek op onderwerp, commissie of bewindspersoon");
  }
  function gesprekkenPagina() {
    return kolomPagina("gesprekken", GESPREK_DEF, "Gesprekken en briefings", "Rondetafelgesprekken, hoorzittingen, technische briefings en gesprekken van de gevolgde commissies.", "Zoek op onderwerp of commissie");
  }
  function vragenBrieven() {
    const tab = location.hash.slice(1).split(/[/?]/)[0];
    if (tab === "brieven") return kolomPagina("brieven", BRIEF_DEF, "Kamerbrieven",
      "Kamerbrieven van ministeries over milieu, klimaat, energie, water, natuur en leefomgeving.", "Zoek op onderwerp of Kamerstuk");
    const p = VRAAG_PAGINAS[tab];
    return kolomPagina(tab, vraagDef(tab), p.titel, p.voet, p.hint);
  }

  window.MRDocumenten = { vragenstellerKort, VRAAG_DEF, BRIEF_DEF, SO_SOORT, positionpapersPagina, amvbsPagina, petitiesPagina, initiatiefnotasPagina, FV_SOORT, VRAAG_PAGINAS, vraagPaginaVoor, debattenPagina, gesprekkenPagina, vragenBrieven };
})();
