// Etappe 2: Fuhrpark, Wartungen, Standorte, Personal
import { q, uno } from "../db.mjs";
import { Errore, testo, intero, numero, emailValida } from "../http.mjs";
import { registra, puo } from "../accesso.mjs";

const data = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : null);
const int = (v) => (v === "" || v == null ? null : Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : null);
const lingue = (v, max = 4000) => { const o = {}; for (const l of ["it", "de", "en"]) { const x = testo(v?.[l], max); if (x) o[l] = x; } return o; };
const SEDI = ["caltanissetta", "catania"];

// ---------- Fahrzeuge
export const CATEGORIE_VEICOLI = ["trattore", "semirimorchio", "rimorchio", "motrice", "furgone", "carrello", "altro"];
export const STATI_VEICOLI = ["attivo", "manutenzione", "fuori_servizio", "dismesso"];
const SCADENZE_V = ["scad_revisione", "scad_assicurazione", "scad_bollo", "scad_tachigrafo", "scad_atp", "prossima_manutenzione"];
function pulisciVeicolo(b) {
  const v = {
    categoria: CATEGORIE_VEICOLI.includes(b.categoria) ? b.categoria : "altro", marca: testo(b.marca, 80) || null, modello: testo(b.modello, 120) || null,
    targa: testo(b.targa, 20).toUpperCase() || null, telaio: testo(b.telaio, 40) || null, anno: int(b.anno), euro: testo(b.euro, 20) || null, allestimento: testo(b.allestimento, 120) || null,
    portata_kg: int(b.portata_kg), km: int(b.km), sede: SEDI.includes(b.sede) ? b.sede : null, stato: STATI_VEICOLI.includes(b.stato) ? b.stato : "attivo",
    prossima_manutenzione_km: int(b.prossima_manutenzione_km), note: testo(b.note, 5000) || null, pubblico: !!b.pubblico,
    pubblico_titolo: JSON.stringify(lingue(b.pubblico_titolo, 120)), pubblico_testo: JSON.stringify(lingue(b.pubblico_testo, 1000)), foto_id: int(b.foto_id),
  };
  for (const k of SCADENZE_V) v[k] = data(b[k]);
  if (v.anno && (v.anno < 1950 || v.anno > 2100)) throw new Errore(422, "validazione", { anno: "non_valido" });
  if (!v.marca && !v.modello && !v.targa) throw new Errore(422, "validazione", { marca: "obbligatorio" });
  if (v.pubblico && !JSON.parse(v.pubblico_titolo).it) throw new Errore(422, "validazione", { pubblico_titolo: "obbligatorio" });
  return v;
}
const CAMPI_V = ["categoria", "marca", "modello", "targa", "telaio", "anno", "euro", "allestimento", "portata_kg", "km", "sede", "stato", ...SCADENZE_V, "prossima_manutenzione_km", "note", "pubblico", "pubblico_titolo", "pubblico_testo", "foto_id"];
async function controllaFoto(v, id) {
  if (!v.foto_id) return;
  const d = await uno("SELECT ambito, ambito_id, mime FROM documenti WHERE id = $1", [v.foto_id]);
  if (!d || d.ambito !== "veicolo" || (id && d.ambito_id !== id) || !/^image\/(jpeg|png|webp)$/.test(d.mime)) throw new Errore(422, "validazione", { foto_id: "non_valido" });
}

// ---------- Personal
export const REPARTI = ["amministrazione", "disposizione", "autisti", "magazzino", "officina", "commerciale", "direzione", "altro"];
const SCADENZE_D = ["scad_patente", "scad_cqc", "scad_carta_tachigrafica", "scad_adr"];
const CAMPI_D = ["nome", "cognome", "funzione", "reparto", "sede", "telefono", "email", "data_assunzione", "patenti", ...SCADENZE_D, "note_interne", "attivo"];
function pulisciDipendente(b) {
  const v = { nome: testo(b.nome, 80), cognome: testo(b.cognome, 80) || null, funzione: testo(b.funzione, 120) || null, reparto: REPARTI.includes(b.reparto) ? b.reparto : null,
    sede: SEDI.includes(b.sede) ? b.sede : null, telefono: testo(b.telefono, 40) || null, email: testo(b.email, 200).toLowerCase() || null, data_assunzione: data(b.data_assunzione),
    patenti: testo(b.patenti, 120) || null, note_interne: testo(b.note_interne, 5000) || null, attivo: b.attivo !== false };
  for (const k of SCADENZE_D) v[k] = data(b[k]);
  const err = {}; if (!v.nome) err.nome = "obbligatorio"; if (v.email && !emailValida(v.email)) err.email = "non_valido";
  if (Object.keys(err).length) throw new Errore(422, "validazione", err);
  return v;
}

