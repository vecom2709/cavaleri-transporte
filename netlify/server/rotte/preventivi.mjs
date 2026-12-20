// Angebote: Nummernkreis, Positionen, Freigabe, PDF, Versand, Online-Annahme
import { q, uno, tx } from "../db.mjs";
import { Errore, testo, intero, numero, emailValida, ip } from "../http.mjs";
import { registra, puo, notifica, utentiCon, impostazione } from "../accesso.mjs";
import { token } from "../sicurezza.mjs";
import { calcola } from "../../../src/gestione/js/calcolo.js";
import { pdfPreventivo } from "../pdf.mjs";
import { invia } from "../posta.mjs";
import generale from "../../../content/generale.json" with { type: "json" };

const MODIFICABILI = ["bozza", "da_approvare"];
const base = (req) => new URL(req.url).origin;
export const linkPubblico = (req, p) => `${base(req)}/offerta/?t=${p.token_pubblico}`;

export async function datiAzienda() {
  const d = generale.it.dati, a = await impostazione("azienda", {});
  const def = { ragione_sociale: d.ragione_sociale, via: d.via, zona: d.zona, cap: d.cap, citta: d.citta, provincia: d.provincia, piva: d.piva, telefono: d.telefoni?.[0], email: d.email, sito: "www.cavaleri.it" };
  for (const k of Object.keys(a)) if (a[k]) def[k] = a[k];
  return def;
}
function pulisci(b, imp) {
  const righe = (Array.isArray(b.righe) ? b.righe : []).slice(0, 200).map((r) => ({ descrizione: testo(r.descrizione, 1000), quantita: numero(r.quantita, 1), unita: testo(r.unita, 20), prezzo: numero(r.prezzo, 0), sconto_perc: numero(r.sconto_perc, 0) }));
  const maggiorazioni = (Array.isArray(b.maggiorazioni) ? b.maggiorazioni : []).slice(0, 20).map((m) => ({ descrizione: testo(m.descrizione, 200), tipo: m.tipo === "perc" ? "perc" : "importo", valore: numero(m.valore, 0) }));
  const t = b.trasporto || {}, trasporto = {};
  for (const k of ["partenza", "destinazione", "data_ritiro", "merce", "peso", "quantita", "modalita", "mare"]) if (testo(t[k], 300)) trasporto[k] = testo(t[k], 300);
  return { cliente_id: intero(b.cliente_id) || null, lingua: ["it", "de", "en"].includes(b.lingua) ? b.lingua : "it", sede: ["caltanissetta", "catania"].includes(b.sede) ? b.sede : null,
    oggetto: testo(b.oggetto, 300), trasporto, righe, maggiorazioni, sconto_perc: numero(b.sconto_perc, 0), iva_perc: b.iva_perc === undefined || b.iva_perc === "" ? imp.iva_perc : numero(b.iva_perc, imp.iva_perc),
    iva_nota: testo(b.iva_nota, 300), pagamento: testo(b.pagamento, 500), validita_giorni: Math.min(365, Math.max(1, intero(b.validita_giorni, imp.validita_giorni))), note: testo(b.note, 3000), note_interne: testo(b.note_interne, 3000) };
}
const totali = (v) => { const c = calcola(v); return { imponibile: c.imponibile, iva: c.iva, totale: c.totale }; };

