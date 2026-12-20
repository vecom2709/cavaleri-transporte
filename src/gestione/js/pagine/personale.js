// Personal (intern): Liste, Akte mit Qualifikationen, Fristen und geschützten Dokumenten
import { useState, useEffect } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Testata, Bottone, Campo, Scelta, Spunta, Modale, useModulo, vai, avviso, errore } from "../ui.js";
import { t, data } from "../i18n.js";
import { Documenti } from "./clienti.js";
import { Scadenza } from "./flotta.js";

const REPARTI = ["amministrazione", "disposizione", "autisti", "magazzino", "officina", "commerciale", "direzione", "altro"];
const SCADENZE = ["scad_patente", "scad_cqc", "scad_carta_tachigrafica", "scad_adr"];
const SEDI = () => [["caltanissetta", t("sede_caltanissetta")], ["catania", t("sede_catania")]];
const puo = (u, p) => u.permessi.includes("*") || u.permessi.includes(p);
const nome = (d) => [d.nome, d.cognome].filter(Boolean).join(" ");

export function ElencoPersonale({ utente }) {
  const [f, setF] = useState({ cerca: "", reparto: "", sede: "", tutti: "" });
  const [nuovo, setNuovo] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const st = useDati("/dipendenti" + (qs ? "?" + qs : ""));
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  return h`<${Testata} titolo=${t("nav_personale")} sotto=${t("nota_personale")} azioni=${puo(utente, "personale.modifica") ? h`<${Bottone} tipo="primario" icona="piu" onClick=${() => setNuovo(true)}>${t("nuovo_dipendente")}<//>` : ""} />
    <div class="filtri">
      <input type="search" class="cerca" placeholder=${t("cerca")} value=${f.cerca} onInput=${(e) => set("cerca")(e.target.value)} aria-label=${t("cerca")} />
      <${Scelta} etichetta=${t("reparto")} nome="f_rep" valore=${f.reparto} onInput=${set("reparto")} vuota=${t("tutti")} opzioni=${REPARTI.map((r) => [r, t("rep_" + r)])} />
      <${Scelta} etichetta=${t("sede")} nome="f_sede" valore=${f.sede} onInput=${set("sede")} vuota=${t("tutte_sedi")} opzioni=${SEDI()} />
      <${Spunta} etichetta=${t("mostra_non_attivi")} nome="f_tutti" valore=${f.tutti === "1"} onInput=${(x) => set("tutti")(x ? "1" : "")} />
    </div>
    <${Scheda}><${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.dipendenti} onRiga=${(x) => vai("/personale/" + x.id)} colonne=${[
      { titolo: t("nome"), valore: (x) => h`<b>${nome(x)}</b>${!x.attivo ? h` <span class="badge grigio">${t("st_sospeso")}</span>` : ""}<small class="blocco">${x.funzione || ""}</small>` },
      { titolo: t("reparto"), valore: (x) => (x.reparto ? t("rep_" + x.reparto) : "–") },
      { titolo: t("sede"), valore: (x) => (x.sede ? t("sede_" + x.sede) : "–") },
      { titolo: t("telefono"), valore: (x) => x.telefono || "–" },
      { titolo: t("prossima_scadenza"), classe: "dx", valore: (x) => h`<${Scadenza} d=${x.prossima_scadenza} />` }]} />`}<//><//>
    ${nuovo ? h`<${ModuloNuovo} onChiudi=${() => setNuovo(false)} onSalvato=${(id) => vai("/personale/" + id)} />` : ""}`;
}
function ModuloNuovo({ onChiudi, onSalvato }) {
  const m = useModulo({ reparto: "autisti", sede: "" });
  const salva = async () => { try { onSalvato((await api("/dipendenti", { metodo: "POST", dati: m.v })).id); } catch (e) { m.daErrore(e); } };
  return h`<${Modale} titolo=${t("nuovo_dipendente")} onChiudi=${onChiudi}>
    <div class="griglia-campi">
      <${Campo} etichetta=${t("nome")} nome="d_nome" valore=${m.v.nome} onInput=${m.set("nome")} errore=${m.err.nome} richiesto />
      <${Campo} etichetta=${t("cognome")} nome="d_cog" valore=${m.v.cognome} onInput=${m.set("cognome")} />
      <${Campo} etichetta=${t("funzione")} nome="d_fun" valore=${m.v.funzione} onInput=${m.set("funzione")} />
      <${Scelta} etichetta=${t("reparto")} nome="d_rep" valore=${m.v.reparto} onInput=${m.set("reparto")} opzioni=${REPARTI.map((r) => [r, t("rep_" + r)])} />
      <${Scelta} etichetta=${t("sede")} nome="d_sede" valore=${m.v.sede} onInput=${m.set("sede")} vuota="–" opzioni=${SEDI()} />
    </div>
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}
export function DettaglioDipendente({ id, utente }) {
  const st = useDati("/dipendenti/" + id);
  const [v, setV] = useState(null), [sporco, setSporco] = useState(false);
  useEffect(() => { if (st.dati && !sporco) setV(st.dati.dipendente); }, [st.dati]); // ungespeicherte Eingaben bleiben beim Hochladen erhalten
  if (!v) return h`<${Carica} stato=${st}>${() => ""}<//>`;
  const puoMod = puo(utente, "personale.modifica");
  const set = (k) => (x) => { setV((o) => ({ ...o, [k]: x })); setSporco(true); };
  const salva = async () => { try { await api("/dipendenti/" + id, { metodo: "PATCH", dati: v }); avviso(t("salvato")); setSporco(false); st.ricarica(); } catch (e) { errore(e); } };
  const F = (k, l, x = {}) => h`<${Campo} etichetta=${t(l || k)} nome=${"d_" + k} valore=${v[k]} onInput=${set(k)} disabled=${!puoMod} ...${x} />`;
  return h`<${Testata} indietro="#/personale" titolo=${nome(v)} sotto=${[v.funzione, v.reparto && t("rep_" + v.reparto), v.sede && t("sede_" + v.sede)].filter(Boolean).join(" · ")}
      azioni=${puoMod ? h`<${Bottone} tipo="primario" onClick=${salva} disabled=${!sporco}>${t("salva")}<//>` : ""} />
    <div class="griglia-dettaglio">
      <div class="colonna-principale">
        <${Scheda} titolo=${t("dettagli")}>
          <div class="griglia-campi">${F("nome")}${F("cognome")}${F("funzione")}
            <${Scelta} etichetta=${t("reparto")} nome="d_rep" valore=${v.reparto || ""} onInput=${set("reparto")} vuota="–" opzioni=${REPARTI.map((r) => [r, t("rep_" + r)])} disabled=${!puoMod} />
            <${Scelta} etichetta=${t("sede")} nome="d_sede" valore=${v.sede || ""} onInput=${set("sede")} vuota="–" opzioni=${SEDI()} disabled=${!puoMod} />
            ${F("telefono", null, { tipo: "tel" })}${F("email", null, { tipo: "email" })}${F("data_assunzione", null, { tipo: "date" })}${F("patenti")}</div>
          <${Campo} etichetta=${t("note_interne")} nome="d_note" tipo="textarea" rows="3" valore=${v.note_interne} onInput=${set("note_interne")} disabled=${!puoMod} />
          <${Spunta} etichetta=${t("attivo")} nome="d_att" valore=${v.attivo} onInput=${set("attivo")} />
          ${v.utente_email ? h`<p class="aiuto">${t("account_collegato")}: ${v.utente_email}</p>` : ""}
        <//>
        <${Scheda} titolo=${t("documenti")}><p class="aiuto">${t("nota_personale")}</p><${Documenti} ambito="dipendente" ambitoId=${v.id} documenti=${st.dati.documenti} onCambia=${st.ricarica} puoCaricare=${puoMod} /><//>
      </div>
      <aside class="colonna-laterale"><${Scheda} titolo=${t("scadenze")}>
        ${SCADENZE.map((k) => h`<label class="campo riga-scad"><span class="etichetta">${t(k)}</span><span class="riga-scad-in"><input type="date" value=${v[k] || ""} onInput=${(e) => set(k)(e.target.value)} disabled=${!puoMod} /><${Scadenza} d=${v[k]} /></span></label>`)}
      <//></aside>
    </div>`;
}
