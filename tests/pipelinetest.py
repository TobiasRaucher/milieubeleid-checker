#!/usr/bin/env python3
"""Test van de bouwstenen van de pipeline zonder netwerk: Kamerstuknummers, sectoren, uitslag, stemming, selectie van
  wetsvoorstellen en stukken, en opnieuw proberen.
  python3 tests/pipelinetest.py"""
import json
import sys
import urllib.error
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))
import activiteiten  # noqa: E402
import bron  # noqa: E402
import documenten  # noqa: E402
import europa  # noqa: E402
import fetch_tk  # noqa: E402
import kalender  # noqa: E402
import kamerleden  # noqa: E402
import kamerstuk  # noqa: E402
import raadvanstate  # noqa: E402
import selectie  # noqa: E402
import stukken  # noqa: E402
import teksten  # noqa: E402
import uitvoer  # noqa: E402
import volledig  # noqa: E402
import woo  # noqa: E402
import zaken  # noqa: E402

bron.print = lambda *a, **k: None  # log() stil: alleen de uitslag telt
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
S, St = selectie.Sectoren(cfg), selectie.Sectoren(cfg, stukken=True)
gelijk(S.op_dossier({"36169"}), ["klimaat"], "vast dossier")
gelijk(S.op_dossier({"21501", "21501-33"}), [], "breed dossier zonder trefwoord")
gelijk(S.voor({"21501-33"}, "over water en klimaat"), ["klimaat", "water"], "trefwoord, volgorde van config")
gelijk(St.op_dossier({"32813"}), ["klimaat"], "stukDossier telt bij stukken")
gelijk(S.op_dossier({"32813"}), [], "stukDossier telt niet bij zaken")
gelijk(S.met_ministeries([], ["Klimaat en Groene Groei"], {"Klimaat": "klimaat", "Water": "onbekend"}), ["klimaat"], "altijdMinisteries")

# trefwoorden in config.json: brieven die er tot 23 dec 2026 niet op stonden, en titels die er niet in horen
_sc = selectie.Sectoren(selectie.CONFIG)
for _titel, _wel in {
    "Implementatie Richtlijn Industriële Emissies (Rie)": True, "Kabinetsreactie op het Rli-rapport Grond voor verbetering": True,
    "RED-III: Verlenging brandstoftransitieverplichting": True, "Mariene Strategie Deel 2: KRM Monitoringprogramma 2026": True,
    "Onderhandelaarsakkoord overname ZEH Energy": True, "Verzamelbrief omgevingsveiligheid 2026": True, "Stand van zaken Selibon": True,
    "Het bericht dat omwonenden van het azc in Lochem 1.000 euro krijgen": False, "Verzamelbrief dierenwelzijn": False,
}.items():
    gelijk(bool(_sc.op_trefwoord(_sc.schoon(_titel))), _wel, f"trefwoord: {_titel}")

# uitslag: het laatste besluit met een uitkomst telt
gelijk(zaken.uitslag([{"tekst": "Aangehouden.", "datum": "2026-10-01"}, {"tekst": "Verworpen.", "datum": "2026-11-17"}]), "verworpen", "uitslag")
gelijk(zaken.uitslag([]), "in behandeling", "geen uitslag")
gelijk(zaken.uitslag([{"tekst": "Overgenomen.", "datum": "2026-10-08"}]), "overgenomen", "uitslag: overgenomen door het kabinet")

# stemming: de eerstvolgende geplande gaat voor, anders de laatst gehouden
v = "2026-11-20"
gelijk([activiteiten.stemming_gaat_voor(d, o, v) for d, o in [("2026-11-10", None), ("2026-11-25", "2026-11-10"), ("2026-11-24", "2026-11-25"),
        ("2026-11-12", "2026-11-10"), ("2026-11-12", "2026-11-25")]], [True, True, True, True, False], "stemming_gaat_voor")

# wetsvoorstel: uitgesloten Kamerstuk nooit, vast dossier of voortouw wel, anders een trefwoord in de titel
wet = lambda nr, titel="", voortouw=None: {"Kamerstukdossier": [{"Nummer": nr}], "Titel": titel, "ZaakActor": [{"ActorAfkorting": voortouw}]}
kies = lambda z: zaken.kies_wet(z, S, {"99999"}, {}, {"KGG": "water"}, None)
gelijk([kies(wet(36169)), kies(wet(99999, "klimaat")), kies(wet(1, "", "KGG")), kies(wet(2, "over klimaat")), kies(wet(3, "over belasting"))],
       [["klimaat"], [], ["water"], ["klimaat"], []], "kies_wet")

# een zaak die via twee sectoren binnenkomt, krijgt beide (ook via een zoekterm)
alle = {}
zaken.met_sector(alle, {"id": "a", "sectoren": ["klimaat"]}, "klimaat")
zaken.met_sector(alle, {"id": "a", "sectoren": ["water"], "zoekterm": "x"}, "water")
gelijk(alle, {"a": {"id": "a", "sectoren": ["klimaat", "water"]}}, "met_sector")

# Kamerbrieven en -vragen
doc = lambda soort, functie, onderwerp="Brief over klimaat": {"Soort": soort, "Onderwerp": onderwerp, "DocumentNummer": "D1", "Volgnummer": 3,
    "DocumentActor": [{"Relatie": "Eerste ondertekenaar", "Functie": functie, "ActorNaam": "X"}], "Kamerstukdossier": [{"Nummer": 36169}], "Zaak": [{"Nummer": "Z1"}]}
gelijk(stukken.stuk_uit_document(doc("Brief regering", "voorzitter van de commissie"), St, None, {}), None, "brief van een commissievoorzitter")
b = stukken.stuk_uit_document(doc("Brief regering", "minister van Klimaat en Groene Groei"), St, None, {})
gelijk((b["ministerie"], b["sectoren"], b["kamerstuk"]), ("Klimaat en Groene Groei", ["klimaat"], "36169-3"), "brief van een minister")
fv = doc("Verslag houdende een lijst van vragen en antwoorden", "voorzitter van de vaste commissie")
fv["Kamerstukdossier"] = [{"Nummer": 37020, "Titel": "Vaststelling van de begrotingsstaten"}]
fv["Zaak"] = fv_zaak = [{"Nummer": "Z2", "ZaakActor": [{"Relatie": "Indiener", "Functie": "minister van Klimaat en Groene Groei", "ActorNaam": "Y"}]}]
fv = stukken.stuk_uit_document(fv, St, None, {})
gelijk(fv["onderwerp"], "Vragen en antwoorden over vaststelling van de begrotingsstaten", "feitelijke vragen: onderwerp uit het dossier")
zd = doc("Verslag houdende een lijst van vragen en antwoorden", "voorzitter", "37060-J Verslag houdende een lijst van vragen en antwoorden inzake Wijziging van het Deltafonds ")
zd["Kamerstukdossier"] = []; zd["Zaak"] = fv_zaak
gelijk(stukken.stuk_uit_document(zd, St, None, {"Klimaat en Groene Groei": "klimaat"})["onderwerp"], "Vragen en antwoorden over wijziging van het Deltafonds", "feitelijke vragen zonder dossier")
gelijk((fv["ministerie"], fv["ondertekenaar"], fv["link"]), ("Klimaat en Groene Groei", "Y", "https://www.tweedekamer.nl/kamerstukken/detail?id=Z2&did=D1"), "feitelijke vragen: ministerie van de indiener")
so = doc("Verslag van een schriftelijk overleg", "voorzitter", "Verslag van een schriftelijk overleg over de geannoteerde agenda Milieuraad")
so["Zaak"] = [{"Nummer": "Z3", "ZaakActor": [{"Relatie": "Gericht aan", "Functie": "minister van Klimaat en Groene Groei", "ActorNaam": "Z"}]}]
so = stukken.stuk_uit_document(so, St, None, {})
gelijk((so["onderwerp"], so["ministerie"], so["ondertekenaar"]), ("De geannoteerde agenda Milieuraad", "Klimaat en Groene Groei", "Z"), "schriftelijk overleg: onderwerp en ministerie")
mv = doc("Mondelinge vragen", "voorzitter")
mv["Zaak"] = [{"Nummer": "Z1", "ZaakActor": [{"Relatie": "Gericht aan", "Functie": "minister van Klimaat en Groene Groei", "ActorNaam": "Z"}]}]
mv = stukken.stuk_uit_document(mv, St, None, {})
gelijk((mv["soort"], mv["ministerie"], stukken.vraag_of_antwoord("Mondelinge vragen")), ("Mondelinge vragen", "Klimaat en Groene Groei", True), "mondelinge vraag is een vraag")
paar = stukken.koppel_vraag_antwoord([{"zaak": "Z", "soort": "Schriftelijke vragen", "sectoren": []}, {"zaak": "Z", "soort": "Antwoord schriftelijke vragen", "sectoren": ["water"]}])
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
M = selectie.ministerie_uit_functie
gelijk([M("minister van Klimaat en Groene Groei"), M("minister-president"), M("Tweede Kamerlid"), M(None),
        M("voorzitter van de vaste commissie voor Financiën"), M("minister voor de Volkshuisvesting"), M("minister voor Natuur en Stikstof"), M("minister van Volkshuisvesting en Ruimtelijke Ordening")],
       ["Klimaat en Groene Groei", "Algemene Zaken", None, None, None, "Volkshuisvesting", "Landbouw, Natuur en Voedselkwaliteit", "Volkshuisvesting en Ruimtelijke Ordening"], "ministerie_uit_functie")

