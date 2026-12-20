// Lokale Veröffentlichung/Vorschau (von tools/dev.mjs ausgelöst): Inhalte exportieren und die Website neu bauen.
// Produktion lokal → dist/ ; Vorschau → dist-anteprima/ (auf Port +1). Die Dateien in content/ bleiben unverändert.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const anteprima = process.env.CAV_ANTEPRIMA === "1";
const tmp = path.join(process.env.CAV_DATI_LOCALI || path.join(os.homedir(), ".cavaleri-gestione-locale"), anteprima ? "contenuti-anteprima" : "contenuti-pubblicati");
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
for (const f of fs.readdirSync("content")) if (f.endsWith(".json")) fs.copyFileSync(path.join("content", f), path.join(tmp, f));
const env = { ...process.env, CAV_CONTENT: tmp, CAV_DIST: anteprima ? "dist-anteprima" : "dist" };
let r = spawnSync(process.execPath, ["tools/esporta-contenuti.mjs"], { env, stdio: "inherit" });
if (r.status !== 0) process.exit(r.status || 1);
const py = process.platform === "win32" ? "python" : "python3";
r = spawnSync(py, ["tools/build.py"], { env, stdio: "inherit" });
process.exit(r.status || 0);
