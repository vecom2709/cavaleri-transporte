// Ende-zu-Ende-Test der Schnittstelle gegen eine frische lokale Datenbank. Aufruf: node tests/api.test.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import { NetlifyDB } from "@netlify/database-dev";

const DIR = path.resolve("_test_dati"); fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
const db = new NetlifyDB({ directory: path.join(DIR, "db"), logger: () => {} });
process.env.CAV_DB_URL = await db.start();
await db.applyMigrations(path.resolve("netlify/database/migrations"));
Object.assign(process.env, { CAV_CHIAVE: crypto.randomBytes(32).toString("base64url"), CAV_SETUP: crypto.randomBytes(24).toString("base64url"), FORM_SECRET: "x".repeat(32),
  CAV_ARCHIVIO_LOCALE: path.join(DIR, "archivio"), CAV_POSTA_LOCALE: path.join(DIR, "posta") });
const api = (await import("../netlify/functions/api.mjs")).default;
const prev = (await import("../netlify/functions/preventivo.mjs")).default;
const { codiceTotp } = await import("../netlify/server/sicurezza.mjs");

const ORIGINE = "http://localhost:8090";
function client() {
  let cookie = "";
  return async (metodo, via, dati, opz = {}) => {
    const h = { origin: ORIGINE, ...(opz.senzaCsrf ? {} : { "x-cav": "1" }), ...(cookie ? { cookie } : {}) };
    let body; if (dati instanceof FormData) body = dati; else if (dati !== undefined) { h["content-type"] = "application/json"; body = JSON.stringify(dati); }
    const r = await api(new Request(ORIGINE + "/api/v1" + via, { method: metodo, headers: h, body }), { ip: opz.ip || "127.0.0.1" });
    const sc = r.headers.get("set-cookie"); if (sc) { const m = /cav_s=([^;]*)/.exec(sc); cookie = m && m[1] ? `cav_s=${m[1]}` : ""; }
    const ct = r.headers.get("content-type") || "";
    return { status: r.status, d: ct.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()), ct };
  };
}
let passati = 0; const ok = (nome) => { passati++; console.log("  ✓", nome); };
const PW = "Gestione-Trasporti-2026!";

// 1 Erstzugang
const anon = client();
assert.equal((await anon("POST", "/setup", { token: "falsch".padEnd(32, "x"), email: "a@b.it" })).status, 404); ok("Setup mit falschem Wert abgelehnt");
const setup = await anon("POST", "/setup", { token: process.env.CAV_SETUP, email: "kontakt@vecom-design.it", nome: "Vecom Design" });
assert.equal(setup.status, 200); const invito = setup.d.link.split("/invito/")[1]; ok("Setup erzeugt Einladung");
assert.equal((await anon("POST", "/setup", { token: process.env.CAV_SETUP, email: "x@y.it" })).status, 409); ok("Setup nur einmal möglich");
assert.equal((await anon("GET", "/panoramica")).status, 401); ok("Ohne Anmeldung kein Zugriff");
assert.equal((await anon("POST", "/auth/login", { email: "a@b.it", password: "x" }, { senzaCsrf: true })).status, 403); ok("Ohne CSRF-Kopf abgelehnt");

// 2 Einladung annehmen, 2FA einrichten
const va = client();
assert.equal((await va("POST", "/auth/invito/verifica", { token: invito })).status, 200);
assert.equal((await va("POST", "/auth/invito/accetta", { token: invito, password: "kurz" })).status, 422); ok("Schwaches Passwort abgelehnt");
assert.equal((await va("POST", "/auth/invito/accetta", { token: invito, password: PW })).status, 200); ok("Einladung angenommen");
assert.equal((await va("GET", "/panoramica")).status, 401); ok("Vor 2FA kein Zugriff auf Daten");
const conf = await va("GET", "/auth/totp/configura"); assert.equal(conf.status, 200); assert.match(conf.d.svg, /<svg/);
const segreto = conf.d.segreto;
assert.equal((await va("POST", "/auth/totp/conferma", { codice: "000000" })).status, 401);
const cc = await va("POST", "/auth/totp/conferma", { codice: codiceTotp(segreto) }); assert.equal(cc.status, 200); assert.equal(cc.d.codici.length, 8); ok("2FA eingerichtet, Ersatzcodes erhalten");
const io = await va("GET", "/auth/io"); assert.equal(io.d.utente.email, "kontakt@vecom-design.it"); assert.ok(io.d.utente.permessi.includes("*")); ok("Sitzung vollständig");
assert.equal((await va("POST", "/auth/invito/accetta", { token: invito, password: PW })).status, 404); ok("Einladung nur einmal verwendbar");

