// Angebotsrechnung – dieselbe Datei läuft im Browser (Vorschau) und auf dem Server (verbindlich).
export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const num = (v) => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; };

export function calcola(p) {
  const righe = (p.righe || []).map((r) => {
    const quantita = num(r.quantita), prezzo = num(r.prezzo), sconto = Math.min(100, Math.max(0, num(r.sconto_perc)));
    return { ...r, quantita, prezzo, sconto_perc: sconto, importo: r2(quantita * prezzo * (1 - sconto / 100)) };
  });
  const subtotale = r2(righe.reduce((s, r) => s + r.importo, 0));
  const scontoPerc = Math.min(100, Math.max(0, num(p.sconto_perc)));
  const sconto = r2(subtotale * scontoPerc / 100);
  const base = r2(subtotale - sconto);
  const maggiorazioni = (p.maggiorazioni || []).map((m) => {
    const valore = num(m.valore);
    return { ...m, valore, importo: m.tipo === "perc" ? r2(base * valore / 100) : r2(valore) };
  });
  const imponibile = r2(base + maggiorazioni.reduce((s, m) => s + m.importo, 0));
  const ivaPerc = Math.min(100, Math.max(0, num(p.iva_perc)));
  const iva = r2(imponibile * ivaPerc / 100);
  return { righe, subtotale, sconto_perc: scontoPerc, sconto, maggiorazioni, imponibile, iva_perc: ivaPerc, iva, totale: r2(imponibile + iva) };
}
export function euro(n, lingua = "it") {
  return new Intl.NumberFormat({ it: "it-IT", de: "de-DE", en: "en-GB" }[lingua] || "it-IT", { style: "currency", currency: "EUR" }).format(num(n));
}
