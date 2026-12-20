// Medienbibliothek: Hochladen (Fotos werden im Browser in WebP + JPEG in mehreren Breiten umgerechnet), Beschreibung, Kategorie, Löschen
import { useState } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Testata, Bottone, Campo, Scelta, Spunta, Modale, avviso, errore, chiedi, copia, Icona } from "../ui.js";
import { t, data, getLingua } from "../i18n.js";
import { anteprimaMedia, svuotaCacheMedia } from "./contenuti.js";

const CATEGORIE = ["catania", "azienda", "flotta", "rimorchi", "trasporti", "marittimo", "carico", "legname", "edilizia", "deposito", "persone", "lavoro", "storia", "altre"];
const MAX = 5 * 1024 * 1024;
const blob = (canvas, tipo, q) => new Promise((r) => canvas.toBlob(r, tipo, q));

async function preparaImmagine(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error("formato"); }
  const W = bmp.width, H = bmp.height;
  let larghezze = [...new Set([480, 960, 1600, 2400].filter((w) => w < W).concat([Math.min(W, 2400)]))].sort((a, b) => a - b);
  const out = [];
  for (const w of larghezze) {
    const c = document.createElement("canvas"); c.width = w; c.height = Math.round((H * w) / W);
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const webp = await blob(c, "image/webp", 0.82), jpg = await blob(c, "image/jpeg", 0.84);
    if (!webp || webp.type !== "image/webp") throw new Error("webp");
    out.push({ w, webp, jpg });
  }
  while (out.reduce((s, x) => s + x.webp.size + x.jpg.size, 0) > 5.5 * 1024 * 1024 && out.length > 1) out.pop(); // größte Stufe weglassen, wenn zu groß
  return { W: Math.min(W, out[out.length - 1].w), H: Math.round((H * Math.min(W, out[out.length - 1].w)) / W), varianti: out };
}

