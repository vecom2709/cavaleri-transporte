#!/usr/bin/env python3
"""Cavaleri S.r.l. – Website 2.0 · statischer Seitengenerator.
Liest content/*.json (gepflegt über /admin), static/ und src/ und schreibt die fertige
Website nach dist/. Läuft lokal und bei Netlify (Build-Befehl: python3 tools/build.py).

Umgebungsvariablen:
  SITE_URL    kanonische Adresse (Standard https://www.cavaleri.it)
  INDICIZZA   "1" erlaubt Suchmaschinen die Indexierung (erst zum Livegang setzen)
"""
import copy, datetime, hashlib, html, json, math, os, re, shutil, sys

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C, S, SRC, D = (os.path.join(R, x) for x in ("content", "static", "src", "dist"))
# Business Center: Inhalte können aus einem anderen Ordner kommen (Export), Ausgabe für die Entwurfs-Vorschau getrennt
if os.environ.get("CAV_CONTENT"): C = os.path.abspath(os.environ["CAV_CONTENT"])
if os.environ.get("CAV_DIST"): D = os.path.join(R, os.environ["CAV_DIST"])
LANGS = ["it", "de", "en"]
PRE = {"it": "", "de": "/de", "en": "/en"}
LOCALE = {"it": "it_IT", "de": "de_DE", "en": "en_GB"}
SITE = (os.environ.get("SITE_URL") or "https://www.cavaleri.it").rstrip("/")
INDEX = os.environ.get("INDICIZZA") == "1"
OGGI = datetime.date.today().isoformat()

def e(s): return html.escape(str(s if s is not None else ""), quote=True)

# ---------------------------------------------------------------- Inhalte
def merge(base, over):
    if isinstance(base, dict) and isinstance(over, dict):
        out = dict(base)
        for k, v in over.items():
            out[k] = merge(base.get(k), v) if k in base else v
        return out
    if isinstance(base, list) and isinstance(over, list):
        if base and isinstance(base[0], dict):
            return [merge(b, over[i]) if i < len(over) and isinstance(over[i], dict) else b for i, b in enumerate(base)]
        return over if over else base
    return base if over in (None, "") else over

RAW = {n[:-5]: json.load(open(os.path.join(C, n), encoding="utf-8")) for n in os.listdir(C) if n.endswith(".json") and not n.startswith("_")}
# Medien aus der Bibliothek des Business Centers (Namen mit Präfix m-), ausgeliefert unter /m/
CMS = json.load(open(os.path.join(C, "_media.json"), encoding="utf-8")) if os.path.exists(os.path.join(C, "_media.json")) else {}
def content(name, lang):
    r = RAW[name]
    return merge(r["it"], r.get(lang, {})) if lang != "it" else r["it"]

# ---------------------------------------------------------------- Dateien mit Prüfsumme
HASHES = {}
def digest(path):
    if path not in HASHES:
        HASHES[path] = hashlib.sha256(open(path, "rb").read()).hexdigest()[:10]
    return HASHES[path]

def publish(src, rel):
    """Kopiert eine Datei mit Prüfsumme im Namen nach dist/ und gibt die URL zurück."""
    stem, ext = os.path.splitext(rel)
    url = f"/{stem}.{digest(src)}{ext}"
    ziel = D + url
    if not os.path.exists(ziel):
        os.makedirs(os.path.dirname(ziel), exist_ok=True)
        shutil.copyfile(src, ziel)
    return url

# ---------------------------------------------------------------- Bilder
MAN_P = os.path.join(S, "img", "bilder.json")
MAN = json.load(open(MAN_P, encoding="utf-8")) if os.path.exists(MAN_P) else {}
UP = {}

def upload_variants(path):
    """Bilder aus der Verwaltung (/uploads/...) beim Bauen in WebP und JPEG umrechnen."""
    if path in UP: return UP[path]
    src = S + path
    try:
        from PIL import Image, ImageOps
        im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    except Exception:
        UP[path] = None; return None
    w, h = im.size; br = sorted(set([b for b in (480, 800, 1200, 1600, 2400) if b < w] + [min(w, 2400)]))
    stem = re.sub(r"[^a-z0-9-]+", "-", os.path.splitext(os.path.basename(path))[0].lower())
    out = {"w": w, "h": h, "breiten": br, "herkunft": "foto", "urls": {}}
    tmp = os.path.join(D, "_tmp"); os.makedirs(tmp, exist_ok=True)
    for b in br:
        x = im if b == w else im.resize((b, round(h * b / w)))
        for ext, kw in ((".webp", {"quality": 80}), (".jpg", {"quality": 82, "progressive": True})):
            p = os.path.join(tmp, f"{stem}-{b}{ext}"); x.save(p, **kw)
            out["urls"][(b, ext)] = publish(p, f"img/u/{stem}-{b}{ext}")
    UP[path] = out
    return out

def img_url(name, b, ext):
    if name in CMS: return CMS[name]["urls"].get(f"{b}{ext}", "")
    if name.startswith("/"):
        v = upload_variants(name); return v["urls"][(b, ext)] if v else name
    return publish(os.path.join(S, "img", f"{name}-{b}{ext}"), f"img/{name}-{b}{ext}")

def meta(name):
    if not name: return None
    if name.startswith("/"): return upload_variants(name)
    if name in CMS: return CMS[name] if CMS[name].get("w") else None
    m = MAN.get(name)
    if not m: return None
    da = [b for b in m["breiten"] if os.path.exists(os.path.join(S, "img", f"{name}-{b}.jpg"))]
    return {**m, "breiten": da} if da else None

def srcset(name, ext, m, maxw=None):
    exts = (".webp", ".jpg") if name.startswith("/") or name in CMS else (".avif", ".webp", ".jpg")
    if ext not in exts: return ""
    ok = lambda b: name.startswith("/") or name in CMS or os.path.exists(os.path.join(S, "img", f"{name}-{b}{ext}"))
    return ", ".join(f"{img_url(name, b, ext)} {b}w" for b in m["breiten"] if (not maxw or b <= maxw or b == m["breiten"][0]) and ok(b))

class Ctx:
    def __init__(self, lang):
        self.lang = lang; self.g = content("generale", lang); self.ui = self.g["ui"]
    def u(self, slug=""):
        slug = {"home": "", "azienda": "azienda/", "trasporti": "trasporti/", "magazzini": "magazzini-logistica/", "flotta": "flotta/", "marittimo": "collegamenti-marittimi/",
                "edilizia": "ingrosso-edilizia/", "partner": "partner/", "gallery": "gallery/", "contatti": "contatti/",
                "preventivo": "preventivo/", "privacy": "privacy-policy/", "note": "note-legali/", "carriere": "lavora-con-noi/"}.get(slug, slug)
        return f"{PRE[self.lang]}/{slug}"
    def pic(self, name, alt="", sizes="100vw", cls="", eager=False, fit=None, maxw=None, tag=True):
        m = meta(name)
        if not m:
            return f'<span class="ph-missing {e(cls)}" role="img" aria-label="{e(alt)}"></span>'
        br = m["breiten"]; mid = min(br, key=lambda b: abs(b - 1200))
        src = img_url(name, mid, ".jpg")
        load = 'fetchpriority="high" decoding="async"' if eager else 'loading="lazy" decoding="async"'
        sources = "".join(f'<source type="image/{x[1:]}" srcset="{srcset(name, x, m, maxw)}" sizes="{e(sizes)}">'
                          for x in (".avif", ".webp") if srcset(name, x, m, maxw))
        style = f' style="object-position:{e(fit)}"' if fit else ""
        out = (f'<picture class="{e(cls)}">{sources}<img src="{src}" srcset="{srcset(name, ".jpg", m, maxw)}" sizes="{e(sizes)}" '
               f'width="{m["w"]}" height="{m["h"]}" alt="{e(alt)}" {load}{style}></picture>')
        if tag and m.get("herkunft") == "visual":
            out = f'<span class="vis">{out}<span class="vis-tag" title="{e(self.ui["visual_nota"])}">{e(self.ui["visual"])}</span></span>'
        return out
    def lb_attrs(self, name, caption=""):
        m = meta(name)
        if not m: return ""
        big = max([b for b in m["breiten"] if b <= 2400] or m["breiten"])
        a = f'href="{img_url(name, big, ".jpg")}" data-lb data-caption="{e(caption)}" data-alt="{e(caption)}"'
        a += f' data-jpg="{srcset(name, ".jpg", m)}" data-webp="{srcset(name, ".webp", m)}"'
        if not name.startswith("/") and name not in CMS: a += f' data-avif="{srcset(name, ".avif", m)}"'
        if m.get("herkunft") == "visual": a += " data-visual"
        return a
    def og(self, name):
        m = meta(name)
        if not m: return ""
        b = min(m["breiten"], key=lambda x: abs(x - 1200))
        return SITE + img_url(name, b, ".jpg")

def ic(name, cls="ic"):
    return f'<svg class="{cls}" aria-hidden="true" focusable="false"><use href="#i-{name}"/></svg>'

ICONS = {
 "nave": '<path d="M2.5 13.5h19l-2.6 4.2a2 2 0 0 1-1.7.9H6.8a2 2 0 0 1-1.7-.9z"/><path d="M6 13.5v-4h12v4M9 9.5v-3h6v3"/><path d="M2 21.5c1.6 0 2-.9 3.3-.9s1.8.9 3.3.9 2-.9 3.4-.9 1.8.9 3.3.9 2-.9 3.3-.9 1.8.9 3.4.9"/>',
 "italia": '<path d="M8 3 4 21M16 3l4 18"/><path d="M12 4v2.5M12 10v3M12 17v3"/>',
 "europa": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
 "calendario": '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
 "persone": '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.2c2.6.2 4.5 2.3 4.5 5.3"/>',
 "magazzino": '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8M7 16.5h10"/>',
 "piazzale": '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18" opacity=".5"/>',
 "scudo": '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.4-4.4"/>',
 "stretta": '<circle cx="12" cy="9" r="5.5"/><path d="m8.6 13.4-1.6 7.6 5-2.6 5 2.6-1.6-7.6"/>',
 "cumulo": '<path d="M2 19.5c2.5-6 5.5-10 10-10s7.5 4 10 10z"/><path d="M8 15.5h.01M12 13.5h.01M15.5 16h.01M10.5 17.5h.01"/>',
 "spiga": '<path d="M12 21V8"/><path d="M12 12c-2.4 0-4-1.6-4-4 2.4 0 4 1.6 4 4zm0 0c2.4 0 4-1.6 4-4-2.4 0-4 1.6-4 4zM12 17c-2.4 0-4-1.6-4-4 2.4 0 4 1.6 4 4zm0 0c2.4 0 4-1.6 4-4-2.4 0-4 1.6-4 4zM12 8c-1.2-1-1.5-2.6 0-5 1.5 2.4 1.2 4 0 5z"/>',
 "riciclo": '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
 "camion": '<path d="M2.5 16.5v-10h11v10M13.5 9.5h4L21 13v3.5h-1.5"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/><path d="M8.8 16.5h6.9M2.5 16.5h2.7"/>',
 "tronchi": '<circle cx="6.5" cy="16" r="3"/><circle cx="12" cy="10.5" r="3"/><circle cx="17.5" cy="16" r="3"/><circle cx="6.5" cy="16" r=".7"/><circle cx="12" cy="10.5" r=".7"/><circle cx="17.5" cy="16" r=".7"/>',
 "mattoni": '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19"/>',
 "colli": '<rect x="3" y="11" width="8" height="8" rx=".8"/><rect x="13" y="11" width="8" height="8" rx=".8"/><rect x="8" y="3" width="8" height="8" rx=".8"/>',
 "pallet": '<rect x="5" y="4" width="14" height="10" rx=".8"/><path d="M3 14h18M3 17.5h18M5 14v6M12 14v6M19 14v6"/>',
 "ritiro": '<path d="M3.5 8 12 4l8.5 4v8.5L12 20.5l-8.5-4z"/><path d="M3.5 8 12 12l8.5-4M12 12v8.5"/>',
 "carico": '<path d="M12 15V3M8 7l4-4 4 4"/><path d="M4 13v6.5h16V13"/>',
 "porto": '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 10.5h8M4.5 13.5A7.5 7.5 0 0 0 12 21a7.5 7.5 0 0 0 7.5-7.5"/>',
 "approdo": '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
 "consegna": '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7 5.6-5.5"/>',
 "radar": '<path d="m12 12 7-7"/><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
 "cuffie": '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.2"/><rect x="17" y="14" width="4" height="6" rx="1.2"/>',
 "occhio": '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 "orologio": '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
 "euro": '<path d="M17.5 6.5a7 7 0 1 0 0 11M4 10.5h9M4 13.5h9"/>',
 "tel": '<path d="M5 3.5h3.5L10 8l-2.2 1.3a11 11 0 0 0 6.9 6.9L16 14l4.5 1.5V19a1.5 1.5 0 0 1-1.6 1.5C10.5 20 4 13.5 3.5 5.1A1.5 1.5 0 0 1 5 3.5z"/>',
 "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
 "pin": '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
 "freccia": '<path d="M4 12h15m-5-5 5 5-5 5"/>', "chev": '<path d="m6 9 6 6 6-6"/>', "chev-r": '<path d="m9 6 6 6-6 6"/>', "chev-l": '<path d="m15 6-6 6 6 6"/>',
 "x": '<path d="M6 6l12 12M18 6 6 18"/>', "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
 "zoom": '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4M11 8.5v5M8.5 11h5"/>', "fs": '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
 "play": '<path d="M8 5.5v13l10.5-6.5z"/>', "download": '<path d="M12 4v11M8 11l4 4 4-4M4 19.5h16"/>',
 "file": '<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5"/>',
 "upload": '<path d="M12 16V4M8 8l4-4 4 4M4 15v4.5h16V15"/>', "check": '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
 "globo": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
 "esterno": '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
 "facebook": '<path fill="currentColor" stroke="none" d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21z"/>',
 "instagram": '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"/>',
 "youtube": '<rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><path fill="currentColor" stroke="none" d="m10 9 5 3-5 3z"/>',
}
SPRITE = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' + "".join(
    f'<symbol id="i-{k}" viewBox="0 0 24 24">{v}</symbol>' for k, v in ICONS.items()) + "</svg>"

def tel_href(n): return "tel:" + re.sub(r"[^\d+]", "", n)

# ---------------------------------------------------------------- Bausteine
def head_section(eyebrow, title, text="", center=False, h="h2", extra=""):
    c = " center" if center else ""
    return (f'<div class="sec-head{c}" data-reveal>{f"<p class=eyebrow>{e(eyebrow)}</p>" if eyebrow else ""}'
            f'<{h}>{e(title)}</{h}>{f"<p class=lead>{e(text)}</p>" if text else ""}{extra}</div>')

def kpis(cx):
    out = []
    for k in cx.g["kpi"]:
        n = k["numero"]
        if k.get("formato") == "h24":
            val = '<span class="kpi-n">h24</span>'
        else:
            shown = str(n) if k.get("formato") == "anno" else f"{n:,}".replace(",", "." if cx.lang != "en" else ",")
            pre = f'<small>{e(k.get("prefisso", "").strip())}</small>' if k.get("prefisso") else ""
            val = f'<span class="kpi-n">{pre}<span data-count="{n}" data-fmt="{e(k.get("formato", ""))}">{shown}</span>{e(k.get("suffisso", ""))}</span>'
        out.append(f'<div class="kpi">{ic(k.get("icona", "calendario"))}{val}<span class="kpi-l">{e(k["etichetta"])}</span></div>')
    return f'<div class="kpis" data-reveal>{"".join(out)}</div>'

def cta_band(cx, titolo, testo, href=None):
    t0 = cx.g["dati"]["telefoni"][0]
    return (f'<section class="sec-tight"><div class="wrap"><div class="cta-band" data-reveal><h2>{e(titolo)}</h2><p>{e(testo)}</p>'
            f'<div class="btns"><a class="btn btn-quote" href="{href or cx.u("preventivo")}">{e(cx.g["cta_preventivo"])}{ic("freccia")}</a>'
            f'<a class="tel" href="{tel_href(t0)}">{ic("tel")}{e(t0)}</a></div></div></div></section>')

def svc_cards(cx, servizi, eyebrow_first=False):
    out = []
    for i, s in enumerate(servizi):
        out.append(f'<a class="card svc" href="{cx.u("trasporti/" + s["id"] + "/")}" data-reveal="{i % 3 + 1}">'
                   f'<span class="pic">{cx.pic(s["immagine"], s["titolo"], "(max-width:640px) 100vw, (max-width:1024px) 50vw, 33vw")}</span>'
                   f'<span class="svc-body"><span class="ic-box">{ic(s["icona"])}</span><h3>{e(s["titolo"])}</h3><p>{e(s["breve"])}</p>'
                   f'<span class="link">{e(cx.ui["scopri"])}{ic("freccia")}</span></span></a>')
    return f'<div class="svc-grid">{"".join(out)}</div>'

def features(items, cls="g3", cx=None):
    out = []
    for i, f in enumerate(items):
        inner = f'<span class="ic-box">{ic(f.get("icona", "check"))}</span><h3>{e(f["titolo"])}</h3><p>{e(f["testo"])}</p>'
        if cx and f.get("link"):
            out.append(f'<a class="card feat" href="{cx.u(f["link"])}" data-reveal="{i % 4 + 1}" style="text-decoration:none;color:inherit">{inner}</a>')
        else:
            out.append(f'<div class="card feat" data-reveal="{i % 4 + 1}">{inner}</div>')
    return f'<div class="grid {cls}">{"".join(out)}</div>'

def checks(items):
    return '<ul class="checks">' + "".join(
        f'<li><span class="ic-box">{ic(x.get("icona", "check"))}</span><span><b>{e(x["titolo"])}</b><span>{e(x["testo"])}</span></span></li>' for x in items) + "</ul>"

def prose(paras): return '<div class="prose">' + "".join(f"<p>{e(p)}</p>" for p in paras) + "</div>"

def crumbs(cx, trail):
    items = [(cx.g["nav"]["home"], cx.u())] + trail
    lis = "".join(f'<li><a href="{u}">{e(n)}</a></li>' if i < len(items) - 1 else f'<li aria-current="page">{e(n)}</li>' for i, (n, u) in enumerate(items))
    return f'<nav class="crumbs" aria-label="{e(cx.ui["breadcrumb"])}"><ol>{lis}</ol></nav>'

def page_head(cx, hero, trail, image=True, cta=True, extra=""):
    media = f'<div class="ph-media">{cx.pic(hero["immagine"], hero["titolo"], "(max-width:900px) 100vw, 54vw", eager=True)}</div>' if image and hero.get("immagine") else ""
    btns = f'<div class="btns"><a class="btn btn-quote" href="{cx.u("preventivo")}">{e(cx.g["cta_preventivo"])}{ic("freccia")}</a>{extra}</div>' if cta else ""
    return (f'<section class="ph{"" if media else " ph-plain"}"><div class="wrap ph-grid"><div>{crumbs(cx, trail)}'
            f'<p class="eyebrow">{e(hero.get("eyebrow", ""))}</p><h1>{e(hero["titolo"])}</h1><p class="lead">{e(hero.get("testo", ""))}</p>{btns}</div>{media}</div></section>')

