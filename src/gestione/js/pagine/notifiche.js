// Benachrichtigungen des angemeldeten Benutzers
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Testata, Bottone, errore } from "../ui.js";
import { t, dataOra } from "../i18n.js";

export default function Notifiche({ onCambia }) {
  const st = useDati("/notifiche");
  const leggi = async (dati) => { try { await api("/notifiche/lette", { metodo: "POST", dati }); await st.ricarica(); const r = await api("/auth/io"); onCambia(r.notifiche || 0); } catch (e) { errore(e); } };
  return h`<${Testata} titolo=${t("nav_notifiche")} azioni=${h`<${Bottone} onClick=${() => leggi({ tutte: true })}>${t("segna_tutte_lette")}<//>`} />
    <${Scheda}><${Carica} stato=${st}>${(d) => d.notifiche.length ? h`<ul class="notifiche">${d.notifiche.map((n) => h`<li class=${n.letta_il ? "letta" : "nuova"}>
      <a href=${n.link || "#/notifiche"} onClick=${() => !n.letta_il && leggi({ ids: [n.id] })}><b>${n.titolo}</b>${n.testo ? h`<span>${n.testo}</span>` : ""}<small>${dataOra(n.creata_il)}</small></a></li>`)}</ul>`
      : h`<div class="vuoto">${t("nessuna_notifica")}</div>`}<//><//>`;
}
