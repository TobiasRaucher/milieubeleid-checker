"""Losse documentsoorten bij de Kamerdata (agent_docs/pipeline/documenten.md): position papers, verslagen, initiatiefnota's, AMvB's, petities en
de dinsdagen in de plenaire zaal. Elke functie haalt één soort op en geeft een lijst; fetch_tk.py schrijft die naar data/tk/."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import bron
import kamerstuk
from bron import bestandssoort, log, noot_tekst, odata, tk_link
from eerstekamer import sru
from selectie import CONFIG, Sectoren


MAANDEN_NL = "januari februari maart april mei juni juli augustus september oktober november december".split()
_PP = re.compile(r"^Position paper (?:van )?(?P<org>.+?) (?:t\.?b\.?v\.?|ten behoeve van|voor) (?:het |de )?(?P<rest>.+)$", re.I)
_PP_DATUM = re.compile(r"(\d{1,2}) (" + "|".join(MAANDEN_NL) + r") (\d{4})", re.I)
_PP_SOORTEN = ("Rondetafelgesprek", "Hoorzitting", "Technische briefing", "Gesprek")


def datum_uit_tekst(tekst):
    """Eerste Nederlandse datum in een tekst ("d.d. 11 maart 2026") als "2026-03-11"; anders None."""
    d = _PP_DATUM.search(tekst or "")
    return f"{d.group(3)}-{MAANDEN_NL.index(d.group(2).lower()) + 1:02d}-{int(d.group(1)):02d}" if d else None


def per_dag_van(act_lijst, soorten):
    """Activiteiten van de gegeven soorten (met datum) per dag: {"2026-03-11": [activiteit, ...]}."""
    per_dag = {}
    for a in act_lijst:
        if a.get("Soort") in soorten and a.get("Datum"):
            per_dag.setdefault(a["Datum"][:10], []).append(a)
    return per_dag


def kies_activiteit(kandidaten, tekst, stop=(), nul_ok=False, stop_ook_act=False):
    """De activiteit met de meeste woorden (4+ letters, zonder stopwoorden `stop`) gemeen met de tekst; de eerste bij gelijke stand.
    Minstens twee woorden gemeen (of alle, bij een onderwerp van minder woorden); nul gemeen telt alleen met `nul_ok`.
    `stop_ook_act`: de stopwoorden gaan ook uit het onderwerp van de activiteit. Niets passends: None."""
    wd = lambda t, stoppen: set(re.findall(r"\w{4,}", (t or "").lower())) - (set(stop) if stoppen else set())
    woorden = wd(tekst, True)
    score = [(len(woorden & wd(a.get("Onderwerp"), stop_ook_act)), len(wd(a.get("Onderwerp"), stop_ook_act)), a) for a in kandidaten]
    top = max((n for n, _, _ in score), default=0)
    return next((a for n, k, a in score if n == top and n >= min(2, k) and (n or nul_ok)), None)


def pp_koppel(onderwerp, per_dag):
    """Organisatie en gesprek bij een position paper uit de titel ("Position paper HTM t.b.v. rondetafelgesprek X d.d. 11 maart 2026").
    Het gesprek: een gevolgde activiteit op die dag (rondetafelgesprek, hoorzitting, briefing) met de meeste woorden gemeen; anders None."""
    m = _PP.match(onderwerp)
    dag = datum_uit_tekst(onderwerp)
    if not m or not dag:
        return None, None
    rest = m.group("rest").lower()
    soort = next((sl for w, sl in (("rondetafel", "Rondetafelgesprek"), ("hoorzitting", "Hoorzitting"), ("briefing", "Technische briefing"), ("gesprek", "Gesprek")) if w in rest), None)
    # zelfde soort gesprek, en minstens twee woorden van het onderwerp gemeen (of alle, bij een onderwerp van één woord)
    kand = [a for a in per_dag.get(dag, []) if a.get("Soort") == soort]
    return m.group("org").strip(), kies_activiteit(kand, rest, ("rondetafelgesprek", "hoorzitting", "technische", "briefing", "gesprek", "over", "inzake"))


def pp_afzender(naam):
    """Organisatie en persoon uit de afzender van een position paper: "J. Jansen (TNO)" en "J. Jansen, TNO" worden TNO met J. Jansen;
    een naam met voorletters zonder organisatie is een persoon ("L. de Kroon"); anders is het een organisatie ("FNV Spoor")."""
    m = re.match(r"^(?:dhr\.?|mevr\.?|prof\.?|dr\.?|ir\.?|\s)*(.+?)\s*(?:\((.+)\)|,\s*(.+))$", naam)
    if m and (m.group(2) or m.group(3)):
        return (m.group(2) or m.group(3)).strip(), m.group(1).strip()
    return (None, naam) if re.match(r"^(?:[A-Z]\.\s?)+\s*\S", naam) else (naam, None)


def position_papers(start, act_lijst):
    """Position papers bij de rondetafelgesprekken, hoorzittingen en briefings die de checker volgt (sinds 12 dec 2026)."""
    per_dag = per_dag_van(act_lijst, _PP_SOORTEN)
    rec = odata("Document", {"$filter": f"Verwijderd eq false and Soort eq 'Position paper' and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Onderwerp,Datum,ContentType", "$orderby": "Datum desc,Id",
                             "$expand": "Zaak($select=Nummer)"}, max_pages=40)
    uit, los = [], 0
    for d in rec:
        onderwerp = re.sub(r"\s+", " ", d.get("Onderwerp") or "").strip()
        org, act = pp_koppel(onderwerp, per_dag)
        if not act:
            los += 1
            continue
        zaak = next((z.get("Nummer") for z in d.get("Zaak") or []), None)
        organisatie, persoon = pp_afzender(org)
        uit.append({"id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": (d.get("Datum") or "")[:10],
                    "organisatie": organisatie, "persoon": persoon, "onderwerp": onderwerp, "zaak": zaak, "activiteit": act["Nummer"],
                    "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak}&did={d['DocumentNummer']}" if zaak else None})
    log(f"== {len(uit)} position papers bij gevolgde gesprekken ({los} bij andere)")
    return uit


_VERSLAG_SOORTEN = {"commissiedebat": "Commissiedebat", "wetgevingsoverleg": "Wetgevingsoverleg", "notaoverleg": "Notaoverleg"}
_VERSLAG = re.compile(r"^Verslag van een (commissiedebat|wetgevingsoverleg|notaoverleg), gehouden op (.+?)(?:, over (?P<over>.+))?$", re.I)


def verslag_koppel(onderwerp, per_dag):
    """Dag en activiteit bij een verslag ("Verslag van een commissiedebat, gehouden op 27 november 2025, over X (herdruk)").
    De activiteit: dezelfde dag en soort; zijn het er meer, dan die met de meeste woorden van het onderwerp gemeen (minstens twee); anders None."""
    m = _VERSLAG.match(onderwerp)
    dag = datum_uit_tekst(onderwerp)
    if not m or not dag:
        return None, None
    soort = _VERSLAG_SOORTEN[m.group(1).lower()]
    kand = [a for a in per_dag.get(dag, []) if a.get("Soort") == soort]
    # één kandidaat op die dag en soort volstaat, ook zonder woorden gemeen
    return dag, kand[0] if len(kand) == 1 else kies_activiteit(kand, m.group("over"), ("herdruk",), nul_ok=True, stop_ook_act=True)


def verslagen(start, act_lijst):
    """Officiële verslagen van gevolgde commissiedebatten, wetgevingsoverleggen en notaoverleggen (sinds 12 dec 2026).
    Een herdruk vervangt het eerdere verslag van dezelfde activiteit."""
    per_dag = per_dag_van(act_lijst, _VERSLAG_SOORTEN.values())
    soorten = " or ".join(f"Soort eq 'Verslag van een {s}'" for s in _VERSLAG_SOORTEN)
    rec = odata("Document", {"$filter": f"Verwijderd eq false and ({soorten}) and Datum ge {start}T00:00:00Z",
                             "$select": "Id,DocumentNummer,Onderwerp,Datum,ContentType", "$orderby": "Datum desc,Id",
                             "$expand": "Zaak($select=Nummer)"}, max_pages=20)
    uit, gezien, los = [], set(), 0
    for d in rec:
        onderwerp = re.sub(r"\s+", " ", d.get("Onderwerp") or "").strip()
        dag, act = verslag_koppel(onderwerp, per_dag)
        if not act:
            los += 1
            continue
        if act["Nummer"] in gezien:  # nieuwste eerst: een herdruk gaat voor
            continue
        gezien.add(act["Nummer"])
        zaak = next((z.get("Nummer") for z in d.get("Zaak") or []), None)
        uit.append({"id": d["DocumentNummer"], "docId": d["Id"], "bestand": bestandssoort(d.get("ContentType")), "datum": (d.get("Datum") or "")[:10],
                    "gehouden": dag, "onderwerp": onderwerp, "zaak": zaak, "activiteit": act["Nummer"],
                    "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={zaak}&did={d['DocumentNummer']}" if zaak else None})
    log(f"== {len(uit)} verslagen bij gevolgde debatten en overleggen ({los} bij andere)")
    return uit


def initiatiefnotas(start, act_lijst):
    """Initiatiefnota's van Kamerleden (zaken van de soort Initiatiefnota) met een sector, met indieners, hoofddocument en
    de vergaderingen waar een stuk bij de zaak op de agenda staat (notaoverleg; sinds 12 dec 2026). Selectie als bij stukken."""
    sect = Sectoren(CONFIG, stukken=True)
    rec = odata("Zaak", {"$filter": f"Verwijderd eq false and Soort eq 'Initiatiefnota' and GestartOp ge {start}T00:00:00Z",
                         "$select": "Id,Nummer,Soort,Onderwerp,GestartOp", "$orderby": "GestartOp desc",
                         "$expand": "ZaakActor($filter=Verwijderd eq false;$select=ActorNaam,ActorFractie,Relatie),"
                                    "Kamerstukdossier($select=Nummer,Toevoeging,Titel),"
                                    "Document($filter=Verwijderd eq false;$select=Id,DocumentNummer,Soort,Onderwerp,Datum,ContentType)"},
               max_pages=20)
    per_zaak = {}
    for a in act_lijst:
        for ap in a.get("agendapunten") or []:
            for st in ap.get("stukken") or []:
                if st.get("zaak"):
                    per_zaak.setdefault(st["zaak"], {})[a["Nummer"]] = a.get("Datum") or ""
    uit = []
    for z in rec:
        onderwerp = re.sub(r"\s+", " ", z.get("Onderwerp") or "").strip()
        dossiers = [{"nummer": k.get("Nummer"), "toevoeging": k.get("Toevoeging"), "titel": k.get("Titel")} for k in z.get("Kamerstukdossier") or []]
        sectoren = sect.voor(kamerstuk.sleutels(dossiers), sect.schoon(onderwerp))
        if not sectoren:
            continue
        indieners = [{"naam": a["ActorNaam"], "fractie": a.get("ActorFractie")}
                     for r in ("Indiener", "Medeindiener") for a in z.get("ZaakActor") or []
                     if a.get("Relatie") == r and a.get("ActorNaam")]
        doc = next((d for d in z.get("Document") or [] if "initiatiefnota" in (d.get("Soort") or "").lower()), None)
        uit.append({
            "id": z["Nummer"], "datum": (z.get("GestartOp") or "")[:10], "onderwerp": onderwerp, "indieners": indieners,
            "kamerstuk": kamerstuk.label(dossiers[0]) if dossiers else None, "dossiers": dossiers, "sectoren": sectoren,
            "document": {"id": doc["DocumentNummer"], "docId": doc["Id"], "bestand": bestandssoort(doc.get("ContentType")), "datum": (doc.get("Datum") or "")[:10]} if doc else None,
            "activiteiten": [n for n, _ in sorted(per_zaak.get(z["Nummer"], {}).items(), key=lambda t: t[1])],
            "link": f"https://www.tweedekamer.nl/kamerstukken/detail?id={z['Nummer']}" + (f"&did={doc['DocumentNummer']}" if doc else ""),
        })
    log(f"== {len(uit)} initiatiefnota's over milieu (van {len(rec)})")
    return uit


_AMVB = re.compile(r"^Besluit van \d{1,2} \w+ \d{4},?\s*(?:houdende |tot )?", re.I)
_AMVB_BESLUIT = re.compile(r"wijziging van (?:het |de )?((?:Besluit|Omgevingsbesluit)\b.*?)(?= en (?:van )?(?:het |de )?(?:Besluit|Omgevingsbesluit)| in verband| vanwege| ter | inzake|,|\(|\[|$)", re.I)


def amvb_delen(titel):
    """Onderwerp en gewijzigd besluit uit de titel van een AMvB in het Staatsblad: "Besluit van 17 november 2026 tot wijziging van het
    Besluit X in verband met Y [KetenID ...]" geeft ("wijziging van het Besluit X in verband met Y", "Besluit X")."""
    onderwerp = _AMVB.sub("", re.sub(r"\s*\[KetenID [^\]]*\]\s*$", "", titel)).strip()
    m = _AMVB_BESLUIT.search(onderwerp)
    return onderwerp, m[1].strip() if m else None