export default function Media() {
  const [f, setF] = useState({ tipo: "", categoria: "", cerca: "" });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const st = useDati("/media" + (qs ? "?" + qs : ""));
  const [stato, setStato] = useState(""), [trascina, setTrascina] = useState(false), [modifica, setModifica] = useState(null), [opz, setOpz] = useState({ categoria: "", generata: false });
  const carica = async (files) => {
    for (const file of files) {
      setStato(`${t("elaborazione")} ${file.name}`);
      try {
        const fd = new FormData(); fd.append("nome_originale", file.name); fd.append("categoria", opz.categoria); if (opz.generata) fd.append("generata", "1");
        fd.append("titolo_it", file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
        if (/^image\//.test(file.type)) {
          const r = await preparaImmagine(file);
          fd.append("tipo", "immagine"); fd.append("larghezza", r.W); fd.append("altezza", r.H);
          for (const v of r.varianti) { fd.append(`file_${v.w}_webp`, v.webp, `${v.w}.webp`); fd.append(`file_${v.w}_jpg`, v.jpg, `${v.w}.jpg`); }
        } else if (file.type === "application/pdf" || file.type === "video/mp4") {
          if (file.size > MAX) throw new Error("peso");
          fd.append("tipo", file.type === "application/pdf" ? "pdf" : "video"); fd.append("file", file, file.name);
        } else throw new Error("formato");
        await api("/media", { metodo: "POST", file: fd });
        avviso(`${file.name}: ${t("salvato")}`);
      } catch (e) { avviso(`${file.name}: ${e.message === "peso" ? "max 5 MB" : e.message === "formato" || e.codice === "tipo_file" ? t("media_limiti") : e.message === "webp" ? "WebP" : t("errore")}`, "errore"); }
    }
    setStato(""); svuotaCacheMedia(); st.ricarica();
  };
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  return h`<${Testata} titolo=${t("nav_media")} sotto=${t("foto_reali")} />
    <div class=${"zona-carica" + (trascina ? " attiva" : "")} onDragOver=${(e) => { e.preventDefault(); setTrascina(true); }} onDragLeave=${() => setTrascina(false)}
      onDrop=${(e) => { e.preventDefault(); setTrascina(false); carica([...e.dataTransfer.files]); }}>
      ${stato ? h`<p><span class="spinner"></span> ${stato}</p>` : h`<p><${Icona} n="scarica" /> ${t("trascina")} <label class="link">${t("scegli_file")}<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4" hidden onChange=${(e) => { carica([...e.target.files]); e.target.value = ""; }} /></label></p>`}
      <div class="opz-carica"><${Scelta} etichetta=${t("categoria_media")} nome="up_cat" valore=${opz.categoria} onInput=${(v) => setOpz((o) => ({ ...o, categoria: v }))} vuota="–" opzioni=${CATEGORIE.map((c) => [c, c])} />
        <${Spunta} etichetta=${t("generata")} nome="up_gen" valore=${opz.generata} onInput=${(v) => setOpz((o) => ({ ...o, generata: v }))} /></div>
      <small class="aiuto">${t("media_limiti")}</small>
    </div>
    <div class="filtri">
      <input type="search" class="cerca" placeholder=${t("cerca")} value=${f.cerca} onInput=${(e) => set("cerca")(e.target.value)} aria-label=${t("cerca")} />
      <${Scelta} etichetta=${t("tipo_media")} nome="f_tipo" valore=${f.tipo} onInput=${set("tipo")} vuota=${t("tutti")} opzioni=${["immagine", "pdf", "video"].map((x) => [x, t("mt_" + x)])} />
      <${Scelta} etichetta=${t("categoria_media")} nome="f_cat" valore=${f.categoria} onInput=${set("categoria")} vuota=${t("tutte")} opzioni=${CATEGORIE.map((c) => [c, c])} />
    </div>
    <${Carica} stato=${st}>${(d) => d.media.length ? h`<div class="griglia-media">${d.media.map((m) => h`<button class="tessera-media" onClick=${() => setModifica(m)}>
        ${m.tipo === "immagine" ? h`<img src=${anteprimaMedia(m)} alt="" loading="lazy" />` : h`<span class="icona-file">${m.tipo === "pdf" ? "PDF" : "MP4"}</span>`}
        <span class="tm-testo"><b>${m.titolo?.[getLingua()] || m.titolo?.it || m.nome_originale || m.nome}</b><small>${m.nome}${m.larghezza ? ` · ${m.larghezza}×${m.altezza}` : ""}${m.generata ? " · " + t("visualizzazione") : ""}</small></span></button>`)}</div>`
      : h`<div class="vuoto">${t("nessun_dato")}</div>`}<//>
    ${modifica ? h`<${ModaleMedia} m=${modifica} onChiudi=${() => setModifica(null)} onFatto=${() => { setModifica(null); svuotaCacheMedia(); st.ricarica(); }} />` : ""}`;
}

function ModaleMedia({ m, onChiudi, onFatto }) {
  const [v, setV] = useState({ titolo: { ...m.titolo }, didascalia: { ...m.didascalia }, categoria: m.categoria || "", generata: m.generata });
  const uso = useDati(`/media/${m.id}/uso`);
  const setL = (k, l) => (x) => setV((o) => ({ ...o, [k]: { ...o[k], [l]: x } }));
  const salva = async () => { try { await api("/media/" + m.id, { metodo: "PATCH", dati: v }); avviso(t("salvato")); onFatto(); } catch (e) { errore(e); } };
  const elimina = async () => { if (await chiedi()) { try { await api("/media/" + m.id, { metodo: "DELETE" }); onFatto(); } catch (e) { e.codice === "in_uso" ? avviso(`${t("media_in_uso")}: ${e.campi?.usato_in || ""}`, "errore") : errore(e); } } };
  const url = m.tipo === "immagine" ? "/m/" + m.varianti[m.varianti.length - 1].jpg : "/m/" + m.varianti[0].file;
  return h`<${Modale} titolo=${m.nome} onChiudi=${onChiudi} largo>
    <div class="media-dettaglio">
      <div>${m.tipo === "immagine" ? h`<img class="media-grande" src=${"/m/" + m.varianti[Math.min(1, m.varianti.length - 1)].webp} alt="" />` : h`<a class="btn" href=${url} target="_blank" rel="noopener">${t("apri")}</a>`}
        <p class="aiuto">${m.nome_originale || ""} · ${(m.byte / 1024).toFixed(0)} KB · ${data(m.creato_il)}</p>
        <div class="riga-azioni" style="justify-content:flex-start"><${Bottone} icona="copia" onClick=${() => copia(m.nome)}>${t("copia_nome")}<//><a class="btn" href=${url} target="_blank" rel="noopener">${t("apri")}</a></div>
        <${Carica} stato=${uso}>${(d) => h`<p class="aiuto">${d.usato_in.length ? `${t("usata_in")}: ${d.usato_in.join(", ")}` : t("non_usata")}</p>`}<//></div>
      <div>${["it", "de", "en"].map((l) => h`<${Campo} etichetta=${`${t("alt_testo")} (${l.toUpperCase()})`} nome=${"m_t_" + l} valore=${v.titolo[l]} onInput=${setL("titolo", l)} />`)}
        ${["it", "de", "en"].map((l) => h`<${Campo} etichetta=${`${t("didascalia")} (${l.toUpperCase()})`} nome=${"m_d_" + l} valore=${v.didascalia[l]} onInput=${setL("didascalia", l)} />`)}
        <${Scelta} etichetta=${t("categoria_media")} nome="m_cat" valore=${v.categoria} onInput=${(x) => setV((o) => ({ ...o, categoria: x }))} vuota="–" opzioni=${CATEGORIE.map((c) => [c, c])} />
        <${Spunta} etichetta=${t("generata")} nome="m_gen" valore=${v.generata} onInput=${(x) => setV((o) => ({ ...o, generata: x }))} /></div>
    </div>
    <div class="riga-azioni"><${Bottone} tipo="pericolo" onClick=${elimina}>${t("elimina")}<//><span class="spazio"></span><${Bottone} onClick=${onChiudi}>${t("annulla")}<//><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}
