"""Zaken uit de open data van de Kamer: wetsvoorstellen, moties en amendementen, welke we volgen en wat erbij hoort
(debatten, waar een motie is ingediend, Kamerstukken per wetsvoorstel). Draait in fetch_tk.py; zie agent_docs/pipeline/zaken.md."""
import re
from datetime import date, timedelta

import bron
import kamerstuk
import uitvoer
from activiteiten import act_status
from bron import bestandssoort, log, odata, tk_link, wijzigingen
from selectie import CONFIG, ministerie_uit_functie, regex

ZAAK_SOORTEN = ["Wetgeving", "Initiatiefwetgeving", "Motie", "Amendement"]

EXPAND_VOL = (
    "Document($filter=Verwijderd eq false;$select=Id,DocumentNummer,Soort,Datum,Volgnummer,ContentType),"
    "ZaakActor($filter=Verwijderd eq false),"
    "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
    "Besluit($filter=Verwijderd eq false;$expand=Stemming($filter=Verwijderd eq false),"
    "Agendapunt($select=Id;$expand=Activiteit($select=Datum,Soort,Onderwerp)))"
)
EXPAND_SIMPEL = (
    "Document($filter=Verwijderd eq false;$select=Id,DocumentNummer,Soort,Datum,Volgnummer,ContentType),"
    "ZaakActor($filter=Verwijderd eq false),"
    "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
    "Besluit($filter=Verwijderd eq false;$expand=Stemming($filter=Verwijderd eq false))"
)


def zaken(filter_expr):
    soort = " or ".join(f"Soort eq '{s}'" for s in ZAAK_SOORTEN)
    params = {"$filter": f"Verwijderd eq false and ({soort}) and ({filter_expr})", "$expand": EXPAND_VOL}
    return odata("Zaak", params, terugval={**params, "$expand": EXPAND_SIMPEL})


def zaken_op_id(ids, batch=15):  # meer geeft "node count limit" (HTTP 400)
    """Volledige zaken (met besluiten en stemmingen) voor een lijst Id's, in kleine porties."""
    ids = list(dict.fromkeys(ids))
    uit = []
    for i in range(0, len(ids), batch):
        deel = " or ".join(f"Id eq {x}" for x in ids[i:i + batch])
        params = {"$filter": f"Verwijderd eq false and ({deel})", "$expand": EXPAND_VOL}
        uit += odata("Zaak", params, terugval={**params, "$expand": EXPAND_SIMPEL})
    return uit


def uitslag(besluiten):
    """Leidt de uitkomst af uit de besluitteksten (laatste relevante besluit telt); besluiten zoals in zaken.json."""
    volgorde = []
    for b in besluiten:
        t = (b.get("tekst") or "").lower()
        for woord, label in [("aangenomen", "aangenomen"), ("verworpen", "verworpen"),
                             ("aangehouden", "aangehouden"), ("ingetrokken", "ingetrokken"),
                             ("vervallen", "vervallen")]:
            if t.startswith(woord) or f" {woord}" in t[:40]:
                volgorde.append((b.get("datum") or "", label))
                break
    if not volgorde:
        return "in behandeling"
    return sorted(volgorde)[-1][1]


