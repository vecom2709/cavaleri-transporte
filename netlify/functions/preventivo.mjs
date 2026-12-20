// Cavaleri S.r.l. – Angebotsanfrage (Netlify Function, Node 18+)
// Prüft jede Anfrage serverseitig (Pflichtfelder, Formate, Spam-Schutz, Dateien) und
// stellt sie zu: immer über Netlify Forms (Benachrichtigung per E-Mail an die Firma, Ablage
// im Netlify-Dashboard), zusätzlich direkt per SMTP, sobald die Zugangsdaten hinterlegt sind.
//
// Umgebungsvariablen (Netlify → Project configuration → Environment variables):
//   FORM_SECRET     zufällige Zeichenkette für den Spam-Schutz-Token (empfohlen)
//   MAIL_TO         Empfänger der Anfragen (Standard info@cavaleri.it)
//   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM   optional: direkter Versand
//   CONFERMA_CLIENTE "0" schaltet die Bestätigungsmail an den Kunden ab
import crypto from "node:crypto";
import { registraRichiesta } from "../server/richieste-pubbliche.mjs";
import { invia as inviaPosta, configSmtp } from "../server/posta.mjs";
import { impostazione } from "../server/accesso.mjs";

export const config = { path: "/api/preventivo" };

const MAX_FILES = 3, MAX_BYTES = 4 * 1024 * 1024, MAX_BODY = 5.5 * 1024 * 1024;
const LANGS = ["it", "de", "en"];
const secret = () => process.env.FORM_SECRET || process.env.SITE_ID || "cavaleri-preventivo";
const sign = (ts) => crypto.createHmac("sha256", secret()).update(String(ts)).digest("hex").slice(0, 32);
const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });

const T = {
  it: { ogg: "Abbiamo ricevuto la sua richiesta", ciao: "Gentile", testo: "grazie per averci contattato. Abbiamo ricevuto la sua richiesta di preventivo e le risponderemo al più presto.", testo_c: "grazie per averci contattato. Abbiamo ricevuto il suo messaggio e le risponderemo al più presto.", rif: "Numero di riferimento", ok: "Richiesta inviata", ok2: "Grazie! La contatteremo al più presto.", back: "Torna al sito" },
  de: { ogg: "Wir haben Ihre Anfrage erhalten", ciao: "Guten Tag", testo: "vielen Dank für Ihre Nachricht. Wir haben Ihre Angebotsanfrage erhalten und melden uns so schnell wie möglich.", testo_c: "vielen Dank für Ihre Nachricht. Wir haben sie erhalten und melden uns so schnell wie möglich.", rif: "Referenznummer", ok: "Anfrage gesendet", ok2: "Vielen Dank! Wir melden uns so schnell wie möglich.", back: "Zurück zur Website" },
  en: { ogg: "We have received your request", ciao: "Dear", testo: "thank you for contacting us. We have received your quote request and will reply as soon as possible.", testo_c: "thank you for contacting us. We have received your message and will reply as soon as possible.", rif: "Reference number", ok: "Request sent", ok2: "Thank you! We will get back to you as soon as possible.", back: "Back to the website" },
};
const ETICHETTE = {
  tipo_richiesta: "Tipo di richiesta", sede: "Sede di riferimento", cliente: "Cliente", ragione_sociale: "Ragione sociale", referente: "Referente",
  telefono: "Telefono", email: "E-mail", citta: "Città", servizio: "Servizio", servizio_log: "Servizio logistico", partenza: "Ritiro",
  destinazione: "Destinazione", data_ritiro: "Data ritiro", carico: "Tipo di carico", merce: "Merce", merce_log: "Merce (logistica)",
  peso: "Peso (kg)", misure: "Misure", pallet: "Pallet", quantita_log: "Quantità (logistica)", periodo: "Periodo / durata",
  data_inizio: "Data di inizio", prodotti: "Prodotti", quantita: "Quantità", consegna: "Consegna in cantiere", luogo_consegna: "Luogo di consegna",
  note: "Note", lingua: "Lingua",
};
const TIPI = ["trasporto", "logistica", "edilizia", "contatto"], SEDI = ["caltanissetta", "catania", "indifferente"];
const SERVIZI_LOG = ["", "deposito", "movimentazione", "distribuzione", "combinato"];
const TESTO = new Set(Object.keys(ETICHETTE));

function tipoFile(buf) {
  const b = new Uint8Array(buf.slice(0, 16)), s = (i, n) => String.fromCharCode(...b.slice(i, i + n));
  if (s(0, 4) === "%PDF") return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && s(1, 3) === "PNG") return "image/png";
  if (s(0, 4) === "RIFF" && s(8, 4) === "WEBP") return "image/webp";
  if (s(4, 4) === "ftyp" && /heic|heix|mif1|hevc|msf1/.test(s(8, 4))) return "image/heic";
  return null;
}