def amvbs(start, sect):
    """AMvB's (Staatsblad, titel begint met "Besluit van") vanaf de startdatum met een trefwoord van een sector in de titel
    (sinds 12 dec 2026). Wetten ("Wet van"), koninklijke besluiten en andere rubrieken tellen niet."""
    uit = []
    for r in sru(f"w.publicatienaam==Staatsblad AND dt.date>={start}"):
        if not r["titel"].startswith("Besluit van"):
            continue
        sectoren = sect.op_trefwoord(sect.schoon(r["titel"]))
        if sectoren:
            onderwerp, besluit = amvb_delen(r["titel"])
            uit.append({"id": r["id"], "datum": r["datum"], "titel": r["titel"], "onderwerp": onderwerp, "besluit": besluit,
                        "sectoren": sectoren, "link": r["url"] or None})
    log(f"== {len(uit)} AMvB's over milieu")
    return sorted(uit, key=lambda x: x["datum"] or "", reverse=True)


_PETITIE_CITAAT = re.compile(r"^[\"'\u2018\u201c](.+?)[\"'\u2019\u201d]\s*(?:(?:namens (?:de |het )?|door )(.+))?$")


def petitie_delen(onderwerp):
    """Titel en organisatie uit het onderwerp van een petitie-aanbieding: "Petitie WISE inzake X" (WISE, X), "Petitie 'X' door Y met Z" (Y, X),
    "Petitie 'X' namens de Y", "Petitie over X door Y". Zonder organisatie in de tekst (of "door een alliantie van ...") is die None."""
    t = re.sub(r"^Petitie\s+", "", re.sub(r"\s+", " ", onderwerp).strip(), flags=re.I)
    if m := _PETITIE_CITAAT.match(t):
        titel, org = m[1], m[2]
    elif m := re.match(r"^over (.+?) (?:door|namens (?:de |het )?)(.+)$", t, re.I):
        titel, org = m[1], m[2]
    elif m := re.match(r"^(.+?) inzake (.+)$", t, re.I):
        org, titel = m[1], m[2]
    else:
        titel, org = re.sub(r"^over ", "", t), None
    org = re.sub(r" met .*$", "", org or "").strip()
    return titel.strip(), None if not org or org.lower().startswith("een ") else org


