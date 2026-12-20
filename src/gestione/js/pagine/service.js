// Vecom Service Center: Supportanfragen (alle), Systemzustand, Fehler und Sicherungen (nur Vecom Design / service.gestisci)
import { useState } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Testata, Bottone, Campo, Scelta, Modale, useModulo, avviso, errore, chiedi } from "../ui.js";
import { t, dataOra } from "../i18n.js";

const puo = (u, p) => u.permessi.includes("*") || u.permessi.includes(p);
const COL = { aperta: "blu", in_lavorazione: "ambra", risolta: "verde", chiusa: "grigio" };

export default function Service({ utente }) {
  const gestisce = puo(utente, "service.gestisci");
  const [scheda, setScheda] = useState("supporto");
  const info = useDati("/service/info");
  const schede = [["supporto", t("sv_supporto")], ...(gestisce ? [["stato", t("sv_stato")], ["errori", t("sv_errori")], ["backup", t("sv_backup")]] : []), ["doc", t("sv_doc")]];
  return h`<${Testata} titolo=${t("nav_service")} sotto=${info.dati ? `${t("versione_sistema")}: ${info.dati.versione.commit || info.dati.versione.contesto || "–"}` : ""} />
    <div class="schede-lingua" role="tablist">${schede.map(([k, l]) => h`<button role="tab" aria-selected=${k === scheda} class=${k === scheda ? "attiva" : ""} onClick=${() => setScheda(k)}>${l}</button>`)}</div>
    ${scheda === "supporto" ? h`<${Supporto} gestisce=${gestisce} />` : ""}
    ${scheda === "stato" ? h`<${Stato} />` : ""}
    ${scheda === "errori" ? h`<${Errori} />` : ""}
    ${scheda === "backup" ? h`<${Backup} />` : ""}
    ${scheda === "doc" ? h`<${Scheda} titolo=${t("sv_doc")}>
      <p><b>${t("contratto_servizio")}:</b> ${info.dati?.contratto || t("contratto_nessuno")}</p>
      <p>${t("manuale")}: <a href="/gestione/manuale.html" target="_blank" rel="noopener">MANUALE-BUSINESS-CENTER</a></p>
      <p>Vecom Design · <a href=${"mailto:" + (info.dati?.email_supporto || "kontakt@vecom-design.it")}>${info.dati?.email_supporto || "kontakt@vecom-design.it"}</a></p><//>` : ""}`;
}