// 3 Neue Anmeldung mit 2FA, Sperre nach Fehlversuchen
const v = client();
const l1 = await v("POST", "/auth/login", { email: "kontakt@vecom-design.it", password: PW }); assert.equal(l1.d.passo, "totp");
assert.equal((await v("GET", "/clienti")).status, 401);
assert.equal((await v("POST", "/auth/totp", { codice: codiceTotp(segreto) })).status, 401); ok("Bereits verwendeter 2FA-Code abgelehnt");
const codice = codiceTotp(segreto, Date.now() + 30000); // nächstes Zeitfenster (innerhalb der Toleranz)
assert.equal((await v("POST", "/auth/totp", { codice })).status, 200); ok("Anmeldung mit Passwort + 2FA");
const x = client();
for (let i = 0; i < 5; i++) { const rr = await x("POST", "/auth/login", { email: "kontakt@vecom-design.it", password: "Falsch-Falsch-123!" }, { ip: "10.0.0.9" }); if (rr.status !== 401) console.log("Versuch", i, rr.status, rr.d); }
assert.equal((await x("POST", "/auth/login", { email: "kontakt@vecom-design.it", password: PW }, { ip: "10.0.0.9" })).status, 429); ok("Konto nach 5 Fehlversuchen gesperrt");
await (await import("../netlify/server/db.mjs")).q("UPDATE utenti SET bloccato_fino = NULL, tentativi_falliti = 0");

// 4 Einstellungen, Benutzer mit eingeschränkter Rolle
assert.equal((await v("PUT", "/impostazioni/azienda", { rea: "CL-00000", pec: "" })).status, 200);
const ruoli = (await v("GET", "/ruoli")).d.ruoli; const redazione = ruoli.find((r) => r.chiave === "redazione");
const nu = await v("POST", "/utenti", { email: "redazione@example.it", nome: "Test Redazione", ruolo_id: redazione.id }); assert.equal(nu.status, 200); ok("Benutzer eingeladen");
const r2 = client(); await r2("POST", "/auth/invito/accetta", { token: nu.d.link.split("/invito/")[1], password: PW + "x" });
const c2 = await r2("GET", "/auth/totp/configura"); await r2("POST", "/auth/totp/conferma", { codice: codiceTotp(c2.d.segreto) });
assert.equal((await r2("GET", "/clienti")).status, 403); assert.equal((await r2("GET", "/preventivi")).status, 403); ok("Rolle ohne Recht: Kunden/Angebote gesperrt (403)");

// 5 Öffentliche Anfrage → Datenbank → Kunde → Angebot
const tok = await (await prev(new Request(ORIGINE + "/api/preventivo"), {})).json();
await new Promise((r) => setTimeout(r, 3100));
const fd = new FormData();
for (const [k, val] of Object.entries({ token: tok.token, tipo_richiesta: "trasporto", cliente: "azienda", ragione_sociale: "Test Logistica Srl", referente: "Mario Prova", telefono: "+39 333 0000000",
  email: "mario@test-logistica.it", partenza: "Caltanissetta", destinazione: "Milano", merce: "Pallet bevande", sede: "caltanissetta", privacy: "1", lingua: "it" })) fd.append(k, val);
