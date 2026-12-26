"""Stukken van het kabinet en de Kamer (agent_docs/pipeline/stukken.md, "Stukken"): Kamerbrieven, Kamervragen en antwoorden met hun bijlagen en
rapporten, uitstelberichten, commissieverzoeken en begrotingsstukken. Draait in fetch_tk.py; de bestanden schrijft fetch_tk.py."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import bron
import kamerstuk
from bron import bestandssoort, log, odata, wijzigingen
from selectie import CONFIG, Sectoren, ministerie_uit_functie, regex

STUK_EXPAND = ("DocumentActor($select=ActorNaam,ActorFractie,Functie,Relatie),"
               "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
               "HuidigeDocumentVersie($select=ExterneIdentifier),"
               "Zaak($select=Nummer,Soort;$expand=ZaakActor($select=ActorNaam,Functie,Relatie)),"
               "BijlageDocument($select=Id,DocumentNummer,Onderwerp,Titel,ContentType,Verwijderd)")

RAPPORT = CONFIG.get("rapporten") or {}
RAPPORT_RE = re.compile(RAPPORT.get("titel") or r"(?!)", re.I)
RAPPORT_INHOUD_RE = re.compile(RAPPORT.get("inhoud") or r"(?!)", re.I)
RAPPORT_INHOUD_NIET = [re.compile(p, re.I) for p in RAPPORT.get("uitsluitenInhoud") or []]
RAPPORT_NIET = [re.compile(p, re.I) for p in RAPPORT.get("uitsluiten") or []]


def is_rapport(titel):
    """Kandidaat voor de pagina Rapporten (config.json, rapporten); Claude beoordeelt ze in data/rapporten.json."""
    return bool(RAPPORT_RE.search(titel)) and not any(p.search(titel) for p in RAPPORT_NIET)


def bijlagen(d):
    """Bijlagen bij een Kamerbrief of antwoord (beslisnota, rapporten, analyses), met een downloadlink."""
    uit = []
    for b in d.get("BijlageDocument") or []:
        if b.get("Verwijderd") or not b.get("DocumentNummer"):
            continue
        uit.append({"id": b["DocumentNummer"],
                    "titel": re.sub(r"\s+", " ", (b.get("Onderwerp") or b.get("Titel") or "Bijlage")).strip(),
                    "bestand": bestandssoort(b.get("ContentType")),
                    "docId": b.get("Id"),
                    "link": f"https://www.tweedekamer.nl/downloads/document?id={b['DocumentNummer']}"})
        if is_rapport(uit[-1]["titel"]):
            uit[-1]["rapport"] = True
    return sorted(uit, key=bijlage_volgorde)


def bijlage_volgorde(b):
    """Beslisnota's eerst (ook in bijlagenBlok() in app.js), dan rapporten."""
    return ("beslisnota" not in b["titel"].lower(), not b.get("rapport"), b["titel"].lower())


def is_rapport_inhoud(tekst):
    return bool(RAPPORT_INHOUD_RE.search(re.sub(r"\s+", " ", tekst)[:3500]))


def lees_rapport(b):
    """Is deze pdf volgens de eerste vier pagina's een rapport? None: niet op te halen, volgende run opnieuw."""
    data = bron.ophalen(bron.RESOURCE.format(b["docId"]))
    if not data:
        return None
    try:
        paginas = bron.pdf_paginas(data)
        return len(paginas) >= RAPPORT["minPaginas"] and is_rapport_inhoud("\n".join(p[:1500] for p in paginas[:4]))
    except Exception:  # kapotte of beveiligde pdf: niet elke run opnieuw proberen
        return False


