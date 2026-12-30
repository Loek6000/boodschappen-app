"""Maakt de twee app-iconen. Gebruik: python gereedschap/iconen.py (vraagt Playwright en Edge)."""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    pagina = browser.new_page()
    for maat in (192, 512):
        pagina.set_viewport_size({"width": maat, "height": maat})
        pagina.set_content(f"<body style='margin:0;width:{maat}px;height:{maat}px;background:#121417;display:flex;"
                           f"align-items:center;justify-content:center;font-size:{maat * 0.62}px;line-height:1'>🛒</body>")
        pagina.screenshot(path=ROOT / "iconen" / f"icoon-{maat}.png")
    browser.close()
