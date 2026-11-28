"""Kamerstuknummers: "36169", "21501-33" en met volgnummer "36169-5". Werkt met records uit de OData (Nummer, Toevoeging)
en met onze eigen vorm (nummer, toevoeging). Dezelfde regel staat voor de site in assets/themas.js (kamerstuk())."""


def label(d, volgnummer=None):
    n, t = d.get("nummer", d.get("Nummer")), d.get("toevoeging", d.get("Toevoeging"))
    return f"{n}{'-' + str(t) if t else ''}{'-' + str(volgnummer) if volgnummer is not None else ''}"


def sleutels(dossiers):
    """Sleutels om dossiers te vergelijken: "21501" en "21501-33" voor 21501-33."""
    uit = set()
    for d in dossiers or []:
        uit |= {str(d.get("nummer", d.get("Nummer"))), label(d)}
    return uit


def is_wet(soort):
    """Wetgeving of Initiatiefwetgeving."""
    return "wetgeving" in (soort or "").lower()
