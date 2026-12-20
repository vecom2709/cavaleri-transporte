// Karriere: Stellen (IT/DE/EN, Veröffentlichung) und Bewerbungen (Status, Bewertung, Lebenslauf, Löschung)
import { useState } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Testata, Bottone, Campo, Scelta, Spunta, Modale, vai, avviso, errore, chiedi, Stato } from "../ui.js";
import { t, data, dataOra, getLingua } from "../i18n.js";
import { Documenti } from "./clienti.js";

const CONTRATTI = ["tempo_indeterminato", "tempo_determinato", "stagionale", "apprendistato", "altro"];
const STATI = ["nuova", "in_valutazione", "colloquio", "assunta", "scartata", "ritirata"];
const tit = (x) => x?.[getLingua()] || x?.it || "–";

export function Carriere() {
  const sp = useDati("/posizioni");
  const [f, setF] = useState({ stato: "", posizione: "" });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const sc = useDati("/candidature" + (qs ? "?" + qs : ""));
  const [pos, setPos] = useState(null);
  return h`<${Testata} titolo=${t("nav_carriere")} azioni=${h`<${Bottone} tipo="primario" icona="piu" onClick=${() => setPos({})}>${t("nuova_posizione")}<//>`} />
    <${Scheda} titolo=${t("posizioni")}><${Carica} stato=${sp}>${(d) => h`<${Tabella} righe=${d.posizioni} onRiga=${(p) => setPos(p)} colonne=${[
      { titolo: t("titolo"), valore: (p) => h`<b>${tit(p.titolo)}</b><small class="blocco">${[p.sede && t("sede_" + p.sede), p.tipo_contratto && t("ct_" + p.tipo_contratto)].filter(Boolean).join(" · ")}</small>` },
      { titolo: t("stato"), valore: (p) => (p.attiva ? h`<span class="badge verde">web</span>` : h`<span class="badge grigio">${t("pv_bozza")}</span>`) },
      { titolo: t("scade_il"), valore: (p) => data(p.scade_il) },
      { titolo: t("candidature"), classe: "dx num", valore: (p) => h`${p.candidature}${p.nuove ? h` <span class="badge blu">+${p.nuove}</span>` : ""}` }]} />`}<//><//>
    <${Scheda} titolo=${t("candidature")}>
      <div class="filtri">
        <${Scelta} etichetta=${t("stato")} nome="c_st" valore=${f.stato} onInput=${(v) => setF((o) => ({ ...o, stato: v }))} vuota=${t("tutte")} opzioni=${STATI.map((s) => [s, t("cs_" + s)])} />
        <${Scelta} etichetta=${t("posizione")} nome="c_pos" valore=${f.posizione} onInput=${(v) => setF((o) => ({ ...o, posizione: v }))} vuota=${t("tutte")}
          opzioni=${[["spontanee", t("spontanee")], ...(sp.dati?.posizioni || []).map((p) => [String(p.id), tit(p.titolo)])]} />
      </div>
      <${Carica} stato=${sc}>${(d) => h`<${Tabella} righe=${d.candidature} onRiga=${(c) => vai("/carriere/candidature/" + c.id)} colonne=${[
        { titolo: t("nome"), valore: (c) => h`<b>${c.nome}</b><small class="blocco">${c.email}</small>` },
        { titolo: t("posizione"), valore: (c) => (c.posizione ? tit(c.posizione) : h`<span class="muto">${t("spontanea")}</span>`) },
        { titolo: t("stato"), valore: (c) => h`<${Stato} v=${c.stato} prefisso="cs_" />` },
        { titolo: t("valutazione"), valore: (c) => (c.valutazione ? "★".repeat(c.valutazione) : "–") },
        { titolo: t("data"), classe: "dx", valore: (c) => dataOra(c.creato_il) }]} />`}<//>
    <//>
    ${pos ? h`<${ModuloPosizione} p=${pos} onChiudi=${() => setPos(null)} onFatto=${() => { setPos(null); sp.ricarica(); }} />` : ""}`;
}

function ModuloPosizione({ p, onChiudi, onFatto }) {
  const [v, setV] = useState({ titolo: {}, descrizione: {}, requisiti: {}, offerta: {}, sede: "", tipo_contratto: "", attiva: false, ...p });
  const [lingua, setLingua] = useState("it");
  const setL = (k) => (x) => setV((o) => ({ ...o, [k]: { ...(o[k] || {}), [lingua]: x } }));
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const salva = async () => {
    try { if (p.id) await api("/posizioni/" + p.id, { metodo: "PATCH", dati: v }); else await api("/posizioni", { metodo: "POST", dati: v }); avviso(t("salvato")); onFatto(); }
    catch (e) { e.campi ? avviso(`${Object.keys(e.campi).map((k) => t(k === "descrizione" ? "descrizione_pos" : k)).join(", ")} (IT): ${t("obbligatorio")}`, "errore") : errore(e); }
  };
  const elimina = async () => { if (await chiedi()) { try { await api("/posizioni/" + p.id, { metodo: "DELETE" }); onFatto(); } catch (e) { errore(e); } } };
  return h`<${Modale} titolo=${p.id ? tit(p.titolo) : t("nuova_posizione")} onChiudi=${onChiudi} largo>
    <div class="griglia-campi">
      <${Scelta} etichetta=${t("sede")} nome="p_sede" valore=${v.sede || ""} onInput=${set("sede")} vuota="–" opzioni=${[["caltanissetta", t("sede_caltanissetta")], ["catania", t("sede_catania")]]} />
      <${Scelta} etichetta=${t("tipo_contratto")} nome="p_ct" valore=${v.tipo_contratto || ""} onInput=${set("tipo_contratto")} vuota="–" opzioni=${CONTRATTI.map((c) => [c, t("ct_" + c)])} />
      <${Campo} etichetta=${t("scade_il")} nome="p_scad" tipo="date" valore=${v.scade_il} onInput=${set("scade_il")} />
    </div>
    <p class="aiuto">${t("testo_lingue")}</p>
    <div class="schede-lingua" role="tablist">${["it", "de", "en"].map((l) => h`<button role="tab" aria-selected=${l === lingua} class=${l === lingua ? "attiva" : ""} onClick=${() => setLingua(l)}>${t("lingua_" + l)}${v.titolo?.[l] ? " ✓" : ""}</button>`)}</div>
    <${Campo} etichetta=${t("titolo")} nome=${"p_tit_" + lingua} valore=${v.titolo?.[lingua]} onInput=${setL("titolo")} richiesto=${lingua === "it"} />
    <${Campo} etichetta=${t("descrizione_pos")} nome=${"p_desc_" + lingua} tipo="textarea" rows="4" valore=${v.descrizione?.[lingua]} onInput=${setL("descrizione")} />
    <${Campo} etichetta=${t("requisiti")} nome=${"p_req_" + lingua} tipo="textarea" rows="3" valore=${v.requisiti?.[lingua]} onInput=${setL("requisiti")} />
    <${Campo} etichetta=${t("offerta")} nome=${"p_off_" + lingua} tipo="textarea" rows="3" valore=${v.offerta?.[lingua]} onInput=${setL("offerta")} />
    <${Spunta} etichetta=${t("attiva_sito")} nome="p_att" valore=${v.attiva} onInput=${set("attiva")} />
    <div class="riga-azioni">${p.id ? h`<${Bottone} tipo="pericolo" onClick=${elimina}>${t("elimina")}<//>` : ""}<span class="spazio"></span><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}

