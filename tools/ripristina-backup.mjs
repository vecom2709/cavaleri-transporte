// Wiederherstellung einer Datenbanksicherung (nur Vecom Design, nur nach Rücksprache mit Cavaleri).
// Aufruf: CAV_DB_URL=<Verbindung> node tools/ripristina-backup.mjs <datei.json.gz> --bestaetigt
// Leert die Tabellen des Business Centers und spielt den Stand der Sicherung ein (Transaktion: alles oder nichts).
import fs from "node:fs";
import zlib from "node:zlib";
import { ripristina } from "../netlify/server/backup.mjs";

const [datei, ok] = process.argv.slice(2);
if (!datei || ok !== "--bestaetigt") { console.error("Aufruf: node tools/ripristina-backup.mjs <datei.json.gz> --bestaetigt"); process.exit(1); }
const dati = JSON.parse(zlib.gunzipSync(fs.readFileSync(datei)).toString());
console.log("Sicherung vom", dati.creato_il);
await ripristina(dati);
console.log("Wiederhergestellt:", Object.entries(dati.tabelle).map(([k, v]) => `${k} ${v.length}`).join(", "));
process.exit(0);
