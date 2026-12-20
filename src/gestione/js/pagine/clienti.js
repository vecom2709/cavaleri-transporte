// Kundenverwaltung (CRM): Liste, Kundenakte mit Ansprechpersonen, Verlauf, Angeboten, Anfragen und Dokumenten
import { useState } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Stato, Testata, Bottone, Campo, Scelta, Modale, useModulo, vai, avviso, errore, chiedi, Icona } from "../ui.js";
import { t, dataOra, data, euro } from "../i18n.js";

const puo = (u, p) => u.permessi.includes("*") || u.permessi.includes(p);
const nomeCliente = (c) => c.ragione_sociale || c.nome || "–";

export function ElencoClienti({ utente }) {
  const [f, setF] = useState({ cerca: "", tipo: "", archiviati: "" });
  const [nuovo, setNuovo] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const st = useDati("/clienti" + (qs ? "?" + qs : ""));
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  return h`<${Testata} titolo=${t("nav_clienti")} azioni=${h`
      ${puo(utente, "clienti.esporta") ? h`<a class="btn secondario" href="/api/v1/clienti/esporta" download><${Icona} n="scarica" />${t("esporta_csv")}</a>` : ""}
      ${puo(utente, "clienti.modifica") ? h`<${Bottone} tipo="primario" icona="piu" onClick=${() => setNuovo(true)}>${t("nuovo_cliente")}<//>` : ""}`} />
    <div class="filtri">
      <input type="search" class="cerca" placeholder=${t("cerca")} value=${f.cerca} onInput=${(e) => set("cerca")(e.target.value)} aria-label=${t("cerca")} />
      <${Scelta} etichetta=${t("tipo")} nome="f_tipo" valore=${f.tipo} onInput=${set("tipo")} vuota=${t("tutti")} opzioni=${[["azienda", t("azienda")], ["privato", t("privato")]]} />
      <${Scelta} etichetta=${t("stato")} nome="f_arch" valore=${f.archiviati} onInput=${set("archiviati")} opzioni=${[["", t("st_attivo")], ["1", t("archiviati")]]} />
    </div>
    <${Scheda}><${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.clienti} onRiga=${(c) => vai("/clienti/" + c.id)} colonne=${[
      { titolo: t("cliente"), valore: (c) => h`<b>${nomeCliente(c)}</b>${c.ragione_sociale && c.nome ? h`<small class="blocco">${c.nome}</small>` : ""}` },
      { titolo: t("email"), valore: (c) => c.email || "–" },
      { titolo: t("telefono"), valore: (c) => c.telefono || "–" },
      { titolo: t("citta"), valore: (c) => c.citta || "–" },
      { titolo: t("etichette").split(" (")[0], valore: (c) => (c.etichette || []).map((e) => h`<span class="tag">${e}</span>`) },
      { titolo: t("nav_preventivi"), classe: "dx num", valore: (c) => c.preventivi }]} />`}<//><//>
    ${nuovo ? h`<${ModuloCliente} onChiudi=${() => setNuovo(false)} onSalvato=${(id) => vai("/clienti/" + id)} />` : ""}`;
}

function ModuloCliente({ cliente, onChiudi, onSalvato }) {
  const m = useModulo(cliente ? { ...cliente, etichette: (cliente.etichette || []).join(", ") } : { tipo: "azienda", lingua: "it", paese: "IT" });
  const salva = async () => {
    const dati = { ...m.v, etichette: String(m.v.etichette || "").split(",").map((x) => x.trim()).filter(Boolean) };
    try {
      if (cliente) { await api("/clienti/" + cliente.id, { metodo: "PATCH", dati }); onSalvato(cliente.id); }
      else onSalvato((await api("/clienti", { metodo: "POST", dati })).id);
      avviso(t("salvato"));
    } catch (e) { m.daErrore(e); }
  };
  const F = (k, l, x = {}) => h`<${Campo} etichetta=${t(l || k)} nome=${k} valore=${m.v[k]} onInput=${m.set(k)} errore=${m.err[k]} ...${x} />`;
  return h`<${Modale} titolo=${cliente ? nomeCliente(cliente) : t("nuovo_cliente")} onChiudi=${onChiudi} largo>
    <div class="griglia-campi">
      <${Scelta} etichetta=${t("tipo")} nome="tipo" valore=${m.v.tipo} onInput=${m.set("tipo")} opzioni=${[["azienda", t("azienda")], ["privato", t("privato")]]} />
      ${m.v.tipo === "azienda" ? F("ragione_sociale", null, { richiesto: true }) : ""}
      ${F("nome", "referente", { richiesto: m.v.tipo === "privato" })}
      ${F("email", null, { tipo: "email" })}${F("telefono", null, { tipo: "tel" })}
      ${m.v.tipo === "azienda" ? h`${F("piva")}${F("sdi")}${F("pec", null, { tipo: "email" })}` : ""}${F("codice_fiscale")}
      ${F("indirizzo")}${F("cap")}${F("citta")}${F("provincia")}${F("paese")}
      <${Scelta} etichetta=${t("lingua")} nome="lingua" valore=${m.v.lingua} onInput=${m.set("lingua")} opzioni=${[["it", "Italiano"], ["de", "Deutsch"], ["en", "English"]]} />
      ${F("etichette")}
    </div>
    <${Campo} etichetta=${t("note")} nome="note" tipo="textarea" valore=${m.v.note} onInput=${m.set("note")} />
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}