def normaliseer_zaak(z, sector):
    besluiten = []
    for b in z.get("Besluit", []) or []:
        datum = None
        ap = b.get("Agendapunt") or {}
        act = ap.get("Activiteit") if isinstance(ap, dict) else None
        if isinstance(act, dict):
            datum = (act.get("Datum") or "")[:10] or None
        stemmen = []
        for s in b.get("Stemming", []) or []:
            if s.get("Vergissing"):
                continue
            stemmen.append({
                "fractie": s.get("ActorFractie") or s.get("ActorNaam"),
                "naam": s.get("ActorNaam"),
                "soort": s.get("Soort"),
                "zetels": s.get("FractieGrootte"),
            })
        besluiten.append({
            "soort": b.get("BesluitSoort"),
            "tekst": b.get("BesluitTekst"),
            "stemmingssoort": b.get("StemmingsSoort"),
            "datum": datum,
            "stemmen": stemmen,
        })
    # het document van de motie of het amendement zelf (D-nummer) voor de link naar tweedekamer.nl;
    # bij gewijzigde versies telt het nieuwste document
    soort = z.get("Soort") or ""
    docs = sorted((d for d in (z.get("Document") or []) if (d.get("Soort") or "").startswith(soort)),
                  key=lambda d: d.get("Datum") or "")
    dnr = docs[-1].get("DocumentNummer") if docs else None
    hoofd = docs[-1] if docs else {}
    pad = {"Motie": "moties", "Amendement": "amendementen"}.get(soort)
    link = (f"https://www.tweedekamer.nl/kamerstukken/{pad}/detail?id={z.get('Nummer')}&did={dnr}"
            if pad and dnr else None)
    stem_besluit = next((b for b in reversed(besluiten) if b["stemmen"]), None)
    telling = None
    if stem_besluit:
        # bij hoofdelijke stemmingen staat er één regel per Kamerlid: tel dan regels i.p.v. fractiegrootte
        hoofdelijk = "hoofdelijk" in (stem_besluit.get("stemmingssoort") or "").lower()
        w = (lambda s: 1) if hoofdelijk else (lambda s: s["zetels"] or 0)
        voor = sum(w(s) for s in stem_besluit["stemmen"] if s["soort"] == "Voor")
        tegen = sum(w(s) for s in stem_besluit["stemmen"] if s["soort"] == "Tegen")
        telling = {"voor": voor, "tegen": tegen, "datum": stem_besluit["datum"]}
    return {
        "id": z.get("Id"),
        "nummer": z.get("Nummer"),
        "soort": z.get("Soort"),
        "titel": z.get("Titel"),
        "onderwerp": z.get("Onderwerp"),
        "citeertitel": z.get("Citeertitel"),
        "gestartOp": (z.get("GestartOp") or "")[:10],
        "vergaderjaar": z.get("Vergaderjaar"),
        "afgedaan": z.get("Afgedaan"),
        "kabinetsappreciatie": z.get("Kabinetsappreciatie"),
        "behandelstatus": z.get("HuidigeBehandelstatus"),
        "dossiers": [
            {"nummer": k.get("Nummer"), "toevoeging": k.get("Toevoeging"), "titel": k.get("Titel")}
            for k in (z.get("Kamerstukdossier") or [])
        ],
        "indieners": [
            {"naam": a.get("ActorNaam"), "fractie": a.get("ActorFractie"), "relatie": a.get("Relatie")}
            for a in (z.get("ZaakActor") or [])
            if (a.get("Relatie") or "").lower() in ("indiener", "medeindiener", "eerste ondertekenaar", "mede ondertekenaar")
        ],
        # het ministerie van de bewindspersoon die indiende (wetsvoorstel "van KGG" in Net binnen); None bij Kamerleden
        "ministerie": next((m for m in (ministerie_uit_functie(a.get("Functie")) for a in (z.get("ZaakActor") or [])
                                         if (a.get("Relatie") or "").lower() == "indiener") if m), None),
        "besluiten": besluiten,
        "uitslag": uitslag(besluiten),
        "stemtelling": telling,
        "sectoren": [sector],
        "document": dnr,
        # voor de tekst en de documentweergave op de site (gegevensmagazijn: Document/<docId>/resource)
        "docId": hoofd.get("Id"),
        "bestand": bestandssoort(hoofd.get("ContentType")),
        "volgnummer": hoofd.get("Volgnummer") if hoofd.get("Volgnummer") not in (None, -1) else None,
        "tkLink": link,
        "link": f"https://berthub.eu/tkconv/zaak.html?nummer={z.get('Nummer')}",
    }


