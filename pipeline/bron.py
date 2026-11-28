"""Ophalen bij de bronnen (gegevensmagazijn van de Kamer, officielebekendmakingen.nl) en tekst uit pdf en Word.

Eén beleid voor opnieuw proberen, zodat een mislukte run van de Action op één plek te begrijpen is:
  get()      voor vragen die moeten lukken (OData, SRU): een fout in de vraag (HTTP 400/404) meteen, de rest nog eens
             na 3, 6 en 9 seconden, daarna RuntimeError.
  ophalen()  voor losse documenten: None als het niet lukt; de volgende run probeert het opnieuw.
  odata()    OData-vraag met paginering (@odata.nextLink) en eventueel een eenvoudigere vraag als terugval.
"""
import io
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

BASE = "https://gegevensmagazijn.tweedekamer.nl/OData/v4/2.0/"
RESOURCE = BASE + "Document/{}/resource"
UA = "milieubeleid-checker"


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def get(url, *, accept=None, timeout=60, pogingen=4, geen=()):
    """Bytes van url. HTTP-codes in geen geven None; 400 en 404 meteen een HTTPError; andere fouten opnieuw."""
    headers = {"User-Agent": UA, **({"Accept": accept} if accept else {})}
    for poging in range(pogingen):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in geen:
                return None
            if e.code in (400, 404):
                raise
            log(f"  HTTP {e.code}, opnieuw proberen ({poging + 1})")
        except Exception as e:  # netwerkfout
            log(f"  netwerkfout {e}, opnieuw proberen ({poging + 1})")
        if poging < pogingen - 1:
            time.sleep(3 * (poging + 1))
    raise RuntimeError(f"Mislukt na {pogingen} pogingen: {url}")


def ophalen(url, timeout=40):
    """Een los document, of None (niet gevonden, geen toegang of blijft mislukken)."""
    try:
        return get(url, timeout=timeout, pogingen=3, geen=(403, 404, 410))
    except (urllib.error.HTTPError, RuntimeError):
        return None


def odata(entity, params, max_pages=40, terugval=None):
    """Alle records van een OData-vraag. terugval: andere params als de vraag een HTTP-fout geeft (bv. te zware $expand)."""
    try:
        url = BASE + entity + "?" + urllib.parse.urlencode(params, safe="$,()'/:", quote_via=urllib.parse.quote)
        out = []
        for _ in range(max_pages):
            data = json.loads(get(url, accept="application/json"))
            out.extend(data.get("value", []))
            url = data.get("@odata.nextLink")
            if not url:
                break
        return out
    except urllib.error.HTTPError as e:
        if terugval is None:
            raise
        log(f"  {entity}: HTTP {e.code}; terugvallen op een eenvoudigere vraag")
        return odata(entity, terugval, max_pages)


# tekst uit documenten (fouten gaan door naar de aanroeper: kapot, beveiligd of geen pypdf)
def pdf_paginas(data):
    """Tekst per pagina van een pdf."""
    import pypdf
    return [p.extract_text() or "" for p in pypdf.PdfReader(io.BytesIO(data)).pages]


def docx_alineas(data):
    """Alinea's uit een Word-bestand (word/document.xml, zonder extra bibliotheek)."""
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        root = ET.fromstring(zf.read("word/document.xml"))
    w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    return ["".join(t.text or "" for t in p.iter(w + "t")) for p in root.iter(w + "p")]


def tekst(data):
    """Platte tekst van een pdf of Word-bestand, witruimte samengevoegd."""
    delen = docx_alineas(data) if data[:2] == b"PK" else pdf_paginas(data)
    return re.sub(r"\s+", " ", "\n".join(delen))