export default [
  // Fahrzeuge
  ["GET", "/veicoli", async ({ url }) => {
    const sp = url.searchParams, par = []; let w = sp.get("dismessi") === "1" ? "WHERE true" : "WHERE stato <> 'dismesso'";
    if (sp.get("categoria")) { par.push(testo(sp.get("categoria"), 20)); w += ` AND categoria = $${par.length}`; }
    if (sp.get("stato")) { par.push(testo(sp.get("stato"), 20)); w += ` AND stato = $${par.length}`; }
    if (sp.get("cerca")) { par.push(`%${testo(sp.get("cerca"), 60).toLowerCase()}%`); w += ` AND lower(concat_ws(' ', marca, modello, targa, allestimento, telaio)) LIKE $${par.length}`; }
    return { veicoli: await q(`SELECT id, categoria, marca, modello, targa, anno, euro, allestimento, sede, stato, pubblico, km,
      LEAST(scad_revisione, scad_assicurazione, scad_bollo, scad_tachigrafo, scad_atp, prossima_manutenzione) AS prossima_scadenza FROM veicoli ${w} ORDER BY categoria, marca, modello, targa`, par) };
  }, "flotta.vedi"],
  ["POST", "/veicoli", async ({ req, ctx, s, b }) => {
    const v = pulisciVeicolo(b); v.foto_id = null; v.pubblico = false;
    const r = await uno(`INSERT INTO veicoli (${CAMPI_V.join(",")}) VALUES (${CAMPI_V.map((_, i) => "$" + (i + 1)).join(",")}) RETURNING id`, CAMPI_V.map((k) => v[k]));
    await registra(req, ctx, s, "veicolo_creato", "veicolo", r.id, { targa: v.targa });
    return { id: r.id };
  }, "flotta.modifica"],
  ["GET", "/veicoli/:id", async ({ p }) => {
    const v = await uno("SELECT * FROM veicoli WHERE id = $1", [intero(p.id)]); if (!v) throw new Errore(404, "non_trovato");
    const [manutenzioni, documenti] = await Promise.all([
      q("SELECT m.*, u.nome AS utente FROM manutenzioni m LEFT JOIN utenti u ON u.id = m.utente_id WHERE veicolo_id = $1 ORDER BY data DESC, id DESC", [v.id]),
      q("SELECT id, nome, mime, byte, creato_il FROM documenti WHERE ambito = 'veicolo' AND ambito_id = $1 ORDER BY id DESC", [v.id])]);
    return { veicolo: v, manutenzioni, documenti };
  }, "flotta.vedi"],
  ["PATCH", "/veicoli/:id", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), alt = await uno("SELECT * FROM veicoli WHERE id = $1", [id]); if (!alt) throw new Errore(404, "non_trovato");
    const v = pulisciVeicolo({ ...alt, ...b }); await controllaFoto(v, id);
    await q(`UPDATE veicoli SET ${CAMPI_V.map((k, i) => `${k} = $${i + 2}`).join(", ")}, aggiornato_il = now() WHERE id = $1`, [id, ...CAMPI_V.map((k) => v[k])]);
    await registra(req, ctx, s, "veicolo_modificato", "veicolo", id, { pubblico: v.pubblico, stato: v.stato });
    return { ok: true };
  }, "flotta.modifica"],
  ["POST", "/veicoli/:id/manutenzioni", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id); if (!(await uno("SELECT 1 FROM veicoli WHERE id = $1", [id]))) throw new Errore(404, "non_trovato");
    const d = data(b.data); if (!d) throw new Errore(422, "validazione", { data: "obbligatorio" });
    const tipo = ["manutenzione", "riparazione", "revisione", "pneumatici", "altro"].includes(b.tipo) ? b.tipo : "manutenzione";
    const r = await uno("INSERT INTO manutenzioni (veicolo_id, data, tipo, km, officina, costo, descrizione, utente_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id",
      [id, d, tipo, int(b.km), testo(b.officina, 120) || null, b.costo === "" || b.costo == null ? null : numero(b.costo, 0), testo(b.descrizione, 3000) || null, s.uid]);
    if (int(b.km)) await q("UPDATE veicoli SET km = GREATEST(coalesce(km, 0), $2), aggiornato_il = now() WHERE id = $1", [id, int(b.km)]);
    if (b.prossima) await q("UPDATE veicoli SET prossima_manutenzione = $2, aggiornato_il = now() WHERE id = $1", [id, data(b.prossima)]);
    await registra(req, ctx, s, "manutenzione_registrata", "veicolo", id, { tipo, data: d });
    return { id: r.id };
  }, "flotta.modifica"],
  ["DELETE", "/manutenzioni/:id", async ({ req, ctx, s, p }) => {
    const m = await uno("DELETE FROM manutenzioni WHERE id = $1 RETURNING veicolo_id, data, tipo", [intero(p.id)]); if (!m) throw new Errore(404, "non_trovato");
    await registra(req, ctx, s, "manutenzione_eliminata", "veicolo", m.veicolo_id, { data: m.data, tipo: m.tipo });
    return { ok: true };
  }, "flotta.modifica"],

  // Standorte
  ["GET", "/sedi", async () => ({ sedi: await q("SELECT * FROM sedi ORDER BY id") }), "sedi.vedi"],
  ["GET", "/sedi/:id/documenti", async ({ p }) => ({ documenti: await q("SELECT id, nome, mime, byte, creato_il FROM documenti WHERE ambito = 'sede' AND ambito_id = $1 ORDER BY id DESC", [intero(p.id)]) }), "sedi.vedi"],
  ["PATCH", "/sedi/:id", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), alt = await uno("SELECT * FROM sedi WHERE id = $1", [id]); if (!alt) throw new Errore(404, "non_trovato");
    const x = { ...alt, ...b };
    const v = { nome: testo(x.nome, 120) || alt.nome, indirizzo: testo(x.indirizzo, 200) || null, cap: testo(x.cap, 10) || null, citta: testo(x.citta, 80) || null, provincia: testo(x.provincia, 4).toUpperCase() || null,
      telefono: testo(x.telefono, 40) || null, email: testo(x.email, 200).toLowerCase() || null, referente: testo(x.referente, 120) || null, orari: JSON.stringify(lingue(x.orari, 300)),
      servizi: JSON.stringify((Array.isArray(x.servizi) ? x.servizi : []).map((y) => testo(y, 120)).filter(Boolean).slice(0, 20)), note_interne: testo(x.note_interne, 5000) || null, pubblico_contatti: !!x.pubblico_contatti };
    if (v.email && !emailValida(v.email)) throw new Errore(422, "validazione", { email: "non_valido" });
    await q(`UPDATE sedi SET nome=$2, indirizzo=$3, cap=$4, citta=$5, provincia=$6, telefono=$7, email=$8, referente=$9, orari=$10, servizi=$11, note_interne=$12, pubblico_contatti=$13, aggiornato_il=now() WHERE id=$1`,
      [id, v.nome, v.indirizzo, v.cap, v.citta, v.provincia, v.telefono, v.email, v.referente, v.orari, v.servizi, v.note_interne, v.pubblico_contatti]);
    await registra(req, ctx, s, "sede_modificata", "sede", id, { pubblico_contatti: v.pubblico_contatti });
    return { ok: true };
  }, "sedi.modifica"],

  // Personal (intern – nichts davon erscheint automatisch öffentlich)
  ["GET", "/dipendenti", async ({ url }) => {
    const sp = url.searchParams, par = []; let w = sp.get("tutti") === "1" ? "WHERE true" : "WHERE attivo";
    if (sp.get("reparto")) { par.push(testo(sp.get("reparto"), 20)); w += ` AND reparto = $${par.length}`; }
    if (sp.get("sede")) { par.push(testo(sp.get("sede"), 20)); w += ` AND sede = $${par.length}`; }
    if (sp.get("cerca")) { par.push(`%${testo(sp.get("cerca"), 60).toLowerCase()}%`); w += ` AND lower(concat_ws(' ', nome, cognome, funzione, email, telefono)) LIKE $${par.length}`; }
    return { dipendenti: await q(`SELECT id, nome, cognome, funzione, reparto, sede, telefono, email, attivo, utente_id,
      LEAST(scad_patente, scad_cqc, scad_carta_tachigrafica, scad_adr) AS prossima_scadenza FROM dipendenti ${w} ORDER BY lower(coalesce(cognome, nome)), lower(nome)`, par) };
  }, "personale.vedi"],
  ["POST", "/dipendenti", async ({ req, ctx, s, b }) => {
    const v = pulisciDipendente(b);
    const r = await uno(`INSERT INTO dipendenti (${CAMPI_D.join(",")}) VALUES (${CAMPI_D.map((_, i) => "$" + (i + 1)).join(",")}) RETURNING id`, CAMPI_D.map((k) => v[k]));
    await registra(req, ctx, s, "dipendente_creato", "dipendente", r.id);
    return { id: r.id };
  }, "personale.modifica"],
  ["GET", "/dipendenti/:id", async ({ p }) => {
    const d = await uno("SELECT d.*, u.email AS utente_email FROM dipendenti d LEFT JOIN utenti u ON u.id = d.utente_id WHERE d.id = $1", [intero(p.id)]); if (!d) throw new Errore(404, "non_trovato");
    const documenti = await q("SELECT id, nome, mime, byte, creato_il FROM documenti WHERE ambito = 'dipendente' AND ambito_id = $1 ORDER BY id DESC", [d.id]);
    return { dipendente: d, documenti };
  }, "personale.vedi"],
  ["PATCH", "/dipendenti/:id", async ({ req, ctx, s, b, p }) => {
    const id = intero(p.id), alt = await uno("SELECT * FROM dipendenti WHERE id = $1", [id]); if (!alt) throw new Errore(404, "non_trovato");
    const v = pulisciDipendente({ ...alt, ...b });
    await q(`UPDATE dipendenti SET ${CAMPI_D.map((k, i) => `${k} = $${i + 2}`).join(", ")}, aggiornato_il = now() WHERE id = $1`, [id, ...CAMPI_D.map((k) => v[k])]);
    await registra(req, ctx, s, "dipendente_modificato", "dipendente", id);
    return { ok: true };
  }, "personale.modifica"],

  // Öffentlich: nur ausdrücklich freigegebene Angaben
  ["GET", "/pubblico/flotta", async () => ({
    veicoli: (await q("SELECT id, categoria, marca, modello, anno, euro, allestimento, portata_kg, pubblico_titolo, pubblico_testo, foto_id FROM veicoli WHERE pubblico AND stato <> 'dismesso' ORDER BY categoria, id"))
      .map(({ foto_id, ...v }) => ({ ...v, foto: foto_id ? `/api/v1/pubblico/flotta/${v.id}/foto` : null })),
  }), "pubblico"],
  ["GET", "/pubblico/flotta/:id/foto", async ({ p }) => {
    const r = await uno("SELECT d.chiave_blob, d.mime FROM veicoli v JOIN documenti d ON d.id = v.foto_id AND d.ambito = 'veicolo' AND d.ambito_id = v.id WHERE v.id = $1 AND v.pubblico AND v.stato <> 'dismesso'", [intero(p.id)]);
    if (!r || !/^image\//.test(r.mime)) throw new Errore(404, "non_trovato");
    const { leggi } = await import("../archivio.mjs");
    const buf = await leggi(r.chiave_blob); if (!buf) throw new Errore(404, "non_trovato");
    return new Response(buf, { headers: { "content-type": r.mime, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
  }, "pubblico"],
  ["GET", "/pubblico/sedi", async () => ({
    sedi: (await q("SELECT chiave, nome, indirizzo, cap, citta, provincia, telefono, email, orari, servizi FROM sedi WHERE pubblico_contatti ORDER BY id")),
  }), "pubblico"],
];
