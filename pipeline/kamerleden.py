"""De leden van de Tweede Kamer sinds de startdatum (agent_docs/pipeline/dagelijks.md, "Kamerleden"): naam, fracties met datums, commissies en de pagina op
tweedekamer.nl. Draait één keer per dag in fetch_tk.py. Wat een Kamerlid deed (moties, debatten) telt de site zelf, op naam (`lidWerk()` in assets/regels.js)."""
import html
import re
import unicodedata
from datetime import date, timedelta

import bron
from bron import log, odata

LEDEN = "https://www.tweedekamer.nl/kamerleden_en_commissies/alle_kamerleden"
MINSTENS = 140  # minder zittende leden of adressen is een storing of een nieuwe opmaak bij de bron: dan blijft de lijst van gisteren staan (en meldt meta.json de fout)


def sleutel(naam):
    """Zelfde regel als lidSleutel() in assets/tags.js: voorletters en achternaam zonder accenten, roepnaam tussen haakjes en wat er na een komma staat."""
    t = "".join(c for c in unicodedata.normalize("NFKD", naam or "") if not unicodedata.combining(c)).lower()
    return re.sub(r"\s+", " ", re.sub(r"\([^)]*\)|,.*$|\bwoordvoerder\b", " ", t)).strip()


def fracties(zetels):
    """De perioden van één Kamerlid, oudste eerst: [{fractie, van, tot}]; tot is de laatste dag, None voor nu. Een andere rol in dezelfde fractie is geen nieuwe periode."""
    uit = []
    for z in sorted(zetels, key=lambda z: z["Van"]):
        van, tot, f = z["Van"][:10], (z["TotEnMet"] or "")[:10] or None, z["FractieZetel"]["Fractie"]["Afkorting"]
        v = uit[-1] if uit else None
        if v and v["fractie"] == f and v["tot"] and date.fromisoformat(van) <= date.fromisoformat(v["tot"]) + timedelta(1):
            v["tot"] = tot
        else:
            uit.append({"fractie": f, "van": van, "tot": tot})
    return uit


def links(pagina):
    """{volledige naam in kleine letters: adres} uit de lijst met leden op tweedekamer.nl."""
    return {html.unescape(naam).strip().lower(): "https://www.tweedekamer.nl" + pad
            for pad, naam in re.findall(r'<h3[^>]*>\s*<a href="(/kamerleden_en_commissies/alle_kamerleden/[^"?]+)"[^>]*>([^<]+)</a>', pagina)}


def kamerleden(start, vorig):
    """De lijst van data/tk/kamerleden.json, op achternaam; na de eerste run van de dag niets nieuws."""
    if vorig and not bron.VOLLEDIG:
        return vorig
    vandaag = date.today().isoformat()
    zetels, comm = {}, {}
    for z in odata("FractieZetelPersoon", {"$filter": "Verwijderd eq false", "$select": "Persoon_Id,Van,TotEnMet", "$expand": "FractieZetel($expand=Fractie($select=Afkorting))"}):
        zetels.setdefault(z["Persoon_Id"], []).append(z)
    # alleen vaste leden van de vaste commissies en Rijksuitgaven: geen plaatsvervangers, contactgroepen en delegaties
    for c in odata("CommissieZetelVastPersoon", {"$filter": "Verwijderd eq false and TotEnMet eq null", "$select": "Persoon_Id", "$expand": "CommissieZetel($expand=Commissie)"}):
        k = (c["CommissieZetel"] or {}).get("Commissie")
        if k and not k["DatumInactief"] and k["Inhoudsopgave"] in ("Vaste commissies", "Algemene commissies"):
            comm.setdefault(c["Persoon_Id"], {})[k["Afkorting"]] = k["NaamWebNL"].strip()
    adres = links(bron.get(LEDEN).decode())
    uit = []
    for x in odata("FractieZetelPersoon", {"$filter": f"Verwijderd eq false and (TotEnMet eq null or TotEnMet ge {start})", "$select": "Persoon_Id", "$expand": "Persoon"}):
        p = x["Persoon"]
        if any(u["id"] == str(p["Nummer"]) for u in uit):
            continue
        deel = lambda *velden: " ".join(p[v].strip() for v in velden if p[v])
        fr = fracties(zetels[x["Persoon_Id"]])
        nu = not fr[-1]["tot"] or fr[-1]["tot"] >= vandaag
        uit.append({"id": str(p["Nummer"]), "naam": deel("Initialen", "Tussenvoegsel", "Achternaam"), "volledig": deel("Roepnaam", "Tussenvoegsel", "Achternaam"),
                    "sorteer": p["Achternaam"].strip(), "nu": nu, "fracties": fr,
                    "commissies": [{"afkorting": a, "naam": n} for a, n in sorted(comm.get(x["Persoon_Id"], {}).items(), key=lambda c: c[1])] if nu else [],
                    "link": adres.get(deel("Roepnaam", "Tussenvoegsel", "Achternaam").lower()) if nu else None})
    zittend = sum(u["nu"] for u in uit)
    if min(zittend, sum(bool(u["link"]) for u in uit)) < MINSTENS:
        raise RuntimeError(f"maar {zittend} zittende Kamerleden, {len(adres)} adressen op tweedekamer.nl")
    log(f"== {zittend} Kamerleden, {len(uit) - zittend} vertrokken, {sum(u['nu'] and not u['link'] for u in uit)} zonder link")
    return sorted(uit, key=lambda u: (sleutel(u["sorteer"]), u["naam"]))
