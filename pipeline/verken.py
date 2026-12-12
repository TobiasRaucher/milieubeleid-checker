"""Eenmalige verkenning (12 dec 2026, plan "nieuwe documentsoorten"): hoeveel documenten van elke soort er de laatste 12 maanden
waren, in totaal en binnen de selectie van config.json (dossier of trefwoord; bij activiteiten en zaken ook de voortouwcommissie).
Schrijft data/tk/verkenning.json. Draait één keer in de Action (cloudsessies kunnen de Kamer-API niet bereiken); verandert niets
aan de rest van de data. shortcut: weghalen (script en stap in update.yml) zodra alle nieuwe soorten gebouwd zijn."""
import collections
import datetime as dt
import json
import pathlib
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import bron  # noqa: E402
import kamerstuk  # noqa: E402
from eerstekamer import sru  # noqa: E402
from selectie import Sectoren  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
UIT = ROOT / "data" / "tk" / "verkenning.json"
CONFIG = json.loads((ROOT / "pipeline" / "config.json").read_text())
SECT = Sectoren(CONFIG, stukken=True)
MINISTERIES = ["Klimaat en Groene Groei", "Infrastructuur en Waterstaat", "Landbouw, Visserij, Voedselzekerheid en Natuur",
               "Volkshuisvesting en Ruimtelijke Ordening"]
VOORBEELDEN = 8


def telling():
    return collections.defaultdict(lambda: {"totaal": 0, "selectie": 0, "voorbeelden": []})


def tel(t, soort, raak, voorbeeld):
    t[soort]["totaal"] += 1
    if raak:
        t[soort]["selectie"] += 1
        if len(t[soort]["voorbeelden"]) < VOORBEELDEN:
            t[soort]["voorbeelden"].append(voorbeeld)


def gesorteerd(t):
    return dict(sorted(((k, dict(v)) for k, v in t.items()), key=lambda kv: -kv[1]["selectie"]))


def maanden(start, eind):
    """(van, tot) per maand, zodat één vraag niet te groot wordt."""
    van = start
    while van < eind:
        tot = min((van.replace(day=1) + dt.timedelta(days=32)).replace(day=1), eind)
        yield van, tot
        van = tot


def documenten(start, eind, uit, fouten):
    """Alle documenten per Soort; selectie op dossier, trefwoord of de voortouwcommissie van de activiteit."""
    t, rondetafel = telling(), collections.defaultdict(lambda: {"documenten": 0, "voorbeelden": []})
    sel = "Id,Soort,DocumentNummer,Titel,Onderwerp,Datum"
    met_act = {"$select": sel, "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),Activiteit($select=Nummer,Soort,Onderwerp,Datum,Voortouwafkorting)"}
    zonder = {"$select": sel, "$expand": "Kamerstukdossier($select=Nummer,Toevoeging)"}
    for van, tot in maanden(start, eind):
        flt = f"Verwijderd eq false and Datum ge {van}T00:00:00Z and Datum lt {tot}T00:00:00Z"
        try:
            recs = bron.odata("Document", {"$filter": flt, **met_act}, max_pages=200, terugval={"$filter": flt, **zonder})
        except Exception as e:  # een maand mislukt: de rest gaat door
            fouten.append(f"Document {van}: {e}")
            continue
        bron.log(f"  documenten {van}: {len(recs)}")
        if recs and "Activiteit" not in recs[0]:
            uit["documenten_zonder_activiteit"] = True  # $expand=Activiteit gaf een fout: rondetafels alleen via agendapunt
        for d in recs:
            acts = d.get("Activiteit") or []
            acts = [acts] if isinstance(acts, dict) else acts
            voortouw = any(a.get("Voortouwafkorting") in SECT.commissies for a in acts)
            tekst = SECT.schoon(f"{d.get('Titel') or ''} {d.get('Onderwerp') or ''}")
            raak = voortouw or bool(SECT.voor(kamerstuk.sleutels(d.get("Kamerstukdossier")), tekst))
            tel(t, d.get("Soort") or "", raak, {"datum": (d.get("Datum") or "")[:10], "nummer": d.get("DocumentNummer"),
                                                "onderwerp": d.get("Onderwerp") or d.get("Titel")})
            for a in acts:
                if a.get("Soort") == "Rondetafelgesprek" and a.get("Voortouwafkorting") in SECT.commissies:
                    r = rondetafel[a.get("Nummer")]
                    r.update({"onderwerp": a.get("Onderwerp"), "datum": (a.get("Datum") or "")[:10], "commissie": a.get("Voortouwafkorting")})
                    r["documenten"] += 1
                    if len(r["voorbeelden"]) < 3:
                        r["voorbeelden"].append({"soort": d.get("Soort"), "titel": d.get("Titel"), "onderwerp": d.get("Onderwerp")})
        time.sleep(1)
    uit["documentsoorten"] = gesorteerd(t)
    uit["rondetafelgesprekken"] = dict(sorted(rondetafel.items(), key=lambda kv: kv[1].get("datum") or "", reverse=True))


