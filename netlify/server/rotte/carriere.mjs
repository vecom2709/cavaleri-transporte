// Etappe 2: Karriere – Stellenangebote (IT/DE/EN) und Bewerbungen mit Lebenslauf (privat, befristet gespeichert)
import crypto from "node:crypto";
import { q, uno } from "../db.mjs";
import { Errore, testo, intero, emailValida, ip } from "../http.mjs";
import { registra, notifica, utentiCon, impostazione } from "../accesso.mjs";
import { salva, tipoFile } from "../archivio.mjs";
import { token as tokenCasuale, sha256 } from "../sicurezza.mjs";
import { invia } from "../posta.mjs";

const lingue = (v, max = 6000) => { const o = {}; for (const l of ["it", "de", "en"]) { const x = testo(v?.[l], max); if (x) o[l] = x; } return o; };
const CONTRATTI = ["tempo_indeterminato", "tempo_determinato", "stagionale", "apprendistato", "altro"];
export const STATI_CAND = ["nuova", "in_valutazione", "colloquio", "assunta", "scartata", "ritirata"];
const segreto = () => process.env.FORM_SECRET || process.env.SITE_ID || "cavaleri-preventivo";
const firma = (ts) => crypto.createHmac("sha256", segreto()).update(String(ts)).digest("hex").slice(0, 32);

function pulisciPosizione(b) {
  const v = { titolo: lingue(b.titolo, 160), descrizione: lingue(b.descrizione), requisiti: lingue(b.requisiti), offerta: lingue(b.offerta),
    sede: ["caltanissetta", "catania"].includes(b.sede) ? b.sede : null, tipo_contratto: CONTRATTI.includes(b.tipo_contratto) ? b.tipo_contratto : null,
    attiva: !!b.attiva, scade_il: /^\d{4}-\d{2}-\d{2}$/.test(b.scade_il || "") ? b.scade_il : null };
  if (!v.titolo.it) throw new Errore(422, "validazione", { titolo: "obbligatorio" });
  if (v.attiva && !v.descrizione.it) throw new Errore(422, "validazione", { descrizione: "obbligatorio" });
  return v;
}
const CONFERMA = {
  it: (n) => ({ oggetto: "Candidatura ricevuta – Cavaleri S.r.l.", testo: `Gentile ${n},\n\ngrazie per la sua candidatura. L'abbiamo ricevuta e la valuteremo con attenzione; la contatteremo se il suo profilo corrisponde alle nostre esigenze.\n\nCordiali saluti\nCavaleri S.r.l.` }),
  de: (n) => ({ oggetto: "Bewerbung erhalten – Cavaleri S.r.l.", testo: `Guten Tag ${n},\n\nvielen Dank für Ihre Bewerbung. Wir haben sie erhalten und prüfen sie sorgfältig; wir melden uns, wenn Ihr Profil zu uns passt.\n\nMit freundlichen Grüßen\nCavaleri S.r.l.` }),
  en: (n) => ({ oggetto: "Application received – Cavaleri S.r.l.", testo: `Dear ${n},\n\nthank you for your application. We have received it and will review it carefully; we will contact you if your profile matches our needs.\n\nKind regards\nCavaleri S.r.l.` }),
};

