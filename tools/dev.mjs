// Lokale Vorschau mit echter Datenbank (Netlify Database lokal), Funktionen, privaten Dateien und Postausgang als Dateien.
// Aufruf: node tools/dev.mjs [port]   – nichts wird verschickt, nichts verlässt den Rechner.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { NetlifyDB } from "@netlify/database-dev";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
// Lokale Daten außerhalb von OneDrive/Projektordner (Synchronisierung würde die Datenbankdateien beschädigen)
const DATI = process.env.CAV_DATI_LOCALI || path.join(os.homedir(), ".cavaleri-gestione-locale"), PORT = +(process.argv[2] || 8090);
fs.mkdirSync(DATI, { recursive: true });
const segreto = (f) => { const p = path.join(DATI, f); if (!fs.existsSync(p)) fs.writeFileSync(p, crypto.randomBytes(32).toString("base64url")); return fs.readFileSync(p, "utf8").trim(); };

const db = new NetlifyDB({ directory: path.join(DATI, "db"), logger: () => {} });
process.env.CAV_DB_URL = await db.start();
const applicate = await db.applyMigrations(path.join(ROOT, "netlify/database/migrations"));
if (applicate.length) console.log("Migrationen angewendet:", applicate.join(", "));
process.env.CAV_CHIAVE ||= segreto("chiave");
process.env.CAV_SETUP ||= segreto("setup");
process.env.FORM_SECRET ||= segreto("form");
process.env.CAV_ARCHIVIO_LOCALE = path.join(DATI, "archivio");
process.env.CAV_POSTA_LOCALE = path.join(DATI, "posta");
process.env.CAV_EXPORT_TOKEN ||= segreto("export");
process.env.CAV_EXPORT_URL = `http://localhost:${PORT}`;
process.env.CAV_BUILD_LOCALE = "1";                       // Veröffentlichen baut lokal neu (tools/pubblica-locale.mjs)
process.env.CAV_URL_ANTEPRIMA = `http://localhost:${PORT + 1}/`;
process.env.CAV_DATI_LOCALI = DATI;

const api = (await import("../netlify/functions/api.mjs")).default;
const preventivo = (await import("../netlify/functions/preventivo.mjs")).default;
const media = (await import("../netlify/functions/media.mjs")).default;
const DIST = path.join(ROOT, "dist"), DIST_ANTEPRIMA = path.join(ROOT, "dist-anteprima");
const TIPI = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".woff2": "font/woff2", ".ico": "image/x-icon", ".pdf": "application/pdf", ".mp4": "video/mp4", ".xml": "application/xml", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };

function statico(url, res, DIST) {
  let p = decodeURIComponent(url.pathname);
  if (p.includes("..")) { res.writeHead(400).end(); return; }
  let f = path.join(DIST, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!fs.existsSync(f) && fs.existsSync(f + ".html")) f += ".html";
  if (!fs.existsSync(f)) {
    const lang = p.match(/^\/(de|en)\//)?.[1];
    const nf = path.join(DIST, lang ? `${lang}/404.html` : "404.html");
    res.writeHead(404, { "content-type": TIPI[".html"] }).end(fs.existsSync(nf) ? fs.readFileSync(nf) : "404"); return;
  }
  res.writeHead(200, { "content-type": TIPI[path.extname(f)] || "application/octet-stream", "cache-control": "no-cache" });
  fs.createReadStream(f).pipe(res);
}

const STOP = segreto("stop");
const gestore = (radice, porta) => async (req, res) => {
  const url = new URL(req.url, `http://localhost:${porta}`);
  // sauberes Beenden von außen (z. B. vor einer Aktualisierung): POST /__stop mit Kopf x-cav-stop = Inhalt der Datei "stop" im Datenordner
  if (url.pathname === "/__stop" && req.method === "POST" && req.headers["x-cav-stop"] === STOP) { res.writeHead(200).end("ok"); setTimeout(ferma, 100); return; }
  try {
    const fn = url.pathname.startsWith("/api/v1/") ? api : url.pathname === "/api/preventivo" ? preventivo : url.pathname.startsWith("/m/") ? media : null;
    if (!fn) { if (url.pathname === "/__forms.html" && req.method === "POST") { res.writeHead(404).end(); return; } return statico(url, res, radice); }
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks);
    const r = await fn(new Request(url, { method: req.method, headers: req.headers, body }), { ip: req.socket.remoteAddress });
    const h = {}; r.headers.forEach((v, k) => { h[k] = k === "set-cookie" && h[k] ? [].concat(h[k], v) : v; });
    res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.error(e); res.writeHead(500).end("Fehler"); }
};
http.createServer(gestore(DIST, PORT)).listen(PORT, () => console.log(`Vorschau: http://localhost:${PORT}  ·  Business Center: http://localhost:${PORT}/gestione/`));
// Vorschau der Entwürfe (wird über «Anteprima» im Business Center gebaut)
http.createServer(gestore(DIST_ANTEPRIMA, PORT + 1)).listen(PORT + 1, () => console.log(`Entwurfs-Vorschau: http://localhost:${PORT + 1}`));
const ferma = async () => { try { await db.stop(); } catch {} process.exit(0); };
for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(sig, ferma);
console.log("Lokale Daten:", DATI, "· Beenden mit Strg+C");