# samenvoegen in main(): uitstel bij Kamervragen, stemmingen alleen van gevolgde zaken
vr = [{"soort": "Schriftelijke vragen", "zaak": "Z1"}, {"soort": "Brief regering", "zaak": "Z1"}]
stukken.voeg_uitstel_toe(vr, {"Z1": [{"datum": "2026-11-01"}]})
gelijk(["uitstel" in x for x in vr], [True, False], "uitstel alleen bij de vraag")
gelijk(fetch_tk.alleen_gevolgd({"Z1": "2026-12-01", "Z2": "2026-12-02"}, [{"nummer": "Z1"}]), {"Z1": "2026-12-01"}, "stemmingen van gevolgde zaken")

# bij welk debat een motie is ingediend: het debat gaat voor Stemmingen; alleen Stemmingen geeft de tekst; niets geeft None
K = zaken.kies_ingediend_bij
ap = lambda o, soort=None, d="2026-11-26T10:00:00Z", nr="A1": {"Onderwerp": o, "Activiteit": {"Nummer": nr, "Soort": soort, "Onderwerp": "X ", "Datum": d} if soort else None}
gelijk(K([ap("Moties ingediend bij de Vaststelling van", "Stemmingen", "2026-12-01T10:00:00Z", "A9"), ap("Moties ingediend tijdens het debat", "Plenair debat (wetgeving)")]),
       {"Nummer": "A1", "Soort": "Plenair debat (wetgeving)", "Onderwerp": "X", "Datum": "2026-11-26T10:00:00Z",
        "tkLink": "https://www.tweedekamer.nl/debat_en_vergadering/plenaire_vergaderingen/details/activiteit?id=A1"}, "ingediend bij: debat gaat voor Stemmingen")
gelijk(K([ap("Moties ingediend bij het tweeminutendebat X", "Stemmingen")]), {"tekst": "Moties ingediend bij het tweeminutendebat X"}, "ingediend bij: alleen Stemmingen")
gelijk([K([]), K([ap("Moties ingediend tijdens het debat")])], [None, None], "ingediend bij: niets")
# alleen agendapunten "Moties ingediend ...": een amendement dat is ingetrokken of een aangehouden motie bij de Regeling niet
gelijk(K([ap("Ingetrokken amendement", "Plenair debat (wetgeving)"), ap("Opnieuw aanhouden moties", "Regeling van werkzaamheden")]), None, "ingediend bij: ander agendapunt")
# gewijzigde motie: het debat van de motie die ze vervangt, uit onze zaken of anders bij de Kamer gevraagd
_oud_odata = zaken.odata
zaken.odata = lambda entity, params, **k: [{"Agendapunt": [ap("Moties ingediend tijdens het debat", "Plenair debat", nr="A7")]}] if "'M8'" in params["$filter"] else []
_tekst = {"tekst": "Moties ingediend bij X"}
_mos = [{"nummer": "M1", "ingediendBij": {"Nummer": "A1"}}, {"nummer": "M2", "vervangt": "M1", "ingediendBij": _tekst}, {"nummer": "M3", "vervangt": "M8", "ingediendBij": _tekst},
        {"nummer": "M4", "vervangt": "M9", "ingediendBij": _tekst}, {"nummer": "M5", "ingediendBij": _tekst}]
zaken.origineel_debat(_mos)
zaken.odata = _oud_odata
gelijk([z["ingediendBij"].get("Nummer") for z in _mos], ["A1", "A1", "A7", None, None], "origineel_debat")
gelijk(bron.tk_link("A1", False), "https://www.tweedekamer.nl/debat_en_vergadering/commissievergaderingen/details?id=A1", "tk_link commissie")

# status uit het onderwerp: de Kamer past de titel eerder aan dan de Status
gelijk([activiteiten.act_status({"Status": "Gepland", "Onderwerp": o}) for o in (
    "Verduurzaming Industrie (VERPLAATST NAAR 13 januari 2027 vanwege plenair debat)", "Mestbeleid  TOT NADER ORDER UITGESTELD",
    "Externe veiligheid - omgezet in een schriftelijk overleg", "GEANNULEERD - Aanwijzen van Natura 2000-gebied", "Kernenergie ")]
    + [activiteiten.act_status({"Status": "Uitgevoerd", "Onderwerp": "Wadden - verplaatst naar 8 oktober 2026"})],
    ["Verplaatst", "Verplaatst", "Geannuleerd", "Geannuleerd", "Gepland", "Uitgevoerd"], "act_status")

# relevantiepoort: wat niet relevant is gaat eruit, een vraag met haar antwoord samen
zs = {"Z1": {"nummer": "Z1"}, "Z2": {"nummer": "Z2"}}
st = [{"id": "D1", "zaak": "Z9", "soort": "Schriftelijke vragen"}, {"id": "D2", "zaak": "Z9", "soort": "Antwoord schriftelijke vragen"}, {"id": "D3", "zaak": "Z8", "soort": "Brief regering"}]
uit = fetch_tk.relevantiepoort(zs, st, [], {"zaak:Z2", "stuk:D1"})
gelijk([sorted(uit[0]), [x["id"] for x in uit[1]], uit[3]], [["Z1"], ["D3"], {"zaken": 1, "stukken": 2, "verzoeken": 0}], "relevantiepoort")
gelijk(list(fetch_tk.relevantiepoort({"b": {"nummer": "B", "vervangt": "A"}, "c": {"nummer": "C"}}, [], [], {"zaak:A"})[0]), ["c"], "relevantiepoort: ook de gewijzigde versie")
# Sectoren.schoon: namen van indieners tellen niet als trefwoord
gelijk(S.schoon("Motie van het lid Klimaat over water"), "water", "schoon zonder indiener")

