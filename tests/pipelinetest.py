#!/usr/bin/env python3
"""Test van de bouwstenen van de pipeline zonder netwerk: Kamerstuknummers, sectoren, uitslag, stemming, selectie van
  wetsvoorstellen en stukken, en opnieuw proberen.
  python3 tests/pipelinetest.py"""
import json
import sys
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import bron  # noqa: E402
import documenten  # noqa: E402
import fetch_tk  # noqa: E402
import kamerstuk  # noqa: E402

fouten = []


def gelijk(a, b, wat):
    if a != b:
        fouten.append(f"{wat}: {a!r} != {b!r}")


# Kamerstuknummers
gelijk(kamerstuk.label({"Nummer": 36169, "Toevoeging": None}, 5), "36169-5", "label met volgnummer")
gelijk(kamerstuk.label({"nummer": 21501, "toevoeging": "33"}), "21501-33", "label met toevoeging")
gelijk(kamerstuk.sleutels([{"nummer": 21501, "toevoeging": "33"}]), {"21501", "21501-33"}, "sleutels")
gelijk([kamerstuk.is_wet(s) for s in ("Initiatiefwetgeving", "Motie", None)], [True, False, False], "is_wet")

# sectoren: vast dossier telt, breed dossier alleen met trefwoord, altijdMinisteries voegt toe
cfg = {"sectoren": {
    "klimaat": {"actief": True, "trefwoorden": ["klimaat"], "stukDossiers": ["32813"],
                "kamerstukdossiers": [{"nummer": 36169}, {"nummer": 21501, "toevoeging": "33", "breed": True}]},
    "water": {"actief": True, "trefwoorden": ["water"], "kamerstukdossiers": []},
    "uit": {"actief": False, "trefwoorden": ["alles"], "kamerstukdossiers": []}},
    "stukken": {"bredeDossiers": ["21501-33"]}}
S, St = fetch_tk.Sectoren(cfg), fetch_tk.Sectoren(cfg, stukken=True)
gelijk(S.op_dossier({"36169"}), ["klimaat"], "vast dossier")
gelijk(S.op_dossier({"21501", "21501-33"}), [], "breed dossier zonder trefwoord")
gelijk(S.voor({"21501-33"}, "over water en klimaat"), ["klimaat", "water"], "trefwoord, volgorde van config")
gelijk(St.op_dossier({"32813"}), ["klimaat"], "stukDossier telt bij stukken")
gelijk(S.op_dossier({"32813"}), [], "stukDossier telt niet bij zaken")
gelijk(S.met_ministeries([], ["Klimaat en Groene Groei"], {"Klimaat": "klimaat", "Water": "onbekend"}), ["klimaat"], "altijdMinisteries")

# uitslag: het laatste besluit met een uitkomst telt
gelijk(fetch_tk.uitslag([{"tekst": "Aangehouden.", "datum": "2026-10-01"}, {"tekst": "Verworpen.", "datum": "2026-11-17"}]), "verworpen", "uitslag")
gelijk(fetch_tk.uitslag([]), "in behandeling", "geen uitslag")

# stemming: de eerstvolgende geplande gaat voor, anders de laatst gehouden
v = "2026-11-20"
gelijk([fetch_tk.stemming_gaat_voor(d, o, v) for d, o in [("2026-11-10", None), ("2026-11-25", "2026-11-10"), ("2026-11-24", "2026-11-25"),
        ("2026-11-12", "2026-11-10"), ("2026-11-12", "2026-11-25")]], [True, True, True, True, False], "stemming_gaat_voor")

# wetsvoorstel: uitgesloten Kamerstuk nooit, vast dossier of voortouw wel, anders een trefwoord in de titel
wet = lambda nr, titel="", voortouw=None: {"Kamerstukdossier": [{"Nummer": nr}], "Titel": titel, "ZaakActor": [{"ActorAfkorting": voortouw}]}
kies = lambda z: fetch_tk.kies_wet(z, S, {"99999"}, {}, {"KGG": "water"}, None)
gelijk([kies(wet(36169)), kies(wet(99999, "klimaat")), kies(wet(1, "", "KGG")), kies(wet(2, "over klimaat")), kies(wet(3, "over belasting"))],
       [["klimaat"], [], ["water"], ["klimaat"], []], "kies_wet")

# een zaak die via twee sectoren binnenkomt, krijgt beide (ook via een zoekterm)
alle = {}
fetch_tk.met_sector(alle, {"id": "a", "sectoren": ["klimaat"]}, "klimaat")
fetch_tk.met_sector(alle, {"id": "a", "sectoren": ["water"], "zoekterm": "x"}, "water")
gelijk(alle, {"a": {"id": "a", "sectoren": ["klimaat", "water"]}}, "met_sector")

# Kamerbrieven en -vragen
doc = lambda soort, functie, onderwerp="Brief over klimaat": {"Soort": soort, "Onderwerp": onderwerp, "DocumentNummer": "D1", "Volgnummer": 3,
    "DocumentActor": [{"Relatie": "Eerste ondertekenaar", "Functie": functie, "ActorNaam": "X"}], "Kamerstukdossier": [{"Nummer": 36169}], "Zaak": [{"Nummer": "Z1"}]}
