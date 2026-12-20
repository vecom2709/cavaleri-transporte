// Gemeinsame Bausteine der Oberfläche
import { html, useState, useEffect, useRef, useCallback } from "./vendor/preact-htm.js";
import { api, ErroreApi } from "./api.js";
import { t } from "./i18n.js";

export { html };

// ---------- Hinweise (Toast)
let ascoltatori = [];
export function avviso(testo, tipo = "ok") { const v = { id: Math.random(), testo, tipo }; ascoltatori.forEach((f) => f(v)); }
export function Avvisi() {
  const [lista, setLista] = useState([]);
  useEffect(() => { const f = (v) => { setLista((l) => [...l, v]); setTimeout(() => setLista((l) => l.filter((x) => x.id !== v.id)), v.tipo === "errore" ? 7000 : 3500); };
    ascoltatori.push(f); return () => { ascoltatori = ascoltatori.filter((x) => x !== f); }; }, []);
  return html`<div class="avvisi" role="status" aria-live="polite">${lista.map((v) => html`<div class=${"avviso " + v.tipo} key=${v.id}>${v.testo}</div>`)}</div>`;
}
export function messaggioErrore(e) {
  if (!(e instanceof ErroreApi)) return t("errore");
  if (e.status === 0) return t("errore_rete");
  if (e.status === 403) return t("permesso_negato");
  const m = { password_debole: t("pw_regole"), credenziali: "✕", codice: "✕", non_approvato: t("approvazione_nota"), smtp_mancante: t("smtp_mancante"), account_bloccato: "⏳", troppi_tentativi: "⏳" };
  return m[e.codice] || t("errore") + ` (${e.codice})`;
}
export const errore = (e) => avviso(messaggioErrore(e), "errore");

// ---------- Daten laden
export function useDati(percorso, dip = []) {
  const [stato, setStato] = useState({ caricando: true, dati: null, errore: null });
  const carica = useCallback(async () => {
    if (!percorso) return;
    setStato((s) => ({ ...s, caricando: true }));
    try { setStato({ caricando: false, dati: await api(percorso), errore: null }); }
    catch (e) { setStato({ caricando: false, dati: null, errore: e }); }
  }, [percorso]);
  useEffect(() => { carica(); }, [carica, ...dip]);
  return { ...stato, ricarica: carica };
}
export function Carica({ stato, children }) {
  if (stato.errore) return html`<div class="vuoto errore">${messaggioErrore(stato.errore)}</div>`;
  if (stato.caricando && !stato.dati) return html`<div class="vuoto"><span class="spinner" aria-hidden="true"></span>${t("caricamento")}</div>`;
  return children(stato.dati);
}

// ---------- Formularfelder
export function Campo({ etichetta, nome, valore, onInput, tipo = "text", errore: err, aiuto, richiesto, ...resto }) {
  const id = "f_" + nome;
  return html`<label class=${"campo" + (err ? " ha-errore" : "")} for=${id}>
    <span class="etichetta">${etichetta}${richiesto ? html`<b aria-hidden="true"> *</b>` : ""}</span>
    ${tipo === "textarea"
      ? html`<textarea id=${id} name=${nome} value=${valore ?? ""} onInput=${(e) => onInput(e.target.value)} rows=${resto.rows || 4} ...${resto}></textarea>`
      : html`<input id=${id} name=${nome} type=${tipo} value=${valore ?? ""} onInput=${(e) => onInput(e.target.value)} required=${richiesto} ...${resto} />`}
    ${err ? html`<span class="errore-campo">${err}</span>` : aiuto ? html`<span class="aiuto">${aiuto}</span>` : ""}
  </label>`;
}
export function Scelta({ etichetta, nome, valore, onInput, opzioni, vuota, ...resto }) {
  return html`<label class="campo" for=${"f_" + nome}><span class="etichetta">${etichetta}</span>
    <select id=${"f_" + nome} name=${nome} value=${valore ?? ""} onChange=${(e) => onInput(e.target.value)} ...${resto}>
      ${vuota !== undefined ? html`<option value="">${vuota}</option>` : ""}
      ${opzioni.map(([v, l]) => html`<option value=${v}>${l}</option>`)}
    </select></label>`;
}
export function Spunta({ etichetta, valore, onInput, nome }) {
  return html`<label class="spunta"><input type="checkbox" name=${nome} checked=${!!valore} onChange=${(e) => onInput(e.target.checked)} /><span>${etichetta}</span></label>`;
}
/** Formularzustand mit Feldfehlern aus der Schnittstelle */
export function useModulo(iniziale) {
  const [v, setV] = useState(iniziale);
  const [err, setErr] = useState({});
  const set = (k) => (x) => { setV((o) => ({ ...o, [k]: x })); setErr((o) => ({ ...o, [k]: undefined })); };
  const daErrore = (e) => { if (e instanceof ErroreApi && e.campi && Object.keys(e.campi).length) { const m = {}; for (const [k, c] of Object.entries(e.campi)) if (c) m[k] = c === "obbligatorio" ? t("obbligatorio") : t("non_valido"); setErr(m); } errore(e); };
  return { v, setV, set, err, daErrore };
}

