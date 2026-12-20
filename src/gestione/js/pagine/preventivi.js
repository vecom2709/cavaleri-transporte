// Angebote: Liste und Editor mit Live-Berechnung, Freigabe, PDF, E-Mail, WhatsApp und Verlauf
import { useState, useEffect, useMemo } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Stato, Testata, Bottone, Campo, Scelta, Modale, vai, avviso, errore, chiedi, Icona, copia, messaggioErrore } from "../ui.js";
import { t, dataOra, data, euro, getLingua } from "../i18n.js";
import { calcola } from "../calcolo.js";
import { Documenti } from "./clienti.js";

const EVENTI = {
  creato: ["Creato", "Erstellt", "Created"], richiedi_approvazione: ["Approvazione richiesta", "Freigabe angefordert", "Approval requested"], approva: ["Approvato", "Freigegeben", "Approved"],
  rimanda_in_bozza: ["Riportato in bozza", "Zurück in Entwurf", "Back to draft"], segna_inviato: ["Segnato come inviato", "Als gesendet markiert", "Marked as sent"],
  segna_accettato: ["Accettato (registrato)", "Angenommen (erfasst)", "Accepted (recorded)"], segna_rifiutato: ["Rifiutato (registrato)", "Abgelehnt (erfasst)", "Declined (recorded)"],
  annulla: ["Annullato", "Storniert", "Cancelled"], inviato_email: ["Inviato per e-mail", "Per E-Mail gesendet", "Sent by email"], email_anteprima_locale: ["E-mail (anteprima locale)", "E-Mail (lokale Vorschau)", "Email (local preview)"],
  condiviso_whatsapp: ["Condiviso su WhatsApp", "Über WhatsApp geteilt", "Shared via WhatsApp"], accettato_online: ["Accettato online dal cliente", "Online vom Kunden angenommen", "Accepted online by the customer"],
  rifiutato_online: ["Rifiutato online dal cliente", "Online vom Kunden abgelehnt", "Declined online by the customer"], duplicato_da: ["Duplicato da", "Dupliziert von", "Duplicated from"],
  modificato_dopo_approvazione: ["Modificato dopo l'approvazione", "Nach Freigabe geändert", "Edited after approval"],
};
const nomeEvento = (e) => (EVENTI[e] || [e.replace(/_/g, " ")])[{ it: 0, de: 1, en: 2 }[getLingua()]] || e;
const STATI = ["bozza", "da_approvare", "approvato", "inviato", "accettato", "rifiutato", "scaduto", "annullato"];
const puo = (u, p) => u.permessi.includes("*") || u.permessi.includes(p);

export function ElencoPreventivi({ utente }) {
  const [f, setF] = useState(() => ({ stato: new URLSearchParams(location.hash.split("?")[1] || "").get("stato") || "", cerca: "" }));
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const st = useDati("/preventivi" + (qs ? "?" + qs : ""));
  const nuovo = async () => { try { vai("/preventivi/" + (await api("/preventivi", { metodo: "POST", dati: {} })).id); } catch (e) { errore(e); } };
  return h`<${Testata} titolo=${t("nav_preventivi")} azioni=${puo(utente, "preventivi.modifica") ? h`<${Bottone} tipo="primario" icona="piu" onClick=${nuovo}>${t("nuovo_preventivo")}<//>` : ""} />
    <div class="filtri">
      <input type="search" class="cerca" placeholder=${t("cerca")} value=${f.cerca} onInput=${(e) => setF((o) => ({ ...o, cerca: e.target.value }))} aria-label=${t("cerca")} />
      <${Scelta} etichetta=${t("stato")} nome="f_stato" valore=${f.stato} onInput=${(v) => setF((o) => ({ ...o, stato: v }))} vuota=${t("tutti")} opzioni=${STATI.map((s) => [s, t("pv_" + s)])} />
    </div>
    <${Scheda}><${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.preventivi} onRiga=${(p) => vai("/preventivi/" + p.id)} colonne=${[
      { titolo: t("numero"), valore: (p) => h`<b>${p.numero}</b>` },
      { titolo: t("cliente"), valore: (p) => p.cliente || h`<span class="muto">–</span>` },
      { titolo: t("oggetto"), valore: (p) => p.oggetto || "–" },
      { titolo: t("stato"), valore: (p) => h`<${Stato} v=${p.stato} prefisso="pv_" />` },
      { titolo: t("valido_fino"), valore: (p) => data(p.valido_fino) },
      { titolo: t("totale"), classe: "dx num", valore: (p) => euro(p.totale) }]} />`}<//><//>`;
}

