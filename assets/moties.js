/* MilieuRadar: Moties en Amendementen (#moties, #amendementen): de tabel, de pagina per motie of amendement en de uitgeklapte rij (motieDetail, ook op de pagina van een wetsvoorstel).
   Laadt na tabel.js en document.js, voor wetgeving.js. */
(function () {
  "use strict";
  const { $, APPRECIATIES, deelKnoppen, detailKader, dossierRegel, lijstBlok, S, VANDAAG, appreciatie, dagKort, eersteIndiener, esc, extLink, fmtKort, hoofd, indienerKort, motiesEnAmendementen, vervangenDoor, eerdereVersies, versieLink, naamFractie, nl, onderwerpKlein, opsomming, stemStatus, tagChips, telwoord, uitslagPill, wetNr, wetsvoorstellenTK, zaakVanNr } = window.MRKern;
  const { dagNL, kamerstuk, kamerstukLabel, korteTitel, motieHref, tkUrl, typeNaam, verwijzing, wetHref } = window.MRTags;
  const { VERVOLG, dagenTot, vervolgStand } = window.MRRegels;
  const { docKnop, mlinks, tekstBlok, vulTeksten } = window.MRDocument;
  const { fractieFilter, kolomPagina, kruimel, leegCel, nlSort, opVolgorde, tagFilter, tagKolom } = window.MRTabel;
  /* ---------- Moties en amendementen ---------- */
  // Eén tabel voor beide soorten; de schakelaar van de deur wisselt tussen #moties en #amendementen (filters gaan mee).
  const SOORT_VAN_TAB = { moties: "Motie", amendementen: "Amendement" };
  const motieDatum = (z) => z.stemtelling?.datum || z.gestartOp || "";
  // uitslag (of de stemmingsdatum) met daaronder de stemverhouding in zetels
  const uitslagCel = (z) => { const t = z.stemtelling, v = window.MRRegels.vervaltAangehouden(z, S.data.recessen?.recessen); const nw = vervangenDoor(z); return `${stemStatus(z.nummer, z.uitslag) || uitslagPill(z.uitslag)}${nw ? `<span class="cel-staart">door ${versieLink(nw)}</span>` : ""}${t && t.voor + t.tegen ? `<span class="cel-staart">Voor ${nl(t.voor)} / Tegen ${nl(t.tegen)}</span>` : ""}${v >= VANDAAG ? `<span class="cel-staart" title="Een aangehouden motie vervalt als er twaalf weken na het aanhouden niet over is gestemd (Reglement van Orde, art. 8.23); valt dat in een reces, dan de eerste dag erna">vervalt ${fmtKort(v)}</span>` : ""}`; };
  // Kamerbrieven na de stemming (vervolgStand() in regels.js). Nooit "niet uitgevoerd": een motie kan zonder brief zijn uitgevoerd
  const vervolgCel = (z) => { const v = vervolgStand(z, VANDAAG); return v ? `${esc(v)}${z.vervolg.length ? `<span class="cel-staart">${fmtKort(z.vervolg[0].datum)}${z.vervolg.length > 1 ? ` +${z.vervolg.length - 1}` : ""}</span>` : ""}` : leegCel(z.uitslag !== "aangenomen" ? "Niet aangenomen" : z.vervolg ? "Nog geen brief, minder dan 90 dagen na de stemming" : "Nog niet opgehaald"); };
  const zonderBrief = (z) => /^Geen/.test(vervolgStand(z, VANDAAG));
  // bij een motie zonder brief gaan de feiten mee, om zelf een vraag van te maken (Tobias, 22 dec 2026)
  const motieVerwijzing = (z) => verwijzing(z) + (zonderBrief(z) ? `. Aangenomen ${fmtKort(z.stemtelling.datum)}. Geen vervolgbrief gevonden op ${fmtKort(VANDAAG)}. ${location.origin}${location.pathname}${motieHref(z)}` : "");
  const VERVOLG_FILTER = { label: "Vervolg", csv: (z) => vervolgStand(z, VANDAAG), waarden: (z) => { const v = vervolgStand(z, VANDAAG); return !v ? [] : v === VERVOLG[2] ? VERVOLG.slice(1) : [v]; }, orde: opVolgorde(VERVOLG), tekst: (v) => esc(v) };
  const UITSLAG_ORDE = ["aangenomen", "in behandeling", "aangehouden", "verworpen", "ingetrokken", "vervallen", "vervangen"];
  function motieDef(tab) {
    const soort = SOORT_VAN_TAB[tab], metVervolg = tab === "moties";
    return {
      tab, titel: tab === "moties" ? "Moties" : "Amendementen", hint: "Zoek op onderwerp, Kamerlid of nummer",
      voet: "Alle gegevens komen rechtstreeks uit de open data van de Tweede Kamer." + (metVervolg ? " Vervolg: Kamerbrieven van na de stemming die de Kamer aan de motie koppelt. Een motie kan ook zonder brief zijn uitgevoerd, en een brief bewijst niet dat ze is uitgevoerd." : ""),
      eenheid: tab, knopLabel: "Stemming per fractie", gedeeld: ["onderwerp", "uitslag", "appreciatie", "fractie"],
      rijen: () => motiesEnAmendementen().filter((z) => z.soort === soort),
      verborgen: { filter: "uitslag", waarde: "vervangen" },
      datum: motieDatum, sleutel: (z) => z.nummer,
      zoektekst: (z) => `${z.onderwerp} ${z.titel} ${z.indieners.map((i) => `${i.naam} ${i.fractie}`).join(" ")} ${z.dossiers.map(kamerstuk).join(" ")}`,
      // Indiener telt alle indieners, ook mede-indieners
      filters: {
        onderwerp: tagFilter((z, TH) => TH.zaak(z)),
        uitslag: { label: "Uitslag", waarden: (z) => [z.uitslag || "in behandeling"], orde: opVolgorde(UITSLAG_ORDE), tekst: (v) => uitslagPill(v) },
        appreciatie: { label: "Appreciatie", waarden: (z) => [appreciatie(z)], orde: opVolgorde([...APPRECIATIES, ""]), tekst: (v) => esc(v || "Geen appreciatie") },
        fractie: fractieFilter("Indiener", (z) => z.indieners),
        ...(metVervolg && { vervolg: VERVOLG_FILTER }),
      },
      kolommen: [
        // de titel gaat naar de eigen pagina van de motie (Tobias, 2 dec 2026); de rest van de rij klapt uit
        { titel: true, kop: `${soort} over...`, thCls: "ond", tdCls: "ond", tekst: (z) => hoofd(onderwerpKlein(z)), cel: (z) => `<a class="ltitel" href="${esc(motieHref(z))}">${esc(hoofd(onderwerpKlein(z)))}</a>` },
        { filter: "uitslag", tdCls: "uitslag", cel: uitslagCel },
        ...(metVervolg ? [{ filter: "vervolg", tdCls: "vervolg", cel: vervolgCel }] : []),
        { filter: "appreciatie", tdCls: "appr", cel: (z) => { const a = appreciatie(z), ruw = (z.kabinetsappreciatie || "").trim(); return a ? esc(a) : leegCel(ruw || "Geen appreciatie"); } },
        { filter: "fractie", tdCls: "indiener", cel: indienerKort },
        tagKolom((z, TH) => TH.zaak(z)),
        { datum: true, kop: "Datum" },
      ],
      // de datum is die van de stemming, anders van het indienen: de staart zegt welke
      datumStaart: (z) => (z.stemtelling?.datum ? "gestemd" : "ingediend"),
      detail: motieDetail, pagina: motieHref, verwijzing: motieVerwijzing,
    };
  }
  function moties() {
    const [t, nr] = location.hash.slice(1).split("?")[0].split("/"), tab = t === "amendementen" ? "amendementen" : "moties";
    if (nr) return motiePagina(tab, decodeURIComponent(nr));
    return kolomPagina(motieDef(tab));
  }
  // Uitgeklapte rij en eigen pagina: eerst wie en wanneer, dan de tekst, de stemming, waar hij bij hoort en de links; de kenmerken als stempel onderaan.
  // pagina: de kop van de pagina noemt indieners en datum al
  function motieDetail(z, pagina = false) {
    const eerste = eersteIndiener(z), door = [eerste, ...z.indieners.filter((i) => i !== eerste)].filter(Boolean).map(naamFractie);
    // breed genoeg: de tekst links, de stemming en waar hij bij hoort rechts, zoals op de Agenda (Tobias, 22 dec 2026)
    return `${pagina ? "" : `<p>Ingediend ${fmtKort(z.gestartOp)}${door.length ? ` door ${opsomming(door)}` : ""}</p>`}
      <div class="md-raster"><div>${tekstBlok(z)}</div><div>${stemmingBlok(z)}${hoortBij(z)}${vervolgBlok(z)}</div></div>
      ${mlinks(docKnop({ ...z, id: z.document, titel: z.onderwerp, link: tkUrl(z) }, "Bekijk het origineel", ""), `${extLink(tkUrl(z), "Bekijk op tweedekamer.nl")}${extLink(z.link, "Bekijk op OpenTK")}`)}
      <p class="peil">Zaak ${esc(z.nummer)}${z.document ? ` · document ${esc(z.document)}` : ""}</p>`;
  }
  // stemverhouding in zetels met een balk (voor groen, tegen rood), dan twee kolommen: voor links, tegen rechts, fracties op alfabet (gelijk gewicht)
  function stemmingBlok(z) {
    const b = [...z.besluiten].reverse().find((x) => x.stemmen.length), t = z.stemtelling;
    if (!b || !t) return S.regels.stemStand(z, VANDAAG).dag ? "" : `<p class="muted">Nog niet gestemd</p>`;
    // per fractie de zetels per stem; bij een hoofdelijke stemming staat elk Kamerlid apart, en een fractie kan verdeeld stemmen
    const per = new Map();
    for (const st of b.stemmen) {
      if (!per.has(st.fractie)) per.set(st.fractie, {});
      const f = per.get(st.fractie);
      // fractiestemming: één regel met de zetels; hoofdelijk (naam is een Kamerlid): elke regel is één zetel, de zetels in de data zijn die van de hele fractie
      f[st.soort] = (f[st.soort] || 0) + (st.naam === st.fractie ? st.zetels || 1 : 1);
    }
    const fracties = [...per].sort((a, c) => nlSort.compare(a[0], c[0]));
    // verdeeld: leden van één fractie stemden voor én tegen; een afwezig lid maakt een fractie niet verdeeld
    const kolom = (soort, n) => {
      const rijen = fracties.filter(([, f]) => f[soort]).map(([naam, f]) =>
        `<li><span class="fnaam">${esc(naam)}${f.Voor && f.Tegen ? ` <span class="muted">(verdeeld)</span>` : ""}</span> <span class="muted">${nl(f[soort])}</span></li>`);
      return `<div><h4 class="mtelling">${soort} ${nl(n)}</h4>${rijen.length ? `<ul class="fstemmen" aria-label="Fracties die ${soort.toLowerCase()} stemden">${rijen.join("")}</ul>` : `<p class="muted">Geen fracties</p>`}</div>`;
    };
    const niet = fracties.filter(([, f]) => f["Niet deelgenomen"]).map(([naam, f]) => `${esc(naam)} (${nl(f["Niet deelgenomen"])})`);
    return `<div class="mstemming">
      <div class="stembalk" style="--voor: ${+t.voor}; --tegen: ${+t.tegen}" aria-hidden="true"><span class="voor"></span><span class="tegen"></span></div>
      <div class="fkolommen">${kolom("Voor", t.voor)}${kolom("Tegen", t.tegen)}</div>
      ${niet.length ? `<p class="muted">Niet deelgenomen: ${niet.join(", ")}</p>` : ""}
    </div>`;
  }
  // waar de motie bij hoort, altijd in deze volgorde: het wetsvoorstel op de site, de vergadering, de stemming, de andere moties bij het Kamerstuk
  function hoortBij(z) {
    const nrs = z.dossiers.map((d) => String(d.nummer)), wet = wetsvoorstellenTK().find((w) => nrs.includes(wetNr(w)));
    const lijst = z.soort === "Amendement" ? "amendementen" : "moties", ks = z.dossiers[0] && kamerstuk(z.dossiers[0]);
    const uit = [
      wet ? `Wetsvoorstel: <a href="${esc(wetHref(wet))}">${esc(hoofd(korteTitel(wet)))}</a>` : z.dossiers[0] ? `Dossier: ${dossierRegel(z.dossiers[0])}` : "",
      ...vergaderRegels(z),
      eerdereVersies(z).length ? `Eerdere versies: ${eerdereVersies(z).map(versieLink).join(", ")}` : "",
      ks ? `<a href="#${lijst}?q=${encodeURIComponent(ks)}">Alle ${lijst} bij Kamerstuk ${esc(ks)}</a>` : "",
    ].filter(Boolean);
    return lijstBlok("Hoort bij", uit);
  }
  // de Kamerbrieven na de stemming, of hoe lang er al geen is
  const vervolgBlok = (z) => !z.vervolg || !z.stemtelling ? "" : z.vervolg.length
    ? lijstBlok("Vervolg", z.vervolg.map((b) => `<span class="datum">${fmtKort(b.datum)}</span> ${(S.data.stukken || []).some((x) => x.id === b.id) ? `<a href="#brieven?open=${encodeURIComponent(b.id)}">${esc(b.titel)}</a>` : extLink(b.link, b.titel)}`))
    : lijstBlok("Vervolg", [`<span class="muted">Geen vervolgbrief gevonden, ${telwoord(dagenTot(z.stemtelling.datum, VANDAAG), "dag", "dagen")} na de stemming</span>`]);
  // eigen pagina van een motie of amendement (#moties/<zaak>, Tobias 2 dec 2026): zelfde opbouw als de pagina van een wetsvoorstel
  function motiePagina(tab, nr) {
    const terug = kruimel([["Documenten"], [tab === "moties" ? "Moties" : "Amendementen", "#" + tab]]);
    const z = zaakVanNr(nr);
    if (!z || !/^(Motie|Amendement)$/.test(z.soort)) return `${terug}<h1>Niet gevonden</h1><p>Zaak ${esc(nr)} staat niet tussen de ${tab} op deze site.</p>`;
    const eerste = eersteIndiener(z), door = [eerste, ...z.indieners.filter((i) => i !== eerste)].filter(Boolean).map(naamFractie);
    return { html: `${terug}
      <h1 class="wp-titel">${esc(z.soort)} over ${esc(onderwerpKlein(z))}</h1>
      <p class="wp-meta">${stemStatus(z.nummer, z.uitslag) || uitslagPill(z.uitslag)}${vervangenDoor(z) ? `<span>door ${versieLink(vervangenDoor(z))}</span>` : ""}<span>ingediend ${fmtKort(z.gestartOp)}</span>${door.length ? `<span>${opsomming(door)}</span>` : ""}${z.dossiers[0] ? `<span>Kamerstuk <span class="mono">${esc(kamerstukLabel(z.dossiers))}</span></span>` : ""}${tagChips(S.TH.zaak(z))}${deelKnoppen(motieHref(z), motieVerwijzing(z))}</p>
      <div class="mp-body">${detailKader(motieDetail(z, true))}</div>`, bind: () => vulTeksten($("#view")) };
  }
  // "Ingediend bij" (vergadering op de Agenda) en "Stemming" (plenaire Stemmingen op tweedekamer.nl)
  // "Commissiedebat: Klimaat", maar "Tweeminutendebat Kernenergie" niet dubbel
  const vergaderNaam = (a) => { const t = typeNaam(a.Soort), o = String(a.Onderwerp || "").trim(); return o && !o.toLowerCase().startsWith(t.toLowerCase()) ? `${t}: ${o}` : o || t; };
  // de vergadering waar een motie of amendement is ingediend (S.regels.ingediendBij) als naam; buiten de site met de dag erbij,
  // bij een gewijzigde motie de tekst van de Kamer ("Moties ingediend bij het tweeminutendebat X")
  const ingediendNaam = (bij) => !bij ? "" : bij.tekst ? bij.tekst.replace(/^Moties ingediend bij (de |het )?/, "").replace(/^./, (c) => c.toUpperCase())
    : vergaderNaam(bij.act) + (bij.opSite ? "" : `, ${dagKort(dagNL(new Date(bij.act.Datum)))}`);
  function vergaderRegels(z) {
    const vlink = (a) => `<a href="#agenda/a-${esc(a.Nummer)}">${esc(vergaderNaam(a))}</a>, ${esc(dagKort(dagNL(new Date(a.Datum))))}`;
    const uit = [], bij = S.regels.ingediendBij(z), st = S.regels.stemStand(z, VANDAAG);
    if (bij?.opSite) uit.push(`Ingediend bij ${vlink(bij.act)}${bij.cd ? ` (bij ${vlink(bij.cd)})` : ""}`);
    // een vergadering die niet op de site staat: naar tweedekamer.nl; alleen een tekst (gewijzigde motie): zonder link
    else if (bij) uit.push(`Ingediend bij ${bij.act ? extLink(bij.act.tkLink, ingediendNaam(bij)) : esc(ingediendNaam(bij))}`);
    if (st.dag) {
      const tekst = `${st.gepland ? "Stemming gepland" : "Gestemd"} ${dagKort(st.dag)}`;
      // een geplande stemming staat op de Agenda: daarheen; een gehouden stemming staat in deze rij (Tobias, 11 dec 2026: links naar MilieuRadar, niet naar de Kamer)
      uit.push(st.gepland && st.dag >= VANDAAG ? `<a href="#agenda/s-${esc(st.dag)}">${esc(tekst)} (plenaire stemmingen)</a>` : esc(tekst));
    }
    return uit;
  }

  window.MRMoties = { motieDef, moties, motieDetail, ingediendNaam };
})();
