"""Zet een nieuw versienummer op alle plekken. Gebruik: python gereedschap/versie.py 1.1

Het nummer staat ook achter de bestandsadressen in index.html: zonder dat gebruikt de telefoon
na "Nieuwe versie" nog tot tien minuten de oude bestanden."""
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NIEUW = sys.argv[1]
MAANDEN = "januari februari maart april mei juni juli augustus september oktober november december".split()


def vervang(bestand, patroon, door):
    pad = ROOT / bestand
    tekst, aantal = re.subn(patroon, door, pad.read_bytes().decode("utf-8"))
    assert aantal, bestand
    pad.write_bytes(tekst.encode("utf-8"))


nu = datetime.now()
vervang("js/config.js", r"versie: '[^']*'", f"versie: '{NIEUW}'")
vervang("js/config.js", r"bijgewerkt: '[^']*'",
        f"bijgewerkt: '{nu.day} {MAANDEN[nu.month - 1]} {nu.year} om {nu:%H:%M}'")
vervang("versie.json", r'"versie": "[^"]*"', f'"versie": "{NIEUW}"')
vervang("index.html", r'((?:href|src)="(?:css|js)/[^"?]+)(\?v=[^"]*)?"', rf'\g<1>?v={NIEUW}"')
