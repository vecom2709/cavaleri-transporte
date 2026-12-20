// Cavaleri Business Center – Oberfläche (Preact + htm, ohne Build-Schritt)
import { render, useState, useEffect } from "./vendor/preact-htm.js";
import { api } from "./api.js";
import { t, getLingua, setLingua } from "./i18n.js";
import { html, Avvisi, Campo, Bottone, Icona, avviso, errore, messaggioErrore, copia, Passi, ControlloPassword, regolePassword } from "./ui.js";
import Panoramica from "./pagine/panoramica.js";
import { ElencoRichieste, DettaglioRichiesta } from "./pagine/richieste.js";
import { ElencoClienti, DettaglioCliente } from "./pagine/clienti.js";
import { ElencoPreventivi, EditorPreventivo } from "./pagine/preventivi.js";
import Notifiche from "./pagine/notifiche.js";
import Impostazioni from "./pagine/impostazioni.js";
import Utenti from "./pagine/utenti.js";
import Registro from "./pagine/registro.js";
import Profilo from "./pagine/profilo.js";
import { ElencoFlotta, DettaglioVeicolo } from "./pagine/flotta.js";
import Sedi from "./pagine/sedi.js";
import { ElencoPersonale, DettaglioDipendente } from "./pagine/personale.js";
import { Carriere, DettaglioCandidatura } from "./pagine/carriere.js";
import { ElencoContenuti, EditorContenuto } from "./pagine/contenuti.js";
import Media from "./pagine/media.js";
import Service from "./pagine/service.js";