def rapporten_uit_inhoud(stuk_lijst, pad):
    """Zet rapport: true bij pdf-bijlagen die volgens de inhoud een rapport zijn. Elke pdf wordt één keer gelezen
    (pad: data/tk/rapportcheck.json); na een wijziging van het patroon in config.json opnieuw."""
    import pypdf  # noqa: F401  zonder pypdf: hier stoppen, zodat er niets ten onrechte als gelezen telt
    regel = [RAPPORT["inhoud"], RAPPORT["minPaginas"]]
    cache = json.loads(pad.read_text(encoding="utf-8")) if pad.exists() else {}
    gelezen = cache["gelezen"] if cache.get("regel") == regel else {}
    kandidaten = [b for s in stuk_lijst for b in s.get("bijlagen") or []
                  if b.get("bestand") == "PDF" and b.get("docId") and not is_rapport(b["titel"])
                  and not any(p.search(b["titel"]) for p in RAPPORT_NIET + RAPPORT_INHOUD_NIET)]
    nieuw = list({b["id"]: b for b in kandidaten if b["id"] not in gelezen}.values())
    with ThreadPoolExecutor(8) as ex:
        uitkomst = ex.map(lees_rapport, nieuw)
        gelezen.update({b["id"]: u for b, u in zip(nieuw, uitkomst) if u is not None})
    for b in kandidaten:
        if gelezen.get(b["id"]):
            b["rapport"] = True
    for s in stuk_lijst:
        if s.get("bijlagen"):
            s["bijlagen"].sort(key=bijlage_volgorde)
    houd = {b["id"] for b in kandidaten}
    gelezen = {k: v for k, v in sorted(gelezen.items()) if k in houd}
    pad.write_text(json.dumps({"regel": regel, "gelezen": gelezen}, ensure_ascii=False, indent=1), encoding="utf-8")
    log(f"== {sum(gelezen.values())} rapporten herkend aan de inhoud, {len(nieuw)} pdf's gelezen")


def stukken(start):
    cfg = CONFIG.get("stukken") or {}
    soort = " or ".join(f"Soort eq '{s}'" for s in cfg.get("soorten", ["Brief regering"]))
    params = {"$filter": f"Verwijderd eq false and ({soort}) and Datum ge {start}T00:00:00Z",
              "$select": "Id,Soort,DocumentNummer,Titel,Onderwerp,Datum,Volgnummer,ContentType",
              "$expand": STUK_EXPAND, "$orderby": "Datum desc"}
    ruw = wijzigingen("Document", params, "Datum")
    # brede dossiers (stukken.bredeDossiers, bv. 21501-33, Raad VTE: ook telecom) tellen alleen samen met een trefwoord
    sect = Sectoren(CONFIG, stukken=True)
    uit = regex(cfg.get("uitsluiten", []))
    kandidaten = [x for x in (stuk_uit_document(d, sect, uit, cfg.get("altijdMinisteries", {})) for d in ruw) if x]
    return [x for x in koppel_vraag_antwoord(kandidaten) if x["sectoren"]]


VRAAG_SOORTEN = ("Schriftelijke vragen", "Mondelinge vragen")


def vraag_of_antwoord(soort):
    return soort in VRAAG_SOORTEN or (soort or "").startswith("Antwoord")


