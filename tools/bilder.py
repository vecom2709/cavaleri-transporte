# Bildpipeline: Originale aus media/ -> static/img/<name>-<breite>.(avif|webp|jpg)
# plus static/img/bilder.json (Maße, Breiten, Herkunft). Läuft auf dem eigenen Rechner;
# neue Uploads aus der Verwaltung (static/uploads) verarbeitet build.py selbst.
#   python tools/bilder.py             alles erzeugen (vorhandene Dateien bleiben)
#   python tools/bilder.py --pruefen   Ausschnitte als Kontaktbogen (media/_pruefung.jpg)
#   python tools/bilder.py --vorschau  kleine JPEG-Fassungen als ZIP (für Prüfungen anderswo)
#   python tools/bilder.py --nur a b   nur die genannten Bilder erzeugen (Logo/Icons bleiben)
import json, os, sys, zipfile
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageOps, ImageFilter, ImageDraw
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
M, OUT = os.path.join(R, "media"), os.path.join(R, "static", "img")
O, F, C, K = "originali/cavaleri-it/", "originali/fornite/", "originali/catalogo/", "kie/"
# name: (quelle, ausschnitt (l,o,r,u) als Bruchteile oder None, herkunft)
#   foto = Aufnahme des Unternehmens · catalogo = Firmenkatalog 2017 · visual = KI-Visualisierung · logo
B = {
 "hero": (K + "hero-pulito.png", None, "visual"),
 "flotta-scania": (F + "hero.jpg", None, "foto"), "flotta-schierata": (F + "flotta-schierata.jpg", (0, .25, 1, .78), "foto"),
 "scania-aeroporto": (F + "aeroporto.jpg", (0, .18, 1, .82), "foto"), "scania-imbarco": (F + "imbarco.jpg", None, "foto"),
 "ribaltabile": (F + "ribaltabile.jpg", (0, .2, 1, .8), "foto"), "ribaltabili-toscana": (F + "ribaltabili-toscana.jpg", None, "foto"),
 "rimorchio-kogel": (F + "rimorchio-kogel.jpg", (0, .2, 1, .8), "foto"), "rimorchio-krone": (F + "rimorchio-krone.jpg", (0, .2, 1, .8), "foto"),
 "daf-piazzale": (F + "daf-piazzale.jpg", (0, .25, 1, .78), "foto"), "lavoro-cabina": (F + "lavoro-cabina.jpg", None, "foto"),
 "persona-francesco": (F + "persona-francesco.jpg", None, "foto"), "persona-giusy": (F + "persona-giusy.jpg", None, "foto"),
 "persona-tonino": (F + "persona-tonino.jpg", None, "foto"),
 "sede-piazzale": (O + "slider1.jpg", None, "foto"), "sede-deposito": (O + "slider2.jpg", None, "foto"),
 "sede-semirimorchi": (O + "slider3.jpg", None, "foto"), "flotta-fila": (O + "home1.jpg", None, "foto"),
 "sede-uffici": (O + "home2.jpg", None, "foto"), "sede-coperture": (O + "home2b.jpg", None, "foto"),
 "deposito-laterizi": (O + "home2c.jpg", None, "foto"), "coperture-esposizione": (O + "home4.jpg", None, "foto"),
 "azienda-sede": (O + "azienda.jpg", None, "foto"), "storia-1989": (O + "azienda1.jpg", None, "foto"),
 "contatti-flotta": (O + "contatti.jpg", None, "foto"), "flotta-panorama": (O + "footer.jpg", None, "foto"),
 "astre-plus": (O + "astre-plus.jpg", None, "foto"), "trasporti-fila": (O + "trasporti.jpg", None, "foto"),
 "ingrosso-panorama": (O + "ingrosso-edilizia.jpg", None, "foto"),
 "storia-1974": (C + "p02_0.png", (0, 0, 1, .455), "catalogo"),
 "logo-astre": (O + "home3.jpg", None, "logo"),
 "piazzale-poster": ("originali/video/piazzale-poster.jpg", None, "foto"),
 # Neue Sede Catania (Dezember 2026): Originalfotos, aufbereitet mit media/originali/catania/aufbereiten.py
 "catania-esterno": ("originali/catania/catania-esterno.jpg", None, "foto"),
 "catania-interno": ("originali/catania/catania-interno.jpg", None, "foto"),
 # Partnerlogos: ASTRE aus dem offiziellen SVG von astre.fr, Serapide Trans aus der Beschilderung in Catania
 "logo-astre-ufficiale": ("originali/partner/astre-logo.png", None, "logo"),
 "logo-serapide": ("originali/partner/serapide-logo.png", None, "logo"),
}
for i in range(1, 13): B[f"trasporti-{i}"] = (O + f"trasporti{i}.jpg", None, "foto")
for i in range(1, 8): B[f"ingrosso-{i}"] = (O + f"ingrosso-edilizia{i}.jpg", None, "foto")
for i in range(1, 21): B[f"gallery-{i:02d}"] = (O + f"gallery/{i:02d}g.jpg", None, "foto")
for i in range(1, 11): B[f"marchio-{i:02d}"] = (O + f"marchi-trattati/{i:02d}.jpg", None, "logo")
P22 = lambda x0, y0, x1, y1: (x0 / 909, .1 + y0 / 1029 * .8, x1 / 909, .1 + y1 / 1029 * .8)
B.update({
 "prod-forati": (C + "p22_0.png", P22(40, 215, 860, 368), "catalogo"),
 "prod-tavelle": (C + "p22_0.png", P22(25, 450, 395, 572), "catalogo"),
 "prod-poroton": (C + "p22_0.png", P22(415, 465, 885, 632), "catalogo"),
 "prod-mattone": (C + "p22_0.png", P22(40, 720, 160, 870), "catalogo"),
 "prod-tufo": (C + "p22_0.png", P22(220, 728, 380, 875), "catalogo"),
 "prod-cemento": (C + "p22_0.png", P22(400, 750, 620, 850), "catalogo"),
 "prod-inerti": (C + "p22_0.png", P22(698, 708, 866, 872), "catalogo"),
 "prod-granulati": (C + "p04_0.png", (.03, .158, .97, .27), "catalogo"),
 "prod-porfido": (C + "p20_0.png", (0, .127, 1, .33), "catalogo"),
 "prod-cubetti": (C + "p21_0.png", (0, .12, 1, .29), "catalogo"),
 "prod-rivestimento": (C + "p13_0.png", (.02, .058, .34, .25), "catalogo"),
 "mare-stiva": (K + "mare-stiva.png", None, "visual"), "mare-traghetto": (K + "mare-traghetto.png", None, "visual"),
 "mare-porto": (K + "mare-porto.png", None, "visual"),
 "hero-porto": ("originali/vorlage/porto-sera.jpg", None, "visual"),   # Startbild nach Vorlage (KI-Darstellung, Schrift entfernt)
 "prod-frangisoli": (K + "prodotto-frangisoli.png", None, "visual"), "prod-fontana": (K + "prodotto-fontana.png", None, "visual"),
})
BREITEN = [480, 800, 1200, 1600, 2400, 3200]

