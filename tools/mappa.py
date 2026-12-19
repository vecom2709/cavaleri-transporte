#!/usr/bin/env python3
"""Erzeugt src/mappa.json: Küstenlinien Italiens und der Nachbarländer als SVG-Pfade
(Natural Earth 1:10m, gemeinfrei), vereinfacht und auf den Kartenausschnitt beschnitten.
Einmalig ausführen:  python3 tools/mappa.py <ne_10m_admin_0_countries.geojson>
Die Projektion steht auch in build.py (PROJ), damit Häfen und Routen deckungsgleich sind."""
import json, math, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LON0, LAT1, LON1, LAT0 = 6.2, 47.2, 19.8, 35.75
K = math.cos(math.radians(41.5)); S = 100.0
def proj(lon, lat): return ((lon - LON0) * K * S, (LAT1 - lat) * S)
W, H = proj(LON1, LAT0)

def dp(pts, tol):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0] - a[0], b[1] - a[1]; n = math.hypot(dx, dy) or 1e-9
    i, dmax = 0, -1
    for k in range(1, len(pts) - 1):
        d = abs(dy * pts[k][0] - dx * pts[k][1] + b[0] * a[1] - b[1] * a[0]) / n
        if d > dmax: i, dmax = k, d
    if dmax <= tol: return [a, b]
    return dp(pts[:i + 1], tol)[:-1] + dp(pts[i:], tol)

def clip(poly, x0, y0, x1, y1):
    def cut(p, inside, inter):
        out = []
        for i in range(len(p)):
            c, pr = p[i], p[i - 1]
            if inside(c):
                if not inside(pr): out.append(inter(pr, c))
                out.append(c)
            elif inside(pr): out.append(inter(pr, c))
        return out
    def ix(x): return lambda a, b: (x, a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) or 1e-9))
    def iy(y): return lambda a, b: (a[0] + (b[0] - a[0]) * (y - a[1]) / ((b[1] - a[1]) or 1e-9), y)
    for ins, inter in ((lambda p: p[0] >= x0, ix(x0)), (lambda p: p[0] <= x1, ix(x1)),
                       (lambda p: p[1] >= y0, iy(y0)), (lambda p: p[1] <= y1, iy(y1))):
        poly = cut(poly, ins, inter)
        if not poly: return []
    return poly

def area(p): return abs(sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p)))) / 2

def main(src):
    feats = json.load(open(src, encoding="utf-8"))
    if isinstance(feats, dict): feats = [{"a3": f["properties"]["ADM0_A3"], "geom": f["geometry"]} for f in feats["features"]]
    out = {"w": round(W, 1), "h": round(H, 1), "laender": [], "italia": [], "sicilia": ""}
    m = 12
    for f in feats:
        g = f["geom"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        d = []
        for poly in polys:
            ring = [proj(*pt[:2]) for pt in poly[0]]
            if max(x for x, _ in ring) < -m or min(x for x, _ in ring) > W + m or max(y for _, y in ring) < -m or min(y for _, y in ring) > H + m:
                continue
            ring = clip(ring, -m, -m, W + m, H + m)
            if len(ring) < 3 or area(ring) < 22: continue
            far = max(range(len(ring)), key=lambda k: (ring[k][0] - ring[0][0]) ** 2 + (ring[k][1] - ring[0][1]) ** 2)
            ring = dp(ring[:far + 1], 0.7)[:-1] + dp(ring[far:] + [ring[0]], 0.7)
            if len(ring) < 4: continue
            s = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in ring[:-1]) + "Z"
            cx = sum(x for x, _ in ring) / len(ring); cy = sum(y for _, y in ring) / len(ring)
            lon = cx / (K * S) + LON0; lat = LAT1 - cy / S
            if f["a3"] == "ITA" and 36.5 < lat < 38.4 and 12.3 < lon < 15.7 and area(ring) > 5000:
                out["sicilia"] = s
            elif f["a3"] in ("ITA", "SMR", "VAT"): d.append(s)
            else: d.append(s)
        if not d: continue
        (out["italia"] if f["a3"] in ("ITA", "SMR", "VAT") else out["laender"]).append("".join(d))
    json.dump(out, open(os.path.join(R, "src", "mappa.json"), "w"), separators=(",", ":"))
    print("mappa.json", os.path.getsize(os.path.join(R, "src", "mappa.json")) // 1024, "KB", out["w"], out["h"], "Sizilien:", bool(out["sicilia"]))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, "media", "karte", "laender.json"))
