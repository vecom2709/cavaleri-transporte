// Datenbankzugriff (Netlify Database / Postgres). Lokal: NETLIFY_DB_URL aus tools/dev.mjs.
import { getDatabase } from "@netlify/database";
import pg from "pg";

// Kalenderdaten (DATE) als Text "JJJJ-MM-TT" liefern – keine Zeitzonen-Verschiebung
pg.types.setTypeParser(1082, (v) => v);

let _db;
export function db() {
  if (!_db) _db = process.env.CAV_DB_URL ? getDatabase({ connectionString: process.env.CAV_DB_URL }) : getDatabase();
  return _db;
}
export async function q(text, params = []) { return (await db().pool.query(text, params)).rows; }
export async function uno(text, params = []) { return (await q(text, params))[0] || null; }
export async function tx(fn) {
  const c = await db().pool.connect();
  try {
    await c.query("BEGIN");
    const r = await fn({ q: async (t, p = []) => (await c.query(t, p)).rows, uno: async (t, p = []) => (await c.query(t, p)).rows[0] || null });
    await c.query("COMMIT"); return r;
  } catch (e) { try { await c.query("ROLLBACK"); } catch {} throw e; }
  finally { c.release(); }
}