def met_sector(alle, item, code, sleutel="id"):
    """Zet item in alle; stond het er al (via een andere sector, dossier of zoekterm), dan krijgt het bestaande item de sector erbij."""
    bestaand = alle.get(item[sleutel])
    if bestaand:
        bestaand["sectoren"] = sorted(set(bestaand["sectoren"]) | {code})
    else:
        alle[item[sleutel]] = item


LICHT_SELECT = "Id,Nummer,Soort,Titel,Citeertitel,Onderwerp,GestartOp"


def wetsvoorstellen(alle_zaken, sect):
    """Wetsvoorstellen vanaf wetgeving.startdatum (config) die over milieubeleid gaan:
    Kamerstuk in de config of in wetgeving.insluiten, voortouw bij een commissie uit wetgeving.altijdVoortouw,
    of een trefwoord van een sector in de (citeer)titel; nooit de Kamerstukken in wetgeving.uitsluiten.
    Geeft de Kamerstuknummers van alle gevolgde wetsvoorstellen terug."""
    cfg = CONFIG.get("wetgeving") or {}
    start = cfg.get("startdatum", CONFIG["startdatum"])
    uit = {str(x) for x in cfg.get("uitsluiten", [])}
    insluiten = {str(x["nummer"]): x.get("sector") for x in cfg.get("insluiten", [])}
    altijd = cfg.get("altijdVoortouw", {})
    # woorden die bij wetsvoorstellen niet als trefwoord tellen (bv. Bonaire: anders elke BES-wet)
    niet = regex(cfg.get("nietAlsTrefwoord", []))
    ruw = odata("Zaak", {
        "$filter": f"Verwijderd eq false and (Soort eq 'Wetgeving' or Soort eq 'Initiatiefwetgeving') and GestartOp ge {start}T00:00:00Z",
        "$select": LICHT_SELECT,
        "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),ZaakActor($filter=Relatie eq 'Voortouwcommissie';$select=ActorAfkorting)",
    }, max_pages=100)
    gekozen = {z["Id"]: sec for z in ruw if (sec := kies_wet(z, sect, uit, insluiten, altijd, niet))}
    # uitgesloten Kamerstukken ook weghalen als ze via een vast dossier of zoekterm binnenkwamen
    for nz in list(alle_zaken.values()):
        if kamerstuk.is_wet(nz["soort"]) and {str(d["nummer"]) for d in nz["dossiers"]} & uit:
            del alle_zaken[nz["id"]]
    nieuw = [i for i in gekozen if i not in alle_zaken]
    voeg_gekozen_toe(alle_zaken, {i: gekozen[i] for i in nieuw})
    wet_dossiers = {str(d["nummer"]) for nz in alle_zaken.values() if kamerstuk.is_wet(nz["soort"]) for d in nz["dossiers"]}
    log(f"== wetsvoorstellen: {len(gekozen)} vanaf {start} ({len(nieuw)} nieuw), {len(wet_dossiers)} Kamerstukken")
    return wet_dossiers


def kies_wet(z, sect, uit, insluiten, altijd, niet):
    """Sectoren van een wetsvoorstel (OData-Zaak), of [] als de checker het niet volgt (zie wetsvoorstellen)."""
    nrs = {str(k.get("Nummer")) for k in z.get("Kamerstukdossier") or []}
    if nrs & uit:
        return []
    voortouw = {a.get("ActorAfkorting") for a in z.get("ZaakActor") or []}
    sectoren = sect.op_dossier(nrs)
    sectoren += [insluiten[n] for n in nrs if insluiten.get(n)]
    sectoren += [altijd[v] for v in voortouw if v in altijd]
    if not sectoren:
        titel = f"{z.get('Titel') or ''} {z.get('Citeertitel') or ''}"
        sectoren = sect.op_trefwoord(niet.sub("", titel) if niet else titel)
    return list(dict.fromkeys(sectoren))


def voeg_gekozen_toe(alle_zaken, gekozen):
    """Haalt de gekozen zaken ({Id: sectoren}) volledig op en zet ze met hun sectoren in alle_zaken."""
    for z in zaken_op_id(list(gekozen)):
        nz = normaliseer_zaak(z, gekozen[z["Id"]][0])
        nz["sectoren"] = sorted(gekozen[z["Id"]])
        alle_zaken[nz["id"]] = nz