const percorso = () => (location.hash.replace(/^#/, "") || "/").split("?")[0];
function usePercorso() {
  const [p, setP] = useState(percorso());
  useEffect(() => { const f = () => { setP(percorso()); window.scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return p;
}

// ---------- Anmelde-Bildschirme
function Cornice({ titolo, testo, passo, teil, children }) {
  return html`<main class="accesso">
    <div class="accesso-scheda">
      <div class="marchio"><img src="/gestione/logo.png" alt="Cavaleri S.r.l." width="170" height="62" /><span>${t("app")}</span></div>
      ${passo ? html`<${Passi} attuale=${passo} teil=${teil || 0} />` : ""}
      <h1>${titolo}</h1>${testo ? html`<p class="sotto">${testo}</p>` : ""}
      ${children}
    </div>
    <${SceltaLingua} classe="accesso-lingua" />
    <p class="firma">Cavaleri S.r.l. · Business Center · Vecom Design</p>
  </main>`;
}
function Login({ onFatto }) {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [msg, setMsg] = useState("");
  const invia = async (e) => {
    e.preventDefault(); setMsg("");
    try { const r = await api("/auth/login", { metodo: "POST", dati: { email, password: pw } }); onFatto(r.passo); }
    catch (er) { setMsg(er.codice === "credenziali" ? { it: "E-mail o password non corrette.", de: "E-Mail oder Passwort falsch.", en: "Incorrect email or password." }[getLingua()]
      : er.codice === "account_bloccato" || er.codice === "troppi_tentativi" ? { it: "Troppi tentativi. Riprovi tra 15 minuti.", de: "Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.", en: "Too many attempts. Try again in 15 minutes." }[getLingua()]
      : messaggioErrore(er)); }
  };
  return html`<${Cornice} titolo=${t("login_titolo")} testo=${t("login_testo")}>
    <form onSubmit=${invia} class="modulo">
      <${Campo} etichetta=${t("email")} nome="email" tipo="email" valore=${email} onInput=${setEmail} autocomplete="username" richiesto />
      <${Campo} etichetta=${t("password")} nome="password" tipo="password" valore=${pw} onInput=${setPw} autocomplete="current-password" richiesto />
      ${msg ? html`<p class="msg-errore" role="alert">${msg}</p>` : ""}
      <${Bottone} tipo="primario largo" type="submit">${t("accedi")}<//>
    </form><//>`;
}
function Totp({ onFatto, onIndietro }) {
  const [c, setC] = useState(""), [msg, setMsg] = useState("");
  const invia = async (e) => { e.preventDefault(); setMsg(""); try { await api("/auth/totp", { metodo: "POST", dati: { codice: c.trim() } }); onFatto(); } catch (er) { setMsg(er.codice === "codice" ? "✕ " + t("non_valido") : messaggioErrore(er)); setC(""); } };
  return html`<${Cornice} titolo=${t("totp_titolo")} testo=${t("totp_testo")}>
    <form onSubmit=${invia} class="modulo">
      <${Campo} etichetta=${t("codice")} nome="codice" valore=${c} onInput=${setC} inputmode="numeric" autocomplete="one-time-code" maxlength="11" class="codice" richiesto />
      ${msg ? html`<p class="msg-errore" role="alert">${msg}</p>` : ""}
      <${Bottone} tipo="primario largo" type="submit">${t("conferma")}<//>
      <button type="button" class="link" onClick=${onIndietro}>${t("indietro")}</button>
    </form><//>`;
}
function CodiciRiserva({ codici, onFatto, onCopia }) {
  return html`<div class="riserva"><p>${t("riserva_testo")}</p><ol class="codici">${codici.map((c) => html`<li><code>${c}</code></li>`)}</ol>
    <div class="riga-azioni"><${Bottone} icona="copia" onClick=${() => { copia(codici.join("\n")); onCopia?.(); }}>${t("copia")}<//><${Bottone} tipo="primario" onClick=${onFatto}>${t("riserva_salvati")}<//></div></div>`;
}
function ConfiguraTotp({ onFatto }) {
  const [d, setD] = useState(null), [c, setC] = useState(""), [codici, setCodici] = useState(null), [msg, setMsg] = useState(""), [pronto, setPronto] = useState(false), [copiati, setCopiati] = useState(false);
  useEffect(() => { api("/auth/totp/configura").then(setD).catch((e) => setMsg(messaggioErrore(e))); }, []);
  const invia = async (e) => { e.preventDefault(); setMsg(""); try { setCodici((await api("/auth/totp/conferma", { metodo: "POST", dati: { codice: c.trim() } })).codici); } catch (er) { setMsg(er.codice === "codice" ? "✕ " + t("non_valido") : messaggioErrore(er)); } };
  if (pronto) return html`<${Cornice} titolo=${t("accesso_pronto_titolo")} passo=${4}>
    <div class="pronto"><div class="segno" aria-hidden="true">✓</div><p class="sotto">${t("accesso_pronto_testo")}</p>
      <${Bottone} tipo="primario largo" onClick=${onFatto}>${t("vai_al_centro")}<//></div><//>`;
  if (codici) return html`<${Cornice} titolo=${t("riserva_titolo")} passo=${3} teil=${copiati ? 0.5 : 0}><${CodiciRiserva} codici=${codici} onFatto=${() => setPronto(true)} onCopia=${() => setCopiati(true)} /><//>`;
  return html`<${Cornice} titolo=${t("totp_config_titolo")} testo=${t("totp_config_testo")} passo=${2} teil=${(d ? 0.2 : 0) + Math.min(6, c.replace(/\D/g, "").length) / 6 * 0.7}>
    ${d ? html`<div class="qr" dangerouslySetInnerHTML=${{ __html: d.svg }}></div>
      <details class="manuale"><summary>${t("totp_manuale")}</summary><code class="segreto">${d.segreto.replace(/(.{4})/g, "$1 ").trim()}</code></details>` : html`<div class="vuoto">${msg || t("caricamento")}</div>`}
    <form onSubmit=${invia} class="modulo">
      <${Campo} etichetta=${t("codice")} nome="codice" valore=${c} onInput=${setC} inputmode="numeric" autocomplete="one-time-code" maxlength="6" class="codice" richiesto />
      ${msg && d ? html`<p class="msg-errore" role="alert">${msg}</p>` : ""}
      <${Bottone} tipo="primario largo" type="submit">${t("conferma")}<//>
    </form><//>`;
}
function Invito({ token, onFatto }) {
  const [valido, setValido] = useState(null), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [msg, setMsg] = useState("");
  useEffect(() => { api("/auth/invito/verifica", { metodo: "POST", dati: { token } }).then((r) => setValido(r)).catch(() => setValido(false)); }, [token]);
  const invia = async (e) => {
    e.preventDefault(); setMsg("");
    if (pw !== pw2) return setMsg(t("pw_diverse"));
    if (!regolePassword(pw, pw2, valido.email || "").valida) return setMsg(t("pw_regole"));
    try { const r = await api("/auth/invito/accetta", { metodo: "POST", dati: { token, password: pw } }); history.replaceState(null, "", "/gestione/#/"); dispatchEvent(new HashChangeEvent("hashchange")); onFatto(r.passo); }
    catch (er) { setMsg(er.codice === "password_debole" ? t("pw_regole") : messaggioErrore(er)); }
  };
  if (valido === null) return html`<${Cornice} titolo=${t("invito_titolo")}><div class="vuoto">${t("caricamento")}</div><//>`;
  if (!valido) return html`<${Cornice} titolo=${t("invito_titolo")}><p class="msg-errore">${t("invito_non_valido")}</p><//>`;
  return html`<${Cornice} titolo=${t("invito_titolo")} testo=${t("invito_testo")} passo=${1} teil=${(() => { const r = regolePassword(pw, pw2, valido.email || "").regole; return r.filter((x) => x.ok).length / r.length * 0.9; })()}>
    <form onSubmit=${invia} class="modulo">
      ${valido.email ? html`<p class="email-invito">${valido.email}</p>` : ""}
      <input type="email" value=${valido.email || ""} autocomplete="username" hidden readonly />
      <${Campo} etichetta=${t("nuova_password")} nome="pw" tipo="password" valore=${pw} onInput=${setPw} autocomplete="new-password" richiesto />
      <${Campo} etichetta=${t("pw_ripeti")} nome="pw2" tipo="password" valore=${pw2} onInput=${setPw2} autocomplete="new-password" richiesto />
      <${ControlloPassword} pw=${pw} pw2=${pw2} email=${valido.email || ""} />
      ${msg ? html`<p class="msg-errore" role="alert">${msg}</p>` : ""}
      <${Bottone} tipo="primario largo" type="submit" disabled=${!regolePassword(pw, pw2, valido.email || "").valida}>${t("attiva_accesso")}<//>
    </form><//>`;
}

// ---------- Rahmen nach der Anmeldung
function SceltaLingua({ classe = "", onCambia }) {
  return html`<div class=${"lingue " + classe} role="group" aria-label=${t("lingua")}>${["it", "de", "en"].map((l) => html`<button type="button" class=${l === getLingua() ? "attiva" : ""} aria-pressed=${l === getLingua()}
    onClick=${() => { setLingua(l); onCambia ? onCambia(l) : location.reload(); }}>${l.toUpperCase()}</button>`)}</div>`;
}
const VOCI = [
  { gruppo: "gruppo_lavoro" },
  { h: "/", k: "nav_panoramica", i: "casa", perm: "panoramica" },
  { h: "/richieste", k: "nav_richieste", i: "posta", perm: "richieste.vedi" },
  { h: "/clienti", k: "nav_clienti", i: "persone", perm: "clienti.vedi" },
  { h: "/preventivi", k: "nav_preventivi", i: "doc", perm: "preventivi.vedi" },
  { h: "/notifiche", k: "nav_notifiche", i: "campana" },
  { gruppo: "gruppo_operativo" },
  { h: "/flotta", k: "nav_flotta", i: "camion", perm: "flotta.vedi" },
  { h: "/sedi", k: "nav_sedi", i: "magazzino", perm: "sedi.vedi" },
  { h: "/personale", k: "nav_personale", i: "persone", perm: "personale.vedi" },
  { h: "/carriere", k: "nav_carriere", i: "valigia", perm: "carriere.gestisci" },
  { gruppo: "gruppo_sito" },
  { h: "/contenuti", k: "nav_contenuti", i: "doc", perm: "contenuti.modifica" },
  { h: "/media", k: "nav_media", i: "immagine", perm: "media.gestisci" },
  { gruppo: "gruppo_amministrazione" },
  { h: "/utenti", k: "nav_utenti", i: "chiave", perm: "utenti.gestisci" },
  { h: "/impostazioni", k: "nav_impostazioni", i: "ingranaggio", perm: "impostazioni.modifica" },
  { h: "/registro", k: "nav_registro", i: "lista", perm: "registro.vedi" },
  { h: "/service", k: "nav_service", i: "cuffie" },
];
const puo = (u, p) => !p || u.permessi.includes("*") || u.permessi.includes(p);

function Rahmen({ utente, nonLette, onEsci, onAggiornaUtente, children, p }) {
  const [aperto, setAperto] = useState(false);
  useEffect(() => setAperto(false), [p]);
  // Gruppenüberschrift nur zeigen, wenn darunter mindestens ein erlaubter Eintrag steht
  const voci = [];
  for (const v of VOCI) { if (v.gruppo) voci.push(v); else if (puo(utente, v.perm)) voci.push(v); }
  for (let i = voci.length - 1; i >= 0; i--) if (voci[i].gruppo && (!voci[i + 1] || voci[i + 1].gruppo)) voci.splice(i, 1);
  const attivo = (h) => (h === "/" ? p === "/" : p === h || p.startsWith(h + "/"));
  const cambiaLingua = async (l) => { try { await api("/auth/profilo", { metodo: "PATCH", dati: { lingua: l } }); } catch {} location.reload(); };
  return html`<div class=${"guscio" + (aperto ? " menu-aperto" : "")}>
    <a class="salta" href="#contenuto" onClick=${(e) => { e.preventDefault(); document.getElementById("contenuto")?.focus(); }}>Skip</a>
    <aside class="barra" aria-label="Menu">
      <div class="barra-marchio"><img src="/gestione/logo.png" alt="Cavaleri S.r.l." width="132" height="48" /><span>${t("app")}</span></div>
      <nav>${voci.map((v) => v.gruppo ? html`<div class="gruppo">${t(v.gruppo)}</div>`
        : html`<a href=${"#" + v.h} class=${attivo(v.h) ? "attivo" : ""} aria-current=${attivo(v.h) ? "page" : null}><${Icona} n=${v.i} /><span>${t(v.k)}</span>
            ${v.h === "/notifiche" && nonLette ? html`<b class="conta">${nonLette > 99 ? "99+" : nonLette}</b>` : ""}</a>`)}</nav>
      <div class="barra-piede">
        <a href="/" target="_blank" rel="noopener"><${Icona} n="sito" /><span>${t("nav_sito")}</span></a>
      </div>
    </aside>
    <div class="principale">
      <header class="testa">
        <button class="btn icona-sola menu-btn" onClick=${() => setAperto(!aperto)} aria-label="Menu" aria-expanded=${aperto}><${Icona} n="menu" /></button>
        <div class="spazio"></div>
        <${SceltaLingua} onCambia=${cambiaLingua} />
        <a class="campanella" href="#/notifiche" aria-label=${t("nav_notifiche")}><${Icona} n="campana" />${nonLette ? html`<b class="punto"></b>` : ""}</a>
        <a class="profilo-btn" href="#/profilo"><span class="avatar" aria-hidden="true">${(utente.nome || "?").split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>
          <span class="chi"><b>${utente.nome}</b><small>${utente.ruolo_nome?.[getLingua()] || utente.ruolo_nome?.it || utente.ruolo}</small></span></a>
        <button class="btn icona-sola" onClick=${onEsci} title=${t("esci")} aria-label=${t("esci")}><${Icona} n="esci" /></button>
      </header>
      <main id="contenuto" tabindex="-1" class="contenuto">${children}</main>
    </div>
    <div class="velo-menu" onClick=${() => setAperto(false)}></div>
  </div>`;
}

function Pagina({ p, utente, onAggiornaUtente, onNotifiche }) {
  let m;
  const nega = (perm) => !puo(utente, perm) && html`<div class="vuoto errore">${t("permesso_negato")}</div>`;
  if (p === "/") return nega("panoramica") || html`<${Panoramica} utente=${utente} />`;
  if (p === "/richieste") return nega("richieste.vedi") || html`<${ElencoRichieste} utente=${utente} />`;
  if ((m = p.match(/^\/richieste\/(\d+)$/))) return nega("richieste.vedi") || html`<${DettaglioRichiesta} id=${m[1]} utente=${utente} />`;
  if (p === "/clienti") return nega("clienti.vedi") || html`<${ElencoClienti} utente=${utente} />`;
  if ((m = p.match(/^\/clienti\/(\d+)$/))) return nega("clienti.vedi") || html`<${DettaglioCliente} id=${m[1]} utente=${utente} />`;
  if (p === "/preventivi") return nega("preventivi.vedi") || html`<${ElencoPreventivi} utente=${utente} />`;
  if ((m = p.match(/^\/preventivi\/(\d+)$/))) return nega("preventivi.vedi") || html`<${EditorPreventivo} id=${m[1]} utente=${utente} />`;
  if (p === "/notifiche") return html`<${Notifiche} onCambia=${onNotifiche} />`;
  if (p === "/flotta") return nega("flotta.vedi") || html`<${ElencoFlotta} utente=${utente} />`;
  if ((m = p.match(/^\/flotta\/(\d+)$/))) return nega("flotta.vedi") || html`<${DettaglioVeicolo} id=${m[1]} utente=${utente} />`;
  if (p === "/sedi") return nega("sedi.vedi") || html`<${Sedi} utente=${utente} />`;
  if (p === "/personale") return nega("personale.vedi") || html`<${ElencoPersonale} utente=${utente} />`;
  if ((m = p.match(/^\/personale\/(\d+)$/))) return nega("personale.vedi") || html`<${DettaglioDipendente} id=${m[1]} utente=${utente} />`;
  if (p === "/carriere") return nega("carriere.gestisci") || html`<${Carriere} />`;
  if ((m = p.match(/^\/carriere\/candidature\/(\d+)$/))) return nega("carriere.gestisci") || html`<${DettaglioCandidatura} id=${m[1]} />`;
  if (p === "/utenti") return nega("utenti.gestisci") || html`<${Utenti} utente=${utente} />`;
  if (p === "/impostazioni") return nega("impostazioni.modifica") || html`<${Impostazioni} />`;
  if (p === "/registro") return nega("registro.vedi") || html`<${Registro} />`;
  if (p === "/contenuti") return nega("contenuti.modifica") || html`<${ElencoContenuti} />`;
  if ((m = p.match(/^\/contenuti\/([a-z0-9_-]+)$/))) return nega("contenuti.modifica") || html`<${EditorContenuto} chiave=${m[1]} key=${m[1]} />`;
  if (p === "/media") return nega("media.gestisci") || html`<${Media} />`;
  if (p === "/service") return html`<${Service} utente=${utente} />`;
  if (p === "/profilo") return html`<${Profilo} utente=${utente} onAggiorna=${onAggiornaUtente} />`;
  return html`<div class="vuoto">404</div>`;
}

function App() {
  const p = usePercorso();
  const [stato, setStato] = useState({ fase: "carica" });
  const controlla = async () => {
    try {
      const r = await api("/auth/io");
      if (r.autenticato) { if (r.utente.lingua && r.utente.lingua !== getLingua()) setLingua(r.utente.lingua); setStato({ fase: "dentro", utente: r.utente, nonLette: r.notifiche || 0 }); }
      else setStato({ fase: r.passo || "login" });
    } catch (e) { setStato({ fase: "login" }); if (e.status === 0) errore(e); }
  };
  useEffect(() => { if (!p.startsWith("/invito/")) controlla(); else setStato({ fase: "invito" }); }, []);
  useEffect(() => { const f = () => { avviso(t("sessione_scaduta"), "errore"); setStato({ fase: "login" }); }; addEventListener("cav:sessione-scaduta", f); return () => removeEventListener("cav:sessione-scaduta", f); }, []);
  // Benachrichtigungen alle 60 Sekunden abfragen
  useEffect(() => {
    if (stato.fase !== "dentro") return;
    const id = setInterval(async () => { try { const r = await api("/auth/io"); if (r.autenticato) setStato((s) => ({ ...s, nonLette: r.notifiche || 0 })); } catch {} }, 60000);
    return () => clearInterval(id);
  }, [stato.fase]);
  const dopo = (passo) => (passo === "totp" ? setStato({ fase: "totp" }) : passo === "configura_totp" ? setStato({ fase: "configura_totp" }) : controlla());
  const esci = async () => { try { await api("/auth/logout", { metodo: "POST" }); } catch {} setStato({ fase: "login" }); location.hash = "/"; };

  let corpo;
  if (stato.fase === "carica") corpo = html`<div class="vuoto pieno"><span class="spinner"></span></div>`;
  else if (stato.fase === "invito" && p.startsWith("/invito/")) corpo = html`<${Invito} token=${p.slice(8)} onFatto=${dopo} />`;
  else if (stato.fase === "totp") corpo = html`<${Totp} onFatto=${controlla} onIndietro=${esci} />`;
  else if (stato.fase === "configura_totp") corpo = html`<${ConfiguraTotp} onFatto=${controlla} />`;
  else if (stato.fase === "dentro") corpo = html`<${Rahmen} utente=${stato.utente} nonLette=${stato.nonLette} onEsci=${esci} p=${p}>
      <${Pagina} p=${p} utente=${stato.utente} onAggiornaUtente=${controlla} onNotifiche=${(n) => setStato((s) => ({ ...s, nonLette: n }))} /><//>`;
  else corpo = html`<${Login} onFatto=${dopo} />`;
  return html`${corpo}<${Avvisi} />`;
}

render(html`<${App} />`, document.getElementById("app"));
