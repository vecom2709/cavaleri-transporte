// Inhalte der Website: Liste, Editor nach Feldbeschreibung (admin/config.yml → schema.json), Entwurf, Vorschau, Veröffentlichen, Versionen
import { useState, useEffect, useMemo } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Tabella, Testata, Bottone, Modale, vai, avviso, errore, chiedi, Icona } from "../ui.js";
import { t, dataOra, getLingua } from "../i18n.js";

// ---------- Hilfen
let SCHEMA = null, LIBRERIA = null;
const caricaSchema = async () => (SCHEMA ||= await (await fetch("/gestione/schema.json", { cache: "no-cache" })).json());
export const caricaLibreria = async () => (LIBRERIA ||= await (await fetch("/gestione/libreria.json", { cache: "no-cache" })).json().catch(() => []));
const fileSchema = (schema) => schema.collections.flatMap((c) => (c.files || []).map((f) => ({ ...f, collezione: c.label, descrizione_coll: c.description })));
const clona = (x) => JSON.parse(JSON.stringify(x ?? null));
const prendi = (o, p) => p.reduce((a, k) => (a == null ? undefined : a[k]), o);
function metti(o, p, v) {
  if (!p.length) return v;
  const [k, ...r] = p, base = o == null ? (typeof k === "number" ? [] : {}) : Array.isArray(o) ? [...o] : { ...o };
  base[k] = metti(base[k], r, v);
  return base;
}
// übersetzbar = Feld oder Unterfeld mit i18n: true
const traducibile = (f) => f.i18n === true && (["object"].includes(f.widget) ? (f.fields || []).some(traducibile) : f.widget === "list" ? (f.fields ? f.fields.some(traducibile) : true) : !["image", "boolean", "number", "select", "hidden"].includes(f.widget));
const riassunto = (v) => {
  if (v == null) return "";
  if (typeof v !== "object") return String(v);
  for (const k of ["titolo", "nome", "slug", "anno", "id", "testo", "didascalia", "img"]) if (v[k] && typeof v[k] === "string") return v[k];
  return "";
};

// ---------- Übersicht
export function ElencoContenuti() {
  const st = useDati("/contenuti");
  const [schema, setSchema] = useState(null);
  useEffect(() => { caricaSchema().then(setSchema).catch(() => {}); }, []);
  return h`<${Carica} stato=${st}>${(d) => {
    const bozze = d.contenuti.filter((c) => c.ha_bozza), per = Object.fromEntries(d.contenuti.map((c) => [c.chiave, c]));
    return h`<${Testata} titolo=${t("contenuti_sito")} azioni=${h`<${AzioniPubblica} bozze=${bozze} config=${d.configurazione} onFatto=${st.ricarica} />`} />
      ${!d.configurazione.produzione ? h`<div class="avviso-box">${t("pubblicazione_non_configurata")}</div>` : ""}
      ${schema ? schema.collections.map((c) => h`<${Scheda} titolo=${c.label}>
        ${c.description ? h`<p class="aiuto">${c.description}</p>` : ""}
        <ul class="lista-contenuti">${(c.files || []).map((f) => { const x = per[f.name]; return h`<li><a href=${"#/contenuti/" + f.name}>
          <span><b>${f.label}</b>${x?.ha_bozza ? h`<small>${t("bozza")} · ${t("modificato_da")} ${x.bozza_di || "–"} · ${dataOra(x.bozza_il)}</small>` : x ? h`<small>${t("pubblicato_v")} ${x.versione} · ${dataOra(x.pubblicato_il)}</small>` : ""}</span>
          ${x?.ha_bozza ? h`<span class="badge ambra">${t("bozza")}</span>` : h`<span class="badge verde">✓</span>`}</a></li>`; })}</ul><//>`) : h`<div class="vuoto">${t("caricamento")}</div>`}
      <${Scheda} titolo=${t("pubblicazioni")}><${Tabella} righe=${d.ultime} colonne=${[
        { titolo: t("data"), valore: (p) => dataOra(p.il) }, { titolo: t("tipo"), valore: (p) => t("tipo_" + p.tipo) },
        { titolo: t("stato"), valore: (p) => h`<span class=${"badge " + ({ completata: "verde", errore: "rosso", avviata: "blu", non_configurata: "grigio" }[p.stato] || "grigio")}>${t("ps_" + p.stato)}</span>` },
        { titolo: t("utente"), valore: (p) => p.utente || "–" }, { titolo: t("note"), valore: (p) => p.nota || (p.chiavi || []).join(", ") }]} /><//>`;
  }}<//>`;
}