gelijk(fetch_tk.stuk_uit_document(doc("Brief regering", "voorzitter van de commissie"), St, None, {}), None, "brief van een commissievoorzitter")
b = fetch_tk.stuk_uit_document(doc("Brief regering", "minister van Klimaat en Groene Groei"), St, None, {})
gelijk((b["ministerie"], b["sectoren"], b["kamerstuk"]), ("Klimaat en Groene Groei", ["klimaat"], "36169-3"), "brief van een minister")
fv = doc("Verslag houdende een lijst van vragen en antwoorden", "voorzitter van de vaste commissie")
fv["Kamerstukdossier"] = [{"Nummer": 37020, "Titel": "Vaststelling van de begrotingsstaten"}]
fv["Zaak"] = fv_zaak = [{"Nummer": "Z2", "ZaakActor": [{"Relatie": "Indiener", "Functie": "minister van Klimaat en Groene Groei", "ActorNaam": "Y"}]}]
fv = fetch_tk.stuk_uit_document(fv, St, None, {})
gelijk(fv["onderwerp"], "Vragen en antwoorden over vaststelling van de begrotingsstaten", "feitelijke vragen: onderwerp uit het dossier")
zd = doc("Verslag houdende een lijst van vragen en antwoorden", "voorzitter", "37060-J Verslag houdende een lijst van vragen en antwoorden inzake Wijziging van het Deltafonds ")
zd["Kamerstukdossier"] = []; zd["Zaak"] = fv_zaak
gelijk(fetch_tk.stuk_uit_document(zd, St, None, {"Klimaat en Groene Groei": "klimaat"})["onderwerp"], "Vragen en antwoorden over wijziging van het Deltafonds", "feitelijke vragen zonder dossier")
gelijk((fv["ministerie"], fv["ondertekenaar"], fv["link"]), ("Klimaat en Groene Groei", "Y", "https://www.tweedekamer.nl/kamerstukken/detail?id=Z2&did=D1"), "feitelijke vragen: ministerie van de indiener")
so = doc("Verslag van een schriftelijk overleg", "voorzitter", "Verslag van een schriftelijk overleg over de geannoteerde agenda Milieuraad")
so["Zaak"] = [{"Nummer": "Z3", "ZaakActor": [{"Relatie": "Gericht aan", "Functie": "minister van Klimaat en Groene Groei", "ActorNaam": "Z"}]}]
so = fetch_tk.stuk_uit_document(so, St, None, {})
gelijk((so["onderwerp"], so["ministerie"], so["ondertekenaar"]), ("De geannoteerde agenda Milieuraad", "Klimaat en Groene Groei", "Z"), "schriftelijk overleg: onderwerp en ministerie")
mv = doc("Mondelinge vragen", "voorzitter")
mv["Zaak"] = [{"Nummer": "Z1", "ZaakActor": [{"Relatie": "Gericht aan", "Functie": "minister van Klimaat en Groene Groei", "ActorNaam": "Z"}]}]
mv = fetch_tk.stuk_uit_document(mv, St, None, {})
gelijk((mv["soort"], mv["ministerie"], fetch_tk.vraag_of_antwoord("Mondelinge vragen")), ("Mondelinge vragen", "Klimaat en Groene Groei", True), "mondelinge vraag is een vraag")
paar = fetch_tk.koppel_vraag_antwoord([{"zaak": "Z", "soort": "Schriftelijke vragen", "sectoren": []}, {"zaak": "Z", "soort": "Antwoord schriftelijke vragen", "sectoren": ["water"]}])
gelijk([x["sectoren"] for x in paar], [["water"], ["water"]], "vraag en antwoord samen")

# opnieuw proberen: 500 nog eens, 404 bij ophalen() geeft None
pogingen = []


class Antwoord:
    def __init__(self, data): self.data = data
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def read(self): return self.data


def nep(codes):
    def urlopen(req, timeout=None):
        code = codes[len(pogingen)]
        pogingen.append(code)
        if code != 200:
            raise urllib.error.HTTPError(req.full_url, code, "fout", {}, None)
        return Antwoord(b'{"value": [1]}')
    return urlopen


bron.time.sleep = lambda s: None
bron.urllib.request.urlopen = nep([500, 200])
gelijk(bron.odata("Zaak", {}), [1], "500 en dan goed")
pogingen.clear()
bron.urllib.request.urlopen = nep([404])
gelijk(bron.ophalen("https://x"), None, "404 geeft None")
pogingen.clear()
bron.urllib.request.urlopen = nep([400, 200])
gelijk(bron.odata("Zaak", {"$expand": "zwaar"}, terugval={}), [1], "terugval na 400")
# meer pagina's dan max_pages: wat er is komt terug, en de vraag staat in AFGEKAPT (fetch_tk.py zet die in meta.fouten)
bron.urllib.request.urlopen = lambda req, timeout=None: Antwoord(b'{"value": [1], "@odata.nextLink": "https://x/volgende"}')
gelijk((bron.odata("Zaak", {"$filter": "f"}, max_pages=2), bron.AFGEKAPT), ([1, 1], [("Zaak f", 2)]), "afgekapt na max_pages")
bron.AFGEKAPT.clear()

# ministerie uit een functie (ook de filter Ministerie op Agenda)
M = fetch_tk.ministerie_uit_functie
gelijk([M("minister van Klimaat en Groene Groei"), M("minister-president"), M("Tweede Kamerlid"), M(None),
        M("voorzitter van de vaste commissie voor Financiën"), M("minister voor de Volkshuisvesting"), M("minister voor Natuur en Stikstof"), M("minister van Volkshuisvesting en Ruimtelijke Ordening")],
       ["Klimaat en Groene Groei", "Algemene Zaken", None, None, None, "Volkshuisvesting", "Landbouw, Natuur en Voedselkwaliteit", "Volkshuisvesting en Ruimtelijke Ordening"], "ministerie_uit_functie")

# samenvoegen in main(): uitstel bij Kamervragen, stemmingen alleen van gevolgde zaken
vr = [{"soort": "Schriftelijke vragen", "zaak": "Z1"}, {"soort": "Brief regering", "zaak": "Z1"}]
fetch_tk.voeg_uitstel_toe(vr, {"Z1": [{"datum": "2026-11-01"}]})
gelijk(["uitstel" in x for x in vr], [True, False], "uitstel alleen bij de vraag")
gelijk(fetch_tk.alleen_gevolgd({"Z1": "2026-12-01", "Z2": "2026-12-02"}, [{"nummer": "Z1"}]), {"Z1": "2026-12-01"}, "stemmingen van gevolgde zaken")
gelijk(fetch_tk.alleen_gevolgd(None, []), None, "stemmingen mislukt")

