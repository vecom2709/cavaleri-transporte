// Geplante Netlify-Funktion: tägliche Datensicherung des Business Centers (03:15 Uhr italienische Zeit ≈ 02:15 UTC)
import { eseguiBackup } from "../server/backup.mjs";

export default async () => {
  try { const r = await eseguiBackup(); console.log("Sicherung", r.chiave, r.byte, "Byte"); }
  catch (e) { console.error("Sicherung fehlgeschlagen:", e); }
};
export const config = { schedule: "15 2 * * *" };