function AzioniPubblica({ bozze, config, onFatto, chiave }) {
  const [modale, setModale] = useState(false), [nota, setNota] = useState("");
  const anteprima = async () => {
    try { const r = await api("/contenuti/anteprima", { metodo: "POST" }); avviso(r.stato === "non_configurata" ? t("pubblicazione_non_configurata") : t("anteprima_avviata"), r.stato === "errore" ? "errore" : "ok"); attendi(r.id, r.url); onFatto?.(); }
    catch (e) { errore(e); }
  };
  const pubblica = async () => {
    try { const r = await api("/contenuti/pubblica", { metodo: "POST", dati: { nota, chiavi: chiave ? [chiave] : undefined } }); setModale(false); setNota("");
      avviso(r.stato === "non_configurata" ? t("pubblicazione_non_configurata") : r.stato === "errore" ? t("errore") : t("pubblicazione_avviata"), r.stato === "errore" ? "errore" : "ok"); attendi(r.id); onFatto?.(); }
    catch (e) { e.codice === "niente_da_pubblicare" ? avviso(t("nessuna_bozza")) : errore(e); }
  };
  return h`${config?.anteprima ? h`<${Bottone} icona="occhio" onClick=${anteprima}>${t("anteprima")}<//>` : ""}
    <${Bottone} tipo="primario" icona="invia" onClick=${() => setModale(true)} disabled=${!bozze.length}>${t("pubblica_modifiche")}${bozze.length ? ` (${bozze.length})` : ""}<//>
    ${modale ? h`<${Modale} titolo=${t("pubblica_modifiche")} onChiudi=${() => setModale(false)}>
      <p>${t("pubblica_conferma")}</p><ul>${bozze.map((b) => h`<li>${b.chiave}</li>`)}</ul>
      <label class="campo"><span class="etichetta">${t("nota_pubblicazione")}</span><input value=${nota} onInput=${(e) => setNota(e.target.value)} maxlength="300" /></label>
      <div class="riga-azioni"><${Bottone} onClick=${() => setModale(false)}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${pubblica}>${t("pubblica")}<//></div><//>` : ""}`;
}
// Fortschritt einer Veröffentlichung verfolgen (lokal: Neuaufbau; online: bis die Deploy-Meldung eintrifft)
function attendi(id, urlAnteprima) {
  if (!id) return;
  let n = 0;
  const giro = async () => {
    n++;
    try {
      const { pubblicazione: p } = await api("/pubblicazioni/" + id);
      if (p.stato === "completata") { avviso(`${t("tipo_" + p.tipo)}: ${t("ps_completata")}`); if (p.tipo === "anteprima" && urlAnteprima) window.open(urlAnteprima, "_blank", "noopener"); return; }
      if (p.stato === "errore") { avviso(`${t("tipo_" + p.tipo)}: ${t("ps_errore")}`, "errore"); return; }
    } catch { return; }
    if (n < 60) setTimeout(giro, 4000);
  };
  setTimeout(giro, 3000);
}

// ---------- Editor
export function EditorContenuto({ chiave }) {
  const [schema, setSchema] = useState(null), [stato, setStato] = useState(null), [dati, setDati] = useState(null), [lingua, setLingua] = useState("it");
  const [sporco, setSporco] = useState(false), [versioni, setVersioni] = useState(false), [config, setConfig] = useState(null);
  const carica = async () => { const [s, c, l] = await Promise.all([caricaSchema(), api("/contenuti/" + chiave), api("/contenuti")]); setSchema(s); setStato(c); setDati(clona(c.dati)); setSporco(false); setConfig(l.configurazione); };
  useEffect(() => { carica().catch(errore); }, [chiave]);
  useEffect(() => { const f = (e) => { if (sporco) { e.preventDefault(); e.returnValue = ""; } }; addEventListener("beforeunload", f); return () => removeEventListener("beforeunload", f); }, [sporco]);
  const def = useMemo(() => (schema ? fileSchema(schema).find((f) => f.name === chiave) : null), [schema, chiave]);
  if (!dati || !def) return h`<div class="vuoto"><span class="spinner"></span>${t("caricamento")}</div>`;
  const aggiorna = (fn) => { setDati((d) => fn(d)); setSporco(true); };
  const salva = async () => { try { await api("/contenuti/" + chiave, { metodo: "PUT", dati: { dati } }); avviso(t("salvato")); await carica(); return true; } catch (e) { errore(e); return false; } };
  const scarta = async () => { if (await chiedi()) { try { await api(`/contenuti/${chiave}/scarta`, { metodo: "POST" }); await carica(); } catch (e) { errore(e); } } };
  const ctx = { dati, lingua, aggiorna };
  return h`
  <${Testata} indietro="#/contenuti" titolo=${def.label} sotto=${stato.ha_bozza ? h`<span class="badge ambra">${t("bozza")}</span> · ${t("pubblicato_v")} ${stato.versione}` : `${t("pubblicato_v")} ${stato.versione}`}
    azioni=${h`<${Bottone} onClick=${() => setVersioni(true)}>${t("versioni")}<//>
      ${stato.ha_bozza ? h`<${Bottone} tipo="fantasma" onClick=${scarta}>${t("scarta_bozza")}<//>` : ""}
      <${Bottone} tipo=${sporco ? "primario" : "secondario"} onClick=${salva} disabled=${!sporco}>${t("salva_bozza")}<//>
      ${!sporco && stato.ha_bozza ? h`<${AzioniPubblica} bozze=${[{ chiave }]} config=${config} chiave=${chiave} onFatto=${carica} />` : ""}`} />
  <div class="schede-lingua editor-lingue" role="tablist">${["it", "de", "en"].map((l) => h`<button role="tab" aria-selected=${l === lingua} class=${l === lingua ? "attiva" : ""} onClick=${() => setLingua(l)}>${t("lingua_" + l)}</button>`)}</div>
  ${lingua !== "it" ? h`<p class="aiuto">${t("usa_italiano")} · ${t("solo_it")}</p>` : ""}
  <div class="editor-campi">${def.fields.map((f) => h`<${CampoSchema} f=${f} percorso=${[f.name]} ctx=${ctx} />`)}</div>
  <div class="barra-salva"><span>${sporco ? t("modifiche_non_salvate").split(".")[0] : ""}</span><${Bottone} tipo="primario" onClick=${salva} disabled=${!sporco}>${t("salva_bozza")}<//></div>
  ${versioni ? h`<${ModaleVersioni} chiave=${chiave} attuale=${stato.versione} onChiudi=${() => setVersioni(false)} onRipristinato=${() => { setVersioni(false); carica(); }} />` : ""}`;
}

function ModaleVersioni({ chiave, attuale, onChiudi, onRipristinato }) {
  const st = useDati(`/contenuti/${chiave}/versioni`);
  return h`<${Modale} titolo=${t("versioni")} onChiudi=${onChiudi}><${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.versioni} colonne=${[
    { titolo: "#", valore: (v) => h`<b>${v.versione}</b>${v.versione === attuale ? h` <span class="badge verde">${t("versione_corrente")}</span>` : ""}` },
    { titolo: t("data"), valore: (v) => dataOra(v.il) }, { titolo: t("utente"), valore: (v) => v.utente || "–" }, { titolo: t("note"), valore: (v) => v.nota || "" },
    { titolo: "", classe: "dx", valore: (v) => h`<button class="link piccolo" onClick=${async () => { try { await api(`/contenuti/${chiave}/ripristina`, { metodo: "POST", dati: { versione: v.versione } }); avviso(t("salvato")); onRipristinato(); } catch (e) { errore(e); } }}>${t("ripristina_versione")}</button>` }]} />`}<//><//>`;
}

