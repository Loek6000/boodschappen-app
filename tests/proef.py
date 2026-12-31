"""Test het samenvoegen en de synchronisatie met twee apparaten tegen een nagebootste GitHub.

Gebruik: python tests/proef.py (vraagt Playwright en Edge). Er gaat niets naar het echte GitHub."""
import base64
import hashlib
import json
import re
import struct
import sys
import threading
import zlib
from datetime import date, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.stdout.reconfigure(encoding="utf-8")


class Stil(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


class NepGitHub:
    def __init__(self):
        self.bestanden = {}
        self.vooraf = None      # wordt een keer uitgevoerd vlak voor een schrijfactie
        self.conflicten = 0
        self.schrijfacties = 0

    def sha(self, inhoud):
        return hashlib.sha1(inhoud).hexdigest()

    def lijst(self):
        return json.loads(self.bestanden["items.json"])

    def verwerk(self, route):
        verzoek = route.request
        cors = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
                "Access-Control-Allow-Methods": "GET,PUT"}

        def antwoord(status, data):
            route.fulfill(status=status, headers=cors, content_type="application/json", body=json.dumps(data))

        if verzoek.method == "OPTIONS":
            return route.fulfill(status=204, headers=cors)
        if verzoek.headers.get("authorization") != "Bearer proef":
            return antwoord(401, {})
        pad = verzoek.url.split("/contents/")[1].split("?")[0]
        if verzoek.method == "PUT":
            if self.vooraf and pad == "items.json":
                actie, self.vooraf = self.vooraf, None
                actie()
            data = json.loads(verzoek.post_data)
            huidig = self.bestanden.get(pad)
            if (huidig is None) != ("sha" not in data) or (huidig is not None and data["sha"] != self.sha(huidig)):
                self.conflicten += 1
                return antwoord(409, {})
            self.bestanden[pad] = base64.b64decode(data["content"])
            self.schrijfacties += 1
            return antwoord(200, {})
        if pad not in self.bestanden:
            return antwoord(404, {})
        inhoud = self.bestanden[pad]
        if "raw" in verzoek.headers.get("accept", ""):
            return route.fulfill(status=200, headers=cors, content_type="application/octet-stream", body=inhoud)
        antwoord(200, {"sha": self.sha(inhoud), "content": base64.encodebytes(inhoud).decode()})


def png(breed, hoog):
    def blok(soort, data):
        return struct.pack(">I", len(data)) + soort + data + struct.pack(">I", zlib.crc32(soort + data))
    rij = b"\x00" + b"\xc8\x32\x32" * breed
    return (b"\x89PNG\r\n\x1a\n" + blok(b"IHDR", struct.pack(">IIBBBBB", breed, hoog, 8, 2, 0, 0, 0))
            + blok(b"IDAT", zlib.compress(rij * hoog)) + blok(b"IEND", b""))


fouten = []


def klopt(naam, waar):
    print(("  goed   " if waar else "  FOUT   ") + naam)
    if not waar:
        fouten.append(naam)


