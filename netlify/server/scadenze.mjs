// Nachtlauf: Fristen-Erinnerungen (Fahrzeuge, Personal) und Löschung abgelaufener Bewerbungen (DSGVO)
import { q, uno } from "./db.mjs";
import { notifica, utentiCon } from "./accesso.mjs";
import { elimina } from "./archivio.mjs";

const STUFEN = [30, 14, 7, 1, 0];
const NOMI = { scad_revisione: "Revisione", scad_assicurazione: "Assicurazione", scad_bollo: "Bollo", scad_tachigrafo: "Tachigrafo", scad_atp: "ATP", prossima_manutenzione: "Manutenzione",
  scad_patente: "Patente", scad_cqc: "CQC", scad_carta_tachigrafica: "Carta tachigrafica", scad_adr: "ADR" };

/** Fristen, die heute eine Erinnerungsstufe erreichen (30/14/7/1/0 Tage) oder seit einer Woche überfällig sind – je Stufe nur einmal. */
export async function controllaScadenze(oggi = new Date()) {
  const giorno = oggi.toISOString().slice(0, 10);
  const voci = [];
  const veicoli = await q("SELECT id, marca, modello, targa, scad_revisione, scad_assicurazione, scad_bollo, scad_tachigrafo, scad_atp, prossima_manutenzione FROM veicoli WHERE stato <> 'dismesso'");
  for (const v of veicoli) for (const k of ["scad_revisione", "scad_assicurazione", "scad_bollo", "scad_tachigrafo", "scad_atp", "prossima_manutenzione"]) if (v[k]) voci.push({ ambito: "veicolo", id: v.id, campo: k, data: v[k], nome: [v.marca, v.modello, v.targa].filter(Boolean).join(" "), perm: "flotta.modifica", link: `#/flotta/${v.id}` });
  const dip = await q("SELECT id, nome, cognome, scad_patente, scad_cqc, scad_carta_tachigrafica, scad_adr FROM dipendenti WHERE attivo");
  for (const d of dip) for (const k of ["scad_patente", "scad_cqc", "scad_carta_tachigrafica", "scad_adr"]) if (d[k]) voci.push({ ambito: "dipendente", id: d.id, campo: k, data: d[k], nome: [d.nome, d.cognome].filter(Boolean).join(" "), perm: "personale.modifica", link: `#/personale/${d.id}` });
  let inviate = 0;
  for (const x of voci) {
    const scad = new Date(x.data instanceof Date ? x.data : x.data + "T00:00:00Z");
    const giorni = Math.round((Date.UTC(scad.getUTCFullYear(), scad.getUTCMonth(), scad.getUTCDate()) - Date.UTC(oggi.getUTCFullYear(), oggi.getUTCMonth(), oggi.getUTCDate())) / 864e5);
    const stufe = STUFEN.includes(giorni) ? `d${giorni}` : giorni < 0 && -giorni % 7 === 0 ? `scaduto${-giorni}` : null;
    if (!stufe) continue;
    const chiave = `${x.ambito}:${x.id}:${x.campo}:${scad.toISOString().slice(0, 10)}:${stufe}`;
    if (await uno("SELECT 1 FROM promemoria_inviati WHERE chiave = $1", [chiave])) continue;
    await q("INSERT INTO promemoria_inviati (chiave) VALUES ($1) ON CONFLICT DO NOTHING", [chiave]);
    const testo = giorni >= 0 ? (giorni === 0 ? "scade oggi" : `scade tra ${giorni} giorni`) : `scaduta da ${-giorni} giorni`;
    await notifica((await utentiCon(x.perm)).map((u) => u.id), "scadenza", `${NOMI[x.campo]} – ${x.nome}`, `${testo} (${scad.toISOString().slice(0, 10)})`, x.link);
    inviate++;
  }
  return { controllate: voci.length, inviate, giorno };
}

export async function eliminaCandidatura(id) {
  const docs = await q("SELECT id, chiave_blob FROM documenti WHERE ambito = 'candidatura' AND ambito_id = $1", [id]);
  for (const d of docs) { await elimina(d.chiave_blob).catch(() => {}); await q("DELETE FROM documenti WHERE id = $1", [d.id]); }
  const r = await uno("DELETE FROM candidature WHERE id = $1 RETURNING id", [id]);
  return !!r;
}
/** Bewerbungen nach Ablauf der Aufbewahrungsfrist löschen (außer eingestellte Personen). */
export async function pulisciCandidature() {
  const vecchie = await q("SELECT id FROM candidature WHERE conserva_fino < current_date AND stato <> 'assunta'");
  for (const c of vecchie) await eliminaCandidatura(c.id);
  await q("DELETE FROM limiti WHERE il < now() - interval '2 days'");
  if (vecchie.length) await q("INSERT INTO registro (azione, entita, dettagli) VALUES ('candidature_cancellate_scadenza', 'sistema', $1)", [JSON.stringify({ numero: vecchie.length })]);
  return vecchie.length;
}