def lb_dialog(cx):
    u = cx.ui
    return (f'<dialog class="lb" data-lightbox aria-label="{e(u["apri_immagine"])}"><div class="lb-bar"><span class="lb-count" aria-live="polite"></span>'
            f'<button class="icon-btn lb-zoom" type="button" aria-label="{e(u["ingrandisci"])}">{ic("zoom")}</button>'
            f'<button class="icon-btn lb-fs" type="button" aria-label="{e(u["schermo_intero"])}">{ic("fs")}</button>'
            f'<button class="icon-btn lb-x" type="button" aria-label="{e(u["chiudi"])}">{ic("x")}</button></div>'
            f'<div class="lb-stage"><button class="icon-btn lb-prev" type="button" aria-label="{e(u["precedente"])}">{ic("chev-l")}</button>'
            f'<button class="icon-btn lb-next" type="button" aria-label="{e(u["successivo"])}">{ic("chev-r")}</button></div>'
            f'<p class="lb-cap" aria-live="polite"></p></dialog>')

# ---------------------------------------------------------------- Karte
MP = json.load(open(os.path.join(SRC, "mappa.json")))
LON0, LAT1, K, SC = 6.2, 47.2, math.cos(math.radians(41.5)), 100.0
def proj(lon, lat): return ((lon - LON0) * K * SC, (LAT1 - lat) * SC)

def smooth(pts):
    """Catmull-Rom -> kubische Bézierkurven für weiche Routen."""
    p = [proj(x, y) for x, y in pts]
    d = f"M{p[0][0]:.1f} {p[0][1]:.1f}"
    for i in range(len(p) - 1):
        p0, p1, p2, p3 = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f"C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}"
    return d

LABEL = {"genova": (-18, -14, "end"), "livorno": (-18, 8, "end"), "civitavecchia": (-18, 8, "end"), "napoli": (18, 22, "start"), "ravenna": (18, -6, "start")}

def mappa(cx, mar, astre=True):
    W, H = MP["w"], MP["h"]
    land = "".join(f'<path class="mp-land" d="{d}"/>' for d in MP["laender"])
    it = "".join(f'<path class="mp-it" d="{d}"/>' for d in MP["italia"])
    sic = f'<path class="mp-sic" d="{MP["sicilia"]}"/>'
    routes, ports = [], []
    for i, p in enumerate(mar["porti"]):
        pts = [(p["lng"], p["lat"])] + [tuple(v) for v in p["via"]]
        routes.append(f'<path class="mp-route" data-port="{p["id"]}" d="{smooth(pts)}"/>')
        x, y = proj(p["lng"], p["lat"]); dx, dy, anc = LABEL.get(p["id"], (16, 6, "start"))
        ports.append(f'<g class="mp-port" data-port="{p["id"]}" tabindex="0" role="button" aria-pressed="false" aria-label="{e(p["nome"])}">'
                     f'<circle class="halo" cx="{x:.1f}" cy="{y:.1f}" r="26"/><circle class="dot" cx="{x:.1f}" cy="{y:.1f}" r="10"/>'
                     f'<text x="{x + dx:.1f}" y="{y + dy:.1f}" text-anchor="{anc}">{e(p["nome"])}</text></g>')
    hx, hy = proj(14.06, 37.49)
    hq = (f'<g class="mp-hq"><path d="M{hx:.1f} {hy - 15:.1f}l15 15-15 15-15-15z"/>'
          f'<text x="{hx:.1f}" y="{hy + 42:.1f}" text-anchor="middle">Caltanissetta</text></g>')
    ast = ""
    if astre:
        for pl in mar["piattaforme"]:
            x, y = proj(pl["lng"], pl["lat"])
            ast += (f'<g class="mp-astre"><rect x="{x - 7:.1f}" y="{y - 7:.1f}" width="14" height="14" rx="2"/>'
                    f'<text x="{x + 14:.1f}" y="{y - 10:.1f}">{e(pl["nome"].replace("Interporto di ", ""))}</text></g>')
    nm = {"it": ("Tirreno", "Adriatico", "Ionio"), "de": ("Tyrrhenisches Meer", "Adria", "Ionisches Meer"), "en": ("Tyrrhenian Sea", "Adriatic Sea", "Ionian Sea")}[cx.lang]
    seas = (f'<text class="mp-sea" x="{proj(10.2, 40.3)[0]:.0f}" y="{proj(10.2, 40.3)[1]:.0f}">{nm[0]}</text>'
            f'<text class="mp-sea" x="{proj(15.2, 43.6)[0]:.0f}" y="{proj(15.2, 43.6)[1]:.0f}" transform="rotate(32 {proj(15.2, 43.6)[0]:.0f} {proj(15.2, 43.6)[1]:.0f})">{nm[1]}</text>'
            f'<text class="mp-sea" x="{proj(16.9, 37.25)[0]:.0f}" y="{proj(16.9, 37.25)[1]:.0f}">{nm[2]}</text>')
    return (f'<svg viewBox="0 0 {W:.0f} {H:.0f}" role="img" aria-labelledby="mp-t"><title id="mp-t">{e(mar["mappa"]["titolo"])}</title>'
            f'<g>{land}{it}{sic}</g>{seas}<g class="mp-routes">{"".join(routes)}</g>{ast}{hq}{"".join(ports)}</svg>')

def sea_block(cx, mar, intro=None, astre=True):
    m = mar["mappa"]
    btns = "".join(f'<li><button class="port-btn" type="button" data-port-btn="{p["id"]}" aria-pressed="false"><span class="pn">{i + 1}</span>'
                   f'<span><b>{e(p["nome"])}</b><small>{e(p["regione"])} · {e(p["mare"])}</small></span>{ic("chev-r")}</button></li>'
                   for i, p in enumerate(mar["porti"]))
    panels = (f'<div class="port-panel" data-port-panel="_"><h3>{e(m["istruzione"])}</h3><p>{e(intro or mar["intro"]["testi"][0])}</p></div>' +
              "".join(f'<div class="port-panel" data-port-panel="{p["id"]}" hidden aria-live="polite"><h3>{e(p["nome"])} → {e(m["destinazione_testo"])}</h3>'
                      f'<p class="meta"><span class="chip">{ic("pin")}{e(p["regione"])}</span><span class="chip">{ic("nave")}{e(p["mare"])}</span></p><p>{e(p["testo"])}</p></div>'
                      for p in mar["porti"]))
    astre_lg = f'<span><i class="lg-astre"></i>{e(m["legenda_astre"])}</span>' if astre else ""
    legend = (f'<div class="map-legend"><span><i class="lg-route"></i>{e(m["legenda_rotta"])}</span><span><i class="lg-port"></i>{e(m["legenda_porto"])}</span>'
              f'<span><i class="lg-hq"></i>{e(m["sede"])}</span>{astre_lg}</div>'
              f'<p class="map-note">{e(m["nota"])}</p>')
    return (f'<div class="sea-grid" data-map><div class="map" data-reveal>{mappa(cx, mar, astre)}{legend}</div>'
            f'<div data-reveal="2"><h3 class="sr">{e(m["titolo"])}</h3><ul class="ports">{btns}</ul>{panels}</div></div>')

def flow(passi):
    return '<ol class="flow">' + "".join(f'<li data-reveal="{i % 3 + 1}"><span class="ic-box">{ic(p.get("icona", "check"))}</span><div><h3>{e(p["titolo"])}</h3><p>{e(p["testo"])}</p></div></li>'
                                         for i, p in enumerate(passi)) + "</ol>"

def mosaic(cx, imgs):
    return '<div class="mosaic" data-lb-group>' + "".join(
        f'<figure data-reveal><a {cx.lb_attrs(x["img"], x["didascalia"])}>{cx.pic(x["img"], x["didascalia"], "(max-width:760px) 100vw, 50vw")}</a>'
        f'<figcaption>{e(x["didascalia"])}</figcaption></figure>' for x in imgs) + "</div>"

# ---------------------------------------------------------------- Standorte (Catania, Dezember 2026)
def sede_url(cx, sid, tipo="logistica"):
    return f'{cx.u("preventivo")}?tipo={tipo}&amp;sede={sid}'

def partner_logos(cx, ids, cls="pl-row"):
    pt = {p["id"]: p for p in content("partner", cx.lang)["partner"] if p.get("visibile", True) is not False}
    return (f'<ul class="{cls}">' + "".join(f'<li><a href="{cx.u("partner")}#p-{e(i)}" aria-label="{e(pt[i]["nome"])}">{cx.pic(pt[i]["logo"], pt[i]["nome"], "180px", tag=False)}</a></li>'
                                           for i in ids if i in pt and meta(pt[i]["logo"])) + "</ul>")

def catania_duo(cx, c, eager=False):
    """Außenfoto groß, Innenfoto versetzt darüber – beide öffnen die Vollbildansicht."""
    return (f'<div class="duo" data-lb-group>'
            f'<a class="duo-main pic" {cx.lb_attrs(c["esterno"], c["didascalia_esterno"])}>{cx.pic(c["esterno"], c["didascalia_esterno"], "(max-width:900px) 100vw, 60vw", eager=eager)}'
            f'<span class="duo-badge">{ic("pin")}{e(c["badge"])} · Catania</span></a>'
            f'<a class="duo-sub pic" data-parallax {cx.lb_attrs(c["interno"], c["didascalia_interno"])}>{cx.pic(c["interno"], c["didascalia_interno"], "(max-width:900px) 60vw, 30vw")}</a>'
            f'<span class="duo-rail" aria-hidden="true"></span></div>')

def catania_block(cx):
    h = content("home", cx.lang); c = h["catania"]
    pts = "".join(f'<li><span class="ic-box">{ic(p["icona"])}</span><span><b>{e(p["titolo"])}</b><small>{e(p["testo"])}</small></span></li>' for p in c["punti"])
    return (f'<section class="sec ct-sec" id="catania" aria-labelledby="ct-h"><div class="wrap ct-grid"><div data-reveal>{catania_duo(cx, c)}</div>'
            f'<div class="ct-copy" data-reveal="2"><p class="eyebrow">{e(c["eyebrow"])}</p><h2 id="ct-h">{e(c["titolo"])}</h2>'
            f'<p class="lead" style="margin-top:18px">{e(c["testo"])}</p><p style="color:var(--muted)">{e(c["testo2"])}</p>'
            f'<ul class="ct-points">{pts}</ul>'
            f'<div class="ct-partner"><span>{e(c["partner"])}</span>{partner_logos(cx, ["astre", "serapide-trans"], "pl-row pl-sm")}</div>'
            f'<div class="btns"><a class="btn" href="{cx.u("magazzini")}">{e(c["link"])}{ic("freccia")}</a>'
            f'<a class="btn btn-line" href="{sede_url(cx, "catania")}">{ic("magazzino")}{e(c["cta"])}</a></div></div></div></section>')

def rete_mappa(cx, r, uid):
    """Sizilien mit beiden Standorten, Straßen und Seewegen; kleine Italienkarte zur Einordnung."""
    mar = content("marittimo", cx.lang); sedi = cx.g["sedi"]; et = r["etichette"]
    x0, y0 = proj(12.1, 39.22); x1, y1 = proj(17.3, 36.5)
    land = "".join(f'<path class="mp-land" d="{d}"/>' for d in MP["laender"]) + "".join(f'<path class="mp-it" d="{d}"/>' for d in MP["italia"])
    sic = f'<path class="mp-sic" d="{MP["sicilia"]}"/>'
    mk = f"rs-arr-{uid}"
    routes = "".join(f'<path class="rs-sea" d="{smooth([(p["lng"], p["lat"])] + [tuple(v) for v in p["via"]])}" marker-end="url(#{mk})"/>' for p in mar["porti"])
    strade = [
        [(14.052, 37.465), (14.2, 37.53), (14.33, 37.575), (14.55, 37.555), (14.8, 37.48), (15.0, 37.47), (15.083, 37.508)],
        [(14.052, 37.465), (13.97, 37.58), (13.86, 37.74), (13.74, 37.9), (13.69, 37.985)],
        [(15.083, 37.508), (15.15, 37.63), (15.22, 37.78), (15.32, 37.93), (15.45, 38.08), (15.555, 38.19)],
        [(15.64, 38.225), (15.72, 38.45), (15.88, 38.68), (16.05, 38.92), (16.2, 39.4)]]
    road = "".join(f'<path class="rs-road" d="{smooth(s_)}"/>' for s_ in strade)
    fx, fy = proj(15.555, 38.19); gx, gy = proj(15.64, 38.225)
    road += f'<path class="rs-ferry" d="M{fx:.1f} {fy:.1f}L{gx:.1f} {gy:.1f}"/>'
    sites = ""
    for sd in sedi:
        x, y = proj(sd["lng"], sd["lat"]); nuova = sd.get("nuova")
        lx, anc = (x - 12, "end") if not nuova else (x + 12, "start")
        sites += (f'<g class="rs-site{" is-new" if nuova else ""}" data-rs-btn="sede:{sd["id"]}" tabindex="0" role="button" aria-pressed="false" aria-label="{e(sd["titolo"])}">'
                  f'<circle class="halo" cx="{x:.1f}" cy="{y:.1f}" r="15"/>' + (f'<circle class="pulse" cx="{x:.1f}" cy="{y:.1f}" r="7"/>' if nuova else "")
                  + f'<path class="dia" d="M{x:.1f} {y - 7.5:.1f}l7.5 7.5-7.5 7.5-7.5-7.5z"/>'
                  f'<text class="rs-name" x="{lx:.1f}" y="{y + 15:.1f}" text-anchor="{anc}">{e(sd["citta"])}</text>'
                  f'<text class="rs-sub" x="{lx:.1f}" y="{y + 25:.1f}" text-anchor="{anc}">{e(r["legenda"]["nuova"] if nuova else et.get("sede_breve", ""))}</text></g>')
    T = lambda lon, lat, txt, cls="rs-lbl", anc="middle", extra="": (lambda q: f'<text class="{cls}" x="{q[0]:.1f}" y="{q[1]:.1f}" text-anchor="{anc}"{extra}>{e(txt)}</text>')(proj(lon, lat))
    c1, _, c2 = et["continente"].partition(" ")
    cx_, cy_ = proj(16.68, 39.1)
    labels = (T(13.02, 37.62, et["sicilia"], "rs-big") + T(12.75, 38.62, et["tirreno"], "rs-seaname")
              + f'<text class="rs-lbl rs-cont" x="{cx_:.1f}" y="{cy_:.1f}" text-anchor="middle">{e(c1)}<tspan x="{cx_:.1f}" dy="1.15em">{e(c2)}</tspan></text>'
              + T(15.72, 36.72, et["ionio"], "rs-seaname") + T(15.86, 38.06, et["stretto"], "rs-lbl rs-small", "start")
              + T(12.2, 39.1, "↑ " + et["verso_nord"], "rs-lbl rs-dir", "start") + T(17.2, 37.78, et["verso_ravenna"] + " ↗", "rs-lbl rs-dir", "end"))
    defs = (f'<defs><marker id="{mk}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">'
            f'<path d="M0 0L10 5L0 10z" class="rs-arrowhead"/></marker></defs>')
    svg = (f'<svg class="rs-svg" viewBox="{x0:.0f} {y0:.0f} {x1 - x0:.0f} {y1 - y0:.0f}" role="img" aria-labelledby="rs-t-{uid}">'
           f'<title id="rs-t-{uid}">{e(r["titolo"])}</title>{defs}<rect x="{x0 - 20:.0f}" y="{y0 - 20:.0f}" width="{x1 - x0 + 40:.0f}" height="{y1 - y0 + 40:.0f}" class="rs-water"/>'
           f'<g>{land}{sic}</g>{labels}<g class="rs-l rs-mare">{routes}</g><g class="rs-l rs-strada">{road}</g><g class="rs-l rs-magazzino">{sites}</g></svg>')
    # kleine Italienkarte mit dem gezeigten Ausschnitt
    W, H = MP["w"], MP["h"]
    mini = (f'<svg class="rs-mini" viewBox="0 0 {W:.0f} {H:.0f}" aria-hidden="true" focusable="false">'
            + "".join(f'<path class="mm-it" d="{d}"/>' for d in MP["italia"]) + f'<path class="mm-it" d="{MP["sicilia"]}"/>'
            + "".join(f'<path class="mm-route" d="{smooth([(p["lng"], p["lat"])] + [tuple(v) for v in p["via"]])}"/>' for p in mar["porti"])
            + "".join((lambda q: f'<circle class="mm-port" cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="9"/>')(proj(p["lng"], p["lat"])) for p in mar["porti"])
            + f'<rect class="mm-frame" x="{x0:.0f}" y="{y0:.0f}" width="{x1 - x0:.0f}" height="{y1 - y0:.0f}" rx="6"/>'
            + f'<text class="mm-lbl" x="{W * .62:.0f}" y="{H * .30:.0f}">{e(et["italia"])}</text></svg>')
    return svg, mini

def rete_sedi(cx, uid="h", link=True):
    r = content("home", cx.lang)["rete_sedi"]; sedi = cx.g["sedi"]
    svg, mini = rete_mappa(cx, r, uid)
    legend = (f'<div class="map-legend"><span><i class="lg-hq"></i>{e(r["legenda"]["sede"])}</span><span><i class="lg-new"></i>{e(r["legenda"]["nuova"])}</span>'
              f'<span><i class="lg-road"></i>{e(r["legenda"]["strada"])}</span><span><i class="lg-route"></i>{e(r["legenda"]["mare"])}</span></div>'
              f'<p class="map-note">{e(r["nota"])}</p>')
    sb = "".join(f'<li><button class="rs-btn" type="button" data-rs-btn="sede:{s_["id"]}" aria-pressed="false"><span class="rs-thumb">{cx.pic(s_["immagine"], "", "72px", tag=False)}</span>'
                 f'<span><b>{e(s_["titolo"])}</b><small>{e(s_["ruolo"])}</small></span>' + (f'<span class="chip chip-new">{e(r["legenda"]["nuova"])}</span>' if s_.get("nuova") else "") + f'{ic("chev-r")}</button></li>'
                 for s_ in sedi)
    lb = "".join(f'<li><button class="rs-pill" type="button" data-rs-btn="livello:{l["id"]}" aria-pressed="false">{ic(l["icona"])}<span>{e(l["titolo"])}</span></button></li>' for l in r["livelli"])
    ziele = {"magazzino": cx.u("magazzini"), "strada": cx.u("trasporti"), "mare": cx.u("marittimo")}
    nomi = {"magazzino": cx.g["nav"]["magazzini"], "strada": cx.g["nav"]["trasporti"], "mare": cx.g["nav"]["marittimo"]}
    panels = f'<div class="rs-panel" data-rs-panel="_"><h3>{e(r["istruzione"])}</h3><p>{e(r["testo"])}</p></div>'
    for s_ in sedi:
        pts = "".join(f"<li>{ic('check')}{e(x)}</li>" for x in s_["punti"][:3])
        panels += (f'<div class="rs-panel" data-rs-panel="sede:{s_["id"]}" hidden><p class="rs-zona">{ic("pin")}{e(s_["zona"])}</p><h3>{e(s_["titolo"])}</h3><p>{e(s_["testo"])}</p>'
                   f'<ul class="rs-checks">{pts}</ul><a class="link" href="{cx.u("magazzini")}#sede-{s_["id"]}">{e(r["link"])}{ic("freccia")}</a></div>')
    for l in r["livelli"]:
        panels += (f'<div class="rs-panel" data-rs-panel="livello:{l["id"]}" hidden><h3>{ic(l["icona"])}{e(l["titolo"])}</h3><p>{e(l["testo"])}</p>'
                   f'<a class="link" href="{ziele[l["id"]]}">{e(nomi[l["id"]])}{ic("freccia")}</a></div>')
    return (f'<div class="rs" data-rs><div class="map rs-map" data-reveal><div class="rs-canvas">{svg}<div class="rs-inset">{mini}</div></div>{legend}</div>'
            f'<div class="rs-side" data-reveal="2"><h3 class="rs-h">{e(r["sedi_titolo"])}</h3><ul class="rs-list">{sb}</ul>'
            f'<h3 class="rs-h">{e(r["livelli_titolo"])}</h3><ul class="rs-pills">{lb}</ul><div class="rs-panels" aria-live="polite">{panels}</div></div></div>')

