// Anfragezentrum, Kunden, Kontakte, Verlauf, Dokumente
import { q, uno, tx } from "../db.mjs";
import { Errore, testo, intero, emailValida } from "../http.mjs";
import { registra, puo } from "../accesso.mjs";
import { salva, leggi, elimina, tipoFile } from "../archivio.mjs";
import { token } from "../sicurezza.mjs";
import { nuovoPreventivo } from "./preventivi.mjs";

const STATI_R = ["nuova", "in_lavorazione", "preventivo", "chiusa", "archiviata"];
const CAMPI_C = ["tipo", "ragione_sociale", "nome", "piva", "codice_fiscale", "sdi", "pec", "email", "telefono", "indirizzo", "cap", "citta", "provincia", "paese", "lingua", "note"];
function pulisciCliente(b) {
  const v = {};
  for (const k of CAMPI_C) v[k] = testo(b[k], k === "note" ? 5000 : 200) || null;
  v.tipo = v.tipo === "privato" ? "privato" : "azienda"; v.lingua = ["it", "de", "en"].includes(v.lingua) ? v.lingua : "it";
  v.etichette = JSON.stringify((Array.isArray(b.etichette) ? b.etichette : []).map((x) => testo(x, 40)).filter(Boolean).slice(0, 20));
  const err = {};
  if (!v.ragione_sociale && !v.nome) err.nome = "obbligatorio";
  if (v.email && !emailValida(v.email)) err.email = "non_valido";
  if (Object.keys(err).length) throw new Errore(422, "validazione", err);
  return v;
}
const filtroSede = (s, par) => { if (!s.sede) return ""; par.push(s.sede); return ` AND (r.sede = $${par.length} OR r.sede = 'indifferente' OR r.sede IS NULL)`; };
async function richiestaVisibile(s, id) {
  const r = await uno("SELECT * FROM richieste WHERE id = $1", [id]);
  if (!r) throw new Errore(404, "non_trovato");
  if (s.sede && r.sede && r.sede !== "indifferente" && r.sede !== s.sede) throw new Errore(403, "permesso_negato");
  return r;
}
const permAmbito = { cliente: ["clienti.vedi", "clienti.modifica"], richiesta: ["richieste.vedi", "richieste.modifica"], preventivo: ["preventivi.vedi", "preventivi.modifica"],
  veicolo: ["flotta.vedi", "flotta.modifica"], dipendente: ["personale.vedi", "personale.modifica"], candidatura: ["carriere.gestisci", "carriere.gestisci"], sede: ["sedi.vedi", "sedi.modifica"] };

