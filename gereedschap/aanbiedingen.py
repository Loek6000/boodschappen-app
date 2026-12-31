"""Haalt de aanbiedingen van de winkels op en schrijft ze naar een JSON-bestand.

Gebruik: python gereedschap/aanbiedingen.py aanbiedingen.json
Alleen de standaardbibliotheek. Het is geen officiële koppeling: verandert een winkel zijn site, dan
mislukt alleen die winkel. De vorige aanbiedingen blijven dan staan, met de foutmelding erbij."""
import gzip
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

UA = "Boodschappen-app/1.1 (persoonlijk gebruik)"
try:
    TIJDZONE = ZoneInfo("Europe/Amsterdam")
except Exception:                       # Windows zonder tzdata
    TIJDZONE = timezone(timedelta(hours=1))


def haal(adres, kop=None, data=None):
    # Zonder de gewone Accept-regels weigert Lidl het verzoek.
    kop = {"User-Agent": UA, "Accept": "application/json, text/html", "Accept-Language": "nl",
           "Accept-Encoding": "gzip", **(kop or {})}
    with urllib.request.urlopen(urllib.request.Request(adres, data=data, headers=kop), timeout=40) as antwoord:
        inhoud = antwoord.read()
        if antwoord.headers.get("Content-Encoding") == "gzip":
            inhoud = gzip.decompress(inhoud)
        return inhoud.decode("utf-8", "replace")


def centen(bedrag):
    return round(float(bedrag) * 100) if bedrag else None


def dag(waarde):
    """Datum als JJJJ-MM-DD in Nederland, uit een ISO-tekst of seconden."""
    if not waarde:
        return None
    if isinstance(waarde, (int, float)):
        return datetime.fromtimestamp(waarde, TIJDZONE).date().isoformat()
    if len(waarde) == 10:
        return waarde
    tijd = datetime.fromisoformat(waarde.replace("Z", "+00:00"))
    return (tijd.astimezone(TIJDZONE) if tijd.tzinfo else tijd).date().isoformat()


def aanbieding(naam, actie="", prijs=None, oud=None, van=None, tot=None, plaatje="", groep="", uitleg=(), link="", vanaf=False, normaal=None):
    if tot and tot > "2090":        # "tot nader bericht"
        tot = None
    return {"naam": " ".join(naam.split()), "actie": " ".join((actie or "").split()), "prijs": prijs,
            "oud": oud if oud and prijs and oud > prijs else None, "van": van, "tot": tot,
            "plaatje": plaatje or "", "groep": groep or "",
            "uitleg": [" ".join(html.unescape(re.sub(r"<[^>]+>", " ", r)).split())[:300] for r in uitleg if r],
            "link": link or "", "vanaf": bool(vanaf and prijs), "normaal": None if prijs else normaal}