def rete_section(cx, cls="sec sec-alt", uid="h"):
    r = content("home", cx.lang)["rete_sedi"]
    hs = head_section(r["eyebrow"], r["titolo"], r["testo"]).replace("<h2", '<h2 id="rs-h-' + uid + '"', 1)
    return f'<section class="{cls}" id="rete-{uid}" aria-labelledby="rs-h-{uid}"><div class="wrap">{hs}{rete_sedi(cx, uid)}</div></section>'

# ---------------------------------------------------------------- Seitenrahmen
def layout(cx, key, slug, title, desc, body, og_img=None, jsonld=None, alt_slug=None):
    lang = cx.lang; g = cx.g
    path = f"{PRE[lang]}/{slug}"
    alt_slug = slug if alt_slug is None else alt_slug
    alts = "".join(f'<link rel="alternate" hreflang="{l}" href="{SITE}{PRE[l]}/{alt_slug}">' for l in LANGS) + f'<link rel="alternate" hreflang="x-default" href="{SITE}/{alt_slug}">'
    nav_keys = ["home", "azienda", "trasporti", "magazzini", "flotta", "marittimo", "edilizia", "partner", "gallery", "contatti"]
    top_keys = ["azienda", "trasporti", "magazzini", "flotta", "marittimo", "contatti"]   # Hauptnavigation nach Vorlage; Edilizia, Partner, Gallery im Menü (mobil) und im Fuß
    cur = lambda k: ' aria-current="page"' if k == key or (k == "trasporti" and key == "servizio") else ""
    corto = lambda k: (g.get("nav_breve") or {}).get(k) or g["nav"][k]
    nav = "".join(f'<li><a href="{cx.u(k)}"{cur(k)}>{e(corto(k))}</a></li>' for k in top_keys)
    drawer = "".join(f'<a href="{cx.u(k)}"{cur(k)}>{e(g["nav"][k])}{ic("chev-r")}</a>' for k in nav_keys)
    langs = "".join(f'<li><a href="{PRE[l]}/{alt_slug}" hreflang="{l}" lang="{l}"{" aria-current=true" if l == lang else ""}>{e(content("generale", l)["lingue"][l])}<span>{l.upper()}</span></a></li>' for l in LANGS)
    dlangs = "".join(f'<a href="{PRE[l]}/{alt_slug}" hreflang="{l}" lang="{l}"{" aria-current=true" if l == lang else ""}>{l.upper()}</a>' for l in LANGS)
    lw = MAN.get("_logo", {"w": 2286, "h": 707}); lw_ = round(44 * lw["w"] / lw["h"])
    logo = lambda h=44: (f'<picture><source type="image/webp" srcset="{publish(S + "/marke/logo-cavaleri-96.webp", "marke/logo-cavaleri-96.webp")} 2x, {publish(S + "/marke/logo-cavaleri-144.webp", "marke/logo-cavaleri-144.webp")} 3x">'
                         f'<img src="{publish(S + "/marke/logo-cavaleri-96.png", "marke/logo-cavaleri-96.png")}" srcset="{publish(S + "/marke/logo-cavaleri-144.png", "marke/logo-cavaleri-144.png")} 3x" width="{round(h * lw["w"] / lw["h"])}" height="{h}" alt="Cavaleri S.r.l."></picture>')
    d_ = g["dati"]; tels = d_["telefoni"]
    trasp = content("trasporti", lang)["servizi"]
    ft_serv = "".join(f'<li><a href="{cx.u("trasporti/" + s["id"] + "/")}">{e(s["titolo"])}</a></li>' for s in trasp[:6])
    ft_az = "".join(f'<li><a href="{cx.u(k)}">{e(g["nav"][k])}</a></li>' for k in ["azienda", "magazzini", "flotta", "marittimo", "edilizia", "partner", "gallery"])
    ft_az += f'<li><a href="{cx.u("carriere")}">{e(CARRIERE[cx.lang]["menu"])}</a></li>'
    if notizie_pubblicate(lang): ft_az += f'<li><a href="{cx.u("notizie/")}">{e(content("notizie", lang)["hero"]["titolo"])}</a></li>'
    ft_az += "".join(f'<li><a href="{cx.u(pg["slug"] + "/")}">{e(pg.get("menu") or pg["titolo"])}</a></li>' for pg in pagine_pubblicate(lang) if pg.get("footer"))
    soc = "".join(f'<a href="{e(g["social"][k])}" rel="noopener" target="_blank" aria-label="{k.capitalize()}">{ic(k)}</a>' for k in ("facebook", "instagram", "youtube") if g["social"].get(k))
    year = datetime.date.today().year
    i18n = {**{k: v for k, v in cx.ui.items()}, **{"err_" + k: v for k, v in content("preventivo", lang)["errori"].items()},
            "modifica": content("preventivo", lang)["bottoni"]["modifica"], "rimuovi": content("preventivo", lang)["bottoni"]["rimuovi"],
            "nessuno": content("preventivo", lang)["riepilogo"]["nessuno"], "invio_in_corso": content("preventivo", lang)["invio_in_corso"],
            "allegati": content("preventivo", lang)["campi"]["allegati"]}
    org = {
        "@context": "https://schema.org", "@type": "LocalBusiness", "@id": SITE + "/#azienda", "name": g["dati"]["ragione_sociale"],
        "url": SITE + "/", "logo": SITE + publish(S + "/marke/logo-cavaleri-240.png", "marke/logo-cavaleri-240.png"),
        "image": cx.og("flotta-scania") or None, "telephone": tels[0], "email": d_["email"], "vatID": "IT" + d_["piva"], "foundingDate": "1974",
        "address": {"@type": "PostalAddress", "streetAddress": d_["via"], "postalCode": d_["cap"], "addressLocality": d_["citta"], "addressRegion": d_["provincia"], "addressCountry": "IT"},
        "geo": {"@type": "GeoCoordinates", "latitude": d_["lat"], "longitude": d_["lng"]},
        "openingHoursSpecification": [{"@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "08:00", "closes": "18:00"}],
        "areaServed": [{"@type": "Country", "name": "Italia"}, {"@type": "Place", "name": "Europa"}],
        "sameAs": [v for v in g["social"].values() if v],
        "makesOffer": [{"@type": "Offer", "itemOffered": {"@type": "Service", "name": s["titolo"], "url": SITE + cx.u("trasporti/" + s["id"] + "/")}} for s in trasp],
    }
    blocks = [org] + (jsonld or [])
    ldjson = "".join(f'<script type="application/ld+json">{json.dumps(b, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")}</script>' for b in blocks)
    og_url = cx.og(og_img) if og_img else cx.og("flotta-scania")
    font = ASSETS["font_latin"]
    pre_hero = ""
    if key == "home":
        hv = content("home", lang); img_h = (hv.get("vetrina") or {}).get("immagine") or hv["hero"]["immagine"]
        m = meta(img_h)
        if m and img_h not in CMS: pre_hero = f'<link rel="preload" as="image" type="image/avif" imagesrcset="{srcset(img_h, ".avif", m)}" imagesizes="100vw" fetchpriority="high">'
        if hv.get("vetrina"): pre_hero += f'<link rel="preload" href="{ASSETS["font_display"]}" as="font" type="font/woff2" crossorigin>'
    return f"""<!doctype html>
<html lang="{lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{e(title)}</title><meta name="description" content="{e(desc)}">
<meta name="robots" content="{"index,follow,max-image-preview:large" if INDEX else "noindex,nofollow"}">
<link rel="canonical" href="{SITE}{path}">{alts}
<meta name="theme-color" content="#07142a"><meta name="format-detection" content="telephone=no">
<meta property="og:type" content="website"><meta property="og:site_name" content="Cavaleri S.r.l."><meta property="og:locale" content="{LOCALE[lang]}">
{"".join(f'<meta property="og:locale:alternate" content="{LOCALE[l]}">' for l in LANGS if l != lang)}
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{SITE}{path}">
{f'<meta property="og:image" content="{og_url}"><meta property="og:image:width" content="1200">' if og_url else ""}<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="{font}" as="font" type="font/woff2" crossorigin>{pre_hero}
<link rel="stylesheet" href="{ASSETS["css"]}">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
{ldjson}
<script src="{ASSETS["js"]}" defer></script>
</head><body class="p-{key}">
<a class="skip" href="#main">{e(cx.ui["salta"])}</a>
{SPRITE}
<header class="hd" data-header><span class="hd-glow" aria-hidden="true"></span><div class="wrap hd-in">
<a class="hd-logo" href="{cx.u()}" aria-label="{e(cx.ui["home_logo"])}">{logo()}<span class="hd-claim" aria-hidden="true">TRASPORTI - LOGISTICA</span></a>
<nav class="hd-nav" aria-label="Menu"><ul>{nav}</ul></nav>
<div class="hd-act"><a class="btn btn-quote hd-cta" href="{cx.u("preventivo")}">{ic("camion")}<span>{e(g["cta_preventivo"])}</span>{ic("freccia", "ic ic-go")}</a>
<details class="lang" data-lang><summary>{ic("globo")}<span>{lang.upper()}</span><span class="sr"> – {e(g["lingue"]["etichetta"])}: {e(g["lingue"][lang])}</span>{ic("chev", "ic ic-chev")}</summary><ul>{langs}</ul></details>
<button class="hd-burger" type="button" aria-expanded="false" aria-controls="drawer" aria-label="{e(cx.ui["menu"])}"><svg class="ic" aria-hidden="true"><use href="#i-menu"/></svg></button></div>
</div>
<div class="drawer" id="drawer" hidden><nav aria-label="Menu">{drawer}</nav><div class="drawer-lang">{dlangs}</div>
<a class="btn btn-quote" href="{cx.u("preventivo")}">{e(g["cta_preventivo"])}</a><a class="btn btn-line" href="{tel_href(tels[0])}">{ic("tel")}{e(tels[0])}</a></div>
</header>
<main id="main">
{body}
</main>
<footer class="ft"><div class="wrap ft-top">
<div><a class="ft-logo" href="{cx.u()}" aria-label="{e(cx.ui["home_logo"])}">{logo(40)}</a><p>{e(g["footer"]["testo"])}</p>
<div class="ft-cat"><b>{e(g["catalogo"]["titolo"])}</b><span>{e(g["catalogo"]["testo"])}</span><a href="{g["catalogo"]["file"]}" download>{ic("download", "ic")} PDF</a></div></div>
<div><h2>{e(g["footer"]["col_azienda"])}</h2><ul>{ft_az}</ul></div>
<div><h2>{e(g["footer"]["col_servizi"])}</h2><ul>{ft_serv}</ul></div>
<div><h2>{e(g["footer"]["col_contatti"])}</h2><address>{e(d_["ragione_sociale"])}<br>{e(d_["via"])} – {e(d_["zona"])}<br>{e(d_["cap"])} {e(d_["citta"])} ({e(d_["provincia"])}) – {e(d_["paese"])}<br>
{e(cx.ui["tel"])} <a href="{tel_href(tels[0])}">{e(tels[0])}</a> / <a href="{tel_href(tels[1])}">{e(tels[1].replace("+39 0934 ", ""))}</a><br>
<a href="mailto:{e(d_["email"])}">{e(d_["email"])}</a><br>{e(cx.ui["piva"])} {e(d_["piva"])}</address>
<p class="ft-sedi"><a href="{cx.u("magazzini")}">{ic("pin")}{e(g["footer"].get("sedi", ""))}</a></p>
<div class="ft-social">{soc}</div></div>
</div><div class="wrap ft-bot"><span>© {year} {e(d_["ragione_sociale"])} · {e(cx.ui["piva"])} {e(d_["piva"])} · {e(g["footer"]["diritti"])}</span>
<nav aria-label="Legal"><a href="{cx.u("privacy")}">{e(g["footer"]["privacy"])}</a><a href="{cx.u("note")}">{e(g["footer"]["note"])}</a><a class="ft-area" href="/gestione/" rel="nofollow">{ic("scudo")}{e({"it": "Area riservata", "de": "Mitarbeiterbereich", "en": "Staff login"}[cx.lang])}</a><a href="https://www.vecom-design.it" rel="noopener" target="_blank">{e(g["footer"]["crediti"])}</a></nav></div></footer>
{lb_dialog(cx)}
<script type="application/json" id="i18n">{json.dumps(i18n, ensure_ascii=False).replace("</", "<\\/")}</script>
</body></html>"""

def bc_ld(cx, trail):
    items = [(cx.g["nav"]["home"], cx.u())] + trail
    return {"@context": "https://schema.org", "@type": "BreadcrumbList",
            "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + u} for i, (n, u) in enumerate(items)]}

# ---------------------------------------------------------------- Startseite 2027 (Vorlage Vecom: Abendhafen, leuchtende Seewege)
# Karte im Aufmacher wie in der Vorlage: Italien leicht in die Breite gezogen, Sardinien weggelassen, Seewege als gepunktete Bögen.
# Häfen und Strecken aus der Vorlage (Uwe, 20.12.2026) – vor der Veröffentlichung auf cavaleri.it von Cavaleri bestätigen lassen.
HX_S = (0.47, 0.36)
HX_PORTI = [  # id, Name je Sprache, Länge, Breite, Beschriftung (dx, dy in Kartenpunkten, Seite)
    ("genova", {"it": "Genova", "de": "Genua", "en": "Genoa"}, 8.93, 44.41, (-12, -24, "c")),
    ("civitavecchia", {"it": "Civitavecchia"}, 11.79, 42.09, (-12, -18, "r")),
    ("napoli", {"it": "Napoli", "de": "Neapel", "en": "Naples"}, 14.25, 40.84, (-6, -24, "c")),
    ("salerno", {"it": "Salerno"}, 14.77, 40.68, (14, 0, "l")),
    ("villa", {"it": "Villa S. Giovanni"}, 15.64, 38.22, (14, -10, "l")),
    ("messina", {"it": "Messina"}, 15.55, 38.19, (-14, -14, "r")),
    ("termini", {"it": "Termini Imerese"}, 13.70, 37.98, (-20, 18, "r")),
    ("palermo", {"it": "Palermo"}, 13.36, 38.12, (-16, -6, "r")),
    ("catania", {"it": "Catania"}, 15.09, 37.50, (10, 14, "l")),
]
HX_ROTTE = [("genova", "palermo", 70), ("civitavecchia", "palermo", 34), ("civitavecchia", "termini", 14), ("napoli", "palermo", 30), ("napoli", "termini", 12),
            ("napoli", "messina", -14), ("salerno", "messina", -26), ("salerno", "catania", -46), ("villa", "catania", -22), ("villa", "messina", 6)]

def _hx(x, y): return x * HX_S[0], y * HX_S[1]
def _hx_path(d):
    """Pfad der Grundkarte in Kartenpunkte umrechnen (nur M/L/C/Z mit absoluten Koordinaten)."""
    out = []
    for tok in re.split(r"([MLCZmlcz])", d):
        if not tok.strip(): continue
        if tok in "MLCZmlcz": out.append(tok); continue
        v = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", tok)]
        out.append(" ".join(f"{v[i] * HX_S[0]:.1f} {v[i + 1] * HX_S[1]:.1f}" for i in range(0, len(v) - 1, 2)))
    return "".join(out)
def _hx_festland(d):
    keep = []
    for part in ("M" + x for x in d.split("M") if x.strip()):
        v = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", part)]
        cx_, cy_ = sum(v[0::2]) / len(v[0::2]), sum(v[1::2]) / len(v[1::2])
        if (120 < cx_ < 300 and 600 < cy_ < 860) or len(v) < 40: continue   # Sardinien, kleine Inseln
        keep.append(part)
    return "".join(keep)
HX_IT, HX_SIC = _hx_path(_hx_festland(MP["italia"][0])), _hx_path(MP["sicilia"])
_hv = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", HX_IT + HX_SIC)]
HX_VB = (min(_hv[0::2]) - 70, min(_hv[1::2]) - 18, max(_hv[0::2]) - min(_hv[0::2]) + 150, max(_hv[1::2]) - min(_hv[1::2]) + 48)

def mappa_hero(cx, v):
    """Leuchtende Übersichtskarte im Aufmacher. Beschriftungen als HTML über dem SVG, damit sie scharf und gut lesbar bleiben."""
    pt = {i: _hx(*proj(lo, la)) for i, _, lo, la, _ in HX_PORTI}
    def curva(a, b, k):
        (x0, y0), (x1, y1) = pt[a], pt[b]; L = math.hypot(x1 - x0, y1 - y0)
        return f"M{x0:.1f} {y0:.1f}Q{(x0 + x1) / 2 - (y1 - y0) / L * k:.1f} {(y0 + y1) / 2 + (x1 - x0) / L * k:.1f} {x1:.1f} {y1:.1f}"
    rotte = "".join(f'<path class="hx-rt" d="{curva(a, b, k)}"/>' for a, b, k in HX_ROTTE)
    luci = "".join(f'<path class="hx-pl" pathLength="100" d="{curva(a, b, k)}" style="--i:{i}"/>' for i, (a, b, k) in enumerate(HX_ROTTE))
    punti = "".join(f'<circle class="hx-halo" cx="{x:.1f}" cy="{y:.1f}" r="11" style="--i:{i}"/><circle class="hx-dot" cx="{x:.1f}" cy="{y:.1f}" r="4.4"/>' for i, (x, y) in enumerate(pt.values()))
    pct = lambda x, y: ((x - HX_VB[0]) / HX_VB[2] * 100, (y - HX_VB[1]) / HX_VB[3] * 100)
    etich = ""
    for i, nomi, lo, la, (dx, dy, lato) in HX_PORTI:
        px, py = pct(*pt[i])
        etich += f'<span class="hx-pill {lato}" style="left:{px:.2f}%;top:{py:.2f}%;--dx:{dx}px;--dy:{dy}px">{e(nomi.get(cx.lang, nomi["it"]))}</span>'
    sx_, sy_ = pct(*_hx(*proj(14.0, 37.3)))
    nx, ny = _hx(*proj(10.4, 41.6))
    vb = " ".join(f"{n:.0f}" for n in HX_VB)
    return (f'<figure class="hx-map" aria-labelledby="hx-map-t"><figcaption class="sr" id="hx-map-t">{e(v["mappa_titolo"])}</figcaption>'
            f'<div class="hx-map-in" style="aspect-ratio:{HX_VB[2]:.0f}/{HX_VB[3]:.0f}"><svg viewBox="{vb}" aria-hidden="true" focusable="false"><defs>'
            '<linearGradient id="hx-gi" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#0d2c7a" stop-opacity=".3"/><stop offset="1" stop-color="#1a4cc4" stop-opacity=".42"/></linearGradient>'
            '<linearGradient id="hx-gs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a7cff"/><stop offset="1" stop-color="#1a47d0"/></linearGradient>'
            '<filter id="hx-f1" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/><feFlood flood-color="#2f7bff" flood-opacity=".95"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
            '<filter id="hx-f2" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="7" result="b"/><feFlood flood-color="#3b86ff"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>'
            f'<path class="hx-it" d="{HX_IT}"/><path class="hx-sic" d="{HX_SIC}"/><g>{rotte}</g><g>{luci}</g><g>{punti}</g>'
            f'<path class="hx-nave" transform="translate({nx:.0f} {ny:.0f})" d="M-17 2h34l-5 7h-24zM-11 2v-6h20v6M-6-4v-5h10v5"/></svg>'
            f'{etich}<span class="hx-pill hx-cont">{e(v["continente"])}</span>'
            f'<span class="hx-big" style="left:{sx_:.2f}%;top:{sy_:.2f}%">{e(content("home", cx.lang)["rete_sedi"]["etichette"]["sicilia"])}</span></div></figure>')

def hero_2027(cx, h):
    g = cx.g; hero = h["hero"]; v = h["vetrina"]
    img = v.get("immagine") or hero["immagine"]
    vis = (f'<span class="vis-tag" title="{e(cx.ui["visual_nota"])}">{e(cx.ui["visual"])}</span>' if (meta(img) or {}).get("herkunft") == "visual" else "")
    t = hero["titolo"].rsplit(" ", 1)
    h1 = f'{e(t[0])} <span class="hx-ult">{e(t[1])}</span>' if len(t) == 2 else e(hero["titolo"])
    lnk = lambda l: cx.u(l.partition("#")[0]) + (("#" + l.partition("#")[2]) if "#" in l else "")
    punti = "".join(f'<li><a href="{lnk(pt["link"])}"><span class="hx-ico">{ic(pt["icona"])}</span><span><b>{e(pt["titolo"])}</b><small>{e(pt["testo"])}</small></span></a></li>' for pt in v["punti"])
    return (f'<section class="hx" aria-labelledby="h1"><div class="hx-media">{cx.pic(img, "", "100vw", eager=True, tag=False)}</div>{vis}'
            f'<div class="wrap hx-grid"><div class="hx-copy"><p class="hx-kicker">{e(hero["kicker"])}</p><h1 id="h1">{h1}</h1>'
            f'<p class="hx-lead">{e(hero["testo"])}</p><div class="btns"><a class="btn btn-quote" href="{cx.u("preventivo")}">{e(g["cta_preventivo"])}{ic("freccia")}</a>'
            f'<a class="btn btn-glass" href="{cx.u("marittimo")}">{ic("nave")}{e(v.get("cta_mare") or hero["cta_secondaria"])}</a></div></div>{mappa_hero(cx, v)}</div>'
            f'<div class="hx-strip"><ul class="wrap">{punti}</ul></div></section>')

def sedi_hub(cx, v):
    cards = ""
    for s_ in v["sedi"]:
        big = " big" if s_.get("grande") else ""
        badge = f'<span class="hub-badge">{ic("magazzino")}{e(s_["badge"])}</span>' if s_.get("badge") else ""
        cards += (f'<a class="hub-card{big}" href="{cx.u("magazzini")}#sede-{e(s_["id"])}" data-reveal="2">{cx.pic(s_["immagine"], s_["titolo"], "(max-width:900px) 100vw, 48vw")}'
                  f'{badge}<span class="hub-txt">{ic("pin", "ic hub-pin")}<span><b>{e(s_["titolo"])}</b><small>{e(s_["sotto"])}</small></span></span>'
                  f'{"<span class=hub-go aria-hidden=true>" + ic("chev-r") + "</span>" if big else ""}</a>')
    return (f'<section class="hub" aria-labelledby="hub-h"><div class="wrap hub-grid"><div class="hub-copy" data-reveal><p class="hub-eye">{e(v["sedi_eyebrow"])}</p>'
            f'<h2 id="hub-h">{e(v["sedi_titolo"])}</h2><p>{e(v["sedi_testo"])}</p></div>{cards}</div></section>')

# ---------------------------------------------------------------- Seiten
def p_home(cx):
    h = content("home", cx.lang); mar = content("marittimo", cx.lang); tr = content("trasporti", cx.lang)
    ed = content("edilizia", cx.lang); pt = content("partner", cx.lang); g = cx.g
    hero = h["hero"]
    feats = "".join(f'<li><a href="{cx.u(v["link"])}"><span class="ic-box">{ic(v["icona"])}</span><span><h2>{e(v["titolo"])}</h2><p>{e(v["testo"])}</p></span></a></li>' for v in h["vantaggi"])
    vis = (f'<span class="vis-tag" title="{e(cx.ui["visual_nota"])}">{e(cx.ui["visual"])}</span>' if (meta(hero["immagine"]) or {}).get("herkunft") == "visual" else "")
    hero_html = (f'<section class="hero" aria-labelledby="h1"><div class="hero-media">{cx.pic(hero["immagine"], "", "100vw", eager=True, tag=False)}{vis}</div>'
                 f'<div class="wrap hero-copy"><p class="hero-kicker">{e(hero["kicker"])}</p><h1 id="h1">{e(hero["titolo"])}</h1><p class="hero-lead">{e(hero["testo"])}</p>'
                 f'<div class="btns"><a class="btn btn-quote" href="{cx.u("preventivo")}">{e(g["cta_preventivo"])}{ic("freccia")}</a>'
                 f'<a class="btn btn-line" href="{cx.u("marittimo")}">{ic("nave")}{e(hero["cta_secondaria"])}</a></div></div>'
                 f'<div class="wrap hero-feat"><ul>{feats}</ul></div>'
                 + '</section>')
    intro = h["intro"]
    intro_html = (f'<section class="sec"><div class="wrap"><div class="split"><div data-reveal><p class="eyebrow">{e(intro["eyebrow"])}</p><h2>{e(intro["titolo"])}</h2>'
                  f'<div style="margin-top:22px">{prose(intro["testi"])}</div><p style="margin-top:22px"><a class="link" href="{cx.u("azienda")}">{e(intro["link"])}{ic("freccia")}</a></p></div>'
                  f'<div class="pic r43" data-reveal="2">{cx.pic(intro["immagine"], g["nav"]["flotta"], "(max-width:900px) 100vw, 50vw")}</div></div>'
                  f'<h2 class="sr">{e(h["kpi_titolo"])}</h2><div style="margin-top:clamp(48px,6vw,80px)">{kpis(cx)}</div></div></section>')
    sea = (f'<section class="sec sec-alt sea" id="mare"><div class="wrap">{head_section(h["mare"]["eyebrow"], h["mare"]["titolo"], h["mare"]["testo"])}'
           f'{sea_block(cx, mar, astre=False)}<div style="margin-top:clamp(48px,6vw,80px)">{flow(mar["processo"]["passi"])}</div>'
           f'<p style="margin-top:40px;text-align:center"><a class="btn btn-line" href="{cx.u("marittimo")}">{e(h["mare"]["link"])}{ic("freccia")}</a></p></div></section>')
    serv = f'<section class="sec"><div class="wrap">{head_section(h["servizi"]["eyebrow"], h["servizi"]["titolo"], h["servizi"]["testo"])}{svc_cards(cx, tr["servizi"])}</div></section>'
    fl = h["flotta"]
    flotta = (f'<section class="sec sec-alt"><div class="wrap split rev"><div data-reveal><p class="eyebrow">{e(fl["eyebrow"])}</p><h2>{e(fl["titolo"])}</h2><p class="lead" style="margin-top:18px">{e(fl["testo"])}</p>'
              f'<div class="btns" style="margin-top:26px"><a class="btn" href="{cx.u("flotta")}">{e(fl["link"])}{ic("freccia")}</a></div></div>'
              f'<div class="grid g2" data-reveal="2"><div class="pic r34">{cx.pic("flotta-schierata", fl["titolo"], "(max-width:900px) 50vw, 25vw")}</div>'
              f'<div class="grid" style="gap:inherit"><div class="pic r43">{cx.pic("ribaltabile", "", "(max-width:900px) 50vw, 25vw")}</div><div class="pic r43">{cx.pic("rimorchio-krone", "", "(max-width:900px) 50vw, 25vw", fit="50% 40%")}</div></div></div></div></section>')
    rt = h["rete"]
    logos = "".join(f'<li>{cx.pic(m["logo"], m["nome"], "200px", tag=False)}</li>' for m in pt["elenco_marchi"])
    plat = "".join(f'<div><b>{e(p["nome"])}</b><span>{e(p["luogo"])}</span></div>' for p in pt["rete"]["piattaforme"])
    rete = (f'<section class="sec"><div class="wrap"><div class="split"><div data-reveal><p class="eyebrow">{e(rt["eyebrow"])}</p><h2>{e(rt["titolo"])}</h2><p class="lead" style="margin-top:18px">{e(rt["testo"])}</p>'
            f'<div class="badge-monier">{cx.pic("marchio-02", "Monier", "96px", tag=False)}<p>{e(rt["monier"])}</p></div>'
            f'<p style="margin-top:24px"><a class="link" href="{cx.u("partner")}">{e(rt["link"])}{ic("freccia")}</a></p></div>'
            f'<div class="net-card" data-reveal="2"><div class="pic r169">{cx.pic("astre-plus", "Astre Plus", "(max-width:900px) 100vw, 45vw")}</div>'
            f'<div class="net-plat">{plat}</div></div></div>'
            f'<ul class="logos" style="margin-top:clamp(48px,6vw,72px)" data-reveal>{logos}</ul></div></section>')
    edd = h["edilizia"]
    chips = "".join(f'<span class="chip">{e(p["titolo"])}</span>' for p in ed["prodotti"][:10])
    edil = (f'<section class="sec sec-alt"><div class="wrap split"><div class="pic r43" data-reveal>{cx.pic(edd["immagine"], edd["titolo"], "(max-width:900px) 100vw, 50vw")}</div>'
            f'<div data-reveal="2"><p class="eyebrow">{e(edd["eyebrow"])}</p><h2>{e(edd["titolo"])}</h2><p class="lead" style="margin-top:18px">{e(edd["testo"])}</p>'
            f'<p style="display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 26px">{chips}</p><a class="btn" href="{cx.u("edilizia")}">{e(edd["link"])}{ic("freccia")}</a></div></div></section>')
    gl = h["gallery"]; gcap = {x["img"]: x["didascalia"] for x in content("gallery", cx.lang)["immagini"]}
    slides = "".join(f'<a {cx.lb_attrs(n, gcap.get(n, ""))}>{cx.pic(n, gcap.get(n, ""), "(max-width:640px) 80vw, 34vw")}</a>' for n in gl["immagini"])
    gal = (f'<section class="sec"><div class="wrap"><div class="head-row">{head_section(gl["eyebrow"], gl["titolo"])}'
           f'<div class="slider-nav" data-slider-nav></div></div><div class="slider" data-slider data-lb-group><div class="slider-track">{slides}</div>'
           f'<div class="head-row" style="margin:18px 0 0"><a class="link" href="{cx.u("gallery")}">{e(gl["link"])}{ic("freccia")}</a>'
           f'<div class="slider-nav"><button class="icon-btn" type="button" data-prev aria-label="{e(cx.ui["precedente"])}">{ic("chev-l")}</button><button class="icon-btn" type="button" data-next aria-label="{e(cx.ui["successivo"])}">{ic("chev-r")}</button></div></div></div></div></section>')
    if h.get("vetrina"):   # Gestaltung 2027 nach Vorlage – die bisherigen Blöcke Catania/Netzkarte stehen weiter auf „Magazzini & Logistica“
        body = hero_2027(cx, h) + sedi_hub(cx, h["vetrina"]) + intro_html + sea + serv + flotta + rete + edil + gal + cta_band(cx, h["cta"]["titolo"], h["cta"]["testo"])
    else:
        body = hero_html + catania_block(cx) + rete_section(cx) + intro_html + sea + serv + flotta + rete + edil + gal + cta_band(cx, h["cta"]["titolo"], h["cta"]["testo"])
    return layout(cx, "home", "", h["seo"]["titolo"], h["seo"]["descrizione"], body, og_img="flotta-scania")

def p_marittimo(cx):
    m = content("marittimo", cx.lang); g = cx.g; tr = [(g["nav"]["marittimo"], cx.u("marittimo"))]
    body = (page_head(cx, m["hero"], tr) +
            f'<section class="sec"><div class="wrap split"><div data-reveal><h2>{e(m["intro"]["titolo"])}</h2><div style="margin-top:20px">{prose(m["intro"]["testi"])}</div></div>'
            f'<div class="pic r43" data-reveal="2">{cx.pic("scania-imbarco", m["galleria"]["immagini"][0]["didascalia"], "(max-width:900px) 100vw, 50vw")}</div></div></section>'
            f'<section class="sec sec-alt sea"><div class="wrap">{head_section("", m["mappa"]["titolo"])}{sea_block(cx, m)}</div></section>'
            f'<section class="sec"><div class="wrap">{head_section(m["processo"]["eyebrow"], m["processo"]["titolo"], center=True)}{flow(m["processo"]["passi"])}</div></section>'
            f'<section class="sec sec-alt"><div class="wrap">{head_section(m["galleria"]["eyebrow"], m["galleria"]["titolo"])}{mosaic(cx, m["galleria"]["immagini"])}</div></section>'
            f'<section class="sec"><div class="wrap">{head_section("", m["vantaggi"]["titolo"])}{features(m["vantaggi"]["voci"])}</div></section>'
            + cta_band(cx, m["cta"]["titolo"], m["cta"]["testo"]))
    return layout(cx, "marittimo", "collegamenti-marittimi/", m["seo"]["titolo"], m["seo"]["descrizione"], body, og_img="scania-imbarco", jsonld=[bc_ld(cx, tr)])

def p_trasporti(cx):
    t = content("trasporti", cx.lang); g = cx.g; tr = [(g["nav"]["trasporti"], cx.u("trasporti"))]
    body = (page_head(cx, t["hero"], tr) +
            f'<section class="sec"><div class="wrap split"><div data-reveal><h2>{e(t["intro"]["titolo"])}</h2><div style="margin-top:20px">{prose(t["intro"]["testi"])}</div></div>'
            f'<div data-reveal="2">{checks(t["garanzie"])}</div></div><div class="wrap" style="margin-top:clamp(48px,6vw,80px)">{features(t["ambiti"])}</div></section>'
            f'<section class="sec sec-alt"><div class="wrap">{head_section("", t["servizi_titolo"], t["servizi_testo"])}{svc_cards(cx, t["servizi"])}</div></section>'
            + cta_band(cx, t["cta"]["titolo"], t["cta"]["testo"]))
    items = {"@context": "https://schema.org", "@type": "ItemList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": s["titolo"], "url": SITE + cx.u("trasporti/" + s["id"] + "/")} for i, s in enumerate(t["servizi"])]}
    return layout(cx, "trasporti", "trasporti/", t["seo"]["titolo"], t["seo"]["descrizione"], body, og_img="trasporti-fila", jsonld=[bc_ld(cx, tr), items])

def p_servizio(cx, s):
    t = content("trasporti", cx.lang); g = cx.g
    tr = [(g["nav"]["trasporti"], cx.u("trasporti")), (s["titolo"], cx.u("trasporti/" + s["id"] + "/"))]
    hero = {"eyebrow": g["nav"]["trasporti"], "titolo": s["titolo"], "testo": s["breve"], "immagine": s["immagine"]}
    gal = "".join(f'<a class="gal-it" {cx.lb_attrs(n)}>{cx.pic(n, s["titolo"], "(max-width:900px) 50vw, 25vw")}</a>' for n in s.get("galleria", [])[1:4])
    altri = "".join(f'<a href="{cx.u("trasporti/" + x["id"] + "/")}">{ic(x["icona"])}{e(x["titolo"])}</a>' for x in t["servizi"] if x["id"] != s["id"])
    q = f'{cx.u("preventivo")}?servizio={s["id"]}'
    body = (page_head(cx, hero, tr, cta=False) +
            f'<section class="sec"><div class="wrap svc-detail"><div data-reveal>{prose(s["testi"])}'
            f'<h2 style="font-size:1.5rem;margin:40px 0 16px">{e(cx.ui["mezzi"])}</h2><p class="lead" style="font-size:1.08rem">{e(s["mezzi"])}</p>'
            + (f'<div class="fl-grid" style="margin-top:24px;grid-template-columns:repeat(3,1fr)" data-lb-group>{gal}</div>' if gal else "") +
            f'<h2 style="font-size:1.5rem;margin:44px 0 16px">{e(cx.ui["vantaggi"])}</h2>{checks(t["garanzie"])}</div>'
            f'<aside class="aside-box" data-reveal="2"><h3>{e(t["cta"]["titolo"])}</h3><p>{e(t["cta"]["testo"])}</p>'
            f'<a class="btn btn-quote" href="{q}">{e(g["cta_preventivo"])}{ic("freccia")}</a>'
            f'<a class="tel" href="{tel_href(g["dati"]["telefoni"][0])}">{ic("tel")}{e(g["dati"]["telefoni"][0])}</a></aside></div></section>'
            f'<section class="sec-tight sec-alt"><div class="wrap"><h2 style="font-size:1.4rem;margin-bottom:20px">{e(cx.ui["altri_servizi"])}</h2><div class="rel">{altri}</div></div></section>'
            + cta_band(cx, t["cta"]["titolo"], t["cta"]["testo"]))
    svc = {"@context": "https://schema.org", "@type": "Service", "name": s["titolo"], "description": s["breve"], "provider": {"@id": SITE + "/#azienda"},
           "areaServed": ["IT", "EU"], "url": SITE + cx.u("trasporti/" + s["id"] + "/")}
    title = f'{s["titolo"]} – Sicilia, Italia ed Europa | Cavaleri S.r.l.' if cx.lang == "it" else f'{s["titolo"]} | Cavaleri S.r.l.'
    return layout(cx, "servizio", f'trasporti/{s["id"]}/', title, s["breve"] + " " + t["intro"]["testi"][1], body, og_img=s["immagine"], jsonld=[bc_ld(cx, tr), svc])

def gal_item(cx, name, cap, cats, later=False):
    return (f'<a class="gal-it{" is-later" if later else ""}" {cx.lb_attrs(name, cap)} data-cat="{e(" ".join(cats))}"{" hidden" if later else ""}>'
            f'{cx.pic(name, cap, "(max-width:640px) 50vw, (max-width:1024px) 33vw, 25vw")}<span class="gal-cap">{e(cap)}</span></a>')

def p_flotta(cx):
    f = content("flotta", cx.lang); g = cx.g; tr = [(g["nav"]["flotta"], cx.u("flotta"))]
    gcap = {x["img"]: x["didascalia"] for x in content("gallery", cx.lang)["immagini"]}
    bar = f'<button type="button" data-value="*" aria-pressed="true">{e(f["filtro_tutti"])}</button>' + "".join(
        f'<button type="button" data-value="{c["id"]}" aria-pressed="false">{e(c["titolo"])}</button>' for c in f["categorie"])
    cats = "".join(
        f'<section class="fl-cat" data-cat="{c["id"]}" id="{c["id"]}"><div class="head-row"><div class="sec-head" style="margin:0"><h2 style="font-size:clamp(1.5rem,1.2rem + 1vw,2.1rem)">{e(c["titolo"])}</h2>'
        f'<p class="lead" style="font-size:1.05rem;margin-top:8px">{e(c["testo"])}</p></div></div><div class="fl-grid" data-lb-group>'
        + "".join(f'<a class="gal-it" {cx.lb_attrs(n, gcap.get(n, c["titolo"]))}>{cx.pic(n, gcap.get(n, c["titolo"]), "(max-width:900px) 50vw, 25vw")}</a>' for n in c["immagini"])
        + "</div></section>" for c in f["categorie"])
    body = (page_head(cx, f["hero"], tr) +
            f'<section class="sec"><div class="wrap split"><div data-reveal><h2>{e(f["intro"]["titolo"])}</h2><div style="margin-top:20px">{prose(f["intro"]["testi"])}</div></div>'
            f'<div data-reveal="2">{checks(f["punti"])}</div></div></section>'
            f'<section class="sec sec-alt"><div class="wrap"><div class="filters" role="group" data-filter="#fl-list">{bar}</div><div id="fl-list">{cats}</div></div></section>'
            + flotta_live(cx)
            + cta_band(cx, f["cta"]["titolo"], f["cta"]["testo"]))
    return layout(cx, "flotta", "flotta/", f["seo"]["titolo"], f["seo"]["descrizione"], body, og_img="flotta-scania", jsonld=[bc_ld(cx, tr)])

def p_azienda(cx):
    a = content("azienda", cx.lang); g = cx.g; tr = [(g["nav"]["azienda"], cx.u("azienda"))]
    st = a["storia"]
    nav = "".join(f'<a href="#y-{i}">{e(v["anno"])}</a>' for i, v in enumerate(st["voci"]))
    items = ""
    for i, v in enumerate(st["voci"]):
        media = (f'<figure class="pic r32">{cx.pic(v["immagine"], v.get("didascalia") or v["titolo"], "(max-width:900px) 100vw, 45vw")}</figure>'
                 + (f'<figcaption style="margin-top:10px;font-size:.86rem;color:var(--muted)">{e(v["didascalia"])}</figcaption>' if v.get("didascalia") else "")) if v.get("immagine") else '<div class="tl-empty"></div>'
        items += (f'<li class="tl-it" id="y-{i}"><div class="tl-txt" data-reveal><span class="tl-year">{e(v["anno"])}</span><h3>{e(v["titolo"])}</h3><p>{e(v["testo"])}</p></div>'
                  f'<div class="tl-media" data-reveal="2">{media}</div></li>')
    people = "".join(f'<article class="card person" data-reveal="{i + 1}"><div class="pic">{cx.pic(p["foto"], p["nome"], "(max-width:680px) 100vw, 33vw", fit="50% 22%")}</div>'
                     f'<div class="person-body"><h3>{e(p["nome"])}</h3><p>{e(p["ruolo"])}</p></div></article>' for i, p in enumerate(a["direzione"]["persone"]))
    sd = a["sede"]
    body = (page_head(cx, a["hero"], tr) +
            f'<section class="sec"><div class="wrap split"><div data-reveal><h2>{e(a["intro"]["titolo"])}</h2><div style="margin-top:20px">{prose(a["intro"]["testi"])}</div></div>'
            f'<div data-reveal="2">{kpis(cx).replace("class=\"kpis\"", "class=\"kpis\" style=\"grid-template-columns:repeat(2,1fr)\"")}</div></div></section>'
            f'<section class="sec sec-alt"><div class="wrap">{head_section(st["eyebrow"], st["titolo"])}<nav class="tl-nav" aria-label="{e(st["titolo"])}">{nav}</nav>'
            f'<div class="tl-wrap" data-timeline><span class="tl-fill" aria-hidden="true"></span><ol class="tl">{items}</ol></div></div></section>'
            f'<section class="sec"><div class="wrap">{head_section(a["direzione"]["eyebrow"], a["direzione"]["titolo"], a["direzione"]["testo"])}<div class="grid g3">{people}</div></div></section>'
            f'<section class="sec sec-alt"><div class="wrap">{head_section(a["forza"]["eyebrow"], a["forza"]["titolo"])}{features(a["forza"]["voci"], "g4", cx)}</div></section>'
            f'<section class="sec"><div class="wrap split rev"><div data-reveal><p class="eyebrow">{e(sd["eyebrow"])}</p><h2>{e(sd["titolo"])}</h2><p class="lead" style="margin-top:18px">{e(sd["testo"])}</p>'
            f'<p style="margin-top:22px"><a class="link" href="{cx.u("contatti")}">{e(g["nav"]["contatti"])}{ic("freccia")}</a></p></div>'
            f'<div class="pic r43" data-reveal="2">{cx.pic(sd["immagine"], sd["titolo"], "(max-width:900px) 100vw, 50vw")}</div></div></section>'
            + cta_band(cx, a["cta"]["titolo"], a["cta"]["testo"]))
    return layout(cx, "azienda", "azienda/", a["seo"]["titolo"], a["seo"]["descrizione"], body, og_img="azienda-sede", jsonld=[bc_ld(cx, tr)])

def p_edilizia(cx):
    ed = content("edilizia", cx.lang); pt = content("partner", cx.lang); g = cx.g; tr = [(g["nav"]["edilizia"], cx.u("edilizia"))]
    groups = ["laterizi", "pietre", "leganti", "legno", "esterni"]
    bar = f'<button type="button" data-value="*" aria-pressed="true">{e(ed["gruppi"]["tutti"])}</button>' + "".join(
        f'<button type="button" data-value="{k}" aria-pressed="false">{e(ed["gruppi"][k])}</button>' for k in groups if any(p["gruppo"] == k for p in ed["prodotti"]))
    cards, sheets = "", ""
    for p in ed["prodotti"]:
        cat = " cat" if (meta(p["immagine"]) or {}).get("herkunft") == "catalogo" and p["immagine"] in ("prod-forati", "prod-tavelle", "prod-poroton", "prod-mattone", "prod-cemento") else ""
        cards += (f'<button class="card prod" type="button" data-open="#sh-{p["id"]}" data-cat="{p["gruppo"]}">'
                  f'<span class="pic{cat}">{cx.pic(p["immagine"], p["titolo"], "(max-width:460px) 100vw, (max-width:760px) 50vw, 25vw")}</span>'
                  f'<span class="prod-body"><h3>{e(p["titolo"])}</h3><p>{e(p["testo"])}</p><span class="link">{e(cx.ui["dettagli"])}{ic("freccia")}</span></span></button>')
        voci = "".join(f"<li>{e(v)}</li>" for v in p["voci"])
        sheets += (f'<dialog class="sheet" id="sh-{p["id"]}" aria-labelledby="sh-{p["id"]}-t"><div class="sheet-in"><div class="pic{cat}">{cx.pic(p["immagine"], p["titolo"], "(max-width:700px) 100vw, 460px")}</div>'
                   f'<div class="sheet-body"><button class="icon-btn sheet-x" type="button" data-close aria-label="{e(cx.ui["chiudi"])}">{ic("x")}</button>'
                   f'<p class="eyebrow">{e(ed["gruppi"][p["gruppo"]])}</p><h2 id="sh-{p["id"]}-t">{e(p["titolo"])}</h2><p>{e(p["testo"])}</p>'
                   f'<h3 style="font-size:1rem;margin-top:18px">{e(ed["scheda_voci"])}</h3><ul>{voci}</ul>'
                   f'<a class="btn btn-quote" href="{cx.u("preventivo")}?tipo=edilizia&amp;prodotto={p["id"]}">{e(ed["scheda_richiesta"])}{ic("freccia")}</a></div></div></dialog>')
    strip = "".join(f'<div><span class="ic-box">{ic(s["icona"])}</span><h3>{e(s["titolo"])}</h3><p>{e(s["testo"])}</p></div>' for s in ed["servizi"])
    logos = "".join(f'<li>{cx.pic(m["logo"], m["nome"], "200px", tag=False)}</li>' for m in pt["elenco_marchi"])
    cat = ed["catalogo"]
    body = (page_head(cx, ed["hero"], tr) +
            f'<section class="sec"><div class="wrap split"><div data-reveal><h2>{e(ed["intro"]["titolo"])}</h2><div style="margin-top:20px">{prose(ed["intro"]["testi"])}</div></div>'
            f'<div class="grid g2" data-reveal="2"><div class="pic r34">{cx.pic("gallery-08", "", "25vw")}</div><div class="grid" style="gap:inherit"><div class="pic r43">{cx.pic("gallery-19", "", "25vw")}</div><div class="pic r43">{cx.pic("ingrosso-6", "", "25vw")}</div></div></div></div>'
            f'<div class="wrap" style="margin-top:clamp(48px,6vw,80px)"><div class="svc-strip" data-reveal>{strip}</div></div></section>'
            f'<section class="sec sec-alt"><div class="wrap">{head_section("", ed["catalogo_titolo"], ed["catalogo_testo"])}'
            f'<div class="filters" role="group" data-filter="#prod-list">{bar}</div><div class="prod-grid" id="prod-list">{cards}</div>{sheets}</div></section>'
            f'<section class="sec"><div class="wrap">{head_section(ed["marchi"]["eyebrow"], ed["marchi"]["titolo"], ed["marchi"]["testo"])}<ul class="logos" data-reveal>{logos}</ul>'
            f'<div class="dl-card" style="margin-top:clamp(40px,5vw,64px)" data-reveal><span class="ic-box">{ic("file")}</span><div><h3>{e(cat["titolo"])}</h3><p>{e(cat["testo"])}</p></div>'
            f'<a class="btn btn-line" href="{g["catalogo"]["file"]}" download>{ic("download")}{e(g["catalogo"]["bottone"])}</a></div></div></section>'
            + cta_band(cx, ed["cta"]["titolo"], ed["cta"]["testo"]))
    return layout(cx, "edilizia", "ingrosso-edilizia/", ed["seo"]["titolo"], ed["seo"]["descrizione"], body, og_img="ingrosso-panorama", jsonld=[bc_ld(cx, tr)])

def p_magazzini(cx):
    m = content("magazzini", cx.lang); g = cx.g; d_ = g["dati"]; h = content("home", cx.lang)
    tr = [(g["nav"]["magazzini"], cx.u("magazzini"))]; tels = d_["telefoni"]
    intro = (f'<section class="sec ct-sec"><div class="wrap ct-grid"><div data-reveal>{catania_duo(cx, h["catania"])}</div>'
             f'<div class="ct-copy" data-reveal="2"><p class="eyebrow">{e(m["intro"]["eyebrow"])}</p><h2>{e(m["intro"]["titolo"])}</h2>'
             f'<div style="margin-top:20px">{prose(m["intro"]["testi"])}</div>'
             f'<div class="ct-partner"><span>{e(h["catania"]["partner"])}</span>{partner_logos(cx, ["astre", "serapide-trans"], "pl-row pl-sm")}</div></div></div></section>')
    sd = m["sedi"]; cards = ""
    for i, s_ in enumerate(g["sedi"]):
        nuova = s_.get("nuova")
        if nuova:
            addr = f'<dd>{e(s_["citta"])} ({e(s_["provincia"])}) – {e(s_["zona"])}<br><small>{e(sd["catania_contatto"])}</small></dd>'
        else:
            addr = f'<dd>{e(d_["ragione_sociale"])}<br>{e(d_["via"])} – {e(d_["zona"])}<br>{e(d_["cap"])} {e(d_["citta"])} ({e(d_["provincia"])})</dd>'
        dl = (f'<dl class="sede-dl"><dt>{ic("pin")}<span class="sr">{e(sd["indirizzo"])}</span></dt>{addr}'
              f'<dt>{ic("tel")}<span class="sr">{e(sd["contatto"])}</span></dt><dd><a href="{tel_href(tels[0])}">{e(tels[0])}</a> · <a href="mailto:{e(d_["email"])}">{e(d_["email"])}</a></dd>'
              + ("" if nuova else f'<dt>{ic("orologio")}<span class="sr">{e(sd["orari"])}</span></dt><dd>{e(d_["orari"])}</dd>') + "</dl>")
        rotta = ("" if nuova else f'<a class="btn btn-line" href="https://www.google.com/maps/dir/?api=1&amp;destination={s_["lat"]},{s_["lng"]}" rel="noopener" target="_blank">{ic("pin")}{e(sd["percorso"])}</a>')
        cap = h["catania"]["didascalia_esterno"] if nuova else s_["titolo"]
        pl = "".join(f'<li>{ic("check")}{e(x)}</li>' for x in s_["punti"])
        cards += (f'<article class="card sede{" sede-new" if nuova else ""}" id="sede-{s_["id"]}" data-reveal="{i + 1}" data-lb-group>'
                  f'<a class="pic r32" {cx.lb_attrs(s_["immagine"], cap)}>{cx.pic(s_["immagine"], cap, "(max-width:900px) 100vw, 50vw")}'
                  + (f'<span class="duo-badge">{ic("pin")}{e(sd["nuova"])}</span>' if nuova else "") + '</a>'
                  f'<div class="sede-body"><p class="rs-zona">{ic("pin")}{e(s_["zona"])}</p><h3>{e(s_["titolo"])}</h3><p class="sede-ruolo">{e(s_["ruolo"])}</p>'
                  f'<p>{e(s_["testo"])}</p><ul class="rs-checks">{pl}</ul>{dl}'
                  + (f'<dl class="sede-dl sede-live" data-sede-live="{s_["id"]}" data-lang="{cx.lang}" hidden></dl>' if nuova else "") +
                  f'<div class="btns"><a class="btn" href="{sede_url(cx, s_["id"])}">{e(sd["preventivo"])}{ic("freccia")}</a>{rotta}</div></div></article>')
    sedi = f'<section class="sec sec-alt" id="sedi"><div class="wrap">{head_section(sd["eyebrow"], sd["titolo"])}<div class="grid g2 sedi-grid">{cards}</div></div></section>'
    srv = {s_["id"]: s_ for s_ in content("trasporti", cx.lang)["servizi"]}
    sv = m["servizi"]; servizi = [srv[i] for i in sv["ids"] if i in srv]
    serv = f'<section class="sec sec-alt"><div class="wrap">{head_section(sv["eyebrow"], sv["titolo"], sv["testo"])}<div class="svc4">{svc_cards(cx, servizi)}</div></div></section>'
    proc = f'<section class="sec"><div class="wrap">{head_section(m["processo"]["eyebrow"], m["processo"]["titolo"], center=True)}<div class="flow4">{flow(m["processo"]["passi"])}</div></div></section>'
    pa = m["partner"]
    part = (f'<section class="sec-tight"><div class="wrap"><div class="pl-band" data-reveal><div><p class="eyebrow">{e(pa["eyebrow"])}</p><h2>{e(pa["titolo"])}</h2><p>{e(pa["testo"])}</p>'
            f'<a class="link" href="{cx.u("partner")}">{e(pa["link"])}{ic("freccia")}</a></div>{partner_logos(cx, pa["loghi"])}</div></div></section>')
    gl = m["galleria"]
    gal = f'<section class="sec"><div class="wrap">{head_section(gl["eyebrow"], gl["titolo"])}{mosaic(cx, gl["immagini"])}</div></section>'
    body = (page_head(cx, m["hero"], tr) + intro + sedi + rete_section(cx, "sec", "m") + serv + proc + part + gal
            + cta_band(cx, m["cta"]["titolo"], m["cta"]["testo"], href=cx.u("preventivo") + "?tipo=logistica"))
    ct = [s_ for s_ in g["sedi"] if s_.get("nuova")]
    ld = [bc_ld(cx, tr)] + [{"@context": "https://schema.org", "@type": "LocalBusiness", "name": f'{d_["ragione_sociale"]} – {s_["titolo"]}',
                             "description": s_["testo"], "url": SITE + cx.u("magazzini") + f'#sede-{s_["id"]}', "image": cx.og(s_["immagine"]) or None,
                             "telephone": tels[0], "email": d_["email"], "parentOrganization": {"@id": SITE + "/#azienda"},
                             "address": {"@type": "PostalAddress", "addressLocality": s_["citta"], "addressRegion": s_["provincia"], "addressCountry": "IT"},
                             "areaServed": [{"@type": "Place", "name": "Sicilia"}, {"@type": "Country", "name": "Italia"}]} for s_ in ct]
    return layout(cx, "magazzini", "magazzini-logistica/", m["seo"]["titolo"], m["seo"]["descrizione"], body, og_img="catania-esterno", jsonld=ld)

def p_partner(cx):
    pt = content("partner", cx.lang); g = cx.g; tr = [(g["nav"]["partner"], cx.u("partner"))]; mar = content("marittimo", cx.lang)
    rete = pt["rete"]
    plat = "".join(f'<div><b>{e(p["nome"])}</b><span>{e(p["luogo"])}</span></div>' for p in rete["piattaforme"])
    cards = "".join(f'<article class="card ptn" id="p-{e(p["id"])}" data-reveal="{i % 3 + 1}"><div class="ptn-logo">{cx.pic(p["logo"], p["nome"], "150px", tag=False)}</div><div><span class="chip">{e(p["tipo"])}</span>'
                    f'<h3>{e(p["nome"])}</h3><p>{e(p["testo"])}</p>' + (f'<a class="link" href="{e(p["url"])}" rel="noopener" target="_blank">{e(pt["marchi"]["visita"])}{ic("esterno")}</a>' if p.get("url") else "") + "</div></article>"
                    for i, p in enumerate([x for x in pt["partner"] if x.get("visibile", True) is not False]))
    marchi = "".join(f'<article class="card ptn" data-reveal="{i % 2 + 1}"><div class="ptn-logo">{cx.pic(m["logo"], m["nome"], "150px", tag=False)}</div><div>'
                     f'<h3>{e(m["nome"])}</h3><p>{e(m["testo"])}</p>' + (f'<a class="link" href="{e(m["url"])}" rel="noopener" target="_blank">{e(pt["marchi"]["visita"])}{ic("esterno")}</a>' if m.get("url") else "") + "</div></article>"
                     for i, m in enumerate(pt["elenco_marchi"]))
    body = (page_head(cx, pt["hero"], tr) +
            f'<section class="sec"><div class="wrap split"><div data-reveal><p class="eyebrow">{e(rete["eyebrow"])}</p><h2>{e(rete["titolo"])}</h2><div style="margin-top:20px">{prose(rete["testi"])}</div>'
            f'<h3 style="font-size:1.1rem;margin-top:26px">{e(rete["piattaforme_titolo"])}</h3><div class="net-plat">{plat}</div></div>'
            f'<div class="map" data-reveal="2">{mappa(cx, mar, True).replace(" mp-route", " mp-route is-dim")}<div class="map-legend"><span><i class="lg-astre"></i>{e(mar["mappa"]["legenda_astre"])}</span><span><i class="lg-hq"></i>{e(mar["mappa"]["sede"])}</span></div></div></div></section>'
            f'<section class="sec sec-alt"><div class="wrap">{head_section("", pt["vantaggi"]["titolo"])}{features(pt["vantaggi"]["voci"], "g4")}</div></section>'
            f'<section class="sec"><div class="wrap">{head_section("", pt["partner_titolo"])}<div class="grid g3">{cards}</div></div></section>'
            f'<section class="sec sec-alt"><div class="wrap">{head_section(pt["marchi"]["eyebrow"], pt["marchi"]["titolo"], pt["marchi"]["testo"])}<div class="grid g2">{marchi}</div></div></section>'
            + cta_band(cx, pt["cta"]["titolo"], pt["cta"]["testo"]))
    return layout(cx, "partner", "partner/", pt["seo"]["titolo"], pt["seo"]["descrizione"], body, og_img="astre-plus", jsonld=[bc_ld(cx, tr)])

def p_gallery(cx):
    gl = content("gallery", cx.lang); g = cx.g; tr = [(g["nav"]["gallery"], cx.u("gallery"))]
    items = [x for x in gl["immagini"] if meta(x["img"])]
    used = {c for x in items for c in x["cat"]} | {c for v in gl["video"] for c in v["cat"]}
    keys = ["catania", "azienda", "flotta", "rimorchi", "trasporti", "marittimo", "carico", "legname", "edilizia", "deposito", "persone", "lavoro", "storia", "altre"]
    count = lambda k: sum(1 for x in items if k in x["cat"]) + sum(1 for v in gl["video"] if k in v["cat"])
    bar = f'<button type="button" data-value="*" aria-pressed="true">{e(gl["categorie"]["tutti"])}<span>{len(items) + len(gl["video"])}</span></button>' + "".join(
        f'<button type="button" data-value="{k}" aria-pressed="false">{e(gl["categorie"].get(k, k))}<span>{count(k)}</span></button>' for k in keys if k in used)
    vids = ""
    for v in gl["video"]:
        mp4 = os.path.join(S, "media", v["src"] + ".mp4")
        if not os.path.exists(mp4): continue
        webm = os.path.join(S, "media", v["src"] + ".webm"); poster = v["poster"]
        vids += (f'<a class="gal-it" href="{publish(mp4, "media/" + v["src"] + ".mp4")}" data-lb data-video="{publish(mp4, "media/" + v["src"] + ".mp4")}"'
                 + (f' data-webm="{publish(webm, "media/" + v["src"] + ".webm")}"' if os.path.exists(webm) else "")
                 + f' data-poster="{img_url(poster, meta(poster)["breiten"][-1], ".jpg") if meta(poster) else ""}" data-caption="{e(v["didascalia"])}" data-cat="{e(" ".join(v["cat"]))}">'
                 f'{cx.pic(poster, v["didascalia"], "25vw") if meta(poster) else ""}<span class="gal-play"><span>{ic("play")}</span></span><span class="gal-cap">{e(cx.ui["video"])} · {e(v["didascalia"])}</span></a>')
    grid = vids + "".join(gal_item(cx, x["img"], x["didascalia"], x["cat"], later=i >= 24) for i, x in enumerate(items))
    more = f'<div class="gal-more"><button class="btn btn-line" type="button" data-more="#gal-grid">{e(cx.ui["scopri"])}</button></div>' if len(items) > 24 else ""
    body = (page_head(cx, gl["hero"], tr, image=False, cta=False) +
            f'<section class="sec" style="padding-top:clamp(40px,5vw,64px)"><div class="wrap"><div class="filters" role="group" data-filter="#gal-grid">{bar}</div>'
            f'<div class="gal" id="gal-grid" data-dense data-lb-group>{grid}</div><p class="gal-empty" data-empty hidden>{e(cx.ui["nessun_risultato"])}</p>{more}'
            f'<p style="margin-top:28px;font-size:.88rem;color:var(--muted)">{e(gl["nota"])}</p></div></section>')
    return layout(cx, "gallery", "gallery/", gl["seo"]["titolo"], gl["seo"]["descrizione"], body, og_img="gallery-01", jsonld=[bc_ld(cx, tr)])

def sedi_strip(cx, c):
    items = "".join(f'<a class="card sede-mini" href="{cx.u("magazzini")}#sede-{s_["id"]}" data-reveal="{i + 1}"><span class="pic">{cx.pic(s_["immagine"], "", "(max-width:680px) 40vw, 220px", tag=False)}</span>'
                    f'<span class="sm-body"><span class="rs-zona">{ic("pin")}{e(s_["zona"])}</span><b>{e(s_["titolo"])}</b><small>{e(s_["ruolo"])}</small>'
                    f'<span class="link">{e(cx.g["nav"]["magazzini"])}{ic("freccia")}</span></span></a>' for i, s_ in enumerate(cx.g["sedi"]))
    return f'<section class="sec-tight"><div class="wrap">{head_section("", c["sedi_titolo"], c["sedi_testo"])}<div class="grid g2">{items}</div></div></section>'

CONTATTO_FORM = {
    "it": {"eyebrow": "Scriveteci", "titolo": "Una domanda? Scriveteci.", "testo": "Per informazioni generali, collaborazioni o richieste alla sede di Caltanissetta o Catania. Rispondiamo il prima possibile.",
           "preventivo_nota": "Le serve un'offerta per un trasporto o un servizio di magazzino?", "preventivo_link": "Usi la richiesta di preventivo.",
           "nome": "Nome e cognome", "azienda": "Azienda (facoltativo)", "email": "E-mail", "telefono": "Telefono (facoltativo)", "sede": "Sede", "messaggio": "Messaggio",
           "sedi": {"caltanissetta": "Caltanissetta – sede principale", "catania": "Catania – nuova sede", "indifferente": "Indifferente"},
           "privacy": "Ho letto l'informativa e acconsento al trattamento dei dati per rispondere alla mia richiesta.", "privacy_link": "Informativa privacy", "invia": "Invia messaggio",
           "ok": "Grazie! Il messaggio è stato inviato. Numero di riferimento:", "ko": "Invio non riuscito. Riprovi o ci chiami."},
    "de": {"eyebrow": "Schreiben Sie uns", "titolo": "Eine Frage? Schreiben Sie uns.", "testo": "Für allgemeine Informationen, Zusammenarbeit oder Anliegen an den Standort Caltanissetta oder Catania. Wir antworten so schnell wie möglich.",
           "preventivo_nota": "Sie brauchen ein Angebot für einen Transport oder eine Lagerleistung?", "preventivo_link": "Nutzen Sie die Angebotsanfrage.",
           "nome": "Vor- und Nachname", "azienda": "Firma (optional)", "email": "E-Mail", "telefono": "Telefon (optional)", "sede": "Standort", "messaggio": "Nachricht",
           "sedi": {"caltanissetta": "Caltanissetta – Hauptsitz", "catania": "Catania – neuer Standort", "indifferente": "Egal"},
           "privacy": "Ich habe die Datenschutzerklärung gelesen und willige in die Verarbeitung meiner Daten zur Beantwortung meiner Anfrage ein.", "privacy_link": "Datenschutzerklärung", "invia": "Nachricht senden",
           "ok": "Vielen Dank! Ihre Nachricht wurde gesendet. Referenznummer:", "ko": "Senden fehlgeschlagen. Bitte erneut versuchen oder anrufen."},
    "en": {"eyebrow": "Write to us", "titolo": "A question? Write to us.", "testo": "For general information, partnerships or enquiries for our Caltanissetta or Catania site. We reply as soon as possible.",
           "preventivo_nota": "Need a quote for a transport or warehousing service?", "preventivo_link": "Use the quote request.",
           "nome": "Full name", "azienda": "Company (optional)", "email": "Email", "telefono": "Phone (optional)", "sede": "Site", "messaggio": "Message",
           "sedi": {"caltanissetta": "Caltanissetta – head office", "catania": "Catania – new site", "indifferente": "Either"},
           "privacy": "I have read the privacy notice and consent to the processing of my data to answer my enquiry.", "privacy_link": "Privacy notice", "invia": "Send message",
           "ok": "Thank you! Your message has been sent. Reference number:", "ko": "Sending failed. Please try again or call us."},
}

# ---------------------------------------------------------------- Notizie und zusätzliche Seiten (aus dem Business Center)
RISERVATI = {"azienda", "trasporti", "magazzini-logistica", "flotta", "collegamenti-marittimi", "ingrosso-edilizia", "partner", "gallery", "contatti", "preventivo",
             "privacy-policy", "note-legali", "lavora-con-noi", "notizie", "de", "en", "gestione", "offerta", "api", "m", "img", "css", "js", "fonts", "media", "marke", "admin", "uploads", "home", "index"}
SLUG_OK = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+){0,8}$")
def notizie_pubblicate(lang):
    if "notizie" not in RAW: return []
    oggi = datetime.date.today().isoformat()
    return sorted([a for a in content("notizie", lang).get("articoli", []) if a.get("pubblicata") and SLUG_OK.match(a.get("slug") or "") and (a.get("data") or "") <= oggi and a.get("titolo")],
                  key=lambda a: a.get("data") or "", reverse=True)