# schrijf(): een lege lijst laat het bestand staan en telt wat erin staat
import tempfile  # noqa: E402
with tempfile.TemporaryDirectory() as d:
    uitvoer.OUT = Path(d)
    gelijk([uitvoer.schrijf("x.json", [1, 2]), uitvoer.schrijf("x.json", []), uitvoer.schrijf("y.json", [])], [2, 2, 0], "schrijf telt het bestand")
    gelijk(uitvoer.bewaar("x.json", "kapot", lambda: 1 / 0), 2, "bewaar: mislukte stap laat het bestand staan")
    uitvoer.FOUTEN.clear()
    # teksten: een run met fouten gooit de teksten van ontbrekende zaken niet weg; een goede run wel
    T = fetch_tk.teksten
    T.OUT = Path(d) / "teksten.json"
    T.OUT.write_text('{"M1": {"bron": "ob"}}', encoding="utf-8")
    T.bijwerken([], True)
    gelijk(json.loads(T.OUT.read_text(encoding="utf-8")), {"M1": {"bron": "ob"}}, "teksten: bewaard bij fouten")
    T.bijwerken([])
    gelijk(json.loads(T.OUT.read_text(encoding="utf-8")), {}, "teksten: opgeschoond zonder fouten")

# een hele run waarin steeds één stap mislukt: elk bestand blijft gelijk aan dat van een run zonder fouten (22 dec 2026)
def _wet(nr, dossier):
    return {"id": nr, "nummer": nr, "soort": "Wetgeving", "titel": nr, "onderwerp": nr, "gestartOp": "2026-10-01", "uitslag": "aangenomen", "besluiten": [],
            "dossiers": [{"nummer": dossier, "toevoeging": None, "titel": nr}], "sectoren": ["klimaat-energie"]}


def _act(nr, soort="Commissiedebat"):
    return {"Id": nr, "Nummer": nr, "Soort": soort, "Onderwerp": nr, "Datum": "2026-10-0" + nr[-1], "agendapunten": [], "sectoren": ["klimaat-energie"]}


def _nep_wetten(az, sect):
    az["W2"] = _wet("W2", 222)
    return {"222"}


def _nep_inbreng(az, aa, start):
    aa["I3"] = _act("I3", "Inbreng verslag")


def _nep_debatten(lijst):
    for z in lijst:
        z["debatten"] = [{"Nummer": "P1"}]


def _nep_ingediend(lijst):
    for z in lijst:
        z["ingediendBij"] = {"Nummer": "P1"}


def _nep_rapporten(lijst, pad):
    pad.write_text("{}", encoding="utf-8")


_ek = {"kamer": "Eerste Kamer", "soort": "Brief regering", "zaak": None, "datum": "2026-10-03"}
_pv8 = dict(_act("V4", "Procedurevergadering"), Voortouwafkorting="KGG",
            agendapunten=[{"voorstel": False, "besluiten": ["Behandelen."], "zaken": ["Z1"]}])
_nep = {
    "zaken": lambda f: [{"Id": "M1", "Nummer": "M1", "Soort": "Motie", "Onderwerp": "klimaat", "GestartOp": "2026-10-02"}],
    "activiteiten": lambda *a: [_act("A1")],
    "wetsvoorstellen": _nep_wetten, "breed_zoeken": lambda *a: None, "inbreng_bij_wetten": _nep_inbreng,
    "toezeggingen": lambda *a: [{"nummer": "T1"}], "stemmingen": lambda *a: {"M1": {"datum": "2026-10-06"}},
    "procedurevergaderingen": lambda *a: [json.loads(json.dumps(_pv8))], "wet_debatten": _nep_debatten, "ingediend_bij": _nep_ingediend,
    "eerste_kamer": lambda *a: ([dict(_ek, id="E1")], {"222": [dict(_ek, id="E2"), dict(_ek, id="S1", kamer="Staatsblad")]}),
    "wetstukken": lambda *a: {"222": [{"volgnummer": 1, "document": "D1"}]},
    **{n: (lambda *a, n=n: [{"id": n}]) for n in ("position_papers", "verslagen", "initiatiefnotas", "amvbs", "petities", "plenaire_dinsdagen")},
    "videos": lambda acts, *a: [a.update(video="V") for a in acts],
}
_nep_stukken = {
    "stukken": lambda *a: [{"id": "D1", "zaak": "Z1", "soort": "Schriftelijke vragen", "datum": "2026-10-02", "sectoren": []}],
    "uitstellen": lambda *a: {"Z1": [{"datum": "2026-10-20"}]}, "commissieverzoeken": lambda *a: [{"id": "C1", "zaak": "Z5"}],
    "begrotingsstukken": lambda *a: [{"id": "B1"}], "rapporten_uit_inhoud": _nep_rapporten,
}


# het adviescheck- en kalendercheck-bestand schrijven de stappen zelf; hier telt alleen wat er bij een fout met de data gebeurt
_nep_kal = {"kalender": lambda *a: [{"id": "WGK1"}]}
_nep_vol = {"debatten": lambda *a: {"gelezen": {}, "debatten": {"A1": {"versie": "Gecorrigeerd"}}}, "stukken": lambda *a: {"D1"}}
_nep_eu = {"europa": lambda *a: {"wetten": ["32000L0060"]}}
_nep_woo = {"woo": lambda *a: [{"id": "O1"}]}
_nep_leden = {"kamerleden": lambda *a: [{"id": "7"}]}
_nep_rvs = {"bij_amvbs": lambda lijst, *a: [x.update(advies={"dictum": "niet"}) for x in lijst]}


def _run(kapot=None):
    """main() in een map met de data van een goede run; kapot: de functie die mislukt. Geeft de bestanden (zonder meta.json) en het aantal fouten."""
    def stuk(*a):
        raise RuntimeError("geen antwoord")
    for doel, nep in ((fetch_tk, _nep), (stukken, _nep_stukken), (teksten, {"bijwerken": lambda *a: {}}), (kalender, _nep_kal), (raadvanstate, _nep_rvs), (volledig, _nep_vol), (europa, _nep_eu), (woo, _nep_woo), (kamerleden, _nep_leden)):
        for n, f in nep.items():
            setattr(doel, n, stuk if n == kapot else f)
    uitvoer.FOUTEN.clear()
    fetch_tk.main()
    n = len(uitvoer.FOUTEN)
    uitvoer.FOUTEN.clear()
    return {p.name: json.loads(p.read_text(encoding="utf-8")) for p in sorted(uitvoer.OUT.glob("*.json")) if p.name != "meta.json"}, n


_echt = [(doel, n, getattr(doel, n)) for doel, nep in ((fetch_tk, _nep), (stukken, _nep_stukken), (teksten, {"bijwerken": 0}), (kalender, _nep_kal), (raadvanstate, _nep_rvs), (volledig, _nep_vol), (europa, _nep_eu), (woo, _nep_woo), (kamerleden, _nep_leden)) for n in nep]
_log, bron.log = bron.log, lambda *a: None
fetch_tk.log = uitvoer.log = bron.log
with tempfile.TemporaryDirectory() as d:
    uitvoer.OUT = Path(d)
    _goed, _n = _run()
    gelijk((_n, [z["id"] for z in _goed["zaken.json"]], sorted(a["Id"] for a in _goed["activiteiten.json"]), len(_goed["wetstukken.json"]["222"]),
            [("besluiten" in x, "uitstel" in x) for x in _goed["stukken.json"] if x["id"] == "D1"]),
           (0, ["M1", "W2"], ["A1", "I3", "V4"], 3, [(True, True)]), "hele run zonder fouten")
    for _k in [*_nep, *_nep_stukken, *_nep_kal, *_nep_rvs, *_nep_vol, *_nep_eu, *_nep_woo, *_nep_leden]:
        for _p in uitvoer.OUT.glob("*.json"):
            _p.unlink()
        _run()
        _uit, _n = _run(_k)
        gelijk([n for n in _goed if _uit.get(n) != _goed[n]], [], f"mislukte stap {_k}: data van de vorige run blijft")
        gelijk(_n > 0, True, f"mislukte stap {_k}: staat in fouten")
for _doel, _n, _f in _echt:
    setattr(_doel, _n, _f)
bron.log = fetch_tk.log = uitvoer.log = _log

