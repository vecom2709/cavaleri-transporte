#!/usr/bin/env python3
"""Aufbereitung der Originalfotos des neuen Lagers Catania.
Nur fotografische Korrekturen: Kennzeichen unkenntlich, Senkrechte teilweise aufgerichtet
(mit Seitenverhältnis-Ausgleich, damit Logos nicht verzerren), Weißabgleich, Licht, Kontrast,
leichte Entrauschung und Schärfe. Keine Bildinhalte hinzugefügt oder entfernt."""
import sys
import cv2
import numpy as np

def fluchtpunkt(img, xmin=0, xmax=None):
    """Senkrechte Kanten finden und ihren gemeinsamen Fluchtpunkt (oberhalb) schätzen."""
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    kanten = cv2.Canny(g, 50, 150)
    L = cv2.HoughLinesP(kanten, 1, np.pi / 720, 100, minLineLength=120, maxLineGap=8).reshape(-1, 4)
    A, b = [], []
    for x1, y1, x2, y2 in L:
        dx, dy = x2 - x1, y2 - y1
        a = np.degrees(np.arctan2(dx, dy)); a = (a + 90) % 180 - 90
        if abs(a) > 12 or min(y1, y2) < 250 and abs(a) > 9:  # Dachbalken u. ä. auslassen
            continue
        mx = (x1 + x2) / 2
        if mx < xmin or (xmax and mx > xmax): continue
        n = np.array([dy, -dx], float); n /= np.linalg.norm(n)   # Normale der Linie
        A.append(n); b.append(n @ np.array([x1, y1], float))
    A, b = np.array(A), np.array(b)
    p, *_ = np.linalg.lstsq(A, b, rcond=None)
    return p  # (x0, yv)

def aufrichten(img, staerke, oben_weg):
    """Senkrechte zu `staerke` (0..1) aufrichten; Höhe so strecken, dass Proportionen
    in Bildmitte erhalten bleiben; danach auf 4:3 zuschneiden (`oben_weg`: Anteil oben)."""
    h, w = img.shape[:2]
    x0, yv = fluchtpunkt(img)
    f = (0 - yv) / (h - yv)                      # Breite oben relativ zu unten entlang der Fluchtlinien
    xl = x0 + (0 - x0) * f; xr = x0 + (w - x0) * f
    xl, xr = xl * staerke, w - (w - xr) * staerke
    src = np.float32([[xl, 0], [xr, 0], [w, h], [0, h]])
    # Horizontale Streckung in Bildmitte -> gleiche Streckung senkrecht
    breite_mitte = (xr - xl) + (w - (xr - xl)) * 0.5
    s = w / breite_mitte
    H2 = int(round(h * s))
    dst = np.float32([[0, 0], [w, 0], [w, H2], [0, H2]])
    M = cv2.getPerspectiveTransform(src, dst)
    out = cv2.warpPerspective(img, M, (w, H2), flags=cv2.INTER_LANCZOS4, borderMode=cv2.BORDER_REFLECT)
    weg = H2 - h; o = int(round(weg * oben_weg))
    print(f"  Fluchtpunkt x={x0:.0f} y={yv:.0f}, Stärke {staerke}, Höhenausgleich x{s:.3f}")
    return out[o:o + h]