def rondetafels(start, eind, uit, fouten):
    """Rondetafelgesprekken van de gevolgde commissies met hun documenten (position papers), via de agendapunten."""
    com = " or ".join(f"Voortouwafkorting eq '{c}'" for c in SECT.commissies)
    flt = f"Verwijderd eq false and Soort eq 'Rondetafelgesprek' and Datum ge {start}T00:00:00Z and ({com})"
    doc = "Document($filter=Verwijderd eq false;$select=Soort,DocumentNummer,Titel,Onderwerp)"
    try:
        recs = bron.odata("Activiteit", {"$filter": flt, "$select": "Nummer,Onderwerp,Datum,Voortouwafkorting",
                                         "$expand": f"Agendapunt($filter=Verwijderd eq false;$select=Onderwerp;$expand={doc})"})
    except Exception as e:
        fouten.append(f"Rondetafelgesprekken: {e}")
        return
    out, soorten = [], collections.Counter()
    for a in recs:
        docs = [d for p in a.get("Agendapunt") or [] for d in p.get("Document") or []]
        soorten.update(d.get("Soort") for d in docs)
        out.append({"nummer": a.get("Nummer"), "datum": (a.get("Datum") or "")[:10], "commissie": a.get("Voortouwafkorting"),
                    "onderwerp": a.get("Onderwerp"), "documenten": len(docs),
                    "voorbeelden": [{"soort": d.get("Soort"), "titel": d.get("Titel"), "onderwerp": d.get("Onderwerp")} for d in docs[:4]]})
    uit["rondetafels_via_agendapunt"] = {"gesprekken": len(out), "documenten": sum(x["documenten"] for x in out),
                                         "soorten": dict(soorten), "lijst": sorted(out, key=lambda x: x["datum"], reverse=True)}


def zaken(start, eind, uit, fouten):
    """Alle zaken per Soort (bv. Initiatiefnota, Petitie); selectie op dossier, trefwoord of voortouwcommissie."""
    t = telling()
    sel = "Id,Soort,Nummer,Titel,Onderwerp,GestartOp"
    met = {"$select": sel, "$expand": "Kamerstukdossier($select=Nummer,Toevoeging),ZaakActor($filter=Relatie eq 'Voortouwcommissie';$select=ActorAfkorting)"}
    zonder = {"$select": sel, "$expand": "Kamerstukdossier($select=Nummer,Toevoeging)"}
    for van, tot in maanden(start, eind):
        flt = f"Verwijderd eq false and GestartOp ge {van}T00:00:00Z and GestartOp lt {tot}T00:00:00Z"
        try:
            recs = bron.odata("Zaak", {"$filter": flt, **met}, max_pages=200, terugval={"$filter": flt, **zonder})
        except Exception as e:
            fouten.append(f"Zaak {van}: {e}")
            continue
        bron.log(f"  zaken {van}: {len(recs)}")
        for z in recs:
            voortouw = any(a.get("ActorAfkorting") in SECT.commissies for a in z.get("ZaakActor") or [])
            tekst = SECT.schoon(f"{z.get('Titel') or ''} {z.get('Onderwerp') or ''}")
            raak = voortouw or bool(SECT.voor(kamerstuk.sleutels(z.get("Kamerstukdossier")), tekst))
            tel(t, z.get("Soort") or "", raak, {"datum": (z.get("GestartOp") or "")[:10], "nummer": z.get("Nummer"),
                                                "onderwerp": z.get("Onderwerp") or z.get("Titel")})
        time.sleep(1)
    uit["zaaksoorten"] = gesorteerd(t)


