// Datensicherung der Business-Center-Datenbank: alle Tabellen als JSON (gzip) in den privaten Blob-Speicher.
// Aufbewahrung: die letzten 30 täglichen Sicherungen. Wiederherstellung: tools/ripristina-backup.mjs (siehe docs/GUIDA-GESTIONE.md).
import zlib from "node:zlib";
import { q, tx } from "./db.mjs";
import { salva, elenco, elimina } from "./archivio.mjs";

export const TABELLE = ["ruoli", "utenti", "impostazioni", "clienti", "contatti", "richieste", "preventivi", "preventivi_eventi", "comunicazioni", "documenti", "notifiche", "registro",
  "veicoli", "manutenzioni", "sedi", "dipendenti", "posizioni", "candidature", "contenuti", "contenuti_versioni", "media", "supporto"];
const TENERE = 30;

export async function eseguiBackup() {
  const dati = { creato_il: new Date().toISOString(), versione: 1, tabelle: {} };
  for (const t of TABELLE) dati.tabelle[t] = await q(`SELECT * FROM ${t} ORDER BY 1`);
  const buf = zlib.gzipSync(Buffer.from(JSON.stringify(dati)));
  const chiave = `backup/db-${dati.creato_il.slice(0, 10)}.json.gz`;
  await salva(chiave, buf, { mime: "application/gzip" });
  const tutte = (await elenco("backup/")).filter((k) => /db-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(k)).sort();
  for (const k of tutte.slice(0, Math.max(0, tutte.length - TENERE))) await elimina(k);
  const righe = Object.fromEntries(Object.entries(dati.tabelle).map(([k, v]) => [k, v.length]));
  await q("INSERT INTO registro (azione, entita, entita_id, dettagli) VALUES ('backup_eseguito', 'sistema', $1, $2)", [chiave, JSON.stringify({ byte: buf.length, righe })]);
  return { chiave, byte: buf.length, righe };
}

/** Spielt eine Sicherung ein (Transaktion: alles oder nichts). Sitzungen und Einladungen werden dabei ungültig. */
export async function ripristina(dati) {
  await tx(async (k) => {
    await k.q(`TRUNCATE ${[...TABELLE].reverse().join(", ")} RESTART IDENTITY CASCADE`);
    for (const t of TABELLE) {
      for (const r of dati.tabelle[t] || []) {
        const cols = Object.keys(r);
        const vals = cols.map((c) => (r[c] !== null && typeof r[c] === "object" ? JSON.stringify(r[c]) : r[c]));
        await k.q(`INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map((_, i) => "$" + (i + 1)).join(",")})`, vals);
      }
      if (!["impostazioni", "contenuti"].includes(t)) await k.q(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), coalesce((SELECT max(id) FROM ${t}), 0) + 1, false)`);
    }
  });
}
