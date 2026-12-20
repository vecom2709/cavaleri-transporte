// Benutzer und Rollen: Einladen, Rolle/Standort, Sperren, Zugangslink, 2FA zurücksetzen; eigene Rollen mit Berechtigungen
import { useState } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Stato, Testata, Bottone, Campo, Scelta, Spunta, Modale, useModulo, avviso, errore, chiedi, copia, Icona } from "../ui.js";
import { t, tp, dataOra, getLingua } from "../i18n.js";

const nomeRuolo = (r) => r.nome?.[getLingua()] || r.nome?.it || r.chiave;
const SEDI = [["caltanissetta", t("sede_caltanissetta")], ["catania", t("sede_catania")]];

export default function Utenti({ utente }) {
  const su = useDati("/utenti"), sr = useDati("/ruoli");
  const [modale, setModale] = useState(null), [link, setLink] = useState(null);
  const ricarica = () => { su.ricarica(); sr.ricarica(); };
  const ruoli = sr.dati?.ruoli || [];
  const azione = async (fn) => { try { await fn(); ricarica(); } catch (e) { errore(e); } };
  return h`<${Testata} titolo=${t("nav_utenti")} azioni=${h`<${Bottone} icona="piu" onClick=${() => setModale({ tipo: "ruolo" })}>${t("nuovo_ruolo")}<//><${Bottone} tipo="primario" icona="piu" onClick=${() => setModale({ tipo: "utente" })}>${t("nuovo_utente")}<//>`} />
    <${Scheda} titolo=${t("utenti")}><${Carica} stato=${su}>${(d) => h`<${Tabella} righe=${d.utenti} colonne=${[
      { titolo: t("nome"), valore: (u) => h`<b>${u.nome}</b><small class="blocco">${u.email}</small>` },
      { titolo: t("ruolo"), valore: (u) => nomeRuolo({ nome: ruoli.find((r) => r.id === u.ruolo_id)?.nome, chiave: u.ruolo }) },
      { titolo: t("sede"), valore: (u) => (u.sede ? t("sede_" + u.sede) : t("tutte_sedi")) },
      { titolo: t("stato"), valore: (u) => h`<${Stato} v=${u.stato} />` },
      { titolo: t("due_fattori"), valore: (u) => (u.totp_attivo ? h`<span class="ok">✓</span>` : "–") },
      { titolo: t("ultimo_accesso"), valore: (u) => dataOra(u.ultimo_accesso) },
      { titolo: t("azioni"), classe: "dx", valore: (u) => u.id === utente.id ? h`<span class="muto">—</span>` : h`<div class="azioni-riga">
        <button class="link piccolo" onClick=${() => setModale({ tipo: "utente", u })}>${t("modifica")}</button>
        ${u.stato !== "invitato" ? h`<button class="link piccolo" onClick=${() => azione(() => api("/utenti/" + u.id, { metodo: "PATCH", dati: { stato: u.stato === "attivo" ? "sospeso" : "attivo" } }))}>${u.stato === "attivo" ? t("sospendi") : t("riattiva")}</button>` : ""}
        <button class="link piccolo" onClick=${async () => { if (await chiedi()) { try { setLink((await api(`/utenti/${u.id}/invito`, { metodo: "POST" })).link); } catch (e) { errore(e); } } }}>${t("nuovo_invito")}</button>
        ${u.totp_attivo ? h`<button class="link piccolo" onClick=${async () => { if (await chiedi()) azione(() => api(`/utenti/${u.id}/reset-2fa`, { metodo: "POST" })); }}>${t("reset_2fa")}</button>` : ""}</div>` }]} />`}<//><//>
    <${Scheda} titolo=${t("ruoli")}><${Carica} stato=${sr}>${(d) => h`<${Tabella} righe=${d.ruoli} onRiga=${(r) => r.chiave !== "superadmin" && setModale({ tipo: "ruolo", r })} colonne=${[
      { titolo: t("ruolo"), valore: (r) => h`<b>${nomeRuolo(r)}</b>${r.sistema ? h`<small class="blocco">${t("ruolo_sistema")}</small>` : ""}` },
      { titolo: t("permessi"), valore: (r) => (r.permessi.includes("*") ? "★" : h`<span class="permessi-brevi">${r.permessi.map((p) => tp(p)).join(" · ")}</span>`) },
      { titolo: t("utenti"), classe: "dx num", valore: (r) => r.utenti }]} />`}<//><//>
    ${modale?.tipo === "utente" ? h`<${ModuloUtente} u=${modale.u} ruoli=${ruoli} su=${utente} onChiudi=${() => setModale(null)} onFatto=${(l) => { setModale(null); ricarica(); if (l) setLink(l); }} />` : ""}
    ${modale?.tipo === "ruolo" ? h`<${ModuloRuolo} r=${modale.r} onChiudi=${() => setModale(null)} onFatto=${() => { setModale(null); ricarica(); }} />` : ""}
    ${link ? h`<${Modale} titolo=${t("link_invito")} onChiudi=${() => setLink(null)}><p class="aiuto">${t("link_invito_nota")}</p>
      <div class="link-cliente"><code>${link}</code><button class="btn icona-sola" onClick=${() => copia(link)} aria-label=${t("copia")}><${Icona} n="copia" /></button></div>
      <div class="riga-azioni"><${Bottone} tipo="primario" onClick=${() => setLink(null)}>${t("chiudi")}<//></div><//>` : ""}`;
}

function ModuloUtente({ u, ruoli, su, onChiudi, onFatto }) {
  const assegnabili = ruoli.filter((r) => r.chiave !== "superadmin" || su.ruolo === "superadmin");
  const m = useModulo(u ? { nome: u.nome, ruolo_id: u.ruolo_id, sede: u.sede || "", lingua: u.lingua } : { nome: "", email: "", ruolo_id: assegnabili.find((r) => r.chiave === "disposizione")?.id || assegnabili[0]?.id, sede: "", lingua: "it" });
  const salva = async () => {
    try {
      if (u) { await api("/utenti/" + u.id, { metodo: "PATCH", dati: { ...m.v, ruolo_id: Number(m.v.ruolo_id) } }); avviso(t("salvato")); onFatto(); }
      else { const r = await api("/utenti", { metodo: "POST", dati: { ...m.v, ruolo_id: Number(m.v.ruolo_id) } }); onFatto(r.link); }
    } catch (e) { m.daErrore(e); }
  };
  return h`<${Modale} titolo=${u ? u.nome : t("nuovo_utente")} onChiudi=${onChiudi}>
    <${Campo} etichetta=${t("nome")} nome="u_nome" valore=${m.v.nome} onInput=${m.set("nome")} errore=${m.err.nome} richiesto />
    ${!u ? h`<${Campo} etichetta=${t("email")} nome="u_email" tipo="email" valore=${m.v.email} onInput=${m.set("email")} errore=${m.err.email} richiesto />` : ""}
    <${Scelta} etichetta=${t("ruolo")} nome="u_ruolo" valore=${m.v.ruolo_id} onInput=${m.set("ruolo_id")} opzioni=${assegnabili.map((r) => [r.id, nomeRuolo(r)])} />
    <${Scelta} etichetta=${t("sede_utente")} nome="u_sede" valore=${m.v.sede} onInput=${m.set("sede")} vuota=${t("tutte_sedi")} opzioni=${SEDI} />
    <${Scelta} etichetta=${t("lingua")} nome="u_lingua" valore=${m.v.lingua} onInput=${m.set("lingua")} opzioni=${[["it", "Italiano"], ["de", "Deutsch"], ["en", "English"]]} />
    <div class="riga-azioni"><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${u ? t("salva") : t("nuovo_utente")}<//></div><//>`;
}