async function limite(ip) {
  // höchstens 6 Anfragen pro Stunde und Adresse; ohne Blobs-Speicher wird nicht begrenzt
  try {
    const { getStore } = await import("@netlify/blobs");
    const store = getStore("limiti-preventivo");
    const key = crypto.createHash("sha256").update(ip + secret()).digest("hex").slice(0, 40);
    const now = Date.now(), rec = (await store.get(key, { type: "json" })) || [];
    const recent = rec.filter((t) => now - t < 3600e3);
    if (recent.length >= 6) return false;
    recent.push(now); await store.setJSON(key, recent);
  } catch { /* nicht verfügbar */ }
  return true;
}

function pruefe(f, files) {
  const g = (k) => (typeof f[k] === "string" ? f[k].trim() : "");
  const err = {};
  const tipo = TIPI.includes(g("tipo_richiesta")) ? g("tipo_richiesta") : "trasporto";
  for (const k of tipo === "contatto" ? ["referente", "email"] : ["referente", "telefono", "email"]) if (!g(k)) err[k] = "obbligatorio";
  if (g("email") && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(g("email"))) err.email = "email";
  if (g("telefono") && g("telefono").replace(/\D/g, "").length < 6) err.telefono = "telefono";
  if (g("cliente") === "azienda" && !g("ragione_sociale")) err.ragione_sociale = "obbligatorio";
  if (tipo === "trasporto") for (const k of ["partenza", "destinazione", "merce"]) { if (!g(k)) err[k] = "obbligatorio"; }
  else if (tipo === "logistica") { if (!g("merce_log")) err.merce_log = "obbligatorio"; if (!SERVIZI_LOG.includes(g("servizio_log"))) err.servizio_log = "obbligatorio"; }
  else if (tipo === "contatto") { if (!g("note")) err.note = "obbligatorio"; }
  else if (!(f.prodotti || []).length) err.prodotti = "obbligatorio";
  if (tipo !== "edilizia" && g("sede") && !SEDI.includes(g("sede"))) err.sede = "obbligatorio";
  if (tipo === "edilizia" && g("consegna") === "si" && !g("luogo_consegna")) err.luogo_consegna = "obbligatorio";
  if (g("privacy") !== "1") err.privacy = "privacy";
  for (const [k, v] of Object.entries(f)) if (typeof v === "string" && v.length > (k === "note" ? 3000 : 300)) err[k] = "troppo_lungo";
  if (files.length > MAX_FILES) err.allegati = "file_num";
  if (files.reduce((s, x) => s + x.size, 0) > MAX_BYTES) err.allegati = "file_peso";
  return { err, tipo };
}

function riepilogo(f, rif) {
  const righe = [`Riferimento: ${rif}`, `Data: ${new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" })}`, ""];
  for (const [k, l] of Object.entries(ETICHETTE)) {
    const v = Array.isArray(f[k]) ? f[k].join(", ") : f[k];
    if (v) righe.push(`${l}: ${v}`);
  }
  return righe.join("\n");
}

async function smtp(f, files, rif, lang, testo) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) return { inviata: false, conferma: false };
  const nodemailer = (await import("nodemailer")).default;
  const port = +(process.env.SMTP_PORT || 465);
  const tr = nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  await tr.sendMail({ from, to: process.env.MAIL_TO || "info@cavaleri.it", replyTo: f.email,
    subject: `${f.tipo_richiesta === "contatto" ? "Messaggio dal sito" : "Richiesta di preventivo"} ${rif} – ${f.ragione_sociale || f.referente}`, text: testo,
    attachments: await Promise.all(files.map(async (x) => ({ filename: x.name, content: Buffer.from(await x.arrayBuffer()), contentType: x.type }))) });
  let conferma = false;
  if (process.env.CONFERMA_CLIENTE !== "0") {
    const t = T[lang];
    await tr.sendMail({ from, to: f.email, subject: `${t.ogg} – ${rif}`,
      text: `${t.ciao} ${f.referente},\n\n${f.tipo_richiesta === "contatto" ? t.testo_c : t.testo}\n\n${t.rif}: ${rif}\n\nCavaleri S.r.l.\nVia Empedocle 6 – Zona Industriale, 93100 Caltanissetta\n+39 0934 931551 · info@cavaleri.it` });
    conferma = true;
  }
  return { inviata: true, conferma };
}

async function netlifyForms(req, f, files, rif, testo) {
  const fd = new FormData();
  fd.append("form-name", "preventivo");
  for (const k of TESTO) { const v = Array.isArray(f[k]) ? f[k].join(", ") : f[k]; if (v) fd.append(k, v); }
  fd.append("riferimento", rif); fd.append("riepilogo", testo);
  files.forEach((x, i) => fd.append(`allegato${i + 1}`, x, x.name));
  const r = await fetch(new URL("/__forms.html", req.url), { method: "POST", body: fd });
  return r.ok;
}