def bekendmakingen(start, uit, fouten):
    """Staatsblad (alles) en Staatscourant (van de vier milieuministeries) per subrubriek; selectie op trefwoord."""
    # zelfde vorm als de werkende vragen in eerstekamer.py (w.publicatienaam==, dt.date>=); dt.type="..." gaf 0 (12 dec 2026).
    # De maker heet soms "Ministerie van X", soms alleen "X": beide.
    makers = " OR ".join(f'dt.creator="{v}{m}"' for m in MINISTERIES for v in ("", "Ministerie van "))
    for naam, vraag in [("staatsblad", f"w.publicatienaam==Staatsblad AND dt.date>={start}"),
                        ("staatscourant", f"w.publicatienaam==Staatscourant AND dt.date>={start} AND ({makers})")]:
        t = telling()
        try:
            recs = sru(vraag)
        except Exception as e:
            fouten.append(f"SRU {naam}: {e}")
            continue
        bron.log(f"  {naam}: {len(recs)}")
        for r in recs:
            raak = bool(SECT.op_trefwoord(SECT.schoon(r["titel"])))
            tel(t, r["soort"] or "", raak, {"datum": r["datum"], "id": r["id"], "titel": r["titel"]})
        uit[naam] = gesorteerd(t)


def activiteitsoorten(start, eind, uit, fouten):
    """Alle activiteiten per Soort (alle commissies en de plenaire zaal), om petitie-aanbiedingen en dergelijke te vinden; selectie op trefwoord."""
    t = telling()
    for van, tot in maanden(start, eind):
        try:
            recs = bron.odata("Activiteit", {"$filter": f"Verwijderd eq false and Datum ge {van}T00:00:00Z and Datum lt {tot}T00:00:00Z",
                                             "$select": "Nummer,Soort,Onderwerp,Datum"})
        except Exception as e:
            fouten.append(f"Activiteiten {van}: {e}")
            continue
        for a in recs:
            ond = a.get("Onderwerp") or ""
            tel(t, a.get("Soort") or "", bool(SECT.op_trefwoord(SECT.schoon(ond))), {"datum": (a.get("Datum") or "")[:10], "nummer": a.get("Nummer"), "onderwerp": ond})
    uit["activiteitsoorten"] = gesorteerd(t)


def main():
    eind = dt.date.today()
    start = eind - dt.timedelta(days=365)
    if "--bekendmakingen" in sys.argv:
        # alleen Staatsblad en Staatscourant opnieuw tellen, in de bestaande verkenning; eenmalig: slaat over als er al iets staat
        uit = json.loads(UIT.read_text())
        if uit.get("staatsblad"):
            return bron.log("verkenning: bekendmakingen al geteld")
        fouten = [f for f in uit.get("fouten", []) if not f.startswith("SRU ")]
        bekendmakingen(start, uit, fouten)
        activiteitsoorten(start, eind, uit, fouten)
        uit["fouten"] = fouten
        UIT.write_text(json.dumps(uit, ensure_ascii=False, indent=1) + "\n")
        return bron.log(f"verkenning: staatsblad {len(uit.get('staatsblad', {}))} soorten, staatscourant {len(uit.get('staatscourant', {}))}")
    uit, fouten = {"gemaakt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "van": str(start), "tot": str(eind),
                   "commissies": sorted(SECT.commissies)}, []
    for stap in (lambda: rondetafels(start, eind, uit, fouten), lambda: documenten(start, eind, uit, fouten), lambda: zaken(start, eind, uit, fouten),
                 lambda: bekendmakingen(start, uit, fouten)):
        stap()
        uit["fouten"] = fouten
        UIT.write_text(json.dumps(uit, ensure_ascii=False, indent=1) + "\n")  # na elke stap, zodat een time-out niet alles kost
    bron.log(f"verkenning klaar: {UIT}; {len(fouten)} fouten")


if __name__ == "__main__":
    main()
