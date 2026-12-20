// Öffentliche Auslieferung der Medien aus der Bibliothek: /m/<datei> (unveränderliche Dateinamen mit Prüfsumme)
import { leggi } from "../server/archivio.mjs";

const TIPI = { webp: "image/webp", jpg: "image/jpeg", pdf: "application/pdf", mp4: "video/mp4" };
export default async (req) => {
  const f = new URL(req.url).pathname.replace(/^\/m\//, "");
  const m = /^m-[0-9a-f]{8}-(?:\d{2,4}-)?[0-9a-f]{8}\.(webp|jpg|pdf|mp4)$/.exec(f);
  if (!m) return new Response("Non trovato", { status: 404 });
  const buf = await leggi("media/" + f);
  if (!buf) return new Response("Non trovato", { status: 404 });
  return new Response(buf, { headers: { "content-type": TIPI[m[1]], "cache-control": "public, max-age=31536000, immutable", "netlify-cdn-cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
};
export const config = { path: "/m/*" };