def pagine_pubblicate(lang):
    if "pagine" not in RAW: return []
    return [pg for pg in content("pagine", lang).get("pagine", []) if pg.get("pubblicata") and SLUG_OK.match(pg.get("slug") or "") and pg["slug"] not in RISERVATI and pg.get("titolo")]

def testo_ricco(t):
    """Absätze (Leerzeile), Zeilenumbrüche, **fett** und [Link](https://…) – alles andere wird als Text ausgegeben."""
    out = []
    for par in re.split(r"\n\s*\n", (t or "").strip()):
        if not par.strip(): continue
        x = e(par.strip())
        x = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", x)
        x = re.sub(r"\[([^\]]{1,120})\]\((https?://[^\s)]{1,300}|/[^\s)]{0,300}|mailto:[^\s)]{1,200}|tel:[0-9+ ]{3,30})\)",
                   lambda m: f'<a href="{m.group(2)}"' + (' rel="noopener" target="_blank"' if m.group(2).startswith("http") else "") + f'>{m.group(1)}</a>', x)
        out.append("<p>" + x.replace("\n", "<br>") + "</p>")
    return '<div class="prose">' + "".join(out) + "</div>"

def data_lunga(d, lang):
    try: dt = datetime.date.fromisoformat(d)
    except Exception: return ""
    mesi = {"it": "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre", "de": "Januar Februar März April Mai Juni Juli August September Oktober November Dezember",
            "en": "January February March April May June July August September October November December"}[lang].split()
    return f"{dt.day}. {mesi[dt.month - 1]} {dt.year}" if lang == "de" else f"{mesi[dt.month - 1]} {dt.day}, {dt.year}" if lang == "en" else f"{dt.day} {mesi[dt.month - 1]} {dt.year}"

