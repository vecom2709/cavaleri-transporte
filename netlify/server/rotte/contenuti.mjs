// Etappe 3: Website-Inhalte (Entwurf → Vorschau → Veröffentlichen, Versionen), Medienbibliothek, Export für den Build
import crypto from "node:crypto";
import { q, uno, tx } from "../db.mjs";
import { Errore, testo, intero, emailValida } from "../http.mjs";
import { registra, puo } from "../accesso.mjs";
import { salva, leggi, elimina, tipoFile } from "../archivio.mjs";
import { CONTENUTI_BASE } from "../contenuti-base.mjs";
import { avviaPubblicazione } from "../pubblica.mjs";

const CHIAVI = Object.keys(CONTENUTI_BASE);
const lingue = (v, max = 400) => { const o = {}; for (const l of ["it", "de", "en"]) { const x = testo(v?.[l], max); if (x) o[l] = x; } return o; };

/** Beim ersten Zugriff den Stand der Website (content/*.json) übernehmen – fehlende Dateien werden ergänzt. */
async function inizializza() {
  const ci = new Set((await q("SELECT chiave FROM contenuti")).map((r) => r.chiave));
  for (const k of CHIAVI) if (!ci.has(k)) {
    await q("INSERT INTO contenuti (chiave, pubblicato, versione, pubblicato_il) VALUES ($1,$2,1,now()) ON CONFLICT (chiave) DO NOTHING", [k, JSON.stringify(CONTENUTI_BASE[k])]);
    await q("INSERT INTO contenuti_versioni (chiave, versione, dati, nota) VALUES ($1,1,$2,'Stato iniziale del sito') ON CONFLICT DO NOTHING", [k, JSON.stringify(CONTENUTI_BASE[k])]);
  }
}
/** Stand aus der Datenbank über den Code-Stand (content/*.json) legen: Felder, die neu im Code dazugekommen sind
 *  (z. B. bei einer Neugestaltung), erscheinen so auf der Website und im Editor, ohne Änderungen der Mitarbeitenden zu überschreiben.
 *  Objekte werden zusammengeführt, Listen und einzelne Werte aus der Datenbank gelten unverändert. */
export function unisci(base, sopra) {
  if (sopra === undefined || sopra === null) return base ?? sopra;
  if (typeof sopra !== "object" || Array.isArray(sopra) || !base || typeof base !== "object" || Array.isArray(base)) return sopra;
  const o = { ...base };
  for (const [k, v] of Object.entries(sopra)) o[k] = unisci(base[k], v);
  return o;
}
const conBase = (k, d) => (d ? unisci(CONTENUTI_BASE[k], d) : d);
function controllaDati(d) {
  if (!d || typeof d !== "object" || Array.isArray(d) || typeof d.it !== "object" || Array.isArray(d.it)) throw new Errore(422, "struttura");
  for (const k of Object.keys(d)) if (!["it", "de", "en"].includes(k)) throw new Errore(422, "struttura");
  const s = JSON.stringify(d); if (s.length > 1_500_000) throw new Errore(413, "troppo_grande");
  if (/<\s*script|javascript:/i.test(s)) throw new Errore(422, "contenuto_non_ammesso");
  return d;
}
const tokenOk = (req) => { const a = process.env.CAV_EXPORT_TOKEN || "", b = req.headers.get("x-cav-export") || ""; return a.length >= 24 && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); };
export async function manifestoMedia() {
  const righe = await q("SELECT nome, tipo, larghezza, altezza, varianti, generata FROM media ORDER BY id");
  const out = {};
  for (const m of righe) {
    if (m.tipo === "immagine") out[m.nome] = { w: m.larghezza, h: m.altezza, herkunft: m.generata ? "visual" : "foto", breiten: m.varianti.map((v) => v.w).sort((a, b) => a - b),
      urls: Object.fromEntries(m.varianti.flatMap((v) => [[`${v.w}.webp`, `/m/${v.webp}`], [`${v.w}.jpg`, `/m/${v.jpg}`]])) };
    else out[m.nome] = { tipo: m.tipo, url: `/m/${m.varianti[0]?.file}` };
  }
  return out;
}
function usoMedia(nome, righe) { return righe.filter((r) => JSON.stringify([r.pubblicato, r.bozza]).includes(`"${nome}"`)).map((r) => r.chiave); }

