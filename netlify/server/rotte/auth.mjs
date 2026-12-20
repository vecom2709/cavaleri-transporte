// Anmeldung, Zwei-Faktor, Einladungen, Passwort
import QRCode from "qrcode";
import { q, uno, tx } from "../db.mjs";
import { Errore, cookieSessione, ip, testo, emailValida } from "../http.mjs";
import { sessione, DURATA_SESSIONE, registra, impostazione, puo } from "../accesso.mjs";
import { hashPassword, verificaPassword, passwordValida, token, sha256, cifra, decifra, nuovoSegretoTotp, verificaTotp, codiciRiserva } from "../sicurezza.mjs";

const MAX_TENTATIVI = 5, BLOCCO_MIN = 15;
async function nuovaSessione(req, ctx, uid, mfa) {
  const t = token(32);
  await q("INSERT INTO sessioni (id, utente_id, mfa_ok, scade_il, ip, agente) VALUES ($1,$2,$3, now() + make_interval(secs => $4), $5, $6)",
    [sha256(t), uid, mfa, DURATA_SESSIONE, ip(req, ctx), testo(req.headers.get("user-agent"), 200)]);
  return cookieSessione(req, t, DURATA_SESSIONE);
}
function profilo(s) {
  return { id: s.uid, email: s.email, nome: s.nome, sede: s.sede, lingua: s.lingua, ruolo: s.ruolo, ruolo_nome: s.ruolo_nome, permessi: s.permessi, totp_attivo: s.totp_attivo };
}