// ---------- Felder
function CampoSchema({ f, percorso, ctx }) {
  const { dati, lingua, aggiorna } = ctx;
  const it = lingua === "it";
  if (f.widget === "hidden") return null;
  if (!it && !traducibile(f)) return null;
  const valIt = prendi(dati.it, percorso), valLoc = it ? valIt : prendi(dati[lingua], percorso);
  const setLoc = (v) => aggiorna((d) => ({ ...d, [lingua]: metti(d[lingua] || {}, percorso, v) }));
  const etichetta = h`<span class="etichetta">${f.label}${f.required !== false && it && !["boolean", "list", "object"].includes(f.widget) ? h`<b aria-hidden="true"> *</b>` : ""}</span>`;
  const aiuto = f.hint ? h`<span class="aiuto">${f.hint}</span>` : "";

  if (f.widget === "object") return h`<details class="gruppo-campi" open=${!f.collapsed}><summary>${f.label}</summary><div class="gruppo-corpo">
      ${(f.fields || []).map((sf) => h`<${CampoSchema} f=${sf} percorso=${[...percorso, sf.name]} ctx=${ctx} />`)}</div></details>`;
  if (f.widget === "list") return h`<${CampoLista} f=${f} percorso=${percorso} ctx=${ctx} />`;
  if (f.widget === "boolean") return h`<label class="spunta"><input type="checkbox" checked=${valLoc ?? f.default ?? false} onChange=${(e) => setLoc(e.target.checked)} /><span>${f.label}</span></label>`;
  if (f.widget === "number") return h`<label class="campo">${etichetta}<input type="number" step=${f.value_type === "float" ? "any" : "1"} value=${valLoc ?? ""} onInput=${(e) => setLoc(e.target.value === "" ? null : Number(e.target.value))} />${aiuto}</label>`;
  if (f.widget === "select") {
    const opz = (f.options || []).map((o) => (typeof o === "object" ? [o.value, o.label] : [o, o]));
    if (f.multiple) { const sel = Array.isArray(valLoc) ? valLoc : [];
      return h`<fieldset class="campo scelta-multipla"><legend class="etichetta">${f.label}</legend><div>${opz.map(([v, l]) => h`<label class="spunta"><input type="checkbox" checked=${sel.includes(v)} onChange=${(e) => setLoc(e.target.checked ? [...sel, v] : sel.filter((x) => x !== v))} /><span>${l}</span></label>`)}</div>${aiuto}</fieldset>`; }
    return h`<label class="campo">${etichetta}<select value=${valLoc ?? ""} onChange=${(e) => setLoc(e.target.value)}><option value="">–</option>${opz.map(([v, l]) => h`<option value=${v}>${l}</option>`)}</select>${aiuto}</label>`;
  }
  if (f.widget === "image") return h`<div class="campo">${etichetta}<${SceltaImmagine} valore=${valLoc} onInput=${setLoc} />${aiuto}</div>`;
  const lungo = f.widget === "text" || f.widget === "markdown";
  const ph = !it && typeof valIt === "string" ? valIt : "";
  return h`<label class=${"campo" + (lungo ? " lungo" : "")}>${etichetta}
    ${lungo ? h`<textarea rows=${Math.min(10, Math.max(3, Math.ceil(String(valLoc || ph || "").length / 90)))} value=${valLoc ?? ""} placeholder=${ph} onInput=${(e) => setLoc(e.target.value)}></textarea>`
      : h`<input value=${valLoc ?? ""} placeholder=${ph} onInput=${(e) => setLoc(e.target.value)} />`}
    ${aiuto}</label>`;
}

