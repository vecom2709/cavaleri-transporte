// Einstellungen: Firmendaten, Angebote, Postfach (SMTP), Benachrichtigungen
import { useState, useEffect } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, useDati, Carica, Scheda, Testata, Bottone, Campo, Spunta, avviso, errore } from "../ui.js";
import { t } from "../i18n.js";

function Sezione({ chiave, titolo, iniziale, nota, children }) {
  const [v, setV] = useState(iniziale || {});
  useEffect(() => setV(iniziale || {}), [iniziale]);
  const set = (k) => (x) => setV((o) => ({ ...o, [k]: x }));
  const salva = async () => { try { await api("/impostazioni/" + chiave, { metodo: "PUT", dati: v }); avviso(t("salvato")); } catch (e) { errore(e); } };
  return h`<${Scheda} titolo=${titolo}>${nota ? h`<p class="aiuto">${nota}</p>` : ""}${children(v, set)}<div class="riga-azioni"><${Bottone} tipo="primario" onClick=${salva}>${t("salva")}<//></div><//>`;
}
const F = (v, set, k, l, x = {}) => h`<${Campo} etichetta=${t(l || k)} nome=${"i_" + k} valore=${v[k]} onInput=${set(k)} ...${x} />`;

export default function Impostazioni() {
  const st = useDati("/impostazioni");
  const [prova, setProva] = useState("");
  return h`<${Testata} titolo=${t("nav_impostazioni")} />
  <${Carica} stato=${st}>${(d) => h`<div class="impostazioni">
    <${Sezione} chiave="azienda" titolo=${t("imp_azienda")} iniziale=${d.azienda} nota=${t("imp_azienda_nota")}>${(v, set) => h`<div class="griglia-campi">
      ${F(v, set, "ragione_sociale")}${F(v, set, "piva")}${F(v, set, "via", "indirizzo")}${F(v, set, "zona", "zona")}${F(v, set, "cap")}${F(v, set, "citta")}${F(v, set, "provincia")}
      ${F(v, set, "telefono")}${F(v, set, "email", null, { tipo: "email" })}${F(v, set, "pec")}${F(v, set, "rea")}${F(v, set, "capitale")}${F(v, set, "sito")}${F(v, set, "whatsapp")}</div>`}<//>
    <${Sezione} chiave="preventivi" titolo=${t("imp_preventivi")} iniziale=${{ ...d.preventivi, iva_note_testo: (d.preventivi?.iva_note || []).join("\n") }}>${(v, set) => h`<div class="griglia-campi">
      ${F(v, set, "prefisso")}${F(v, set, "iva_perc", "aliquota_iva", { inputmode: "decimal" })}${F(v, set, "validita_giorni", "validita", { inputmode: "numeric" })}</div>
      <${Campo} etichetta=${t("pagamento")} nome="i_pag" tipo="textarea" rows="2" valore=${v.pagamento} onInput=${set("pagamento")} />
      <${Campo} etichetta=${t("note_iva_elenco")} nome="i_ivan" tipo="textarea" rows="3" valore=${v.iva_note_testo} onInput=${(x) => { set("iva_note_testo")(x); set("iva_note")(x.split("\n").map((y) => y.trim()).filter(Boolean)); }} />
      <${Campo} etichetta=${t("note_standard")} nome="i_nst" tipo="textarea" rows="3" valore=${v.note_standard} onInput=${set("note_standard")} />`}<//>
    <${Sezione} chiave="smtp" titolo=${t("imp_posta")} iniziale=${d.smtp}>${(v, set) => h`<div class="griglia-campi">
      ${F(v, set, "host", "smtp_host", { placeholder: "smtp.…" })}${F(v, set, "porta", "smtp_porta", { inputmode: "numeric", placeholder: "465" })}${F(v, set, "utente", "smtp_utente", { autocomplete: "off" })}
      ${F(v, set, "password", "smtp_password", { tipo: "password", autocomplete: "new-password", aiuto: d.smtp?.password_impostata ? t("smtp_pw_impostata") : "" })}
      ${F(v, set, "mittente", null, { tipo: "email" })}${F(v, set, "nome_mittente")}</div>
      <div class="prova-smtp"><input type="email" placeholder=${t("destinatario")} value=${prova} onInput=${(e) => setProva(e.target.value)} aria-label=${t("destinatario")} />
        <${Bottone} icona="invia" onClick=${async () => { try { const r = await api("/impostazioni/smtp/prova", { metodo: "POST", dati: { a: prova } }); avviso(r.inviato ? t("email_inviata") : r.locale ? t("email_locale") : r.motivo === "smtp_mancante" ? t("smtp_mancante") : `${t("errore")} ${r.motivo || ""}`, r.inviato || r.locale ? "ok" : "errore"); } catch (e) { errore(e); } }}>${t("prova_invio")}<//></div>`}<//>
    <${Sezione} chiave="notifiche" titolo=${t("imp_notifiche")} iniziale=${d.notifiche || { conferma_cliente: true }}>${(v, set) => h`<div class="griglia-campi">
      ${F(v, set, "email_sede_caltanissetta", "email_sede_cl", { tipo: "email" })}${F(v, set, "email_sede_catania", "email_sede_ct", { tipo: "email" })}</div>
      <${Spunta} etichetta=${t("conferma_cliente")} nome="i_conf" valore=${v.conferma_cliente !== false} onInput=${set("conferma_cliente")} />`}<//>
    <${Sezione} chiave="carriere" titolo=${t("imp_carriere")} iniziale=${d.carriere || { conservazione_mesi: 12 }} nota=${t("nota_carriere")}>${(v, set) => h`<div class="griglia-campi">
      ${F(v, set, "conservazione_mesi", null, { inputmode: "numeric" })}${F(v, set, "email_notifica", "email_notifica_cand", { tipo: "email" })}</div>`}<//>
  </div>`}<//>`;
}
