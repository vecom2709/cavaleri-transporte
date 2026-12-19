#!/usr/bin/env python3
"""Lokale Vorschau: liefert dist/ aus (saubere Adressen wie bei Netlify) und prüft
Angebotsanfragen nach denselben Regeln wie die Netlify-Funktion. Anfragen werden NICHT
versendet, sondern nur in _anfragen_lokal/ gespeichert – die Seite meldet das auch so.
   python3 tools/vorschau.py [port]      ->  http://localhost:8080
"""
import hashlib, hmac, json, os, random, re, string, sys, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from email.parser import BytesParser
from email.policy import default as POLICY
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(R, "dist"); ABL = os.path.join(R, "_anfragen_lokal")
GEHEIM = b"vorschau-lokal"
TYPEN = {b"%PDF": "pdf", b"\xff\xd8\xff": "jpg", b"\x89PNG": "png"}

def token():
    ts = str(int(time.time())); return ts + "." + hmac.new(GEHEIM, ts.encode(), hashlib.sha256).hexdigest()[:32]

def pruefe(f, files):
    fehler = {}
    g = lambda k: (f.get(k) or "").strip()
    if g("sito_web"): return {"_": "spam"}
    tk = g("token")
    if tk:
        ts, _, sig = tk.partition(".")
        if not ts.isdigit() or not hmac.compare_digest(sig, hmac.new(GEHEIM, ts.encode(), hashlib.sha256).hexdigest()[:32]): return {"_": "token"}
        if time.time() - int(ts) < 3: return {"_": "troppo_veloce"}
    tipo = g("tipo_richiesta") if g("tipo_richiesta") in ("trasporto", "logistica", "edilizia") else "trasporto"
    for k in ("referente", "telefono", "email"):
        if not g(k): fehler[k] = "obbligatorio"
    if g("email") and not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$", g("email")): fehler["email"] = "email"
    if g("telefono") and len(re.sub(r"\D", "", g("telefono"))) < 6: fehler["telefono"] = "telefono"
    if g("cliente") == "azienda" and not g("ragione_sociale"): fehler["ragione_sociale"] = "obbligatorio"
    if tipo == "trasporto":
        for k in ("partenza", "destinazione", "merce"):
            if not g(k): fehler[k] = "obbligatorio"
    elif tipo == "logistica":
        if not g("merce_log"): fehler["merce_log"] = "obbligatorio"
        if g("servizio_log") not in ("", "deposito", "movimentazione", "distribuzione", "combinato"): fehler["servizio_log"] = "obbligatorio"
    elif not f.get("prodotti"): fehler["prodotti"] = "obbligatorio"
    if tipo != "edilizia" and g("sede") and g("sede") not in ("caltanissetta", "catania", "indifferente"): fehler["sede"] = "obbligatorio"
    if g("consegna") == "si" and tipo == "edilizia" and not g("luogo_consegna"): fehler["luogo_consegna"] = "obbligatorio"
    if g("privacy") != "1": fehler["privacy"] = "privacy"
    if len(files) > 3: fehler["allegati"] = "file_num"
    if sum(len(b) for _, b in files) > 4 * 1024 * 1024: fehler["allegati"] = "file_peso"
    for n, b in files:
        ok = any(b.startswith(k) for k in TYPEN) or (b[:4] == b"RIFF" and b[8:12] == b"WEBP") or b[4:12] in (b"ftypheic", b"ftypmif1", b"ftypheix", b"ftyphevc")
        if not ok: fehler["allegati"] = "file_tipo"
    return fehler

class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=D, **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-store"); super().end_headers()
    def send_head(self):
        p = self.path.split("?")[0]
        if not os.path.splitext(p)[1] and not p.endswith("/"):
            self.send_response(301); self.send_header("Location", p + "/"); self.end_headers(); return None
        fs = os.path.join(D, p.lstrip("/"))
        if p.endswith("/") and not os.path.exists(os.path.join(fs, "index.html")) or (not p.endswith("/") and not os.path.exists(fs)):
            pre = "/" + p.strip("/").split("/")[0] if p.startswith(("/de/", "/en/")) else ""
            body = open(os.path.join(D, pre.lstrip("/"), "404.html"), "rb").read()
            self.send_response(404); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(body))); self.end_headers()
            self.wfile.write(body); return None
        return super().send_head()
    def antwort(self, code, obj):
        b = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith("/api/preventivo"): return self.antwort(200, {"token": token()})
        return super().do_GET()
    def do_POST(self):
        if not self.path.startswith("/api/preventivo"): return self.antwort(404, {"ok": False})
        n = int(self.headers.get("Content-Length") or 0)
        if n > 6 * 1024 * 1024: return self.antwort(413, {"ok": False, "errore": "troppo_grande"})
        msg = BytesParser(policy=POLICY).parsebytes(b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + self.rfile.read(n))
        f, files = {}, []
        for part in msg.iter_parts():
            k = part.get_param("name", header="content-disposition"); fn = part.get_filename(); data = part.get_payload(decode=True) or b""
            if fn: files.append((os.path.basename(fn), data))
            elif k == "prodotti": f.setdefault(k, []).append(data.decode("utf-8", "replace"))
            elif k: f[k] = data.decode("utf-8", "replace")
        fehler = pruefe(f, files)
        if "_" in fehler: return self.antwort(400, {"ok": False, "errore": fehler["_"]})
        if fehler: return self.antwort(422, {"ok": False, "errore": "validazione", "campi": fehler})
        rif = "CAV-" + time.strftime("%y%m%d") + "-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
        z = os.path.join(ABL, rif); os.makedirs(z, exist_ok=True)
        json.dump({**f, "allegati": [n for n, _ in files]}, open(os.path.join(z, "anfrage.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        for n, b in files: open(os.path.join(z, re.sub(r"[^\w.\-]", "_", n)), "wb").write(b)
        return self.antwort(200, {"ok": True, "rif": rif, "vorschau": True, "conferma_email": False})

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    print(f"Vorschau: http://localhost:{port}  (Strg+C beendet)")
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