# bij welk debat een motie is ingediend: het debat gaat voor Stemmingen; alleen Stemmingen geeft de tekst; niets geeft None
K = fetch_tk.kies_ingediend_bij
ap = lambda o, soort=None, d="2026-11-26T10:00:00Z", nr="A1": {"Onderwerp": o, "Activiteit": {"Nummer": nr, "Soort": soort, "Onderwerp": "X ", "Datum": d} if soort else None}
gelijk(K([ap("Moties ingediend bij de Vaststelling van", "Stemmingen", "2026-12-01T10:00:00Z", "A9"), ap("Moties ingediend tijdens het debat", "Plenair debat (wetgeving)")]),
       {"Nummer": "A1", "Soort": "Plenair debat (wetgeving)", "Onderwerp": "X", "Datum": "2026-11-26T10:00:00Z",
        "tkLink": "https://www.tweedekamer.nl/debat_en_vergadering/plenaire_vergaderingen/details/activiteit?id=A1"}, "ingediend bij: debat gaat voor Stemmingen")
gelijk(K([ap("Moties ingediend bij het tweeminutendebat X", "Stemmingen")]), {"tekst": "Moties ingediend bij het tweeminutendebat X"}, "ingediend bij: alleen Stemmingen")
gelijk([K([]), K([ap("Moties ingediend tijdens het debat")])], [None, None], "ingediend bij: niets")
# alleen agendapunten "Moties ingediend ...": een amendement dat is ingetrokken of een aangehouden motie bij de Regeling niet
gelijk(K([ap("Ingetrokken amendement", "Plenair debat (wetgeving)"), ap("Opnieuw aanhouden moties", "Regeling van werkzaamheden")]), None, "ingediend bij: ander agendapunt")
# gewijzigde motie: het origineel uit "(t.v.v. ...)", met of zonder toevoeging
gelijk([fetch_tk.TVV.search(t).groups() for t in ("over x (t.v.v. 37020-XIV-83)", "over y (t.v.v. 29383-412) ")], [("37020", "XIV", "83"), ("29383", None, "412")], "t.v.v.")
gelijk(fetch_tk.tk_link("A1", False), "https://www.tweedekamer.nl/debat_en_vergadering/commissievergaderingen/details?id=A1", "tk_link commissie")

# status uit het onderwerp: de Kamer past de titel eerder aan dan de Status
gelijk([fetch_tk.act_status({"Status": "Gepland", "Onderwerp": o}) for o in (
    "Verduurzaming Industrie (VERPLAATST NAAR 13 januari 2027 vanwege plenair debat)", "Mestbeleid  TOT NADER ORDER UITGESTELD",
    "Externe veiligheid - omgezet in een schriftelijk overleg", "GEANNULEERD - Aanwijzen van Natura 2000-gebied", "Kernenergie ")]
    + [fetch_tk.act_status({"Status": "Uitgevoerd", "Onderwerp": "Wadden - verplaatst naar 8 oktober 2026"})],
    ["Verplaatst", "Verplaatst", "Geannuleerd", "Geannuleerd", "Gepland", "Uitgevoerd"], "act_status")

# relevantiepoort: wat niet relevant is gaat eruit, een vraag met haar antwoord samen
zs = {"Z1": {"nummer": "Z1"}, "Z2": {"nummer": "Z2"}}
st = [{"id": "D1", "zaak": "Z9", "soort": "Schriftelijke vragen"}, {"id": "D2", "zaak": "Z9", "soort": "Antwoord schriftelijke vragen"}, {"id": "D3", "zaak": "Z8", "soort": "Brief regering"}]
uit = fetch_tk.relevantiepoort(zs, st, [], {"zaak:Z2", "stuk:D1"})
gelijk([sorted(uit[0]), [x["id"] for x in uit[1]], uit[3]], [["Z1"], ["D3"], {"zaken": 1, "stukken": 2, "verzoeken": 0}], "relevantiepoort")
# Sectoren.schoon: namen van indieners tellen niet als trefwoord
gelijk(S.schoon("Motie van het lid Klimaat over water"), "water", "schoon zonder indiener")

# schrijf(): een lege lijst laat het bestand staan en telt wat erin staat
import tempfile  # noqa: E402
with tempfile.TemporaryDirectory() as d:
    fetch_tk.OUT = Path(d)
    gelijk([fetch_tk.schrijf("x.json", [1, 2]), fetch_tk.schrijf("x.json", []), fetch_tk.schrijf("y.json", [])], [2, 2, 0], "schrijf telt het bestand")
    gelijk(fetch_tk.bewaar("x.json", "kapot", lambda: 1 / 0), 2, "bewaar: mislukte stap laat het bestand staan")
    fetch_tk.FOUTEN.clear()
    # een mislukte sector houdt zijn zaken en activiteiten van de vorige run; die van andere sectoren komen niet terug
    (Path(d) / "zaken.json").write_text('[{"id": "z1", "sectoren": ["klimaat"]}, {"id": "z2", "sectoren": ["water"]}]', encoding="utf-8")
    (Path(d) / "activiteiten.json").write_text('[{"Id": "a1", "sectoren": ["klimaat"]}]', encoding="utf-8")
    _zk_oud, _act_oud = fetch_tk.zaken, fetch_tk.activiteiten
    fetch_tk.zaken = fetch_tk.activiteiten = lambda *a: 1 / 0
    _az, _aa = {}, {}
    fetch_tk.zaken_van_sector("klimaat", {"naam": "Klimaat", "kamerstukdossiers": [], "zoektermen": ["x"], "commissies": []}, S, "2026-01-01", _az, _aa)
    fetch_tk.zaken, fetch_tk.activiteiten = _zk_oud, _act_oud
    gelijk((sorted(_az), sorted(_aa), len(fetch_tk.FOUTEN)), (["z1"], ["a1"], 2), "mislukte sector: vorige data blijft")
    fetch_tk.FOUTEN.clear()
    # teksten: een run met fouten gooit de teksten van ontbrekende zaken niet weg; een goede run wel
    T = fetch_tk.teksten
    T.OUT = Path(d) / "teksten.json"
    T.OUT.write_text('{"M1": {"bron": "ob"}}', encoding="utf-8")
    T.bijwerken([], True)
    gelijk(json.loads(T.OUT.read_text(encoding="utf-8")), {"M1": {"bron": "ob"}}, "teksten: bewaard bij fouten")
    T.bijwerken([])
    gelijk(json.loads(T.OUT.read_text(encoding="utf-8")), {}, "teksten: opgeschoond zonder fouten")

