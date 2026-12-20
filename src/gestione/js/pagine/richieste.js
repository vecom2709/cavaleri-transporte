// Anfragezentrum: Liste mit Filtern, Detail mit Status, Zuständigkeit, Kunde, Angebot, Dokumenten
import { html, useState, useEffect } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Stato, Testata, Bottone, Campo, Scelta, Modale, useModulo, vai, avviso, errore, Icona } from "../ui.js";
import { t, dataOra, getLingua } from "../i18n.js";
import { Documenti } from "./clienti.js";

const STATI = ["nuova", "in_lavorazione", "preventivo", "chiusa", "archiviata"];
const TIPI = ["trasporto", "logistica", "edilizia", "contatto"];
const SEDI = ["caltanissetta", "catania", "indifferente"];
const PRIO = ["bassa", "normale", "alta", "urgente"];
const puo = (u, p) => u.permessi.includes("*") || u.permessi.includes(p);
const parametri = () => new URLSearchParams(location.hash.split("?")[1] || "");

export function ElencoRichieste({ utente }) {
  const [f, setF] = useState(() => { const p = parametri(); return { stato: p.get("stato") || "", tipo: "", sede: "", cerca: "" }; });
  const [nuova, setNuova] = useState(false);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const st = useDati("/richieste" + (qs ? "?" + qs : ""));
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  return h`<${Testata} titolo=${t("nav_richieste")} azioni=${puo(utente, "richieste.modifica") ? h`<${Bottone} tipo="primario" icona="piu" onClick=${() => setNuova(true)}>${t("nuova_richiesta")}<//>` : ""} />
    <div class="filtri">
      <input type="search" class="cerca" placeholder=${t("cerca")} value=${f.cerca} onInput=${(e) => set("cerca")(e.target.value)} aria-label=${t("cerca")} />
      <${Scelta} etichetta=${t("stato")} nome="f_stato" valore=${f.stato} onInput=${set("stato")} vuota=${t("tutti")} opzioni=${STATI.map((s) => [s, t("st_" + s)])} />
      <${Scelta} etichetta=${t("tipo")} nome="f_tipo" valore=${f.tipo} onInput=${set("tipo")} vuota=${t("tutti")} opzioni=${TIPI.map((s) => [s, t("tipo_" + s)])} />
      ${!utente.sede ? h`<${Scelta} etichetta=${t("sede")} nome="f_sede" valore=${f.sede} onInput=${set("sede")} vuota=${t("tutte_sedi")} opzioni=${SEDI.map((s) => [s, t("sede_" + s)])} />` : ""}
    </div>
    <${Scheda}><${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.richieste} onRiga=${(r) => vai("/richieste/" + r.id)} colonne=${[
      { titolo: t("rif"), valore: (r) => h`<b>${r.rif}</b>${r.priorita !== "normale" ? h` <${Stato} v=${r.priorita} prefisso="pr_" />` : ""}` },
      { titolo: t("tipo"), valore: (r) => t("tipo_" + r.tipo) },
      { titolo: t("cliente"), valore: (r) => h`${r.azienda || r.nome}${r.azienda && r.nome ? h`<small class="blocco">${r.nome}</small>` : ""}` },
      { titolo: t("sede"), valore: (r) => (r.sede ? t("sede_" + r.sede) : "–") },
      { titolo: t("assegnata"), valore: (r) => r.assegnata || "–" },
      { titolo: t("stato"), valore: (r) => h`<${Stato} v=${r.stato} />` },
      { titolo: t("data"), classe: "dx", valore: (r) => dataOra(r.creata_il) }]} />`}<//><//>
    ${nuova ? h`<${NuovaRichiesta} onChiudi=${() => setNuova(false)} />` : ""}`;
}