def breed_zoeken(alle_zaken, sect, wet_dossiers, start, act_sectoren=None):
    """Alle moties en amendementen vanaf de startdatum: binnen als het onderwerp een trefwoord van een sector heeft,
    als ze bij een gevolgd wetsvoorstel horen (amendementen en moties bij de behandeling), of als ze zijn ingediend
    tijdens een gevolgde activiteit (act_sectoren: activiteit-Id -> sectoren), bv. moties bij een wetgevingsoverleg
    over stikstof waarvan het onderwerp zelf geen trefwoord heeft."""
    act_sectoren = act_sectoren or {}
    uit = {str(x) for x in (CONFIG.get("wetgeving") or {}).get("uitsluiten", [])}
    ruw = wijzigingen("Zaak", {
        "$filter": f"Verwijderd eq false and (Soort eq 'Motie' or Soort eq 'Amendement') and GestartOp ge {start}T00:00:00Z",
        "$select": LICHT_SELECT,
        "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),"
                   "Agendapunt($filter=Verwijderd eq false;$select=Id;$expand=Activiteit($select=Id))",
    }, "GestartOp")
    via_act = 0
    bekend = set(alle_zaken)
    gekozen = {}
    for z in ruw:
        if z["Id"] in bekend:
            continue
        nrs = {str(k.get("Nummer")) for k in z.get("Kamerstukdossier") or []}
        if nrs & uit:
            continue
        sectoren = sect.op_trefwoord(sect.schoon(z.get("Onderwerp")))
        if not sectoren and nrs & wet_dossiers:
            # sector van het wetsvoorstel
            wet = next((nz for nz in alle_zaken.values() if kamerstuk.is_wet(nz["soort"])
                        and {str(d["nummer"]) for d in nz["dossiers"]} & nrs), None)
            sectoren = list(wet["sectoren"]) if wet else []
        if not sectoren:
            # ingediend tijdens een gevolgde vergadering
            for ap in z.get("Agendapunt") or []:
                sectoren += [c for c in act_sectoren.get((ap.get("Activiteit") or {}).get("Id"), []) if c not in sectoren]
            via_act += bool(sectoren)
        if sectoren:
            gekozen[z["Id"]] = sectoren
    voeg_gekozen_toe(alle_zaken, gekozen)
    log(f"== moties en amendementen: {len(ruw)} bekeken, {len(gekozen)} erbij ({via_act} via een gevolgde vergadering)")


_VERVANGT = re.compile(r"ter vervanging van (?:\w+ )?nr\.? ?(\d+)", re.I)
# "(t.v.v. 37020-XIV-83)" in het onderwerp van een gewijzigde motie: dossier, toevoeging (kan ontbreken) en volgnummer van het origineel
TVV = re.compile(r"t\.v\.v\.\s*(\d+)-(?:([A-Za-z0-9]+)-)?(\d+)")


def markeer_vervangen(zaken_lijst):
    """Een amendement 'ter vervanging van nr. 13' vervangt nr. 13 in hetzelfde Kamerstuk, met toevoeging (alle begrotingen zijn 37020);
    een motie '(t.v.v. 37020-XIV-83)' noemt het hele nummer. Het nieuwe krijgt `vervangt` (zaaknummer van het oude; de enige plek met deze
    regel, de site leest het veld); het oude dat nog open of aangehouden is krijgt 'vervangen': daar komt geen stemming meer over.
    Geeft het aantal vervangen moties en amendementen terug."""
    per_nr = {(z["soort"], kamerstuk.label(d, z.get("volgnummer"))): z for z in zaken_lijst if z["soort"] in ("Motie", "Amendement") for d in z["dossiers"]}
    n = 0
    for z in zaken_lijst:
        regel = {"Motie": TVV, "Amendement": _VERVANGT}.get(z["soort"])
        m = regel and regel.search(z.get("onderwerp") or "")
        if not m:
            continue
        nrs = ["-".join(filter(None, m.groups()))] if z["soort"] == "Motie" else [kamerstuk.label(d, m[1]) for d in z["dossiers"]]
        oud = next((o for nr in nrs if (o := per_nr.get((z["soort"], nr))) and o is not z), None)
        if not oud:
            continue
        z["vervangt"] = oud["nummer"]
        if oud["uitslag"] in ("in behandeling", "aangehouden"):
            oud["uitslag"] = "vervangen"
            n += 1
    return n


