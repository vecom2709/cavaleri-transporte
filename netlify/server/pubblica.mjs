// Veröffentlichung: Netlify-Build-Hook (Produktion bzw. Vorschau-Zweig) oder lokaler Neuaufbau (tools/dev.mjs)
import { q, uno } from "./db.mjs";

export async function avviaPubblicazione(tipo, utenteId, chiavi = [], nota = null) {
  const r = await uno("INSERT INTO pubblicazioni (tipo, utente_id, chiavi, nota) VALUES ($1,$2,$3,$4) RETURNING id", [tipo, utenteId, JSON.stringify(chiavi), nota]);
  const fine = (stato, dettagli) => q("UPDATE pubblicazioni SET stato = $2, dettagli = $3, fine_il = CASE WHEN $2 IN ('completata','errore','non_configurata') THEN now() ELSE fine_il END WHERE id = $1", [r.id, stato, JSON.stringify(dettagli || {})]);
  if (process.env.CAV_BUILD_LOCALE) {
    // lokal: Export + build.py im Hintergrund; Ergebnis wird in pubblicazioni vermerkt
    const { spawn } = await import("node:child_process");
    await fine("avviata", { modo: "locale" });
    const env = { ...process.env, CAV_STATO_EXPORT: tipo === "anteprima" ? "bozza" : "pubblicato", CAV_ANTEPRIMA: tipo === "anteprima" ? "1" : "" };
    const p = spawn(process.execPath, ["tools/pubblica-locale.mjs"], { env, stdio: ["ignore", "pipe", "pipe"] });
    let log = ""; p.stdout.on("data", (d) => (log += d)); p.stderr.on("data", (d) => (log += d));
    p.on("close", (code) => fine(code === 0 ? "completata" : "errore", { modo: "locale", log: log.slice(-3000) }).catch(() => {}));
    return { id: r.id, stato: "avviata", locale: true };
  }
  const hook = tipo === "anteprima" ? process.env.CAV_BUILD_HOOK_ANTEPRIMA : process.env.CAV_BUILD_HOOK;
  if (!hook) { await fine("non_configurata", {}); return { id: r.id, stato: "non_configurata" }; }
  try {
    const res = await fetch(hook + (hook.includes("?") ? "&" : "?") + "trigger_title=" + encodeURIComponent(`Business Center: ${tipo}`), { method: "POST" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    await fine("avviata", { modo: "netlify" });
    return { id: r.id, stato: "avviata" };
  } catch (e) { await fine("errore", { messaggio: String(e.message) }); return { id: r.id, stato: "errore" }; }
}