# video: zelfde zaal, dan de meeste woorden gemeen, dan de tijd; plenair nooit alleen op tijd
_dd = lambda naam, tijd, zaal="Plenaire zaal", soort="Commissiedebat": {"name": naam, "startsAt": f"2026-12-10T{tijd}:00+01:00", "locationName": zaal, "debateType": soort, "categoryIds": ["x"]}
_va = lambda ond, tijd="10:15", zaal="Plenaire zaal", soort="Commissiedebat": {"Onderwerp": ond, "Datum": f"2026-12-10T{tijd}:00+01:00", "zaal": zaal, "Soort": soort}
_dag = [_dd("Water", "10:15"), _dd("Landbouw- en Visserijraad", "10:40"), _dd("Netcongestie", "14:20", "Troelstrazaal"), _dd("Netcongestie", "14:00", "Groen van Prinstererzaal")]
gelijk([(d or {}).get("startsAt", "")[11:16] for d in (documenten.kies_debat(_dag, a) for a in [
    _va("Tweeminutendebat Landbouw- en Visserijraad d.d. 14 december"), _va("Tweeminutendebat Wadden"), _va("Leveringszekerheid", "14:00", "Troelstrazaal"), _va("Leveringszekerheid", "15:00", "Troelstrazaal")])],
       ["10:40", "", "14:20", ""], "video bij een vergadering")

# volledige teksten: Kamervragen met antwoord, en de spreekbeurten van een debat
gelijk([volledig.publicatie(x) for x in [{"id": "D", "publicatie": "ah-tk-1", "soort": "Antwoord"}, {"id": "D", "soort": "Schriftelijke vragen", "zaak": "Z1"}, {"id": "kst-1-A", "soort": "Brief regering"},
        {"id": "D", "soort": "Brief regering", "kamerstuk": "32813-1"}, {"id": "D", "soort": "Brief regering", "kamerstuk": None}]], ["ah-tk-1", "kv-tk-Z1", "kst-1-A", "kst-32813-1", None], "nummer van de publicatie")
gelijk(volledig.alineas(b"<x><kamervragen><kamervraagkop><tekstregel>weg</tekstregel></kamervraagkop><vraag><nr>Vraag 1</nr><al>Kent u <i>dit</i><noot><noot.al>weg</noot.al></noot>?</al></vraag>"
                        b"<antwoord><nr>Antwoord 1</nr><lijst><li><li.nr>a</li.nr><al>Ja.</al></li></lijst></antwoord></kamervragen></x>"),
       [["kop", "Vraag 1"], ["p", "Kent u dit?"], ["kop", "Antwoord 1"], ["p", "Ja."]], "tekst van een Kamervraag")
gelijk(volledig.alineas(b"<x><metadata/></x>"), None, "publicatie zonder tekst")
_wv = lambda naam, tekst, vz="false", na="": (f"<woordvoerder><spreker><fractie>SGP</fractie><aanhef>De heer</aanhef><verslagnaam>{naam}</verslagnaam></spreker><markeertijdbegin>2025-11-27T14:31:17</markeertijdbegin>"
                                       f"<isvoorzitter>{vz}</isvoorzitter><tekst>{tekst}</tekst>{na}</woordvoerder>")
gelijk(volledig.beurten(("<v xmlns='x'><activiteit><parlisid>A1</parlisid><activiteithoofd>"
                         + _wv("Vz", "<alinea><alineaitem>De <nadruk>voorzitter</nadruk>:</alineaitem><alineaitem>Welkom.</alineaitem></alinea>", "true")
                         + _wv("Flach", "<alinea><alineaitem>De heer <nadruk>Flach</nadruk> (SGP):</alineaitem><alineaitem>Dank.</alineaitem></alinea><alinea><alineaitem>Over water.</alineaitem></alinea>",
                               na="<draadboekfragment><tekst><alinea><alineaitem>verzoekt de regering</alineaitem></alinea></tekst></draadboekfragment>")
                         + "</activiteithoofd></activiteit><activiteit><activiteithoofd/></activiteit></v>").encode()),
       {"A1": [["De voorzitter", "", "14:31", ["Welkom."]], ["De heer Flach", "SGP", "14:31", ["Dank.", "Over water.", "verzoekt de regering"]]]}, "spreekbeurten")

# lange lijsten: na de eerste run alleen wat er is gewijzigd; verwijderd gaat eruit, en bij een fout komt alles opnieuw
with tempfile.TemporaryDirectory() as d:
    _oud, bron.GEHEUGEN, _vragen = (bron.odata, bron.GEHEUGEN), Path(d), []
    _par = {"$filter": "Verwijderd eq false and Soort eq 'X'", "$select": "Id,Datum", "$orderby": "Datum desc"}
    def _odata(entity, params, *a):
        _vragen.append(params["$filter"])
        if "ApiGewijzigdOp" not in params["$filter"]:
            return [{"Id": 1, "Datum": "2026-01-03"}, {"Id": 2, "Datum": "2026-01-02"}, {"Id": 3, "Datum": "2026-01-01"}]
        return [{"Id": 4, "Datum": "2026-01-04", "Verwijderd": False}, {"Id": 2, "Datum": "2026-01-02", "Verwijderd": True}, {"Id": 3, "Datum": "2026-01-01", "Verwijderd": False}]
    bron.odata = _odata
    gelijk([r["Id"] for r in bron.wijzigingen("E", _par, "Datum")], [1, 2, 3], "volledige run")
    bron.VOLLEDIG = False
    gelijk([r["Id"] for r in bron.wijzigingen("E", _par, "Datum")], [4, 1, 3], "alleen wijzigingen")
    gelijk(["ApiGewijzigdOp ge" in v for v in _vragen], [False, True], "vraag naar wijzigingen")
    next(Path(d).glob("*.gz")).write_bytes(b"kapot")
    gelijk([r["Id"] for r in bron.wijzigingen("E", _par, "Datum")], [1, 2, 3], "kapot geheugen: alles opnieuw")
    (bron.odata, bron.GEHEUGEN), bron.VOLLEDIG = _oud, True

# Wetgevingskalender: wat er uit een fiche komt, welke ontwerpen blijven en waar ze bij horen
_mp = lambda **m: "".join(f"<mijlpaal><mijlpaalTitel>{kalender_titel[k]}</mijlpaalTitel><mijlpaalDatum>{d}</mijlpaalDatum></mijlpaal>" for k, d in m.items())
kalender_titel = {**{v: k for k, v in kalender.STAPPEN.items()}, "tk": "Wetsvoorstel ingediend bij Tweede Kamer"}
_fiche = lambda extra="", **m: f'<f><departementEersteOndertekenaar>Ministerie van X</departementEersteOndertekenaar><opschrift>Op</opschrift>{_mp(**m)}{extra}</f>'.encode()
_f = kalender.fiche(_fiche('<d r="http://www.internetconsultatie.nl/6080"/><filename>36111.pdf</filename><n>36222</n><u>W17.26.00406/IV</u>', start="2026-01-02", bijRvS="2026-03-04"))
gelijk((_f["ministerie"], _f["nummers"], _f["adviezen"], _f["stappen"], _f["laatste"], _f["klaar"], _f["link"]),
       ("X", ["36222"], ["W17.26.00406/IV"], {"start": "2026-01-02", "bijRvS": "2026-03-04"}, "2026-03-04", False, "https://www.internetconsultatie.nl/6080"), "fiche")
gelijk(kalender.fiche(_fiche(tk="2026-01-01"))["klaar"], True, "fiche: al bij de Kamer")
gelijk([kalender.soort_uit_titel(t) for t in ["Wijziging Omgevingsbesluit en Omgevingsregeling", "Wijziging van Boek 5 van het Burgerlijk Wetboek (notificatieregeling)", "Subsidieregeling X op grond van de Wet Y", "Verzamelwet IenW", "Consultatiedocument lege boedel"]],
       ["Amvb", "Wet", "Regeling", "Wet", None], "soort uit de titel in de feed")
