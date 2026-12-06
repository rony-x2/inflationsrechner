#!/usr/bin/env python3
"""Favicons für „Gehalt und Inflation“: steigende Linie auf Bernstein-Kachel (Logo-Familie der PoC-Seite)."""
import asyncio
from pathlib import Path
LINIE = '<path d="M3.5 19.5h17"/><path d="M5 16l4.2-4.4 3.3 2.6L19 7"/><path d="M15 7h4v4"/>'
FARBE = '#a4610f'   # Akzent im hellen Modus; weiße Linien gut lesbar
ZIEL = Path(__file__).parent.parent / 'seite'

def kachel(rund=True):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="{5.5 if rund else 0}" fill="{FARBE}"/>'
            f'<g fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" transform="translate(2.4 2.4) scale(.8)">{LINIE}</g></svg>')

async def pngs():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, px, rund in (('favicon-32.png', 32, True), ('apple-touch-icon.png', 180, False), ('icon-192.png', 192, True)):
            pg = await b.new_page(viewport={'width': px, 'height': px})
            await pg.set_content('<body style="margin:0;background:transparent">' + kachel(rund).replace('<svg ', f'<svg width="{px}" height="{px}" ', 1) + '</body>')
            await pg.screenshot(path=str(ZIEL / name), omit_background=True)
            await pg.close()
        await b.close()

if __name__ == '__main__':
    (ZIEL / 'favicon.svg').write_text(kachel() + '\n', encoding='utf-8')
    asyncio.run(pngs())