export async function nuovoPreventivo(s, b) {
  const imp = await impostazione("preventivi", { prefisso: "CAV", iva_perc: 22, validita_giorni: 30, pagamento: "", note_standard: "", iva_note: [] });
  const v = pulisci({ pagamento: imp.pagamento, note: imp.note_standard, iva_nota: imp.iva_note?.[0] || "", ...b }, imp);
  const anno = new Date().getFullYear(), t = totali(v);
  return tx(async (k) => {
    await k.q("SELECT pg_advisory_xact_lock(4711, $1)", [anno]);
    const n = (await k.uno("SELECT coalesce(max(progressivo), 0) + 1 AS n FROM preventivi WHERE anno = $1", [anno])).n;
    const numero = `${imp.prefisso}-${anno}-${String(n).padStart(4, "0")}`;
    const r = await k.uno(`INSERT INTO preventivi (numero, anno, progressivo, cliente_id, richiesta_id, lingua, sede, oggetto, trasporto, righe, maggiorazioni, sconto_perc, iva_perc, iva_nota,
                              imponibile, iva, totale, pagamento, validita_giorni, note, note_interne, creato_da, token_pubblico)
                           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING id`,
      [numero, anno, n, v.cliente_id, intero(b.richiesta_id) || null, v.lingua, v.sede, v.oggetto, JSON.stringify(v.trasporto), JSON.stringify(v.righe), JSON.stringify(v.maggiorazioni),
       v.sconto_perc, v.iva_perc, v.iva_nota, t.imponibile, t.iva, t.totale, v.pagamento, v.validita_giorni, v.note, v.note_interne, s.uid, token(24)]);
    await k.q("INSERT INTO preventivi_eventi (preventivo_id, utente_id, evento) VALUES ($1,$2,'creato')", [r.id, s.uid]);
    return r.id;
  });
}
async function carica(id) { const p = await uno("SELECT * FROM preventivi WHERE id = $1", [id]); if (!p) throw new Errore(404, "non_trovato"); return p; }
const evento = (id, uid, ev, det) => q("INSERT INTO preventivi_eventi (preventivo_id, utente_id, evento, dettagli) VALUES ($1,$2,$3,$4)", [id, uid, ev, det ? JSON.stringify(det) : null]);
async function scadenze() { await q("UPDATE preventivi SET stato = 'scaduto', aggiornato_il = now() WHERE stato IN ('approvato','inviato') AND valido_fino < current_date"); }

