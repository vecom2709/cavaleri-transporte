// Eigenes Profil: Passwort, Ersatzcodes, Abmelden auf allen Geräten
import { useState } from "../vendor/preact-htm.js";
import { api } from "../api.js";
import { html as h, Scheda, Testata, Bottone, Campo, avviso, errore, copia, chiedi, ControlloPassword, regolePassword } from "../ui.js";
import { t, getLingua } from "../i18n.js";

export default function Profilo({ utente }) {
  const [pw, setPw] = useState({ attuale: "", nuova: "", ripeti: "" }), [codice, setCodice] = useState(""), [codici, setCodici] = useState(null);
  const cambia = async () => {
    if (pw.nuova !== pw.ripeti) return avviso(t("pw_diverse"), "errore");
    try { await api("/auth/password", { metodo: "POST", dati: { attuale: pw.attuale, nuova: pw.nuova } }); avviso(t("salvato")); setPw({ attuale: "", nuova: "", ripeti: "" }); }
    catch (e) { avviso(e.codice === "password_debole" ? t("pw_regole") : e.codice === "credenziali" ? `${t("password_attuale")}: ${t("non_valido")}` : t("errore"), "errore"); }
  };
  return h`<${Testata} titolo=${t("nav_profilo")} sotto=${`${utente.nome} · ${utente.email} · ${utente.ruolo_nome?.[getLingua()] || utente.ruolo}`} />
  <div class="griglia-2">
    <${Scheda} titolo=${t("cambia_password")}>
      <form onSubmit=${(e) => { e.preventDefault(); cambia(); }}>
        <input type="email" value=${utente.email} autocomplete="username" hidden readonly />
        <${Campo} etichetta=${t("password_attuale")} nome="pa" tipo="password" autocomplete="current-password" valore=${pw.attuale} onInput=${(v) => setPw((o) => ({ ...o, attuale: v }))} richiesto />
        <${Campo} etichetta=${t("nuova_password")} nome="pn" tipo="password" autocomplete="new-password" valore=${pw.nuova} onInput=${(v) => setPw((o) => ({ ...o, nuova: v }))} richiesto />
        <${Campo} etichetta=${t("pw_ripeti")} nome="pr" tipo="password" autocomplete="new-password" valore=${pw.ripeti} onInput=${(v) => setPw((o) => ({ ...o, ripeti: v }))} richiesto />
        ${pw.nuova ? h`<${ControlloPassword} pw=${pw.nuova} pw2=${pw.ripeti} email=${utente.email} />` : ""}
        <div class="riga-azioni"><${Bottone} tipo="primario" type="submit" disabled=${!pw.attuale || !regolePassword(pw.nuova, pw.ripeti, utente.email).valida}>${t("salva")}<//></div>
      </form>
    <//>
    <${Scheda} titolo=${t("riserva_titolo")}>
      ${codici ? h`<p>${t("riserva_testo")}</p><ol class="codici">${codici.map((c) => h`<li><code>${c}</code></li>`)}</ol><div class="riga-azioni"><${Bottone} icona="copia" onClick=${() => copia(codici.join("\n"))}>${t("copia")}<//></div>`
        : h`<${Campo} etichetta=${t("codice_app")} nome="rc" inputmode="numeric" maxlength="6" valore=${codice} onInput=${setCodice} />
          <div class="riga-azioni"><${Bottone} onClick=${async () => { try { setCodici((await api("/auth/riserva", { metodo: "POST", dati: { codice } })).codici); } catch (e) { avviso(e.codice === "codice" ? `${t("codice")}: ${t("non_valido")}` : t("errore"), "errore"); } }} disabled=${codice.length !== 6}>${t("rigenera_codici")}<//></div>`}
    <//>
    <${Scheda} titolo=${t("esci_ovunque")}>
      <${Bottone} tipo="pericolo" onClick=${async () => { if (await chiedi()) { try { await api("/auth/esci-ovunque", { metodo: "POST" }); location.reload(); } catch (e) { errore(e); } } }}>${t("esci_ovunque")}<//>
    <//>
  </div>`;
}