fd.append("allegati", new File([Buffer.from("%PDF-1.4\n%test\n")], "bolla.pdf", { type: "application/pdf" }));
const pr = await prev(new Request(ORIGINE + "/api/preventivo", { method: "POST", body: fd, headers: { accept: "application/json" } }), { ip: "10.1.1.1" });
const prd = await pr.json(); assert.equal(pr.status, 200, JSON.stringify(prd)); ok("Öffentliche Anfrage angenommen (" + prd.rif + ")");
const ric = (await v("GET", "/richieste")).d.richieste; assert.equal(ric.length, 1); assert.equal(ric[0].rif, prd.rif); ok("Anfrage im Anfragezentrum");
const det = (await v("GET", "/richieste/" + ric[0].id)).d; assert.equal(det.documenti.length, 1); ok("Anhang privat abgelegt");
const doc = await v("GET", "/documenti/" + det.documenti[0].id); assert.equal(doc.status, 200); assert.equal(doc.d.subarray(0, 4).toString(), "%PDF"); ok("Anhang mit Recht abrufbar");
assert.equal((await anon("GET", "/documenti/" + det.documenti[0].id)).status, 401); ok("Anhang ohne Anmeldung gesperrt");
assert.equal((await v("POST", `/richieste/${ric[0].id}/cliente`)).status, 200);
const kd = (await v("GET", "/richieste/" + ric[0].id)).d; assert.ok(kd.cliente?.id); ok("Kunde aus Anfrage angelegt");
const np = await v("POST", `/richieste/${ric[0].id}/preventivo`); assert.equal(np.status, 200); const pid = np.d.preventivo_id;
let p = (await v("GET", "/preventivi/" + pid)).d.preventivo; assert.match(p.numero, /^CAV-\d{4}-0001$/); ok("Angebot " + p.numero + " aus Anfrage");
assert.equal((await v("PATCH", "/preventivi/" + pid, { righe: [{ descrizione: "Trasporto completo CL → MI", quantita: 1, unita: "viaggio", prezzo: 1450 }, { descrizione: "Sponda idraulica", quantita: 2, prezzo: 35, sconto_perc: 10 }],
  maggiorazioni: [{ descrizione: "Supplemento traghetto", tipo: "importo", valore: 120 }], sconto_perc: 5, iva_perc: 22 })).status, 200);
p = (await v("GET", "/preventivi/" + pid)).d; assert.equal(Number(p.preventivo.totale), p.calcolo.totale);
// (1450 + 63) = 1513 → −5% = 1437.35 → +120 = 1557.35 → IVA 342.62 → 1899.97
assert.equal(p.calcolo.totale, 1899.97); ok("Summen serverseitig richtig (1.899,97 €)");
assert.equal((await v("POST", `/preventivi/${pid}/invia`, { a: "mario@test-logistica.it" })).status, 422); ok("Versand vor Freigabe gesperrt");
const pdf0 = await v("GET", `/preventivi/${pid}/pdf`); assert.equal(pdf0.d.subarray(0, 4).toString(), "%PDF"); fs.writeFileSync(path.join(DIR, "bozza.pdf"), pdf0.d); ok("PDF (Entwurf) erzeugt");
assert.equal((await v("POST", `/preventivi/${pid}/stato`, { azione: "richiedi_approvazione" })).status, 200);
assert.equal((await v("POST", `/preventivi/${pid}/stato`, { azione: "approva" })).status, 200); ok("Angebot freigegeben");
const inv = await v("POST", `/preventivi/${pid}/invia`, { a: "mario@test-logistica.it", messaggio: "In allegato il preventivo." }); assert.ok(inv.d.locale); ok("E-Mail mit PDF erstellt (lokal als Datei)");
fs.writeFileSync(path.join(DIR, "approvato.pdf"), (await v("GET", `/preventivi/${pid}/pdf`)).d);
const wa = await v("POST", `/preventivi/${pid}/whatsapp`, { numero: "+39 333 0000000" }); assert.match(wa.d.url, /^https:\/\/wa\.me\/393330000000\?text=/); ok("WhatsApp-Link");
p = (await v("GET", "/preventivi/" + pid)).d.preventivo; assert.equal(p.stato, "inviato"); const t = p.link_pubblico.split("t=")[1];
const pub = await anon("GET", "/pubblico/preventivo?t=" + t); assert.equal(pub.status, 200); assert.equal(pub.d.totale, 1899.97); assert.equal(pub.d.note_interne, undefined); ok("Öffentliche Ansicht ohne interne Notizen");
assert.equal((await anon("GET", "/pubblico/preventivo?t=falsch-falsch-falsch-falsch")).status, 404);
assert.equal((await anon("POST", "/pubblico/preventivo/risposta", { t, azione: "accetta", nome: "Mario Prova" })).status, 422);
assert.equal((await anon("POST", "/pubblico/preventivo/risposta", { t, azione: "accetta", nome: "Mario Prova", conferma: true })).status, 200); ok("Digitale Annahme durch den Kunden");
assert.equal((await anon("POST", "/pubblico/preventivo/risposta", { t, azione: "rifiuta", nome: "X" })).status, 409); ok("Annahme nur einmal möglich");
const not = (await v("GET", "/notifiche")).d; assert.ok(not.notifiche.some((n) => n.tipo === "risposta")); ok("Benachrichtigung über Annahme");
const dup = await v("POST", `/preventivi/${pid}/duplica`); assert.match((await v("GET", "/preventivi/" + dup.d.id)).d.preventivo.numero, /-0002$/); ok("Angebot dupliziert (fortlaufende Nummer)");

