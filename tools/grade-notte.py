# Abendstimmung für das Startbild (hero-notte) aus der KI-Visualisierung mare-porto: Himmel Nachtblau→Violett, Belichtung und Schatten abgesenkt.
# Aufruf: python tools/grade-notte.py static/img/mare-porto-2752.jpg media/kie/hero-notte.jpg
import cv2, numpy as np, sys
src = sys.argv[1]; out = sys.argv[2]
im = cv2.imread(src).astype(np.float32) / 255.0  # BGR
h, w = im.shape[:2]
lum = 0.114*im[...,0] + 0.587*im[...,1] + 0.299*im[...,2]
# Himmelsmaske: hell, blau dominiert, eher oben – weich
b, g, r = im[...,0], im[...,1], im[...,2]
sky = np.clip((b - r - 0.02) * 9, 0, 1) * np.clip((lum - 0.40) * 5, 0, 1)
yy = np.linspace(0, 1, h)[:, None]
sky *= np.clip((0.72 - yy) * 5, 0, 1)
sky = cv2.GaussianBlur(sky, (0, 0), 6)
# Verlauf für den Himmel: Nachtblau oben -> Violett -> warmes Orange am Horizont (Höhe ~ 0.5)
def mix(a, c, t): return a + (c - a) * t
top = np.array([0.20, 0.09, 0.04]); mid = np.array([0.42, 0.22, 0.26]); hor = np.array([0.22, 0.50, 1.00])  # BGR
t = np.clip(yy / 0.62, 0, 1)[..., None]
grad = np.where(t < 0.6, mix(top, mid, t / 0.6), mix(mid, hor, (t - 0.6) / 0.4))
grad = np.broadcast_to(grad, (h, w, 3)).copy()
# leichte horizontale Variation: rechts wärmer (Sonne rechts)
xx = np.linspace(0, 1, w)[None, :, None]
grad = grad * (0.85 + 0.3 * xx)
sky_col = grad * (0.85 + 0.3 * lum[..., None])
im2 = im * (1 - sky[..., None]) + np.clip(sky_col, 0, 1) * sky[..., None]
# Gesamtstimmung: Belichtung runter, Schatten Richtung Nachtblau, Lichter leicht warm
im2 = np.clip(im2, 0, 1)
l2 = (0.114*im2[...,0] + 0.587*im2[...,1] + 0.299*im2[...,2])[..., None]
exp = im2 * (0.66 - 0.16 * l2)
shadow_tint = np.array([0.30, 0.12, 0.03])   # BGR navy
high_tint = np.array([-0.04, 0.02, 0.07])    # warm
exp = exp + shadow_tint * (1 - l2) ** 2 * 0.35 + high_tint * l2 ** 2
# Sättigung etwas runter, Kontrast leicht
gray = (0.114*exp[...,0] + 0.587*exp[...,1] + 0.299*exp[...,2])[..., None]
exp = gray + (exp - gray) * 0.85
exp = np.clip((exp - 0.5) * 1.06 + 0.5, 0, 1)
cv2.imwrite(out, (exp * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 92])