function ModuloRuolo({ r, onChiudi, onFatto }) {
  const pe = useDati("/permessi");
  const [nome, setNome] = useState(r?.nome || { it: "", de: "", en: "" }), [perm, setPerm] = useState(r?.permessi || ["panoramica"]);
  const salva = async () => { try { if (r) await api("/ruoli/" + r.id, { metodo: "PATCH", dati: { nome, permessi: perm } }); else await api("/ruoli", { metodo: "POST", dati: { nome, permessi: perm } }); avviso(t("salvato")); onFatto(); } catch (e) { errore(e); } };
  const elimina = async () => { if (await chiedi()) { try { await api("/ruoli/" + r.id, { metodo: "DELETE" }); onFatto(); } catch (e) { errore(e); } } };
  return h`<${Modale} titolo=${r ? nomeRuolo(r) : t("nuovo_ruolo")} onChiudi=${onChiudi} largo>
    <div class="griglia-campi">${["it", "de", "en"].map((l) => h`<${Campo} etichetta=${`${t("nome")} (${l.toUpperCase()})`} nome=${"r_" + l} valore=${nome[l]} onInput=${(v) => setNome((o) => ({ ...o, [l]: v }))} richiesto=${l === "it"} />`)}</div>
    <fieldset class="permessi"><legend>${t("permessi")}</legend>
      <${Carica} stato=${pe}>${(d) => h`<div class="griglia-permessi">${d.permessi.map((p) => h`<${Spunta} etichetta=${tp(p)} nome=${"p_" + p} valore=${perm.includes(p)} onInput=${(on) => setPerm((o) => (on ? [...o, p] : o.filter((x) => x !== p)))} />`)}</div>`}<//>
    </fieldset>
    <div class="riga-azioni">${r && !r.sistema ? h`<${Bottone} tipo="pericolo" onClick=${elimina}>${t("elimina")}<//>` : ""}<span class="spazio"></span><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}