// 5b Allgemeine Kontaktanfrage (ohne Telefon) landet im Anfragezentrum
const tok2 = await (await prev(new Request(ORIGINE + "/api/preventivo"), {})).json();
await new Promise((r) => setTimeout(r, 3100));
const fk = new FormData();
for (const [k, val] of Object.entries({ token: tok2.token, tipo_richiesta: "contatto", referente: "Anna Test", email: "anna@example.it", note: "Informazioni sulla nuova sede di Catania", sede: "catania", privacy: "1", lingua: "de" })) fk.append(k, val);
const kr = await prev(new Request(ORIGINE + "/api/preventivo", { method: "POST", body: fk, headers: { accept: "application/json" } }), { ip: "10.1.1.2" });
assert.equal(kr.status, 200); assert.ok((await v("GET", "/richieste?tipo=contatto")).d.richieste.some((r) => r.nome === "Anna Test")); ok("Kontaktformular → Anfragezentrum (Typ Kontakt)");

// 6 Kunden-Export, Protokoll, Übersicht
const csv = await v("GET", "/clienti/esporta"); assert.ok(csv.d.toString().includes("Test Logistica Srl")); ok("Kunden-Export (CSV)");
const reg = (await v("GET", "/registro")).d; assert.ok(reg.voci.length > 10); ok("Änderungsprotokoll schreibt mit (" + reg.voci.length + " Einträge)");
const pan = (await v("GET", "/panoramica")).d; assert.ok(pan); ok("Übersicht lädt");
assert.equal((await v("POST", "/auth/logout")).status, 200); assert.equal((await v("GET", "/clienti")).status, 401); ok("Abmelden beendet die Sitzung");