# gedeeltelijke run (zoals 11 dec 2026: activiteiten van één sector mislukt): niets verdwijnt van de site
import json  # noqa: E402


def mislukt(*a, **k):
    raise RuntimeError("Mislukt na 4 pogingen")


F = fetch_tk
_bewaard = dict(vars(F)), F.teksten.bijwerken, bron.get
F.odata = lambda *a, **k: []  # geen netwerk: stappen die hier niet vervangen zijn vinden niets (en mislukken niet)
bron.get = lambda url, **k: b'<r/>' if "sru" in url else b'{"value": []}'  # lege SRU (Staatsblad) of OData
with tempfile.TemporaryDirectory() as d:
    F.OUT = Path(d)
    zaak = lambda i, sec: {"id": i, "nummer": i, "soort": "Motie", "sectoren": [sec], "gestartOp": "2026-12-01", "dossiers": [], "debatten": ["oud"]}
    vorig = {
        "activiteiten.json": [{"Id": "A1", "Nummer": "N1", "Soort": "Commissiedebat", "sectoren": ["k"]},
                              {"Id": "A2", "Nummer": "N2", "Soort": "Commissiedebat", "sectoren": ["w"]},
                              {"Id": "P1", "Nummer": "N3", "Soort": "Procedurevergadering", "sectoren": ["w"]}],
        "zaken.json": [zaak("Z1", "k"), zaak("Z2", "w")],
        "stukken.json": [{"id": "D1", "soort": "Brief regering", "zaak": "X", "datum": "2026-12-01"},
                         {"id": "kst-1", "kamer": "Eerste Kamer", "soort": "Brief regering", "zaak": None, "datum": "2026-12-01"}],
        "wetstukken.json": {"36169": [{"id": "a", "kamer": "Eerste Kamer"}, {"id": "s", "kamer": "Staatsblad"}, {"id": "b"}]},
    }
    for naam, data in vorig.items():
        (F.OUT / naam).write_text(json.dumps(data))
    sector = lambda: {"actief": True, "naam": "s", "kamerstukdossiers": [], "zoektermen": [], "commissies": ["C"], "trefwoorden": ["x"]}
    F.CONFIG = {"startdatum": "2025-11-12", "sectoren": {"k": sector(), "w": sector()}}
    acts = iter([mislukt, lambda: [{"Id": "A2", "Nummer": "N2", "Soort": "Commissiedebat"}]])
    F.activiteiten = lambda *a: next(acts)()
    F.wetsvoorstellen = lambda *a: set()
    F.breed_zoeken = lambda *a: None
    F.stukken = F.wet_debatten = F.eerste_kamer = F.procedurevergaderingen = mislukt
    F.uitstellen = lambda *a: {}
    F.commissieverzoeken = F.begrotingsstukken = lambda *a: []
    F.toezeggingen = lambda start, nrs: [{"nummer": n, "activiteit": n} for n in sorted(nrs)]
    F.stemmingen = F.wetstukken = lambda *a: {}
    F.ingediend_bij = F.rapporten_uit_inhoud = lambda *a: None
    F.position_papers = lambda *a: []
    F.teksten.bijwerken = lambda *a: {}
    nieuw = [{"id": "Z2"}, {"id": "Z9"}]
    F.vorige_velden(nieuw, "debatten")
    gelijk(nieuw, [{"id": "Z2", "debatten": ["oud"]}, {"id": "Z9"}], "vorige_velden")
    F.main()
    lees = lambda n: json.loads((F.OUT / n).read_text())
    ids = lambda n, k="id": sorted(x[k] for x in lees(n))
    gelijk(ids("activiteiten.json", "Id"), ["A1", "A2", "P1"], "activiteiten van de mislukte sector en procedurevergaderingen blijven")
    gelijk(ids("zaken.json"), ["Z1", "Z2"], "ontbrekende zaken blijven")
    gelijk(lees("zaken.json")[0]["debatten"], ["oud"], "debatten van de vorige run")
    gelijk(ids("stukken.json"), ["D1", "kst-1"], "stukken en Eerste Kamer-stukken blijven")
    gelijk(lees("wetstukken.json"), {"36169": [{"id": "a", "kamer": "Eerste Kamer"}, {"id": "s", "kamer": "Staatsblad"}]}, "Eerste Kamer-stukken bij een wet blijven")
    gelijk(ids("toezeggingen.json", "nummer"), ["N1", "N2"], "toezeggingen bij behouden activiteiten")
    meta = lees("meta.json")
    gelijk([meta["status"], meta["vorigeData"]], ["gedeeltelijk", {"zaken.json": 2, "activiteiten.json": 1}], "meta.json")
    # de volgende volledige run ruimt op
    F.FOUTEN.clear()
    F.VORIGE.clear()
    acts = iter([lambda: [], lambda: [{"Id": "A2", "Nummer": "N2", "Soort": "Commissiedebat"}]])
    F.procedurevergaderingen = F.stukken = lambda *a: []
    F.wet_debatten = lambda *a: None
    F.eerste_kamer = lambda *a: ([], {})
    F.main()
    gelijk([ids("activiteiten.json", "Id"), ids("zaken.json"), lees("meta.json")["status"]], [["A2"], [], "ok"], "volledige run ruimt op")