export default [
  ["GET", "/preventivi-impostazioni", async () => {
    const imp = await impostazione("preventivi", { iva_note: [] });
    return { iva_note: imp.iva_note || [], validita_giorni: imp.validita_giorni, pagamento: imp.pagamento };
  }, "preventivi.vedi"],
  ["GET", "/preventivi", async ({ url }) => {
    await scadenze();
    const sp = url.searchParams, par = []; let w = "WHERE true";
    if (sp.get("stato")) { par.push(testo(sp.get("stato"), 20)); w += ` AND p.stato = $${par.length}`; }
    if (sp.get("cliente")) { par.push(intero(sp.get("cliente"))); w += ` AND p.cliente_id = $${par.length}`; }
    if (sp.get("cerca")) { par.push(`%${testo(sp.get("cerca"), 80).toLowerCase()}%`); w += ` AND lower(p.numero || ' ' || coalesce(p.oggetto,'') || ' ' || coalesce(c.ragione_sociale,'') || ' ' || coalesce(c.nome,'')) LIKE $${par.length}`; }
    return { preventivi: await q(`SELECT p.id, p.numero, p.stato, p.oggetto, p.totale, p.imponibile, p.creato_il, p.valido_fino, p.sede, coalesce(c.ragione_sociale, c.nome) AS cliente, u.nome AS autore
                                    FROM preventivi p LEFT JOIN clienti c ON c.id = p.cliente_id LEFT JOIN utenti u ON u.id = p.creato_da ${w} ORDER BY p.creato_il DESC LIMIT 300`, par) };
  }, "preventivi.vedi"],
  ["POST", "/preventivi", async ({ req, ctx, s, b }) => {
    const id = await nuovoPreventivo(s, b);
    await registra(req, ctx, s, "preventivo_creato", "preventivo", id);
    return { id };
  }, "preventivi.modifica"],
  ["GET", "/preventivi/:id", async ({ req, p }) => {
    await scadenze();
    const pr = await carica(intero(p.id));
    const [cliente, eventi, documenti] = await Promise.all([
      pr.cliente_id ? uno("SELECT id, ragione_sociale, nome, email, telefono, lingua FROM clienti WHERE id = $1", [pr.cliente_id]) : null,
      q("SELECT e.*, u.nome AS utente FROM preventivi_eventi e LEFT JOIN utenti u ON u.id = e.utente_id WHERE preventivo_id = $1 ORDER BY e.il DESC", [pr.id]),
      q("SELECT id, nome, mime, byte, creato_il FROM documenti WHERE ambito = 'preventivo' AND ambito_id = $1", [pr.id]),
    ]);
    const richiesta = pr.richiesta_id ? await uno("SELECT id, rif FROM richieste WHERE id = $1", [pr.richiesta_id]) : null;
    return { preventivo: { ...pr, link_pubblico: ["approvato", "inviato", "accettato", "rifiutato"].includes(pr.stato) ? linkPubblico(req, pr) : null }, calcolo: calcola(pr), cliente, eventi, documenti, richiesta };
  }, "preventivi.vedi"],
  ["PATCH", "/preventivi/:id", async ({ req, ctx, s, b, p }) => {
    const pr = await carica(intero(p.id));
    if (!MODIFICABILI.includes(pr.stato) && pr.stato !== "approvato") throw new Errore(422, "non_modificabile");
    const imp = await impostazione("preventivi", { iva_perc: 22, validita_giorni: 30 });
    const v = pulisci({ ...pr, ...b }, imp), t = totali(v);
    const stato = pr.stato === "approvato" ? "bozza" : pr.stato; // Änderung nach Freigabe -> erneut freigeben
    await q(`UPDATE preventivi SET cliente_id=$2, lingua=$3, sede=$4, oggetto=$5, trasporto=$6, righe=$7, maggiorazioni=$8, sconto_perc=$9, iva_perc=$10, iva_nota=$11,
               imponibile=$12, iva=$13, totale=$14, pagamento=$15, validita_giorni=$16, note=$17, note_interne=$18, stato=$19,
               approvato_da = CASE WHEN $19 = 'bozza' THEN NULL ELSE approvato_da END, approvato_il = CASE WHEN $19 = 'bozza' THEN NULL ELSE approvato_il END, aggiornato_il=now() WHERE id=$1`,
      [pr.id, v.cliente_id, v.lingua, v.sede, v.oggetto, JSON.stringify(v.trasporto), JSON.stringify(v.righe), JSON.stringify(v.maggiorazioni), v.sconto_perc, v.iva_perc, v.iva_nota,
       t.imponibile, t.iva, t.totale, v.pagamento, v.validita_giorni, v.note, v.note_interne, stato]);
    if (pr.stato === "approvato") await evento(pr.id, s.uid, "modificato_dopo_approvazione");
    await registra(req, ctx, s, "preventivo_modificato", "preventivo", pr.id, { totale: t.totale });
    return { ok: true, stato };
  }, "preventivi.modifica"],
  ["POST", "/preventivi/:id/stato", async ({ req, ctx, s, b, p }) => {
    const pr = await carica(intero(p.id)), az = b.azione;
    const passaggi = {
      richiedi_approvazione: { da: ["bozza"], a: "da_approvare", perm: "preventivi.modifica" },
      approva: { da: ["bozza", "da_approvare"], a: "approvato", perm: "preventivi.approva" },
      rimanda_in_bozza: { da: ["da_approvare", "approvato"], a: "bozza", perm: "preventivi.modifica" },
      segna_inviato: { da: ["approvato"], a: "inviato", perm: "preventivi.invia" },
      segna_accettato: { da: ["approvato", "inviato", "scaduto"], a: "accettato", perm: "preventivi.invia" },
      segna_rifiutato: { da: ["approvato", "inviato", "scaduto"], a: "rifiutato", perm: "preventivi.invia" },
      annulla: { da: ["bozza", "da_approvare", "approvato", "inviato", "scaduto"], a: "annullato", perm: "preventivi.modifica" },
    }[az];
    if (!passaggi) throw new Errore(422, "azione");
    if (!puo(s, passaggi.perm)) throw new Errore(403, "permesso_negato");
    if (!passaggi.da.includes(pr.stato)) throw new Errore(422, "stato_non_valido");
    if (az === "approva") {
      if (!pr.righe.length || !pr.cliente_id) throw new Errore(422, "incompleto", { righe: pr.righe.length ? undefined : "obbligatorio", cliente_id: pr.cliente_id ? undefined : "obbligatorio" });
      await q("UPDATE preventivi SET stato='approvato', approvato_da=$2, approvato_il=now(), valido_fino = current_date + validita_giorni, aggiornato_il=now() WHERE id=$1", [pr.id, s.uid]);
    } else if (az === "segna_accettato" || az === "segna_rifiutato") {
      await q("UPDATE preventivi SET stato=$2, risposta_il=now(), risposta_nome=$3, risposta_nota=$4, aggiornato_il=now() WHERE id=$1", [pr.id, passaggi.a, s.nome + " (registrato internamente)", testo(b.nota, 500) || null]);
    } else {
      await q("UPDATE preventivi SET stato=$2, aggiornato_il=now()" + (az === "segna_inviato" ? ", inviato_il = coalesce(inviato_il, now())" : "") + " WHERE id=$1", [pr.id, passaggi.a]);
    }
    await evento(pr.id, s.uid, az, b.nota ? { nota: testo(b.nota, 500) } : null);
    if (az === "richiedi_approvazione") {
      const chi = (await utentiCon("preventivi.approva")).filter((u) => u.id !== s.uid).map((u) => u.id);
      await notifica(chi, "approvazione", `Preventivo ${pr.numero} da approvare`, `${s.nome} chiede l'approvazione.`, `#/preventivi/${pr.id}`);
    }
    if (az === "approva" && pr.creato_da && pr.creato_da !== s.uid) await notifica([pr.creato_da], "approvato", `Preventivo ${pr.numero} approvato`, `Approvato da ${s.nome}.`, `#/preventivi/${pr.id}`);
    if (pr.richiesta_id && ["segna_accettato", "segna_rifiutato"].includes(az)) await q("UPDATE richieste SET stato='chiusa', aggiornata_il=now() WHERE id=$1", [pr.richiesta_id]);
    await registra(req, ctx, s, "preventivo_" + az, "preventivo", pr.id);
    return { ok: true, stato: passaggi.a };
  }, "preventivi.vedi"],
  ["POST", "/preventivi/:id/duplica", async ({ req, ctx, s, p }) => {
    const pr = await carica(intero(p.id));
    const id = await nuovoPreventivo(s, { ...pr, richiesta_id: pr.richiesta_id, iva_perc: pr.iva_perc });
    await evento(id, s.uid, "duplicato_da", { numero: pr.numero });
    await registra(req, ctx, s, "preventivo_duplicato", "preventivo", id, { da: pr.numero });
    return { id };
  }, "preventivi.modifica"],
  ["GET", "/preventivi/:id/pdf", async ({ req, ctx, s, p }) => {
    const pr = await carica(intero(p.id));
    const cliente = pr.cliente_id ? await uno("SELECT * FROM clienti WHERE id = $1", [pr.cliente_id]) : null;
    const pdf = await pdfPreventivo(pr, cliente, await datiAzienda(), linkPubblico(req, pr));
    await registra(req, ctx, s, "preventivo_pdf", "preventivo", pr.id);
    return new Response(pdf, { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${pr.numero}.pdf"`, "cache-control": "no-store" } });
  }, "preventivi.vedi"],
  ["POST", "/preventivi/:id/invia", async ({ req, ctx, s, b, p }) => {
    const pr = await carica(intero(p.id));
    if (!["approvato", "inviato"].includes(pr.stato)) throw new Errore(422, "non_approvato");
    const a = testo(b.a, 200);
    if (!emailValida(a)) throw new Errore(422, "validazione", { a: "non_valido" });
    const cliente = pr.cliente_id ? await uno("SELECT * FROM clienti WHERE id = $1", [pr.cliente_id]) : null;
    const pdf = await pdfPreventivo(pr, cliente, await datiAzienda(), linkPubblico(req, pr));
    const r = await invia({ a, oggetto: testo(b.oggetto, 200) || `Preventivo ${pr.numero}`, testo: testo(b.messaggio, 5000), allegati: [{ filename: `${pr.numero}.pdf`, content: pdf, contentType: "application/pdf" }] })
      .catch((e) => ({ inviato: false, motivo: String(e.message).slice(0, 200) }));
    if (r.inviato || r.locale) {
      await q("UPDATE preventivi SET stato = CASE WHEN stato = 'approvato' THEN 'inviato' ELSE stato END, inviato_il = coalesce(inviato_il, now()), aggiornato_il = now() WHERE id = $1", [pr.id]);
      await evento(pr.id, s.uid, r.inviato ? "inviato_email" : "email_anteprima_locale", { a });
      if (pr.cliente_id) await q("INSERT INTO comunicazioni (cliente_id, utente_id, tipo, testo, rif_tipo, rif_id) VALUES ($1,$2,'email',$3,'preventivo',$4)", [pr.cliente_id, s.uid, `Preventivo ${pr.numero} inviato a ${a}${r.locale ? " (anteprima locale, non spedito)" : ""}`, pr.id]);
    }
    await registra(req, ctx, s, "preventivo_invio", "preventivo", pr.id, { a, esito: r });
    return r;
  }, "preventivi.invia"],
  ["POST", "/preventivi/:id/whatsapp", async ({ req, ctx, s, b, p }) => {
    const pr = await carica(intero(p.id));
    if (!["approvato", "inviato"].includes(pr.stato)) throw new Errore(422, "non_approvato");
    const numero = testo(b.numero, 40).replace(/[^\d]/g, "");
    const msg = { it: `Buongiorno, ecco il preventivo ${pr.numero} di Cavaleri S.r.l.: `, de: `Guten Tag, hier ist das Angebot ${pr.numero} der Cavaleri S.r.l.: `, en: `Hello, here is quotation ${pr.numero} from Cavaleri S.r.l.: ` }[pr.lingua] + linkPubblico(req, pr);
    await evento(pr.id, s.uid, "condiviso_whatsapp");
    if (pr.cliente_id) await q("INSERT INTO comunicazioni (cliente_id, utente_id, tipo, testo, rif_tipo, rif_id) VALUES ($1,$2,'whatsapp',$3,'preventivo',$4)", [pr.cliente_id, s.uid, `Link del preventivo ${pr.numero} condiviso via WhatsApp`, pr.id]);
    await registra(req, ctx, s, "preventivo_whatsapp", "preventivo", pr.id);
    return { url: `https://wa.me/${numero}?text=${encodeURIComponent(msg)}` };
  }, "preventivi.invia"],

  // ---------- öffentlich: Angebot ansehen und annehmen (nur mit geheimem Link)
  ["GET", "/pubblico/preventivo", async ({ url }) => {
    const t = testo(url.searchParams.get("t"), 60);
    await scadenze();
    const pr = t.length >= 20 ? await uno("SELECT * FROM preventivi WHERE token_pubblico = $1 AND stato IN ('approvato','inviato','accettato','rifiutato','scaduto')", [t]) : null;
    if (!pr) throw new Errore(404, "non_trovato");
    const c = pr.cliente_id ? await uno("SELECT ragione_sociale, nome FROM clienti WHERE id = $1", [pr.cliente_id]) : null;
    const k = calcola(pr);
    return { numero: pr.numero, stato: pr.stato, lingua: pr.lingua, oggetto: pr.oggetto, trasporto: pr.trasporto, cliente: c, creato_il: pr.creato_il, valido_fino: pr.valido_fino,
      righe: k.righe, maggiorazioni: k.maggiorazioni, subtotale: k.subtotale, sconto: k.sconto, sconto_perc: k.sconto_perc, imponibile: k.imponibile, iva_perc: k.iva_perc, iva: k.iva, totale: k.totale,
      iva_nota: pr.iva_nota, pagamento: pr.pagamento, note: pr.note, risposta_il: pr.risposta_il, azienda: await datiAzienda() };
  }, "pubblico"],
  ["GET", "/pubblico/preventivo/pdf", async ({ req, url }) => {
    const t = testo(url.searchParams.get("t"), 60);
    const pr = t.length >= 20 ? await uno("SELECT * FROM preventivi WHERE token_pubblico = $1 AND stato IN ('approvato','inviato','accettato','rifiutato','scaduto')", [t]) : null;
    if (!pr) throw new Errore(404, "non_trovato");
    const cliente = pr.cliente_id ? await uno("SELECT * FROM clienti WHERE id = $1", [pr.cliente_id]) : null;
    return new Response(await pdfPreventivo(pr, cliente, await datiAzienda(), linkPubblico(req, pr)), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${pr.numero}.pdf"`, "cache-control": "no-store" } });
  }, "pubblico"],
  ["POST", "/pubblico/preventivo/risposta", async ({ req, ctx, b }) => {
    const t = testo(b.t, 60), az = b.azione, nome = testo(b.nome, 120);
    if (!["accetta", "rifiuta"].includes(az)) throw new Errore(422, "azione");
    if (!nome) throw new Errore(422, "validazione", { nome: "obbligatorio" });
    if (az === "accetta" && !b.conferma) throw new Errore(422, "validazione", { conferma: "obbligatorio" });
    await scadenze();
    const pr = t.length >= 20 ? await uno("SELECT * FROM preventivi WHERE token_pubblico = $1", [t]) : null;
    if (!pr) throw new Errore(404, "non_trovato");
    if (!["approvato", "inviato"].includes(pr.stato)) throw new Errore(409, "stato_non_valido");
    const stato = az === "accetta" ? "accettato" : "rifiutato";
    await q("UPDATE preventivi SET stato=$2, risposta_il=now(), risposta_nome=$3, risposta_ip=$4, risposta_nota=$5, aggiornato_il=now() WHERE id=$1", [pr.id, stato, nome, ip(req, ctx), testo(b.nota, 1000) || null]);
    await evento(pr.id, null, az === "accetta" ? "accettato_online" : "rifiutato_online", { nome });
    if (pr.richiesta_id) await q("UPDATE richieste SET stato='chiusa', aggiornata_il=now() WHERE id=$1", [pr.richiesta_id]);
    if (pr.cliente_id) await q("INSERT INTO comunicazioni (cliente_id, tipo, testo, rif_tipo, rif_id) VALUES ($1,'sistema',$2,'preventivo',$3)", [pr.cliente_id, `Preventivo ${pr.numero} ${stato} online da ${nome}`, pr.id]);
    const chi = new Set([pr.creato_da, pr.approvato_da].filter(Boolean)); for (const u of await utentiCon("preventivi.approva")) chi.add(u.id);
    await notifica([...chi], "risposta", `Preventivo ${pr.numero} ${stato}`, `${nome} ha ${az === "accetta" ? "accettato" : "rifiutato"} il preventivo online.`, `#/preventivi/${pr.id}`);
    await registra(req, ctx, null, "preventivo_" + stato + "_online", "preventivo", pr.id, { nome });
    return { ok: true, stato };
  }, "pubblico"],
];
