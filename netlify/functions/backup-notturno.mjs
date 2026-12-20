// Geplante Netlify-Funktion (täglich ≈ 03:15 Uhr italienische Zeit): Datensicherung, Fristen-Erinnerungen, Löschung abgelaufener Bewerbungen
import { eseguiBackup } from "../server/backup.mjs";
import { controllaScadenze, pulisciCandidature } from "../server/scadenze.mjs";

export default async () => {
  try { const r = await eseguiBackup(); console.log("Sicherung", r.chiave, r.byte, "Byte"); } catch (e) { console.error("Sicherung fehlgeschlagen:", e); }
  try { console.log("Fristen", await controllaScadenze()); } catch (e) { console.error("Fristen fehlgeschlagen:", e); }
  try { console.log("Bewerbungen gelöscht:", await pulisciCandidature()); } catch (e) { console.error("Löschung fehlgeschlagen:", e); }
};
export const config = { schedule: "15 2 * * *" };