function CampoLista({ f, percorso, ctx }) {
  const { dati, lingua, aggiorna } = ctx;
  const it = lingua === "it";
  const listaIt = Array.isArray(prendi(dati.it, percorso)) ? prendi(dati.it, percorso) : [];
  const primitiva = !f.fields;
  const [aperti, setAperti] = useState({});
  // Primitive Listen (z. B. Absätze): in DE/EN ersetzt die eigene Liste die italienische vollständig
  if (primitiva) {
    const loc = it ? listaIt : prendi(dati[lingua], percorso);
    const sub = f.field || { widget: "string" };
    if (!it && !(Array.isArray(loc) && loc.length)) return h`<div class="campo"><span class="etichetta">${f.label}</span>
      <p class="aiuto">${t("usa_italiano")}</p><${Bottone} onClick=${() => aggiorna((d) => ({ ...d, [lingua]: metti(d[lingua] || {}, percorso, clona(listaIt)) }))}>${t("copia_da_it")}<//></div>`;
    const arr = Array.isArray(loc) ? loc : [];
    const setArr = (a) => aggiorna((d) => ({ ...d, [lingua]: metti(d[lingua] || {}, percorso, a) }));
    return h`<div class="campo lista-primitiva"><span class="etichetta">${f.label}</span>
      ${arr.map((v, i) => h`<div class="voce-primitiva">
        ${sub.widget === "image" ? h`<${SceltaImmagine} valore=${v} onInput=${(x) => setArr(arr.map((y, j) => (j === i ? x : y)))} />`
          : sub.widget === "text" ? h`<textarea rows="3" value=${v ?? ""} onInput=${(e) => setArr(arr.map((y, j) => (j === i ? e.target.value : y)))}></textarea>`
          : h`<input value=${v ?? ""} onInput=${(e) => setArr(arr.map((y, j) => (j === i ? e.target.value : y)))} />`}
        <span class="riga-cmd"><button class="btn icona-sola piccolo" disabled=${i === 0} onClick=${() => { const a = [...arr]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setArr(a); }} aria-label=${t("su")}>▲</button>
          <button class="btn icona-sola piccolo" disabled=${i === arr.length - 1} onClick=${() => { const a = [...arr]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; setArr(a); }} aria-label=${t("giu")}>▼</button>
          <button class="btn icona-sola piccolo" onClick=${() => setArr(arr.filter((_, j) => j !== i))} aria-label=${t("elimina")}><${Icona} n="cestino" /></button></span></div>`)}
      <${Bottone} icona="piu" onClick=${() => setArr([...arr, sub.widget === "image" ? "" : ""])}>${t("aggiungi")}<//></div>`;
  }
  // Listen mit Feldern: Aufbau (hinzufügen, löschen, verschieben) nur im Italienischen – DE/EN werden an gleicher Stelle mitgeführt
  const operazione = (fnIt, fnLoc) => aggiorna((d) => {
    const n = { ...d, it: metti(d.it, percorso, fnIt(clona(listaIt))) };
    for (const l of ["de", "en"]) { const a = prendi(d[l], percorso); if (Array.isArray(a)) n[l] = metti(d[l], percorso, fnLoc(clona(a))); }
    return n;
  });
  const aggiungi = () => { const vuoto = Object.fromEntries((f.fields || []).filter((x) => x.default !== undefined).map((x) => [x.name, x.default])); operazione((a) => [...a, vuoto], (a) => a); setAperti((o) => ({ ...o, [listaIt.length]: true })); };
  const elimina = async (i) => { if (await chiedi()) operazione((a) => a.filter((_, j) => j !== i), (a) => a.filter((_, j) => j !== i)); };
  const sposta = (i, dlt) => { const sw = (a) => { if (i + dlt < 0 || i + dlt >= a.length || i >= a.length) return a; [a[i], a[i + dlt]] = [a[i + dlt], a[i]]; return a; }; operazione(sw, sw); };
  return h`<div class="campo lista-oggetti"><span class="etichetta">${f.label} <small>(${listaIt.length})</small></span>${f.hint ? h`<span class="aiuto">${f.hint}</span>` : ""}
    ${listaIt.map((v, i) => h`<details class="voce-lista" open=${!!aperti[i]} onToggle=${(e) => setAperti((o) => ({ ...o, [i]: e.target.open }))}>
      <summary><span class="voce-titolo">${i + 1}. ${riassunto(prendi(dati[lingua], [...percorso, i])) || riassunto(v) || "–"}</span>
        ${it ? h`<span class="riga-cmd" onClick=${(e) => e.preventDefault()}>
          <button class="btn icona-sola piccolo" disabled=${i === 0} onClick=${() => sposta(i, -1)} aria-label=${t("su")}>▲</button>
          <button class="btn icona-sola piccolo" disabled=${i === listaIt.length - 1} onClick=${() => sposta(i, 1)} aria-label=${t("giu")}>▼</button>
          <button class="btn icona-sola piccolo" onClick=${() => elimina(i)} aria-label=${t("elimina")}><${Icona} n="cestino" /></button></span>` : ""}</summary>
      ${aperti[i] ? h`<div class="gruppo-corpo">${f.fields.map((sf) => h`<${CampoSchema} f=${sf} percorso=${[...percorso, i, sf.name]} ctx=${ctx} />`)}</div>` : ""}
    </details>`)}
    ${it ? h`<${Bottone} icona="piu" onClick=${aggiungi}>${t("aggiungi")}<//>` : ""}</div>`;
}