vars(F).update(_bewaard[0])  # de nagespeelde run vervangt functies van fetch_tk: terugzetten voor de tests hieronder
F.teksten.bijwerken, bron.get = _bewaard[1], _bewaard[2]
F.FOUTEN.clear()

# position papers: organisatie en gesprek uit de titel, op dag en woorden (documenten.pp_koppel)
_pd = {"2026-03-04": [{"Nummer": "A1", "Soort": "Rondetafelgesprek", "Onderwerp": "Verduurzaming gebouwde omgeving"}, {"Nummer": "A2", "Soort": "Gesprek", "Onderwerp": "Kennismaking Rathenau"}],
       "2026-03-11": [{"Nummer": "A3", "Soort": "Technische briefing", "Onderwerp": "Maatwerkafspraak Tata Steel (openbaar deel)"}]}
gelijk([(o, a and a["Nummer"]) for o, a in (documenten.pp_koppel(t, _pd) for t in [
    "Position paper G40-stedennetwerk t.b.v. rondetafelgesprek Verduurzaming gebouwde omgeving d.d. 4 maart 2026",
    "Position paper HTM t.b.v. rondetafelgesprek Veilig reizen in het openbaar vervoer d.d. 11 maart 2026",
    "Position paper Aedes t.b.v. rondetafelgesprek Wonen d.d. 4 maart 2026"])],
    [("G40-stedennetwerk", "A1"), ("HTM", None), ("Aedes", None)], "position papers koppelen")

gelijk([documenten.pp_afzender(x) for x in ["FNV Spoor", "L. de Kroon", "J. Kloosterman (TNO)", "prof. dr. A. Bakker, Universiteit Utrecht", "G40-stedennetwerk"]],
       [("FNV Spoor", None), (None, "L. de Kroon"), ("TNO", "J. Kloosterman"), ("Universiteit Utrecht", "A. Bakker"), ("G40-stedennetwerk", None)], "afzender position paper")

# verslagen: dag en activiteit uit de titel; twee debatten op een dag, herdruk
_vd = {"2025-11-27": [{"Nummer": "V1", "Soort": "Commissiedebat", "Onderwerp": "Netcongestie en energie-infrastructuur"},
                      {"Nummer": "V2", "Soort": "Commissiedebat", "Onderwerp": "Kernenergie en waterstof"},
                      {"Nummer": "V3", "Soort": "Wetgevingsoverleg", "Onderwerp": "Begrotingsonderzoek"}],
       "2026-01-15": [{"Nummer": "V4", "Soort": "Wetgevingsoverleg", "Onderwerp": "Begrotingsonderzoek Infrastructuur en Waterstaat"}]}
gelijk([(dag, a and a["Nummer"]) for dag, a in (documenten.verslag_koppel(t, _vd) for t in [
    "Verslag van een commissiedebat, gehouden op 27 november 2025, over Netcongestie en energie-infrastructuur (herdruk)",
    "Verslag van een commissiedebat, gehouden op 27 november 2025, over Kernenergie en waterstof",
    "Verslag van een commissiedebat, gehouden op 27 november 2025, over Iets heel anders",
    "Verslag van een wetgevingsoverleg, gehouden op 15 januari 2026, over Begrotingsonderzoek Infrastructuur en Waterstaat",
    "Verslag van een notaoverleg, gehouden op 15 januari 2026, over Nota",
    "Brief over iets"])],
    [("2025-11-27", "V1"), ("2025-11-27", "V2"), ("2025-11-27", None), ("2026-01-15", "V4"), ("2026-01-15", None), (None, None)], "verslagen koppelen")


def _odata_nep(naam, params, max_pages=None):
    return [{"Id": "i2", "DocumentNummer": "2025D2", "Onderwerp": "Verslag van een commissiedebat, gehouden op 27 november 2025, over Netcongestie en energie-infrastructuur (herdruk)", "Datum": "2026-01-10T00:00:00Z", "ContentType": "application/pdf", "Zaak": [{"Nummer": "Z1"}]},
            {"Id": "i1", "DocumentNummer": "2025D1", "Onderwerp": "Verslag van een commissiedebat, gehouden op 27 november 2025, over Netcongestie en energie-infrastructuur", "Datum": "2025-12-20T00:00:00Z", "ContentType": "application/pdf", "Zaak": [{"Nummer": "Z1"}]}]


_oud = documenten.odata
documenten.odata = _odata_nep
_vs = documenten.verslagen("2025-01-01", [{"Nummer": "V1", "Soort": "Commissiedebat", "Datum": "2025-11-27T10:00:00", "Onderwerp": "Netcongestie en energie-infrastructuur"}])
documenten.odata = _oud
gelijk([(v["id"], v["activiteit"], v["gehouden"]) for v in _vs], [("2025D2", "V1", "2025-11-27")], "verslag: herdruk vervangt")

# initiatiefnota's: sector op onderwerp, indieners in volgorde, hoofddocument, notaoverleg via het stuk bij de zaak
def _odata_in(naam, params, max_pages=None):
    return [{"Id": "z1", "Nummer": "2026Z1", "Onderwerp": "Initiatiefnota over een eerlijke energietransitie", "GestartOp": "2026-05-04T00:00:00Z",
             "ZaakActor": [{"ActorNaam": "B. Medeindiener", "ActorFractie": "VVD", "Relatie": "Medeindiener"}, {"ActorNaam": "K. Indiener", "ActorFractie": "PRO", "Relatie": "Indiener"}],
             "Kamerstukdossier": [{"Nummer": 36999, "Toevoeging": None, "Titel": "x"}],
             "Document": [{"Id": "d0", "DocumentNummer": "2026D0", "Soort": "Brief", "Datum": "2026-05-05T00:00:00Z", "ContentType": "application/pdf"},
                          {"Id": "d1", "DocumentNummer": "2026D1", "Soort": "Initiatiefnota", "Datum": "2026-05-04T00:00:00Z", "ContentType": "application/pdf"}]},
            {"Id": "z2", "Nummer": "2026Z2", "Onderwerp": "Initiatiefnota over het huisdierenbeleid", "GestartOp": "2026-05-06T00:00:00Z", "ZaakActor": [], "Kamerstukdossier": [], "Document": []}]


