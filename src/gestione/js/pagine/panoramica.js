// Übersicht: Kennzahlen, neueste Anfragen und Angebote, Verlauf
import { html, useDati, Carica, Scheda, Tabella, Stato, Testata, vai } from "../ui.js";
import { t, dataOra, euro, getLingua, LOCALE } from "../i18n.js";
import { Scadenza } from "./flotta.js";

function Grafico({ mesi }) {
  const max = Math.max(1, ...mesi.flatMap((m) => [m.richieste, m.preventivi, m.accettati]));
  const serie = [["richieste", "serie_richieste"], ["preventivi", "serie_preventivi"], ["accettati", "serie_accettati"]];
  const nomeMese = (s) => new Intl.DateTimeFormat(LOCALE(), { month: "short" }).format(new Date(s + "-15"));
  return html`<div class="grafico">
    <div class="legenda">${serie.map(([k, l]) => html`<span><i class=${"s-" + k}></i>${t(l)}</span>`)}</div>
    <div class="barre" role="table" aria-label=${t("andamento")}>
      ${mesi.map((m) => html`<div class="mese" role="row">
        <div class="colonne">${serie.map(([k, l]) => html`<div class=${"col s-" + k} style=${{ height: (m[k] / max) * 100 + "%" }} role="cell" aria-label=${`${t(l)}: ${m[k]}`} title=${`${t(l)}: ${m[k]}`}><span>${m[k] || ""}</span></div>`)}</div>
        <div class="etichetta-mese" role="rowheader">${nomeMese(m.mese)}</div></div>`)}
    </div></div>`;
}

export default function Panoramica({ utente }) {
  const st = useDati("/panoramica");
  const ora = new Date().getHours();
  return html`<${Testata} titolo=${`${t("benvenuto")}, ${utente.nome.split(" ")[0]}`} sotto=${new Intl.DateTimeFormat(LOCALE(), { dateStyle: "full", timeZone: "Europe/Rome" }).format(new Date())} />
  <${Carica} stato=${st}>${(d) => html`
    <div class="kpi-griglia">
      ${[["richieste_nuove", "kpi_richieste_nuove", "#/richieste?stato=nuova", "blu"], ["richieste_aperte", "kpi_richieste_aperte", "#/richieste"], ["preventivi_aperti", "kpi_preventivi_aperti", "#/preventivi"],
         ["da_approvare", "kpi_da_approvare", "#/preventivi?stato=da_approvare", "ambra"], ["accettati_mese", "kpi_accettati_mese", "#/preventivi?stato=accettato", "verde"], ["clienti", "kpi_clienti", "#/clienti"],
         ["veicoli_attivi", "kpi_veicoli", "#/flotta"], ["candidature_nuove", "kpi_candidature", "#/carriere", "blu"]]
        .filter(([k]) => d[k] !== undefined).map(([k, l, h, c]) => html`<a class=${"kpi " + (c || "")} href=${h}><span>${t(l)}</span><b>${d[k]}</b></a>`)}
      ${d.valore_accettato_anno !== undefined ? html`<div class="kpi largo"><span>${t("kpi_valore_anno")}</span><b>${euro(d.valore_accettato_anno)}</b></div>` : ""}
    </div>
    <div class="griglia-2">
      ${d.ultime_richieste ? html`<${Scheda} titolo=${t("ultime_richieste")} azioni=${html`<a class="link" href="#/richieste">${t("tutte")} →</a>`}>
        <${Tabella} righe=${d.ultime_richieste} onRiga=${(r) => vai("/richieste/" + r.id)} colonne=${[
          { titolo: t("rif"), valore: (r) => html`<b>${r.rif}</b><small class="blocco">${t("tipo_" + r.tipo)}</small>` },
          { titolo: t("cliente"), valore: (r) => r.azienda || r.nome },
          { titolo: t("stato"), valore: (r) => html`<${Stato} v=${r.stato} />` },
          { titolo: t("data"), classe: "dx", valore: (r) => dataOra(r.creata_il) }]} /><//>` : ""}
      ${d.ultimi_preventivi ? html`<${Scheda} titolo=${t("ultimi_preventivi")} azioni=${html`<a class="link" href="#/preventivi">${t("tutti")} →</a>`}>
        <${Tabella} righe=${d.ultimi_preventivi} onRiga=${(r) => vai("/preventivi/" + r.id)} colonne=${[
          { titolo: t("numero"), valore: (r) => html`<b>${r.numero}</b>` },
          { titolo: t("cliente"), valore: (r) => r.cliente || "–" },
          { titolo: t("stato"), valore: (r) => html`<${Stato} v=${r.stato} prefisso="pv_" />` },
          { titolo: t("totale"), classe: "dx num", valore: (r) => euro(r.totale) }]} /><//>` : ""}
    </div>
    ${d.scadenze_veicoli || d.scadenze_personale ? html`<${Scheda} titolo=${t("scadenze_30")}>${(() => {
      const voci = [...(d.scadenze_veicoli || []).map((x) => ({ ...x, h: "/flotta/" + x.id })), ...(d.scadenze_personale || []).map((x) => ({ ...x, h: "/personale/" + x.id }))].sort((a, b) => (a.data < b.data ? -1 : 1));
      return voci.length ? html`<${Tabella} righe=${voci} onRiga=${(x) => vai(x.h)} colonne=${[{ titolo: t("scadenze"), valore: (x) => html`<b>${t(x.campo)}</b>` }, { titolo: t("nome"), valore: (x) => x.nome }, { titolo: t("data"), classe: "dx", valore: (x) => html`<${Scadenza} d=${x.data} />` }]} />`
        : html`<div class="vuoto">${t("nessuna_scadenza")}</div>`; })()}<//>` : ""}
    ${d.mesi ? html`<${Scheda} titolo=${t("andamento")}><${Grafico} mesi=${d.mesi} /><//>` : ""}
  `}<//>`;
}