// ---------- Schaltflächen, Kennzeichnungen
export function Bottone({ tipo = "secondario", onClick, children, disabled, icona, ...resto }) {
  const [occupato, setOccupato] = useState(false);
  const clic = async (e) => { if (!onClick) return; const r = onClick(e); if (r && r.then) { setOccupato(true); try { await r; } finally { setOccupato(false); } } };
  return html`<button type=${resto.type || "button"} class=${"btn " + tipo} onClick=${clic} disabled=${disabled || occupato} aria-busy=${occupato} ...${resto}>${icona ? html`<${Icona} n=${icona} />` : ""}${children}</button>`;
}
const COLORI = { nuova: "blu", in_lavorazione: "ambra", preventivo: "viola", chiusa: "verde", archiviata: "grigio", bozza: "grigio", da_approvare: "ambra", approvato: "blu", inviato: "viola",
  accettato: "verde", rifiutato: "rosso", in_valutazione: "ambra", colloquio: "viola", assunta: "verde", scartata: "rosso", ritirata: "grigio", scaduto: "grigio", annullato: "grigio", attivo: "verde", invitato: "ambra", sospeso: "rosso", urgente: "rosso", alta: "ambra", normale: "grigio", bassa: "grigio" };
export const Stato = ({ v, prefisso = "st_" }) => html`<span class=${"badge " + (COLORI[v] || "grigio")}>${t(prefisso + v)}</span>`;

export function Icona({ n }) {
  const P = {
    casa: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z", posta: "M3 6h18v12H3zM3 7l9 6 9-6", persone: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0",
    doc: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7", campana: "M6 17V11a6 6 0 1 1 12 0v6l2 2H4zM10 21h4", chiave: "M15 7a4 4 0 1 1-3.9 5H3v3h3v3h3v-3h2.1A4 4 0 0 1 15 7z",
    ingranaggio: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13a7.5 7.5 0 0 0 0-2l2-1.5-2-3.5-2.4 1a7.5 7.5 0 0 0-1.7-1L15 3h-4l-.3 2.9a7.5 7.5 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5a7.5 7.5 0 0 0 0 2l-2 1.5 2 3.5 2.4-1a7.5 7.5 0 0 0 1.7 1L11 21h4l.3-2.9a7.5 7.5 0 0 0 1.7-1l2.4 1 2-3.5z",
    lista: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01", utente: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0", esci: "M15 12H3M11 8l-4 4 4 4M15 4h5v16h-5",
    piu: "M12 5v14M5 12h14", freccia: "M15 18l-6-6 6-6", scarica: "M12 3v12M7 10l5 5 5-5M5 21h14", invia: "M4 12l16-8-6 16-3-7z", copia: "M8 8h12v12H8zM4 16V4h12",
    wa: "M4 20l1.3-4A8 8 0 1 1 8 19zM9 9c0 3 3 6 6 6l1.5-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z", occhio: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    menu: "M3 6h18M3 12h18M3 18h18", sito: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18", allegato: "M21 11l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8",
    cestino: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
    immagine: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15.5 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", cuffie: "M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H4zM17 14h3v6h-3z",
    camion: "M2 6h11v10H2zM13 9h4l4 4v3h-8zM6.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
    magazzino: "M3 21V9l9-5 9 5v12M7 21v-7h10v7M7 17h10", valigia: "M3 8h18v12H3zM8 8V5h8v3M3 13h18", spunta: "M5 12l5 5 9-10",
  };
  return html`<svg class="icona" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d=${P[n] || ""} /></svg>`;
}