gelijk([kalender.zelfde(a, b) for a, b in [
    ("Luchthavenbesluit Rotterdam", "Voorhang Luchthavenbesluit Rotterdam"),
    ("Wijziging Besluit gewasbeschermingsmiddelen en biociden (alternatieven chemische middelen)", "Ontwerpbesluit wijziging Besluit gewasbeschermingsmiddelen en biociden in verband met beoordelingsmethoden en adviestaak"),
    ("Wijziging Besluit kwaliteit leefomgeving", "Wijziging Besluit kwaliteit leefomgeving en Besluit activiteiten leefomgeving")]], [True, False, False], "zelfde besluit")
gelijk([raadvanstate.keten(t) for t in ["[KetenID WGK26233]", "[KetenID WGK 26233]", "WGK026233", "geen"]], ["26233", "26233", "26233", None], "KetenID")
_rec = lambda soort, titel, fase="Voorbereiding": {"titel": titel, "soort": soort, "fase": fase, "gewijzigd": "2026-12-01", "milieu": True, "url": "u"}
_fs = {i: {"gewijzigd": "2026-12-01", **kalender.fiche(b)} for i, b in {
    "WGK01": _fiche("<n>36222</n>", start="2026-01-02", tk="2026-05-01"), "WGK02": _fiche(start="2026-11-01"), "WGK03": _fiche(start="2022-04-01"),
    "WGK04": _fiche(advies="2026-06-01"), "WGK05": _fiche("<u>W17.26.00999/IV</u>", advies="2026-06-01"), "WGK06": _fiche(eind="2026-10-01"), "WGK07": _fiche(start="2026-11-01")}.items()}
_kaart = {"WGK01": _rec("Wet", "Wet a", "Tweede Kamer"), "WGK02": _rec("Wet", "Klimaatwet b"), "WGK03": _rec("Wet", "Oud c"), "WGK04": _rec("Amvb", "Besluit d"), "WGK05": _rec("Amvb", "Besluit e"),
          "WGK06": _rec("Amvb", "Besluit dierwaardige veehouderij"), "WGK07": _rec("Wet", "Weg g")}
_oud = {n: getattr(kalender, n) for n in ("index", "fiches", "open_consultaties", "sru")}
kalender.index, kalender.fiches = lambda: _kaart, lambda k, pad: _fs
kalender.sru = lambda q: [{"id": "stb-1", "titel": "Besluit van 1 juli 2026 [KetenID WGK 4]", "datum": "2026-07-01"}]
_ic = lambda titel, link, **s: {"titel": titel, "kort": "", "link": link, "ministerie": None, "stappen": s}
kalender.open_consultaties = lambda: [_ic("Klimaatwet b", "https://x/b", start="2026-11-02", eind="2027-01-10"), _ic("Wijziging Omgevingsbesluit", "https://x/OB", start="2026-12-17", eind="2027-01-28"), _ic("Subsidieregeling klimaat", "https://x/s")]
_brief = {"id": "B1", "soort": "Brief regering", "onderwerp": "Voorhang ontwerp-AMvB dierwaardige veehouderij", "titel": None}
bron.log, _log = (lambda *a: None), bron.log
_k = kalender.kalender([{"soort": "Wetgeving", "dossiers": [{"nummer": 36222}], "titel": "Wet a"}], {}, [_brief], {"W17.26.00999/IV"}, fetch_tk.Sectoren(fetch_tk.CONFIG), {"kalender:WGK07"}, None, date(2026, 12, 22))
bron.log = _log
for _n, _v in _oud.items():
    setattr(kalender, _n, _v)
gelijk([(x["id"], x.get("kamerstuk"), x.get("brieven")) for x in _k], [("WGK01", "36222", None), ("ic-ob", None, []), ("WGK02", None, []), ("WGK06", None, ["B1"]), ("ic-s", None, [])],
       "kalender: gekoppeld, oud, in het Staatsblad, advies openbaar en niet relevant weg; brief en feed erbij")

# een gesloten consultatie blijft staan tot de kalender hem ook heeft (titel, adres, of een lopend fiche over hetzelfde); een lange titel wijkt voor de korte
_dicht = lambda i, titel, soort="Wet", datum="2026-12-01": {"id": "ic-" + i, "titel": titel, "opschrift": None, "soort": soort, "datum": datum}
gelijk([x["id"] for x in kalender.gesloten([_dicht("a", "Wet a"), _dicht("b", "Wet b"), _dicht("c", "Wet c"), _dicht("d", "Regeling a", "Regeling"), _dicht("e", "Wet e", datum="2020-01-01"), _dicht("f", "Wet f"),
                                            _dicht("g", "Wet dierwaardige veehouderij"), {"id": "WGK1", "titel": "x"}],
                                           {"ic-a"}, {"wetb": "", "regelinga": "Regeling a", "x": "Regels dierwaardige veehouderij"}, {"c"}, "2024-01-01")], ["ic-d", "ic-f"], "gesloten consultaties")
gelijk([x["link"] for x in kalender.niet_gekozen([_ic("Wet a", "https://x/a", start="2026-12-20"), _ic("Wet b", "https://x/b", start="2026-12-20"), _ic("Wet c", "https://x/c", start="2026-12-20"),
                                                  _ic("Wet d", "https://x/d", start="2026-12-01"), _ic("Wet e", "https://x/E", start="2026-12-20")],
                                                 [{"id": "ic-a", "link": "https://x/a", "titel": "z"}, {"id": "WGK1", "link": None, "titel": "Wet b"}, {"id": "WGK2", "kamerstuk": "1"}], {"kalender:ic-e"}, "2026-12-16")], ["https://x/c"], "niet gekozen consultaties")

gelijk([(x["stappen"], x["datum"]) for x in _k[1:3]], [({"start": "2026-12-17", "eind": "2027-01-28"}, "2026-12-17"), ({"start": "2026-11-02", "eind": "2027-01-10"}, "2026-11-02")],
       "kalender: begin en einde van internetconsultatie.nl")
# na de sluiting staat een consultatie niet meer in de lijst: het einde van de vorige run blijft; een afgerond fiche met dezelfde titel krijgt geen datums
gelijk([f["stappen"] for f in kalender.met_open_datums({"A": {"opschrift": None, "link": None, "stappen": {"start": "2026-11-27"}}, "B": {"opschrift": None, "link": None, "stappen": {}}},
                                                       {"A": _rec("Wet", "Wet a"), "B": _rec("Wet", "Wet b", "Tweede Kamer")}, [_ic("Wet b", "https://x/b", start="2026-12-01")], [{"id": "A", "stappen": {"eind": "2027-01-08"}}]).values()],
       [{"start": "2026-11-27", "eind": "2027-01-08"}, {}], "einde van een gesloten consultatie blijft staan")
_get, bron.get = bron.get, lambda url, **k: (b'\xef\xbb\xbf<consultaties><consultatie><titel>Kort</titel><url>https://x/AB</url><startdatum>17-12-2026</startdatum><einddatum></einddatum><departementen><departement>IenW</departement></departementen></consultatie></consultaties>'
    if url == kalender.OPEN else b'<rss><item><title>Lang</title><link>https://x/ab</link></item><item><title>Nieuw</title><link>https://x/n</link></item></rss>')
gelijk(kalender.open_consultaties(), [{"titel": "Lang", "kort": "Kort", "link": "https://x/ab", "ministerie": "Infrastructuur en Waterstaat", "stappen": {"start": "2026-12-17"}},
                                      {"titel": "Nieuw", "kort": "", "link": "https://x/n", "ministerie": None, "stappen": {}}], "open consultaties: titel uit de feed, datums uit de lijst")
bron.get = _get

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

# Kamerleden: één sleutel per naam (zelfde paren in tests/regelstest.js), perioden per fractie, adressen uit de lijst van de Kamer
gelijk([kamerleden.sleutel(n) for n in ("C.A. (Chris) Jansen", "I. Kostić", "S.C. Kröger, fungerend voorzitter van de vaste commissie", "J.M. Zwinkels woordvoerder", "D.J.G. Graus,")],
       ["c.a. jansen", "i. kostic", "s.c. kroger", "j.m. zwinkels", "d.j.g. graus"], "sleutel van een naam")