def p_notizie(cx):
    n = content("notizie", cx.lang); tr = [(n["hero"]["titolo"], cx.u("notizie/"))]
    cards = "".join(f'<article class="card news" data-reveal="{i % 3 + 1}">' + (f'<a class="pic r32" href="{cx.u("notizie/" + a["slug"] + "/")}" tabindex="-1">{cx.pic(a["immagine"], a.get("didascalia") or a["titolo"], "(max-width:900px) 100vw, 33vw")}</a>' if a.get("immagine") and meta(a["immagine"]) else "")
                    + f'<div class="news-body"><time datetime="{e(a["data"])}">{e(data_lunga(a["data"], cx.lang))}</time><h2><a href="{cx.u("notizie/" + a["slug"] + "/")}">{e(a["titolo"])}</a></h2>'
                    f'<p>{e(a.get("riassunto", ""))}</p></div></article>' for i, a in enumerate(notizie_pubblicate(cx.lang)))
    body = page_head(cx, n["hero"], tr, image=False, cta=False) + f'<section class="sec"><div class="wrap"><div class="grid g3 news-grid">{cards}</div></div></section>'
    return layout(cx, "notizie", "notizie/", n["seo"]["titolo"], n["seo"]["descrizione"], body, jsonld=[bc_ld(cx, tr)])

