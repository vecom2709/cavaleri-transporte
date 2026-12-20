// Kryptografie ohne Fremdpakete: Passwörter (scrypt), Tokens, AES-256-GCM, TOTP (RFC 6238).
import crypto from "node:crypto";

const N = 2 ** 15, R = 8, P = 1, LEN = 32;
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw.normalize("NFKC"), salt, LEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64url")}$${h.toString("base64url")}`;
}
export function verificaPassword(pw, stored) {
  if (!stored || !stored.startsWith("scrypt$")) return false;
  const [, n, r, p, s, h] = stored.split("$");
  const atteso = Buffer.from(h, "base64url");
  const calc = crypto.scryptSync(pw.normalize("NFKC"), Buffer.from(s, "base64url"), atteso.length, { N: +n, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
  return crypto.timingSafeEqual(calc, atteso);
}
/** Mindestens 12 Zeichen, nicht nur eine Zeichenart, nicht trivial. */
export function passwordValida(pw, email = "") {
  if (typeof pw !== "string" || pw.length < 12 || pw.length > 200) return false;
  const classi = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  if (classi < 3 && pw.length < 16) return false;
  const basso = pw.toLowerCase();
  if (["password", "cavaleri", "123456", "qwerty", "admin"].some((w) => basso.includes(w))) return false;
  const local = email.split("@")[0].toLowerCase();
  if (local.length >= 4 && basso.includes(local)) return false;
  return true;
}
export const token = (n = 32) => crypto.randomBytes(n).toString("base64url");
export const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

function chiave() {
  const k = process.env.CAV_CHIAVE;
  if (!k) throw new Error("CAV_CHIAVE fehlt");
  return crypto.createHash("sha256").update(k).digest();
}
export function cifra(testo) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", chiave(), iv);
  const out = Buffer.concat([c.update(String(testo), "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${out.toString("base64url")}`;
}
export function decifra(s) {
  if (!s) return "";
  const [, iv, tag, data] = s.split(".");
  const d = crypto.createDecipheriv("aes-256-gcm", chiave(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
}

// ---- TOTP
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function base32(buf) {
  let bits = 0, val = 0, out = "";
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function unbase32(s) {
  let bits = 0, val = 0; const out = [];
  for (const ch of s.replace(/=+$/, "").toUpperCase()) { const i = B32.indexOf(ch); if (i < 0) continue; val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
export const nuovoSegretoTotp = () => base32(crypto.randomBytes(20));
export function codiceTotp(segreto, t = Date.now(), passo = 30) {
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / passo)));
  const h = crypto.createHmac("sha1", unbase32(segreto)).update(ctr).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, "0");
}
/** Liefert das Zeitfenster des passenden Codes (für den Schutz vor Wiederverwendung) oder 0. */
export function verificaTotp(segreto, codice, finestra = 1, ultimo = 0) {
  const c = String(codice || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(c)) return 0;
  const ora = Math.floor(Date.now() / 30000);
  for (let w = -finestra; w <= finestra; w++) {
    const passo = ora + w;
    if (passo <= Number(ultimo || 0)) continue;
    if (crypto.timingSafeEqual(Buffer.from(codiceTotp(segreto, passo * 30000)), Buffer.from(c))) return passo;
  }
  return 0;
}
export function codiciRiserva(n = 8) {
  return Array.from({ length: n }, () => { const s = crypto.randomBytes(5).toString("hex"); return `${s.slice(0, 5)}-${s.slice(5)}`; });
}