// ---------- Dialog
export function Modale({ titolo, onChiudi, children, largo }) {
  const ref = useRef();
  useEffect(() => {
    const prima = document.activeElement;
    const el = ref.current; el?.querySelector("input,select,textarea,button")?.focus();
    const tasto = (e) => { if (e.key === "Escape") onChiudi(); };
    document.addEventListener("keydown", tasto);
    return () => { document.removeEventListener("keydown", tasto); prima?.focus?.(); };
  }, []);
  return html`<div class="velo" onClick=${(e) => e.target === e.currentTarget && onChiudi()}>
    <div class=${"modale" + (largo ? " largo" : "")} role="dialog" aria-modal="true" aria-label=${titolo} ref=${ref}>
      <header><h2>${titolo}</h2><button class="btn icona-sola" onClick=${onChiudi} aria-label=${t("chiudi")}>✕</button></header>
      <div class="corpo-modale">${children}</div>
    </div></div>`;
}
export async function chiedi(testo) { return window.confirm(testo || t("conferma_azione")); }

// ---------- Tabelle
export function Tabella({ colonne, righe, onRiga, vuoto }) {
  if (!righe?.length) return html`<div class="vuoto">${vuoto || t("nessun_dato")}</div>`;
  return html`<div class="tabella-scorri"><table class="tabella">
    <thead><tr>${colonne.map((c) => html`<th class=${c.classe || ""}>${c.titolo}</th>`)}</tr></thead>
    <tbody>${righe.map((r) => html`<tr class=${onRiga ? "cliccabile" : ""} onClick=${onRiga ? () => onRiga(r) : null} tabindex=${onRiga ? 0 : null}
      onKeyDown=${onRiga ? (e) => e.key === "Enter" && onRiga(r) : null}>${colonne.map((c) => html`<td class=${c.classe || ""} data-etichetta=${c.titolo}>${c.valore(r)}</td>`)}</tr>`)}</tbody>
  </table></div>`;
}
export const Scheda = ({ titolo, azioni, children, classe = "" }) => html`<section class=${"scheda " + classe}>${titolo ? html`<header class="scheda-testa"><h2>${titolo}</h2>${azioni ? html`<div class="azioni">${azioni}</div>` : ""}</header>` : ""}<div class="scheda-corpo">${children}</div></section>`;
export const Testata = ({ titolo, sotto, azioni, indietro }) => html`<header class="testata">
  <div>${indietro ? html`<a class="indietro" href=${indietro}><${Icona} n="freccia" />${t("indietro")}</a>` : ""}<h1>${titolo}</h1>${sotto ? html`<p class="sotto">${sotto}</p>` : ""}</div>
  ${azioni ? html`<div class="azioni">${azioni}</div>` : ""}</header>`;
export const vai = (h) => { location.hash = h; };
export const copia = async (testo) => { try { await navigator.clipboard.writeText(testo); avviso(t("copiato")); } catch { window.prompt(t("copia"), testo); } };