// ---------- Bildwähler (Bilder der Website + Medienbibliothek)
let MEDIA_CACHE = null;
export const svuotaCacheMedia = () => { MEDIA_CACHE = null; };
async function caricaMedia() { return (MEDIA_CACHE ||= (await api("/media?tipo=immagine")).media); }
export const anteprimaMedia = (m) => (m?.varianti?.[0]?.webp ? "/m/" + m.varianti[0].webp : null);
function SceltaImmagine({ valore, onInput }) {
  const [aperto, setAperto] = useState(false), [lib, setLib] = useState(null), [media, setMedia] = useState(null);
  useEffect(() => { caricaLibreria().then(setLib); caricaMedia().then(setMedia).catch(() => setMedia([])); }, []);
  const daLib = lib?.find((x) => x.nome === valore), daMedia = media?.find((x) => x.nome === valore);
  const src = daLib?.url || anteprimaMedia(daMedia);
  return h`<div class="scelta-immagine">
    ${valore ? h`<span class="miniatura">${src ? h`<img src=${src} alt="" loading="lazy" />` : h`<span class="muto">?</span>`}</span><code>${valore}</code>` : h`<span class="muto">${t("nessuna_immagine")}</span>`}
    <${Bottone} onClick=${() => setAperto(true)}>${t("scegli_immagine")}<//>
    ${valore ? h`<button class="link piccolo" onClick=${() => onInput("")}>${t("elimina")}</button>` : ""}
    ${aperto ? h`<${ModaleLibreria} lib=${lib || []} media=${media || []} valore=${valore} onScelta=${(n) => { onInput(n); setAperto(false); }} onChiudi=${() => setAperto(false)} />` : ""}</div>`;
}
function ModaleLibreria({ lib, media, valore, onScelta, onChiudi }) {
  const [cerca, setCerca] = useState(""), [scheda, setScheda] = useState(media.length ? "media" : "sito");
  const filtro = (s) => s.toLowerCase().includes(cerca.toLowerCase());
  const voci = scheda === "media"
    ? media.filter((m) => filtro(m.nome + " " + (m.titolo?.it || "") + " " + (m.nome_originale || ""))).map((m) => ({ nome: m.nome, url: anteprimaMedia(m), etichetta: m.titolo?.[getLingua()] || m.titolo?.it || m.nome_originale || m.nome, vis: m.generata }))
    : lib.filter((x) => filtro(x.nome)).map((x) => ({ nome: x.nome, url: x.url, etichetta: x.nome, vis: x.herkunft === "visual" }));
  return h`<${Modale} titolo=${t("libreria")} onChiudi=${onChiudi} largo>
    <div class="filtri"><input type="search" class="cerca" placeholder=${t("cerca")} value=${cerca} onInput=${(e) => setCerca(e.target.value)} />
      <div class="schede-lingua">${[["media", t("libreria_media")], ["sito", t("libreria_sito")]].map(([k, l]) => h`<button class=${k === scheda ? "attiva" : ""} onClick=${() => setScheda(k)}>${l}</button>`)}</div></div>
    <div class="griglia-libreria">${voci.map((v) => h`<button class=${"tessera" + (v.nome === valore ? " scelta" : "")} onClick=${() => onScelta(v.nome)} title=${v.nome}>
      <img src=${v.url} alt="" loading="lazy" /><span>${v.etichetta}</span>${v.vis ? h`<em class="tag">${t("visualizzazione")}</em>` : ""}</button>`)}</div>
    ${!voci.length ? h`<div class="vuoto">${t("nessun_dato")}</div>` : ""}<//>`;
}
