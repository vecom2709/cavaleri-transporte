#!/usr/bin/env python3
"""Prüflauf mit Playwright: Screenshots je Seite und Breite, Konsolenfehler, kaputte Links,
horizontales Scrollen. Aufruf: python3 tools/pruefung.py <basis-url> <ausgabeordner> [seiten...]"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
BASE = sys.argv[1].rstrip("/"); OUT = sys.argv[2]
SEITEN = sys.argv[3:] or ["/", "/azienda/", "/trasporti/", "/trasporti/legname/", "/flotta/", "/collegamenti-marittimi/", "/ingrosso-edilizia/",
                          "/partner/", "/gallery/", "/contatti/", "/preventivo/", "/privacy-policy/", "/de/", "/en/"]
BREITEN = [(1440, 900), (390, 844)]
async def main():
    os.makedirs(OUT, exist_ok=True); bericht = {}
    exe = os.environ.get("CHROME")
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=exe) if exe else await p.chromium.launch()
        for w, h in BREITEN:
            ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
            for s in SEITEN:
                pg = await ctx.new_page(); fehler = []
                pg.on("console", lambda m, f=fehler: m.type == "error" and f.append(m.text))
                pg.on("pageerror", lambda ex, f=fehler: f.append(str(ex)))
                r = await pg.goto(BASE + s, wait_until="networkidle")
                await pg.evaluate("document.querySelectorAll('[data-reveal]').forEach(e=>e.classList.add('is-in'))")
                await pg.evaluate("""async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
                    document.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager'); scrollTo(0, 0); }""")
                await pg.wait_for_load_state("networkidle")
                await pg.evaluate("Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })))")
                await pg.wait_for_timeout(1700)
                await pg.wait_for_timeout(300)
                info = await pg.evaluate("""() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
                    broken: [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.loading !== 'lazy').map(i => i.currentSrc || i.src).slice(0,5),
                    h: document.documentElement.scrollHeight})""")
                name = s.strip("/").replace("/", "_") or "home"
                await pg.screenshot(path=f"{OUT}/{name}-{w}.jpg", full_page=True, type="jpeg", quality=62)
                bericht[f"{s}@{w}"] = {"status": r.status, "fehler": fehler[:5], "horizontal": info["sw"] > info["cw"] + 1, "kaputt": info["broken"], "hoehe": info["h"]}
                await pg.close()
            await ctx.close()
        await b.close()
    json.dump(bericht, open(f"{OUT}/bericht.json", "w"), indent=1, ensure_ascii=False)
    for k, v in bericht.items():
        if v["status"] != 200 or v["fehler"] or v["horizontal"] or v["kaputt"]: print("PROBLEM", k, v)
    print("geprüft:", len(bericht))
asyncio.run(main())