documenten.odata = _odata_in
_ina = documenten.initiatiefnotas("2026-01-01", [{"Nummer": "N1", "Datum": "2026-06-01T10:00:00", "agendapunten": [{"stukken": [{"zaak": "2026Z1"}]}]}])
documenten.odata = _oud
gelijk([(i["id"], [x["naam"] for x in i["indieners"]], i["document"]["docId"], i["kamerstuk"], i["activiteiten"]) for i in _ina],
       [("2026Z1", ["K. Indiener", "B. Medeindiener"], "d1", "36999", ["N1"])], "initiatiefnota's: selectie, indieners, document, notaoverleg")

# AMvB's: alleen "Besluit van" met een trefwoord; onderwerp en gewijzigd besluit uit de titel
gelijk([documenten.amvb_delen(t) for t in [
    "Besluit van 17 november 2026 tot wijziging van het Besluit energieprestatievergoeding huur in verband met de afschaffing van de salderingsregeling",
    "Besluit van 7 juli 2026, houdende wijziging van het Besluit activiteiten leefomgeving en van het Besluit kwaliteit leefomgeving in verband met de bescherming van de wolf [KetenID WGK027882]",
    "Besluit van 9 juli 2026, houdende wijziging van het Omgevingsbesluit in verband met de aanwijzing van projecten [KetenID WGK026824]",
    "Besluit van 17 november 2026, houdende vaststelling van het tijdstip van inwerkingtreding van de Wet X"]],
    [("wijziging van het Besluit energieprestatievergoeding huur in verband met de afschaffing van de salderingsregeling", "Besluit energieprestatievergoeding huur"),
     ("wijziging van het Besluit activiteiten leefomgeving en van het Besluit kwaliteit leefomgeving in verband met de bescherming van de wolf", "Besluit activiteiten leefomgeving"),
     ("wijziging van het Omgevingsbesluit in verband met de aanwijzing van projecten", "Omgevingsbesluit"),
     ("vaststelling van het tijdstip van inwerkingtreding van de Wet X", None)], "AMvB: onderwerp en besluit")
_sru = documenten.sru
documenten.sru = lambda q: [{"id": "stb-1", "titel": "Besluit van 1 mei 2026 tot wijziging van het Besluit klimaat", "datum": "2026-05-02", "url": "u1"},
                          {"id": "stb-2", "titel": "Wet van 1 mei 2026 tot wijziging van de Klimaatwet", "datum": "2026-05-02", "url": "u2"},
                          {"id": "stb-3", "titel": "Besluit van 1 mei 2026 tot wijziging van het Besluit kinderopvang", "datum": "2026-05-02", "url": "u3"}]
_am = documenten.amvbs("2025-11-12", S)
documenten.sru = _sru
gelijk([(a["id"], a["sectoren"], a["besluit"], a["link"]) for a in _am], [("stb-1", ["klimaat"], "Besluit klimaat", "u1")], "AMvB's: selectie")

# petities: titel en organisatie uit het onderwerp
gelijk([documenten.petitie_delen(t) for t in [
    "Petitie WISE inzake ETS-rechten van Amercentrale",
    "Petitie \"Gelijk speelveld energie-intensieve industrie in Europa\" namens de Industriecoalitie",
    "Petitie 'Bescherm onze gezondheid: stop PFAS nu!' door DeGoedeZaak met brede coalitie ",
    "Petitie over informatie-integriteit klimaat door Betrouwbare Klimaatinfo",
    "Petitie \u2018Ondersteun de transitie naar duurzame mobiliteit\u2019 door Grond voor Verandering",
    "Petitie 'Manifest Netto Natuurwinst ' door een alliantie van grote Nederlandse bedrijven"]],
    [("ETS-rechten van Amercentrale", "WISE"), ("Gelijk speelveld energie-intensieve industrie in Europa", "Industriecoalitie"),
     ("Bescherm onze gezondheid: stop PFAS nu!", "DeGoedeZaak"), ("informatie-integriteit klimaat", "Betrouwbare Klimaatinfo"),
     ("Ondersteun de transitie naar duurzame mobiliteit", "Grond voor Verandering"), ("Manifest Netto Natuurwinst", None)], "petitie_delen")
documenten.odata = lambda naam, params, max_pages=None: [
    {"Nummer": "P1", "Onderwerp": "Petitie WISE inzake klimaat", "Datum": "2026-02-01T10:00:00Z", "Status": "Uitgevoerd", "Voortouwnaam": "Vaste commissie voor X", "Voortouwafkorting": "ZZ"},
    {"Nummer": "P2", "Onderwerp": "Petitie over huisdieren", "Datum": "2026-02-02T10:00:00Z", "Status": "Uitgevoerd", "Voortouwnaam": "Vaste commissie voor Y", "Voortouwafkorting": "ZZ"}]
_pe = documenten.petities("2025-11-12")
documenten.odata = _oud
gelijk([(x["id"], x["organisatie"], x["commissie"], x["link"].endswith("details?id=P1")) for x in _pe], [("P1", "WISE", "Vaste commissie voor X", True)], "petities: selectie")