def p_articolo(cx, a):
    n = content("notizie", cx.lang); tr = [(n["hero"]["titolo"], cx.u("notizie/")), (a["titolo"], cx.u("notizie/" + a["slug"] + "/"))]
    img = (f'<figure class="art-img">{cx.pic(a["immagine"], a.get("didascalia") or a["titolo"], "(max-width:900px) 100vw, 860px", eager=True)}'
           + (f'<figcaption>{e(a["didascalia"])}</figcaption>' if a.get("didascalia") else "") + "</figure>") if a.get("immagine") and meta(a["immagine"]) else ""
    body = (f'<section class="ph ph-plain"><div class="wrap" style="max-width:860px">{crumbs(cx, tr)}<p class="eyebrow"><time datetime="{e(a["data"])}">{e(data_lunga(a["data"], cx.lang))}</time></p>'
            f'<h1>{e(a["titolo"])}</h1><p class="lead">{e(a.get("riassunto", ""))}</p></div></section>'
            f'<section class="sec"><div class="wrap" style="max-width:860px">{img}{testo_ricco(a.get("testo"))}'
            f'<p style="margin-top:32px"><a class="link" href="{cx.u("notizie/")}">{ic("chev-l")}{e(n["hero"]["titolo"])}</a></p></div></section>')
    ld = {"@context": "https://schema.org", "@type": "NewsArticle", "headline": a["titolo"][:110], "datePublished": a["data"], "inLanguage": cx.lang,
          "publisher": {"@id": SITE + "/#azienda"}, **({"image": cx.og(a["immagine"])} if a.get("immagine") and meta(a["immagine"]) else {})}
    return layout(cx, "notizie", "notizie/" + a["slug"] + "/", f'{a["titolo"]} – Cavaleri S.r.l.', (a.get("riassunto") or a["titolo"])[:160], body,
                  og_img=a.get("immagine") if a.get("immagine") and meta(a["immagine"]) else None, jsonld=[bc_ld(cx, tr), ld])

def p_pagina(cx, pg):
    tr = [(pg.get("menu") or pg["titolo"], cx.u(pg["slug"] + "/"))]
    hero = {"eyebrow": pg.get("eyebrow", ""), "titolo": pg["titolo"], "testo": pg.get("intro", ""), "immagine": pg.get("immagine") if pg.get("immagine") and meta(pg.get("immagine")) else None}
    sez = ""
    for i, x in enumerate(pg.get("sezioni") or []):
        im = x.get("immagine") if x.get("immagine") and meta(x.get("immagine")) else None
        testo = (f'<h2>{e(x["titolo"])}</h2>' if x.get("titolo") else "") + testo_ricco(x.get("testo"))
        sez += (f'<section class="sec{" sec-alt" if i % 2 else ""}"><div class="wrap {"split" if im else ""}" style="{"" if im else "max-width:860px"}"><div data-reveal>{testo}</div>'
                + (f'<div data-reveal="2"><figure class="pic r32 card">{cx.pic(im, x.get("titolo") or pg["titolo"], "(max-width:900px) 100vw, 50vw")}</figure></div>' if im else "") + "</div></section>")
    seo = pg.get("seo") or {}
    body = page_head(cx, hero, tr, cta=pg.get("cta", True) is not False) + sez + (cta_band(cx, content("home", cx.lang)["cta"]["titolo"], content("home", cx.lang)["cta"]["testo"]) if pg.get("cta", True) is not False else "")
    return layout(cx, "pagina", pg["slug"] + "/", seo.get("titolo") or f'{pg["titolo"]} – Cavaleri S.r.l.', seo.get("descrizione") or (pg.get("intro") or pg["titolo"])[:160], body,
                  og_img=hero["immagine"], jsonld=[bc_ld(cx, tr)])

CARRIERE = {
    "it": {"menu": "Lavora con noi", "eyebrow": "Carriere", "titolo": "Lavora con noi", "testo": "Cerchiamo persone affidabili per la strada, il magazzino e l'ufficio. Qui trova le posizioni aperte e può inviarci la sua candidatura.",
           "seo_t": "Lavora con noi – Cavaleri S.r.l. Trasporti", "seo_d": "Posizioni aperte presso Cavaleri S.r.l. a Caltanissetta e Catania: autisti, magazzino, ufficio. Invia la tua candidatura online.",
           "aperte": "Posizioni aperte", "nessuna": "Al momento non ci sono posizioni aperte. Può comunque inviarci una candidatura spontanea.", "carica": "Caricamento delle posizioni…",
           "requisiti": "Requisiti", "offerta": "Cosa offriamo", "candidati": "Candidati per questa posizione", "sede": "Sede", "contratto": "Contratto",
           "ct": {"tempo_indeterminato": "Tempo indeterminato", "tempo_determinato": "Tempo determinato", "stagionale": "Stagionale", "apprendistato": "Apprendistato", "altro": "Altro"},
           "sedi": {"caltanissetta": "Caltanissetta", "catania": "Catania"},
           "form_t": "Invia la candidatura", "form_d": "Compili il modulo e alleghi il curriculum (PDF o Word, max 5 MB). I suoi dati servono solo per valutare la candidatura.",
           "posizione": "Posizione", "spontanea": "Candidatura spontanea", "nome": "Nome e cognome", "email": "E-mail", "telefono": "Telefono", "messaggio": "Messaggio (facoltativo)", "cv": "Curriculum (PDF o Word)",
           "privacy": "Ho letto l'informativa e acconsento al trattamento dei miei dati per la selezione del personale. I dati vengono conservati al massimo 12 mesi.", "privacy_link": "Informativa privacy",
           "invia": "Invia candidatura", "ok": "Grazie! La sua candidatura è stata inviata.", "ko": "Invio non riuscito. Controlli i campi e riprovi.", "file_tipo": "Formato non valido: PDF, DOC o DOCX.", "file_peso": "File troppo grande (max 5 MB)."},
    "de": {"menu": "Karriere", "eyebrow": "Karriere", "titolo": "Arbeiten bei Cavaleri", "testo": "Wir suchen zuverlässige Menschen für Straße, Lager und Büro. Hier finden Sie offene Stellen und können sich direkt bewerben.",
           "seo_t": "Karriere – Cavaleri S.r.l. Transporte", "seo_d": "Offene Stellen bei Cavaleri S.r.l. in Caltanissetta und Catania: Fahrer, Lager, Büro. Jetzt online bewerben.",
           "aperte": "Offene Stellen", "nessuna": "Derzeit sind keine Stellen ausgeschrieben. Eine Initiativbewerbung ist jederzeit willkommen.", "carica": "Stellen werden geladen…",
           "requisiti": "Anforderungen", "offerta": "Was wir bieten", "candidati": "Auf diese Stelle bewerben", "sede": "Standort", "contratto": "Vertrag",
           "ct": {"tempo_indeterminato": "Unbefristet", "tempo_determinato": "Befristet", "stagionale": "Saisonal", "apprendistato": "Ausbildung", "altro": "Sonstiges"},
           "sedi": {"caltanissetta": "Caltanissetta", "catania": "Catania"},
           "form_t": "Bewerbung senden", "form_d": "Füllen Sie das Formular aus und hängen Sie Ihren Lebenslauf an (PDF oder Word, max. 5 MB). Ihre Daten dienen nur der Prüfung der Bewerbung.",
           "posizione": "Stelle", "spontanea": "Initiativbewerbung", "nome": "Vor- und Nachname", "email": "E-Mail", "telefono": "Telefon", "messaggio": "Nachricht (optional)", "cv": "Lebenslauf (PDF oder Word)",
           "privacy": "Ich habe die Datenschutzerklärung gelesen und willige in die Verarbeitung meiner Daten für das Bewerbungsverfahren ein. Die Daten werden höchstens 12 Monate gespeichert.", "privacy_link": "Datenschutzerklärung",
           "invia": "Bewerbung senden", "ok": "Vielen Dank! Ihre Bewerbung wurde gesendet.", "ko": "Senden fehlgeschlagen. Bitte Angaben prüfen und erneut versuchen.", "file_tipo": "Ungültiges Format: PDF, DOC oder DOCX.", "file_peso": "Datei zu groß (max. 5 MB)."},
    "en": {"menu": "Careers", "eyebrow": "Careers", "titolo": "Work with us", "testo": "We are looking for reliable people for the road, the warehouse and the office. Here you will find open positions and can apply directly.",
           "seo_t": "Careers – Cavaleri S.r.l. Transport", "seo_d": "Open positions at Cavaleri S.r.l. in Caltanissetta and Catania: drivers, warehouse, office. Apply online.",
           "aperte": "Open positions", "nessuna": "There are no open positions at the moment. Speculative applications are always welcome.", "carica": "Loading positions…",
           "requisiti": "Requirements", "offerta": "What we offer", "candidati": "Apply for this position", "sede": "Site", "contratto": "Contract",
           "ct": {"tempo_indeterminato": "Permanent", "tempo_determinato": "Fixed-term", "stagionale": "Seasonal", "apprendistato": "Apprenticeship", "altro": "Other"},
           "sedi": {"caltanissetta": "Caltanissetta", "catania": "Catania"},
           "form_t": "Send your application", "form_d": "Fill in the form and attach your CV (PDF or Word, max 5 MB). Your data is used only to assess your application.",
           "posizione": "Position", "spontanea": "Speculative application", "nome": "Full name", "email": "Email", "telefono": "Phone", "messaggio": "Message (optional)", "cv": "CV (PDF or Word)",
           "privacy": "I have read the privacy notice and consent to the processing of my data for recruitment. Data is kept for no more than 12 months.", "privacy_link": "Privacy notice",
           "invia": "Send application", "ok": "Thank you! Your application has been sent.", "ko": "Sending failed. Please check the fields and try again.", "file_tipo": "Invalid format: PDF, DOC or DOCX.", "file_peso": "File too large (max 5 MB)."},
}
FLOTTA_LIVE = {"it": {"eyebrow": "La flotta in dettaglio", "titolo": "Alcuni dei nostri mezzi"}, "de": {"eyebrow": "Die Flotte im Detail", "titolo": "Einige unserer Fahrzeuge"},
               "en": {"eyebrow": "The fleet in detail", "titolo": "Some of our vehicles"}}
