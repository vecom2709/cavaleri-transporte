// Standorte und Lager: Kontaktangaben, Öffnungszeiten (IT/DE/EN), Leistungen, Freigabe für die Website
import { useState } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Testata, Bottone, Campo, Spunta, avviso, errore } from "../ui.js";
import { t } from "../i18n.js";
import { Documenti } from "./clienti.js";

function SchedaSede({ sede, puoMod, onSalvato }) {
  const [v, setV] = useState({ ...sede, servizi_testo: (sede.servizi || []).join("\n") });
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const setO = (l) => (x) => setV((o) => ({ ...o, orari: { ...(o.orari || {}), [l]: x } }));
  const salva = async () => { try { await api("/sedi/" + sede.id, { metodo: "PATCH", dati: { ...v, servizi: v.servizi_testo.split("\n").map((x) => x.trim()).filter(Boolean) } }); avviso(t("salvato")); onSalvato(); } catch (e) { errore(e); } };
  const F = (k, l, x = {}) => h`<${Campo} etichetta=${t(l || k)} nome=${`s${sede.id}_${k}`} valore=${v[k]} onInput=${set(k)} disabled=${!puoMod} ...${x} />`;
  return h`<${Scheda} titolo=${v.nome} azioni=${v.pubblico_contatti ? h`<span class="badge blu">web</span>` : h`<span class="badge grigio">${t("note_interne").split(" ")[0]}</span>`}>
    <div class="griglia-campi">${F("nome", "nome")}${F("indirizzo")}${F("cap")}${F("citta")}${F("provincia")}${F("telefono", null, { tipo: "tel" })}${F("email", null, { tipo: "email" })}${F("referente", "referente_sede")}</div>
    <div class="griglia-campi">${["it", "de", "en"].map((l) => h`<${Campo} etichetta=${`${t("orari")} (${l.toUpperCase()})`} nome=${`s${sede.id}_or_${l}`} valore=${v.orari?.[l]} onInput=${setO(l)} disabled=${!puoMod} />`)}</div>
    <${Campo} etichetta=${t("servizi_sede")} nome=${`s${sede.id}_serv`} tipo="textarea" rows="3" valore=${v.servizi_testo} onInput=${set("servizi_testo")} disabled=${!puoMod} />
    <${Campo} etichetta=${t("note_interne")} nome=${`s${sede.id}_note`} tipo="textarea" rows="2" valore=${v.note_interne} onInput=${set("note_interne")} disabled=${!puoMod} />
    <${Spunta} etichetta=${t("sede_pubblica")} nome=${`s${sede.id}_pub`} valore=${v.pubblico_contatti} onInput=${set("pubblico_contatti")} />
    <p class="aiuto">${t("nota_sede")}</p>
    <details class="doc-sede"><summary>${t("documenti")}</summary><${DocumentiSede} id=${sede.id} puoMod=${puoMod} /></details>
    ${puoMod ? h`<div class="riga-azioni"><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div>` : ""}<//>`;
}
function DocumentiSede({ id, puoMod }) {
  const st = useDati(`/sedi/${id}/documenti`);
  return h`<${Carica} stato=${st}>${(d) => h`<${Documenti} ambito="sede" ambitoId=${id} documenti=${d.documenti} onCambia=${st.ricarica} puoCaricare=${puoMod} />`}<//>`;
}
export default function Sedi({ utente }) {
  const st = useDati("/sedi");
  const puoMod = utente.permessi.includes("*") || utente.permessi.includes("sedi.modifica");
  return h`<${Testata} titolo=${t("nav_sedi")} />
    <${Carica} stato=${st}>${(d) => h`<div class="griglia-2">${d.sedi.map((s) => h`<${SchedaSede} key=${s.id + s.aggiornato_il} sede=${s} puoMod=${puoMod} onSalvato=${st.ricarica} />`)}</div>`}<//>`;
}