// ---------- Editor
const rigaVuota = () => ({ descrizione: "", quantita: 1, unita: "", prezzo: 0, sconto_perc: 0 });
function SceltaCliente({ valore, onInput, disabilitato }) {
  const [cerca, setCerca] = useState(""), [lista, setLista] = useState([]), [aperto, setAperto] = useState(false);
  useEffect(() => { if (!aperto) return; const id = setTimeout(() => api("/clienti?cerca=" + encodeURIComponent(cerca)).then((r) => setLista(r.clienti.slice(0, 12))).catch(() => {}), 200); return () => clearTimeout(id); }, [cerca, aperto]);
  return h`<div class="scelta-cliente">
    ${valore ? h`<div class="cliente-scelto"><a href=${"#/clienti/" + valore.id}><b>${valore.ragione_sociale || valore.nome}</b><small>${valore.email || ""}</small></a>
      ${!disabilitato ? h`<button class="link piccolo" onClick=${() => { onInput(null); setAperto(true); }}>${t("modifica")}</button>` : ""}</div>`
      : h`<label class="campo"><span class="etichetta">${t("cliente")} <b>*</b></span><input type="search" value=${cerca} placeholder=${t("cerca")} onFocus=${() => setAperto(true)} onInput=${(e) => setCerca(e.target.value)} disabled=${disabilitato} /></label>
        ${aperto && lista.length ? h`<ul class="suggerimenti">${lista.map((c) => h`<li><button onClick=${() => { onInput(c); setAperto(false); }}><b>${c.ragione_sociale || c.nome}</b><small>${[c.email, c.citta].filter(Boolean).join(" · ")}</small></button></li>`)}</ul>` : ""}`}
  </div>`;
}

