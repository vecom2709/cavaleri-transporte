// Benutzer, Rollen, Protokoll, Einstellungen, Benachrichtigungen, Übersicht
import { q, uno } from "../db.mjs";
import { Errore, testo, intero, numero, emailValida } from "../http.mjs";
import { registra, puo } from "../accesso.mjs";
import { token, sha256, cifra } from "../sicurezza.mjs";
import { invia, configSmtp } from "../posta.mjs";

export const PERMESSI = ["panoramica", "richieste.vedi", "richieste.modifica", "clienti.vedi", "clienti.modifica", "clienti.esporta",
  "preventivi.vedi", "preventivi.modifica", "preventivi.approva", "preventivi.invia", "flotta.vedi", "flotta.modifica", "sedi.vedi", "sedi.modifica",
  "personale.vedi", "personale.modifica", "carriere.gestisci", "contenuti.modifica", "media.gestisci", "utenti.gestisci", "impostazioni.modifica", "registro.vedi", "service.gestisci"];
const SEDI = ["caltanissetta", "catania"];
const base = (req) => new URL(req.url).origin;

async function creaInvito(utenteId, tipo = "invito", giorni = 7) {
  const t = token(32);
  await q("UPDATE inviti SET usato_il = now() WHERE utente_id = $1 AND usato_il IS NULL", [utenteId]);
  await q("INSERT INTO inviti (id, utente_id, tipo, scade_il) VALUES ($1,$2,$3, now() + make_interval(days => $4))", [sha256(t), utenteId, tipo, giorni]);
  return t;
}
export { creaInvito };
async function ruoloAssegnabile(s, ruoloId) {
  const r = await uno("SELECT id, chiave FROM ruoli WHERE id = $1", [ruoloId]);
  if (!r) throw new Errore(422, "ruolo", { ruolo_id: "obbligatorio" });
  if (r.chiave === "superadmin" && s.ruolo !== "superadmin") throw new Errore(403, "permesso_negato");
  return r;
}