def laden(name):
    q, box, herk = B[name]
    p = os.path.join(M, q)
    if not os.path.exists(p): return None, herk
    im = ImageOps.exif_transpose(Image.open(p)).convert("RGB")
    if box:
        w, h = im.size
        im = im.crop((round(box[0] * w), round(box[1] * h), round(box[2] * w), round(box[3] * h)))
    if name.startswith("marchio-"):          # grauen Grund der Original-Logos auf Weiß setzen
        px = im.load()
        for y in range(im.size[1]):
            for x in range(im.size[0]):
                r, g, b = px[x, y]
                if min(r, g, b) > 222 and max(r, g, b) - min(r, g, b) < 10: px[x, y] = (255, 255, 255)
    return im, herk

def eins(name):
    im, herk = laden(name)
    if im is None: return name, None
    w, h = im.size
    breiten = sorted(set([b for b in BREITEN if b < w * 0.98] + [min(w, 3840)]))
    for b in breiten:
        ziel = os.path.join(OUT, f"{name}-{b}")
        if all(os.path.exists(ziel + e) for e in (".avif", ".webp", ".jpg")): continue
        x = im if b == w else im.resize((b, round(h * b / w)), Image.LANCZOS)
        if b < w: x = x.filter(ImageFilter.UnsharpMask(radius=0.6, percent=40, threshold=2))
        x.save(ziel + ".jpg", quality=82, progressive=True)
        x.save(ziel + ".webp", quality=80, method=5)
        x.save(ziel + ".avif", quality=58, speed=6)
    return name, {"w": w, "h": h, "breiten": breiten, "herkunft": herk}