def stuk_uit_document(d, sect, uit, altijd):
    """Een Kamerbrief of Kamervraag uit een OData-Document, of None (uitgesloten, of een brief die niet van een bewindspersoon is)."""
    onderwerp = d.get("Onderwerp") or ""
    if uit and uit.search(onderwerp):
        return None
    soort = d.get("Soort")
    vraag = soort in VRAAG_SOORTEN
    actoren = d.get("DocumentActor") or []
    eerste = next((a for a in actoren if (a.get("Relatie") or "").lower().startswith("eerste")), None)
    zaak_obj = next(iter(d.get("Zaak") or []), {}) or {}
    zaak = zaak_obj.get("Nummer")
    indieners, ministeries = [], []
    if vraag:
        # Kamervragen: gesteld door Kamerleden, gericht aan bewindspersonen (uit de zaak)
        for a in sorted(actoren, key=lambda a: 0 if (a.get("Relatie") or "").lower().startswith("eerste") else 1):
            if a.get("ActorNaam"):
                indieners.append({"naam": a.get("ActorNaam"), "fractie": a.get("ActorFractie"), "relatie": a.get("Relatie")})
        gericht = [a for a in zaak_obj.get("ZaakActor") or [] if (a.get("Relatie") or "") == "Gericht aan"]
        ministeries = [m for m in dict.fromkeys(ministerie_uit_functie(a.get("Functie")) for a in gericht) if m]
        ministerie = ministeries[0] if ministeries else None
        functie = (gericht[0].get("Functie") if gericht else None) or ""
        ondertekenaar = gericht[0].get("ActorNaam") if gericht else None
    else:
        if (soort or "").startswith("Verslag"):
            # feitelijke vragen en schriftelijk overleg: de commissie ondertekent, de bewindspersoon die de zaak indiende antwoordt;
            # bij een schriftelijk overleg kan de bewindspersoon ook als "Gericht aan" bij de zaak staan
            bij_zaak = zaak_obj.get("ZaakActor") or []
            eerste = next((a for a in bij_zaak if a.get("Relatie") == "Indiener"), None) \
                or next((a for a in bij_zaak if re.match(r"(minister|staatssecretaris)", a.get("Functie") or "", re.I)), None)
        functie = (eerste or {}).get("Functie") or ""
        if not re.match(r"(minister|staatssecretaris)", functie, re.I):
            return None  # bv. een commissievoorzitter
        ministerie = ministerie_uit_functie(functie)
        ondertekenaar = (eerste or {}).get("ActorNaam")
    dossiers = [{"nummer": k.get("Nummer"), "toevoeging": k.get("Toevoeging"), "titel": k.get("Titel")} for k in d.get("Kamerstukdossier") or []]
    tekst = sect.schoon(f"{d.get('Titel') or ''} {onderwerp}")
    sectoren = sect.met_ministeries(sect.voor(kamerstuk.sleutels(dossiers), tekst), ministeries or [ministerie], altijd)
    ks = dossiers[0] if dossiers else None
    if (soort or "").startswith("Verslag houdende"):
        # het onderwerp is meestal alleen "Verslag houdende een lijst van vragen en antwoorden" (of "37060-J Verslag ... inzake X"): zeg waarover
        over = ks["titel"] if ks and ks.get("titel") else re.sub(r"^.*?\binzake\s+", "", onderwerp, count=1, flags=re.I) if re.search(r"\binzake\b", onderwerp, re.I) else None
        if over:
            onderwerp = "Vragen en antwoorden over " + over[:1].lower() + over[1:].strip()
    elif soort == "Verslag van een schriftelijk overleg":
        # "Verslag van een schriftelijk overleg over de geannoteerde agenda ...": het soortlabel zegt al wat het is
        kaal = re.sub(r"^.*?Verslag van een schriftelijk overleg\s+(over|inzake|met)\s+", "", onderwerp, count=1, flags=re.I).strip()
        onderwerp = kaal[:1].upper() + kaal[1:] if kaal else onderwerp
    ks_nr = kamerstuk.label(ks, d["Volgnummer"]) if ks and d.get("Volgnummer") not in (None, -1) else None
    pad = {"Brief regering": "brieven_regering/"}.get(soort, "kamervragen/" if vraag_of_antwoord(soort) else "")
    item = {
        "id": d.get("DocumentNummer"),
        "docId": d.get("Id"),
        "bestand": bestandssoort(d.get("ContentType")),
        "soort": soort,
        "datum": (d.get("Datum") or "")[:10] or None,
        "titel": d.get("Titel"),
        "onderwerp": onderwerp,
        "zaak": zaak,
        "ministerie": ministerie,
        "ondertekenaar": ondertekenaar,
        "functie": functie or None,
        "kamerstuk": ks_nr,
        "dossiers": dossiers,
        "sectoren": sectoren,
        "link": (f"https://www.tweedekamer.nl/kamerstukken/{pad}detail?id={zaak}&did={d.get('DocumentNummer')}" if zaak
                 else f"https://www.tweedekamer.nl/kamerstukken/detail?did={d.get('DocumentNummer')}"),
    }
    if vraag:
        item["ministeries"] = ministeries
        item["indieners"] = indieners
    bl = bijlagen(d)
    if bl:
        item["bijlagen"] = bl
    # nummer op officielebekendmakingen.nl ("ah-tk-20262027-303"), voor de volledige tekst (volledig.py); leeg tot de officiële publicatie
    if nr := (d.get("HuidigeDocumentVersie") or {}).get("ExterneIdentifier"):
        item["publicatie"] = nr
    return item


