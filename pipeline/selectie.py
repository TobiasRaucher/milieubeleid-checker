"""Welke sectoren bij een item horen (pipeline/CLAUDE.md, "Sectoren"): de selectieregels uit config.json, zonder netwerk.
Gebruikt door fetch_tk.py en eerstekamer.py."""
import json
import re
from pathlib import Path

import kamerstuk

CONFIG = json.loads((Path(__file__).resolve().parent / "config.json").read_text(encoding="utf-8"))


def regex(lijst):
    return re.compile("|".join(f"(?:{t})" for t in lijst), re.I) if lijst else None


# "Motie van het lid X over ...", "Gewijzigd amendement van de leden X en Y ter vervanging van nr. 9 over ...",
# "vragen van het lid X over ...": namen van Kamerleden tellen niet als trefwoord
_INDIENER = re.compile(r"\b(motie|amendement|vragen) van (het lid|de leden) .+? (over|inzake|naar aanleiding van) ", re.I)


class Sectoren:
    """Welke sectoren bij een item horen, volgens config.json (pipeline/CLAUDE.md, "Sectoren").
    Een vast Kamerstukdossier telt, een breed dossier niet: dat telt alleen samen met een trefwoord.
    stukken=True: voor Kamerbrieven en Kamervragen tellen ook de stukDossiers, en de brede dossiers uit stukken.bredeDossiers."""

    def __init__(self, config, stukken=False):
        self.dossiers, self.rx, self.commissies = {}, {}, {}
        self.negeer = (config.get("stukken") or {}).get("negeerInTekst", [])
        brede_stukken = {str(x) for x in (config.get("stukken") or {}).get("bredeDossiers", [])}
        for code, s in config["sectoren"].items():
            if not s.get("actief"):
                continue
            ks = s.get("kamerstukdossiers", [])
            if stukken:
                self.dossiers[code] = ({str(x) for x in s.get("stukDossiers", [])} | {kamerstuk.label(d) for d in ks}) - brede_stukken
            else:
                self.dossiers[code] = {kamerstuk.label(d) for d in ks} - {kamerstuk.label(d) for d in ks if d.get("breed")}
            self.rx[code] = regex(s.get("trefwoorden", []))
            for c in s.get("commissies", []):
                self.commissies.setdefault(c, []).append(code)  # commissie -> sectoren

    def schoon(self, tekst):
        """Tekst om trefwoorden in te zoeken: zonder namen van indieners en zonder de zinnen uit stukken.negeerInTekst."""
        tekst = _INDIENER.sub("", tekst or "")
        for n in self.negeer:
            tekst = tekst.replace(n, "")
        return tekst

    def op_dossier(self, sleutels):
        return [c for c, ds in self.dossiers.items() if ds & set(sleutels)]

    def op_trefwoord(self, tekst):
        return [c for c, rx in self.rx.items() if rx and rx.search(tekst)]

    def voor(self, sleutels, tekst):
        """Op dossier of op trefwoord, in de volgorde van config.json."""
        raak = set(self.op_dossier(sleutels)) | set(self.op_trefwoord(tekst))
        return [c for c in self.rx if c in raak]

    def met_ministeries(self, sectoren, ministeries, altijd):
        """Plus de sector van een ministerie in altijdMinisteries ({ministerie: sector})."""
        for m, c in altijd.items():
            if any(m in (x or "") for x in ministeries) and c in self.rx and c not in sectoren:
                sectoren.append(c)
        return sectoren


def ministerie_uit_functie(functie):
    """"minister van Klimaat en Groene Groei" -> "Klimaat en Groene Groei"; de minister-president -> Algemene Zaken;
    geen bewindspersoon (Tweede Kamerlid, griffier, commissievoorzitter) -> None."""
    f = (functie or "").strip()
    if re.match(r"minister-president", f, re.I):
        return "Algemene Zaken"
    m = re.match(r"(?:minister|staatssecretaris)(?: van staat)? (van|voor) (.+)$", f, re.I)
    if not m:
        return None
    naam = re.sub(r"^(de|het) ", "", m[2], flags=re.I)
    # "minister voor X" is een portefeuille binnen een ministerie (config.json, "portefeuilles"); onbekend: de portefeuille zelf
    return (CONFIG.get("portefeuilles") or {}).get(naam, naam) if m[1].lower() == "voor" else naam