server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Stil, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
ADRES = f"http://127.0.0.1:{server.server_port}/"

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    github = NepGitHub()
    meldingen = []

    def aanbiedingen(route):
        inhoud = github.bestanden.get("aanbiedingen.json")
        route.fulfill(status=200 if inhoud else 404, headers={"Access-Control-Allow-Origin": "*"}, body=inhoud or b"")

    def apparaat(sw="block"):
        context = browser.new_context(service_workers=sw, viewport={"width": 390, "height": 800})
        context.route("https://api.github.com/**", github.verwerk)
        context.route("https://raw.githubusercontent.com/**", aanbiedingen)
        context.add_init_script("if (!localStorage.getItem('boodschappen.inlog')) localStorage.setItem("
                                "'boodschappen.inlog', JSON.stringify({gebruiker:'proef', token:'proef'}))")
        pagina = context.new_page()
        pagina.on("pageerror", lambda e: meldingen.append(str(e)))
        pagina.goto(ADRES)
        expect(pagina.locator("#status")).to_contain_text("Gesynchroniseerd")
        return context, pagina

    def sync(pagina):
        pagina.evaluate("async () => { clearTimeout(bewaar.klok); if (bezig) await bezig; await sync(); }")

    def winkel(pagina, code):
        pagina.evaluate("w => toonWinkel(w)", code)

    def toon(pagina, naam):
        pagina.evaluate("n => toonWinkel(lijst.items.find(i => !i.verwijderd && i.naam === n).winkel || '')", naam)

    def voeg(pagina, naam):
        pagina.fill("#naam", naam)
        pagina.press("#naam", "Enter")

    def namen(pagina, vak="te-kopen"):
        return sorted(pagina.locator(f"#{vak} .naam").all_inner_texts())

    print("Samenvoegen")
    _, a = apparaat()
    r = a.evaluate("""() => {
      const i = (id, updatedAt, meer = {}) => ({ id, naam: id, aantal: 1, klaar: false, verwijderd: false, toegevoegd: 1, updatedAt, ...meer });
      const s = Samenvoegen.voegSamen, nu = 1000;
      const een = { items: [i('melk', 10, { aantal: 3 }), i('brood', 5)], fotos: { melk: { updatedAt: 1, weg: false } } };
      const twee = { items: [i('melk', 8, { aantal: 9 }), i('brood', 7, { verwijderd: true }), i('kaas', 2)], fotos: { melk: { updatedAt: 2, weg: true } } };
      const uit = s(een, twee, nu), om = s(twee, een, nu);
      return {
        nieuwste: uit.items.find(x => x.id === 'melk').aantal === 3,
        verwijderd: uit.items.find(x => x.id === 'brood').verwijderd,
        alles: uit.items.length === 3,
        volgorde: JSON.stringify(uit) === JSON.stringify(om),
        foto: uit.fotos.melk.weg === true,
        gelijk: JSON.stringify(s({ items: [i('a', 1, { aantal: 2 })] }, { items: [i('a', 1, { aantal: 4 })] }, nu))
             === JSON.stringify(s({ items: [i('a', 1, { aantal: 4 })] }, { items: [i('a', 1, { aantal: 2 })] }, nu)),
        opgeruimd: s({ items: [i('oud', 1, { verwijderd: true })] }, {}, 91 * 24 * 3600 * 1000).items.length === 0,
      };
    }""")
    klopt("de nieuwste wijziging wint", r["nieuwste"])
    klopt("verwijderd blijft verwijderd", r["verwijderd"])
    klopt("niets gaat verloren", r["alles"])
    klopt("de volgorde van samenvoegen maakt niet uit", r["volgorde"] and r["gelijk"])
    klopt("ook bij foto's wint de nieuwste", r["foto"])
    klopt("oude verwijderingen worden opgeruimd", r["opgeruimd"])

    print("Twee apparaten")
    _, b = apparaat()
    voeg(a, "Melk")
    sync(a)
    voeg(b, "Brood")
    sync(b)
    sync(a)
    klopt("beide zien beide producten", namen(a) == namen(b) == ["Brood", "Melk"])

    voeg(a, "melk")
    klopt("nog eens toevoegen telt op", a.locator(".tegel", has_text="Melk").locator("output").inner_text() == "2×")
    sync(a)
    sync(b)

    def ander_apparaat():
        data = github.lijst()
        data["items"].append({"id": "x1", "naam": "Kaas", "aantal": 1, "klaar": False, "verwijderd": False,
                              "toegevoegd": 2 ** 50, "updatedAt": 2 ** 50})
        github.bestanden["items.json"] = json.dumps(data).encode()

    github.vooraf = ander_apparaat
    voor = github.conflicten
    voeg(a, "Appels")
    sync(a)
    klopt("conflict (verouderde sha) is opgetreden", github.conflicten == voor + 1)
    klopt("na het conflict staat alles erin",
          {i["naam"] for i in github.lijst()["items"]} == {"Melk", "Brood", "Kaas", "Appels"})

    sync(b)
    b.get_by_role("button", name="Brood afvinken").click()
    sync(b)
    a.locator(".tegel", has_text="Melk").get_by_role("button", name="Meer").click()
    sync(a)
    sync(b)
    klopt("afvinken en aantal komen samen", namen(a, "klaar") == namen(b, "klaar") == ["Brood"]
          and b.locator(".tegel", has_text="Melk").locator("output").inner_text() == "3×")

    a.get_by_role("button", name="Aanpassen: Kaas").click()
    a.click("#verwijder")
    sync(a)
    b.locator(".tegel", has_text="Kaas").get_by_role("button", name="Meer").click()   # nog de oude lijst
    github_kaas = [i for i in github.lijst()["items"] if i["naam"] == "Kaas"][0]
    klopt("verwijderen is gemarkeerd", github_kaas["verwijderd"])

    stil = github.schrijfacties
    sync(a)
    sync(a)
    klopt("zonder wijziging wordt er niets geschreven", github.schrijfacties == stil)

    print("Offline")
    a.context.set_offline(True)
    a.context.unroute("https://api.github.com/**")
    a.context.route("https://api.github.com/**", lambda route: route.abort())
    voeg(a, "Eieren")
    sync(a)
    klopt("offline gemeld", "Offline" in a.inner_text("#status"))
    a.context.set_offline(False)
    a.context.unroute("https://api.github.com/**")
    a.context.route("https://api.github.com/**", github.verwerk)
    sync(a)
    klopt("later alsnog verstuurd", "Eieren" in {i["naam"] for i in github.lijst()["items"]})

    print("Foto")
    a.get_by_role("button", name="Aanpassen: Melk").click()
    a.set_input_files("#foto-kies", files=[{"name": "melk.png", "mimeType": "image/png", "buffer": png(600, 400)}])
    a.wait_for_selector("img.plaatje")
    sync(a)
    klopt("foto staat in images/", github.bestanden.get("images/melk.webp", b"")[8:12] == b"WEBP")
    sync(b)
    maat = b.locator(".tegel", has_text="Melk").locator("img").evaluate("i => [i.naturalWidth, i.naturalHeight]")
    klopt("het andere apparaat ziet de foto, 256x256", maat == [256, 256])

    a.click("#product-dicht")

    print("Prijs, winkel en naam")
    klopt("prijzen lezen", a.evaluate("""() => JSON.stringify(['1,29', '€ 2', '.5', '', 'abc', '1,234'].map(t => String(Winkels.leesPrijs(t))))""")
          == '["129","200","50","null","NaN","NaN"]')

    def pas_aan(pagina, naam, nieuw=None, prijs=None, winkel=None, andere=None):
        toon(pagina, naam)
        pagina.get_by_role("button", name="Aanpassen: " + naam).click()
        if nieuw:
            pagina.fill("#product-naam", nieuw)
        if prijs is not None:
            pagina.fill("#product-prijs", prijs)
        if winkel is not None:
            pagina.select_option("#product-winkel", winkel)
        if andere:
            pagina.fill("#andere-winkel", andere)
        pagina.click("#product-form button[type=submit]")
        expect(pagina.locator("#product")).to_be_hidden()

    pas_aan(a, "Melk", nieuw="Halfvolle melk", prijs="1,19", winkel="ah")
    pas_aan(a, "Appels", prijs="2.50", winkel="lidl")
    pas_aan(a, "Eieren", winkel="anders", andere="Markt")
    klopt("totaal is prijs keer aantal", a.inner_text("#totaal-bedrag") == "€ 6,07")
    klopt("totaal per winkel", a.locator("#per-winkel li").count() == 3)
    klopt("zonder prijs wordt gemeld", "1 product nog zonder prijs" in a.inner_text("#totaal-bij"))
    toon(a, "Halfvolle melk")
    klopt("de foto verhuist mee met de nieuwe naam", a.locator(".tegel", has_text="Halfvolle melk").locator("img").count() == 1)
    sync(a)
    sync(b)
    toon(b, "Halfvolle melk")
    melk = b.locator(".tegel", has_text="Halfvolle melk")
    expect(melk.locator("img")).to_have_count(1)
    klopt("het andere apparaat ziet naam, prijs en winkel",
          melk.locator(".prijs").inner_text() == "€ 1,19" and melk.locator(":scope > .embleem").inner_text() == "AH")

    toon(a, "Appels")
    a.get_by_role("button", name="Aanpassen: Appels").click()
    a.click("#emoji-knop")
    a.get_by_role("button", name="Plaatje 🍐").click()
    a.click("#product-form button[type=submit]")
    klopt("ander plaatje kiezen", a.locator(".tegel", has_text="Appels").locator(".plaatje").inner_text() == "🍐")
    a.get_by_role("button", name="Aanpassen: Appels").click()
    a.click("#verwijder")
    voeg(a, "appels")
    terug = a.locator(".tegel", has_text="appels")
    klopt("opnieuw toevoegen onthoudt prijs en winkel",
          terug.locator(".prijs").inner_text() == "€ 2,50" and terug.locator(":scope > .embleem").inner_text() == "Lidl")
    a.get_by_role("button", name="Prijs van appels").click()
    a.fill("#product-prijs", "duur")
    a.click("#product-form button[type=submit]")
    klopt("onleesbare prijs wordt gemeld", "1,29" in a.inner_text("#product-melding"))
    a.screenshot(path=ROOT / "werk" / "aanpassen.png")
    a.click("#product-dicht")
    sync(a)

    print("Aanbiedingen")
    morgen = (date.today() + timedelta(days=1)).isoformat()
    gisteren = (date.today() - timedelta(days=1)).isoformat()
    def aanbod(naam, prijs, oud, tot):
        return {"naam": naam, "actie": "VOOR " + str(prijs), "prijs": prijs, "oud": oud, "van": gisteren, "tot": tot, "plaatje": "", "groep": ""}
    github.bestanden["aanbiedingen.json"] = json.dumps({"winkels": {"ah": {
        "bijgewerkt": "2030-01-02T06:00:00+01:00", "fout": None, "folder": "https://www.ah.nl/bonus",
        "aanbiedingen": [aanbod("AH Halfvolle melk", 99, 119, morgen), aanbod("Melkchocolade", 150, 200, morgen),
                         aanbod("Verlopen kaas", 100, 200, gisteren),
                         aanbod("Jupiler krat", 1000, 1500, morgen)]}},
        "nonfood": {"bijgewerkt": "2030-01-02T06:00:00+01:00", "fout": None, "folder": "https://www.lidl.nl/", "aanbiedingen": [
            {**aanbod("Accuboormachine", 3999, 4499, "2099-01-09"), "van": "2099-01-03", "groep": "Bouwmarkt & tuin"},
            {**aanbod("Airfryer", 3999, 4799, morgen), "groep": "Keuken & Huishouden"}]}}).encode()
    a.click("#tab-aanbiedingen")
    a.evaluate("Aanbiedingen.haal(true)")
    expect(a.locator(".aanbod")).to_have_count(2)
    klopt("verlopen aanbiedingen en alcohol staan er niet bij", a.locator(".aanbod", has_text="Jupiler").count() == 0)
    klopt("bijgewerkt en geldigheid staan erbij", "Bijgewerkt op 2 januari" in a.inner_text("#aanbod-stand") and "t/m" in a.locator(".aanbod small").first.inner_text())
    klopt("melk past niet bij melkchocolade", a.evaluate("[Aanbiedingen.past('melk', 'AH Halfvolle melk'), Aanbiedingen.past('melk', 'Melkchocolade')]") == [True, False])
    klopt("standaard alle winkels, met kopjes per soort", a.locator("#winkelkeuze [aria-pressed=true]").inner_text() == "Alle winkels" and a.locator("#aanbod .zone").count() >= 2)
    a.get_by_role("button", name="🔨 Non-food").click()
    koppen = a.locator("#aanbod .zone").all_inner_texts()
    klopt("non-food staat apart, per dag", a.locator(".aanbod").count() == 2 and koppen[0] == "Nu in de winkel" and koppen[1].startswith("Vanaf ") and not a.locator("#winkelkeuze").is_visible())
    a.get_by_role("button", name="Bouwmarkt & tuin").click()
    klopt("non-food per soort", a.locator(".aanbod").count() == 1)
    a.screenshot(path=ROOT / "werk" / "nonfood.png")
    a.get_by_role("button", name="🛒 Boodschappen").click()
    klopt("en terug bij de boodschappen", a.locator(".aanbod").count() == 2 and a.locator("#winkelkeuze").is_visible())
    soorten = a.evaluate("""() => [['Spa Reine water', ''], ['Heineken pils', ''], ['AH Pindakaas', ''], ['Appelbeignets', ''], ['IJsbergsla', 'F+V'], ['Robijn wasmiddel', '']].map(([naam, groep]) => Soorten.van({ naam, groep }))""")
    klopt("soorten kloppen", soorten == ["drinken", "alcohol", "voorraad", "brood", "groente", "huis"])
    a.get_by_role("button", name="Bekijk AH Halfvolle melk").click()
    klopt("een aanbieding opent in de app", "Geldig:" in a.inner_text("#aanbieding") and "€ 0,99" in a.inner_text("#aanbieding"))
    a.click("#aanbieding-dicht")
    breedte = lambda: a.locator(".aanbod").first.bounding_box()["width"]
    maten = {}
    for maat in ["middel", "groot", "enorm"]:
        a.evaluate("m => zetAanbodmaat(m)", maat)
        maten[maat] = breedte()
    klopt("foto's in verschillende maten", maten["middel"] < maten["groot"] < maten["enorm"])
    a.evaluate("zetAanbodmaat('groot')")
    s = a.evaluate("""() => {
      const z = (naam, t) => Aanbiedingen.score(naam, t.split(' '));
      return [z('Spa Reine water', 'spa'), z('Spaanse camembert', 'spa'), z('Spa Reine water', 'spa water'), z('Spawater blauw', 'spa water'),
              z('Lays Superchips', 'chips'), z('Gedroogde worst', 'chips'), z('Chipsmix', 'chips')];
    }""")
    klopt("zoeken is precies", s == [2, 0, 2, 2, 1, 0, 1])
    a.evaluate("Vaak.noteer('melk', 1); Vaak.noteer('melk', 2); bewaar(); Aanbiedingen.open()")
    klopt("vaak gekocht staat bovenaan", "Wat jij vaak koopt" in a.locator("#aanbod .zone").first.inner_text() and a.locator(".aanbod.vaak").count() == 1)
    a.get_by_role("button", name=re.compile("^melk niet meer bovenaan$", re.I)).click()
    klopt("en is weg te halen", a.locator(".aanbod.vaak").count() == 0)
    a.get_by_role("button", name="Weggehaalde terugzetten").click()
    klopt("weer terug te zetten", a.locator(".aanbod.vaak").count() == 1)
    a.locator(".aanbod.vaak .niet").click()
    klopt("een verkeerde aanbieding gaat eruit", a.locator(".aanbod.vaak").count() == 0)
    a.get_by_role("button", name="Bekijk AH Halfvolle melk").click()
    klopt("de achterkant schuift niet mee", a.evaluate("getComputedStyle(document.documentElement).overflow") == "hidden")
    a.click("#aanbieding-dicht")
    r = a.evaluate("""() => [['1 + 1 GRATIS', 269], ['2e halve prijs', 200], ['3 VOOR 5.99', null], ['2+1 gratis', 100], ['25% korting', 100]]
      .map(([t, n]) => { const u = Winkels.reken(t, n); return u ? [u.stuks, u.samen, u.perStuk] : null })""")
    klopt("wat je betaalt bij 1+1 en 3 voor", r == [[2, 269, 135], [2, 300, 150], [3, 599, 200], [3, 200, 67], None])
    a.fill("#zoek", "melk")
    klopt("zoeken zegt bij welke winkel", "Gevonden bij: Albert Heijn (2)" in a.inner_text("#aanbod-stand"))
    a.fill("#zoek", "choco")
    klopt("zoeken in de aanbiedingen", a.locator(".aanbod").count() == 1)
    a.fill("#zoek", "")
    a.get_by_role("button", name="Op de lijst: AH Halfvolle melk").click()
    a.click("#tab-lijst")
    toon(a, "AH Halfvolle melk")
    nieuw = a.locator(".tegel", has_text="AH Halfvolle melk")
    klopt("op de lijst met actieprijs en winkel", nieuw.locator(".prijs").inner_text() == "€ 0,99" and nieuw.locator(":scope > .embleem").inner_text() == "AH")
    klopt("na de actie telt de gewone prijs weer",
          a.evaluate("([g]) => Winkels.prijs({ prijs: 99, normaal: 119, actieTot: g })", [gisteren]) == 119)
    a.get_by_role("button", name="Reclame voor AH Halfvolle melk").click()
    klopt("reclame met winkel en datums", "t/m" in a.inner_text("#reclame-lijst") and a.locator("#reclame .embleem").first.inner_text() == "AH")
    a.click("#reclame-dicht")

    print("Route en prijsverloop")
    klopt("actieprijs komt niet in de geschiedenis", a.evaluate("Prijzen.punten('ah-halfvolle-melk').length") == 0)
    zones = a.locator("#te-kopen .zone").all_inner_texts()
    klopt("de lijst staat op volgorde van de route", len(zones) >= 1 and all(" van 8 · " in z for z in zones))
    a.click("#route-knop")
    klopt("geen 'Algemeen' meer", "Algemeen" not in a.locator("#route-winkel option").all_inner_texts())
    a.select_option("#route-winkel", "ah")
    a.get_by_role("button", name="Zuivel en koelkast eerder").click()
    a.get_by_role("button", name="Zuivel en koelkast eerder").click()
    a.get_by_role("button", name="Zuivel en koelkast eerder").click()
    a.click("#route-dicht")
    klopt("de route is per winkel aan te passen", a.locator("#te-kopen .zone").first.inner_text().startswith("1 van 8"))
    def kies_plek(plek):
        a.get_by_role("button", name="Aanpassen: AH Halfvolle melk").click()
        a.select_option("#product-plek", plek)
        a.click("#product-form button[type=submit]")
        expect(a.locator("#product")).to_be_hidden()
    kies_plek("7")
    klopt("een product krijgt een eigen plek", "7 van 8 · achteraan" in a.locator("#te-kopen .zone").all_inner_texts())
    sync(a)
    sync(b)
    klopt("de plek komt op het andere apparaat", b.evaluate("Afdelingen.eigenPlek(lijst.plekken, 'ah', 'AH Halfvolle melk')") == 7)
    kies_plek("0")
    klopt("terug naar vanzelf", "7 van 8 · achteraan" not in a.locator("#te-kopen .zone").all_inner_texts())
    a.evaluate("""() => { lijst.prijzen.chocolade = { naam: 'Chocolade', punten: { '2026-06-01|ah': { datum: '2026-06-01', prijs: 78, winkel: 'ah', updatedAt: 1, weg: false } } }; bewaar(); }""")
    voeg(a, "Chocolade")
    a.get_by_role("button", name="Prijs van Chocolade").click()
    a.fill("#product-prijs", "1,00")
    a.click("#product-form button[type=submit]")
    a.click("#tab-prijzen")
    a.get_by_role("button", name="Prijsverloop van Chocolade").click()
    kaart = a.locator(".prijskaart", has_text="Chocolade").inner_text()
    klopt("toen, nu en goedkoopst", "Toen: € 0,78" in kaart and "Nu: € 1,00" in kaart and "Goedkoopst: € 0,78" in kaart and "▲ € 0,22" in kaart)
    klopt("er is een grafiek", a.locator(".grafiek circle").count() == 2)
    a.screenshot(path=ROOT / "werk" / "prijzen.png")
    sync(a)
    sync(b)
    klopt("prijzen en route op het andere apparaat",
          b.evaluate("[Prijzen.punten('chocolade').length, Afdelingen.route(lijst.routes, 'ah')[0]]") == [2, "zuivel"])
    a.locator(".punten button").first.click()
    sync(a)
    sync(b)
    klopt("een foute prijs kun je wissen", b.evaluate("Prijzen.punten('chocolade').length") == 1)
    a.click("#tab-lijst")
    a.screenshot(path=ROOT / "werk" / "zones.png")

    winkel(a, "lidl")
    klopt("alleen de gekozen winkel", set(a.locator("#te-kopen .tegel > .embleem").all_inner_texts()) == {"Lidl"})
    klopt("geen 'Alles' meer", a.get_by_role("button", name="Alles").count() == 0)
    voeg(a, "Yoghurt")
    klopt("nieuw product krijgt de open winkel", a.locator(".tegel", has_text="Yoghurt").locator(":scope > .embleem").inner_text() == "Lidl")
    a.click("#instellingen-knop")
    a.select_option("#tegelmaat", "klein")
    a.click("#instellingen-dicht")
    klopt("kleine tegels", a.locator(".tegel").first.bounding_box()["width"] < 130)

    print("Scanner")
    context, e = apparaat()
    for lijstje in ("openbeautyfacts", "openproductsfacts"):
        context.route(f"https://world.{lijstje}.org/**", lambda route: route.fulfill(
            status=200 if "/8720" in route.request.url else 404, headers={"Access-Control-Allow-Origin": "*"},
            content_type="application/json", body=json.dumps({"product": {"product_name": "Babydoekjes"}})))
    context.route("https://world.openfoodfacts.org/**", lambda route: route.fulfill(
        status=200 if "/871" in route.request.url else 404, headers={"Access-Control-Allow-Origin": "*"},
        content_type="application/json", body=json.dumps({"product": {"product_name_nl": "Volle yoghurt", "brands": "AH"}})))
    e.evaluate("""() => {
      window.code = '8718906000001';
      window.BarcodeDetector = class { async detect() { return [{ rawValue: window.code }]; } };
      navigator.mediaDevices.getUserMedia = async () => {
        const doek = document.createElement('canvas'); doek.getContext('2d').fillRect(0, 0, 10, 10); return doek.captureStream(5);
      };
      HTMLMediaElement.prototype.play = async () => {};
    }""")
    e.click("#scan-knop")
    expect(e.locator("#scan-naam")).to_have_value("AH Volle yoghurt")
    e.fill("#scan-prijs", "1,09")
    e.click("#scan-form button")
    expect(e.locator("#scan-melding")).to_contain_text("staat op de lijst")
    klopt("gescand product staat op de lijst met prijs",
          e.evaluate("(() => { const i = lijst.items.find(i => i.naam === 'AH Volle yoghurt' && !i.verwijderd); return i && Winkels.prijs(i) })()") == 109)
    klopt("de prijs komt in de geschiedenis", e.evaluate("Prijzen.punten('ah-volle-yoghurt').length") == 1)
    e.evaluate("window.code = '1234567890128'")
    e.click("#scan-nog")
    expect(e.locator("#scan-melding")).to_contain_text("Onbekend product")
    e.fill("#scan-naam", "Eigen koekjes")
    e.click("#scan-form button")
    e.click("#scan-nog")
    expect(e.locator("#scan-naam")).to_have_value("Eigen koekjes")
    klopt("een onbekende code wordt onthouden", True)
    e.evaluate("window.code = '8720000000001'")
    e.click("#scan-nog")
    expect(e.locator("#scan-naam")).to_have_value("Babydoekjes")
    klopt("verzorging komt uit de zusterlijst", True)
    e.click("#scan-dicht")
    sync(e)
    klopt("codes gaan mee naar GitHub", github.lijst()["codes"]["1234567890128"]["naam"] == "Eigen koekjes")

    zonder = browser.new_context(service_workers="block")
    zonder.route("https://raw.githubusercontent.com/**", aanbiedingen)
    gast = zonder.new_page()
    gast.goto(ADRES)
    gast.click("#tab-aanbiedingen")
    expect(gast.locator(".aanbod")).to_have_count(2)
    klopt("ook zonder GitHub zijn de aanbiedingen te zien", True)
    zonder.close()

    print("Token en update")
    b.click("#instellingen-knop")
    klopt("GitHub staat verstopt", not b.locator("#token").is_visible())
    b.click("#geavanceerd summary")
    b.fill("#token", "verkeerd")
    b.click("#instellingen-form button[type=submit]")
    expect(b.locator("#instel-melding")).to_contain_text("Token werkt niet")
    klopt("verkeerd token wordt gemeld", True)
    context, c = apparaat()
    context.route("**/versie.json*", lambda route: route.fulfill(body='{"versie":"9.9"}', content_type="application/json"))
    c.evaluate("zoekUpdate()")
    c.wait_for_selector("#update-melding[open]")
    c.click("#update-later")
    klopt("melding van nieuwe versie, met knop na Later", c.locator("#nieuwe-versie").is_visible())

    context, d = apparaat(sw="allow")
    d.evaluate("navigator.serviceWorker.ready")
    context.set_offline(True)
    d.reload()
    klopt("de app opent zonder internet", d.locator("h1").inner_text() == "Boodschappen")

    klopt("geen fouten in de pagina", not meldingen)
    for m in meldingen:
        print(m)
    a.screenshot(path=ROOT / "werk" / "telefoon.png")
    browser.close()

server.shutdown()
print("\nAlles goed." if not fouten else f"\n{len(fouten)} fout(en).")
sys.exit(bool(fouten))
