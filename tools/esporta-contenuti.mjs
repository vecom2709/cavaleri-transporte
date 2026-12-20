// Vor dem Build: veröffentlichte Inhalte (bzw. Entwürfe für die Vorschau) aus dem Business Center holen.
// Umgebung: CAV_EXPORT_URL (z. B. https://www.cavaleri.it), CAV_EXPORT_TOKEN, optional CAV_CONTENT (Zielordner), CAV_STATO_EXPORT=bozza|pubblicato.
// Ohne CAV_EXPORT_TOKEN bleibt alles beim Stand der Dateien in content/ (z. B. vor der Einrichtung).
// Ist der Schlüssel gesetzt und der Abruf schlägt fehl, bricht der Build ab – die laufende Website bleibt dann unverändert online.
import fs from "node:fs";
import path from "node:path";

const token = process.env.CAV_EXPORT_TOKEN || "";
const ziel = path.resolve(process.env.CAV_CONTENT || "content");
const vorschau = process.env.CAV_STATO_EXPORT === "bozza" || (process.env.CONTEXT === "branch-deploy" && process.env.BRANCH === (process.env.CAV_BRANCH_ANTEPRIMA || "anteprima"));
if (!token) { console.log("Inhalte: Dateien aus content/ (Business Center nicht verbunden)"); process.exit(0); }
// Nur für die Ersteinrichtung: Der erste Build nach dem Setzen von CAV_EXPORT_TOKEN kann den Schlüssel noch nicht nutzen,
// weil die laufende Schnittstelle ihn erst mit diesem Deploy erhält. CAV_EXPORT_PAUSA=1 überspringt den Abruf einmalig.
if (process.env.CAV_EXPORT_PAUSA === "1") { console.log("Inhalte: Abruf einmalig ausgesetzt (Einrichtung) – Dateien aus content/"); process.exit(0); }
const basis = process.env.CAV_EXPORT_URL || process.env.URL;
if (!basis) { console.error("Inhalte: CAV_EXPORT_URL fehlt"); process.exit(1); }
try {
  const r = await fetch(new URL(`/api/v1/interno/esporta?stato=${vorschau ? "bozza" : "pubblicato"}`, basis), { headers: { "x-cav-export": token } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const d = await r.json();
  fs.mkdirSync(ziel, { recursive: true });
  // Stand der Datenbank über den Code-Stand legen: neue Felder aus content/*.json bleiben erhalten (gleiche Regel wie im Business Center)
  const unisci = (base, sopra) => {
    if (sopra === undefined || sopra === null) return base ?? sopra;
    if (typeof sopra !== "object" || Array.isArray(sopra) || !base || typeof base !== "object" || Array.isArray(base)) return sopra;
    const o = { ...base }; for (const [k, v] of Object.entries(sopra)) o[k] = unisci(base[k], v); return o;
  };
  for (const [k, v] of Object.entries(d.contenuti || {})) {
    if (!/^[a-z0-9_-]{2,40}$/.test(k)) continue;
    const f = path.join(ziel, k + ".json");
    let base; try { base = JSON.parse(fs.readFileSync(f, "utf8")); } catch { base = undefined; }
    fs.writeFileSync(f, JSON.stringify(unisci(base, v), null, 1));
  }
  fs.writeFileSync(path.join(ziel, "_media.json"), JSON.stringify(d.media || {}, null, 1));
  console.log(`Inhalte: ${Object.keys(d.contenuti || {}).length} Dateien aus dem Business Center (${vorschau ? "Entwürfe/Vorschau" : "veröffentlicht"}), ${Object.keys(d.media || {}).length} Medien`);
} catch (e) { console.error("Inhalte: Abruf fehlgeschlagen –", e.message); process.exit(1); }