def logo_und_icons():
    src = Image.open(os.path.join(M, O + "logo.png")).convert("RGBA")
    src = src.crop(src.getbbox())
    os.makedirs(os.path.join(R, "static", "marke"), exist_ok=True)
    for hpx in (96, 144, 240):
        x = src.resize((round(src.width * hpx / src.height), hpx), Image.LANCZOS)
        x.save(os.path.join(R, "static", "marke", f"logo-cavaleri-{hpx}.png"), optimize=True)
        x.save(os.path.join(R, "static", "marke", f"logo-cavaleri-{hpx}.webp"), quality=92, method=6)
    rauta = src.crop((0, 0, round(src.height * 0.88), src.height))          # Raute mit C
    for s, n in ((32, "favicon-32.png"), (180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")):
        c = Image.new("RGBA", (s, s), (255, 255, 255, 255) if s >= 180 else (0, 0, 0, 0))
        k = rauta.copy(); k.thumbnail((round(s * .86), round(s * .86)), Image.LANCZOS)
        c.alpha_composite(k, ((s - k.width) // 2, (s - k.height) // 2))
        c.save(os.path.join(R, "static", n))
    ico = Image.new("RGBA", (48, 48), (0, 0, 0, 0)); k = rauta.copy(); k.thumbnail((46, 46), Image.LANCZOS)
    ico.alpha_composite(k, ((48 - k.width) // 2, (48 - k.height) // 2)); ico.save(os.path.join(R, "static", "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
    return {"w": src.width, "h": src.height}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    if "--pruefen" in sys.argv:
        namen = [n for n in B if n.startswith(tuple(sys.argv[2:]) or ("prod-", "storia-1974"))]
        teile = [(n, laden(n)[0]) for n in namen]; teile = [(n, t) for n, t in teile if t]
        bogen = Image.new("RGB", (1800, 340 * ((len(teile) + 3) // 4)), "white"); d = ImageDraw.Draw(bogen)
        for i, (n, t) in enumerate(teile):
            s = t.size; t = t.copy(); t.thumbnail((440, 300)); x, y = (i % 4) * 450, (i // 4) * 340
            bogen.paste(t, (x, y)); d.text((x, y + 305), f"{n} {s}", fill="black")
        bogen.save(os.path.join(M, "_pruefung.jpg"), quality=85); print("Bogen:", len(teile)); sys.exit()
    mp = os.path.join(OUT, "bilder.json")
    if "--vorschau" in sys.argv:
        man = json.load(open(mp, encoding="utf-8"))
        z = os.path.join(M, "_vorschau.zip")
        with zipfile.ZipFile(z, "w", zipfile.ZIP_STORED) as zf:
            zf.write(mp, "img/bilder.json")
            for n, v in man.items():
                if n.startswith('_'): continue
                b = max([x for x in v["breiten"] if x <= (1600 if n == "hero" else 800)] or [min(v["breiten"])])
                zf.write(os.path.join(OUT, f"{n}-{b}.jpg"), f"img/{n}-{b}.jpg")
            for f in os.listdir(os.path.join(R, "static", "marke")): zf.write(os.path.join(R, "static", "marke", f), "marke/" + f)
            for f in ("favicon-32.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "favicon.ico"): zf.write(os.path.join(R, "static", f), f)
            for f in os.listdir(os.path.join(R, "static", "fonts")): zf.write(os.path.join(R, "static", "fonts", f), "fonts/" + f)
        print("Vorschau-ZIP:", z, os.path.getsize(z) // 1024, "KB"); sys.exit()
    manifest = json.load(open(mp, encoding="utf-8")) if os.path.exists(mp) else {}
    namen = list(B)
    if "--nur" in sys.argv:
        namen = [n for n in sys.argv[sys.argv.index("--nur") + 1:] if n in B]
    else:
        manifest["_logo"] = logo_und_icons()
    with ProcessPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) - 2)) as ex:
        ergebnisse = list(ex.map(eins, namen))
    fehlt = [n for n, v in ergebnisse if v is None]
    manifest.update({n: v for n, v in ergebnisse if v})
    json.dump(manifest, open(mp, "w", encoding="utf-8"), indent=1)
    print(len(manifest), "Einträge im Manifest; fehlen:", fehlt)
