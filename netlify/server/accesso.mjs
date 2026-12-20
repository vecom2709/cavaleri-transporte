// Sitzungen, Rechte, Änderungsprotokoll
import { q, uno } from "./db.mjs";
import { cookies, Errore, ip } from "./http.mjs";
import { sha256 } from "./sicurezza.mjs";

export const DURATA_SESSIONE = 12 * 3600;

export async function sessione(req) {
  const t = cookies(req).cav_s; if (!t || t.length < 20) return null;
  const s = await uno(`SELECT s.id, s.mfa_ok, s.scade_il, u.id AS uid, u.email, u.nome, u.sede, u.lingua, u.stato, u.totp_attivo,
                              r.chiave AS ruolo, r.permessi, r.nome AS ruolo_nome
                         FROM sessioni s JOIN utenti u ON u.id = s.utente_id JOIN ruoli r ON r.id = u.ruolo_id
                        WHERE s.id = $1 AND s.scade_il > now()`, [sha256(t)]);
  if (!s || s.stato !== "attivo") return null;
  q("UPDATE sessioni SET ultimo_uso = now() WHERE id = $1", [s.id]).catch(() => {});
  return s;
}
export const puo = (s, perm) => !!s && (s.permessi.includes("*") || s.permessi.includes(perm));
/** Angemeldet, Zwei-Faktor bestätigt und (optional) mit Recht `perm`. */
export async function richiedi(req, perm) {
  const s = await sessione(req);
  if (!s) throw new Errore(401, "non_autenticato");
  if (!s.mfa_ok) throw new Errore(401, "mfa_richiesta");
  if (perm && !puo(s, perm)) throw new Errore(403, "permesso_negato");
  return s;
}
export async function registra(req, ctx, s, azione, entita, entitaId, dettagli) {
  await q("INSERT INTO registro (utente_id, azione, entita, entita_id, dettagli, ip) VALUES ($1,$2,$3,$4,$5,$6)",
    [s?.uid || null, azione, entita || null, entitaId == null ? null : String(entitaId), dettagli ? JSON.stringify(dettagli) : null, ip(req, ctx)]);
}
export async function notifica(utenti, tipo, titolo, testo, link) {
  for (const id of new Set(utenti)) await q("INSERT INTO notifiche (utente_id, tipo, titolo, testo, link) VALUES ($1,$2,$3,$4,$5)", [id, tipo, titolo, testo || null, link || null]);
}
/** Aktive Benutzer mit Recht `perm`, optional nur für Standort `sede` (Benutzer ohne Standort erhalten alles). */
export async function utentiCon(perm, sede) {
  const righe = await q(`SELECT u.id, u.email, u.nome, u.sede, r.permessi FROM utenti u JOIN ruoli r ON r.id = u.ruolo_id WHERE u.stato = 'attivo'`);
  return righe.filter((u) => (u.permessi.includes("*") || u.permessi.includes(perm)) && (!sede || sede === "indifferente" || !u.sede || u.sede === sede));
}
export async function impostazione(chiave, def = {}) { const r = await uno("SELECT valore FROM impostazioni WHERE chiave = $1", [chiave]); return r ? { ...def, ...r.valore } : def; }