export function DettaglioCandidatura({ id }) {
  const st = useDati("/candidature/" + id);
  const aggiorna = async (dati) => { try { await api("/candidature/" + id, { metodo: "PATCH", dati }); avviso(t("salvato")); st.ricarica(); } catch (e) { errore(e); } };
  return h`<${Carica} stato=${st}>${(d) => { const c = d.candidatura; return h`
    <${Testata} indietro="#/carriere" titolo=${c.nome} sotto=${`${c.posizione ? tit(c.posizione) : t("spontanea")} · ${dataOra(c.creato_il)}`}
      azioni=${h`<${Bottone} tipo="pericolo" onClick=${async () => { if (await chiedi()) { try { await api("/candidature/" + id, { metodo: "DELETE" }); vai("/carriere"); } catch (e) { errore(e); } } }}>${t("elimina_candidatura")}<//>`} />
    <div class="griglia-dettaglio">
      <div class="colonna-principale">
        <${Scheda} titolo=${t("dettagli")}>
          <dl class="dati">
            <dt>${t("email")}</dt><dd><a href=${"mailto:" + c.email}>${c.email}</a></dd>
            <dt>${t("telefono")}</dt><dd>${c.telefono ? h`<a href=${"tel:" + c.telefono.replace(/\s/g, "")}>${c.telefono}</a>` : "–"}</dd>
            <dt>${t("lingua")}</dt><dd>${c.lingua.toUpperCase()}</dd>
            <dt>${t("conserva_fino")}</dt><dd>${data(c.conserva_fino)}</dd>
          </dl>
          ${c.messaggio ? h`<div class="riepilogo">${c.messaggio}</div>` : ""}
        <//>
        <${Scheda} titolo=${t("cv")}><${Documenti} ambito="candidatura" ambitoId=${c.id} documenti=${d.documenti} onCambia=${st.ricarica} puoCaricare=${false} /><//>
      </div>
      <aside class="colonna-laterale"><${Scheda} titolo=${t("stato")}>
        <${Scelta} etichetta=${t("stato")} nome="c_stato" valore=${c.stato} onInput=${(v) => aggiorna({ stato: v })} opzioni=${STATI.map((s) => [s, t("cs_" + s)])} />
        <div class="campo"><span class="etichetta">${t("valutazione")}</span><div class="stelle">${[1, 2, 3, 4, 5].map((n) => h`<button class=${n <= (c.valutazione || 0) ? "on" : ""} aria-label=${n + "/5"} onClick=${() => aggiorna({ valutazione: n === c.valutazione ? 0 : n })}>★</button>`)}</div></div>
        <${NoteCand} valore=${c.note_interne} onSalva=${(v) => aggiorna({ note_interne: v })} />
      <//></aside>
    </div>`; }}<//>`;
}
function NoteCand({ valore, onSalva }) {
  const [v, setV] = useState(valore || "");
  return h`<${Campo} etichetta=${t("note_interne")} nome="c_note" tipo="textarea" rows="5" valore=${v} onInput=${setV} />${v !== (valore || "") ? h`<${Bottone} tipo="primario" onClick=${() => onSalva(v)}>${t("salva")}<//>` : ""}`;
}
