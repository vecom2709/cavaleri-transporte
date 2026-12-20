// Website-Anfragen in die Datenbank: Kunde zuordnen, Dateien ablegen, zuständige Disposition benachrichtigen.
import { q, uno } from "./db.mjs";
import { notifica, utentiCon, impostazione } from "./accesso.mjs";
import { salva } from "./archivio.mjs";
import { invia, configSmtp } from "./posta.mjs";
import { token } from "./sicurezza.mjs";

const TIPI = { trasporto: "Trasporto", logistica: "Magazzino e logistica", edilizia: "Materiale edile", contatto: "Contatto" };
export async function registraRichiesta({ rif, tipo, sede, nome, azienda, email, telefono, lingua, dati, file = [], riepilogo }) {
  const cliente = email ? await uno("SELECT id FROM clienti WHERE lower(email) = lower($1) AND archiviato = false ORDER BY id LIMIT 1", [email]) : null;
  const r = await uno(`INSERT INTO richieste (rif, tipo, sede, nome, azienda, email, telefono, lingua, dati, cliente_id)
                       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [rif, tipo, sede || null, nome || null, azienda || null, email || null, telefono || null, lingua || "it", JSON.stringify(dati || {}), cliente?.id || null]);
  for (const f of file) {
    const chiave = `richieste/${r.id}/${token(8)}-${f.nome.replace(/[^\w.-]+/g, "_").slice(0, 80)}`;
    await salva(chiave, f.buffer, { mime: f.mime });
    await q("INSERT INTO documenti (ambito, ambito_id, nome, mime, byte, chiave_blob) VALUES ('richiesta',$1,$2,$3,$4,$5)", [r.id, f.nome.slice(0, 120), f.mime, f.buffer.length, chiave]);
  }
  if (cliente) await q("INSERT INTO comunicazioni (cliente_id, tipo, testo, rif_tipo, rif_id) VALUES ($1,'sistema',$2,'richiesta',$3)", [cliente.id, `Nuova richiesta dal sito ${rif}`, r.id]);
  // Benachrichtigung an alle Zuständigen des Standorts
  const destinatari = await utentiCon("richieste.vedi", sede);
  await notifica(destinatari.map((u) => u.id), "richiesta", `Nuova richiesta ${rif}`, `${TIPI[tipo] || tipo}${sede && sede !== "indifferente" ? " · " + sede : ""} – ${azienda || nome || email || ""}`, `#/richieste/${r.id}`);
  // E-Mail an die Disposition des Standorts (wenn eingerichtet)
  const imp = await impostazione("notifiche", {});
  const indirizzo = sede === "catania" ? imp.email_sede_catania : imp.email_sede_caltanissetta;
  const esiti = {};
  if (indirizzo && (await configSmtp() || process.env.CAV_POSTA_LOCALE)) {
    esiti.disposizione = await invia({ a: indirizzo, oggetto: `[${rif}] Nuova richiesta – ${TIPI[tipo] || tipo}`, testo: riepilogo || "", rispondiA: email || undefined }).catch((e) => ({ inviato: false, motivo: e.message }));
  }
  return { id: r.id, esiti };
}