export default async (req, context) => {
  if (req.method === "GET") {
    const ts = Math.floor(Date.now() / 1000);
    return json({ token: `${ts}.${sign(ts)}` });
  }
  if (req.method !== "POST") return json({ ok: false, errore: "metodo" }, 405);
  // In der Vorschau (Zweig „anteprima“) werden keine Anfragen angenommen: Datenbank dort ist nur eine Kopie.
  if (["branch-deploy", "deploy-preview"].includes(context?.deploy?.context || process.env.CONTEXT || "")) return json({ ok: false, errore: "anteprima" }, 403);
  if (+(req.headers.get("content-length") || 0) > MAX_BODY) return json({ ok: false, errore: "troppo_grande" }, 413);
  const vuoleJson = (req.headers.get("accept") || "").includes("application/json");

  let form;
  try { form = await req.formData(); } catch { return json({ ok: false, errore: "formato" }, 400); }
  const f = {}, files = [];
  for (const [k, v] of form.entries()) {
    if (typeof v === "object" && v !== null && "arrayBuffer" in v) { if (k === "allegati" && v.size > 0) files.push(v); }
    else if (k === "prodotti") (f.prodotti ||= []).push(String(v).slice(0, 60));
    else f[k] = String(v);
  }
  // Spam-Schutz: verstecktes Feld, signierter Zeitstempel, Mindestdauer, Anfragegrenze
  if ((f.sito_web || "").trim()) return json({ ok: true, rif: "CAV-0" }, 200);
  const tok = (f.token || "").split(".");
  if (tok[0]) {
    const ts = +tok[0], age = Date.now() / 1000 - ts;
    if (!ts || tok[1] !== sign(ts) || age < 3 || age > 6 * 3600) return json({ ok: false, errore: "token" }, 400);
  } else if (vuoleJson) return json({ ok: false, errore: "token" }, 400);
  if (!(await limite(context.ip || req.headers.get("x-nf-client-connection-ip") || "0"))) return json({ ok: false, errore: "limite" }, 429);

  const { err } = pruefe(f, files);
  for (const x of files) { const t = tipoFile(await x.slice(0, 16).arrayBuffer()); if (!t) err.allegati = "file_tipo"; }
  if (Object.keys(err).length) return json({ ok: false, errore: "validazione", campi: err }, 422);

  const lang = LANGS.includes(f.lingua) ? f.lingua : "it";
  const rif = `CAV-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5)}`;
  const testo = riepilogo(f, rif);
  let formsOk = false, mail = { inviata: false, conferma: false };
  try { formsOk = await netlifyForms(req, f, files, rif, testo); } catch (e) { console.error("Netlify Forms:", e.message); }
  try { mail = await smtp(f, files, rif, lang, testo); } catch (e) { console.error("SMTP:", e.message); }
  // Business Center: Anfrage in der Datenbank ablegen (Dateien privat), Zuständige benachrichtigen
  let dbOk = false;
  try {
    const { tipo } = pruefe(f, []);
    const dati = Object.fromEntries(Object.entries(f).filter(([k]) => !["token", "sito_web", "privacy", "form-name", "bot-field"].includes(k)).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : v]));
    const allegati = await Promise.all(files.map(async (x) => { const buffer = Buffer.from(await x.arrayBuffer()); return { nome: x.name || "allegato", mime: tipoFile(buffer.subarray(0, 16)) || x.type, buffer }; }));
    await registraRichiesta({ rif, tipo, sede: f.sede, nome: f.referente, azienda: f.ragione_sociale, email: f.email, telefono: f.telefono, lingua: lang, dati, file: allegati, riepilogo: testo });
    dbOk = true;
    // Eingangsbestätigung über das Postfach aus dem Business Center (falls keine SMTP-Umgebungsvariablen gesetzt sind)
    const imp = await impostazione("notifiche", { conferma_cliente: true });
    if (!mail.conferma && imp.conferma_cliente !== false && (await configSmtp() || process.env.CAV_POSTA_LOCALE)) {
      const t = T[lang];
      const r = await inviaPosta({ a: f.email, oggetto: `${t.ogg} – ${rif}`, testo: `${t.ciao} ${f.referente},\n\n${f.tipo_richiesta === "contatto" ? t.testo_c : t.testo}\n\n${t.rif}: ${rif}\n\nCavaleri S.r.l.\nVia Empedocle 6 – Zona Industriale, 93100 Caltanissetta\n+39 0934 931551 · info@cavaleri.it` });
      mail.conferma = !!r.inviato;
    }
  } catch (e) { console.error("Business Center:", e.message); }
  if (!formsOk && !mail.inviata && !dbOk) return json({ ok: false, errore: "invio" }, 502);

  if (!vuoleJson) {
    const t = T[lang], home = lang === "it" ? "/" : `/${lang}/`;
    return new Response(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.ok}</title>` +
      `<body style="font-family:system-ui;max-width:640px;margin:10vh auto;padding:0 20px;color:#0e1e36"><h1>${t.ok}</h1><p>${t.ok2}</p><p>${t.rif}: <b>${rif}</b></p><p><a href="${home}">${t.back}</a></p></body></html>`,
      { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  return json({ ok: true, rif, conferma_email: mail.conferma });
};