SEDE_LIVE = {"it": {"indirizzo": "Indirizzo", "contatto": "Contatto", "orari": "Orari"}, "de": {"indirizzo": "Adresse", "contatto": "Kontakt", "orari": "Öffnungszeiten"}, "en": {"indirizzo": "Address", "contatto": "Contact", "orari": "Opening hours"}}

def flotta_live(cx):
    k = FLOTTA_LIVE[cx.lang]
    return (f'<section class="sec fl-live" data-flotta-live data-lang="{cx.lang}" hidden><div class="wrap">{head_section(k["eyebrow"], k["titolo"])}'
            f'<div class="grid g3 fl-live-grid"></div></div></section>')

def p_carriere(cx):
    K = CARRIERE[cx.lang]; tr = [(K["menu"], cx.u("carriere"))]; R_ = '<span class="req" aria-hidden="true">*</span>'
    hero = {"eyebrow": K["eyebrow"], "titolo": K["titolo"], "testo": K["testo"], "immagine": "flotta-schierata"}
    def fld(name, label, typ="text", req=False, auto="", full=False, extra=""):
        inp = (f'<textarea id="c-{name}" name="{name}" maxlength="3000"></textarea>' if typ == "textarea"
               else f'<input id="c-{name}" name="{name}" type="{typ}"{" required" if req else ""}{f" autocomplete=\"{auto}\"" if auto else ""}{extra}>')
        return f'<div class="fld{" full" if full else ""}"><label for="c-{name}">{e(label)}{R_ if req else ""}</label>{inp}<span class="err" aria-live="polite"></span></div>'
    meta_txt = json.dumps({"requisiti": K["requisiti"], "offerta": K["offerta"], "candidati": K["candidati"], "sede": K["sede"], "contratto": K["contratto"], "ct": K["ct"], "sedi": K["sedi"],
                           "nessuna": K["nessuna"], "spontanea": K["spontanea"], "ok": K["ok"], "ko": K["ko"], "file_tipo": K["file_tipo"], "file_peso": K["file_peso"]}, ensure_ascii=False)
    form = (f'<form class="wz-card kform" id="candidatura" data-candidatura action="/api/v1/pubblico/candidatura" method="post" enctype="multipart/form-data" novalidate>'
            f'<div class="wz-body"><h2 style="font-size:1.5rem">{e(K["form_t"])}</h2><p style="margin:8px 0 20px">{e(K["form_d"])}</p><div class="fgrid">'
            f'<div class="fld full"><label for="c-posizione_id">{e(K["posizione"])}</label><select id="c-posizione_id" name="posizione_id"><option value="">{e(K["spontanea"])}</option></select></div>'
            f'{fld("nome", K["nome"], req=True, auto="name")}{fld("email", K["email"], "email", True, "email")}{fld("telefono", K["telefono"], "tel", auto="tel")}'
            f'{fld("cv", K["cv"], "file", True, extra=" accept=\".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document\"")}'
            f'{fld("messaggio", K["messaggio"], "textarea", full=True)}</div>'
            f'<div class="fld" style="margin-top:18px"><label class="consent"><input type="checkbox" name="privacy" value="1" required><span>{e(K["privacy"])} '
            f'<a href="{cx.u("privacy")}" target="_blank">{e(K["privacy_link"])}</a>{R_}</span></label><span class="err" aria-live="polite"></span></div>'
            f'<div class="hp" aria-hidden="true"><label>Sito web<input type="text" name="sito_web" tabindex="-1" autocomplete="off"></label></div>'
            f'<input type="hidden" name="lingua" value="{cx.lang}"><input type="hidden" name="token" value="">'
            f'<p class="kform-esito" role="status" aria-live="polite" hidden></p>'
            f'<button class="btn" type="submit" style="margin-top:18px">{e(K["invia"])}{ic("freccia")}</button></div></form>')
    body = (page_head(cx, hero, tr, cta=False) +
            f'<section class="sec"><div class="wrap">{head_section("", K["aperte"])}'
            f'<div class="pos-lista" data-posizioni data-lang="{cx.lang}"><p class="muto">{e(K["carica"])}</p></div>'
            f'<noscript><p>{e(K["nessuna"])}</p></noscript><script type="application/json" id="carriere-testi">{meta_txt.replace("</", "<\\/")}</script></div></section>'
            f'<section class="sec sec-alt"><div class="wrap" style="max-width:860px">{form}</div></section>')
    return layout(cx, "carriere", "lavora-con-noi/", K["seo_t"], K["seo_d"], body, og_img="flotta-schierata", jsonld=[bc_ld(cx, tr)])

def p_contatti(cx):
    c = content("contatti", cx.lang); g = cx.g; d_ = g["dati"]; tr = [(g["nav"]["contatti"], cx.u("contatti"))]
    tels = " / ".join(f'<a href="{tel_href(t)}">{e(t)}</a>' for t in d_["telefoni"])
    lat, lng = d_["lat"], d_["lng"]
    maps_embed = "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3166.8173791831723!2d14.051864576426945!3d37.46503352994113!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x1310e940da9dc307%3A0x9d060e4758913a60!2sCavaleri%20S.R.L.!5e0!3m2!1s" + cx.lang + "!2sit!4v1736930157496!5m2!1s" + cx.lang + "!2sit"
    # eigene Lagekarte Siziliens (ohne Dritte)
    x0, y0 = proj(11.9, 38.75); x1, y1 = proj(16.3, 36.35); hx, hy = proj(lng, lat)
    near = "".join(f'<path class="mp-it" d="{d}"/>' for d in MP["italia"])
    sic = (f'<svg class="mm" viewBox="{x0:.0f} {y0:.0f} {x1 - x0:.0f} {y1 - y0:.0f}" role="img" aria-label="Cavaleri S.r.l., Caltanissetta (Sicilia)" preserveAspectRatio="xMidYMid slice">'
           f'<rect x="{x0 - 50:.0f}" y="{y0 - 50:.0f}" width="{x1 - x0 + 100:.0f}" height="{y1 - y0 + 100:.0f}" fill="#d9e7f5"/>{near}<path class="mp-sic" d="{MP["sicilia"]}"/>'
           f'<g class="mp-hq"><circle cx="{hx:.1f}" cy="{hy:.1f}" r="16" fill="rgba(200,16,46,.15)" stroke="none"/><path d="M{hx:.1f} {hy - 7:.1f}l7 7-7 7-7-7z"/>'
           f'<text x="{hx:.1f}" y="{hy + 22:.1f}" text-anchor="middle">Caltanissetta</text></g></svg>')
    routes = (f'<div class="routes"><a href="https://www.google.com/maps/dir/?api=1&amp;destination={lat},{lng}" rel="noopener" target="_blank">{ic("pin")}{e(c["mappa"]["google"])}</a>'
              f'<a href="https://maps.apple.com/?daddr={lat},{lng}&amp;q=Cavaleri%20S.r.l." rel="noopener" target="_blank">{ic("pin")}{e(c["mappa"]["apple"])}</a>'
              f'<a href="https://waze.com/ul?ll={lat},{lng}&amp;navigate=yes" rel="noopener" target="_blank">{ic("pin")}{e(c["mappa"]["waze"])}</a></div>')
    hq = (f'<div class="hq" data-reveal><div class="hq-info"><p class="eyebrow">{e(cx.ui["sede"])}</p><h2 style="font-size:clamp(1.6rem,1.3rem + 1vw,2.2rem)">{e(c["sede_titolo"])}</h2>'
          f'<dl><dt>{ic("pin")}</dt><dd>{e(d_["ragione_sociale"])}<br>{e(d_["via"])} – {e(d_["zona"])}<br>{e(d_["cap"])} {e(d_["citta"])} ({e(d_["provincia"])}), {e(d_["paese"])}</dd>'
          f'<dt>{ic("tel")}</dt><dd>{tels}</dd><dt>{ic("mail")}</dt><dd><a href="mailto:{e(d_["email"])}">{e(d_["email"])}</a></dd>'
          f'<dt>{ic("orologio")}</dt><dd>{e(d_["orari"])}</dd><dt>{ic("file")}</dt><dd>{e(cx.ui["piva"])} {e(d_["piva"])}</dd></dl>'
          f'<div class="btns"><a class="btn" href="{tel_href(d_["telefoni"][0])}">{ic("tel")}{e(cx.ui["chiama"])}</a><a class="btn btn-line" href="mailto:{e(d_["email"])}">{ic("mail")}{e(cx.ui["scrivi"])}</a></div>{routes}</div>'
          f'<div class="hq-map">{sic}<div class="hq-consent"><p>{e(c["mappa"]["consenso"])}</p><button class="btn" type="button" data-maps="{e(maps_embed)}" data-title="Google Maps – Cavaleri S.r.l.">{ic("pin")}{e(c["mappa"]["bottone"])}</button></div></div></div>')
    people = ""
    for i, p in enumerate(g["contatti"]):
        pic = (f'<div class="pic">{cx.pic(p["foto"], p["nome"], "(max-width:680px) 100vw, 25vw", fit="50% 22%")}</div>' if p.get("foto") and meta(p["foto"])
               else f'<div class="pic">{ic("magazzino")}</div>')
        people += (f'<article class="card person{"" if p.get("foto") else " person-noimg"}" data-reveal="{i % 4 + 1}">{pic}<div class="person-body"><span class="chip">{e(p["reparto"])}</span>'
                   f'<h3 style="margin-top:10px">{e(p["nome"])}</h3><p>{e(p["ruolo"])}</p><div class="cnt"><a href="{tel_href(p["tel"])}">{ic("tel")}{e(p["tel"])}</a>'
                   f'<a href="mailto:{e(p["email"])}">{ic("mail")}{e(p["email"])}</a></div></div></article>')
    soc = "".join(f'<a href="{e(g["social"][k])}" rel="noopener" target="_blank">{ic(k)}{k.capitalize()}</a>' for k in ("facebook", "instagram", "youtube") if g["social"].get(k))
    # Allgemeine Kontaktanfrage -> Anfragezentrum im Business Center (Typ "contatto")
    K = CONTATTO_FORM[cx.lang]; R_ = '<span class="req" aria-hidden="true">*</span>'
    def kf(name, label, typ="text", req=False, auto="", full=False):
        inp = (f'<textarea id="k-{name}" name="{name}" maxlength="3000"{" required" if req else ""}></textarea>' if typ == "textarea"
               else f'<input id="k-{name}" name="{name}" type="{typ}"{" required" if req else ""}{f" autocomplete=\"{auto}\"" if auto else ""}>')
        return f'<div class="fld{" full" if full else ""}"><label for="k-{name}">{e(label)}{R_ if req else ""}</label>{inp}<span class="err" aria-live="polite"></span></div>'
    sedi_opt = "".join(f'<option value="{v}">{e(K["sedi"][v])}</option>' for v in ("caltanissetta", "catania", "indifferente"))
    kform = (f'<form class="wz-card kform" data-contatto action="/api/preventivo" method="post" enctype="multipart/form-data" novalidate data-ok="{e(K["ok"])}" data-ko="{e(K["ko"])}">'
             f'<div class="wz-body"><div class="fgrid">{kf("referente", K["nome"], req=True, auto="name")}{kf("ragione_sociale", K["azienda"], auto="organization")}'
             f'{kf("email", K["email"], "email", True, "email")}{kf("telefono", K["telefono"], "tel", auto="tel")}'
             f'<div class="fld full"><label for="k-sede">{e(K["sede"])}</label><select id="k-sede" name="sede">{sedi_opt}</select></div>'
             f'{kf("note", K["messaggio"], "textarea", True, full=True)}</div>'
             f'<div class="fld" style="margin-top:18px"><label class="consent"><input type="checkbox" name="privacy" value="1" required><span>{e(K["privacy"])} '
             f'<a href="{cx.u("privacy")}" target="_blank">{e(K["privacy_link"])}</a>{R_}</span></label><span class="err" aria-live="polite"></span></div>'
             f'<div class="hp" aria-hidden="true"><label>Sito web<input type="text" name="sito_web" tabindex="-1" autocomplete="off"></label></div>'
             f'<input type="hidden" name="tipo_richiesta" value="contatto"><input type="hidden" name="lingua" value="{cx.lang}"><input type="hidden" name="token" value="">'
             f'<p class="kform-esito" role="status" aria-live="polite" hidden></p>'
             f'<button class="btn" type="submit" style="margin-top:18px">{e(K["invia"])}{ic("freccia")}</button></div></form>')
    contatto_sec = (f'<section class="sec" id="scrivici"><div class="wrap split"><div data-reveal><p class="eyebrow">{e(K["eyebrow"])}</p><h2>{e(K["titolo"])}</h2>'
                    f'<p class="lead" style="margin:16px 0 18px">{e(K["testo"])}</p><p>{e(K["preventivo_nota"])} <a href="{cx.u("preventivo")}">{e(K["preventivo_link"])}</a></p></div>'
                    f'<div data-reveal="2">{kform}</div></div></section>')
    body = (page_head(cx, c["hero"], tr) +
            f'<section class="sec"><div class="wrap">{hq}</div></section>'
            + sedi_strip(cx, c) +
            f'<section class="sec sec-alt"><div class="wrap">{head_section("", c["reparti_titolo"])}<div class="grid g4">{people}</div></div></section>'
            + contatto_sec +
            f'<section class="sec sec-alt"><div class="wrap split"><div data-reveal><h2>{e(c["form"]["titolo"])}</h2><p class="lead" style="margin:16px 0 24px">{e(c["form"]["testo"])}</p>'
            f'<a class="btn btn-quote" href="{cx.u("preventivo")}">{e(c["form"]["bottone"])}{ic("freccia")}</a></div>'
            f'<div data-reveal="2"><h2 style="font-size:1.5rem;margin-bottom:16px">{e(c["social_titolo"])}</h2><div class="soc">{soc}</div></div></div></section>')
    return layout(cx, "contatti", "contatti/", c["seo"]["titolo"], c["seo"]["descrizione"], body, og_img="contatti-flotta", jsonld=[bc_ld(cx, tr)])