def koppel_vraag_antwoord(kandidaten):
    """Vraag en antwoord horen bij dezelfde zaak: valt een van beide in een sector, dan komt het paar er samen in."""
    per_zaak = {}
    for x in kandidaten:
        if x["zaak"] and vraag_of_antwoord(x["soort"]):
            per_zaak.setdefault(x["zaak"], []).append(x)
    for groep in per_zaak.values():
        samen = list(dict.fromkeys(c for x in groep for c in x["sectoren"]))
        for x in groep:
            x["sectoren"] = samen
    return kandidaten


def uitstellen(start):
    """Mededelingen over uitstel van het antwoord op Kamervragen: {zaak: [bericht]}, oudste eerst."""
    rec = odata("Document", {"$filter": f"Verwijderd eq false and Soort eq 'Mededeling (uitstel antwoord)' and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Datum,ContentType", "$expand": "Zaak($select=Nummer)", "$orderby": "Datum"}, max_pages=200)
    uit = {}
    for d in rec:
        for z in d.get("Zaak") or []:
            uit.setdefault(z["Nummer"], []).append({
                "id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": (d.get("Datum") or "")[:10],
                "link": f"https://www.tweedekamer.nl/kamerstukken/kamervragen/detail?id={z['Nummer']}&did={d['DocumentNummer']}"})
    return uit


def is_verzoek(onderwerp):
    """Inhoudelijk verzoek van een commissie, geen procedurele brief (config.json, verzoeken)."""
    cfg = CONFIG["verzoeken"]
    uit = regex(cfg["uitsluiten"])
    return bool(regex(cfg["insluiten"]).search(onderwerp)) and not (uit and uit.search(onderwerp))


def verzoek_antwoorden(zaken_, datum):
    """Kamerbrieven die de Kamer aan het verzoek koppelt: zelfde dag of later, geen uitstelbericht."""
    per = {}
    for z in zaken_:
        for g in (z.get("GerelateerdNaar") or []) + (z.get("GerelateerdVanuit") or []):
            gd = (g.get("GestartOp") or "")[:10]
            if not g.get("Verwijderd") and g.get("Soort") == "Brief regering" and gd >= datum and not re.match(r"uitstel\b", g.get("Onderwerp") or "", re.I):
                # zonder documentnummer geeft de Kamer "Pagina niet gevonden"
                did = next((x["DocumentNummer"] for x in g.get("Document") or [] if x.get("Soort") == "Brief regering"), None)
                per[g["Nummer"]] = {"zaak": g["Nummer"], "datum": gd, "onderwerp": g.get("Onderwerp"),
                                    "link": (f"https://www.tweedekamer.nl/kamerstukken/brieven_regering/detail?id={g['Nummer']}&did={did}" if did
                                             else f"https://www.tweedekamer.nl/zoeken?q={g['Nummer']}")}
    return sorted(per.values(), key=lambda x: x["datum"])


