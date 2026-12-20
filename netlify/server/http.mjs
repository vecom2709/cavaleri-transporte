// Antworten, Cookies, Eingaben, Herkunftsprüfung
export class Errore extends Error { constructor(status, codice, campi) { super(codice); this.status = status; this.codice = codice; this.campi = campi; } }
export const json = (dati, status = 200, headers = {}) =>
  new Response(JSON.stringify(dati), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
export function cookies(req) {
  const out = {};
  for (const p of (req.headers.get("cookie") || "").split(";")) { const i = p.indexOf("="); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }
  return out;
}
export function cookieSessione(req, valore, maxAge) {
  const sicuro = new URL(req.url).protocol === "https:";
  return `cav_s=${valore}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${sicuro ? "; Secure" : ""}`;
}
export const ip = (req, ctx) => ctx?.ip || req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "";
/** Schreibende Anfragen nur von der eigenen Seite und mit eigenem Kopf (CSRF-Schutz). */
export function controllaOrigine(req) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const u = new URL(req.url), o = req.headers.get("origin");
  if (req.headers.get("x-cav") !== "1") throw new Errore(403, "origine");
  if (o && new URL(o).host !== u.host) throw new Errore(403, "origine");
}
export async function corpo(req) {
  const t = req.headers.get("content-type") || "";
  if (t.includes("application/json")) {
    const txt = await req.text(); if (txt.length > 2_000_000) throw new Errore(413, "troppo_grande");
    try { return JSON.parse(txt || "{}"); } catch { throw new Errore(400, "json"); }
  }
  if (t.includes("multipart/form-data")) return await req.formData();
  return {};
}
export const testo = (v, max = 2000) => (v == null ? "" : String(v)).replace(/\u0000/g, "").trim().slice(0, max);
export const intero = (v, def = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : def; };
export const numero = (v, def = 0) => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : def; };
export const emailValida = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e || "");