export function EditorPreventivo({ id, utente }) {
  const st = useDati("/preventivi/" + id);
  const [p, setP] = useState(null), [cliente, setCliente] = useState(null), [sporco, setSporco] = useState(false), [modale, setModale] = useState(null);
  const [impost, setImpost] = useState(null);
  useEffect(() => { if (st.dati && !sporco) { setP(st.dati.preventivo); setCliente(st.dati.cliente); } }, [st.dati]); // ungespeicherte Eingaben bleiben beim Hochladen erhalten
  useEffect(() => { api("/preventivi-impostazioni").then(setImpost).catch(() => {}); }, []);
  const calcolo = useMemo(() => (p ? calcola(p) : null), [p]);
  useEffect(() => { const f = (e) => { if (sporco) { e.preventDefault(); e.returnValue = ""; } }; addEventListener("beforeunload", f); return () => removeEventListener("beforeunload", f); }, [sporco]);
  if (!p) return h`<${Carica} stato=${st}>${() => ""}<//>`;

  const puoMod = puo(utente, "preventivi.modifica") && ["bozza", "da_approvare", "approvato"].includes(p.stato);
  const set = (k) => (v) => { setP((o) => ({ ...o, [k]: v })); setSporco(true); };
  const setTr = (k) => (v) => { setP((o) => ({ ...o, trasporto: { ...(o.trasporto || {}), [k]: v } })); setSporco(true); };
  const setRiga = (i, k) => (v) => { setP((o) => ({ ...o, righe: o.righe.map((r, j) => (j === i ? { ...r, [k]: v } : r)) })); setSporco(true); };
  const setMag = (i, k) => (v) => { setP((o) => ({ ...o, maggiorazioni: o.maggiorazioni.map((r, j) => (j === i ? { ...r, [k]: v } : r)) })); setSporco(true); };
  const sposta = (i, d) => { setP((o) => { const r = [...o.righe]; const [x] = r.splice(i, 1); r.splice(i + d, 0, x); return { ...o, righe: r }; }); setSporco(true); };

  const salva = async () => {
    if (p.stato === "approvato" && !(await chiedi(t("modifica_dopo_approvazione")))) return false;
    try { await api("/preventivi/" + id, { metodo: "PATCH", dati: { ...p, cliente_id: cliente?.id || null } }); avviso(t("salvato")); setSporco(false); await st.ricarica(); return true; }
    catch (e) { errore(e); return false; }
  };
  const azione = async (az) => {
    if (sporco && !(await salva())) return;
    if (["annulla", "segna_rifiutato", "segna_accettato"].includes(az) && !(await chiedi())) return;
    try { await api(`/preventivi/${id}/stato`, { metodo: "POST", dati: { azione: az } }); avviso(t("salvato")); st.ricarica(); }
    catch (e) { if (e.codice === "incompleto") avviso(`${t("cliente")} / ${t("righe")}: ${t("obbligatorio")}`, "errore"); else errore(e); }
  };
  const apriPdf = async () => { if (sporco && !(await salva())) return; window.open(`/api/v1/preventivi/${id}/pdf`, "_blank", "noopener"); };
  const duplica = async () => { try { vai("/preventivi/" + (await api(`/preventivi/${id}/duplica`, { metodo: "POST" })).id); } catch (e) { errore(e); } };

  const stati = {
    bozza: [["richiedi_approvazione", "preventivi.modifica"], ["approva", "preventivi.approva", "primario"]],
    da_approvare: [["approva", "preventivi.approva", "primario"], ["rimanda_in_bozza", "preventivi.modifica"]],
    approvato: [["rimanda_in_bozza", "preventivi.modifica"], ["segna_inviato", "preventivi.invia"]],
    inviato: [["segna_accettato", "preventivi.invia"], ["segna_rifiutato", "preventivi.invia"]],
    scaduto: [["segna_accettato", "preventivi.invia"], ["segna_rifiutato", "preventivi.invia"]],
  }[p.stato] || [];
  const inviabile = ["approvato", "inviato"].includes(p.stato) && puo(utente, "preventivi.invia");
  const tr = p.trasporto || {};

  return h`
  <${Testata} indietro="#/preventivi" titolo=${`${t("preventivo")} ${p.numero}`} sotto=${h`<${Stato} v=${p.stato} prefisso="pv_" /> · ${t("creato")} ${dataOra(p.creato_il)}${p.valido_fino ? ` · ${t("valido_fino")} ${data(p.valido_fino)}` : ""}`}
    azioni=${h`<${Bottone} icona="occhio" onClick=${apriPdf}>${t("anteprima_pdf")}<//>
      ${puo(utente, "preventivi.modifica") ? h`<${Bottone} icona="copia" onClick=${duplica}>${t("duplica")}<//>` : ""}
      ${puoMod ? h`<${Bottone} tipo="primario" onClick=${salva} disabled=${!sporco}>${t("salva")}<//>` : ""}`} />

  ${stati.some(([, perm]) => puo(utente, perm)) || inviabile || !["accettato", "rifiutato", "annullato"].includes(p.stato) ? h`<div class="flusso">
    ${stati.filter(([, perm]) => puo(utente, perm)).map(([az, , tipo]) => h`<${Bottone} tipo=${tipo || "secondario"} onClick=${() => azione(az)}>${t(az)}<//>`)}
    ${inviabile ? h`<${Bottone} tipo="primario" icona="invia" onClick=${async () => { if (sporco && !(await salva())) return; setModale("email"); }}>${t("invia_email")}<//>
      <${Bottone} icona="wa" onClick=${() => setModale("wa")}>${t("condividi_wa")}<//>` : ""}
    ${!["accettato", "rifiutato", "annullato"].includes(p.stato) && puo(utente, "preventivi.modifica") ? h`<${Bottone} tipo="fantasma" onClick=${() => azione("annulla")}>${t("annulla_preventivo")}<//>` : ""}
    ${["bozza", "da_approvare"].includes(p.stato) ? h`<p class="nota-flusso">${t("approvazione_nota")}</p>` : ""}
  </div>` : ""}
  ${p.link_pubblico ? h`<div class="link-cliente"><span>${t("link_cliente")}:</span><code>${p.link_pubblico}</code><button class="btn icona-sola" onClick=${() => copia(p.link_pubblico)} aria-label=${t("copia")}><${Icona} n="copia" /></button></div>` : ""}
  ${p.risposta_il ? h`<div class=${"esito " + p.stato}><b>${t("risposta_cliente")}:</b> ${t("pv_" + p.stato)} – ${p.risposta_nome || ""} · ${dataOra(p.risposta_il)}${p.risposta_nota ? h`<p>${p.risposta_nota}</p>` : ""}</div>` : ""}

  <div class="griglia-dettaglio editor">
    <div class="colonna-principale">
      <${Scheda} titolo=${t("cliente")}>
        <${SceltaCliente} valore=${cliente} onInput=${(c) => { setCliente(c); setSporco(true); }} disabilitato=${!puoMod} />
        <div class="griglia-campi">
          <${Campo} etichetta=${t("oggetto")} nome="oggetto" valore=${p.oggetto} onInput=${set("oggetto")} disabled=${!puoMod} />
          <${Scelta} etichetta=${t("lingua") + " (PDF)"} nome="lingua" valore=${p.lingua} onInput=${set("lingua")} opzioni=${[["it", "Italiano"], ["de", "Deutsch"], ["en", "English"]]} disabled=${!puoMod} />
          <${Scelta} etichetta=${t("sede")} nome="sede" valore=${p.sede || ""} onInput=${set("sede")} vuota="–" opzioni=${[["caltanissetta", t("sede_caltanissetta")], ["catania", t("sede_catania")]]} disabled=${!puoMod} />
        </div>
      <//>
      <${Scheda} titolo=${t("dettagli_trasporto")}>
        <div class="griglia-campi">
          ${["partenza", "destinazione", "data_ritiro", "merce", "peso", "quantita", "modalita", "mare"].map((k) => h`<${Campo} etichetta=${t(k)} nome=${"tr_" + k} valore=${tr[k]} onInput=${setTr(k)} disabled=${!puoMod} />`)}
        </div>
      <//>
      <${Scheda} titolo=${t("righe")}>
        <div class="righe-editor" role="table">
          <div class="riga-testa" role="row"><span>${t("descrizione")}</span><span>${t("quantita")}</span><span>${t("unita")}</span><span>${t("prezzo")}</span><span>${t("sconto_riga")}</span><span class="dx">${t("importo")}</span><span></span></div>
          ${p.righe.map((r, i) => h`<div class="riga-voce" role="row">
            <textarea aria-label=${t("descrizione")} rows="1" value=${r.descrizione} onInput=${(e) => setRiga(i, "descrizione")(e.target.value)} disabled=${!puoMod}></textarea>
            <input aria-label=${t("quantita")} inputmode="decimal" value=${r.quantita} onInput=${(e) => setRiga(i, "quantita")(e.target.value)} disabled=${!puoMod} />
            <input aria-label=${t("unita")} value=${r.unita} onInput=${(e) => setRiga(i, "unita")(e.target.value)} disabled=${!puoMod} />
            <input aria-label=${t("prezzo")} inputmode="decimal" value=${r.prezzo} onInput=${(e) => setRiga(i, "prezzo")(e.target.value)} disabled=${!puoMod} />
            <input aria-label=${t("sconto_riga")} inputmode="decimal" value=${r.sconto_perc} onInput=${(e) => setRiga(i, "sconto_perc")(e.target.value)} disabled=${!puoMod} />
            <span class="dx num">${euro(calcolo.righe[i]?.importo)}</span>
            <span class="riga-cmd">${puoMod ? h`
              <button class="btn icona-sola piccolo" disabled=${i === 0} onClick=${() => sposta(i, -1)} aria-label="▲">▲</button>
              <button class="btn icona-sola piccolo" disabled=${i === p.righe.length - 1} onClick=${() => sposta(i, 1)} aria-label="▼">▼</button>
              <button class="btn icona-sola piccolo" onClick=${() => { setP((o) => ({ ...o, righe: o.righe.filter((_, j) => j !== i) })); setSporco(true); }} aria-label=${t("elimina")}><${Icona} n="cestino" /></button>` : ""}</span>
          </div>`)}
        </div>
        ${puoMod ? h`<${Bottone} icona="piu" onClick=${() => { setP((o) => ({ ...o, righe: [...o.righe, rigaVuota()] })); setSporco(true); }}>${t("aggiungi_riga")}<//>` : ""}
      <//>
      <${Scheda} titolo=${t("maggiorazioni")}>
        ${(p.maggiorazioni || []).map((m, i) => h`<div class="riga-mag">
          <input aria-label=${t("descrizione")} placeholder=${t("descrizione")} value=${m.descrizione} onInput=${(e) => setMag(i, "descrizione")(e.target.value)} disabled=${!puoMod} />
          <select aria-label=${t("tipo")} value=${m.tipo} onChange=${(e) => setMag(i, "tipo")(e.target.value)} disabled=${!puoMod}><option value="importo">${t("in_euro")}</option><option value="perc">${t("in_percentuale")}</option></select>
          <input aria-label=${t("valore")} inputmode="decimal" value=${m.valore} onInput=${(e) => setMag(i, "valore")(e.target.value)} disabled=${!puoMod} />
          <span class="dx num">${euro(calcolo.maggiorazioni[i]?.importo)}</span>
          ${puoMod ? h`<button class="btn icona-sola piccolo" onClick=${() => { setP((o) => ({ ...o, maggiorazioni: o.maggiorazioni.filter((_, j) => j !== i) })); setSporco(true); }} aria-label=${t("elimina")}><${Icona} n="cestino" /></button>` : h`<span></span>`}
        </div>`)}
        ${puoMod ? h`<${Bottone} icona="piu" onClick=${() => { setP((o) => ({ ...o, maggiorazioni: [...(o.maggiorazioni || []), { descrizione: "", tipo: "importo", valore: 0 }] })); setSporco(true); }}>${t("aggiungi_maggiorazione")}<//>` : ""}
      <//>
      <${Scheda} titolo=${t("note")}>
        <${Campo} etichetta=${t("note") + " (PDF)"} nome="note" tipo="textarea" valore=${p.note} onInput=${set("note")} disabled=${!puoMod} rows="3" />
        <${Campo} etichetta=${t("note_interne")} nome="note_interne" tipo="textarea" valore=${p.note_interne} onInput=${set("note_interne")} disabled=${!puoMod} rows="2" />
      <//>
      <${Scheda} titolo=${t("documenti")}><${Documenti} ambito="preventivo" ambitoId=${p.id} documenti=${st.dati.documenti} onCambia=${st.ricarica} puoCaricare=${puo(utente, "preventivi.modifica")} /><//>
    </div>
    <aside class="colonna-laterale">
      <${Scheda} titolo=${t("totale")} classe="riepilogo-totali">
        <dl class="totali">
          <dt>${t("subtotale")}</dt><dd>${euro(calcolo.subtotale)}</dd>
          ${calcolo.sconto ? h`<dt>${t("sconto")} ${calcolo.sconto_perc}%</dt><dd>−${euro(calcolo.sconto)}</dd>` : ""}
          ${calcolo.maggiorazioni.map((m) => h`<dt>${m.descrizione || "–"}</dt><dd>${euro(m.importo)}</dd>`)}
          <dt>${t("imponibile")}</dt><dd>${euro(calcolo.imponibile)}</dd>
          <dt>${t("iva")} ${calcolo.iva_perc}%</dt><dd>${euro(calcolo.iva)}</dd>
          <dt class="grande">${t("totale")}</dt><dd class="grande">${euro(calcolo.totale)}</dd>
        </dl>
        <small class="aiuto">${t("calcolo_live")}</small>
        <div class="griglia-campi stretta">
          <${Campo} etichetta=${t("sconto_globale")} nome="sconto_perc" inputmode="decimal" valore=${p.sconto_perc} onInput=${set("sconto_perc")} disabled=${!puoMod} />
          <${Campo} etichetta=${t("aliquota_iva")} nome="iva_perc" inputmode="decimal" valore=${p.iva_perc} onInput=${set("iva_perc")} disabled=${!puoMod} />
        </div>
        ${impost?.iva_note?.length ? h`<${Scelta} etichetta=${t("nota_iva")} nome="iva_nota" valore=${p.iva_nota || ""} onInput=${set("iva_nota")} vuota="–" opzioni=${[...new Set([...(impost.iva_note || []), p.iva_nota].filter(Boolean))].map((x) => [x, x])} disabled=${!puoMod} />`
          : h`<${Campo} etichetta=${t("nota_iva")} nome="iva_nota" valore=${p.iva_nota} onInput=${set("iva_nota")} disabled=${!puoMod} />`}
        <${Campo} etichetta=${t("pagamento")} nome="pagamento" tipo="textarea" rows="2" valore=${p.pagamento} onInput=${set("pagamento")} disabled=${!puoMod} />
        <${Campo} etichetta=${t("validita")} nome="validita_giorni" inputmode="numeric" valore=${p.validita_giorni} onInput=${set("validita_giorni")} disabled=${!puoMod} />
      <//>
      <${Scheda} titolo=${t("storico")}>
        <ol class="cronologia compatta">${st.dati.eventi.map((e) => h`<li><div class="cron-testa"><b>${nomeEvento(e.evento)}</b><span>${dataOra(e.il)}${e.utente ? " · " + e.utente : ""}</span></div>${e.dettagli?.a || e.dettagli?.nome || e.dettagli?.numero || e.dettagli?.nota ? h`<p>${e.dettagli.a || e.dettagli.nome || e.dettagli.numero || e.dettagli.nota}</p>` : ""}</li>`)}</ol>
      <//>
    </aside>
  </div>
  ${modale === "email" ? h`<${ModaleEmail} p=${p} cliente=${cliente} onChiudi=${() => setModale(null)} onFatto=${() => { setModale(null); st.ricarica(); }} />` : ""}
  ${modale === "wa" ? h`<${ModaleWa} p=${p} cliente=${cliente} onChiudi=${() => setModale(null)} onFatto=${() => { setModale(null); st.ricarica(); }} />` : ""}`;
}

const TESTI_EMAIL = {
  it: (p) => `Gentile cliente,\n\nin allegato trova il nostro preventivo n. ${p.numero}${p.oggetto ? ` relativo a: ${p.oggetto}` : ""}.\nPuò visualizzarlo e accettarlo anche online tramite il link indicato nel documento.\n\nRestiamo a disposizione per qualsiasi chiarimento.\n\nCordiali saluti\nCavaleri S.r.l.`,
  de: (p) => `Sehr geehrte Damen und Herren,\n\nanbei erhalten Sie unser Angebot Nr. ${p.numero}${p.oggetto ? ` zu: ${p.oggetto}` : ""}.\nSie können es auch online über den Link im Dokument ansehen und annehmen.\n\nFür Rückfragen stehen wir gerne zur Verfügung.\n\nMit freundlichen Grüßen\nCavaleri S.r.l.`,
  en: (p) => `Dear customer,\n\nplease find attached our quotation no. ${p.numero}${p.oggetto ? ` for: ${p.oggetto}` : ""}.\nYou can also view and accept it online via the link in the document.\n\nWe remain at your disposal for any questions.\n\nKind regards\nCavaleri S.r.l.`,
};
function ModaleEmail({ p, cliente, onChiudi, onFatto }) {
  const [a, setA] = useState(cliente?.email || ""), [ogg, setOgg] = useState({ it: "Preventivo", de: "Angebot", en: "Quotation" }[p.lingua] + " " + p.numero + " – Cavaleri S.r.l."), [msg, setMsg] = useState(TESTI_EMAIL[p.lingua](p));
  const invia = async () => {
    try {
      const r = await api(`/preventivi/${p.id}/invia`, { metodo: "POST", dati: { a, oggetto: ogg, messaggio: msg } });
      if (r.inviato) { avviso(t("email_inviata")); onFatto(); } else if (r.locale) { avviso(t("email_locale")); onFatto(); }
      else avviso(r.motivo === "smtp_mancante" ? t("smtp_mancante") : `${t("errore")} ${r.motivo || ""}`, "errore");
    } catch (e) { errore(e); }
  };
  return h`<${Modale} titolo=${t("invia_email")} onChiudi=${onChiudi} largo>
    <${Campo} etichetta=${t("destinatario")} nome="m_a" tipo="email" valore=${a} onInput=${setA} richiesto />
    <${Campo} etichetta=${t("oggetto")} nome="m_ogg" valore=${ogg} onInput=${setOgg} />
    <${Campo} etichetta=${t("messaggio")} nome="m_msg" tipo="textarea" rows="9" valore=${msg} onInput=${setMsg} />
    <p class="aiuto"><${Icona} n="allegato" /> ${p.numero}.pdf</p>
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" icona="invia" onClick=${invia} disabled=${!a}>${t("invia")}<//></div><//>`;
}
function ModaleWa({ p, cliente, onChiudi, onFatto }) {
  const [n, setN] = useState(cliente?.telefono || "");
  const apri = async () => { try { const r = await api(`/preventivi/${p.id}/whatsapp`, { metodo: "POST", dati: { numero: n } }); window.open(r.url, "_blank", "noopener"); onFatto(); } catch (e) { errore(e); } };
  return h`<${Modale} titolo=${t("condividi_wa")} onChiudi=${onChiudi}>
    <${Campo} etichetta=${t("numero_wa")} nome="wa_n" tipo="tel" valore=${n} onInput=${setN} placeholder="+39 …" richiesto />
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" icona="wa" onClick=${apri} disabled=${n.replace(/\D/g, "").length < 8}>${t("apri_wa")}<//></div><//>`;
}