def nuxt(pagina):
    """Leest de gegevens die een Nuxt-site in de pagina meestuurt (platte lijst met verwijzingen)."""
    plat = json.loads(re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', pagina, re.S).group(1))
    klaar = {}

    def lees(i):
        if i < 0:
            return None
        if i in klaar:
            return klaar[i]
        waarde = plat[i]
        if isinstance(waarde, dict):
            klaar[i] = uit = {}
            for k, v in waarde.items():
                uit[k] = lees(v)
        elif isinstance(waarde, list):
            if waarde and isinstance(waarde[0], str):      # ["Reactive", 5] en dergelijke
                klaar[i] = None
                klaar[i] = uit = (lees(waarde[1]) if len(waarde) == 2 and isinstance(waarde[1], int) else None)
            else:
                klaar[i] = uit = []
                uit.extend(lees(v) for v in waarde)
        else:
            klaar[i] = uit = waarde
        return uit

    return lees(0)


# Bij deze acties is de prijs van een stuk de actieprijs; bij "2 voor" en "1+1" is dat niet zo.
AH_STUKPRIJS = {"DISCOUNT_FIXED_PRICE", "DISCOUNT_PERCENTAGE", "DISCOUNT_AMOUNT", "DISCOUNT_ACTION", "DISCOUNT_OP_IS_OP"}


def ah_prijs(o):
    """(actieprijs, normale prijs) in centen; de actieprijs alleen als die echt per stuk geldt."""
    nu, was = centen(o.get("currentPrice")), centen(o.get("priceBeforeBonus"))
    codes = {l.get("code") for l in o.get("discountLabels") or []}
    if nu and codes & AH_STUKPRIJS and (not was or nu < was):
        return nu, was
    return None, was


def ah_groep(basis, kop, g):
    """De producten van een groepsactie: regels met hun prijs, en de goedkoopste."""
    try:
        adres = (f"mobile-services/bonuspage/v1/segment?segmentId={g['segmentId']}"
                 f"&date={g['bonusStartDate']}&includeActivatablePromotions=true")
        producten = json.loads(haal(basis + adres, kop)).get("products") or []
    except Exception as e:
        print(f"ah: groep {g.get('segmentId')} overgeslagen: {e}", file=sys.stderr)
        return {}
    soort = g.get("discountLabels") or []
    prijzen = [ah_prijs({**p, "discountLabels": soort}) for p in producten]
    regels = []
    for p, (nu, was) in zip(producten, prijzen):
        bedrag = " → ".join(f"€ {c / 100:.2f}".replace(".", ",") for c in (was, nu) if c)
        if bedrag:
            regels.append(" ".join(x for x in (p.get("title"), p.get("salesUnitSize")) if x) + ": " + bedrag)
    meer = [f"En nog {len(regels) - 12} producten."] if len(regels) > 12 else []
    uit = {"regels": regels[:12] + meer}
    actie = [(nu, was) for nu, was in prijzen if nu]
    if actie:
        uit["prijs"], uit["oud"] = min(actie)
        uit["vanaf"] = len({nu for nu, _ in actie}) > 1
    else:
        normaal = [was for _, was in prijzen if was]
        uit["normaal"] = min(normaal) if normaal else None
    time.sleep(0.2)                     # rustig aan bij de winkel
    return uit


def albert_heijn():
    basis = "https://api.ah.nl/"
    token = json.loads(haal(basis + "mobile-auth/v1/auth/token/anonymous", {"Content-Type": "application/json"},
                            json.dumps({"clientId": "appie"}).encode()))["access_token"]
    kop = {"Authorization": "Bearer " + token, "x-application": "AHWEBSHOP"}
    periode = json.loads(haal(basis + "mobile-services/bonuspage/v3/metadata", kop))["periods"][0]
    adressen = [u["url"] for t in periode["tabs"] if t["description"] == "Alle Bonus" for u in t["urlMetadataList"]]
    uit = []
    for adres in dict.fromkeys(adressen):
        deel = json.loads(haal(basis + "mobile-services/" + adres, kop))
        for rij in deel.get("bonusGroupOrProducts", []):
            if "bonusGroup" in rij:
                g = rij["bonusGroup"]
                plaatjes = sorted(g.get("images") or [], key=lambda p: abs(p["width"] - 200))
                per = ah_groep(basis, kop, g)
                uit.append(aanbieding(g["segmentDescription"], g.get("discountDescription"),
                                      prijs=per.get("prijs"), oud=per.get("oud"), vanaf=per.get("vanaf"), normaal=per.get("normaal"),
                                      van=g.get("bonusStartDate"), tot=g.get("bonusEndDate"),
                                      plaatje=plaatjes[0]["url"] if plaatjes else "", groep=g.get("category"),
                                      uitleg=[*(g.get("extraDescriptions") or []), *per.get("regels", [])]))
            elif "product" in rij:
                p = rij["product"]
                plaatjes = sorted(p.get("images") or [], key=lambda x: abs(x["width"] - 200))
                nu, was = ah_prijs(p)
                uit.append(aanbieding(p["title"], p.get("bonusMechanism"),
                                      prijs=nu, oud=was, normaal=was,
                                      van=p.get("bonusStartDate"), tot=p.get("bonusEndDate"),
                                      plaatje=plaatjes[0]["url"] if plaatjes else "", groep=p.get("mainCategory"),
                                      uitleg=[p.get("salesUnitSize"), p.get("unitPriceDescription"), *(p.get("extraDescriptions") or [])],
                                      link=p.get("webshopId") and f"https://www.ah.nl/producten/product/wi{p['webshopId']}"))
    return uit, periode.get("bonusFolderUrl")


def jumbo_producten(link):
    """De prijzen staan alleen op de pagina van de actie zelf."""
    try:
        gegevens = nuxt(haal(link))
    except Exception as e:
        print(f"jumbo: {link} overgeslagen: {e}", file=sys.stderr)
        return {}
    producten, gezien, wachtrij = {}, set(), [gegevens]
    while wachtrij:
        o = wachtrij.pop(0)
        if id(o) in gezien:
            continue
        gezien.add(id(o))
        if isinstance(o, dict):
            prijs = o.get("prices") or o.get("price")
            if o.get("title") and isinstance(prijs, dict) and prijs.get("price"):
                producten.setdefault(o["title"], (prijs.get("promoPrice"), prijs["price"]))    # al in centen
            wachtrij.extend(o.values())
        elif isinstance(o, list):
            wachtrij.extend(o)
    if not producten:
        return {}
    bedrag = lambda c: f"€ {c / 100:.2f}".replace(".", ",")
    regels = [f"{naam}: " + (f"{bedrag(was)} → {bedrag(nu)}" if nu else bedrag(was)) for naam, (nu, was) in producten.items()]
    uit = {"regels": regels[:12] + ([f"En nog {len(regels) - 12} producten."] if len(regels) > 12 else [])}
    actie = [(nu, was) for nu, was in producten.values() if nu]
    if actie:
        uit["prijs"], uit["oud"] = min(actie)
        uit["vanaf"] = len({nu for nu, _ in actie}) > 1
    else:
        uit["normaal"] = min(was for _, was in producten.values())
    time.sleep(0.2)
    return uit


def jumbo():
    blad = nuxt(haal("https://www.jumbo.com/aanbiedingen/nu"))["data"]["nuTab"]
    uit = []
    for runtime in blad["activeTab"]["runtimes"]:
        for vak in runtime["sections"]:
            for p in vak.get("promotions") or []:
                if p.get("hidden") or not p.get("title"):
                    continue
                actie = ", ".join(t["text"] for t in p.get("tags") or [])
                link = p.get("url") and urllib.parse.urljoin("https://www.jumbo.com", p["url"])
                per = jumbo_producten(link) if link else {}
                uitleg = [p.get("subtitle"), p.get("disclaimer"), (p.get("durationTexts") or {}).get("description"),
                          *per.get("regels", [])]
                uit.append(aanbieding(p["title"], actie, prijs=per.get("prijs"), oud=per.get("oud"), vanaf=per.get("vanaf"),
                                      normaal=per.get("normaal"), van=dag((p.get("start") or {}).get("iso")),
                                      tot=dag((p.get("end") or {}).get("iso")), plaatje=p.get("image"), uitleg=uitleg, link=link))
    return uit, "https://www.jumbo.com/aanbiedingen"


def lidl():
    adres = "https://www.lidl.nl/c/aanbiedingen/a10008785"
    uit = []
    for ruw in re.findall(r'data-grid-data="([^"]+)"', haal(adres)):
        p = json.loads(html.unescape(ruw))
        regio = (p.get("regionsPrices") or {}).get("1", {}).get("currentPrice", {})
        prijs = p.get("price") or {}
        plus = [x["price"]["price"] for x in p.get("lidlPlus") or [] if x.get("price", {}).get("price")]
        actie = (regio.get("discount") or {}).get("discountText") or ""
        nu = centen(prijs.get("price"))
        if plus and nu and centen(plus[0]) < nu:
            actie = f"Met Lidl Plus {plus[0]:.2f}".replace(".", ",")
        inhoud = (prijs.get("packaging") or {}).get("text")
        badge = ((p.get("stockAvailability") or {}).get("badgeInfoV2") or [{}])[0]
        van = dag(regio.get("startDate") or badge.get("validFrom"))
        tot = dag(regio.get("endDate") or badge.get("validUntil"))
        uit.append(aanbieding(p["fullTitle"], " · ".join(x for x in (actie, inhoud) if x), prijs=nu, van=van, tot=tot,
                              plaatje=p.get("image"), groep=p.get("category"),
                              uitleg=[(p.get("keyfacts") or {}).get("description"), badge.get("badges", [{}])[0].get("text")],
                              link=p.get("canonicalPath") and "https://www.lidl.nl" + p["canonicalPath"]))
    return uit, adres


def dirk():
    adres = "https://www.dirk.nl/aanbiedingen"
    groepen = nuxt(haal(adres))["data"]["offers-currentOffers"]
    uit = []
    for groep in groepen:
        for p in groep["offers"]:
            artikelen = p.get("products") or p.get("articles") or []
            beeld = next((a["productInformation"].get("image") for a in artikelen if a.get("productInformation")), None)
            namen = list(dict.fromkeys(a["productInformation"].get("headerText") for a in artikelen
                                       if (a.get("productInformation") or {}).get("headerText")))[:8]
            uit.append(aanbieding(p["description"], p.get("packagingDescription"), prijs=centen(p.get("actionPrice")),
                                  oud=centen(p.get("minPrice")), van=dag(p.get("disclaimerStartDate")),
                                  tot=dag(p.get("disclaimerEndDate")), groep=groep.get("name"),
                                  uitleg=["Keuze uit: " + ", ".join(namen) if len(namen) > 1 else "".join(namen)],
                                  plaatje=beeld and "https://web-fileserver.dirk.nl/" + urllib.parse.quote(beeld) + "?width=200"))
    return uit, adres


def aldi():
    adres = "https://www.aldi.nl/aanbiedingen.html"
    tekst = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', haal(adres), re.S).group(1)
    api = json.loads(json.loads(tekst)["props"]["pageProps"]["apiData"])
    uit = []
    for sleutel, inhoud in api:
        if sleutel != "OFFER_GET":
            continue
        for p in inhoud["res"]["algoliaDataMap"].values():
            prijs = p.get("currentPrice") or {}
            if not prijs.get("priceValue") or not prijs.get("validUntil"):
                continue
            actie = (prijs.get("priceTagLabels") or {}).get("promoText1") or ""
            oud = (prijs.get("strikePrice") or {}).get("strikePriceValue")
            beeld = next((a["url"] for a in p.get("assets") or [] if a["type"] == "primary"), "")
            naam = " ".join(x for x in (p.get("brandName"), p.get("name")) if x)
            uit.append(aanbieding(naam, " · ".join(x for x in (actie, p.get("salesUnit")) if x),
                                  prijs=centen(prijs["priceValue"]), oud=centen(oud),
                                  van=dag(prijs.get("validFrom")), tot=dag(prijs["validUntil"]),
                                  plaatje=beeld and beeld + "?width=200",
                                  uitleg=[p.get("shortDescription"), p.get("longDescription")]))
    return uit, adres


WINKELS = {"ah": albert_heijn, "jumbo": jumbo, "lidl": lidl, "dirk": dirk, "aldi": aldi}


def alles(vorige, nu=None):
    nu = nu or datetime.now(TIJDZONE)
    vandaag = nu.date().isoformat()
    stempel = nu.isoformat(timespec="seconds")
    winkels = {}
    for code, ophalen in WINKELS.items():
        oud = vorige.get("winkels", {}).get(code, {})
        try:
            rijen, folder = ophalen()
            # Verlopen en dubbele aanbiedingen eruit.
            uniek = {(a["naam"], a["actie"], a["prijs"]): a for a in rijen if not a["tot"] or a["tot"] >= vandaag}
            if not uniek:
                raise ValueError("geen aanbiedingen gevonden")
            winkels[code] = {"bijgewerkt": stempel, "fout": None, "folder": folder, "aanbiedingen": list(uniek.values())}
        except Exception as e:
            print(f"{code}: MISLUKT {type(e).__name__}: {e}", file=sys.stderr)
            winkels[code] = {**oud, "fout": f"{type(e).__name__}: {e}"[:200], "aanbiedingen": oud.get("aanbiedingen", [])}
        print(f"{code}: {len(winkels[code]['aanbiedingen'])} aanbiedingen")
    return {"gecontroleerd": stempel, "winkels": winkels}


if __name__ == "__main__":
    doel = Path(sys.argv[1])
    try:
        vorige = json.loads(doel.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        vorige = {}
    uit = alles(vorige)
    doel.write_text(json.dumps(uit, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    sys.exit(all(w["fout"] for w in uit["winkels"].values()))