def petities(start):
    """Petitie-aanbiedingen (activiteiten van soort Petitie) vanaf de startdatum met een trefwoord van een sector in het onderwerp of
    een gevolgde commissie als voortouw (sinds 12 dec 2026)."""
    sect = Sectoren(CONFIG)
    niet = set((CONFIG.get("petities") or {}).get("nietOpCommissie", []))
    rec = odata("Activiteit", {"$filter": f"Verwijderd eq false and Soort eq 'Petitie' and Datum ge {start}T00:00:00Z",
                               "$select": "Nummer,Onderwerp,Datum,Status,Voortouwnaam,Voortouwafkorting", "$orderby": "Datum desc"}, max_pages=20)
    uit = []
    for a in rec:
        onderwerp = re.sub(r"\s+", " ", a.get("Onderwerp") or "").strip()
        # commissies die er alleen voor enkele vergaderingen in staan (BZK, DEF) tellen hier niet: niet al hun petities (15 dec 2026)
        if not (sect.op_trefwoord(sect.schoon(onderwerp)) or (a.get("Voortouwafkorting") in sect.commissies and a.get("Voortouwafkorting") not in niet)):
            continue
        titel, organisatie = petitie_delen(onderwerp)
        uit.append({"id": a["Nummer"], "datum": (a.get("Datum") or "")[:10], "titel": titel, "organisatie": organisatie, "onderwerp": onderwerp,
                    "commissie": a.get("Voortouwnaam"), "status": a.get("Status"), "link": tk_link(a["Nummer"], False)})
    log(f"== {len(uit)} petities over milieu (van {len(rec)})")
    return uit