def wet_debatten(zaken_lijst, batch=5):
    """Plenaire debatten, wetgevings- en notaoverleggen per wetsvoorstel (alle datums en commissies) in z['debatten'],
    voor de fase op Wetgeving: activiteiten.json heeft alleen de huidige Kamerperiode en de gevolgde commissies."""
    wetten = [z for z in zaken_lijst if kamerstuk.is_wet(z["soort"])]
    for i in range(0, len(wetten), batch):
        deel = wetten[i:i + batch]
        ids = " or ".join(f"z/Id eq {z['id']}" for z in deel)
        rec = odata("Activiteit", {
            "$filter": f"Verwijderd eq false and Agendapunt/any(a: a/Zaak/any(z: {ids}))",
            "$select": "Nummer,Soort,Onderwerp,Datum,Status",
            "$expand": f"Agendapunt($select=Id;$expand=Zaak($select=Id;$filter={ids.replace('z/', '')}))"}, max_pages=5)
        for z in deel:
            z["debatten"] = sorted(({
                "Nummer": a["Nummer"], "Soort": a["Soort"], "Datum": a["Datum"], "Status": act_status(a),
                "tkLink": tk_link(a["Nummer"], a["Soort"].startswith("Plenair")),
            } for a in rec if a.get("Datum") and act_status(a) not in ("Geannuleerd", "Verplaatst")
                and re.match(r"Plenair debat|Wetgevingsoverleg|Notaoverleg", a.get("Soort") or "")
                and any(zz.get("Id") == z["id"] for ap in a.get("Agendapunt") or [] for zz in ap.get("Zaak") or [])),
                key=lambda a: a["Datum"])


def kies_ingediend_bij(agendapunten):
    """Bij welk debat een motie is ingediend, zoals de Kamer het zelf koppelt: alleen agendapunten "Moties ingediend ..."
    (niet "Opnieuw aanhouden moties" bij de Regeling van werkzaamheden). De vroegste activiteit die geen Stemmingen is, in
    de vorm van een activiteit (Nummer, Soort, Onderwerp, Datum, tkLink). Is er alleen een agendapunt bij de Stemmingen
    (een gewijzigde motie), dan de tekst daarvan ("Moties ingediend bij het tweeminutendebat ..."). Anders None."""
    punten = sorted((ap for ap in agendapunten if ap.get("Activiteit") and (ap.get("Onderwerp") or "").startswith("Moties ingediend")),
                    key=lambda ap: ap["Activiteit"].get("Datum") or "")
    for ap in punten:
        a = ap["Activiteit"]
        if a.get("Soort") != "Stemmingen":
            return {"Nummer": a.get("Nummer"), "Soort": a.get("Soort"), "Onderwerp": (a.get("Onderwerp") or "").strip(),
                    "Datum": a.get("Datum"), "tkLink": tk_link(a.get("Nummer"), (a.get("Soort") or "").startswith("Plenair"))}
    return {"tekst": punten[0]["Onderwerp"].strip()} if punten else None