gelijk(kamerleden.sleutel("R.J. Dekker") == kamerleden.sleutel("S. Dekker"), False, "zelfde achternaam is niet dezelfde persoon")
_z = lambda van, tot, f: {"Van": van + "T00:00:00+01:00", "TotEnMet": tot and tot + "T00:00:00+01:00", "FractieZetel": {"Fractie": {"Afkorting": f}}}
gelijk([(f["fractie"], f["van"], f["tot"]) for f in kamerleden.fracties([_z("2026-01-20", None, "Groep Markuszower"), _z("2025-11-12", "2025-12-31", "PVV"), _z("2026-01-01", "2026-01-19", "PVV"), _z("2017-03-23", "2021-03-30", "PVV")])],
       [("PVV", "2017-03-23", "2021-03-30"), ("PVV", "2025-11-12", "2026-01-19"), ("Groep Markuszower", "2026-01-20", None)], "perioden: aansluitend in dezelfde fractie is één periode")
gelijk(kamerleden.links('<h3 class="a">\n <a href="/kamerleden_en_commissies/alle_kamerleden/a-b-c" class="x">Ines Kosti&#263;</a></h3>'),
       {"ines kostić": "https://www.tweedekamer.nl/kamerleden_en_commissies/alle_kamerleden/a-b-c"}, "adres uit de lijst met leden")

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

# Raad van State: het oordeel uit de vaste slotzin; nooit raden; elk advies één keer lezen
_rvs = "De Afdeling advisering van de Raad van State heeft "
gelijk([raadvanstate.dictum(t) for t in [
    _rvs + "geen opmerkingen bij het voorstel en adviseert het voorstel bij de Tweede Kamer der Staten- Generaal in te dienen.",
    _rvs + "een aantal opmerkingen bij het voorstel en adviseert daarmee rekening te houden voordat het voorstel wordt ingediend.",
    _rvs + "een aantal be- zwaren bij het voorstel en adviseert het voorstel niet bij de Tweede Kamer in te dienen, tenzij het is aangepast.",
    _rvs + "ernstige bezwaren tegen het initiatiefvoorstel en adviseert om het voorstel niet in behandeling te nemen.",
    _rvs + "geen opmerkingen bij het voorstel. Nieuw advies. " + _rvs + "een aantal opmerkingen bij het voorstel en adviseert daarmee rekening te houden.",
    "De Afdeling geeft U in overweging het voorstel te zenden aan de Tweede Kamer, nadat met het vorenstaande rekening zal zijn gehouden."]],
    ["geen opmerkingen", "opmerkingen", "niet, tenzij", "niet", None, None], "Raad van State: dictum")
_adv = lambda i, **x: {"docId": i, "document": i, "soort": "Advies Afdeling advisering Raad van State en Nader rapport", **x}
_ws, _gevraagd = {"1": [_adv("a"), _adv("b"), _adv("c"), {"soort": "Verslag", "docId": "v"}]}, []
_oud = bron.ophalen, bron.tekst, bron.log
bron.ophalen, bron.tekst, bron.log = (lambda u: _gevraagd.append(u) or (None if "/c/" in u else b"x")), (lambda d: _rvs + "geen opmerkingen bij het voorstel."), lambda *a: None
raadvanstate.bij_wetten(_ws, {"1": [_adv("a", dictum=None, adviesnummer=None)]})
bron.ophalen, bron.tekst, bron.log = _oud
gelijk(([d.get("dictum", "-") for d in _ws["1"]], len(_gevraagd)), ([None, "geen opmerkingen", "-", "-"], 2), "Raad van State: alleen nieuwe adviezen lezen")
# AMvB's: op KetenID of op het volledige onderwerp; twee adviezen met een ander oordeel: niets; een advies wordt een keer gelezen
_lang = "wijziging van het Besluit veehouderij in verband met de afroming"
_stcrt = {"s1": ("Advies A", f"[KetenID WGK 0011] {_rvs}geen opmerkingen over het ontwerpbesluit."), "s2": (f"Advies inzake {_lang}", _rvs + "bezwaar tegen het ontwerpbesluit en adviseert dit besluit niet te nemen."),
          "s3": ("Advies B", f"[KetenID WGK12] {_rvs}geen opmerkingen."), "s4": ("Advies C", f"[KetenID WGK12] {_rvs}een aantal opmerkingen.")}
_ams = [{"titel": "Besluit [KetenID WGK11]", "onderwerp": "a"}, {"titel": "Besluit", "onderwerp": _lang + " (Besluit X)"}, {"titel": "Besluit [KetenID WGK12]", "onderwerp": "b"}, {"titel": "Besluit", "onderwerp": "kort"}]
_oud, _keren = (raadvanstate.sru, bron.ophalen, bron.log), []
raadvanstate.sru = lambda q: [{"id": i, "titel": t, "datum": "2026-01-01", "url": i} for i, (t, _) in _stcrt.items()]
bron.ophalen, bron.log = (lambda u: _keren.append(u) or f"<a>{_stcrt[u.split('/')[-1][:-4]][1]}</a>".encode()), lambda *a: None
with tempfile.TemporaryDirectory() as d:
    for _ in range(2):
        raadvanstate.bij_amvbs(_ams, "2026-01-01", Path(d) / "c.json")
raadvanstate.sru, bron.ophalen, bron.log = _oud
gelijk(([a.get("advies", {}).get("dictum") for a in _ams], len(_keren)), (["geen opmerkingen", "niet", None, None], 4), "Raad van State: AMvB's")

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
gelijk(activiteiten.inbreng_sectoren(_ib("Inbreng verslag", "2026Z1"), _wet), ["ruimte-mobiliteit"], "inbreng: gevolgde wet")
gelijk(activiteiten.inbreng_sectoren(_ib("Inbreng verslag", "2026Z1", "2026Z2", "X"), _wet), ["klimaat-energie", "ruimte-mobiliteit"], "inbreng: twee wetten")
gelijk(activiteiten.inbreng_sectoren(_ib("Inbreng verslag", "X"), _wet), [], "inbreng: wet niet gevolgd")
gelijk(activiteiten.inbreng_sectoren(_ib("Commissiedebat", "2026Z1"), _wet), [], "inbreng: geen inbreng")
gelijk(activiteiten.inbreng_sectoren({"Soort": "Inbreng verslag"}, _wet), [], "inbreng: zonder agendapunten")

# komende procedurevergaderingen van brede commissies
_pv = lambda c, d: {"Voortouwafkorting": c, "Datum": d}
_kc = {"komendAltijd": ["LVVN", "I&W"]}
gelijk([activiteiten.komende_pv(_pv("LVVN", "2027-01-13T09:00:00Z"), _kc, "2026-12-15"), activiteiten.komende_pv(_pv("LVVN", "2026-12-15T09:00:00Z"), _kc, "2026-12-15"),
        activiteiten.komende_pv(_pv("LVVN", "2026-12-10T09:00:00Z"), _kc, "2026-12-15"), activiteiten.komende_pv(_pv("FIN", "2027-01-13T09:00:00Z"), _kc, "2026-12-15"),
        activiteiten.komende_pv(_pv("LVVN", None), _kc, "2026-12-15"), activiteiten.komende_pv(_pv("LVVN", "2027-01-13"), {}, "2026-12-15")],
       [True, True, False, False, False, False], "komende_pv")

# algemene punten van een procedurevergadering: blijven altijd, ook met een zaak, maar houden een vergadering niet vast
AP = activiteiten.algemeen_punt
_rx = selectie.regex(selectie.CONFIG["procedurevergaderingen"]["algemenePunten"])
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
_oud_odata = activiteiten.odata
activiteiten.odata = lambda naam, params, max_pages=None: [_pva("A1", _alg, _ap(2, "Begrotingsstaten Defensie", _zk("Z2"))),
                                                       _pva("A2", _alg, _ap(2, "Begrotingsstaten Defensie", _zk("Z2")), _ap(3, "Verzoek over zaak Z3", _zk("Z3")))]