// 8 Etappe 2: Fuhrpark, Standorte, Personal, Karriere
const v2 = client(); await v2("POST", "/auth/login", { email: "kontakt@vecom-design.it", password: PW });
await (await import("../netlify/server/db.mjs")).q("UPDATE utenti SET totp_ultimo = NULL"); // im Test: neues Zeitfenster simulieren
assert.equal((await v2("POST", "/auth/totp", { codice: codiceTotp(segreto) })).status, 200);
assert.equal((await v2("GET", "/veicoli")).status, 200);
assert.equal((await v2("POST", "/veicoli", { categoria: "trattore" })).status, 422); ok("Fahrzeug ohne Angaben abgelehnt");
const ve = await v2("POST", "/veicoli", { categoria: "trattore", marca: "Scania", modello: "R 450", targa: "ab123cd", anno: 2021, euro: "Euro 6", sede: "caltanissetta" }); assert.equal(ve.status, 200);
const vid = ve.d.id;
const oggi = new Date(); const tra = (g) => new Date(oggi.getTime() + g * 864e5).toISOString().slice(0, 10);
assert.equal((await v2("PATCH", "/veicoli/" + vid, { scad_revisione: tra(7), scad_assicurazione: tra(90) })).status, 200);
assert.equal((await v2("POST", `/veicoli/${vid}/manutenzioni`, { data: tra(-3), tipo: "manutenzione", km: 152000, officina: "Officina Test", costo: "480,50", prossima: tra(120) })).status, 200);
const vd = (await v2("GET", "/veicoli/" + vid)).d; assert.equal(vd.veicolo.targa, "AB123CD"); assert.equal(vd.veicolo.km, 152000); assert.equal(vd.manutenzioni.length, 1); ok("Fahrzeug mit Fristen und Wartung");
assert.equal((await anon("GET", "/pubblico/flotta")).d.veicoli.length, 0); ok("Fahrzeug nicht öffentlich ohne Freigabe");
assert.equal((await v2("PATCH", "/veicoli/" + vid, { pubblico: true })).status, 422);
const foto = new FormData(); foto.append("ambito", "veicolo"); foto.append("ambito_id", String(vid));
foto.append("file", new File([Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==", "base64")], "scania.jpg", { type: "image/jpeg" }));
const fid = (await v2("POST", "/documenti", foto)).d.id;
assert.equal((await v2("PATCH", "/veicoli/" + vid, { pubblico: true, pubblico_titolo: { it: "Trattore stradale Scania", de: "Scania Sattelzugmaschine" }, foto_id: fid })).status, 200);
const pf = (await anon("GET", "/pubblico/flotta")).d.veicoli; assert.equal(pf.length, 1); assert.equal(pf[0].targa, undefined); assert.ok(pf[0].foto);
assert.equal((await anon("GET", pf[0].foto.replace("/api/v1", ""))).status, 200); ok("Öffentlich nur Freigegebenes, ohne Kennzeichen");
const sedi = (await v2("GET", "/sedi")).d.sedi; const ct = sedi.find((x) => x.chiave === "catania"); assert.ok(ct && !ct.pubblico_contatti);
assert.ok(!(await anon("GET", "/pubblico/sedi")).d.sedi.some((x) => x.chiave === "catania"));
assert.equal((await v2("PATCH", "/sedi/" + ct.id, { telefono: "+39 095 0000000", orari: { it: "Lun–Ven 8–17" }, pubblico_contatti: true })).status, 200);
assert.ok((await anon("GET", "/pubblico/sedi")).d.sedi.some((x) => x.chiave === "catania" && x.telefono)); ok("Standortangaben erst nach Freigabe öffentlich");
const di = await v2("POST", "/dipendenti", { nome: "Salvatore", cognome: "Prova", reparto: "autisti", sede: "catania", patenti: "CE, CQC", scad_cqc: tra(14) }); assert.equal(di.status, 200);
assert.equal((await r2("GET", "/dipendenti")).status, 403); assert.equal((await r2("GET", "/veicoli")).status, 403); ok("Personal und Flotte für fremde Rollen gesperrt");
const { controllaScadenze } = await import("../netlify/server/scadenze.mjs");
const sc1 = await controllaScadenze(); assert.equal(sc1.inviate, 2); assert.equal((await controllaScadenze()).inviate, 0); ok("Fristen-Erinnerungen (Revision 7 Tage, CQC 14 Tage), je Stufe nur einmal");
const pan2 = (await v2("GET", "/panoramica")).d; assert.ok(pan2.scadenze_veicoli.length >= 1 && pan2.scadenze_personale.length === 1); ok("Übersicht zeigt anstehende Fristen");
// Karriere
assert.equal((await v2("POST", "/posizioni", { titolo: { it: "Autista patente CE" }, attiva: true })).status, 422);
const po = await v2("POST", "/posizioni", { titolo: { it: "Autista patente CE", de: "Berufskraftfahrer (CE)" }, descrizione: { it: "Trasporti in Sicilia e Italia." }, sede: "caltanissetta", tipo_contratto: "tempo_indeterminato", attiva: true });
assert.equal(po.status, 200);
const nonAttiva = await v2("POST", "/posizioni", { titolo: { it: "Bozza interna" } });
const pp = (await anon("GET", "/pubblico/posizioni")).d.posizioni; assert.equal(pp.length, 1); assert.equal(pp[0].titolo.de, "Berufskraftfahrer (CE)"); ok("Nur aktive Stellen öffentlich");
const tok3 = await (await prev(new Request(ORIGINE + "/api/preventivo"), {})).json();
await new Promise((r) => setTimeout(r, 3100));
const cand = (campi, file) => { const f = new FormData(); for (const [k, x] of Object.entries(campi)) f.append(k, x); if (file) f.append("cv", file); return f; };
const pdfCv = new File([Buffer.from("%PDF-1.4\n%cv\n")], "CV Salvo.pdf", { type: "application/pdf" });
assert.equal((await anon("POST", "/pubblico/candidatura", cand({ token: tok3.token, nome: "Salvo", email: "salvo@example.it", privacy: "1" }))).status, 422); ok("Bewerbung ohne Lebenslauf abgelehnt");
assert.equal((await anon("POST", "/pubblico/candidatura", cand({ token: tok3.token, nome: "Salvo", email: "salvo@example.it", privacy: "1" }, new File([Buffer.from("MZ....")], "virus.exe")))).status, 422); ok("Falscher Dateityp abgelehnt");
const ca = await anon("POST", "/pubblico/candidatura", cand({ token: tok3.token, nome: "Salvo Candidato", email: "salvo@example.it", telefono: "+39 333 1111111", messaggio: "Esperienza 10 anni", posizione_id: String(po.d.id), privacy: "1", lingua: "it" }, pdfCv));
assert.equal(ca.status, 200, JSON.stringify(ca.d)); ok("Bewerbung mit Lebenslauf eingegangen");
const cl = (await v2("GET", "/candidature")).d.candidature; assert.equal(cl.length, 1);
const cdet = (await v2("GET", "/candidature/" + cl[0].id)).d; assert.equal(cdet.documenti.length, 1);
assert.equal((await v2("GET", "/documenti/" + cdet.documenti[0].id)).status, 200); assert.equal((await r2("GET", "/documenti/" + cdet.documenti[0].id)).status, 403); ok("Lebenslauf nur für Karriere-Berechtigte");
assert.equal((await v2("PATCH", "/candidature/" + cl[0].id, { stato: "colloquio", valutazione: 4 })).status, 200);
const { pulisciCandidature } = await import("../netlify/server/scadenze.mjs");
const { q: q2 } = await import("../netlify/server/db.mjs");
await q2("UPDATE candidature SET conserva_fino = current_date - 1");
assert.equal(await pulisciCandidature(), 1); assert.equal((await v2("GET", "/candidature")).d.candidature.length, 0);
assert.equal((await q2("SELECT count(*)::int AS n FROM documenti WHERE ambito = 'candidatura'"))[0].n, 0); ok("Bewerbung nach Aufbewahrungsfrist samt Lebenslauf gelöscht (DSGVO)");

// 9 Etappe 3: Website-Inhalte, Medien, Service Center
const ci = await v2("GET", "/contenuti"); assert.equal(ci.status, 200); assert.ok(ci.d.contenuti.length >= 13); ok("Inhalte aus der Website übernommen (" + ci.d.contenuti.length + " Dateien)");
const home = (await v2("GET", "/contenuti/home")).d; assert.equal(home.versione, 1); assert.ok(home.dati.it.hero);
const nuovoHome = JSON.parse(JSON.stringify(home.dati)); nuovoHome.it.hero.titolo = "Titolo di prova Business Center";
assert.equal((await v2("PUT", "/contenuti/home", { dati: { it: { x: "<script>alert(1)</script>" } } })).status, 422); ok("Skript in Inhalten abgelehnt");
assert.equal((await v2("PUT", "/contenuti/home", { dati: { fr: {} } })).status, 422);
assert.equal((await v2("PUT", "/contenuti/home", { dati: nuovoHome })).status, 200);
assert.equal((await r2("GET", "/contenuti/home")).status, 200); ok("Entwurf gespeichert; Rolle Redaktion darf Inhalte bearbeiten");
process.env.CAV_EXPORT_TOKEN = "e".repeat(32);
assert.equal((await anon("GET", "/interno/esporta")).status, 404);
const exp0 = await api(new Request(ORIGINE + "/api/v1/interno/esporta", { headers: { "x-cav-export": "e".repeat(32) } }), {}); const e0 = await exp0.json();
assert.notEqual(e0.contenuti.home.it.hero.titolo, "Titolo di prova Business Center"); ok("Export ohne Schlüssel gesperrt; veröffentlicht ≠ Entwurf");
const expB = await (await api(new Request(ORIGINE + "/api/v1/interno/esporta?stato=bozza", { headers: { "x-cav-export": "e".repeat(32) } }), {})).json();
assert.equal(expB.contenuti.home.it.hero.titolo, "Titolo di prova Business Center"); ok("Vorschau-Export enthält den Entwurf");
const pubC = await v2("POST", "/contenuti/pubblica", { nota: "Test" }); assert.equal(pubC.status, 200); assert.deepEqual(pubC.d.chiavi, ["home"]); assert.equal(pubC.d.stato, "non_configurata");
const home2 = (await v2("GET", "/contenuti/home")).d; assert.equal(home2.versione, 2); assert.equal(home2.ha_bozza, false); ok("Veröffentlicht (Version 2, Build-Hook noch nicht eingerichtet)");
assert.equal((await v2("POST", "/contenuti/pubblica", {})).status, 422);
assert.equal((await v2("POST", "/contenuti/home/ripristina", { versione: 1 })).status, 200);
assert.notEqual((await v2("GET", "/contenuti/home")).d.dati.it.hero.titolo, "Titolo di prova Business Center"); ok("Version 1 in den Entwurf zurückgeholt");
await v2("POST", "/contenuti/home/scarta");
// Medien
const WEBP = Buffer.from("UklGRjgAAABXRUJQVlA4ICwAAADQAQCdASoEAAMAAUAmJaACdLoB+AADsAD+98Rf/ziWOp3d2f/xZyMR2XgAAA==", "base64");
const JPG = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==", "base64");
const mf = new FormData(); mf.append("tipo", "immagine"); mf.append("larghezza", "4"); mf.append("altezza", "3"); mf.append("titolo_it", "Foto prova"); mf.append("categoria", "flotta");
mf.append("file_480_webp", new File([WEBP], "a.webp")); mf.append("file_480_jpg", new File([JPG], "a.jpg"));
const mu = await v2("POST", "/media", mf); assert.equal(mu.status, 200, JSON.stringify(mu.d)); const mnome = mu.d.nome;
const mfBad = new FormData(); mfBad.append("tipo", "immagine"); mfBad.append("file_480_webp", new File([JPG], "a.webp")); mfBad.append("file_480_jpg", new File([JPG], "a.jpg"));
assert.equal((await v2("POST", "/media", mfBad)).status, 415); ok("Bild hochgeladen; falsches Format abgelehnt");
const ml = (await v2("GET", "/media")).d.media; const mm = ml.find((x) => x.nome === mnome); assert.ok(mm.varianti[0].webp);
const mediaFn = (await import("../netlify/functions/media.mjs")).default;
const mres = await mediaFn(new Request(ORIGINE + "/m/" + mm.varianti[0].webp)); assert.equal(mres.status, 200); assert.equal(mres.headers.get("content-type"), "image/webp");
assert.equal((await mediaFn(new Request(ORIGINE + "/m/../../etc/passwd"))).status, 404); ok("Öffentliche Auslieferung /m/ mit sicheren Namen");
const conImg = JSON.parse(JSON.stringify(home.dati)); conImg.it.hero.immagine = mnome;
await v2("PUT", "/contenuti/home", { dati: conImg });
assert.equal((await v2("DELETE", "/media/" + mm.id)).status, 409); ok("Verwendetes Bild kann nicht gelöscht werden");
const exp2 = await (await api(new Request(ORIGINE + "/api/v1/interno/esporta?stato=bozza", { headers: { "x-cav-export": "e".repeat(32) } }), {})).json();
assert.ok(exp2.media[mnome] && exp2.media[mnome].urls["480.webp"].startsWith("/m/")); ok("Export liefert Medien-Liste für den Build");
await v2("POST", "/contenuti/home/scarta");
assert.equal((await v2("DELETE", "/media/" + mm.id)).status, 200); ok("Unbenutztes Bild gelöscht");
// Service Center
const sst = await v2("GET", "/service/stato"); assert.equal(sst.status, 200); assert.ok(sst.d.conteggi.contenuti >= 13);
assert.equal((await r2("GET", "/service/stato")).status, 403); ok("Systemzustand nur für Vecom Design");
const sup = await r2("POST", "/supporto", { oggetto: "Domanda", testo: "Come si pubblica?", priorita: "normale" }); assert.equal(sup.status, 200);
assert.equal((await r2("GET", "/supporto")).d.richieste.length, 1); assert.equal((await v2("GET", "/supporto")).d.richieste.length, 1);
assert.equal((await v2("PATCH", "/supporto/" + sup.d.id, { stato: "risolta", risposta: "Con il pulsante Pubblica." })).status, 200);
assert.equal((await r2("PATCH", "/supporto/" + sup.d.id, { stato: "chiusa" })).status, 403); ok("Supportanfrage an Vecom Design mit Antwort");
const { q: q3 } = await import("../netlify/server/db.mjs"); await q3("INSERT INTO errori (metodo, percorso, messaggio) VALUES ('GET','/x','prova')");
assert.equal((await v2("GET", "/service/errori")).d.errori.length >= 1, true); ok("Fehlerprotokoll");

// 7 Datensicherung und Wiederherstellung
const { eseguiBackup } = await import("../netlify/server/backup.mjs");
const bk = await eseguiBackup(); assert.ok(bk.byte > 500); ok(`Sicherung erstellt (${bk.righe.preventivi} Angebote, ${bk.righe.clienti} Kunden)`);
const { q: qq } = await import("../netlify/server/db.mjs");
await qq("DELETE FROM comunicazioni"); await qq("UPDATE clienti SET ragione_sociale = 'KAPUTT'");
const { ripristina } = await import("../netlify/server/backup.mjs");
const zlib = await import("node:zlib");
await ripristina(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(DIR, "archivio", bk.chiave))).toString()));
assert.ok((await qq("SELECT count(*)::int AS n FROM comunicazioni"))[0].n > 0);
assert.equal((await qq("SELECT ragione_sociale FROM clienti ORDER BY id LIMIT 1"))[0].ragione_sociale, "Test Logistica Srl"); ok("Wiederherstellung aus der Sicherung");
const nuovo = await qq("INSERT INTO clienti (nome) VALUES ('Nach Wiederherstellung') RETURNING id"); assert.ok(nuovo[0].id > 1); ok("Zähler nach Wiederherstellung korrekt");

console.log(`\n${passati} Prüfungen bestanden.`);
await db.stop(); process.exit(0);