export default [
  ["GET", "/permessi", async () => ({ permessi: PERMESSI }), "utenti.gestisci"],
  ["GET", "/utenti", async () => ({
    utenti: await q(`SELECT u.id, u.email, u.nome, u.sede, u.lingua, u.stato, u.totp_attivo, u.ultimo_accesso, u.creato_il, u.ruolo_id, r.chiave AS ruolo, r.nome AS ruolo_nome
                       FROM utenti u JOIN ruoli r ON r.id = u.ruolo_id ORDER BY u.stato, u.nome`),
  }), "utenti.gestisci"],
  ["GET", "/utenti/elenco", async () => ({ utenti: await q("SELECT id, nome, sede FROM utenti WHERE stato = 'attivo' ORDER BY nome") }), ""],
  ["POST", "/utenti", async ({ req, ctx, s, b }) => {
    const email = testo(b.email, 200).toLowerCase(), nome = testo(b.nome, 120);
    const err = {}; if (!emailValida(email)) err.email = "non_valido"; if (!nome) err.nome = "obbligatorio";
    if (Object.keys(err).length) throw new Errore(422, "validazione", err);
    await ruoloAssegnabile(s, intero(b.ruolo_id));
    if (await uno("SELECT 1 FROM utenti WHERE email = $1", [email])) throw new Errore(409, "email_esistente", { email: "esistente" });
    const u = await uno("INSERT INTO utenti (email, nome, ruolo_id, sede, lingua) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [email, nome, intero(b.ruolo_id), SEDI.includes(b.sede) ? b.sede : null, ["it", "de", "en"].includes(b.lingua) ? b.lingua : "it"]);
    const t = await creaInvito(u.id);
    const link = `${base(req)}/gestione/#/invito/${t}`;
    let posta = { inviato: false, motivo: "smtp_mancante" };
    if (await configSmtp() || process.env.CAV_POSTA_LOCALE) {
      posta = await invia({ a: email, oggetto: "Invito – Cavaleri Business Center",
        testo: `Buongiorno ${nome},\n\nè stato creato un accesso al Cavaleri Business Center.\nImposta la tua password entro 7 giorni:\n${link}\n\nCavaleri S.r.l.` }).catch((e) => ({ inviato: false, motivo: e.message }));
    }
    await registra(req, ctx, s, "utente_creato", "utente", u.id, { email, ruolo_id: intero(b.ruolo_id) });
    return { id: u.id, link, posta };
  }, "utenti.gestisci"],
  ["PATCH", "/utenti/:id", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), u = await uno("SELECT u.*, r.chiave AS ruolo FROM utenti u JOIN ruoli r ON r.id = u.ruolo_id WHERE u.id = $1", [id]);
    if (!u) throw new Errore(404, "non_trovato");
    if (u.ruolo === "superadmin" && s.ruolo !== "superadmin") throw new Errore(403, "permesso_negato");
    const nuovo = { nome: b.nome != null ? testo(b.nome, 120) : u.nome, ruolo_id: b.ruolo_id != null ? intero(b.ruolo_id) : u.ruolo_id,
      sede: b.sede !== undefined ? (SEDI.includes(b.sede) ? b.sede : null) : u.sede, lingua: ["it", "de", "en"].includes(b.lingua) ? b.lingua : u.lingua,
      stato: ["attivo", "sospeso"].includes(b.stato) && u.stato !== "invitato" ? b.stato : u.stato };
    if (nuovo.ruolo_id !== u.ruolo_id) await ruoloAssegnabile(s, nuovo.ruolo_id);
    if (id === s.uid && (nuovo.stato === "sospeso" || nuovo.ruolo_id !== u.ruolo_id)) throw new Errore(422, "non_su_se_stessi");
    await q("UPDATE utenti SET nome=$2, ruolo_id=$3, sede=$4, lingua=$5, stato=$6, aggiornato_il=now() WHERE id=$1", [id, nuovo.nome, nuovo.ruolo_id, nuovo.sede, nuovo.lingua, nuovo.stato]);
    if (nuovo.stato === "sospeso") await q("DELETE FROM sessioni WHERE utente_id = $1", [id]);
    await registra(req, ctx, s, "utente_modificato", "utente", id, nuovo);
    return { ok: true };
  }, "utenti.gestisci"],
  ["POST", "/utenti/:id/invito", async ({ req, ctx, s, p }) => {
    const id = intero(p.id), u = await uno("SELECT u.id, u.email, u.nome, u.stato, r.chiave AS ruolo FROM utenti u JOIN ruoli r ON r.id = u.ruolo_id WHERE u.id = $1", [id]);
    if (!u) throw new Errore(404, "non_trovato");
    if (u.ruolo === "superadmin" && s.ruolo !== "superadmin") throw new Errore(403, "permesso_negato");
    const t = await creaInvito(id, u.stato === "invitato" ? "invito" : "reset", u.stato === "invitato" ? 7 : 1);
    await registra(req, ctx, s, "invito_rinnovato", "utente", id);
    return { link: `${base(req)}/gestione/#/invito/${t}` };
  }, "utenti.gestisci"],
  ["POST", "/utenti/:id/reset-2fa", async ({ req, ctx, s, p }) => {
    const id = intero(p.id), u = await uno("SELECT r.chiave AS ruolo FROM utenti u JOIN ruoli r ON r.id = u.ruolo_id WHERE u.id = $1", [id]);
    if (!u) throw new Errore(404, "non_trovato");
    if (u.ruolo === "superadmin" && s.ruolo !== "superadmin") throw new Errore(403, "permesso_negato");
    await q("UPDATE utenti SET totp_attivo = false, totp_segreto = NULL, totp_ultimo = NULL, codici_riserva = '[]' WHERE id = $1", [id]);
    await q("DELETE FROM sessioni WHERE utente_id = $1", [id]);
    await registra(req, ctx, s, "2fa_reimpostata", "utente", id);
    return { ok: true };
  }, "utenti.gestisci"],

  ["GET", "/ruoli", async () => ({ ruoli: await q("SELECT r.*, (SELECT count(*)::int FROM utenti u WHERE u.ruolo_id = r.id) AS utenti FROM ruoli r ORDER BY r.id") }), "utenti.gestisci"],
  ["POST", "/ruoli", async ({ req, ctx, s, b }) => {
    const nome = { it: testo(b.nome?.it, 80), de: testo(b.nome?.de, 80), en: testo(b.nome?.en, 80) };
    if (!nome.it) throw new Errore(422, "validazione", { nome: "obbligatorio" });
    const perm = (b.permessi || []).filter((x) => PERMESSI.includes(x));
    if (perm.some((x) => !puo(s, x))) throw new Errore(403, "permesso_negato"); // niemand vergibt Rechte, die er selbst nicht hat
    const chiave = "r_" + nome.it.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").slice(0, 30) + "_" + token(3).toLowerCase();
    const r = await uno("INSERT INTO ruoli (chiave, nome, permessi) VALUES ($1,$2,$3) RETURNING id", [chiave, nome, JSON.stringify(perm)]);
    await registra(req, ctx, s, "ruolo_creato", "ruolo", r.id, { nome, perm });
    return { id: r.id };
  }, "utenti.gestisci"],
  ["PATCH", "/ruoli/:id", async ({ req, ctx, s, b, p }) => {
    const r = await uno("SELECT * FROM ruoli WHERE id = $1", [intero(p.id)]);
    if (!r) throw new Errore(404, "non_trovato");
    if (r.chiave === "superadmin") throw new Errore(403, "permesso_negato");
    const nome = b.nome ? { it: testo(b.nome.it, 80) || r.nome.it, de: testo(b.nome.de, 80) || r.nome.de, en: testo(b.nome.en, 80) || r.nome.en } : r.nome;
    const perm = Array.isArray(b.permessi) ? b.permessi.filter((x) => PERMESSI.includes(x)) : r.permessi;
    if (perm.filter((x) => !r.permessi.includes(x)).some((x) => !puo(s, x))) throw new Errore(403, "permesso_negato");
    await q("UPDATE ruoli SET nome = $2, permessi = $3 WHERE id = $1", [r.id, nome, JSON.stringify(perm)]);
    await registra(req, ctx, s, "ruolo_modificato", "ruolo", r.id, { nome, perm });
    return { ok: true };
  }, "utenti.gestisci"],
  ["DELETE", "/ruoli/:id", async ({ req, ctx, s, p }) => {
    const r = await uno("SELECT r.*, (SELECT count(*)::int FROM utenti u WHERE u.ruolo_id = r.id) AS n FROM ruoli r WHERE id = $1", [intero(p.id)]);
    if (!r) throw new Errore(404, "non_trovato");
    if (r.sistema || r.n) throw new Errore(422, "ruolo_in_uso");
    await q("DELETE FROM ruoli WHERE id = $1", [r.id]);
    await registra(req, ctx, s, "ruolo_eliminato", "ruolo", r.id, { nome: r.nome });
    return { ok: true };
  }, "utenti.gestisci"],

  ["GET", "/registro", async ({ url }) => {
    const sp = url.searchParams, par = [], w = [];
    if (sp.get("utente")) { par.push(intero(sp.get("utente"))); w.push(`l.utente_id = $${par.length}`); }
    if (sp.get("entita")) { par.push(testo(sp.get("entita"), 40)); w.push(`l.entita = $${par.length}`); }
    if (sp.get("cerca")) { par.push(`%${testo(sp.get("cerca"), 80).toLowerCase()}%`); w.push(`(lower(l.azione) LIKE $${par.length} OR lower(coalesce(l.dettagli::text,'')) LIKE $${par.length})`); }
    const pagina = Math.max(1, intero(sp.get("pagina"), 1));
    par.push((pagina - 1) * 50);
    return { voci: await q(`SELECT l.id, l.il, l.azione, l.entita, l.entita_id, l.dettagli, l.ip, u.nome AS utente FROM registro l LEFT JOIN utenti u ON u.id = l.utente_id
                            ${w.length ? "WHERE " + w.join(" AND ") : ""} ORDER BY l.il DESC LIMIT 50 OFFSET $${par.length}`, par), pagina };
  }, "registro.vedi"],

  ["GET", "/impostazioni", async () => {
    const r = Object.fromEntries((await q("SELECT chiave, valore FROM impostazioni")).map((x) => [x.chiave, x.valore]));
    if (r.smtp) { r.smtp = { ...r.smtp, password: undefined, password_impostata: !!r.smtp.password }; }
    return r;
  }, "impostazioni.modifica"],
  ["PUT", "/impostazioni/:chiave", async ({ req, ctx, s, b, p }) => {
    const k = p.chiave;
    if (!["azienda", "preventivi", "smtp", "sicurezza", "notifiche", "carriere"].includes(k)) throw new Errore(404, "non_trovato");
    let v = {};
    if (k === "azienda") for (const f of ["ragione_sociale", "via", "zona", "cap", "citta", "provincia", "piva", "telefono", "email", "sito", "rea", "pec", "capitale", "whatsapp"]) v[f] = testo(b[f], 200);
    if (k === "preventivi") v = { prefisso: testo(b.prefisso, 8).replace(/[^A-Z0-9-]/gi, "").toUpperCase() || "CAV", iva_perc: Math.min(100, Math.max(0, numero(b.iva_perc, 22))),
      validita_giorni: Math.min(365, Math.max(1, intero(b.validita_giorni, 30))), pagamento: testo(b.pagamento, 500), note_standard: testo(b.note_standard, 2000),
      iva_note: (Array.isArray(b.iva_note) ? b.iva_note : []).map((x) => testo(x, 300)).filter(Boolean).slice(0, 10) };
    if (k === "smtp") {
      const vecchio = (await uno("SELECT valore FROM impostazioni WHERE chiave = 'smtp'"))?.valore || {};
      v = { host: testo(b.host, 200), porta: intero(b.porta, 465), utente: testo(b.utente, 200), mittente: testo(b.mittente, 200), nome_mittente: testo(b.nome_mittente, 120),
        password: b.password ? cifra(String(b.password)) : vecchio.password || "" };
    }
    if (k === "sicurezza") v = { "2fa_obbligatoria": true };
    if (k === "carriere") v = { conservazione_mesi: Math.min(36, Math.max(1, intero(b.conservazione_mesi, 12))), email_notifica: emailValida(testo(b.email_notifica, 200)) ? testo(b.email_notifica, 200) : "" };
    if (k === "notifiche") v = { email_sede_caltanissetta: testo(b.email_sede_caltanissetta, 200), email_sede_catania: testo(b.email_sede_catania, 200), conferma_cliente: !!b.conferma_cliente };
    await q("INSERT INTO impostazioni (chiave, valore) VALUES ($1,$2) ON CONFLICT (chiave) DO UPDATE SET valore = $2, aggiornato_il = now()", [k, v]);
    await registra(req, ctx, s, "impostazioni_modificate", "impostazioni", k, k === "smtp" ? { ...v, password: v.password ? "***" : "" } : v);
    return { ok: true };
  }, "impostazioni.modifica"],
  ["POST", "/impostazioni/smtp/prova", async ({ req, ctx, s, b }) => {
    const a = testo(b.a, 200) || s.email;
    if (!emailValida(a)) throw new Errore(422, "validazione", { a: "non_valido" });
    const r = await invia({ a, oggetto: "Prova – Cavaleri Business Center", testo: "Questa è un'e-mail di prova del Cavaleri Business Center." }).catch((e) => ({ inviato: false, motivo: String(e.message).slice(0, 200) }));
    await registra(req, ctx, s, "smtp_prova", "impostazioni", "smtp", { a, esito: r });
    return r;
  }, "impostazioni.modifica"],

  ["GET", "/notifiche", async ({ s }) => ({ notifiche: await q("SELECT * FROM notifiche WHERE utente_id = $1 ORDER BY creata_il DESC LIMIT 100", [s.uid]) }), ""],
  ["POST", "/notifiche/lette", async ({ s, b }) => {
    if (b.tutte) await q("UPDATE notifiche SET letta_il = now() WHERE utente_id = $1 AND letta_il IS NULL", [s.uid]);
    else await q("UPDATE notifiche SET letta_il = now() WHERE utente_id = $1 AND id = ANY($2::bigint[])", [s.uid, (b.ids || []).map((x) => intero(x)).filter(Boolean)]);
    return { ok: true };
  }, ""],

  ["GET", "/panoramica", async ({ s }) => {
    const sede = s.sede, ps = sede ? [sede] : [];
    const filtroSede = sede ? "AND (sede = $1 OR sede = 'indifferente' OR sede IS NULL)" : "";
    const conta = async (sql, p = []) => (await uno(sql, p)).n;
    const dati = {};
    if (puo(s, "richieste.vedi")) {
      dati.richieste_nuove = await conta(`SELECT count(*)::int AS n FROM richieste WHERE stato = 'nuova' ${filtroSede}`, ps);
      dati.richieste_aperte = await conta(`SELECT count(*)::int AS n FROM richieste WHERE stato IN ('nuova','in_lavorazione') ${filtroSede}`, ps);
      dati.ultime_richieste = await q(`SELECT id, rif, tipo, sede, stato, nome, azienda, creata_il FROM richieste WHERE true ${filtroSede} ORDER BY creata_il DESC LIMIT 6`, ps);
    }
    if (puo(s, "preventivi.vedi")) {
      dati.preventivi_aperti = await conta("SELECT count(*)::int AS n FROM preventivi WHERE stato IN ('bozza','da_approvare','approvato','inviato')");
      dati.da_approvare = await conta("SELECT count(*)::int AS n FROM preventivi WHERE stato = 'da_approvare'");
      dati.accettati_mese = await conta("SELECT count(*)::int AS n FROM preventivi WHERE stato = 'accettato' AND risposta_il >= date_trunc('month', now())");
      dati.valore_accettato_anno = (await uno("SELECT coalesce(sum(imponibile),0)::float AS v FROM preventivi WHERE stato = 'accettato' AND risposta_il >= date_trunc('year', now())")).v;
      dati.ultimi_preventivi = await q(`SELECT p.id, p.numero, p.stato, p.totale, p.creato_il, coalesce(c.ragione_sociale, c.nome) AS cliente FROM preventivi p LEFT JOIN clienti c ON c.id = p.cliente_id ORDER BY p.aggiornato_il DESC LIMIT 6`);
      dati.mesi = await q(`SELECT to_char(m, 'YYYY-MM') AS mese,
          (SELECT count(*)::int FROM preventivi WHERE date_trunc('month', creato_il) = m) AS preventivi,
          (SELECT count(*)::int FROM preventivi WHERE stato = 'accettato' AND date_trunc('month', risposta_il) = m) AS accettati,
          (SELECT count(*)::int FROM richieste WHERE date_trunc('month', creata_il) = m) AS richieste
        FROM generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') AS m ORDER BY m`);
    }
    if (puo(s, "clienti.vedi")) dati.clienti = await conta("SELECT count(*)::int AS n FROM clienti WHERE archiviato = false");
    if (puo(s, "flotta.vedi")) {
      dati.veicoli_attivi = await conta("SELECT count(*)::int AS n FROM veicoli WHERE stato = 'attivo'");
      dati.scadenze_veicoli = await q(`SELECT v.id, concat_ws(' ', v.marca, v.modello, v.targa) AS nome, x.campo, x.data FROM veicoli v,
          LATERAL (VALUES ('scad_revisione', v.scad_revisione), ('scad_assicurazione', v.scad_assicurazione), ('scad_bollo', v.scad_bollo), ('scad_tachigrafo', v.scad_tachigrafo), ('scad_atp', v.scad_atp), ('prossima_manutenzione', v.prossima_manutenzione)) AS x(campo, data)
          WHERE v.stato <> 'dismesso' AND x.data IS NOT NULL AND x.data <= current_date + 30 ORDER BY x.data LIMIT 8`);
    }
    if (puo(s, "personale.vedi")) dati.scadenze_personale = await q(`SELECT d.id, concat_ws(' ', d.nome, d.cognome) AS nome, x.campo, x.data FROM dipendenti d,
          LATERAL (VALUES ('scad_patente', d.scad_patente), ('scad_cqc', d.scad_cqc), ('scad_carta_tachigrafica', d.scad_carta_tachigrafica), ('scad_adr', d.scad_adr)) AS x(campo, data)
          WHERE d.attivo AND x.data IS NOT NULL AND x.data <= current_date + 30 ORDER BY x.data LIMIT 8`);
    if (puo(s, "carriere.gestisci")) dati.candidature_nuove = await conta("SELECT count(*)::int AS n FROM candidature WHERE stato = 'nuova'");
    dati.utenti_attivi = puo(s, "utenti.gestisci") ? await conta("SELECT count(*)::int AS n FROM utenti WHERE stato = 'attivo'") : undefined;
    return dati;
  }, "panoramica"],
];