_pv = activiteiten.procedurevergaderingen({"BiZa": ["ruimte-mobiliteit"]}, "2026-09-01", {"Z3"}, S)
activiteiten.odata = _oud_odata
gelijk([(a["Nummer"], [p["volgorde"] for p in a["agendapunten"]]) for a in _pv], [("A2", [1, 2, 3])], "procedurevergadering: alleen algemene punten valt weg, met een gevolgde zaak blijft alles")
gelijk(_pv[0]["agendapunten"][0]["link"], "https://www.tweedekamer.nl/kamerstukken/detail?id=Z1&did=2026D1", "punt met link")
gelijk(_pv[0]["agendapunten"][1]["link"], None, "punt zonder documenten: geen link")
gelijk(all(p["stukken"] == [] for p in _pv[0]["agendapunten"]), True, "punten vullen stukken niet")

# kies_doc: de brief gaat voor; anders het nieuwste stuk dat geen bijlage is; anders None
_d = lambda n, soort, datum: {"DocumentNummer": n, "Soort": soort, "Datum": datum}
gelijk([(activiteiten.kies_doc(x) or {}).get("DocumentNummer") for x in (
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

# gewijzigde moties en amendementen: de Kamer koppelt ze zelf (VervangenVanuit); de titel telt niet, en alleen moties en amendementen
_nz = lambda soort, van: zaken.normaliseer_zaak({"Id": "i", "Nummer": "N", "Soort": soort, "Onderwerp": "Gewijzigd (37020-A-31)", "VervangenVanuit": van}, "a").get("vervangt")
gelijk([_nz("Motie", [{"Nummer": "O"}]), _nz("Amendement", [{"Nummer": "O"}]), _nz("Motie", []), _nz("Wetgeving", [{"Nummer": "O"}])], ["O", "O", None, None], "vervangt")
# open en aangehouden wordt vervangen, een uitslag blijft staan, een onbekende oude versie doet niets
_mos = [{"nummer": n, "uitslag": u, "vervangt": v} for n, u, v in [("M1", "in behandeling", None), ("M2", "aangehouden", "M1"), ("M3", "aangenomen", "M2"),
                                                                 ("M4", "verworpen", None), ("M5", "in behandeling", "M4"), ("M6", "in behandeling", "X")]]
gelijk(zaken.markeer_vervangen(_mos), 2, "markeer_vervangen: aantal")
gelijk([z["uitslag"] for z in _mos], ["vervangen", "vervangen", "aangenomen", "verworpen", "in behandeling", "in behandeling"], "markeer_vervangen")
# een gewijzigde versie van een gevolgde motie komt mee zonder trefwoord, ook een versie van een versie, met de sectoren van het origineel
_ruw = [{"Id": i, "Onderwerp": "zonder trefwoord", "VervangenVanuit": [{"Id": v}] if v else []} for i, v in [("c", "b"), ("b", "a"), ("d", None), ("e", "d")]]
_oud_w, _oud_v = zaken.wijzigingen, zaken.voeg_gekozen_toe
zaken.wijzigingen, zaken.voeg_gekozen_toe = lambda *a: _ruw, lambda alle, gekozen: alle.update(gekozen)
_alle = {"a": {"soort": "Motie", "dossiers": [], "sectoren": ["klimaat-energie"]}}
zaken.breed_zoeken(_alle, selectie.Sectoren(fetch_tk.CONFIG), set(), "2025-11-01")
zaken.wijzigingen, zaken.voeg_gekozen_toe = _oud_w, _oud_v
gelijk({k: v for k, v in _alle.items() if k != "a"}, {"b": ["klimaat-energie"], "c": ["klimaat-energie"]}, "breed_zoeken: gewijzigde versies volgen het origineel")

# tekst van moties en amendementen: officiële XML, en uit pdf-regels alleen met herkenbare opbouw
_xml = b"""<?xml version="1.0"?><kamerstuk><stuk><stuknr>Nr. 5</stuknr><titel>MOTIE</titel><al>De Kamer,</al><al>gehoord de beraadslaging,</al>
<al>verzoekt de regering het plan uit te voeren,</al><al>en gaat over tot de orde van de dag.</al><al-groep><al>Jansen</al><al>De Vries</al></al-groep></stuk></kamerstuk>"""
gelijk(teksten.uit_xml(_xml), [["p", "De Kamer,"], ["p", "gehoord de beraadslaging,"], ["p", "verzoekt de regering het plan uit te voeren,"],
                              ["p", "en gaat over tot de orde van de dag."]], "uit_xml: motie zonder namen")
gelijk(teksten.uit_xml(b"<kapot"), None, "uit_xml: kapotte xml")
_motie = ["Tweede Kamer", "De Kamer,", "Gehoord de beraadslaging,", "Verzoekt de regering iets te doen,", "en gaat over tot de orde van de dag.", "Jansen"]
gelijk(teksten._blokken(_motie), [["p", "De Kamer,"], ["p", "gehoord de beraadslaging,"], ["p", "verzoekt de regering iets te doen,"],
                                  ["p", "en gaat over tot de orde van de dag."]], "_blokken: motie, kleine letters, namen weg")
gelijk(teksten._blokken(["De Kamer,", "gehoord de beraadslaging,"]), None, "_blokken: motie zonder dictum telt niet")
gelijk(teksten._blokken(["De ondergetekende stelt voor:", "I", "In artikel 1 vervalt a.", "Toelichting", "Dit regelt b.", "Jansen"]),
       [["p", "De ondergetekende stelt voor:"], ["kop", "I"], ["p", "In artikel 1 vervalt a."], ["kop", "Toelichting"], ["p", "Dit regelt b."]],
       "_blokken: amendement met toelichting")
gelijk(teksten._blokken(["Scan zonder opbouw"]), None, "_blokken: geen begin")

# termijn van een toezegging: de laatste redelijke dag, uit zinnen van het register
T = lambda tekst, datum="2026-04-07": activiteiten.termijn(tekst, datum)[0]
for _tekst, _datum, _dag in [
    ("De Kamer ontvangt voor de zomer een brief over groen gas.", "2026-05-26", "2026-07-31"),
    ("Kort na de zomer wordt de Kamer geïnformeerd over de Batterijaanpak.", "2026-05-12", "2026-09-30"),
    ("Voor de zomer van 2027 komt er een brief.", "2026-11-26", "2027-07-31"),
    ("Informeert voor het zomerreces 2026 over de routes.", "2026-05-06", "2026-07-31"),
    ("Rapporteert uiterlijk in het tweede kwartaal van 2026.", "2026-01-29", "2026-06-30"),
    ("Een brief die in het eerste kwartaal aan de Kamer wordt gestuurd.", "2026-12-07", "2027-03-31"),
    ("In Q1 2027 volgt een reactie.", "2026-11-19", "2027-03-31"),
    ("In januari wordt de Kamer geïnformeerd.", "2025-12-02", "2026-01-31"),
    ("In november dit jaar wordt geïnformeerd over het rapport.", "2026-10-16", "2026-11-30"),
    ("Naar aanleiding van de analyses voor 1 oktober 2026 naar de Kamer.", "2026-07-02", "2026-10-01"),
    ("In de droogtebrief die vóór de kerst komt.", "2026-11-26", "2026-12-31"),
    ("Informeert de Kamer later dit jaar over Aramis.", "2026-10-02", "2026-12-31"),
    ("Een voortgangsbrief vóór het einde van 2026.", "2026-10-02", "2026-12-31"),
    ("Begin volgend jaar de Nationale Drinkwaterstrategie.", "2026-07-08", "2027-03-31"),
    ("DE STAATSSECRETARIS ZAL DIT VOORJAAR DE KAMER INFORMEREN.", "2026-03-13", "2026-06-30"),
    ("Medio 2026 informeert de minister de Kamer.", "2025-12-02", "2026-07-31"),
    ("In de eerste helft van 2027 ontvangt de Kamer de agenda.", "2026-10-05", "2027-06-30"),
    ("Voorafgaand aan de behandeling van de Voorjaarsnota 2027 een brief.", "2026-11-06", "2027-06-30"),
    ("Zal de Kamer binnen een maand informeren.", "2026-04-21", "2026-05-22"),
    ("Binnen een half jaar per brief informeren.", "2026-10-02", "2027-04-03"),
    ("In juni een tussenstand en in december het eindrapport.", "2026-04-07", "2026-12-31"),
    ("Stuurt op korte termijn een brief over de voorjaarsnota.", "2026-04-07", None),
    ("Gaat in gesprek met de sector; mei te zijner tijd volgen.", "2026-04-07", None),
]:
    gelijk(T(_tekst, _datum), _dag, f"termijn: {_tekst}")
gelijk(activiteiten.termijn("Kort na  de zomer volgt een brief.", "2026-05-12")[1], "na de zomer", "termijn: de woorden")

# vervolg op een aangenomen motie: brieven van na de dag van de stemming, geen appreciatie
_brief = lambda nr, dag, titel, soort="Brief regering": {"Nummer": nr, "Onderwerp": titel, "GestartOp": f"{dag}T00:00:00+02:00", "Document": [{"DocumentNummer": "D" + nr, "Datum": f"{dag}T00:00:00+02:00", "Soort": soort}]}
gelijk([b["id"] for b in zaken.kies_vervolg([_brief("4", "2026-09-01", "Voortgang"), _brief("1", "2026-03-01", "Geannoteerde agenda"), _brief("2", "2026-03-03", "Reactie zelfde dag"),
                                             _brief("3", "2026-03-10", "Appreciatie moties"), _brief("5", "2026-04-01", " Uitvoering  moties ")], "2026-03-03")],
       ["D5", "D4"], "vervolg: na de stemming, oudste eerst")
gelijk(zaken.kies_vervolg([{"Nummer": "9", "Onderwerp": "Zonder document", "GestartOp": "2026-05-01T00:00:00Z", "Document": []}], "2026-03-03"), [], "vervolg: zonder document")

# voorstellen van de Commissie die een EU-wet wijzigen: aangenomen telt niet meer (via de procedure of het voorstel zelf), delen van een voorstel zijn er één
_v = lambda c, x, d, p, t="": {"c": c, "x": x, "d": d, "p": p, "t": t}
gelijk({c: [(x["celex"], x["titel"]) for x in l] for c, l in europa.lopend([
    _v("32000L0060", "52025PC0001", "2025-01-01", "A"), _v("32000L0060", "52026PC0002", "2026-01-01", "B", "Nieuw  voorstel"), _v("32008L0098", "52025PC0003", "2025-02-01", "C"),
    _v("32008L0098", "52025PC0004(01)", "2025-03-01", "D"), _v("32008L0098", "52025PC0004(02)", "2025-03-01", "D", "Omnibus"), _v("32008L0098", "52025PC0004", "2025-03-01", "D"),
    _v("32008L0098", "52025SC0009", "2025-03-01", "D")], {"C", "52025PC0001"}).items()},
    {"32000L0060": [("52026PC0002", "Nieuw voorstel")], "32008L0098": [("52025PC0004", "Omnibus")]}, "EU: lopende voorstellen")

# EUR-Lex geeft soms maar een deel van de rijen (25 dec 2026): de rijen van alle keren samen, en een voorstel uit de vorige run blijft tot het is aangenomen
_vraag = europa.vraag
_beurt = iter(range(99))
europa.vraag = lambda t: [{"c": "A"}, {"c": "B"}] if next(_beurt) == 2 else [{"c": "A"}]
gelijk(europa.per_blok({"A", "B"}, "@NUMMERS"), [{"c": "A"}, {"c": "B"}], "EU: rijen van alle keren samen, zonder dubbele")
_rij = lambda x, p: {"celex": x, "datum": "2025-01-01", "procedure": p, "titel": "T"}
_oud = {"opgehaald": "2026-01-01", "herzien": {"32000L0060": [_rij("52025PC0001", "P1"), _rij("52025PC0002", "P2")], "39999L0001": [_rij("52025PC0009", "P9")]},
        "voorstellen": {"52025PC0984": {"datum": "2025-12-10", "procedure": "P3", "aangenomen": ["32026R0001"]}, "52099PC0001": {"datum": "2025-12-10", "procedure": "P4", "aangenomen": []}}}
europa.vraag = lambda t: ([{"c": "32008L0098", "x": "52025PC0003", "d": "2025-02-01", "p": "P5"}] if "proposes_to_amend" in t
                          else [{"c": "P2", "a": "32026L0002"}] if "STRSTARTS(STR(?a)" in t else [])
_nu = europa.europa(_oud)
gelijk({c: [x["celex"] for x in l] for c, l in _nu["herzien"].items()}, {"32000L0060": ["52025PC0001"], "32008L0098": ["52025PC0003"]}, "EU: verdwenen voorstel blijft, aangenomen gaat weg")
gelijk(_nu["voorstellen"], {"52025PC0984": _oud["voorstellen"]["52025PC0984"]}, "EU: eigen voorstel blijft, met wat al was aangenomen")
europa.vraag = _vraag

# Woo-besluiten: onderwerp, deelbesluit en soort uit de titel; documenten bij één besluit samen, hetzelfde onderwerp maanden later apart
for _titel, _o in {
    "Besluit op Woo-verzoek over EU-klimaatdoel 2040": ("EU-klimaatdoel 2040", "", "Besluit"),
    "Documenten deel 4, 5, 6, en 7 bij besluit op een Woo-verzoek over zeevisserij": ("Zeevisserij", "", "Documenten"),
    "Lijst van documenten bij 2e deelbesluit op Woo-verzoek over staalslakken\u200b": ("Staalslakken", "tweede", "Lijst van documenten"),
    "Besluit op Woo-verzoek inclusief lijst van documenten over wolven": ("Wolven", "", "Besluit"),
    "Woo-besluit over de natuurvergunning": ("Natuurvergunning", "", "Besluit"),
    "20260102-bijlage-3-pdf": None, "Documentenset": None,
}.items():
    gelijk(woo.ontleed(_titel), _o, f"Woo-titel: {_titel}")
_wd = lambda i, titel, dag, wie="Klimaat en Groene Groei": {"id": i, "titel": titel, "omschrijving": "", "datum": dag, "ministerie": wie, "link": i}
gelijk([(x["id"], x["datum"], [d["id"] for d in x["documenten"]]) for x in woo.besluiten([
    _wd("b", "Besluit op Woo-verzoek over stikstof", "2026-03-04"), _wd("a", "Documenten bij besluit op Woo-verzoek over stikstof", "2026-03-02"),
    _wd("c", "Besluit op Woo-verzoek over stikstof", "2026-09-01"), _wd("d", "Besluit op Woo-verzoek over stikstof", "2026-03-04", "Financiën"),
    _wd("e", "Besluit op Woo-verzoek over paspoorten", "2026-03-04"), _wd("f", "Besluit op Woo-verzoek over stikstof bij specifieke veehouderij", "2026-03-04"),
    _wd("g", "Besluit op Woo-verzoek over mestbeleid", "2026-03-05")], fetch_tk.Sectoren(fetch_tk.CONFIG), {"woo:g"})],
    [("c", "2026-09-01", ["c"]), ("d", "2026-03-04", ["d"]), ("a", "2026-03-04", ["b", "a"])], "Woo-besluiten: samen en apart")

print("\n".join(fouten) if fouten else "pipelinetest: goed")
sys.exit(1 if fouten else 0)