function Supporto({ gestisce }) {
  const st = useDati("/supporto");
  const [nuova, setNuova] = useState(false), [apri, setApri] = useState(null);
  return h`<${Scheda} titolo=${t("sv_supporto")} azioni=${h`<${Bottone} tipo="primario" icona="piu" onClick=${() => setNuova(true)}>${t("nuova_richiesta_supporto")}<//>`}>
    <${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.richieste} onRiga=${(r) => setApri(r)} colonne=${[
      { titolo: t("oggetto"), valore: (r) => h`<b>${r.oggetto}</b><small class="blocco">${r.utente || ""}</small>` },
      { titolo: t("priorita_s"), valore: (r) => t("pr_" + r.priorita) },
      { titolo: t("stato"), valore: (r) => h`<span class=${"badge " + COL[r.stato]}>${t("ts_" + r.stato)}</span>` },
      { titolo: t("data"), classe: "dx", valore: (r) => dataOra(r.creato_il) }]} />`}<//>
    ${nuova ? h`<${NuovaSupporto} onChiudi=${() => setNuova(false)} onFatto=${() => { setNuova(false); st.ricarica(); }} />` : ""}
    ${apri ? h`<${DettaglioSupporto} r=${apri} gestisce=${gestisce} onChiudi=${() => setApri(null)} onFatto=${() => { setApri(null); st.ricarica(); }} />` : ""}<//>`;
}
function NuovaSupporto({ onChiudi, onFatto }) {
  const m = useModulo({ oggetto: "", testo: "", priorita: "normale", pagina: "" });
  const invia = async () => { try { await api("/supporto", { metodo: "POST", dati: m.v }); avviso(t("supporto_inviato")); onFatto(); } catch (e) { m.daErrore(e); } };
  return h`<${Modale} titolo=${t("nuova_richiesta_supporto")} onChiudi=${onChiudi}>
    <${Campo} etichetta=${t("oggetto")} nome="s_ogg" valore=${m.v.oggetto} onInput=${m.set("oggetto")} errore=${m.err.oggetto} richiesto />
    <${Scelta} etichetta=${t("priorita_s")} nome="s_pr" valore=${m.v.priorita} onInput=${m.set("priorita")} opzioni=${["bassa", "normale", "alta", "urgente"].map((p) => [p, t("pr_" + p)])} />
    <${Campo} etichetta=${t("messaggio")} nome="s_txt" tipo="textarea" rows="6" valore=${m.v.testo} onInput=${m.set("testo")} errore=${m.err.testo} richiesto />
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" icona="invia" onClick=${invia}>${t("invia")}<//></div><//>`;
}
function DettaglioSupporto({ r, gestisce, onChiudi, onFatto }) {
  const [stato, setStato] = useState(r.stato), [risposta, setRisposta] = useState(r.risposta || "");
  const salva = async () => { try { await api("/supporto/" + r.id, { metodo: "PATCH", dati: { stato, risposta } }); avviso(t("salvato")); onFatto(); } catch (e) { errore(e); } };
  return h`<${Modale} titolo=${r.oggetto} onChiudi=${onChiudi}>
    <p class="aiuto">${r.utente || ""} · ${dataOra(r.creato_il)} · ${t("pr_" + r.priorita)}</p><div class="riepilogo">${r.testo}</div>
    ${gestisce ? h`<${Scelta} etichetta=${t("stato")} nome="s_st" valore=${stato} onInput=${setStato} opzioni=${["aperta", "in_lavorazione", "risolta", "chiusa"].map((s) => [s, t("ts_" + s)])} />
      <${Campo} etichetta=${t("risposta")} nome="s_risp" tipo="textarea" rows="4" valore=${risposta} onInput=${setRisposta} />
      <div class="riga-azioni"><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div>`
      : h`<p><b>${t("stato")}:</b> ${t("ts_" + r.stato)}</p>${r.risposta ? h`<p><b>${t("risposta")}:</b></p><div class="riepilogo">${r.risposta}</div>` : ""}`}<//>`;
}
function Stato() {
  const st = useDati("/service/stato");
  return h`<${Carica} stato=${st}>${(d) => h`<div class="griglia-2">
    <${Scheda} titolo=${t("sv_stato")}><dl class="dati">
      <dt>${t("db_ok")}</dt><dd><span class="badge verde">✓</span></dd><dt>${t("latenza")}</dt><dd>${d.latenza_db_ms} ms</dd>
      <dt>${t("ultimo_backup")}</dt><dd>${d.ultimo_backup ? dataOra(d.ultimo_backup.il) : "–"}</dd><dt>${t("errori_24h")}</dt><dd>${d.errori_24h}</dd></dl>
      <dl class="dati compatti">${Object.entries(d.conteggi).map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl><//>
    <${Scheda} titolo=${t("configurazione")}><dl class="dati">${Object.entries(d.config).map(([k, v]) => h`<dt>${t("cfg_" + k)}</dt><dd><span class=${"badge " + (v ? "verde" : "ambra")}>${v ? t("attivo_si") : t("attivo_no")}</span></dd>`)}</dl><//>
  </div>`}<//>`;
}
function Errori() {
  const st = useDati("/service/errori");
  return h`<${Scheda} titolo=${t("sv_errori")} azioni=${h`<${Bottone} onClick=${async () => { if (await chiedi()) { try { await api("/service/errori", { metodo: "DELETE" }); st.ricarica(); } catch (e) { errore(e); } } }}>${t("svuota_errori")}<//>`}>
    <${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.errori} colonne=${[{ titolo: t("data"), valore: (x) => dataOra(x.il) }, { titolo: "", valore: (x) => h`<code>${x.metodo} ${x.percorso}</code>` },
      { titolo: t("descrizione"), valore: (x) => h`<span title=${x.dettagli || ""}>${x.messaggio}</span>` }]} />`}<//><//>`;
}
function Backup() {
  const st = useDati("/service/backup");
  const [rip, setRip] = useState(null), [conf, setConf] = useState("");
  return h`<${Scheda} titolo=${t("sv_backup")} azioni=${h`<${Bottone} tipo="primario" onClick=${async () => { try { await api("/service/backup", { metodo: "POST" }); avviso(t("salvato")); st.ricarica(); } catch (e) { errore(e); } }}>${t("esegui_backup")}<//>`}>
    <${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.backup} colonne=${[{ titolo: t("data"), valore: (b) => h`<code>${b.nome}</code>` },
      { titolo: "", classe: "dx", valore: (b) => h`<div class="azioni-riga"><a class="link piccolo" href=${"/api/v1/service/backup/" + b.nome} download>${t("scarica")}</a><button class="link piccolo" onClick=${() => { setRip(b.nome); setConf(""); }}>${t("ripristina_backup")}</button></div>` }]} />`}<//>
    ${rip ? h`<${Modale} titolo=${`${t("ripristina_backup")}: ${rip}`} onChiudi=${() => setRip(null)}><p>${t("conferma_ripristino")}</p>
      <input value=${conf} onInput=${(e) => setConf(e.target.value)} aria-label="RIPRISTINA" />
      <div class="riga-azioni"><${Bottone} onClick=${() => setRip(null)}>${t("annulla")}<//><${Bottone} tipo="pericolo" disabled=${conf !== "RIPRISTINA"} onClick=${async () => { try { await api("/service/ripristino", { metodo: "POST", dati: { nome: rip, conferma: conf } }); location.reload(); } catch (e) { errore(e); } }}>${t("ripristina_backup")}<//></div><//>` : ""}<//>`;
}