PLENAIRE_DELEN = ("Vragenuur", "Stemmingen", "Regeling van werkzaamheden")


def kies_video(debatten, soort, tijd):
    """Adres op Debat Direct van het plenaire onderdeel `soort`: zaal en soort kloppen en de naam is niet de aankondiging voor de
    stemmingen ("Regeling van werkzaamheden (stemmingen)"); bij meer treffers die met de begintijd het dichtst bij `tijd` ("HH:MM", of leeg)."""
    min_ = lambda t: int(t[:2]) * 60 + int(t[3:5])
    kand = [d for d in debatten if d.get("locationId") == "plenaire-zaal" and d.get("debateType") == soort
            and "(stemmingen)" not in (d.get("name") or "").lower()]
    if not kand:
        return None
    return video_adres(min(kand, key=lambda d: abs(min_(d["startsAt"][11:16]) - min_(tijd)) if tijd else 0))


def video_adres(d):
    return f"https://debatdirect.tweedekamer.nl/{d['debateDate']}/{d['categoryIds'][0]}/{d['locationId']}/{d['slug']}"


def debatdirect(dag):
    """De debatten van een dag volgens Debat Direct ([] als de dag er niet is of het ophalen mislukt: de run gaat door).
    Alleen de pipeline kan dit lezen: de bron stuurt geen CORS-header."""
    try:
        data = bron.get(f"https://cdn.debatdirect.tweedekamer.nl/api/agenda/{dag}", accept="application/json", timeout=20, pogingen=2, geen=(403, 404))
        return json.loads(data).get("debates") or [] if data else []
    except Exception as e:
        log(f"    Debat Direct {dag}: {e}")
        return []