def commissieverzoeken(start, sect):
    """Brieven waarin een Kamercommissie een bewindspersoon om een reactie of informatie vraagt."""
    soort = " or ".join(f"Soort eq '{x}'" for x in CONFIG["verzoeken"]["soorten"])
    rel = "$select=Nummer,Soort,Onderwerp,GestartOp,Verwijderd;$expand=Document($filter=Verwijderd eq false;$select=DocumentNummer,Soort)"
    rec = wijzigingen("Document", {"$filter": f"Verwijderd eq false and ({soort}) and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Onderwerp,Datum,ContentType", "$orderby": "Datum",
                             "$expand": f"Zaak($select=Nummer,Soort;$expand=ZaakActor($select=ActorNaam,Functie,Relatie),GerelateerdNaar({rel}),GerelateerdVanuit({rel}))"}, "Datum")
    altijd = (CONFIG.get("stukken") or {}).get("altijdMinisteries", {})
    uit, gezien = [], set()
    for d in rec:
        onderwerp = re.sub(r"\s+", " ", d.get("Onderwerp") or "").strip()
        eigen = [z for z in d.get("Zaak") or [] if z.get("Soort") == "Brief commissie"]
        if not eigen or not is_verzoek(onderwerp):
            continue
        actoren = [a for z in eigen for a in z.get("ZaakActor") or []]
        gericht = [a for a in actoren if a.get("Relatie") == "Gericht aan"]
        ministeries = [m for m in dict.fromkeys(ministerie_uit_functie(a.get("Functie")) for a in gericht) if m]
        sectoren = sect.met_ministeries(sect.op_trefwoord(sect.schoon(onderwerp)), ministeries, altijd)
        # een tweede brief bij dezelfde zaak is dezelfde rij
        zaak = eigen[0]["Nummer"]
        if not gericht or not sectoren or zaak in gezien:
            continue
        gezien.add(zaak)
        datum = (d.get("Datum") or "")[:10]
        uit.append({
            "id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": datum,
            "onderwerp": onderwerp, "zaak": zaak,
            "commissie": next((a["ActorNaam"] for a in actoren if a.get("Relatie") == "Voortouwcommissie"), None),
            "gerichtAan": list(dict.fromkeys(a["ActorNaam"] for a in gericht if a.get("ActorNaam"))), "ministeries": ministeries, "sectoren": sectoren,
            "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak}&did={d['DocumentNummer']}",
            "antwoorden": verzoek_antwoorden(eigen, datum),
        })
    return uit[::-1]


def _dossiers(filter_expr, top=60):
    return odata("Kamerstukdossier", {
        "$filter": f"Verwijderd eq false and {filter_expr}", "$select": "Nummer,Toevoeging,Titel",
        "$orderby": "Nummer desc", "$top": str(top)}, max_pages=1)


def _hoofdnaam(titel):
    """'Vaststelling van de begrotingsstaten van het Ministerie van Klimaat en Groene Groei (XXIII) voor het jaar 2027'
    -> 'Klimaat en Groene Groei'; ook fondsen ('het Klimaat- en Energiefonds')."""
    m = re.search(r"(?:begrotingsstaa?t(?:en)?|slotwet(?: van)?) (?:van )?(?:het |de )?(?:Ministerie van )?(.+?)(?: en het [A-Z][\w-]*fonds)?(?: \(| voor het jaar| \d{4}|$)", titel or "")
    naam = (m.group(1) if m else titel or "").strip()
    return naam[:1].upper() + naam[1:]