export default [
  // ---------- Inhalte
  ["GET", "/contenuti", async () => {
    await inizializza();
    return { contenuti: await q(`SELECT c.chiave, c.versione, c.bozza IS NOT NULL AS ha_bozza, c.bozza_il, c.pubblicato_il, ub.nome AS bozza_di, up.nome AS pubblicato_di
      FROM contenuti c LEFT JOIN utenti ub ON ub.id = c.bozza_da LEFT JOIN utenti up ON up.id = c.pubblicato_da ORDER BY c.chiave`),
      ultime: await q("SELECT p.*, u.nome AS utente FROM pubblicazioni p LEFT JOIN utenti u ON u.id = p.utente_id ORDER BY p.il DESC LIMIT 10"),
      configurazione: { produzione: !!(process.env.CAV_BUILD_HOOK || process.env.CAV_BUILD_LOCALE), anteprima: !!(process.env.CAV_BUILD_HOOK_ANTEPRIMA || process.env.CAV_BUILD_LOCALE),
        locale: !!process.env.CAV_BUILD_LOCALE, url_anteprima: process.env.CAV_URL_ANTEPRIMA || null } };
  }, "contenuti.modifica"],
  ["GET", "/contenuti/:chiave", async ({ p }) => {
    await inizializza();
    const c = await uno("SELECT * FROM contenuti WHERE chiave = $1", [testo(p.chiave, 40)]); if (!c) throw new Errore(404, "non_trovato");
    return { chiave: c.chiave, dati: conBase(c.chiave, c.bozza || c.pubblicato), pubblicato: conBase(c.chiave, c.pubblicato), ha_bozza: !!c.bozza, versione: c.versione };
  }, "contenuti.modifica"],
  ["PUT", "/contenuti/:chiave", async ({ req, ctx, s, b, p }) => {
    const k = testo(p.chiave, 40); if (!CHIAVI.includes(k)) throw new Errore(404, "non_trovato");
    const d = controllaDati(b.dati);
    await q("UPDATE contenuti SET bozza = $2, bozza_da = $3, bozza_il = now() WHERE chiave = $1", [k, JSON.stringify(d), s.uid]);
    await registra(req, ctx, s, "contenuto_bozza", "contenuto", k);
    return { ok: true };
  }, "contenuti.modifica"],
  ["POST", "/contenuti/:chiave/scarta", async ({ req, ctx, s, p }) => {
    await q("UPDATE contenuti SET bozza = NULL, bozza_da = NULL, bozza_il = NULL WHERE chiave = $1", [testo(p.chiave, 40)]);
    await registra(req, ctx, s, "contenuto_bozza_scartata", "contenuto", p.chiave);
    return { ok: true };
  }, "contenuti.modifica"],
  ["GET", "/contenuti/:chiave/versioni", async ({ p }) => ({ versioni: await q(`SELECT v.id, v.versione, v.nota, v.il, u.nome AS utente FROM contenuti_versioni v LEFT JOIN utenti u ON u.id = v.utente_id
      WHERE v.chiave = $1 ORDER BY v.versione DESC LIMIT 100`, [testo(p.chiave, 40)]) }), "contenuti.modifica"],
  ["POST", "/contenuti/:chiave/ripristina", async ({ req, ctx, s, b, p }) => {
    const k = testo(p.chiave, 40), v = await uno("SELECT dati, versione FROM contenuti_versioni WHERE chiave = $1 AND versione = $2", [k, intero(b.versione)]);
    if (!v) throw new Errore(404, "non_trovato");
    await q("UPDATE contenuti SET bozza = $2, bozza_da = $3, bozza_il = now() WHERE chiave = $1", [k, JSON.stringify(v.dati), s.uid]);
    await registra(req, ctx, s, "contenuto_ripristinato_in_bozza", "contenuto", k, { versione: v.versione });
    return { ok: true };
  }, "contenuti.modifica"],
  ["POST", "/contenuti/pubblica", async ({ req, ctx, s, b }) => {
    const nota = testo(b.nota, 300) || null;
    const chiavi = await tx(async (t) => {
      const righe = await t.q("SELECT chiave, bozza, versione FROM contenuti WHERE bozza IS NOT NULL" + (Array.isArray(b.chiavi) && b.chiavi.length ? " AND chiave = ANY($1::text[])" : "") + " FOR UPDATE",
        Array.isArray(b.chiavi) && b.chiavi.length ? [b.chiavi.map((x) => testo(x, 40))] : []);
      for (const r of righe) {
        await t.q("UPDATE contenuti SET pubblicato = bozza, bozza = NULL, bozza_da = NULL, bozza_il = NULL, versione = versione + 1, pubblicato_da = $2, pubblicato_il = now() WHERE chiave = $1", [r.chiave, s.uid]);
        await t.q("INSERT INTO contenuti_versioni (chiave, versione, dati, utente_id, nota) VALUES ($1,$2,$3,$4,$5)", [r.chiave, r.versione + 1, JSON.stringify(r.bozza), s.uid, nota]);
      }
      return righe.map((r) => r.chiave);
    });
    if (!chiavi.length && !b.forza) throw new Errore(422, "niente_da_pubblicare");
    const esito = await avviaPubblicazione("produzione", s.uid, chiavi, nota);
    await registra(req, ctx, s, "contenuti_pubblicati", "contenuto", null, { chiavi, esito: esito.stato });
    return { chiavi, ...esito };
  }, "contenuti.modifica"],
  ["POST", "/contenuti/anteprima", async ({ req, ctx, s }) => {
    const esito = await avviaPubblicazione("anteprima", s.uid, (await q("SELECT chiave FROM contenuti WHERE bozza IS NOT NULL")).map((r) => r.chiave));
    await registra(req, ctx, s, "anteprima_richiesta", "contenuto", null, { esito: esito.stato });
    return { ...esito, url: process.env.CAV_URL_ANTEPRIMA || null };
  }, "contenuti.modifica"],
  ["GET", "/pubblicazioni/:id", async ({ p }) => ({ pubblicazione: await uno("SELECT * FROM pubblicazioni WHERE id = $1", [intero(p.id)]) }), "contenuti.modifica"],

  // ---------- Export für den Build (nur mit geheimem Schlüssel)
  ["GET", "/interno/esporta", async ({ req, url }) => {
    if (!tokenOk(req)) throw new Errore(404, "non_trovato");
    await inizializza();
    const bozza = url.searchParams.get("stato") === "bozza";
    const righe = await q("SELECT chiave, pubblicato, bozza FROM contenuti");
    return { contenuti: Object.fromEntries(righe.map((r) => [r.chiave, conBase(r.chiave, (bozza && r.bozza) || r.pubblicato)]).filter(([, v]) => v)), media: await manifestoMedia() };
  }, "pubblico"],
  ["POST", "/interno/deploy-notifica", async ({ req }) => {
    // Netlify «Deploy notifications» (HTTP POST, JWS-Signatur mit CAV_WEBHOOK_SECRET)
    const seg = process.env.CAV_WEBHOOK_SECRET || "", jws = req.headers.get("x-webhook-signature") || "";
    if (seg.length < 16 || !jws) throw new Errore(404, "non_trovato");
    const [h, pl, sig] = jws.split(".");
    const atteso = crypto.createHmac("sha256", seg).update(`${h}.${pl}`).digest("base64url");
    if (!sig || sig.length !== atteso.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(atteso))) throw new Errore(404, "non_trovato");
    const corpo = await req.clone().json().catch(() => ({}));
    const tipo = corpo.context === "production" ? "produzione" : "anteprima";
    const stato = corpo.state === "ready" ? "completata" : corpo.state === "error" ? "errore" : null;
    if (stato) await q(`UPDATE pubblicazioni SET stato = $2, fine_il = now(), dettagli = coalesce(dettagli, '{}'::jsonb) || $3 WHERE id = (SELECT id FROM pubblicazioni WHERE tipo = $1 AND stato = 'avviata' ORDER BY il DESC LIMIT 1)`,
      [tipo, stato, JSON.stringify({ deploy: corpo.id, url: corpo.deploy_ssl_url })]);
    return { ok: true };
  }, "pubblico"],

  // ---------- Medien
  ["GET", "/media", async ({ url }) => {
    const sp = url.searchParams, par = []; let w = "WHERE true";
    if (sp.get("tipo")) { par.push(testo(sp.get("tipo"), 20)); w += ` AND tipo = $${par.length}`; }
    if (sp.get("categoria")) { par.push(testo(sp.get("categoria"), 40)); w += ` AND categoria = $${par.length}`; }
    if (sp.get("cerca")) { par.push(`%${testo(sp.get("cerca"), 60).toLowerCase()}%`); w += ` AND lower(concat_ws(' ', nome, nome_originale, titolo::text, didascalia::text)) LIKE $${par.length}`; }
    return { media: await q(`SELECT m.*, u.nome AS autore FROM media m LEFT JOIN utenti u ON u.id = m.creato_da ${w} ORDER BY m.creato_il DESC LIMIT 500`, par) };
  }, "media.gestisci"],
  ["POST", "/media", async ({ req, ctx, s, b }) => {
    if (!(b instanceof FormData)) throw new Errore(400, "formato");
    const tipo = ["immagine", "pdf", "video"].includes(b.get("tipo")) ? b.get("tipo") : null; if (!tipo) throw new Errore(422, "validazione", { tipo: "obbligatorio" });
    const nome = "m-" + crypto.randomBytes(4).toString("hex");
    const file = []; let tot = 0;
    for (const [k, f] of b.entries()) {
      if (typeof f === "string" || !k.startsWith("file")) continue;
      const buf = Buffer.from(await f.arrayBuffer()); tot += buf.length;
      const mime = tipoFile(buf) || (buf.slice(0, 4).toString() === "RIFF" ? "image/webp" : null);
      file.push({ k, buf, mime });
    }
    if (!file.length) throw new Errore(422, "validazione", { file: "obbligatorio" });
    if (tot > 5.8 * 1024 * 1024) throw new Errore(413, "troppo_grande");
    const varianti = [];
    if (tipo === "immagine") {
      // erwartet file_<breite>_webp / file_<breite>_jpg (im Browser verkleinert)
      const per = {};
      for (const f of file) {
        const m = /^file_(\d{2,4})_(webp|jpg)$/.exec(f.k); if (!m) throw new Errore(422, "validazione", { file: "non_valido" });
        if ((m[2] === "webp" && f.mime !== "image/webp") || (m[2] === "jpg" && f.mime !== "image/jpeg")) throw new Errore(415, "tipo_file");
        (per[m[1]] ||= {})[m[2]] = f.buf;
      }
      for (const [w, v] of Object.entries(per)) {
        if (!v.webp || !v.jpg) throw new Errore(422, "validazione", { file: "incompleto" });
        const h8 = crypto.createHash("sha256").update(v.jpg).digest("hex").slice(0, 8);
        const fw = `${nome}-${w}-${h8}.webp`, fj = `${nome}-${w}-${h8}.jpg`;
        await salva("media/" + fw, v.webp, { mime: "image/webp" }); await salva("media/" + fj, v.jpg, { mime: "image/jpeg" });
        varianti.push({ w: Number(w), webp: fw, jpg: fj });
      }
      varianti.sort((a, c) => a.w - c.w);
    } else {
      const f = file[0], ok = tipo === "pdf" ? f.mime === "application/pdf" : f.mime === "video/mp4";
      if (!ok) throw new Errore(415, "tipo_file");
      const fn = `${nome}-${crypto.createHash("sha256").update(f.buf).digest("hex").slice(0, 8)}.${tipo === "pdf" ? "pdf" : "mp4"}`;
      await salva("media/" + fn, f.buf, { mime: f.mime }); varianti.push({ file: fn });
    }
    const larg = intero(b.get("larghezza")) || null, alt = intero(b.get("altezza")) || null;
    const r = await uno(`INSERT INTO media (nome, tipo, nome_originale, titolo, didascalia, categoria, larghezza, altezza, varianti, byte, generata, creato_da)
                         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [nome, tipo, testo(b.get("nome_originale"), 160) || null, JSON.stringify(lingue({ it: b.get("titolo_it"), de: b.get("titolo_de"), en: b.get("titolo_en") })), "{}",
       testo(b.get("categoria"), 40) || null, larg, alt, JSON.stringify(varianti), tot, b.get("generata") === "1", s.uid]);
    await registra(req, ctx, s, "media_caricato", "media", r.id, { nome, tipo, byte: tot });
    return { id: r.id, nome };
  }, "media.gestisci"],
  ["PATCH", "/media/:id", async ({ req, ctx, s, b, p }) => {
    const m = await uno("SELECT * FROM media WHERE id = $1", [intero(p.id)]); if (!m) throw new Errore(404, "non_trovato");
    await q("UPDATE media SET titolo = $2, didascalia = $3, categoria = $4, generata = $5 WHERE id = $1",
      [m.id, JSON.stringify(b.titolo !== undefined ? lingue(b.titolo) : m.titolo), JSON.stringify(b.didascalia !== undefined ? lingue(b.didascalia) : m.didascalia),
       b.categoria !== undefined ? testo(b.categoria, 40) || null : m.categoria, b.generata !== undefined ? !!b.generata : m.generata]);
    await registra(req, ctx, s, "media_modificato", "media", m.id);
    return { ok: true };
  }, "media.gestisci"],
  ["GET", "/media/:id/uso", async ({ p }) => {
    const m = await uno("SELECT nome FROM media WHERE id = $1", [intero(p.id)]); if (!m) throw new Errore(404, "non_trovato");
    return { usato_in: usoMedia(m.nome, await q("SELECT chiave, pubblicato, bozza FROM contenuti")) };
  }, "media.gestisci"],
  ["DELETE", "/media/:id", async ({ req, ctx, s, p }) => {
    const m = await uno("SELECT * FROM media WHERE id = $1", [intero(p.id)]); if (!m) throw new Errore(404, "non_trovato");
    const uso = usoMedia(m.nome, await q("SELECT chiave, pubblicato, bozza FROM contenuti"));
    if (uso.length) throw new Errore(409, "in_uso", { usato_in: uso.join(", ") });
    for (const v of m.varianti) for (const f of [v.webp, v.jpg, v.file].filter(Boolean)) await elimina("media/" + f).catch(() => {});
    await q("DELETE FROM media WHERE id = $1", [m.id]);
    await registra(req, ctx, s, "media_eliminato", "media", m.id, { nome: m.nome });
    return { ok: true };
  }, "media.gestisci"],
  ["GET", "/media-manifesto", async () => ({ media: await manifestoMedia() }), ""],
];