# woorden die in veel titels staan en dus niets zeggen over welk debat het is
_VIDEO_STOP = set("debat tweeminutendebat commissiedebat over naar voor gesprek briefing technische wijziging verband begroting begrotingen vaststelling termijn kamer antwoord raad deel openbaar".split())


def kies_debat(debatten, a):
    """Het debat op Debat Direct bij een activiteit: zelfde zaal, met de meeste woorden van het onderwerp gemeen en bij gelijke stand de begintijd die
    het dichtst bij ligt. Zonder woorden gemeen alleen in een commissiezaal, met dezelfde soort en hooguit een half uur verschil; anders None."""
    woorden = lambda t: {w for w in re.findall(r"[^\W\d_]{4,}", (t or "").lower())} - _VIDEO_STOP
    eigen, begin = woorden(a["Onderwerp"]), datetime.fromisoformat(a["Datum"]).replace(tzinfo=None)
    kand = []
    for d in debatten:
        if d.get("locationName") != a.get("zaal") or not d.get("categoryIds") or (d.get("debateType") == "Procedurevergadering"):
            continue
        samen, verschil = len(eigen & woorden(d.get("name"))), abs((datetime.fromisoformat(d["startsAt"][:19]) - begin).total_seconds()) / 60
        if samen or (a["zaal"] != "Plenaire zaal" and d.get("debateType") == a["Soort"] and verschil <= 30):
            kand.append((-samen, verschil, d))
    return min(kand, key=lambda x: x[:2])[2] if kand else None