// ---------- Fortschritt bei der Einrichtung des Zugangs (Passwort → App → Ersatzcodes)
// attuale: 1–3 = aktueller Schritt, 4 = alles erledigt; teil: 0–1 = wie weit der aktuelle Schritt schon ist (läuft live mit).
export function Passi({ attuale, teil = 0 }) {
  const voci = [t("passo_password"), t("passo_app"), t("passo_codici")];
  const quota = (n, x = 0) => Math.max(0, Math.min(1, (n - 1 + x) / voci.length)) * 100;
  const [larghezza, setLarghezza] = useState(attuale > voci.length ? quota(voci.length) : quota(attuale));
  useEffect(() => { const id = requestAnimationFrame(() => setLarghezza(quota(attuale, attuale > voci.length ? 0 : teil))); return () => cancelAnimationFrame(id); }, [attuale, teil]);
  const fatto = attuale > voci.length;
  return html`<div class="passi" role="group" aria-label=${fatto ? t("passo_fatto") : t("passo_di").replace("{n}", attuale)}>
    <div class="passi-testa"><span>${fatto ? t("passo_fatto") : t("passo_di").replace("{n}", attuale)}</span><b>${Math.round(quota(attuale, fatto ? 0 : teil))} %</b></div>
    <div class="passi-barra" aria-hidden="true"><i style=${`width:${larghezza}%`}></i></div>
    <ol>${voci.map((v, i) => { const n = i + 1, st = n < attuale ? "fatto" : n === attuale ? "attuale" : "dopo";
      return html`<li class=${st} aria-current=${st === "attuale" ? "step" : null}><span class="passo-n" aria-hidden="true">${st === "fatto" ? "✓" : n}</span><span class="passo-t">${v}</span></li>`; })}</ol>
  </div>`;
}

// ---------- Passwortprüfung live, mit denselben Regeln wie der Server (netlify/server/sicurezza.mjs → passwordValida)
export function regolePassword(pw = "", pw2, email = "") {
  const basso = pw.toLowerCase(), locale = (email.split("@")[0] || "").toLowerCase();
  const classi = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  const vietata = ["password", "cavaleri", "123456", "qwerty", "admin"].some((w) => basso.includes(w)) || (locale.length >= 4 && basso.includes(locale));
  const regole = [
    { k: "pw_c_lunghezza", ok: pw.length >= 12 && pw.length <= 200 },
    { k: "pw_c_tipi", ok: classi >= 3 || pw.length >= 16 },
    { k: "pw_c_parole", ok: pw.length > 0 && !vietata },
  ];
  if (pw2 !== undefined) regole.push({ k: "pw_c_uguali", ok: pw.length > 0 && pw === pw2 });
  let forza = 0;
  if (pw.length >= 12) forza++; if (pw.length >= 16) forza++; if (classi >= 3) forza++; if (classi === 4 || pw.length >= 20) forza++;
  if (vietata || pw.length < 12) forza = Math.min(forza, 1);
  return { regole, forza: pw ? forza : 0, valida: regole.every((r) => r.ok) };
}
export function ControlloPassword({ pw, pw2, email }) {
  const { regole, forza } = regolePassword(pw, pw2, email);
  const livelli = ["", t("pw_f1"), t("pw_f2"), t("pw_f3"), t("pw_f4")];
  const erfuellt = regole.filter((r) => r.ok).length;
  return html`<div class="pw-controllo">
    <div class="pw-forza" data-livello=${forza}><span>${t("pw_forza")}</span><div class="pw-segmenti" aria-hidden="true">${[1, 2, 3, 4].map((n) => html`<i class=${n <= forza ? "on" : ""}></i>`)}</div><b>${livelli[forza] || "–"}</b></div>
    <ul>${regole.map((r) => html`<li class=${r.ok ? "ok" : ""}><span aria-hidden="true">${r.ok ? "✓" : "○"}</span>${t(r.k)}<span class="vh">${r.ok ? " – ✓" : ""}</span></li>`)}</ul>
    <p class="vh" role="status">${erfuellt} / ${regole.length}</p>
  </div>`;
}