export default [
  // ---------- Anfragen
  ["GET", "/richieste", async ({ s, url }) => {
    const sp = url.searchParams, par = []; let w = "WHERE true";
    if (STATI_R.includes(sp.get("stato"))) { par.push(sp.get("stato")); w += ` AND r.stato = $${par.length}`; } else if (sp.get("stato") !== "tutte") w += " AND r.stato <> 'archiviata'";
    if (sp.get("tipo")) { par.push(testo(sp.get("tipo"), 20)); w += ` AND r.tipo = $${par.length}`; }
    if (sp.get("sede")) { par.push(testo(sp.get("sede"), 20)); w += ` AND r.sede = $${par.length}`; }
    if (sp.get("cerca")) { par.push(`%${testo(sp.get("cerca"), 80).toLowerCase()}%`); w += ` AND lower(r.rif || ' ' || coalesce(r.nome,'') || ' ' || coalesce(r.azienda,'') || ' ' || coalesce(r.email,'') || ' ' || r.dati::text) LIKE $${par.length}`; }
    w += filtroSede(s, par);
    return { richieste: await q(`SELECT r.id, r.rif, r.tipo, r.sede, r.stato, r.priorita, r.nome, r.azienda, r.email, r.telefono, r.creata_il, r.cliente_id, u.nome AS assegnata
                                   FROM richieste r LEFT JOIN utenti u ON u.id = r.assegnata_a ${w} ORDER BY r.creata_il DESC LIMIT 300`, par) };
  }, "richieste.vedi"],
  ["GET", "/richieste/:id", async ({ s, p }) => {
    const r = await richiestaVisibile(s, intero(p.id));
    const documenti = await q("SELECT id, nome, mime, byte, creato_il FROM documenti WHERE ambito = 'richiesta' AND ambito_id = $1 ORDER BY id", [r.id]);
    const preventivi = await q("SELECT id, numero, stato, totale FROM preventivi WHERE richiesta_id = $1 ORDER BY id", [r.id]);
    const cliente = r.cliente_id ? await uno("SELECT id, ragione_sociale, nome FROM clienti WHERE id = $1", [r.cliente_id]) : null;
    return { richiesta: r, documenti, preventivi, cliente };
  }, "richieste.vedi"],
  ["POST", "/richieste", async ({ req, ctx, s, b }) => {
    const tipo = ["trasporto", "logistica", "edilizia", "contatto"].includes(b.tipo) ? b.tipo : "contatto";
    if (!testo(b.nome) && !testo(b.azienda)) throw new Errore(422, "validazione", { nome: "obbligatorio" });
    if (testo(b.email) && !emailValida(testo(b.email))) throw new Errore(422, "validazione", { email: "non_valido" });
    const rif = "CAV-M" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + "-" + token(3).toUpperCase().replace(/[^A-Z0-9]/g, "X");
    const r = await uno(`INSERT INTO richieste (rif, tipo, sede, nome, azienda, email, telefono, fonte, dati, assegnata_a) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [rif, tipo, ["caltanissetta", "catania", "indifferente"].includes(b.sede) ? b.sede : null, testo(b.nome, 120) || null, testo(b.azienda, 160) || null, testo(b.email, 200) || null,
       testo(b.telefono, 40) || null, ["telefono", "email", "manuale"].includes(b.fonte) ? b.fonte : "manuale", JSON.stringify({ note: testo(b.descrizione, 5000) }), s.uid]);
    await registra(req, ctx, s, "richiesta_creata", "richiesta", r.id, { rif });
    return { id: r.id };
  }, "richieste.modifica"],
  ["PATCH", "/richieste/:id", async ({ req, ctx, s, b, p }) => {
    const r = await richiestaVisibile(s, intero(p.id));
    const v = { stato: STATI_R.includes(b.stato) ? b.stato : r.stato, priorita: ["bassa", "normale", "alta", "urgente"].includes(b.priorita) ? b.priorita : r.priorita,
      assegnata_a: b.assegnata_a !== undefined ? (intero(b.assegnata_a) || null) : r.assegnata_a, note_interne: b.note_interne !== undefined ? testo(b.note_interne, 5000) : r.note_interne,
      cliente_id: b.cliente_id !== undefined ? (intero(b.cliente_id) || null) : r.cliente_id };
    await q("UPDATE richieste SET stato=$2, priorita=$3, assegnata_a=$4, note_interne=$5, cliente_id=$6, aggiornata_il=now() WHERE id=$1", [r.id, v.stato, v.priorita, v.assegnata_a, v.note_interne, v.cliente_id]);
    await registra(req, ctx, s, "richiesta_modificata", "richiesta", r.id, v);
    return { ok: true };
  }, "richieste.modifica"],
  ["POST", "/richieste/:id/cliente", async ({ req, ctx, s, p }) => {
    const r = await richiestaVisibile(s, intero(p.id));
    if (r.cliente_id) return { cliente_id: r.cliente_id };
    if (!puo(s, "clienti.modifica")) throw new Errore(403, "permesso_negato");
    const d = r.dati || {};
    const c = await uno(`INSERT INTO clienti (tipo, ragione_sociale, nome, email, telefono, citta, lingua, creato_da) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [r.azienda ? "azienda" : "privato", r.azienda, r.nome, r.email, r.telefono, testo(d.citta, 120) || null, r.lingua || "it", s.uid]);
    await q("UPDATE richieste SET cliente_id = $2, aggiornata_il = now() WHERE id = $1", [r.id, c.id]);
    await q("INSERT INTO comunicazioni (cliente_id, utente_id, tipo, testo, rif_tipo, rif_id) VALUES ($1,$2,'sistema',$3,'richiesta',$4)", [c.id, s.uid, `Cliente creato dalla richiesta ${r.rif}`, r.id]);
    await registra(req, ctx, s, "cliente_creato", "cliente", c.id, { da_richiesta: r.rif });
    return { cliente_id: c.id };
  }, "richieste.modifica"],
  ["POST", "/richieste/:id/preventivo", async ({ req, ctx, s, p }) => {
    if (!puo(s, "preventivi.modifica")) throw new Errore(403, "permesso_negato");
    const r = await richiestaVisibile(s, intero(p.id));
    const d = r.dati || {};
    const tr = r.tipo === "trasporto" ? { partenza: d.partenza, destinazione: d.destinazione, data_ritiro: d.data_ritiro, merce: d.merce, peso: d.peso,
      quantita: [d.pallet ? `${d.pallet} pallet` : "", d.misure].filter(Boolean).join(" · "), modalita: d.carico } : r.tipo === "logistica" ? { merce: d.merce_log, quantita: d.quantita_log, modalita: d.servizio_log } : {};
    const oggetto = r.tipo === "trasporto" ? `Trasporto ${d.partenza || ""} – ${d.destinazione || ""}`.trim() : r.tipo === "logistica" ? `Servizio di magazzino e logistica${r.sede && r.sede !== "indifferente" ? " – sede di " + r.sede[0].toUpperCase() + r.sede.slice(1) : ""}` : r.tipo === "edilizia" ? "Fornitura materiale edile" : "Preventivo";
    const righe = r.tipo === "edilizia" && d.prodotti ? String(d.prodotti).split(",").map((x) => ({ descrizione: x.trim(), quantita: 1, unita: "", prezzo: 0, sconto_perc: 0 })) : [{ descrizione: oggetto, quantita: 1, unita: "", prezzo: 0, sconto_perc: 0 }];
    const id = await nuovoPreventivo(s, { cliente_id: r.cliente_id, richiesta_id: r.id, lingua: r.lingua, sede: r.sede, oggetto, trasporto: tr, righe });
    await q("UPDATE richieste SET stato = 'preventivo', aggiornata_il = now() WHERE id = $1", [r.id]);
    await registra(req, ctx, s, "preventivo_da_richiesta", "richiesta", r.id, { preventivo_id: id });
    return { preventivo_id: id };
  }, "richieste.modifica"],

  // ---------- Kunden
  ["GET", "/clienti", async ({ url }) => {
    const sp = url.searchParams, par = []; let w = `WHERE c.archiviato = ${sp.get("archiviati") === "1" ? "true" : "false"}`;
    if (sp.get("tipo")) { par.push(sp.get("tipo") === "privato" ? "privato" : "azienda"); w += ` AND c.tipo = $${par.length}`; }
    if (sp.get("cerca")) { par.push(`%${testo(sp.get("cerca"), 80).toLowerCase()}%`); w += ` AND lower(coalesce(c.ragione_sociale,'') || ' ' || coalesce(c.nome,'') || ' ' || coalesce(c.email,'') || ' ' || coalesce(c.piva,'') || ' ' || coalesce(c.citta,'') || ' ' || coalesce(c.telefono,'')) LIKE $${par.length}`; }
    return { clienti: await q(`SELECT c.id, c.tipo, c.ragione_sociale, c.nome, c.email, c.telefono, c.citta, c.piva, c.etichette, c.aggiornato_il,
                                      (SELECT count(*)::int FROM preventivi p WHERE p.cliente_id = c.id) AS preventivi
                                 FROM clienti c ${w} ORDER BY lower(coalesce(c.ragione_sociale, c.nome)) LIMIT 500`, par) };
  }, "clienti.vedi"],
  ["GET", "/clienti/esporta", async ({ req, ctx, s }) => {
    const righe = await q("SELECT id, tipo, ragione_sociale, nome, piva, codice_fiscale, sdi, pec, email, telefono, indirizzo, cap, citta, provincia, paese, lingua, note, creato_il FROM clienti WHERE archiviato = false ORDER BY id");
    const campi = Object.keys(righe[0] || { id: 1 });
    // Schutz vor Formeln in Tabellenprogrammen; reine Telefonnummern bleiben unverändert
    const cella = (v) => {
      const t = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
      const formula = /^[=+\-@\t]/.test(t) && !/^\+?[\d\s()./-]+$/.test(t);
      return formula || /[;"\n\r]/.test(t) ? `"${(formula ? "'" : "") + t.replace(/"/g, '""')}"` : t;
    };
    const csv = "\uFEFF" + [campi.join(";"), ...righe.map((r) => campi.map((k) => cella(r[k])).join(";"))].join("\r\n");
    await registra(req, ctx, s, "clienti_esportati", "cliente", null, { righe: righe.length });
    return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="clienti-cavaleri-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
  }, "clienti.esporta"],
  ["POST", "/clienti", async ({ req, ctx, s, b }) => {
    const v = pulisciCliente(b);
    const c = await uno(`INSERT INTO clienti (${CAMPI_C.join(",")}, etichette, creato_da) VALUES (${CAMPI_C.map((_, i) => "$" + (i + 1)).join(",")}, $${CAMPI_C.length + 1}, $${CAMPI_C.length + 2}) RETURNING id`,
      [...CAMPI_C.map((k) => v[k]), v.etichette, s.uid]);
    await registra(req, ctx, s, "cliente_creato", "cliente", c.id, { nome: v.ragione_sociale || v.nome });
    return { id: c.id };
  }, "clienti.modifica"],
  ["GET", "/clienti/:id", async ({ p }) => {
    const id = intero(p.id), c = await uno("SELECT * FROM clienti WHERE id = $1", [id]);
    if (!c) throw new Errore(404, "non_trovato");
    const [contatti, preventivi, richieste, comunicazioni, documenti] = await Promise.all([
      q("SELECT * FROM contatti WHERE cliente_id = $1 ORDER BY nome", [id]),
      q("SELECT id, numero, stato, totale, creato_il, oggetto FROM preventivi WHERE cliente_id = $1 ORDER BY creato_il DESC", [id]),
      q("SELECT id, rif, tipo, stato, creata_il FROM richieste WHERE cliente_id = $1 ORDER BY creata_il DESC", [id]),
      q("SELECT m.*, u.nome AS utente FROM comunicazioni m LEFT JOIN utenti u ON u.id = m.utente_id WHERE m.cliente_id = $1 ORDER BY m.il DESC LIMIT 200", [id]),
      q("SELECT id, nome, mime, byte, creato_il FROM documenti WHERE ambito = 'cliente' AND ambito_id = $1 ORDER BY id DESC", [id]),
    ]);
    return { cliente: c, contatti, preventivi, richieste, comunicazioni, documenti };
  }, "clienti.vedi"],
  ["PATCH", "/clienti/:id", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), c = await uno("SELECT * FROM clienti WHERE id = $1", [id]);
    if (!c) throw new Errore(404, "non_trovato");
    if (b.archiviato !== undefined && Object.keys(b).length === 1) {
      await q("UPDATE clienti SET archiviato = $2, aggiornato_il = now() WHERE id = $1", [id, !!b.archiviato]);
      await registra(req, ctx, s, b.archiviato ? "cliente_archiviato" : "cliente_ripristinato", "cliente", id); return { ok: true };
    }
    const v = pulisciCliente({ ...c, ...b });
    await q(`UPDATE clienti SET ${CAMPI_C.map((k, i) => `${k} = $${i + 2}`).join(", ")}, etichette = $${CAMPI_C.length + 2}, aggiornato_il = now() WHERE id = $1`, [id, ...CAMPI_C.map((k) => v[k]), v.etichette]);
    await registra(req, ctx, s, "cliente_modificato", "cliente", id);
    return { ok: true };
  }, "clienti.modifica"],
  ["POST", "/clienti/:id/contatti", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id); if (!testo(b.nome)) throw new Errore(422, "validazione", { nome: "obbligatorio" });
    const r = await uno("INSERT INTO contatti (cliente_id, nome, ruolo, telefono, email, note) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
      [id, testo(b.nome, 120), testo(b.ruolo, 120) || null, testo(b.telefono, 40) || null, testo(b.email, 200) || null, testo(b.note, 1000) || null]);
    await registra(req, ctx, s, "contatto_creato", "cliente", id, { contatto: r.id });
    return { id: r.id };
  }, "clienti.modifica"],
  ["PATCH", "/contatti/:id", async ({ req, ctx, s, b, p }) => {
    const c = await uno("SELECT * FROM contatti WHERE id = $1", [intero(p.id)]); if (!c) throw new Errore(404, "non_trovato");
    await q("UPDATE contatti SET nome=$2, ruolo=$3, telefono=$4, email=$5, note=$6 WHERE id=$1", [c.id, testo(b.nome ?? c.nome, 120), testo(b.ruolo ?? c.ruolo, 120), testo(b.telefono ?? c.telefono, 40), testo(b.email ?? c.email, 200), testo(b.note ?? c.note, 1000)]);
    await registra(req, ctx, s, "contatto_modificato", "cliente", c.cliente_id, { contatto: c.id });
    return { ok: true };
  }, "clienti.modifica"],
  ["DELETE", "/contatti/:id", async ({ req, ctx, s, p }) => {
    const c = await uno("DELETE FROM contatti WHERE id = $1 RETURNING cliente_id, nome", [intero(p.id)]); if (!c) throw new Errore(404, "non_trovato");
    await registra(req, ctx, s, "contatto_eliminato", "cliente", c.cliente_id, { nome: c.nome });
    return { ok: true };
  }, "clienti.modifica"],
  ["POST", "/clienti/:id/comunicazioni", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), t = testo(b.testo, 5000);
    if (!t) throw new Errore(422, "validazione", { testo: "obbligatorio" });
    const tipo = ["nota", "chiamata", "email", "whatsapp", "incontro"].includes(b.tipo) ? b.tipo : "nota";
    await q("INSERT INTO comunicazioni (cliente_id, utente_id, tipo, testo) VALUES ($1,$2,$3,$4)", [id, s.uid, tipo, t]);
    await registra(req, ctx, s, "comunicazione_registrata", "cliente", id, { tipo });
    return { ok: true };
  }, "clienti.modifica"],

  // ---------- Dokumente (privat, nur über die API)
  ["POST", "/documenti", async ({ req, ctx, s, b }) => {
    const ambito = b.get("ambito"), ambitoId = intero(b.get("ambito_id")), f = b.get("file");
    if (!permAmbito[ambito] || !ambitoId || !f || typeof f === "string") throw new Errore(422, "validazione");
    if (!puo(s, permAmbito[ambito][1])) throw new Errore(403, "permesso_negato");
    if (f.size > 15 * 1024 * 1024) throw new Errore(413, "troppo_grande");
    const buf = Buffer.from(await f.arrayBuffer()), mime = tipoFile(buf);
    if (!mime) throw new Errore(415, "tipo_file");
    const nome = testo(f.name, 120) || "documento";
    const chiave = `${ambito}/${ambitoId}/${token(8)}-${nome.replace(/[^\w.-]+/g, "_").slice(0, 80)}`;
    await salva(chiave, buf, { mime });
    const d = await uno("INSERT INTO documenti (ambito, ambito_id, nome, mime, byte, chiave_blob, caricato_da) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id", [ambito, ambitoId, nome, mime, buf.length, chiave, s.uid]);
    await registra(req, ctx, s, "documento_caricato", ambito, ambitoId, { nome, documento: d.id });
    return { id: d.id };
  }, ""],
  ["GET", "/documenti/:id", async ({ req, ctx, s, p }) => {
    const d = await uno("SELECT * FROM documenti WHERE id = $1", [intero(p.id)]);
    if (!d || !permAmbito[d.ambito]) throw new Errore(404, "non_trovato");
    if (!puo(s, permAmbito[d.ambito][0])) throw new Errore(403, "permesso_negato");
    if (d.ambito === "richiesta") await richiestaVisibile(s, d.ambito_id);
    const buf = await leggi(d.chiave_blob); if (!buf) throw new Errore(404, "non_trovato");
    await registra(req, ctx, s, "documento_scaricato", d.ambito, d.ambito_id, { documento: d.id });
    const nomeDl = d.mime === "application/zip" && !/\.(docx|xlsx|zip)$/i.test(d.nome) ? d.nome + ".zip" : d.nome;
    return new Response(buf, { headers: { "content-type": d.mime, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nomeDl)}`, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  }, ""],
  ["DELETE", "/documenti/:id", async ({ req, ctx, s, p }) => {
    const d = await uno("SELECT * FROM documenti WHERE id = $1", [intero(p.id)]);
    if (!d || !permAmbito[d.ambito]) throw new Errore(404, "non_trovato");
    if (!puo(s, permAmbito[d.ambito][1])) throw new Errore(403, "permesso_negato");
    await elimina(d.chiave_blob); await q("DELETE FROM documenti WHERE id = $1", [d.id]);
    await registra(req, ctx, s, "documento_eliminato", d.ambito, d.ambito_id, { nome: d.nome });
    return { ok: true };
  }, ""],
];