def begrotingsstukken():
    """Miljoenennota, begrotingen per hoofdstuk (twee jaren), Belastingplan, Voorjaars- en Najaarsnota en de jaarverslagen,
    met per Kamerstukdossier het hoofddocument (memorie van toelichting, nota of jaarverslag)."""
    hoofdstukken = CONFIG.get("begrotingen", {}).get("hoofdstukken", [])
    jaar = date.today().year
    gekozen = []  # (soort, jaar, dossier)
    # begrotingen: de twee nieuwste begrotingsjaren die er al zijn
    jaren = [j for j in (jaar + 1, jaar, jaar - 1) if _dossiers(f"startswith(Titel,'Vaststelling van de begrotingssta') and contains(Titel,'voor het jaar {j}')", 1)][:2]
    for j in jaren:
        rec = _dossiers(f"startswith(Titel,'Vaststelling van de begrotingssta') and contains(Titel,'voor het jaar {j}')")
        for d in rec:
            if d.get("Toevoeging") in hoofdstukken:
                gekozen.append(("begroting", j, d))
        if rec:  # Miljoenennota: zelfde nummer, zonder toevoeging
            gekozen += [("miljoenennota", j, d) for d in _dossiers(f"Nummer eq {rec[0]['Nummer']} and Toevoeging eq null", 1)]
    for soort, prefix in (("belastingplan", "contains(Titel,'(Belastingplan 20')"), ("voorjaarsnota", "startswith(Titel,'Voorjaarsnota')"),
                          ("najaarsnota", "startswith(Titel,'Najaarsnota')")):
        for d in _dossiers(prefix, 2):
            m = re.search(r"(20\d\d)", d.get("Titel") or "")
            gekozen.append((soort, int(m.group(1)) if m else None, d))
    for d in _dossiers("startswith(Titel,'Financieel Jaarverslag van het Rijk') or startswith(Titel,'Financieel jaarverslag van het Rijk')", 1):
        m = re.search(r"(20\d\d)", d.get("Titel") or "")
        j = int(m.group(1)) if m else None
        gekozen.append(("jaarverslag-rijk", j, d))
        for h in _dossiers(f"Nummer eq {d['Nummer']} and Toevoeging ne null"):
            if h.get("Toevoeging") in hoofdstukken:
                gekozen.append(("jaarverslag", j, h))

    # hoofddocumenten: één query per Kamerstuknummer (alle toevoegingen samen)
    docs = {}
    for n in sorted({d["Nummer"] for _, _, d in gekozen}):
        for doc in odata("Document", {
                "$filter": f"Verwijderd eq false and Kamerstukdossier/any(k: k/Nummer eq {n}) and Volgnummer le 3",
                "$select": "Id,DocumentNummer,Soort,Onderwerp,Datum,Volgnummer,ContentType",
                "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),Zaak($select=Nummer)"}, max_pages=3):
            for k in doc.get("Kamerstukdossier") or []:
                docs.setdefault((k.get("Nummer"), k.get("Toevoeging")), []).append(doc)

    def hoofddoc(lijst):
        for s in ("Memorie van toelichting", "Jaarverslag"):
            for d in sorted(lijst, key=lambda x: x.get("Volgnummer") or 9):
                if d.get("Soort") == s and not re.match(r"Bijlage", d.get("Onderwerp") or ""):
                    return d
        return next((d for d in sorted(lijst, key=lambda x: x.get("Volgnummer") or 9) if d.get("Soort") not in ("Koninklijke boodschap", "Voorstel van wet")), None)

    uit = []
    for soort, j, d in gekozen:
        lijst = docs.get((d["Nummer"], d.get("Toevoeging")), [])
        hd = hoofddoc(lijst)
        if not hd:
            continue  # dossier bestaat, maar het stuk is nog niet verschenen
        rk = next((x for x in lijst if x.get("Soort") == "Brief Algemene Rekenkamer"), None)
        uit.append({
            "soort": soort, "jaar": j, "hoofdstuk": d.get("Toevoeging"),
            "naam": _hoofdnaam(d.get("Titel")) if soort in ("begroting", "jaarverslag") else None,
            "nummer": d["Nummer"], "titel": (d.get("Titel") or "").strip(),
            "document": hd["DocumentNummer"], "documentSoort": hd.get("Soort"), "datum": (hd.get("Datum") or "")[:10] or None,
            # zaak, docId en bestand: voor de pagina op tweedekamer.nl (kamerstukken/detail?id=<zaak>&did=<D>) en de documentweergave
            "zaak": next((z.get("Nummer") for z in hd.get("Zaak") or [] if z.get("Nummer")), None),
            "docId": hd.get("Id"), "bestand": bestandssoort(hd.get("ContentType")),
            "rekenkamer": rk["DocumentNummer"] if rk else None,
        })
    return uit


def voeg_uitstel_toe(stuk_lijst, uitstel):
    """Uitstelberichten ({zaak: [...]}) bij de Kamervragen waar ze bij horen."""
    for x in stuk_lijst:
        if x["soort"] == "Schriftelijke vragen" and uitstel.get(x["zaak"]):
            x["uitstel"] = uitstel[x["zaak"]]