def kennzeichen_weg(img, boxen):
    out = img.copy()
    for x0, y0, x1, y1 in boxen:
        x0 -= 4; y0 -= 4; x1 += 4; y1 += 4
        roi = out[y0:y1, x0:x1]
        klein = cv2.resize(roi, (max(2, (x1 - x0) // 9), 2), interpolation=cv2.INTER_AREA)
        weich = cv2.GaussianBlur(cv2.resize(klein, (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR), (0, 0), 2.5)
        maske = np.zeros(roi.shape[:2], np.float32); cv2.rectangle(maske, (2, 2), (x1 - x0 - 3, y1 - y0 - 3), 1, -1)
        maske = cv2.GaussianBlur(maske, (0, 0), 1.5)[..., None]
        out[y0:y1, x0:x1] = (weich * maske + roi * (1 - maske)).astype(np.uint8)
    return out

def weissabgleich(img, box, anteil):
    """Neutrale Referenzfläche (Wand) auf Grau ziehen, nur zu `anteil`."""
    x0, y0, x1, y1 = box
    ref = img[y0:y1, x0:x1].reshape(-1, 3).astype(np.float32).mean(0)
    ziel = ref.mean(); gain = 1 + (ziel / ref - 1) * anteil
    return np.clip(img.astype(np.float32) * gain, 0, 255).astype(np.uint8), gain

def ton(img, gamma, clahe, tiefen, kontrast, vibrance, schwarz=.4, weiss=99.6, weiss_ziel=250):
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0]
    lo, hi = np.percentile(L, [schwarz, weiss])
    L = np.clip((L - lo) / (hi - lo) * (weiss_ziel / 255), 0, 1)      # Tonwertumfang
    L = L ** gamma                                                     # Belichtung Mitteltöne
    if tiefen: L = L + tiefen * L * (1 - L) ** 3                       # Schatten sanft öffnen
    if kontrast != 1:                                                  # weiche S-Kurve um 0.5
        s = 1 / (1 + np.exp(-kontrast * 4 * (L - .5))); s0, s1 = 1 / (1 + np.exp(kontrast * 2)), 1 / (1 + np.exp(-kontrast * 2))
        L = L * .5 + ((s - s0) / (s1 - s0)) * .5
    L8 = np.clip(L * 255, 0, 255).astype(np.uint8)
    if clahe:
        c = cv2.createCLAHE(clipLimit=clahe, tileGridSize=(6, 6)).apply(L8)
        L8 = cv2.addWeighted(L8, .72, c, .28, 0)
    lab[..., 0] = L8
    a, b = lab[..., 1] - 128, lab[..., 2] - 128
    sat = np.sqrt(a * a + b * b); k = 1 + vibrance * np.clip(1 - sat / 40, 0, 1)
    lab[..., 1] = np.clip(128 + a * k, 0, 255); lab[..., 2] = np.clip(128 + b * k, 0, 255)
    return cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2BGR)

def schaerfe(img, radius, menge):
    weich = cv2.GaussianBlur(img, (0, 0), radius)
    return cv2.addWeighted(img, 1 + menge, weich, -menge, 0)

def aussen(src, ziel):
    img = cv2.imread(src)
    img = kennzeichen_weg(img, [(778, 914, 831, 930), (1119, 889, 1159, 902), (1319, 900, 1350, 913), (1556, 904, 1581, 914)])
    img = cv2.fastNlMeansDenoisingColored(img, None, 1.5, 1.5, 5, 15)
    img = aufrichten(img, staerke=.6, oben_weg=1.0)
    img = ton(img, gamma=.95, clahe=0, tiefen=.12, kontrast=1.18, vibrance=.14, schwarz=.3, weiss=99.8, weiss_ziel=252)
    img = schaerfe(img, 1.0, .45)
    cv2.imwrite(ziel, img, [cv2.IMWRITE_JPEG_QUALITY, 95])

def innen(src, ziel):
    img = cv2.imread(src)
    img = cv2.fastNlMeansDenoisingColored(img, None, 5, 5, 7, 21)
    img = aufrichten(img, staerke=.6, oben_weg=.5)
    img, g = weissabgleich(img, (485, 730, 560, 950), .7)     # graue Bürowand
    img = ton(img, gamma=.86, clahe=1.4, tiefen=.45, kontrast=1.15, vibrance=.10, schwarz=.3, weiss=99.7, weiss_ziel=248)
    img = schaerfe(img, 1.1, .5)
    cv2.imwrite(ziel, img, [cv2.IMWRITE_JPEG_QUALITY, 95])

if __name__ == "__main__":
    aussen("1000119856.jpg", "catania-esterno.jpg")
    innen("1000119857.jpg", "catania-interno.jpg")
    for a, b, n in (("1000119856.jpg", "catania-esterno.jpg", "vergleich-aussen.jpg"), ("1000119857.jpg", "catania-interno.jpg", "vergleich-innen.jpg")):
        x, y = cv2.imread(a), cv2.imread(b)
        v = np.hstack([cv2.resize(x, (800, 600)), np.full((600, 8, 3), 255, np.uint8), cv2.resize(y, (800, 600))])
        cv2.imwrite(n, v, [cv2.IMWRITE_JPEG_QUALITY, 85])
