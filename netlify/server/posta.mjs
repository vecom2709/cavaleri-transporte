// E-Mail über das SMTP-Postfach von Cavaleri (Zugangsdaten verschlüsselt in den Einstellungen).
// Lokal (CAV_POSTA_LOCALE gesetzt) wird nichts verschickt: die Nachricht landet als .eml-Datei im Ordner.
import fs from "node:fs/promises";
import path from "node:path";
import { impostazione } from "./accesso.mjs";
import { decifra } from "./sicurezza.mjs";

export async function configSmtp() {
  const s = await impostazione("smtp", {});
  return s.host && s.utente && s.password ? s : null;
}
export async function invia({ a, oggetto, testo, html, allegati = [], rispondiA }) {
  const s = await configSmtp();
  const nodemailer = (await import("nodemailer")).default;
  const da = s ? `"${(s.nome_mittente || "Cavaleri S.r.l.").replace(/"/g, "")}" <${s.mittente || s.utente}>` : '"Cavaleri S.r.l." <anteprima@localhost>';
  const msg = { from: da, to: a, subject: oggetto, text: testo, html, replyTo: rispondiA, attachments: allegati };
  if (process.env.CAV_POSTA_LOCALE) {
    const t = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
    const info = await t.sendMail(msg);
    await fs.mkdir(process.env.CAV_POSTA_LOCALE, { recursive: true });
    const f = path.join(process.env.CAV_POSTA_LOCALE, `${new Date().toISOString().replace(/[:.]/g, "-")}_${String(a).replace(/[^a-z0-9@.]/gi, "_")}.eml`);
    await fs.writeFile(f, info.message);
    return { inviato: false, locale: true, file: path.basename(f) };
  }
  if (!s) return { inviato: false, motivo: "smtp_mancante" };
  const t = nodemailer.createTransport({ host: s.host, port: +s.porta || 465, secure: (+s.porta || 465) === 465, auth: { user: s.utente, pass: decifra(s.password) } });
  const info = await t.sendMail(msg);
  return { inviato: true, id: info.messageId };
}