def p_preventivo(cx):
    pv = content("preventivo", cx.lang); g = cx.g; tr = [(g["cta_preventivo"], cx.u("preventivo"))]
    f, b = pv["campi"], pv["bottoni"]; tr_ = content("trasporti", cx.lang); ed = content("edilizia", cx.lang)
    R_ = '<span class="req" aria-hidden="true">*</span>'
    def fld(name, label, typ="text", req=False, ph="", full=False, extra="", auto=""):
        a = f' autocomplete="{auto}"' if auto else ""
        r = " required" if req else ""
        if typ == "textarea": inp = f'<textarea id="f-{name}" name="{name}" placeholder="{e(ph)}"{r} maxlength="3000"></textarea>'
        else: inp = f'<input id="f-{name}" name="{name}" type="{typ}" placeholder="{e(ph)}"{r}{a}{extra}>'
        return f'<div class="fld{" full" if full else ""}"><label for="f-{name}">{e(label)}{R_ if req else ""}</label>{inp}<span class="err" aria-live="polite"></span></div>'
    def choice(name, label, opts, req=False, lg=False, typ="radio", need=False):
        o = "".join(f'<label><input type="{typ}" name="{name}" value="{v}"{" required" if req and typ == "radio" and i == 0 else ""}{" checked" if c else ""}><span class="dotc"></span>{ic(icn) if icn else ""}{e(t)}</label>'
                    for i, (v, t, icn, c) in enumerate(opts))
        return (f'<div class="fld full" data-group{" data-need-one" if need else ""} role="{"radiogroup" if typ == "radio" else "group"}" aria-labelledby="l-{name}"><span class="lbl" id="l-{name}">{e(label)}{R_ if req or need else ""}</span>'
                f'<div class="choice{" choice-lg" if lg else ""}">{o}</div><span class="err" aria-live="polite"></span></div>')
    servizi = "".join(f'<option value="{s["id"]}">{e(s["titolo"])}</option>' for s in tr_["servizi"])
    prodotti = [(p["id"], p["titolo"], None, False) for p in ed["prodotti"]]
    steps_nav = "".join(f'<li{" class=is-on" if i == 0 else ""}><b>{i + 1}</b><span>{e(s)}</span></li>' for i, s in enumerate(pv["passi"]))
    s1 = (f'<fieldset data-step class="is-on"><legend>{e(pv["passi"][0])}</legend><p class="hint">{e(pv["obbligatori"])}</p><div class="fgrid">'
          + choice("tipo_richiesta", f["tipo_richiesta"], [("trasporto", f["tipo_trasporto"], "camion", True), ("logistica", f["tipo_logistica"], "magazzino", False),
                                                         ("edilizia", f["tipo_edilizia"], "mattoni", False)], req=True, lg=True)
          + f'<div class="full" data-if="tipo=trasporto|logistica">' + choice("sede", f["sede"], [(s_["id"], s_["citta"], "pin", False) for s_ in g["sedi"]] + [("indifferente", f["sede_indifferente"], None, True)]) + "</div>"
          + f'<div class="fld full" data-if="tipo=logistica"><label for="f-servizio_log">{e(f["servizio_log"])}</label><select id="f-servizio_log" name="servizio_log"><option value="">{e(f["log_altro"])}</option>'
          + "".join(f'<option value="{k}">{e(f["log_" + k])}</option>' for k in ("deposito", "movimentazione", "distribuzione", "combinato")) + "</select></div>"
          + f'<div class="fld full" data-if="tipo=trasporto"><label for="f-servizio">{e(f["servizio"])}</label><select id="f-servizio" name="servizio"><option value="">{e(f["servizio_altro"])}</option>{servizi}</select></div>'
          + f'<div class="full" data-if="tipo=trasporto"><div class="fgrid">'
          + fld("partenza", f["partenza"], req=True, ph=f["partenza_ph"]) + fld("destinazione", f["destinazione"], req=True, ph=f["destinazione_ph"])
          + fld("data_ritiro", f["data"], "date") + "</div></div>"
          + f'<div class="full" data-if="tipo=trasporto">' + choice("carico", f["carico"], [("completo", f["carico_completo"], None, False), ("groupage", f["carico_groupage"], None, False), ("nonso", f["carico_nonso"], None, True)]) + "</div>"
          + f'<div class="full" data-if="tipo=edilizia">' + choice("prodotti", f["prodotti"], prodotti, typ="checkbox", need=True) + "</div>"
          + "</div></fieldset>")
    s2 = (f'<fieldset data-step><legend>{e(pv["passi"][1])}</legend><p class="hint">{e(pv["obbligatori"])}</p><div class="fgrid">'
          + choice("cliente", f["cliente"], [("privato", f["privato"], None, False), ("azienda", f["azienda"], None, True)], req=True)
          + f'<div class="full" data-if="cliente=azienda"><div class="fgrid">{fld("ragione_sociale", f["ragione_sociale"], req=True, auto="organization", full=True)}</div></div>'
          + fld("referente", f["referente"], req=True, auto="name") + fld("citta", f["citta"], auto="address-level2")
          + fld("telefono", f["telefono"], "tel", req=True, auto="tel") + fld("email", f["email"], "email", req=True, auto="email")
          + "</div></fieldset>")
    s3 = (f'<fieldset data-step><legend>{e(pv["passi"][2])}</legend><p class="hint">{e(pv["obbligatori"])}</p><div class="fgrid">'
          + f'<div class="full" data-if="tipo=trasporto"><div class="fgrid">'
          + fld("merce", f["merce"], req=True, ph=f["merce_ph"], full=True)
          + fld("peso", f["peso"], "number", extra=' min="0" step="1" inputmode="numeric"') + fld("pallet", f["pallet"], "number", extra=' min="0" step="1" inputmode="numeric"')
          + fld("misure", f["misure"], ph=f["misure_ph"], full=True) + "</div></div>"
          + f'<div class="full" data-if="tipo=logistica"><div class="fgrid">' + fld("merce_log", f["merce_log"], req=True, ph=f["merce_ph"], full=True)
          + fld("quantita_log", f["quantita_log"], ph=f["quantita_log_ph"], full=True) + fld("periodo", f["periodo"], ph=f["periodo_ph"])
          + fld("data_inizio", f["data_inizio"], "date") + "</div></div>"
          + f'<div class="full" data-if="tipo=edilizia"><div class="fgrid">' + fld("quantita", f["quantita"], ph=f["quantita_ph"], full=True)
          + choice("consegna", f["consegna"], [("si", f["consegna_si"], "camion", True), ("no", f["consegna_no"], "magazzino", False)])
          + f'<div class="full" data-if="consegna=si"><div class="fgrid">{fld("luogo_consegna", f["luogo_consegna"], req=True, full=True)}</div></div></div></div>'
          + fld("note", f["note"], "textarea", ph=f["note_ph"], full=True)
          + f'<div class="fld full"><span class="lbl">{e(f["allegati"])}</span><label class="drop">{ic("upload")}<span>{e(f["allegati"])}<small>{e(f["allegati_aiuto"])}</small></span>'
            f'<input type="file" name="allegati" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/*"></label><ul class="files"></ul><span class="err" aria-live="polite"></span></div>'
          + "</div></fieldset>")
    s4 = (f'<fieldset data-step><legend>{e(pv["riepilogo"]["titolo"])}</legend><p class="hint">{e(pv["riepilogo"]["testo"])}</p><div class="sum" data-summary></div>'
          f'<div class="fld" style="margin-top:22px"><label class="consent"><input type="checkbox" name="privacy" value="1" required><span>{e(f["privacy"])} '
          f'<a href="{cx.u("privacy")}" target="_blank">{e(f["privacy_link"])}</a>{R_}</span></label><span class="err" aria-live="polite"></span></div></fieldset>')
    hp = '<div class="hp" aria-hidden="true"><label>Sito web<input type="text" name="sito_web" tabindex="-1" autocomplete="off"></label></div>'
    form = (f'<form class="wz-card" data-wizard action="/api/preventivo" method="post" enctype="multipart/form-data" novalidate><ol class="wz-steps">{steps_nav}</ol>'
            f'<div class="wz-body"><p class="wz-alert" role="alert"></p>{s1}{s2}{s3}{s4}{hp}'
            f'<input type="hidden" name="lingua" value="{cx.lang}"><input type="hidden" name="token" value=""></div>'
            f'<div class="wz-foot"><button class="btn btn-line" type="button" data-back hidden>{ic("chev-l")}{e(b["indietro"])}</button><span></span>'
            f'<button class="btn" type="button" data-next>{e(b["avanti"])}{ic("chev-r")}</button><button class="btn btn-quote" type="submit" data-send hidden>{e(b["invia"])}{ic("freccia")}</button></div></form>')
    sc = pv["successo"]
    done = (f'<div class="wz-card wz-done" data-done hidden><span class="ic-box">{ic("check")}</span><h2 tabindex="-1">{e(sc["titolo"])}</h2><p class="lead" style="margin:12px auto 0">{e(sc["testo"])}</p>'
            f'<p style="margin-top:18px">{e(sc["riferimento"])}:<br><span class="rif"></span></p><p class="note" data-mail hidden>{e(sc["conferma_email"])}</p>'
            f'<p class="note" data-vorschau hidden>{e(sc["vorschau"])}</p><button class="btn btn-line" type="button" data-reset>{e(b["nuova"])}</button></div>')
    d_ = g["dati"]
    aside = (f'<aside class="wz-aside"><div class="aside-box"><h3>{e(pv["aside"]["titolo"])}</h3><p>{e(pv["aside"]["testo"])}</p><ul class="mini">'
             + "".join(f'<li><a href="{tel_href(t)}">{ic("tel")}{e(t)}</a></li>' for t in d_["telefoni"])
             + f'<li><a href="mailto:{e(d_["email"])}">{ic("mail")}{e(d_["email"])}</a></li></ul></div>'
             f'<div class="pic r43">{cx.pic("flotta-scania", "", "320px")}</div></aside>')
    body = page_head(cx, pv["hero"], tr, image=False, cta=False) + f'<section class="sec" style="padding-top:clamp(36px,4vw,56px)"><div class="wrap wz"><div>{form}{done}</div>{aside}</div></section>'
    return layout(cx, "preventivo", "preventivo/", pv["seo"]["titolo"], pv["seo"]["descrizione"], body, og_img="flotta-scania", jsonld=[bc_ld(cx, tr)])

def p_legale(cx, which):
    l = content("legale", cx.lang)[which]; g = cx.g; slug = "privacy-policy/" if which == "privacy" else "note-legali/"
    tr = [(l["titolo"], cx.u(which))]
    sez = "".join(f'<h2>{e(t)}</h2><p>{e(x)}</p>' for t, x in l["sezioni"])
    body = page_head(cx, {"titolo": l["titolo"], "testo": l.get("aggiornata", "")}, tr, image=False, cta=False) + f'<section class="sec" style="padding-top:24px"><div class="wrap"><div class="legal">{sez}</div></div></section>'
    return layout(cx, which, slug, f'{l["titolo"]} | Cavaleri S.r.l.', l["seo"], body)

def p_404(cx):
    er = cx.g["errore404"]
    body = (f'<section class="sec"><div class="wrap" style="text-align:center;max-width:760px"><p class="eyebrow" style="justify-content:center">404</p><h1>{e(er["titolo"])}</h1>'
            f'<p class="lead" style="margin:18px auto 28px">{e(er["testo"])}</p><a class="btn" href="{cx.u()}">{e(er["bottone"])}</a></div></section>')
    return layout(cx, "404", "", er["titolo"] + " | Cavaleri S.r.l.", er["testo"], body)

# ---------------------------------------------------------------- Ausgabe
ASSETS = {}
def minify_css(s):
    try:
        import rcssmin; return rcssmin.cssmin(s)
    except ImportError:
        s = re.sub(r"/\*.*?\*/", "", s, flags=re.S); return re.sub(r"\s+", " ", s)
def minify_js(s):
    try:
        import rjsmin; return rjsmin.jsmin(s)
    except ImportError:
        return s

def write(rel, text):
    p = os.path.join(D, rel.lstrip("/"))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w", encoding="utf-8").write(text)

def main():
    if os.path.exists(D):   # Inhalt leeren; unter Windows können Dateien gesperrt sein (laufende Vorschau, OneDrive)
        def weg(fn, path, exc):
            try: os.chmod(path, 0o666); fn(path)
            except OSError: pass
        for x in os.listdir(D):
            p_ = os.path.join(D, x)
            if os.path.isdir(p_): shutil.rmtree(p_, onerror=weg)
            else:
                try: os.remove(p_)
                except OSError: pass
    os.makedirs(D, exist_ok=True)
    # Vorschau-Deploy (Zweig „anteprima“): Business Center und Angebotsannahme gibt es nur auf der Hauptadresse.
    if os.environ.get("CONTEXT") in ("branch-deploy", "deploy-preview") and os.environ.get("URL"):
        haupt = os.environ["URL"].rstrip("/")
        open(os.path.join(D, "_redirects"), "w", encoding="utf-8").write(
            f"/gestione/*  {haupt}/gestione/:splat  302!\n/gestione  {haupt}/gestione/  302!\n/offerta/*  {haupt}/offerta/:splat  302!\n")
    # Schrift, CSS, JS mit Prüfsumme
    fonts = {}
    for sub in ("latin", "latin-ext"):
        src = os.path.join(S, "fonts", f"archivo-{sub}.woff2")
        fonts[sub] = (publish(src, f"fonts/archivo-{sub}.woff2"), open(src.replace(".woff2", ".range")).read().strip())
    ASSETS["font_latin"] = fonts["latin"][0]
    ASSETS["font_display"] = publish(os.path.join(S, "fonts", "montserrat-800-italic-latin.woff2"), "fonts/montserrat-800-italic-latin.woff2")   # nur Titel der Startseite (OFL)
    css = open(os.path.join(SRC, "css", "site.css"), encoding="utf-8").read()
    css = (css.replace("__FONT_LATIN__", fonts["latin"][0]).replace("__FONT_LATINEXT__", fonts["latin-ext"][0])
              .replace("__RANGE_LATIN__", fonts["latin"][1]).replace("__RANGE_LATINEXT__", fonts["latin-ext"][1]).replace("__FONT_DISPLAY__", ASSETS["font_display"]))
    css += ".ph-missing{display:block;width:100%;height:100%;min-height:120px;background:repeating-linear-gradient(45deg,#eef2f6 0 12px,#e6ebf1 12px 24px)}"
    tmp = os.path.join(D, "_tmp"); os.makedirs(tmp, exist_ok=True)
    open(os.path.join(tmp, "site.css"), "w", encoding="utf-8").write(minify_css(css))
    open(os.path.join(tmp, "site.js"), "w", encoding="utf-8").write(minify_js(open(os.path.join(SRC, "js", "site.js"), encoding="utf-8").read()))
    ASSETS["css"] = publish(os.path.join(tmp, "site.css"), "css/site.css")
    ASSETS["js"] = publish(os.path.join(tmp, "site.js"), "js/site.js")
    # feste Dateien
    for f in ("favicon.ico", "favicon-32.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "cavaleri-srl-catalogo.pdf"):
        if os.path.exists(os.path.join(S, f)): shutil.copyfile(os.path.join(S, f), os.path.join(D, f))
    # Decap CMS ist abgeschaltet (/admin/ leitet zum Business Center um). admin/config.yml bleibt die Feldbeschreibung
    # der Inhalte und wird als src/gestione/schema.json für den Inhaltseditor bereitgestellt.
    try:
        import yaml
        cfg = yaml.safe_load(open(os.path.join(R, "admin", "config.yml"), encoding="utf-8"))
        schema = {"collections": cfg["collections"]}
        open(os.path.join(SRC, "gestione", "schema.json"), "w", encoding="utf-8").write(json.dumps(schema, ensure_ascii=False, indent=1))
    except ImportError:
        print("Hinweis: PyYAML fehlt – vorhandenes src/gestione/schema.json wird verwendet")
    # Handbuch für Cavaleri als Seite im Business Center (aus docs/MANUALE-BUSINESS-CENTER.md)
    man_p = os.path.join(R, "docs", "MANUALE-BUSINESS-CENTER.md")
    if os.path.exists(man_p):
        def inline(x):
            x = e(x); x = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", x); x = re.sub(r"\*(.+?)\*", r"<em>\1</em>", x)
            return re.sub(r"`([^`]+)`", r"<code>\1</code>", x)
        righe, html_, lista = open(man_p, encoding="utf-8").read().splitlines(), [], None
        for r_ in righe + [""]:
            m_ = re.match(r"^(#{1,3}) (.*)", r_); li = re.match(r"^\s*(?:[-*]|\d+\.) (.*)", r_)
            if lista and not li: html_.append(f"</{lista}>"); lista = None
            if m_: html_.append(f"<h{len(m_.group(1))}>{inline(m_.group(2))}</h{len(m_.group(1))}>")
            elif li:
                tag = "ol" if re.match(r"^\s*\d+\.", r_) else "ul"
                if not lista: html_.append(f"<{tag}>"); lista = tag
                html_.append(f"<li>{inline(li.group(1))}</li>")
            elif r_.strip() == "---": html_.append("<hr>")
            elif r_.strip(): html_.append(f"<p>{inline(r_)}</p>")
        os.makedirs(os.path.join(D, "gestione"), exist_ok=True)
        open(os.path.join(D, "gestione", "manuale.html"), "w", encoding="utf-8").write(
            '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
            '<title>Manuale – Cavaleri Business Center</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#22324b;max-width:860px;margin:40px auto;padding:0 20px}'
            'h1,h2,h3{color:#0e1e36}h2{margin-top:2em;padding-top:1em;border-top:1px solid #dfe5ec}code{background:#f3f6f9;padding:1px 5px;border-radius:4px}hr{display:none}'
            '@media print{h2{break-before:auto}}</style></head><body>' + "".join(html_) + "</body></html>")
    # Bildwähler des Inhaltseditors: alle Bilder der Website mit kleinster Vorschau
    libreria = []
    for nome_ in sorted(MAN):
        if nome_.startswith("_"): continue
        mm = meta(nome_)
        if mm: libreria.append({"nome": nome_, "w": mm["w"], "h": mm["h"], "herkunft": mm.get("herkunft", "foto"), "url": img_url(nome_, min(mm["breiten"]), ".jpg")})
    os.makedirs(os.path.join(D, "gestione"), exist_ok=True)
    open(os.path.join(D, "gestione", "libreria.json"), "w", encoding="utf-8").write(json.dumps(libreria, ensure_ascii=False))
    # Business Center (/gestione/) und öffentliche Angebotsseite (/offerta/): statische Dateien, Schrift und Version einsetzen
    versione = hashlib.sha256(b"".join(open(os.path.join(dp, f), "rb").read() for sub in ("gestione", "offerta")
                                          for dp, _, fs in sorted(os.walk(os.path.join(SRC, sub))) for f in sorted(fs))).hexdigest()[:10]
    for sub in ("gestione", "offerta"):
        if not os.path.isdir(os.path.join(SRC, sub)): continue
        for dp, _, fs in os.walk(os.path.join(SRC, sub)):
            for f_ in fs:
                src_f = os.path.join(dp, f_); dst_f = os.path.join(D, os.path.relpath(src_f, SRC)); os.makedirs(os.path.dirname(dst_f), exist_ok=True)
                if f_.endswith((".css", ".html")):
                    txt = open(src_f, encoding="utf-8").read()
                    txt = (txt.replace("__FONT_LATIN__", fonts["latin"][0]).replace("__FONT_LATINEXT__", fonts["latin-ext"][0])
                              .replace("__RANGE_LATIN__", fonts["latin"][1]).replace("__RANGE_LATINEXT__", fonts["latin-ext"][1]).replace("__VERSIONE__", versione))
                    open(dst_f, "w", encoding="utf-8").write(minify_css(txt) if f_.endswith(".css") else txt)
                else:
                    shutil.copyfile(src_f, dst_f)
    if os.path.isdir(os.path.join(S, "uploads")):
        for root_, _, fs in os.walk(os.path.join(S, "uploads")):
            for f_ in fs:
                if not f_.lower().endswith((".jpg", ".jpeg", ".png", ".webp", ".gif")):
                    rel = os.path.relpath(os.path.join(root_, f_), S); os.makedirs(os.path.dirname(os.path.join(D, rel)), exist_ok=True)
                    shutil.copyfile(os.path.join(root_, f_), os.path.join(D, rel))
    urls = []
    for lang in LANGS:
        cx = Ctx(lang); p = PRE[lang]
        pages = [("", p_home(cx)), ("azienda/", p_azienda(cx)), ("trasporti/", p_trasporti(cx)), ("magazzini-logistica/", p_magazzini(cx)), ("flotta/", p_flotta(cx)),
                 ("collegamenti-marittimi/", p_marittimo(cx)), ("ingrosso-edilizia/", p_edilizia(cx)), ("partner/", p_partner(cx)),
                 ("gallery/", p_gallery(cx)), ("contatti/", p_contatti(cx)), ("preventivo/", p_preventivo(cx)),
                 ("privacy-policy/", p_legale(cx, "privacy")), ("note-legali/", p_legale(cx, "note")), ("lavora-con-noi/", p_carriere(cx))]
        if notizie_pubblicate(lang):
            pages.append(("notizie/", p_notizie(cx)))
            pages += [(f'notizie/{a["slug"]}/', p_articolo(cx, a)) for a in notizie_pubblicate(lang)]
        pages += [(f'{pg["slug"]}/', p_pagina(cx, pg)) for pg in pagine_pubblicate(lang)]
        pages += [(f'trasporti/{s["id"]}/', p_servizio(cx, s)) for s in content("trasporti", lang)["servizi"]]
        for slug, htm in pages:
            write(f"{p}/{slug}index.html", htm)
            if lang == "it": urls.append(slug)
        write(f"{p}/404.html" if p else "/404.html", p_404(cx))
    # Sitemap mit Sprachfassungen
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for slug in urls:
        for lang in LANGS:
            sm.append(f"<url><loc>{SITE}{PRE[lang]}/{slug}</loc><lastmod>{OGGI}</lastmod>" + "".join(
                f'<xhtml:link rel="alternate" hreflang="{l}" href="{SITE}{PRE[l]}/{slug}"/>' for l in LANGS) +
                f'<xhtml:link rel="alternate" hreflang="x-default" href="{SITE}/{slug}"/></url>')
    sm.append("</urlset>")
    write("/sitemap.xml", "\n".join(sm))
    write("/robots.txt", ("User-agent: *\nAllow: /\nDisallow: /admin/\n" if INDEX else "User-agent: *\nDisallow: /\n") + f"\nSitemap: {SITE}/sitemap.xml\n")
    write("/site.webmanifest", json.dumps({"name": "Cavaleri S.r.l.", "short_name": "Cavaleri", "start_url": "/", "display": "browser",
                                            "background_color": "#ffffff", "theme_color": "#0b428c",
                                            "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"}]}))
    # verstecktes Formular, damit Netlify Forms das Formular beim Veröffentlichen erkennt
    felder = ["tipo_richiesta", "sede", "cliente", "ragione_sociale", "referente", "telefono", "email", "citta", "servizio", "servizio_log", "partenza", "destinazione",
              "data_ritiro", "carico", "merce", "merce_log", "peso", "misure", "pallet", "quantita_log", "periodo", "data_inizio", "prodotti", "quantita", "consegna", "luogo_consegna", "note",
              "lingua", "riferimento", "riepilogo"]
    write("/__forms.html", '<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Forms</title></head><body>'
          '<form name="preventivo" data-netlify="true" netlify-honeypot="sito_web" hidden><input name="sito_web">'
          + "".join(f'<input name="{f}">' for f in felder) + "".join(f'<input type="file" name="allegato{i}">' for i in (1, 2, 3)) + "</form></body></html>")
    shutil.rmtree(tmp, ignore_errors=True)
    n = sum(1 for _, _, fs in os.walk(D) for f in fs if f.endswith(".html"))
    print(f"Fertig: {n} HTML-Seiten, {len(HASHES)} Dateien mit Prüfsumme, Indexierung {'an' if INDEX else 'aus'} – {SITE}")

if __name__ == "__main__":
    main()
