// Vecom Service Center: Systemzustand, Fehlerprotokoll, Sicherungen, Supportanfragen
import zlib from "node:zlib";
import { q, uno } from "../db.mjs";
import { Errore, testo, intero, emailValida } from "../http.mjs";
import { registra, puo, notifica, utentiCon, impostazione } from "../accesso.mjs";
import { leggi, elenco } from "../archivio.mjs";
import { eseguiBackup, ripristina, TABELLE } from "../backup.mjs";
import { invia, configSmtp } from "../posta.mjs";

export default [
  ["GET", "/service/info", async () => {
    const sv = await impostazione("servizio", { contratto: "", email_supporto: "kontakt@vecom-design.it" });
    return { versione: { commit: (process.env.COMMIT_REF || "").slice(0, 7) || null, deploy: process.env.DEPLOY_ID || null, contesto: process.env.CONTEXT || (process.env.CAV_BUILD_LOCALE ? "locale" : null) },
      contratto: sv.contratto || "", email_supporto: sv.email_supporto };
  }, ""],
  ["GET", "/service/stato", async () => {
    const t0 = Date.now(); await q("SELECT 1"); const latenza = Date.now() - t0;
    const conteggi = {};
    for (const t of [...TABELLE, "contenuti", "media", "supporto"]) conteggi[t] = (await uno(`SELECT count(*)::int AS n FROM ${t}`)).n;
    const ultimoBackup = await uno("SELECT il, entita_id AS chiave, dettagli FROM registro WHERE azione = 'backup_eseguito' ORDER BY il DESC LIMIT 1");
    const errori24 = (await uno("SELECT count(*)::int AS n FROM errori WHERE il > now() - interval '24 hours'")).n;
    const config = {
      chiave_cifratura: (process.env.CAV_CHIAVE || "").length >= 32, setup_iniziale: !!process.env.CAV_SETUP, posta_smtp: !!(await configSmtp()),
      pubblicazione: !!(process.env.CAV_BUILD_HOOK || process.env.CAV_BUILD_LOCALE), anteprima: !!(process.env.CAV_BUILD_HOOK_ANTEPRIMA || process.env.CAV_BUILD_LOCALE),
      export_contenuti: (process.env.CAV_EXPORT_TOKEN || "").length >= 24, notifiche_deploy: (process.env.CAV_WEBHOOK_SECRET || "").length >= 16, modulo_token: !!process.env.FORM_SECRET,
    };
    return { ok: true, latenza_db_ms: latenza, conteggi, ultimo_backup: ultimoBackup, errori_24h: errori24, config,
      pubblicazioni: await q("SELECT p.id, p.tipo, p.stato, p.il, p.fine_il, u.nome AS utente FROM pubblicazioni p LEFT JOIN utenti u ON u.id = p.utente_id ORDER BY p.il DESC LIMIT 10") };
  }, "service.gestisci"],
  ["GET", "/service/errori", async () => ({ errori: await q("SELECT * FROM errori ORDER BY il DESC LIMIT 200") }), "service.gestisci"],
  ["DELETE", "/service/errori", async ({ req, ctx, s }) => { await q("DELETE FROM errori"); await registra(req, ctx, s, "errori_svuotati", "sistema"); return { ok: true }; }, "service.gestisci"],
  ["GET", "/service/backup", async () => ({ backup: (await elenco("backup/")).filter((k) => k.endsWith(".json.gz")).sort().reverse().map((k) => ({ nome: k.replace("backup/", "") })) }), "service.gestisci"],
  ["POST", "/service/backup", async ({ req, ctx, s }) => { const r = await eseguiBackup(); await registra(req, ctx, s, "backup_manuale", "sistema", r.chiave); return r; }, "service.gestisci"],
  ["GET", "/service/backup/:nome", async ({ req, ctx, s, p }) => {
    const n = testo(p.nome, 60); if (!/^db-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n)) throw new Errore(404, "non_trovato");
    const buf = await leggi("backup/" + n); if (!buf) throw new Errore(404, "non_trovato");
    await registra(req, ctx, s, "backup_scaricato", "sistema", n);
    return new Response(buf, { headers: { "content-type": "application/gzip", "content-disposition": `attachment; filename="cavaleri-${n}"`, "cache-control": "no-store" } });
  }, "service.gestisci"],
  ["POST", "/service/ripristino", async ({ req, ctx, s, b }) => {
    const n = testo(b.nome, 60); if (!/^db-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(n)) throw new Errore(404, "non_trovato");
    if (b.conferma !== "RIPRISTINA") throw new Errore(422, "validazione", { conferma: "obbligatorio" });
    const buf = await leggi("backup/" + n); if (!buf) throw new Errore(404, "non_trovato");
    await eseguiBackup(); // Sicherheitskopie des aktuellen Stands vor dem Zurückspielen
    await ripristina(JSON.parse(zlib.gunzipSync(buf).toString()));
    await q("INSERT INTO registro (azione, entita, entita_id, dettagli) VALUES ('backup_ripristinato', 'sistema', $1, $2)", [n, JSON.stringify({ da: s.email })]);
    return { ok: true };
  }, "service.gestisci"],

  // ---------- Supportanfragen an Vecom Design
  ["GET", "/supporto", async ({ s }) => ({ richieste: await q(`SELECT t.*, u.nome AS utente FROM supporto t LEFT JOIN utenti u ON u.id = t.utente_id
      ${puo(s, "service.gestisci") ? "" : "WHERE t.utente_id = $1"} ORDER BY t.creato_il DESC LIMIT 200`, puo(s, "service.gestisci") ? [] : [s.uid]) }), ""],
  ["POST", "/supporto", async ({ req, ctx, s, b }) => {
    const v = { oggetto: testo(b.oggetto, 160), testo: testo(b.testo, 5000), priorita: ["bassa", "normale", "alta", "urgente"].includes(b.priorita) ? b.priorita : "normale", pagina: testo(b.pagina, 200) || null };
    const err = {}; if (!v.oggetto) err.oggetto = "obbligatorio"; if (!v.testo) err.testo = "obbligatorio"; if (Object.keys(err).length) throw new Errore(422, "validazione", err);
    const r = await uno("INSERT INTO supporto (oggetto, testo, priorita, pagina, utente_id) VALUES ($1,$2,$3,$4,$5) RETURNING id", [v.oggetto, v.testo, v.priorita, v.pagina, s.uid]);
    await notifica((await utentiCon("service.gestisci")).map((u) => u.id).filter((id) => id !== s.uid), "supporto", `Supporto: ${v.oggetto}`, `${s.nome} · ${v.priorita}`, "#/service");
    const sv = await impostazione("servizio", { email_supporto: "kontakt@vecom-design.it" });
    let posta = { inviato: false };
    if (emailValida(sv.email_supporto)) posta = await invia({ a: sv.email_supporto, oggetto: `[Cavaleri Business Center] ${v.priorita.toUpperCase()} – ${v.oggetto}`, testo: `${v.testo}\n\nDa: ${s.nome} <${s.email}>\nPagina: ${v.pagina || "–"}\nRichiesta n. ${r.id}`, rispondiA: s.email }).catch(() => ({ inviato: false }));
    await registra(req, ctx, s, "supporto_richiesto", "supporto", r.id, { priorita: v.priorita });
    return { id: r.id, email: !!posta.inviato || !!posta.locale };
  }, ""],
  ["PATCH", "/supporto/:id", async ({ req, ctx, s, b, p }) => {
    const t = await uno("SELECT * FROM supporto WHERE id = $1", [intero(p.id)]); if (!t) throw new Errore(404, "non_trovato");
    const stato = ["aperta", "in_lavorazione", "risolta", "chiusa"].includes(b.stato) ? b.stato : t.stato;
    const risposta = b.risposta !== undefined ? testo(b.risposta, 5000) || null : t.risposta;
    await q("UPDATE supporto SET stato = $2, risposta = $3, aggiornato_il = now() WHERE id = $1", [t.id, stato, risposta]);
    if (t.utente_id && t.utente_id !== s.uid) await notifica([t.utente_id], "supporto", `Supporto aggiornato: ${t.oggetto}`, stato, "#/service");
    await registra(req, ctx, s, "supporto_aggiornato", "supporto", t.id, { stato });
    return { ok: true };
  }, "service.gestisci"],
];