// Erster Zugang (Vecom Design): nur solange es keinen Benutzer gibt und nur mit dem geheimen Wert CAV_SETUP.
import crypto from "node:crypto";
export const rotteSetup = [
  ["POST", "/setup", async ({ req, ctx, b }) => {
    const atteso = process.env.CAV_SETUP || "", dato = String(b.token || "");
    if (atteso.length < 24 || dato.length !== atteso.length || !crypto.timingSafeEqual(Buffer.from(dato), Buffer.from(atteso))) throw new Errore(404, "non_trovato");
    if ((await uno("SELECT count(*)::int AS n FROM utenti")).n > 0) throw new Errore(409, "gia_configurato");
    const email = testo(b.email, 200).toLowerCase(), nome = testo(b.nome, 120) || "Vecom Design";
    if (!emailValida(email)) throw new Errore(422, "validazione", { email: "non_valido" });
    const r = await uno("SELECT id FROM ruoli WHERE chiave = 'superadmin'");
    const u = await uno("INSERT INTO utenti (email, nome, ruolo_id) VALUES ($1,$2,$3) RETURNING id", [email, nome, r.id]);
    const t = await creaInvito(u.id, "invito", 2);
    await registra(req, ctx, null, "setup_iniziale", "utente", u.id, { email });
    return { link: `${base(req)}/gestione/#/invito/${t}` };
  }, "pubblico"],
];