export default [
  ["POST", "/auth/login", async ({ req, ctx, b }) => {
    const email = testo(b.email, 200).toLowerCase(), pw = String(b.password || "");
    const cip = ip(req, ctx);
    const recenti = await uno("SELECT count(*)::int AS n FROM tentativi_accesso WHERE ok = false AND il > now() - interval '15 minutes' AND (ip = $1 OR email = $2)", [cip, email]);
    if (recenti.n >= 20) throw new Errore(429, "troppi_tentativi");
    const u = emailValida(email) ? await uno("SELECT id, password_hash, stato, bloccato_fino, totp_attivo, tentativi_falliti FROM utenti WHERE email = $1", [email]) : null;
    if (u?.bloccato_fino && new Date(u.bloccato_fino) > new Date()) throw new Errore(429, "account_bloccato");
    const ok = !!u && u.stato === "attivo" && verificaPassword(pw, u.password_hash);
    await q("INSERT INTO tentativi_accesso (email, ip, ok) VALUES ($1,$2,$3)", [email, cip, ok]);
    if (!ok) {
      if (u) {
        const n = u.tentativi_falliti + 1;
        await q("UPDATE utenti SET tentativi_falliti = $2::int, bloccato_fino = CASE WHEN $2::int >= $3::int THEN now() + make_interval(mins => $4::int) ELSE bloccato_fino END WHERE id = $1", [u.id, n, MAX_TENTATIVI, BLOCCO_MIN]);
      }
      throw new Errore(401, "credenziali");
    }
    await q("UPDATE utenti SET tentativi_falliti = 0, bloccato_fino = NULL WHERE id = $1", [u.id]);
    const cookie = await nuovaSessione(req, ctx, u.id, false);
    return { dati: { passo: u.totp_attivo ? "totp" : "configura_totp" }, headers: { "set-cookie": cookie } };
  }, "pubblico"],

  ["POST", "/auth/totp", async ({ req, ctx, sp, b }) => {
    const u = await uno("SELECT id, totp_segreto, totp_attivo, totp_ultimo, codici_riserva FROM utenti WHERE id = $1", [sp.uid]);
    if (!u.totp_attivo) throw new Errore(400, "totp_non_attivo");
    const recenti = await uno("SELECT count(*)::int AS n FROM tentativi_accesso WHERE ok = false AND il > now() - interval '15 minutes' AND email = $1", [sp.email]);
    if (recenti.n >= 10) throw new Errore(429, "troppi_tentativi");
    const codice = testo(b.codice, 20);
    const passo = verificaTotp(decifra(u.totp_segreto), codice, 1, u.totp_ultimo);
    let ok = passo > 0;
    if (ok) await q("UPDATE utenti SET totp_ultimo = $2 WHERE id = $1", [u.id, passo]);
    if (!ok && /^[0-9a-f]{5}-[0-9a-f]{5}$/i.test(codice)) {
      const h = sha256(codice.toLowerCase()), lista = u.codici_riserva || [];
      if (lista.includes(h)) { ok = true; await q("UPDATE utenti SET codici_riserva = $2 WHERE id = $1", [u.id, JSON.stringify(lista.filter((x) => x !== h))]); await registra(req, ctx, sp, "codice_riserva_usato", "utente", u.id); }
    }
    await q("INSERT INTO tentativi_accesso (email, ip, ok) VALUES ($1,$2,$3)", [sp.email, ip(req, ctx), ok]);
    if (!ok) throw new Errore(401, "codice");
    await q("UPDATE sessioni SET mfa_ok = true WHERE id = $1", [sp.id]);
    await q("UPDATE utenti SET ultimo_accesso = now() WHERE id = $1", [u.id]);
    await registra(req, ctx, sp, "accesso", "utente", u.id);
    return { ok: true };
  }, "sessione_parziale"],

  ["GET", "/auth/totp/configura", async ({ sp }) => {
    const u = await uno("SELECT id, email, totp_attivo FROM utenti WHERE id = $1", [sp.uid]);
    if (u.totp_attivo) throw new Errore(400, "totp_gia_attivo");
    const segreto = nuovoSegretoTotp();
    await q("UPDATE utenti SET totp_segreto = $2 WHERE id = $1 AND totp_attivo = false", [u.id, cifra(segreto)]);
    const uri = `otpauth://totp/${encodeURIComponent("Cavaleri:" + u.email)}?secret=${segreto}&issuer=${encodeURIComponent("Cavaleri Business Center")}&digits=6&period=30`;
    const svg = await QRCode.toString(uri, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0e1e36", light: "#ffffff" } });
    return { segreto, svg };
  }, "sessione_parziale"],

  ["POST", "/auth/totp/conferma", async ({ req, ctx, sp, b }) => {
    const u = await uno("SELECT id, totp_segreto, totp_attivo FROM utenti WHERE id = $1", [sp.uid]);
    if (u.totp_attivo || !u.totp_segreto) throw new Errore(400, "totp_gia_attivo");
    const passo = verificaTotp(decifra(u.totp_segreto), b.codice);
    if (!passo) throw new Errore(401, "codice");
    const codici = codiciRiserva();
    await q("UPDATE utenti SET totp_attivo = true, totp_ultimo = $3, codici_riserva = $2, ultimo_accesso = now() WHERE id = $1", [u.id, JSON.stringify(codici.map((c) => sha256(c))), passo]);
    await q("UPDATE sessioni SET mfa_ok = true WHERE id = $1", [sp.id]);
    await registra(req, ctx, sp, "2fa_attivata", "utente", u.id);
    return { codici };
  }, "sessione_parziale"],

  ["POST", "/auth/logout", async ({ req, ctx, sp }) => {
    await q("DELETE FROM sessioni WHERE id = $1", [sp.id]);
    await registra(req, ctx, sp, "uscita", "utente", sp.uid);
    return { dati: { ok: true }, headers: { "set-cookie": cookieSessione(req, "", 0) } };
  }, "sessione_parziale"],

  ["POST", "/auth/esci-ovunque", async ({ req, ctx, s }) => {
    await q("DELETE FROM sessioni WHERE utente_id = $1", [s.uid]);
    await registra(req, ctx, s, "uscita_ovunque", "utente", s.uid);
    return { dati: { ok: true }, headers: { "set-cookie": cookieSessione(req, "", 0) } };
  }, ""],

  ["GET", "/auth/io", async ({ req }) => {
    const s = await sessione(req);
    if (!s) return { autenticato: false };
    if (!s.mfa_ok) return { autenticato: false, passo: s.totp_attivo ? "totp" : "configura_totp", email: s.email };
    const n = await uno("SELECT count(*)::int AS n FROM notifiche WHERE utente_id = $1 AND letta_il IS NULL", [s.uid]);
    return { autenticato: true, utente: profilo(s), notifiche: n.n };
  }, "pubblico"],

  ["POST", "/auth/invito/verifica", async ({ b }) => {
    const r = await uno(`SELECT u.email, u.nome, i.tipo FROM inviti i JOIN utenti u ON u.id = i.utente_id WHERE i.id = $1 AND i.usato_il IS NULL AND i.scade_il > now()`, [sha256(testo(b.token, 100))]);
    if (!r) throw new Errore(404, "invito_non_valido");
    return r;
  }, "pubblico"],

  ["POST", "/auth/invito/accetta", async ({ req, ctx, b }) => {
    const id = sha256(testo(b.token, 100));
    const r = await uno(`SELECT i.utente_id, i.tipo, u.email, u.stato FROM inviti i JOIN utenti u ON u.id = i.utente_id WHERE i.id = $1 AND i.usato_il IS NULL AND i.scade_il > now()`, [id]);
    if (!r || r.stato === "sospeso") throw new Errore(404, "invito_non_valido");
    if (!passwordValida(String(b.password || ""), r.email)) throw new Errore(422, "password_debole");
    await tx(async (t) => {
      await t.q("UPDATE inviti SET usato_il = now() WHERE id = $1", [id]);
      await t.q("UPDATE utenti SET password_hash = $2, stato = 'attivo', tentativi_falliti = 0, bloccato_fino = NULL, aggiornato_il = now() WHERE id = $1", [r.utente_id, hashPassword(String(b.password))]);
      await t.q("DELETE FROM sessioni WHERE utente_id = $1", [r.utente_id]);
    });
    await registra(req, ctx, { uid: r.utente_id }, r.tipo === "reset" ? "password_reimpostata" : "invito_accettato", "utente", r.utente_id);
    const u = await uno("SELECT totp_attivo FROM utenti WHERE id = $1", [r.utente_id]);
    const cookie = await nuovaSessione(req, ctx, r.utente_id, false);
    return { dati: { passo: u.totp_attivo ? "totp" : "configura_totp" }, headers: { "set-cookie": cookie } };
  }, "pubblico"],

  ["POST", "/auth/password", async ({ req, ctx, s, b }) => {
    const u = await uno("SELECT password_hash FROM utenti WHERE id = $1", [s.uid]);
    if (!verificaPassword(String(b.attuale || ""), u.password_hash)) throw new Errore(401, "credenziali");
    if (!passwordValida(String(b.nuova || ""), s.email)) throw new Errore(422, "password_debole");
    await q("UPDATE utenti SET password_hash = $2, aggiornato_il = now() WHERE id = $1", [s.uid, hashPassword(String(b.nuova))]);
    await q("DELETE FROM sessioni WHERE utente_id = $1 AND id <> $2", [s.uid, s.id]);
    await registra(req, ctx, s, "password_cambiata", "utente", s.uid);
    return { ok: true };
  }, ""],

  ["POST", "/auth/riserva", async ({ req, ctx, s, b }) => {
    const u = await uno("SELECT totp_segreto, totp_ultimo FROM utenti WHERE id = $1", [s.uid]);
    const passo = verificaTotp(decifra(u.totp_segreto), b.codice, 1, u.totp_ultimo);
    if (!passo) throw new Errore(401, "codice");
    const codici = codiciRiserva();
    await q("UPDATE utenti SET codici_riserva = $2, totp_ultimo = $3 WHERE id = $1", [s.uid, JSON.stringify(codici.map((c) => sha256(c))), passo]);
    await registra(req, ctx, s, "codici_riserva_rigenerati", "utente", s.uid);
    return { codici };
  }, ""],

  ["PATCH", "/auth/profilo", async ({ req, ctx, s, b }) => {
    const lingua = ["it", "de", "en"].includes(b.lingua) ? b.lingua : s.lingua;
    await q("UPDATE utenti SET lingua = $2, aggiornato_il = now() WHERE id = $1", [s.uid, lingua]);
    return { ok: true };
  }, ""],
];
export { profilo, puo };