export function DettaglioCliente({ id, utente }) {
  const st = useDati("/clienti/" + id);
  const [modifica, setModifica] = useState(false), [contatto, setContatto] = useState(null), [nota, setNota] = useState(false);
  const mod = puo(utente, "clienti.modifica");
  return h`<${Carica} stato=${st}>${(d) => { const c = d.cliente; return h`
    <${Testata} indietro="#/clienti" titolo=${nomeCliente(c)} sotto=${[c.tipo === "azienda" ? t("azienda") : t("privato"), c.citta, c.archiviato ? t("archiviati") : ""].filter(Boolean).join(" · ")}
      azioni=${mod ? h`
        <${Bottone} onClick=${async () => { if (await chiedi()) { try { await api("/clienti/" + id, { metodo: "PATCH", dati: { archiviato: !c.archiviato } }); st.ricarica(); } catch (e) { errore(e); } } }}>${c.archiviato ? t("ripristina") : t("archivia")}<//>
        <${Bottone} tipo="primario" onClick=${() => setModifica(true)}>${t("modifica")}<//>` : ""} />
    <div class="griglia-dettaglio">
      <div class="colonna-principale">
        <${Scheda} titolo=${t("comunicazioni")} azioni=${mod ? h`<${Bottone} icona="piu" onClick=${() => setNota(true)}>${t("nuova_nota")}<//>` : ""}>
          ${d.comunicazioni.length ? h`<ol class="cronologia">${d.comunicazioni.map((x) => h`<li class=${"c-" + x.tipo}>
            <div class="cron-testa"><b>${t("com_" + x.tipo)}</b><span>${dataOra(x.il)}${x.utente ? " · " + x.utente : ""}</span></div>
            <p>${x.testo}</p>${x.rif_tipo === "preventivo" && x.rif_id ? h`<a class="link" href=${"#/preventivi/" + x.rif_id}>${t("preventivo")} →</a>` : ""}</li>`)}</ol>` : h`<div class="vuoto">${t("nessun_dato")}</div>`}
        <//>
        <${Scheda} titolo=${t("nav_preventivi")} azioni=${puo(utente, "preventivi.modifica") ? h`<${Bottone} icona="piu" onClick=${async () => { try { const r = await api("/preventivi", { metodo: "POST", dati: { cliente_id: c.id, lingua: c.lingua } }); vai("/preventivi/" + r.id); } catch (e) { errore(e); } }}>${t("nuovo_preventivo")}<//>` : ""}>
          <${Tabella} righe=${d.preventivi} onRiga=${(p) => vai("/preventivi/" + p.id)} colonne=${[
            { titolo: t("numero"), valore: (p) => h`<b>${p.numero}</b>` }, { titolo: t("oggetto"), valore: (p) => p.oggetto || "–" },
            { titolo: t("stato"), valore: (p) => h`<${Stato} v=${p.stato} prefisso="pv_" />` }, { titolo: t("totale"), classe: "dx num", valore: (p) => euro(p.totale) }]} /><//>
        <${Scheda} titolo=${t("nav_richieste")}>
          <${Tabella} righe=${d.richieste} onRiga=${(r) => vai("/richieste/" + r.id)} colonne=${[
            { titolo: t("rif"), valore: (r) => h`<b>${r.rif}</b>` }, { titolo: t("tipo"), valore: (r) => t("tipo_" + r.tipo) },
            { titolo: t("stato"), valore: (r) => h`<${Stato} v=${r.stato} />` }, { titolo: t("data"), classe: "dx", valore: (r) => data(r.creata_il) }]} /><//>
        <${Scheda} titolo=${t("documenti")}><${Documenti} ambito="cliente" ambitoId=${c.id} documenti=${d.documenti} onCambia=${st.ricarica} puoCaricare=${mod} /><//>
      </div>
      <aside class="colonna-laterale">
        <${Scheda} titolo=${t("dettagli")}>
          <dl class="dati compatti">
            ${c.ragione_sociale && c.nome ? h`<dt>${t("referente")}</dt><dd>${c.nome}</dd>` : ""}
            <dt>${t("email")}</dt><dd>${c.email ? h`<a href=${"mailto:" + c.email}>${c.email}</a>` : "–"}</dd>
            <dt>${t("telefono")}</dt><dd>${c.telefono ? h`<a href=${"tel:" + c.telefono.replace(/\s/g, "")}>${c.telefono}</a>` : "–"}</dd>
            ${c.piva ? h`<dt>${t("piva")}</dt><dd>${c.piva}</dd>` : ""}${c.codice_fiscale ? h`<dt>${t("codice_fiscale")}</dt><dd>${c.codice_fiscale}</dd>` : ""}
            ${c.sdi ? h`<dt>${t("sdi")}</dt><dd>${c.sdi}</dd>` : ""}${c.pec ? h`<dt>${t("pec")}</dt><dd>${c.pec}</dd>` : ""}
            ${c.indirizzo || c.citta ? h`<dt>${t("indirizzo")}</dt><dd>${[c.indirizzo, [c.cap, c.citta, c.provincia && `(${c.provincia})`].filter(Boolean).join(" "), c.paese !== "IT" ? c.paese : ""].filter(Boolean).join(", ")}</dd>` : ""}
            <dt>${t("lingua")}</dt><dd>${(c.lingua || "it").toUpperCase()}</dd>
          </dl>
          ${(c.etichette || []).length ? h`<div class="tags">${c.etichette.map((e) => h`<span class="tag">${e}</span>`)}</div>` : ""}
          ${c.note ? h`<p class="nota-cliente">${c.note}</p>` : ""}
        <//>
        <${Scheda} titolo=${t("contatti")} azioni=${mod ? h`<button class="btn icona-sola" onClick=${() => setContatto({})} aria-label=${t("nuovo_contatto")}><${Icona} n="piu" /></button>` : ""}>
          ${d.contatti.length ? h`<ul class="contatti">${d.contatti.map((x) => h`<li><div><b>${x.nome}</b>${x.ruolo ? h`<small>${x.ruolo}</small>` : ""}</div>
            <div class="contatto-dati">${x.telefono ? h`<a href=${"tel:" + x.telefono.replace(/\s/g, "")}>${x.telefono}</a>` : ""}${x.email ? h`<a href=${"mailto:" + x.email}>${x.email}</a>` : ""}</div>
            ${mod ? h`<button class="link piccolo" onClick=${() => setContatto(x)}>${t("modifica")}</button>` : ""}</li>`)}</ul>` : h`<p class="muto">${t("nessun_dato")}</p>`}
        <//>
      </aside>
    </div>
    ${modifica ? h`<${ModuloCliente} cliente=${c} onChiudi=${() => setModifica(false)} onSalvato=${() => { setModifica(false); st.ricarica(); }} />` : ""}
    ${contatto ? h`<${ModuloContatto} clienteId=${c.id} contatto=${contatto} onChiudi=${() => setContatto(null)} onSalvato=${() => { setContatto(null); st.ricarica(); }} />` : ""}
    ${nota ? h`<${ModuloNota} clienteId=${c.id} onChiudi=${() => setNota(false)} onSalvato=${() => { setNota(false); st.ricarica(); }} />` : ""}`; }}<//>`;
}

