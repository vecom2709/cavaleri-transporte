// Private Dateien: Netlify Blobs; lokal ein Ordner (tools/dev.mjs setzt CAV_ARCHIVIO_LOCALE).
import fs from "node:fs/promises";
import path from "node:path";

async function negozio() {
  if (process.env.CAV_ARCHIVIO_LOCALE) return null;
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: "cavaleri-documenti", consistency: "strong" });
}
/** Liste der Schlüssel unter einem Präfix (für Sicherungen) */
export async function elenco(prefisso) {
  const s = await negozio();
  if (s) return (await s.list({ prefix: prefisso })).blobs.map((b) => b.key);
  try { return (await fs.readdir(percorso(prefisso))).map((f) => prefisso + f); } catch { return []; }
}
const percorso = (k) => path.join(process.env.CAV_ARCHIVIO_LOCALE, k.replace(/[^a-z0-9._/-]/gi, "_"));
export async function salva(chiave, buffer, meta = {}) {
  const s = await negozio();
  if (s) return s.set(chiave, buffer, { metadata: meta });
  await fs.mkdir(path.dirname(percorso(chiave)), { recursive: true }); await fs.writeFile(percorso(chiave), Buffer.from(buffer));
}
export async function leggi(chiave) {
  const s = await negozio();
  if (s) { const b = await s.get(chiave, { type: "arrayBuffer" }); return b ? Buffer.from(b) : null; }
  try { return await fs.readFile(percorso(chiave)); } catch { return null; }
}
export async function elimina(chiave) {
  const s = await negozio(); if (s) return s.delete(chiave);
  await fs.rm(percorso(chiave), { force: true });
}
/** Dateityp über die ersten Bytes, nicht über den Namen. */
export function tipoFile(b) {
  const h = Buffer.from(b.slice(0, 12));
  if (h.slice(0, 4).toString() === "%PDF") return "application/pdf";
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return "image/jpeg";
  if (h.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (h.slice(0, 4).toString() === "RIFF" && h.slice(8, 12).toString() === "WEBP") return "image/webp";
  if (h.slice(4, 8).toString() === "ftyp" && /hei|mif|avi/.test(h.slice(8, 12).toString())) return "image/heic";
  if (h[0] === 0x50 && h[1] === 0x4b && h[2] === 3 && h[3] === 4) return "application/zip"; // docx/xlsx
  if (h.slice(4, 8).toString() === "ftyp" && /isom|mp4|avc1|M4V|iso[2-6]|dash/.test(h.slice(8, 12).toString())) return "video/mp4";
  if (h.slice(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return "application/msword"; // .doc (altes Office-Format)
  return null;
}
