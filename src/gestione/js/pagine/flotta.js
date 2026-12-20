// Fuhrpark: Fahrzeugliste, Fahrzeugakte mit Fristen, Wartungsbuch, Dokumenten und optionaler Veröffentlichung
import { useState, useEffect } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Testata, Bottone, Campo, Scelta, Spunta, Modale, useModulo, vai, avviso, errore, chiedi } from "../ui.js";
import { t, data, euro } from "../i18n.js";
import { Documenti } from "./clienti.js";

export const CATEGORIE = ["trattore", "semirimorchio", "rimorchio", "motrice", "furgone", "carrello", "altro"];
const STATI = ["attivo", "manutenzione", "fuori_servizio", "dismesso"];
const SCADENZE = ["scad_revisione", "scad_assicurazione", "scad_bollo", "scad_tachigrafo", "scad_atp", "prossima_manutenzione"];
const puo = (u, p) => u.permessi.includes("*") || u.permessi.includes(p);
const COL_STATO = { attivo: "verde", manutenzione: "ambra", fuori_servizio: "rosso", dismesso: "grigio" };
export const giorniA = (d) => (d ? Math.round((new Date(d + "T00:00:00Z") - new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z")) / 864e5) : null);
export function Scadenza({ d }) {
  if (!d) return h`<span class="muto">–</span>`;
  const g = giorniA(d), cls = g < 0 ? "rosso" : g <= 14 ? "ambra" : g <= 30 ? "blu" : "grigio";
  return h`<span class=${"badge scad " + cls} title=${g + " d"}>${data(d)}</span>`;
}
const nomeVeicolo = (v) => [v.marca, v.modello].filter(Boolean).join(" ") || v.targa || "–";

export function ElencoFlotta({ utente }) {
  const [f, setF] = useState({ cerca: "", categoria: "", stato: "", dismessi: "" });
  const [nuovo, setNuovo] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const st = useDati("/veicoli" + (qs ? "?" + qs : ""));
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  return h`<${Testata} titolo=${t("nav_flotta")} azioni=${puo(utente, "flotta.modifica") ? h`<${Bottone} tipo="primario" icona="piu" onClick=${() => setNuovo(true)}>${t("nuovo_veicolo")}<//>` : ""} />
    <div class="filtri">
      <input type="search" class="cerca" placeholder=${t("cerca")} value=${f.cerca} onInput=${(e) => set("cerca")(e.target.value)} aria-label=${t("cerca")} />
      <${Scelta} etichetta=${t("categoria")} nome="f_cat" valore=${f.categoria} onInput=${set("categoria")} vuota=${t("tutte")} opzioni=${CATEGORIE.map((c) => [c, t("cat_" + c)])} />
      <${Scelta} etichetta=${t("stato")} nome="f_st" valore=${f.stato} onInput=${set("stato")} vuota=${t("tutti")} opzioni=${STATI.map((c) => [c, t("vs_" + c)])} />
      <${Spunta} etichetta=${t("mostra_dismessi")} nome="f_dis" valore=${f.dismessi === "1"} onInput=${(x) => set("dismessi")(x ? "1" : "")} />
    </div>
    <${Scheda}><${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.veicoli} onRiga=${(v) => vai("/flotta/" + v.id)} colonne=${[
      { titolo: t("veicolo"), valore: (v) => h`<b>${nomeVeicolo(v)}</b><small class="blocco">${t("cat_" + v.categoria)}${v.allestimento ? " · " + v.allestimento : ""}</small>` },
      { titolo: t("targa"), valore: (v) => (v.targa ? h`<code class="targa">${v.targa}</code>` : "–") },
      { titolo: t("anno"), valore: (v) => [v.anno, v.euro].filter(Boolean).join(" · ") || "–" },
      { titolo: t("sede"), valore: (v) => (v.sede ? t("sede_" + v.sede) : "–") },
      { titolo: t("stato"), valore: (v) => h`<span class=${"badge " + COL_STATO[v.stato]}>${t("vs_" + v.stato)}</span>${v.pubblico ? h` <span class="badge blu" title=${t("pubblico_sito")}>web</span>` : ""}` },
      { titolo: t("prossima_scadenza"), classe: "dx", valore: (v) => h`<${Scadenza} d=${v.prossima_scadenza} />` }]} />`}<//><//>
    ${nuovo ? h`<${ModuloVeicolo} onChiudi=${() => setNuovo(false)} onSalvato=${(id) => vai("/flotta/" + id)} />` : ""}`;
}

function ModuloVeicolo({ onChiudi, onSalvato }) {
  const m = useModulo({ categoria: "trattore", stato: "attivo", sede: "" });
  const salva = async () => { try { onSalvato((await api("/veicoli", { metodo: "POST", dati: m.v })).id); } catch (e) { m.daErrore(e); } };
  return h`<${Modale} titolo=${t("nuovo_veicolo")} onChiudi=${onChiudi}>
    <div class="griglia-campi">
      <${Scelta} etichetta=${t("categoria")} nome="v_cat" valore=${m.v.categoria} onInput=${m.set("categoria")} opzioni=${CATEGORIE.map((c) => [c, t("cat_" + c)])} />
      <${Campo} etichetta=${t("marca")} nome="v_marca" valore=${m.v.marca} onInput=${m.set("marca")} errore=${m.err.marca} />
      <${Campo} etichetta=${t("modello")} nome="v_mod" valore=${m.v.modello} onInput=${m.set("modello")} />
      <${Campo} etichetta=${t("targa")} nome="v_targa" valore=${m.v.targa} onInput=${m.set("targa")} />
      <${Scelta} etichetta=${t("sede")} nome="v_sede" valore=${m.v.sede} onInput=${m.set("sede")} vuota="–" opzioni=${[["caltanissetta", t("sede_caltanissetta")], ["catania", t("sede_catania")]]} />
    </div>
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}

export function DettaglioVeicolo({ id, utente }) {
  const st = useDati("/veicoli/" + id);
  const [v, setV] = useState(null), [sporco, setSporco] = useState(false), [mod, setMod] = useState(false);
  useEffect(() => { if (st.dati && !sporco) setV(st.dati.veicolo); }, [st.dati]); // ungespeicherte Eingaben bleiben beim Hochladen erhalten
  if (!v) return h`<${Carica} stato=${st}>${() => ""}<//>`;
  const puoMod = puo(utente, "flotta.modifica");
  const set = (k) => (x) => { setV((o) => ({ ...o, [k]: x })); setSporco(true); };
  const setL = (k, l) => (x) => { setV((o) => ({ ...o, [k]: { ...(o[k] || {}), [l]: x } })); setSporco(true); };
  const salva = async () => { try { await api("/veicoli/" + id, { metodo: "PATCH", dati: v }); avviso(t("salvato")); setSporco(false); st.ricarica(); } catch (e) { e.campi?.pubblico_titolo ? avviso(`${t("pubblico_titolo")} (IT): ${t("obbligatorio")}`, "errore") : errore(e); } };
  const F = (k, l, x = {}) => h`<${Campo} etichetta=${t(l || k)} nome=${"v_" + k} valore=${v[k]} onInput=${set(k)} disabled=${!puoMod} ...${x} />`;
  const immagini = st.dati.documenti.filter((d) => /^image\/(jpeg|png|webp)$/.test(d.mime));
  return h`
  <${Testata} indietro="#/flotta" titolo=${nomeVeicolo(v)} sotto=${h`${t("cat_" + v.categoria)}${v.targa ? h` · <code class="targa">${v.targa}</code>` : ""} · <span class=${"badge " + COL_STATO[v.stato]}>${t("vs_" + v.stato)}</span>`}
    azioni=${puoMod ? h`<${Bottone} tipo="primario" onClick=${salva} disabled=${!sporco}>${t("salva")}<//>` : ""} />
  <div class="griglia-dettaglio">
    <div class="colonna-principale">
      <${Scheda} titolo=${t("dettagli")}>
        <div class="griglia-campi">
          <${Scelta} etichetta=${t("categoria")} nome="v_cat" valore=${v.categoria} onInput=${set("categoria")} opzioni=${CATEGORIE.map((c) => [c, t("cat_" + c)])} disabled=${!puoMod} />
          ${F("marca")}${F("modello")}${F("targa")}${F("telaio")}${F("anno", null, { inputmode: "numeric" })}${F("euro", "euro_cl")}${F("allestimento")}
          ${F("portata_kg", null, { inputmode: "numeric" })}${F("km", null, { inputmode: "numeric" })}
          <${Scelta} etichetta=${t("sede")} nome="v_sede" valore=${v.sede || ""} onInput=${set("sede")} vuota="–" opzioni=${[["caltanissetta", t("sede_caltanissetta")], ["catania", t("sede_catania")]]} disabled=${!puoMod} />
          <${Scelta} etichetta=${t("stato")} nome="v_stato" valore=${v.stato} onInput=${set("stato")} opzioni=${STATI.map((c) => [c, t("vs_" + c)])} disabled=${!puoMod} />
        </div>
        <${Campo} etichetta=${t("note")} nome="v_note" tipo="textarea" rows="3" valore=${v.note} onInput=${set("note")} disabled=${!puoMod} />
      <//>
      <${Scheda} titolo=${t("manutenzioni")} azioni=${puoMod ? h`<${Bottone} icona="piu" onClick=${() => setMod(true)}>${t("nuova_manutenzione")}<//>` : ""}>
        <${Tabella} righe=${st.dati.manutenzioni} colonne=${[
          { titolo: t("data"), valore: (m) => data(m.data) }, { titolo: t("tipo"), valore: (m) => t("mt_" + m.tipo) },
          { titolo: t("km"), classe: "num", valore: (m) => (m.km ? m.km.toLocaleString() : "–") }, { titolo: t("officina"), valore: (m) => m.officina || "–" },
          { titolo: t("descrizione"), valore: (m) => m.descrizione || "" }, { titolo: t("costo"), classe: "dx num", valore: (m) => (m.costo != null ? euro(m.costo) : "–") },
          ...(puoMod ? [{ titolo: "", classe: "dx", valore: (m) => h`<button class="btn icona-sola piccolo" aria-label=${t("elimina")} onClick=${async () => { if (await chiedi()) { try { await api("/manutenzioni/" + m.id, { metodo: "DELETE" }); st.ricarica(); } catch (e) { errore(e); } } }}>✕</button>` }] : [])]} />
      <//>
      <${Scheda} titolo=${t("documenti")}><${Documenti} ambito="veicolo" ambitoId=${v.id} documenti=${st.dati.documenti} onCambia=${st.ricarica} puoCaricare=${puoMod} /><//>
    </div>
    <aside class="colonna-laterale">
      <${Scheda} titolo=${t("scadenze")}>
        ${SCADENZE.map((k) => h`<label class="campo riga-scad"><span class="etichetta">${t(k)}</span><span class="riga-scad-in"><input type="date" value=${v[k] || ""} onInput=${(e) => set(k)(e.target.value)} disabled=${!puoMod} /><${Scadenza} d=${v[k]} /></span></label>`)}
        ${F("prossima_manutenzione_km", null, { inputmode: "numeric" })}
      <//>
      <${Scheda} titolo=${t("pubblicazione")}>
        <${Spunta} etichetta=${t("pubblico_sito")} nome="v_pub" valore=${v.pubblico} onInput=${set("pubblico")} />
        <p class="aiuto">${t("nota_pubblico")}</p>
        ${v.pubblico ? h`
          ${["it", "de", "en"].map((l) => h`<${Campo} etichetta=${`${t("pubblico_titolo")} (${l.toUpperCase()})`} nome=${"v_pt_" + l} valore=${v.pubblico_titolo?.[l]} onInput=${setL("pubblico_titolo", l)} richiesto=${l === "it"} disabled=${!puoMod} />`)}
          ${["it", "de", "en"].map((l) => h`<${Campo} etichetta=${`${t("pubblico_testo")} (${l.toUpperCase()})`} nome=${"v_ptx_" + l} tipo="textarea" rows="2" valore=${v.pubblico_testo?.[l]} onInput=${setL("pubblico_testo", l)} disabled=${!puoMod} />`)}
          <${Scelta} etichetta=${t("foto_sito")} nome="v_foto" valore=${v.foto_id || ""} onInput=${(x) => set("foto_id")(x ? Number(x) : null)} vuota=${immagini.length ? "–" : t("nessuna_foto")} opzioni=${immagini.map((d) => [d.id, d.nome])} disabled=${!puoMod} />` : ""}
      <//>
    </aside>
  </div>
  ${mod ? h`<${ModuloManutenzione} id=${id} km=${v.km} onChiudi=${() => setMod(false)} onSalvato=${() => { setMod(false); st.ricarica(); }} />` : ""}`;
}

function ModuloManutenzione({ id, km, onChiudi, onSalvato }) {
  const m = useModulo({ data: new Date().toISOString().slice(0, 10), tipo: "manutenzione", km: km || "" });
  const salva = async () => { try { await api(`/veicoli/${id}/manutenzioni`, { metodo: "POST", dati: m.v }); avviso(t("salvato")); onSalvato(); } catch (e) { m.daErrore(e); } };
  return h`<${Modale} titolo=${t("nuova_manutenzione")} onChiudi=${onChiudi}>
    <div class="griglia-campi">
      <${Campo} etichetta=${t("data")} nome="m_data" tipo="date" valore=${m.v.data} onInput=${m.set("data")} errore=${m.err.data} richiesto />
      <${Scelta} etichetta=${t("tipo")} nome="m_tipo" valore=${m.v.tipo} onInput=${m.set("tipo")} opzioni=${["manutenzione", "riparazione", "revisione", "pneumatici", "altro"].map((x) => [x, t("mt_" + x)])} />
      <${Campo} etichetta=${t("km")} nome="m_km" inputmode="numeric" valore=${m.v.km} onInput=${m.set("km")} />
      <${Campo} etichetta=${t("officina")} nome="m_off" valore=${m.v.officina} onInput=${m.set("officina")} />
      <${Campo} etichetta=${t("costo")} nome="m_costo" inputmode="decimal" valore=${m.v.costo} onInput=${m.set("costo")} />
      <${Campo} etichetta=${t("prossima_data")} nome="m_pross" tipo="date" valore=${m.v.prossima} onInput=${m.set("prossima")} />
    </div>
    <${Campo} etichetta=${t("descrizione")} nome="m_desc" tipo="textarea" rows="3" valore=${m.v.descrizione} onInput=${m.set("descrizione")} />
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}
