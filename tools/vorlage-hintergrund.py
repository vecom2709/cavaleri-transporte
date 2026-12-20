# Hintergrundbild für den Aufmacher aus der Vorlage von Uwe (WhatsApp-Bild 20.12.2026): Schrift, Karte und Leiste herausgerechnet.
# Aufruf: python tools/vorlage-hintergrund.py  (liest media/originali/vorlage/vorlage-whatsapp.jpg, schreibt porto-sera.jpg daneben)
import cv2, numpy as np
import os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = os.path.join(R, 'media', 'originali', 'vorlage')
im = cv2.imread(os.path.join(V, 'vorlage-whatsapp.jpg')).astype(np.float32)
H, W = im.shape[:2]
b, g, r = im[..., 0], im[..., 1], im[..., 2]
lum = 0.114 * b + 0.587 * g + 0.299 * r
hell = (lum > 150) & (np.abs(b - r) < 70)               # weiße Schrift, Linien, Pillen
blau = (b > 120) & (b - r > 45) & (b - g > 10)          # leuchtendes Blau (Karte, Knöpfe, Schwung)
def box(x0, y0, x1, y1):
    m = np.zeros((H, W), bool); m[y0:y1, x0:x1] = True; return m
hole = np.zeros((H, W), bool)
hole |= box(0, 0, 1600, 88) & (hell | blau | (lum > 110))           # Kopfzeile
hole |= box(0, 0, 420, 82)                                           # weiße Logo-Fläche ganz
hole |= box(92, 96, 760, 362) & (hell | blau)                        # Titelblock
hole |= box(104, 304, 360, 352) | box(366, 304, 666, 352)            # Knöpfe ganz
hole |= box(1140, 80, 1570, 432) & (hell | blau | (lum > 95) & (b > r))   # Karte
hole |= box(0, 540, 1600, 615) & (hell | blau)                       # Leiste
hole = cv2.dilate(hole.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))) > 0
known = (~hole).astype(np.float32)
out = im.copy(); done = ~hole
for s in (3, 6, 12, 24, 48, 96, 160):
    num = cv2.GaussianBlur(im * known[..., None], (0, 0), s)
    den = cv2.GaussianBlur(known, (0, 0), s)
    ok = (~done) & (den > 0.18)
    out[ok] = (num[ok] / den[ok][..., None])
    done |= ok
fill = cv2.GaussianBlur(out, (0, 0), 2.5)
mf = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 3)[..., None]
res = im * (1 - mf) + fill * mf
rng = np.random.default_rng(3); res += rng.normal(0, 2.0, res.shape) * mf
res = np.clip(res, 0, 255).astype(np.uint8)
cv2.imwrite(os.path.join(V, 'porto-sera.jpg'), res[:615], [cv2.IMWRITE_JPEG_QUALITY, 92])
