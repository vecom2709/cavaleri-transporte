// Änderungsprotokoll (nur lesen)
import { useState } from "../vendor/preact-htm.js";
import { html as h, useDati, Carica, Scheda, Tabella, Testata, Bottone } from "../ui.js";
import { t, dataOra } from "../i18n.js";

export default function Registro() {
  const [pagina, setPagina] = useState(1), [cerca, setCerca] = useState("");
  const st = useDati(`/registro?pagina=${pagina}${cerca ? "&cerca=" + encodeURIComponent(cerca) : ""}`);
  return h`<${Testata} titolo=${t("nav_registro")} />
    <div class="filtri"><input type="search" class="cerca" placeholder=${t("cerca")} value=${cerca} onInput=${(e) => { setCerca(e.target.value); setPagina(1); }} aria-label=${t("cerca")} /></div>
    <${Scheda}><${Carica} stato=${st}>${(d) => h`<${Tabella} righe=${d.voci} colonne=${[
      { titolo: t("data"), valore: (v) => dataOra(v.il) },
      { titolo: t("utente"), valore: (v) => v.utente || h`<span class="muto">${v.azione.includes("online") ? t("cliente") : "–"}</span>` },
      { titolo: t("azione"), valore: (v) => h`<code>${v.azione}</code>` },
      { titolo: t("oggetto_reg"), valore: (v) => (v.entita ? `${v.entita} ${v.entita_id || ""}` : "–") },
      { titolo: t("dettagli"), valore: (v) => (v.dettagli ? h`<code class="dettagli-json">${JSON.stringify(v.dettagli).slice(0, 160)}</code>` : "") },
      { titolo: t("ip"), valore: (v) => h`<small>${v.ip || ""}</small>` }]} />
      <div class="paginazione"><${Bottone} disabled=${pagina === 1} onClick=${() => setPagina(pagina - 1)}>← ${t("pagina_prec")}<//><span>${pagina}</span><${Bottone} disabled=${d.voci.length < 50} onClick=${() => setPagina(pagina + 1)}>${t("pagina_succ")} →<//></div>`}<//><//>`;
}
