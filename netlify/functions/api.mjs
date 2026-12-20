// Cavaleri Business Center – Schnittstelle /api/v1/*
// Zugriffsarten je Route: "pubblico" (ohne Anmeldung), "sessione_parziale" (angemeldet, Zwei-Faktor noch offen),
// "" (angemeldet + Zwei-Faktor) oder ein Recht wie "preventivi.approva" (zusätzlich geprüft).
import { json, Errore, controllaOrigine, corpo } from "../server/http.mjs";
import { sessione, richiedi } from "../server/accesso.mjs";
import auth from "../server/rotte/auth.mjs";
import amministrazione, { rotteSetup } from "../server/rotte/amministrazione.mjs";
import crm from "../server/rotte/crm.mjs";
import preventivi from "../server/rotte/preventivi.mjs";
import operativo from "../server/rotte/operativo.mjs";
import carriere from "../server/rotte/carriere.mjs";
import contenuti from "../server/rotte/contenuti.mjs";
import service from "../server/rotte/service.mjs";
import { q } from "../server/db.mjs";

const ROTTE = [...auth, ...amministrazione, ...rotteSetup, ...crm, ...preventivi, ...operativo, ...carriere, ...contenuti, ...service].map(([metodo, schema, fn, accesso]) => {
  const nomi = []; const re = new RegExp("^" + schema.replace(/:(\w+)/g, (_, n) => { nomi.push(n); return "([^/]+)"; }) + "$");
  return { metodo, re, nomi, fn, accesso };
});

// Vorschau-Deploys (Zweig „anteprima“) laufen auf einer Kopie der Datenbank. Dort ist nur Lesen der öffentlichen
// Angaben erlaubt – sonst würden Anmeldungen, Anfragen oder Änderungen in der Kopie landen und verloren gehen.
const VORSCHAU = ["branch-deploy", "deploy-preview"];

export default async (req, ctx) => {
  const url = new URL(req.url);
  const via = url.pathname.replace(/^\/api\/v1/, "") || "/";
  if (VORSCHAU.includes(ctx?.deploy?.context || process.env.CONTEXT || "") && !(req.method === "GET" && via.startsWith("/pubblico/")))
    return json({ ok: false, errore: "solo_produzione" }, 403);
  try {
    let trovata = null, p = {}, metodoOk = false;
    for (const r of ROTTE) {
      const m = r.re.exec(via); if (!m) continue;
      metodoOk = true; if (r.metodo !== req.method) continue;
      trovata = r; r.nomi.forEach((n, i) => (p[n] = decodeURIComponent(m[i + 1]))); break;
    }
    if (!trovata) throw new Errore(metodoOk ? 405 : 404, metodoOk ? "metodo" : "non_trovato");
    controllaOrigine(req);
    const arg = { req, ctx, url, p, b: ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) ? await corpo(req) : {} };
    if (trovata.accesso === "sessione_parziale") { arg.sp = await sessione(req); if (!arg.sp) throw new Errore(401, "non_autenticato"); arg.s = arg.sp.mfa_ok ? arg.sp : null; }
    else if (trovata.accesso !== "pubblico") arg.s = await richiedi(req, trovata.accesso || null);
    const r = await trovata.fn(arg);
    if (r instanceof Response) return r;
    if (r && r.dati !== undefined && r.headers) return json(r.dati, 200, r.headers);
    return json(r ?? { ok: true });
  } catch (e) {
    if (e instanceof Errore) return json({ ok: false, errore: e.codice, campi: e.campi }, e.status);
    console.error("Business Center:", req.method, via, e);
    q("INSERT INTO errori (metodo, percorso, messaggio, dettagli) VALUES ($1,$2,$3,$4)", [req.method, via.slice(0, 200), String(e?.message || e).slice(0, 500), String(e?.stack || "").slice(0, 3000)]).catch(() => {});
    return json({ ok: false, errore: "server" }, 500);
  }
};
export const config = { path: "/api/v1/*" };