function NuovaRichiesta({ onChiudi }) {
  const m = useModulo({ tipo: "trasporto", sede: "caltanissetta", fonte: "telefono", nome: "", azienda: "", email: "", telefono: "", descrizione: "" });
  const salva = async () => { try { const r = await api("/richieste", { metodo: "POST", dati: m.v }); vai("/richieste/" + r.id); } catch (e) { m.daErrore(e); } };
  return h`<${Modale} titolo=${t("nuova_richiesta")} onChiudi=${onChiudi}>
    <div class="griglia-campi">
      <${Scelta} etichetta=${t("tipo")} nome="tipo" valore=${m.v.tipo} onInput=${m.set("tipo")} opzioni=${TIPI.map((s) => [s, t("tipo_" + s)])} />
      <${Scelta} etichetta=${t("sede")} nome="sede" valore=${m.v.sede} onInput=${m.set("sede")} opzioni=${SEDI.map((s) => [s, t("sede_" + s)])} />
      <${Scelta} etichetta=${t("fonte")} nome="fonte" valore=${m.v.fonte} onInput=${m.set("fonte")} opzioni=${["telefono", "email", "manuale"].map((s) => [s, t("fonte_" + s)])} />
      <${Campo} etichetta=${t("azienda")} nome="azienda" valore=${m.v.azienda} onInput=${m.set("azienda")} />
      <${Campo} etichetta=${t("referente")} nome="nome" valore=${m.v.nome} onInput=${m.set("nome")} errore=${m.err.nome} richiesto />
      <${Campo} etichetta=${t("email")} nome="email" tipo="email" valore=${m.v.email} onInput=${m.set("email")} errore=${m.err.email} />
      <${Campo} etichetta=${t("telefono")} nome="telefono" tipo="tel" valore=${m.v.telefono} onInput=${m.set("telefono")} errore=${m.err.telefono} />
    </div>
    <${Campo} etichetta=${t("note")} nome="descrizione" tipo="textarea" valore=${m.v.descrizione} onInput=${m.set("descrizione")} />
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}

// Bezeichnungen der Formularfelder der Website (IT/DE/EN)
const CAMPI = {
  partenza: ["Ritiro", "Abholung", "Pickup"], destinazione: ["Destinazione", "Ziel", "Destination"], data_ritiro: ["Data ritiro", "Abholdatum", "Pickup date"], merce: ["Merce", "Ware", "Goods"],
  peso: ["Peso", "Gewicht", "Weight"], pallet: ["Pallet", "Paletten", "Pallets"], misure: ["Misure", "Maße", "Dimensions"], carico: ["Tipo di carico", "Ladungsart", "Load type"],
  servizio_log: ["Servizio di magazzino", "Lagerleistung", "Warehouse service"], merce_log: ["Merce da stoccare", "Einzulagernde Ware", "Goods to store"], quantita_log: ["Quantità", "Menge", "Quantity"],
  periodo: ["Periodo", "Zeitraum", "Period"], data_inizio: ["Data di inizio", "Beginn", "Start date"], prodotti: ["Prodotti", "Produkte", "Products"], consegna: ["Consegna", "Lieferung", "Delivery"],
  luogo_consegna: ["Luogo di consegna", "Lieferort", "Delivery place"], cliente: ["Tipo di cliente", "Kundenart", "Customer type"], note: ["Note", "Nachricht", "Message"],
};
const etichettaCampo = (k) => (CAMPI[k] ? CAMPI[k][{ it: 0, de: 1, en: 2 }[getLingua()]] : k.replace(/_/g, " "));
const righeDati = (dati) => Object.entries(dati || {}).filter(([k, v]) => v && !["referente", "email", "telefono", "ragione_sociale", "lingua", "tipo_richiesta", "sede", "riferimento", "riepilogo"].includes(k))
  .sort(([a], [b]) => (a === "note") - (b === "note"));
export function DettaglioRichiesta({ id, utente }) {
  const st = useDati("/richieste/" + id);
  const [utenti, setUtenti] = useState([]);
  const mod = puo(utente, "richieste.modifica");
  useEffect(() => { if (mod) api("/utenti/elenco").then((r) => setUtenti(r.utenti)).catch(() => {}); }, []);
  const aggiorna = async (dati) => { try { await api("/richieste/" + id, { metodo: "PATCH", dati }); avviso(t("salvato")); st.ricarica(); } catch (e) { errore(e); } };
  return h`<${Carica} stato=${st}>${(d) => { const r = d.richiesta; return h`
    <${Testata} indietro="#/richieste" titolo=${`${t("richiesta")} ${r.rif}`} sotto=${`${t("tipo_" + r.tipo)} · ${dataOra(r.creata_il)} · ${t("fonte_" + r.fonte)}`}
      azioni=${h`
        ${mod && !r.cliente_id && puo(utente, "clienti.modifica") ? h`<${Bottone} icona="persone" onClick=${async () => { try { await api(`/richieste/${id}/cliente`, { metodo: "POST" }); st.ricarica(); } catch (e) { errore(e); } }}>${t("crea_cliente")}<//>` : ""}
        ${mod && puo(utente, "preventivi.modifica") ? h`<${Bottone} tipo="primario" icona="doc" onClick=${async () => { try { const x = await api(`/richieste/${id}/preventivo`, { metodo: "POST" }); vai("/preventivi/" + x.preventivo_id); } catch (e) { errore(e); } }}>${t("crea_preventivo")}<//>` : ""}`} />
    <div class="griglia-dettaglio">
      <div class="colonna-principale">
        <${Scheda} titolo=${t("dati_richiesta")}>
          <dl class="dati">
            ${r.azienda ? h`<dt>${t("azienda")}</dt><dd>${r.azienda}</dd>` : ""}
            <dt>${t("referente")}</dt><dd>${r.nome || "–"}</dd>
            <dt>${t("email")}</dt><dd>${r.email ? h`<a href=${"mailto:" + r.email}>${r.email}</a>` : "–"}</dd>
            <dt>${t("telefono")}</dt><dd>${r.telefono ? h`<a href=${"tel:" + r.telefono.replace(/\s/g, "")}>${r.telefono}</a>` : "–"}</dd>
            <dt>${t("sede")}</dt><dd>${r.sede ? t("sede_" + r.sede) : "–"}</dd>
            <dt>${t("lingua")}</dt><dd>${r.lingua.toUpperCase()}</dd>
          </dl>
          ${righeDati(r.dati).length ? h`<dl class="dati riepilogo">${righeDati(r.dati).map(([k, v]) => h`<dt>${etichettaCampo(k)}</dt><dd>${k === "cliente" ? (v === "privato" ? t("privato") : t("azienda")) : String(v)}</dd>`)}</dl>` : ""}
        <//>
        <${Scheda} titolo=${t("documenti")}><${Documenti} ambito="richiesta" ambitoId=${r.id} documenti=${d.documenti} onCambia=${st.ricarica} puoCaricare=${mod} /><//>
        ${d.preventivi?.length ? h`<${Scheda} titolo=${t("nav_preventivi")}><${Tabella} righe=${d.preventivi} onRiga=${(p) => vai("/preventivi/" + p.id)} colonne=${[
          { titolo: t("numero"), valore: (p) => h`<b>${p.numero}</b>` }, { titolo: t("stato"), valore: (p) => h`<${Stato} v=${p.stato} prefisso="pv_" />` }]} /><//>` : ""}
      </div>
      <aside class="colonna-laterale">
        <${Scheda} titolo=${t("stato")}>
          <${Scelta} etichetta=${t("stato")} nome="stato" valore=${r.stato} onInput=${(v) => aggiorna({ stato: v })} opzioni=${STATI.map((s) => [s, t("st_" + s)])} disabled=${!mod} />
          <${Scelta} etichetta=${t("priorita")} nome="priorita" valore=${r.priorita} onInput=${(v) => aggiorna({ priorita: v })} opzioni=${PRIO.map((s) => [s, t("pr_" + s)])} disabled=${!mod} />
          <${Scelta} etichetta=${t("assegnata")} nome="assegnata" valore=${r.assegnata_a || ""} onInput=${(v) => aggiorna({ assegnata_a: v ? Number(v) : null })} vuota=${t("nessuna")} opzioni=${utenti.map((u) => [u.id, u.nome])} disabled=${!mod} />
        <//>
        <${Scheda} titolo=${t("cliente_collegato")}>${d.cliente ? h`<a class="cliente-link" href=${"#/clienti/" + d.cliente.id}><b>${d.cliente.ragione_sociale || d.cliente.nome}</b><small>${d.cliente.email || ""}</small></a>` : h`<p class="muto">–</p>`}<//>
        <${NoteInterne} valore=${r.note_interne} onSalva=${(v) => aggiorna({ note_interne: v })} disabilitato=${!mod} />
      </aside>
    </div>`; }}<//>`;
}
function NoteInterne({ valore, onSalva, disabilitato }) {
  const [v, setV] = useState(valore || "");
  return h`<${Scheda} titolo=${t("note_interne")}><${Campo} etichetta="" nome="note_interne" tipo="textarea" valore=${v} onInput=${setV} disabled=${disabilitato} rows="5" />
    ${!disabilitato && v !== (valore || "") ? h`<${Bottone} tipo="primario" onClick=${() => onSalva(v)}>${t("salva")}<//>` : ""}<//>`;
}