# datum_uit_tekst en kies_activiteit (gedeeld door pp_koppel en verslag_koppel)
gelijk([documenten.datum_uit_tekst(x) for x in ("d.d. 11 maart 2026", "gehouden op 5 December 2025, over X", "geen datum", None)], ["2026-03-11", "2025-12-05", None, None], "datum_uit_tekst")
_ka = lambda n, o: {"Nummer": n, "Onderwerp": o}
_k = [_ka("A", "Stikstof en landbouw"), _ka("B", "Klimaat en energie transitie"), _ka("C", "Klimaat en energie transitie")]
gelijk(documenten.kies_activiteit(_k, "klimaat energie")["Nummer"], "B", "kies_activiteit: eerste bij gelijke stand")
gelijk(documenten.kies_activiteit(_k, "klimaat"), None, "kies_activiteit: één woord gemeen is te weinig")
gelijk(documenten.kies_activiteit([_ka("A", "Water")], "water")["Nummer"], "A", "kies_activiteit: onderwerp van één woord")
gelijk(documenten.kies_activiteit(_k, "briefing klimaat energie", ("briefing",))["Nummer"], "B", "kies_activiteit: stopwoord")
gelijk(documenten.kies_activiteit([_ka("A", "Herdruk")], "herdruk")["Nummer"], "A", "kies_activiteit: zonder stopwoord telt het woord")
gelijk(documenten.kies_activiteit([_ka("A", "Herdruk")], "x", ("herdruk",), nul_ok=True, stop_ook_act=True)["Nummer"], "A", "kies_activiteit: nul gemeen met nul_ok")
gelijk(documenten.kies_activiteit([_ka("A", "Herdruk")], "x", ("herdruk",), stop_ook_act=True), None, "kies_activiteit: nul gemeen zonder nul_ok")
gelijk(documenten.per_dag_van([{"Soort": "Hoorzitting", "Datum": "2026-03-11T10:00:00Z", "Nummer": 1}, {"Soort": "Debat", "Datum": "2026-03-11T10:00:00Z"}, {"Soort": "Hoorzitting"}], ("Hoorzitting",)),
       {"2026-03-11": [{"Soort": "Hoorzitting", "Datum": "2026-03-11T10:00:00Z", "Nummer": 1}]}, "per_dag_van")

# inbreng bij gevolgde wetsvoorstellen van een andere commissie
_ib = lambda soort, *nrs: {"Soort": soort, "Agendapunt": [{"Zaak": [{"Nummer": n} for n in nrs]}]}
_wet = {"2026Z1": ["ruimte-mobiliteit"], "2026Z2": ["klimaat-energie"]}
gelijk(fetch_tk.inbreng_sectoren(_ib("Inbreng verslag", "2026Z1"), _wet), ["ruimte-mobiliteit"], "inbreng: gevolgde wet")
gelijk(fetch_tk.inbreng_sectoren(_ib("Inbreng verslag", "2026Z1", "2026Z2", "X"), _wet), ["klimaat-energie", "ruimte-mobiliteit"], "inbreng: twee wetten")
gelijk(fetch_tk.inbreng_sectoren(_ib("Inbreng verslag", "X"), _wet), [], "inbreng: wet niet gevolgd")
gelijk(fetch_tk.inbreng_sectoren(_ib("Commissiedebat", "2026Z1"), _wet), [], "inbreng: geen inbreng")
gelijk(fetch_tk.inbreng_sectoren({"Soort": "Inbreng verslag"}, _wet), [], "inbreng: zonder agendapunten")

# komende procedurevergaderingen van brede commissies
_pv = lambda c, d: {"Voortouwafkorting": c, "Datum": d}
_kc = {"komendAltijd": ["LVVN", "I&W"]}
gelijk([fetch_tk.komende_pv(_pv("LVVN", "2027-01-13T09:00:00Z"), _kc, "2026-12-15"), fetch_tk.komende_pv(_pv("LVVN", "2026-12-15T09:00:00Z"), _kc, "2026-12-15"),
        fetch_tk.komende_pv(_pv("LVVN", "2026-12-10T09:00:00Z"), _kc, "2026-12-15"), fetch_tk.komende_pv(_pv("FIN", "2027-01-13T09:00:00Z"), _kc, "2026-12-15"),
        fetch_tk.komende_pv(_pv("LVVN", None), _kc, "2026-12-15"), fetch_tk.komende_pv(_pv("LVVN", "2027-01-13"), {}, "2026-12-15")],
       [True, True, False, False, False, False], "komende_pv")

# algemene punten van een procedurevergadering: blijven altijd, ook met een zaak, maar houden een vergadering niet vast
AP = fetch_tk.algemeen_punt
_rx = fetch_tk.regex(fetch_tk.CONFIG["procedurevergaderingen"]["algemenePunten"])
_zv = [{"Soort": "Verzoek bij commissie-regeling van werkzaamheden"}]
gelijk([AP({"Onderwerp": "Overig", "Zaak": _zv}, _rx), AP({"Onderwerp": "Commissie-regeling van werkzaamheden"}, _rx),
        AP({"Onderwerp": "Verzoeken voor de regeling van werkzaamheden"}, _rx),
        AP({"Onderwerp": "Nota van wijziging inzake Wijziging van de begrotingsstaten van Defensie"}, _rx),
        AP({"Onderwerp": "Reactie op het verzoek van het lid X, gedaan tijdens de regeling van werkzaamheden"}, _rx)],
       [True, True, True, True, False], "algemeen_punt")
_ap = lambda v, o, *zaken: {"Volgorde": v, "Onderwerp": o, "Zaak": [dict(z) for z in zaken], "Besluit": []}
_zk = lambda n, soort="Brief", docs=(): {"Nummer": n, "Soort": soort, "Document": list(docs)}
_pva = lambda nr, *punten: {"Id": nr, "Nummer": nr, "Soort": "Procedurevergadering", "Voortouwafkorting": "BiZa", "Datum": "2026-12-01T10:00:00Z", "Status": "Uitgevoerd", "Agendapunt": list(punten)}
_alg = _ap(1, "Commissie-regeling van werkzaamheden", {**_zk("Z1", "Verzoek bij commissie-regeling van werkzaamheden"), "Document": [{"DocumentNummer": "2026D1", "Soort": "Brief", "Datum": "2026-12-01"}]})
_oud_odata = fetch_tk.odata
fetch_tk.odata = lambda naam, params, max_pages=None: [_pva("A1", _alg, _ap(2, "Begrotingsstaten Defensie", _zk("Z2"))),
                                                       _pva("A2", _alg, _ap(2, "Begrotingsstaten Defensie", _zk("Z2")), _ap(3, "Verzoek over zaak Z3", _zk("Z3")))]