function ModuloContatto({ clienteId, contatto, onChiudi, onSalvato }) {
  const m = useModulo({ nome: "", ruolo: "", telefono: "", email: "", note: "", ...contatto });
  const salva = async () => { try { if (contatto.id) await api("/contatti/" + contatto.id, { metodo: "PATCH", dati: m.v }); else await api(`/clienti/${clienteId}/contatti`, { metodo: "POST", dati: m.v }); onSalvato(); } catch (e) { m.daErrore(e); } };
  const elimina = async () => { if (await chiedi()) { try { await api("/contatti/" + contatto.id, { metodo: "DELETE" }); onSalvato(); } catch (e) { errore(e); } } };
  return h`<${Modale} titolo=${contatto.id ? contatto.nome : t("nuovo_contatto")} onChiudi=${onChiudi}>
    <div class="griglia-campi">
      <${Campo} etichetta=${t("nome")} nome="c_nome" valore=${m.v.nome} onInput=${m.set("nome")} errore=${m.err.nome} richiesto />
      <${Campo} etichetta=${t("ruolo")} nome="c_ruolo" valore=${m.v.ruolo} onInput=${m.set("ruolo")} />
      <${Campo} etichetta=${t("telefono")} nome="c_tel" tipo="tel" valore=${m.v.telefono} onInput=${m.set("telefono")} />
      <${Campo} etichetta=${t("email")} nome="c_email" tipo="email" valore=${m.v.email} onInput=${m.set("email")} />
    </div>
    <${Campo} etichetta=${t("note")} nome="c_note" tipo="textarea" valore=${m.v.note} onInput=${m.set("note")} rows="2" />
    <div class="riga-azioni">${contatto.id ? h`<${Bottone} tipo="pericolo" onClick=${elimina}>${t("elimina")}<//>` : ""}<span class="spazio"></span><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}
function ModuloNota({ clienteId, onChiudi, onSalvato }) {
  const m = useModulo({ tipo: "chiamata", testo: "" });
  const salva = async () => { try { await api(`/clienti/${clienteId}/comunicazioni`, { metodo: "POST", dati: m.v }); onSalvato(); } catch (e) { m.daErrore(e); } };
  return h`<${Modale} titolo=${t("nuova_nota")} onChiudi=${onChiudi}>
    <${Scelta} etichetta=${t("tipo")} nome="n_tipo" valore=${m.v.tipo} onInput=${m.set("tipo")} opzioni=${["chiamata", "email", "whatsapp", "incontro", "nota"].map((x) => [x, t("com_" + x)])} />
    <${Campo} etichetta=${t("note")} nome="n_testo" tipo="textarea" valore=${m.v.testo} onInput=${m.set("testo")} errore=${m.err.testo} richiesto />
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}

/** Private Dokumente zu Kunde, Anfrage oder Angebot (Ablage in Netlify Blobs, Abruf nur angemeldet) */
export function Documenti({ ambito, ambitoId, documenti, onCambia, puoCaricare }) {
  const [carica, setCarica] = useState(false);
  const scegli = async (e) => {
    const f = e.target.files?.[0]; if (!f) return; e.target.value = "";
    const fd = new FormData(); fd.append("ambito", ambito); fd.append("ambito_id", ambitoId); fd.append("file", f);
    setCarica(true);
    try { await api("/documenti", { metodo: "POST", file: fd }); avviso(t("salvato")); onCambia(); } catch (er) { errore(er); } finally { setCarica(false); }
  };
  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
  return h`${documenti?.length ? h`<ul class="documenti">${documenti.map((d) => h`<li><${Icona} n="allegato" /><a href=${"/api/v1/documenti/" + d.id} download>${d.nome}</a><small>${kb(d.byte)} · ${data(d.creato_il)}</small>
      ${puoCaricare ? h`<button class="btn icona-sola piccolo" aria-label=${t("elimina")} onClick=${async () => { if (await chiedi()) { try { await api("/documenti/" + d.id, { metodo: "DELETE" }); onCambia(); } catch (er) { errore(er); } } }}><${Icona} n="cestino" /></button>` : ""}</li>`)}</ul>`
    : h`<p class="muto">${t("nessun_dato")}</p>`}
    ${puoCaricare ? h`<label class=${"btn secondario carica" + (carica ? " occupato" : "")}><${Icona} n="allegato" />${t("carica_file")}<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.docx,.xlsx,.zip" onChange=${scegli} hidden /></label>
      <small class="aiuto">PDF, JPG, PNG, WEBP, HEIC, DOCX, XLSX, ZIP · max 15 MB</small>` : ""}`;
}