def ingediend_bij(zaken_lijst, batch=15):
    """z['ingediendBij'] voor moties (kies_ingediend_bij; een amendement heeft zo'n agendapunt niet). Wat de vorige run al had
    blijft staan, behalve zaken van de laatste 14 dagen (zonder koppeling: 90 dagen): de Kamer koppelt soms pas later.
    Zo zijn het na de eerste keer een paar verzoeken per run."""
    oud = {z["id"]: z["ingediendBij"] for z in uitvoer.vorige("zaken.json") if "ingediendBij" in z}
    grens = (date.today() - timedelta(days=14)).isoformat()
    grens_leeg = (date.today() - timedelta(days=90)).isoformat()  # zonder koppeling: nog drie maanden blijven vragen
    todo = []
    for z in zaken_lijst:
        if z["soort"] != "Motie":
            continue
        if z["id"] in oud:
            z["ingediendBij"] = oud[z["id"]]
        dag = z["gestartOp"] or ""
        if z["id"] not in oud or dag >= grens or (oud[z["id"]] is None and dag >= grens_leeg):
            todo.append(z)
    for i in range(0, len(todo), batch):
        deel = todo[i:i + batch]
        ids = " or ".join(f"Id eq {z['id']}" for z in deel)
        rec = {r["Id"]: r for r in odata("Zaak", {
            "$filter": f"Verwijderd eq false and ({ids})", "$select": "Id",
            "$expand": "Agendapunt($filter=Verwijderd eq false;$select=Onderwerp;$expand=Activiteit($select=Nummer,Soort,Onderwerp,Datum))"})}
        for z in deel:
            z["ingediendBij"] = kies_ingediend_bij((rec.get(z["id"]) or {}).get("Agendapunt") or [])
    origineel_debat(zaken_lijst)
    log(f"== ingediend bij: {len(todo)} opgehaald, {sum(1 for z in zaken_lijst if z.get('ingediendBij'))} moties met een debat")


def kies_vervolg(brieven, gestemd):
    """De Kamerbrieven bij een aangenomen motie die na de dag van de stemming kwamen, oudste eerst. Een appreciatie is het oordeel over
    de motie en telt niet. brieven: de zaken waarmee de Kamer de motie verbindt (GerelateerdVanuit)."""
    uit = []
    for b in brieven:
        d = next(iter(sorted(b.get("Document") or [], key=lambda x: x.get("Soort") != "Brief regering")), {})
        dag, titel = (d.get("Datum") or b.get("GestartOp") or "")[:10], " ".join((b.get("Onderwerp") or "").split())
        if dag > gestemd and d.get("DocumentNummer") and "appreciatie" not in titel.lower():
            uit.append({"id": d["DocumentNummer"], "datum": dag, "titel": titel,
                        "link": f"https://www.tweedekamer.nl/kamerstukken/brieven_regering/detail?id={b['Nummer']}&did={d['DocumentNummer']}"})
    return sorted(uit, key=lambda x: (x["datum"], x["id"]))


def vervolg(zaken_lijst, batch=15):  # meer geeft HTTP 400
    """z['vervolg'] voor aangenomen moties: de Kamerbrieven van na de stemming (kies_vervolg). Elke dag opnieuw (een brief kan altijd nog komen);
    de andere runs van die dag alleen voor moties die er nog geen hebben gevraagd."""
    if not bron.VOLLEDIG:
        uitvoer.vul_veld(zaken_lijst, "zaken.json", "id", "vervolg")
    todo = [z for z in zaken_lijst if z["soort"] == "Motie" and z["uitslag"] == "aangenomen" and (z["stemtelling"] or {}).get("datum")
            and (bron.VOLLEDIG or "vervolg" not in z)]
    for i in range(0, len(todo), batch):
        deel = todo[i:i + batch]
        ids = " or ".join(f"Id eq {z['id']}" for z in deel)
        rec = {r["Id"]: r["GerelateerdVanuit"] for r in odata("Zaak", {
            "$filter": f"Verwijderd eq false and ({ids})", "$select": "Id",
            "$expand": "GerelateerdVanuit($filter=Verwijderd eq false and Soort eq 'Brief regering';$select=Nummer,Onderwerp,GestartOp;"
                       "$expand=Document($filter=Verwijderd eq false;$select=DocumentNummer,Datum,Soort))"})}
        for z in deel:
            if z["id"] in rec:
                z["vervolg"] = kies_vervolg(rec[z["id"]], z["stemtelling"]["datum"])
    log(f"== vervolg: {sum(1 for z in todo if z.get('vervolg'))} van {len(todo)} aangenomen moties met een Kamerbrief na de stemming")


