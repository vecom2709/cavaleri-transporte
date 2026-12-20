// Zugriff auf /api/v1 – gleiche Herkunft, Cookie-Sitzung, CSRF-Kopf
export class ErroreApi extends Error { constructor(status, codice, campi) { super(codice); this.status = status; this.codice = codice; this.campi = campi || {}; } }
export async function api(percorso, { metodo = "GET", dati, file } = {}) {
  const opz = { method: metodo, credentials: "same-origin", headers: { "x-cav": "1", accept: "application/json" } };
  if (file) opz.body = file;
  else if (dati !== undefined) { opz.headers["content-type"] = "application/json"; opz.body = JSON.stringify(dati); }
  let r;
  try { r = await fetch("/api/v1" + percorso, opz); } catch { throw new ErroreApi(0, "rete"); }
  const tipo = r.headers.get("content-type") || "";
  const corpo = tipo.includes("application/json") ? await r.json() : null;
  if (!r.ok) {
    const e = new ErroreApi(r.status, corpo?.errore || "server", corpo?.campi);
    if (r.status === 401 && !percorso.startsWith("/auth/")) window.dispatchEvent(new CustomEvent("cav:sessione-scaduta"));
    throw e;
  }
  return corpo;
}
export const scarica = (percorso) => { window.open("/api/v1" + percorso, "_blank", "noopener"); };