def videos(act_lijst, oud):
    """Zet `video` (het adres op Debat Direct, of None) bij elke openbare vergadering tot en met vandaag. Oudere dagen houden wat de vorige run (oud) vond;
    de laatste week wordt opnieuw gevraagd, omdat een opname later kan komen."""
    vandaag = datetime.now(ZoneInfo("Europe/Amsterdam")).date()
    grens, vorig, dagen = (vandaag - timedelta(days=7)).isoformat(), {a["Nummer"]: a["video"] for a in oud or [] if "video" in a}, {}
    for a in act_lijst:
        dag = (a.get("Datum") or "")[:10]
        if not dag or dag > vandaag.isoformat() or a.get("Besloten") or a.get("Status") not in ("Gepland", "Uitgevoerd") or re.match(r"Inbreng|Procedurevergadering", a["Soort"]):
            continue
        a["video"] = vorig.get(a["Nummer"])
        if dag >= grens or a["Nummer"] not in vorig:
            dagen.setdefault(dag, []).append(a)
    with ThreadPoolExecutor(6) as ex:
        for lijst, debatten in zip(dagen.values(), ex.map(debatdirect, dagen)):
            for a in lijst:
                d = kies_debat(debatten, a)
                a["video"] = video_adres(d) if d else a["video"]
    log(f"== video: {sum(1 for a in act_lijst if a.get('video'))} vergaderingen op Debat Direct, {len(dagen)} dagen gevraagd")


def plenaire_dinsdagen(start, oud):
    """Elke dinsdag in de plenaire zaal: vragenuur, stemmingen en regeling van werkzaamheden (Tobias, 15 dec 2026), nieuwste dag eerst.
    Per onderdeel `aantal` (zaken, moties en amendementen, of punten), bij de regeling de `punten`, en `video` op Debat Direct.
    Debat Direct alleen voor dagen vanaf gisteren en voor oudere dagen zonder video in `oud` (data van de vorige run); anders komt de video uit `oud`."""
    rec = odata("Activiteit", {
        "$filter": "Verwijderd eq false and (" + " or ".join(f"Soort eq '{x}'" for x in PLENAIRE_DELEN)
                   + f") and (Status eq 'Gepland' or Status eq 'Uitgevoerd') and Datum ge {start}T00:00:00Z",
        "$select": "Nummer,Soort,Datum,Eindtijd,Status",
        "$expand": "Agendapunt($filter=Verwijderd eq false;$select=Volgorde,Onderwerp,Noot;$expand=Zaak($select=Nummer,Soort))",
        "$orderby": "Datum"})
    gisteren = (datetime.now(ZoneInfo("Europe/Amsterdam")).date() - timedelta(days=1)).isoformat()
    vorig = {d["datum"]: {x["nummer"]: x.get("video") for x in d["delen"]} for d in oud or []}
    dagen = {}
    for a in rec:
        dag = (a.get("Datum") or "")[:10]
        if dag and date.fromisoformat(dag).weekday() == 1:  # dinsdag
            dagen.setdefault(dag, []).append(a)
    uit = []
    for dag in sorted(dagen, reverse=True):
        eerder = vorig.get(dag, {})
        debatten = debatdirect(dag) if dag >= gisteren or not any(eerder.values()) else []
        delen = []
        for a in sorted(dagen[dag], key=lambda a: a["Datum"]):
            punten = sorted(a.get("Agendapunt") or [], key=lambda x: x.get("Volgorde") or 0)
            zaken = [z for p in punten for z in p.get("Zaak") or []]
            if a["Soort"] == "Stemmingen":
                aantal = len({z["Nummer"] for z in zaken if z.get("Soort") in ("Motie", "Amendement")})
            elif a["Soort"] == "Vragenuur":
                aantal = len({z["Nummer"] for z in zaken})
            else:
                aantal = len(punten)
            tijd = a["Datum"][11:16]  # Nederlandse tijd; 00:00 en 23:59 zijn geen tijden
            eind = (a.get("Eindtijd") or "")[11:16]
            tijd, eind = ("" if t in ("00:00", "23:59") else t for t in (tijd, eind))
            delen.append({"soort": a["Soort"], "nummer": a["Nummer"], "tijd": tijd, "eind": eind, "status": a["Status"], "aantal": aantal,
                          "punten": [{"volgorde": p.get("Volgorde"), "onderwerp": p.get("Onderwerp"), "noot": noot_tekst(p.get("Noot")),
                                      "zaken": [z["Nummer"] for z in p.get("Zaak") or []]} for p in punten] if a["Soort"] == PLENAIRE_DELEN[2] else [],
                          "video": kies_video(debatten, a["Soort"], tijd) or eerder.get(a["Nummer"])})
        uit.append({"datum": dag, "delen": delen})
    return uit