_pv = fetch_tk.procedurevergaderingen({"BiZa": ["ruimte-mobiliteit"]}, "2026-09-01", {"Z3"}, S)
fetch_tk.odata = _oud_odata
gelijk([(a["Nummer"], [p["volgorde"] for p in a["agendapunten"]]) for a in _pv], [("A2", [1, 2, 3])], "procedurevergadering: alleen algemene punten valt weg, met een gevolgde zaak blijft alles")
gelijk(_pv[0]["agendapunten"][0]["link"], "https://www.tweedekamer.nl/kamerstukken/detail?id=Z1&did=2026D1", "punt met link")
gelijk(_pv[0]["agendapunten"][1]["link"], None, "punt zonder documenten: geen link")
gelijk(all(p["stukken"] == [] for p in _pv[0]["agendapunten"]), True, "punten vullen stukken niet")

# kies_doc: de brief gaat voor; anders het nieuwste stuk dat geen bijlage is; anders None
_d = lambda n, soort, datum: {"DocumentNummer": n, "Soort": soort, "Datum": datum}
gelijk([(fetch_tk.kies_doc(x) or {}).get("DocumentNummer") for x in (
    [_d("a", "Bijlage", "2026-12-03"), _d("b", "Brief regering", "2026-12-01"), _d("c", "Brief commissie", "2026-12-02")],
    [_d("a", "Bijlage", "2026-12-03"), _d("b", "Motie", "2026-12-01"), _d("c", "Nota", "2026-12-02")],
    [_d("a", "Bijlage", "2026-12-03")], [])], ["b", "c", "a", None], "kies_doc")

# dinsdagen in de plenaire zaal: alleen dinsdag, aantallen per onderdeel, video van Debat Direct
_zs = lambda *n: [{"Nummer": x, "Soort": "Motie" if x[0] == "M" else "Amendement" if x[0] == "A" else "Overig"} for x in n]
_pa = lambda nr, soort, datum, eind, *punten: {"Nummer": nr, "Soort": soort, "Datum": datum, "Eindtijd": eind, "Status": "Gepland",
                                               "Agendapunt": [{"Volgorde": i + 1, "Onderwerp": f"punt {i + 1}", "Noot": None, "Zaak": z} for i, z in enumerate(punten)]}
_dd = lambda naam, soort, start, slug: {"name": naam, "debateType": soort, "startsAt": start, "slug": slug, "debateDate": "2026-12-15", "categoryIds": ["overig"], "locationId": "plenaire-zaal"}
_deb = [_dd("Regeling van werkzaamheden (stemmingen)", "Regeling van werkzaamheden", "2026-12-15T15:03:33+0100", "regeling-15-03"),
        _dd("Regeling van werkzaamheden", "Regeling van werkzaamheden", "2026-12-15T15:51:11+0100", "regeling-15-51"),
        _dd("Vragenuur", "Vragenuur", "2026-12-15T14:00:13+0100", "vragenuur-14-01"),
        {**_dd("Vragenuur", "Vragenuur", "2026-12-15T14:00:13+0100", "ander"), "locationId": "andere-zaal"}]
gelijk([documenten.kies_video(_deb, "Regeling van werkzaamheden", "15:30"), documenten.kies_video(_deb, "Vragenuur", ""), documenten.kies_video(_deb, "Stemmingen", "15:00")],
       ["https://debatdirect.tweedekamer.nl/2026-12-15/overig/plenaire-zaal/regeling-15-51", "https://debatdirect.tweedekamer.nl/2026-12-15/overig/plenaire-zaal/vragenuur-14-01", None], "kies_video")
documenten.odata = lambda naam, params, max_pages=None: [
    _pa("V1", "Vragenuur", "2026-12-15T14:00:00+01:00", "2026-12-15T15:00:00+01:00", _zs("Z1", "Z2", "Z3")),
    _pa("S1", "Stemmingen", "2026-12-15T15:00:00+01:00", "2026-12-15T15:30:00+01:00", _zs("M1", "M2"), _zs("M1", "A1", "Z9")),
    _pa("R1", "Regeling van werkzaamheden", "2026-12-15T15:30:00+01:00", "2026-12-15T16:00:00+01:00", _zs("Z5"), []),
    _pa("R2", "Regeling van werkzaamheden", "2026-12-16T00:00:00+01:00", "2026-12-16T23:59:00+01:00", [])]  # woensdag
_dd_oud = documenten.debatdirect
documenten.debatdirect = lambda dag: _deb
_dg = documenten.plenaire_dinsdagen("2026-09-01", [])
documenten.debatdirect = _dd_oud
documenten.odata = _oud_odata
gelijk([(d["datum"], [(x["soort"], x["tijd"], x["eind"], x["aantal"], bool(x["video"])) for x in d["delen"]]) for d in _dg],
       [("2026-12-15", [("Vragenuur", "14:00", "15:00", 3, True), ("Stemmingen", "15:00", "15:30", 3, False), ("Regeling van werkzaamheden", "15:30", "16:00", 2, True)])],
       "plenaire dinsdagen: alleen dinsdag, aantallen en video")
gelijk([len(x["punten"]) for x in _dg[0]["delen"]], [0, 0, 2], "plenaire dinsdagen: punten alleen bij de regeling")

print("\n".join(fouten) if fouten else "pipelinetest: goed")
sys.exit(1 if fouten else 0)
