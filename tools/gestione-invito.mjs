// Erster Zugang zum Business Center (nur solange noch kein Benutzer existiert).
// Aufruf: node tools/gestione-invito.mjs <adresse> <email> [name]
//   lokal:      node tools/gestione-invito.mjs http://localhost:8090 kontakt@vecom-design.it "Vecom Design"
//   Netlify:    CAV_SETUP=<Wert aus den Netlify-Umgebungsvariablen> node tools/gestione-invito.mjs https://… …
// Der Einladungslink wird in eine Datei geschrieben (nicht auf dem Bildschirm ausgegeben).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const DATI = process.env.CAV_DATI_LOCALI || path.join(os.homedir(), ".cavaleri-gestione-locale");
const [base, email, nome = "Vecom Design"] = process.argv.slice(2);
if (!base || !email) { console.error("Aufruf: node tools/gestione-invito.mjs <adresse> <email> [name]"); process.exit(1); }
const token = process.env.CAV_SETUP || (fs.existsSync(path.join(DATI, "setup")) ? fs.readFileSync(path.join(DATI, "setup"), "utf8").trim() : "");
const r = await fetch(new URL("/api/v1/setup", base), { method: "POST", headers: { "content-type": "application/json", "x-cav": "1", origin: new URL(base).origin }, body: JSON.stringify({ token, email, nome }) });
const d = await r.json();
if (!r.ok) { console.error("Nicht möglich:", d.errore || r.status); process.exit(1); }
const ziel = path.join(os.homedir(), "Desktop", `Cavaleri-Einladung-${new URL(base).hostname}.txt`);
const desk = fs.existsSync(path.dirname(ziel)) ? ziel : path.join(os.homedir(), "OneDrive", "Desktop", path.basename(ziel));
fs.writeFileSync(fs.existsSync(path.dirname(desk)) ? desk : path.basename(ziel), `Einladungslink (48 Stunden gültig, nur einmal verwendbar):\n${d.link}\n`);
console.log("Einladungslink gespeichert in:", fs.existsSync(path.dirname(desk)) ? desk : path.basename(ziel));