export default [
  // ---------- Verwaltung: Stellen
  ["GET", "/posizioni", async () => ({ posizioni: await q(`SELECT p.*, (SELECT count(*)::int FROM candidature c WHERE c.posizione_id = p.id) AS candidature,
      (SELECT count(*)::int FROM candidature c WHERE c.posizione_id = p.id AND c.stato = 'nuova') AS nuove FROM posizioni p ORDER BY p.attiva DESC, p.aggiornato_il DESC`) }), "carriere.gestisci"],
  ["POST", "/posizioni", async ({ req, ctx, s, b }) => {
    const v = pulisciPosizione(b);
    const r = await uno(`INSERT INTO posizioni (titolo, descrizione, requisiti, offerta, sede, tipo_contratto, attiva, pubblicata_il, scade_il, creato_da)
                         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`, [v.titolo, v.descrizione, v.requisiti, v.offerta, v.sede, v.tipo_contratto, v.attiva, v.attiva ? new Date() : null, v.scade_il, s.uid]);
    await registra(req, ctx, s, "posizione_creata", "posizione", r.id, { titolo: v.titolo.it, attiva: v.attiva });
    return { id: r.id };
  }, "carriere.gestisci"],
  ["PATCH", "/posizioni/:id", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), alt = await uno("SELECT * FROM posizioni WHERE id = $1", [id]); if (!alt) throw new Errore(404, "non_trovato");
    const v = pulisciPosizione({ ...alt, ...b });
    await q(`UPDATE posizioni SET titolo=$2, descrizione=$3, requisiti=$4, offerta=$5, sede=$6, tipo_contratto=$7, attiva=$8, scade_il=$9,
               pubblicata_il = CASE WHEN $8 AND pubblicata_il IS NULL THEN now() ELSE pubblicata_il END, aggiornato_il = now() WHERE id = $1`,
      [id, v.titolo, v.descrizione, v.requisiti, v.offerta, v.sede, v.tipo_contratto, v.attiva, v.scade_il]);
    await registra(req, ctx, s, "posizione_modificata", "posizione", id, { attiva: v.attiva });
    return { ok: true };
  }, "carriere.gestisci"],
  ["DELETE", "/posizioni/:id", async ({ req, ctx, s, p }) => {
    const r = await uno("DELETE FROM posizioni WHERE id = $1 RETURNING titolo", [intero(p.id)]); if (!r) throw new Errore(404, "non_trovato");
    await registra(req, ctx, s, "posizione_eliminata", "posizione", intero(p.id), { titolo: r.titolo?.it });
    return { ok: true };
  }, "carriere.gestisci"],

  // ---------- Verwaltung: Bewerbungen
  ["GET", "/candidature", async ({ url }) => {
    const sp = url.searchParams, par = []; let w = "WHERE true";
    if (sp.get("stato")) { par.push(testo(sp.get("stato"), 20)); w += ` AND c.stato = $${par.length}`; }
    if (sp.get("posizione")) { if (sp.get("posizione") === "spontanee") w += " AND c.posizione_id IS NULL"; else { par.push(intero(sp.get("posizione"))); w += ` AND c.posizione_id = $${par.length}`; } }
    return { candidature: await q(`SELECT c.id, c.nome, c.email, c.telefono, c.stato, c.valutazione, c.creato_il, c.conserva_fino, c.posizione_id, p.titolo AS posizione
      FROM candidature c LEFT JOIN posizioni p ON p.id = c.posizione_id ${w} ORDER BY c.creato_il DESC LIMIT 500`, par) };
  }, "carriere.gestisci"],
  ["GET", "/candidature/:id", async ({ p }) => {
    const c = await uno("SELECT c.*, p.titolo AS posizione FROM candidature c LEFT JOIN posizioni p ON p.id = c.posizione_id WHERE c.id = $1", [intero(p.id)]); if (!c) throw new Errore(404, "non_trovato");
    const documenti = await q("SELECT id, nome, mime, byte, creato_il FROM documenti WHERE ambito = 'candidatura' AND ambito_id = $1 ORDER BY id", [c.id]);
    return { candidatura: c, documenti };
  }, "carriere.gestisci"],
  ["PATCH", "/candidature/:id", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), c = await uno("SELECT * FROM candidature WHERE id = $1", [id]); if (!c) throw new Errore(404, "non_trovato");
    const stato = STATI_CAND.includes(b.stato) ? b.stato : c.stato;
    const val = b.valutazione === undefined ? c.valutazione : Math.min(5, Math.max(0, intero(b.valutazione, 0))) || null;
    const note = b.note_interne === undefined ? c.note_interne : testo(b.note_interne, 5000) || null;
    await q("UPDATE candidature SET stato=$2, valutazione=$3, note_interne=$4, aggiornato_il=now() WHERE id=$1", [id, stato, val, note]);
    await registra(req, ctx, s, "candidatura_modificata", "candidatura", id, { stato });
    return { ok: true };
  }, "carriere.gestisci"],
  ["DELETE", "/candidature/:id", async ({ req, ctx, s, p }) => {
    const { eliminaCandidatura } = await import("../scadenze.mjs");
    if (!(await eliminaCandidatura(intero(p.id)))) throw new Errore(404, "non_trovato");
    await registra(req, ctx, s, "candidatura_eliminata", "candidatura", intero(p.id));
    return { ok: true };
  }, "carriere.gestisci"],

  // ---------- Öffentlich
  ["GET", "/pubblico/posizioni", async () => ({
    posizioni: await q(`SELECT id, titolo, descrizione, requisiti, offerta, sede, tipo_contratto, pubblicata_il, scade_il FROM posizioni
                         WHERE attiva AND (scade_il IS NULL OR scade_il >= current_date) ORDER BY pubblicata_il DESC NULLS LAST, id DESC`),
  }), "pubblico"],
  ["POST", "/pubblico/candidatura", async ({ req, ctx, b }) => {
    if (!(b instanceof FormData)) throw new Errore(400, "formato");
    const g = (k, m = 300) => testo(b.get(k), m);
    if (g("sito_web")) return { ok: true }; // Honeypot
    const [ts, sig] = g("token", 80).split(".");
    const eta = Date.now() / 1000 - Number(ts); // Zeitstempel in Sekunden (wie /api/preventivo)
    if (!ts || sig !== firma(ts) || eta < 3 || eta > 6 * 3600) throw new Errore(400, "token");
    const chiave = "cand:" + sha256(ip(req, ctx) + segreto()).slice(0, 32);
    if ((await uno("SELECT count(*)::int AS n FROM limiti WHERE chiave = $1 AND il > now() - interval '1 hour'", [chiave])).n >= 4) throw new Errore(429, "limite");
    const lingua = ["it", "de", "en"].includes(g("lingua")) ? g("lingua") : "it";
    const v = { nome: g("nome", 120), email: g("email", 200).toLowerCase(), telefono: g("telefono", 40), messaggio: g("messaggio", 3000), posizione_id: intero(g("posizione_id")) || null };
    const err = {};
    if (!v.nome) err.nome = "obbligatorio"; if (!emailValida(v.email)) err.email = v.email ? "email" : "obbligatorio";
    if (g("privacy") !== "1") err.privacy = "privacy";
    const cv = b.get("cv");
    let file = null;
    if (cv && typeof cv !== "string" && cv.size > 0) {
      if (cv.size > 5 * 1024 * 1024) err.cv = "file_peso";
      else { const buf = Buffer.from(await cv.arrayBuffer()); const mime = tipoFile(buf); if (!["application/pdf", "application/zip", "application/msword"].includes(mime)) err.cv = "file_tipo"; else file = { buf, mime, nome: testo(cv.name, 120) || "cv" }; }
    } else err.cv = "obbligatorio";
    if (Object.keys(err).length) throw new Errore(422, "validazione", err);
    if (v.posizione_id && !(await uno("SELECT 1 FROM posizioni WHERE id = $1 AND attiva", [v.posizione_id]))) v.posizione_id = null;
    const imp = await impostazione("carriere", { conservazione_mesi: 12 });
    const mesi = Math.min(36, Math.max(1, intero(imp.conservazione_mesi, 12)));
    const c = await uno(`INSERT INTO candidature (posizione_id, nome, email, telefono, lingua, messaggio, consenso_il, conserva_fino)
                         VALUES ($1,$2,$3,$4,$5,$6,now(), (current_date + make_interval(months => $7::int))::date) RETURNING id`,
      [v.posizione_id, v.nome, v.email, v.telefono || null, lingua, v.messaggio || null, mesi]);
    const chiaveBlob = `candidatura/${c.id}/${tokenCasuale(8)}-${file.nome.replace(/[^\w.-]+/g, "_").slice(0, 80)}`;
    await salva(chiaveBlob, file.buf, { mime: file.mime });
    await q("INSERT INTO documenti (ambito, ambito_id, nome, mime, byte, chiave_blob) VALUES ('candidatura', $1, $2, $3, $4, $5)", [c.id, file.nome, file.mime, file.buf.length, chiaveBlob]);
    await q("INSERT INTO limiti (chiave) VALUES ($1)", [chiave]);
    const pos = v.posizione_id ? (await uno("SELECT titolo FROM posizioni WHERE id = $1", [v.posizione_id]))?.titolo?.it : null;
    await notifica((await utentiCon("carriere.gestisci")).map((u) => u.id), "candidatura", `Nuova candidatura: ${v.nome}`, pos || "Candidatura spontanea", `#/carriere/candidature/${c.id}`);
    await registra(req, ctx, null, "candidatura_ricevuta", "candidatura", c.id, { posizione: pos });
    if (imp.email_notifica && emailValida(imp.email_notifica)) await invia({ a: imp.email_notifica, oggetto: `Nuova candidatura – ${v.nome}`, testo: `${pos || "Candidatura spontanea"}\n\nAprire il Business Center per i dettagli.` }).catch(() => {});
    const m = CONFERMA[lingua](v.nome);
    const conf = await invia({ a: v.email, oggetto: m.oggetto, testo: m.testo }).catch(() => ({ inviato: false }));
    return { ok: true, conferma_email: !!conf.inviato };
  }, "pubblico"],
];