def origineel_debat(zaken_lijst):
    """Een gewijzigde motie heeft alleen een agendapunt bij de Stemmingen ({tekst}); het debat is dat van de motie die ze vervangt
    (t.v.v. in het onderwerp). Eerst onze eigen zaken, anders die motie bij de Kamer opvragen. Lukt het niet, dan blijft de tekst."""
    eigen = {(d["nummer"], d.get("toevoeging"), z.get("volgnummer")): z for z in zaken_lijst for d in z.get("dossiers") or []}
    for z in zaken_lijst:
        m = TVV.search(z.get("onderwerp") or "")
        if not m or "tekst" not in (z.get("ingediendBij") or {}):
            continue
        nr, toev, vnr = int(m[1]), m[2], int(m[3])
        b = (eigen.get((nr, toev, vnr)) or {}).get("ingediendBij")
        if not (b or {}).get("Nummer"):
            dos = f"k/Nummer eq {nr} and " + (f"k/Toevoeging eq '{toev}'" if toev else "k/Toevoeging eq null")
            b = next((kies_ingediend_bij(zk.get("Agendapunt") or []) for d in odata("Document", {
                "$filter": f"Verwijderd eq false and Volgnummer eq {vnr} and Kamerstukdossier/any(k: {dos})", "$select": "Id",
                "$expand": "Zaak($select=Id;$expand=Agendapunt($filter=Verwijderd eq false;$select=Onderwerp;$expand=Activiteit($select=Nummer,Soort,Onderwerp,Datum)))"})
                for zk in d.get("Zaak") or []), None)
        if (b or {}).get("Nummer"):
            z["ingediendBij"] = b


def wetstukken(nummers, batch=10):
    """Kamerstukken per wetsvoorstel ({Kamerstuknummer: [stukken op volgnummer]}): wetsvoorstel, memorie van toelichting,
    advies Raad van State, verslag, nota's, brieven. Moties en amendementen niet: die staan als zaak in zaken.json."""
    nummers = sorted(nummers)
    uit = {}
    for i in range(0, len(nummers), batch):
        deel = " or ".join(f"Kamerstukdossier/any(k: k/Nummer eq {n})" for n in nummers[i:i + batch])
        for d in odata("Document", {
                "$filter": f"Verwijderd eq false and ({deel})",
                "$select": "Id,DocumentNummer,Soort,Onderwerp,Datum,Volgnummer,ContentType",
                "$expand": "Kamerstukdossier($select=Nummer),Zaak($select=Nummer,Soort)"}, max_pages=20):
            if re.match(r"Motie|Amendement", d.get("Soort") or "") or d.get("Volgnummer") in (None, -1):
                continue
            zaken_ = d.get("Zaak") or []
            zaak = next((z for z in zaken_ if kamerstuk.is_wet(z.get("Soort"))), zaken_[0] if zaken_ else {})
            for k in d.get("Kamerstukdossier") or []:
                if str(k.get("Nummer")) not in nummers:
                    continue
                uit.setdefault(str(k["Nummer"]), []).append({
                    "volgnummer": d["Volgnummer"], "soort": d.get("Soort"),
                    "titel": re.sub(r"\s+", " ", d.get("Onderwerp") or d.get("Soort") or "").strip(),
                    "datum": (d.get("Datum") or "")[:10] or None, "document": d.get("DocumentNummer"),
                    "docId": d.get("Id"), "bestand": bestandssoort(d.get("ContentType")),
                    "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak.get('Nummer', '')}&did={d.get('DocumentNummer')}",
                })
    return {n: sorted(v, key=lambda x: x["volgnummer"]) for n, v in sorted(uit.items())}
