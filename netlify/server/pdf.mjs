// Angebots-PDF im Cavaleri-Design: Originallogo, Archivo, Cavaleri-Blau. Entwürfe tragen „BOZZA – NON VALIDO“.
import { PDFDocument, rgb, degrees } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { ARCHIVO_400, ARCHIVO_700, LOGO_PNG } from "./risorse-pdf.mjs";
import { calcola, euro } from "../../src/gestione/js/calcolo.js";

const BLU = rgb(11 / 255, 66 / 255, 140 / 255), NAVY = rgb(14 / 255, 30 / 255, 54 / 255), GRIGIO = rgb(0.38, 0.43, 0.5), LINEA = rgb(0.86, 0.89, 0.93), CHIARO = rgb(0.95, 0.97, 0.99);
const T = {
  it: { titolo: "Preventivo", n: "N.", data: "Data", valido: "Valido fino al", cliente: "Spett.le", oggetto: "Oggetto", trasporto: "Dettagli del trasporto",
        partenza: "Ritiro", destinazione: "Destinazione", merce: "Merce", peso: "Peso", quantita: "Quantità", modalita: "Modalità", mare: "Tratta via mare", data_ritiro: "Data di ritiro",
        desc: "Descrizione", qta: "Q.tà", um: "U.M.", prezzo: "Prezzo", sc: "Sconto", imp: "Importo", subtot: "Subtotale", sconto: "Sconto", imponibile: "Imponibile", iva: "IVA", totale: "Totale",
        pagamento: "Pagamento", note: "Note", bozza: "BOZZA – NON VALIDO", pagina: "Pagina", di: "di", piva: "P.IVA", accetta: "Per accettare il preventivo online:" },
  de: { titolo: "Angebot", n: "Nr.", data: "Datum", valido: "Gültig bis", cliente: "An", oggetto: "Betreff", trasporto: "Transportdetails",
        partenza: "Abholung", destinazione: "Ziel", merce: "Ware", peso: "Gewicht", quantita: "Menge", modalita: "Transportart", mare: "Seestrecke", data_ritiro: "Abholdatum",
        desc: "Beschreibung", qta: "Menge", um: "Einh.", prezzo: "Preis", sc: "Rabatt", imp: "Betrag", subtot: "Zwischensumme", sconto: "Rabatt", imponibile: "Nettobetrag", iva: "MwSt.", totale: "Gesamt",
        pagamento: "Zahlung", note: "Hinweise", bozza: "ENTWURF – NICHT GÜLTIG", pagina: "Seite", di: "von", piva: "USt-IdNr.", accetta: "Angebot online annehmen:" },
  en: { titolo: "Quotation", n: "No.", data: "Date", valido: "Valid until", cliente: "To", oggetto: "Subject", trasporto: "Transport details",
        partenza: "Pick-up", destinazione: "Destination", merce: "Goods", peso: "Weight", quantita: "Quantity", modalita: "Mode", mare: "Sea leg", data_ritiro: "Pick-up date",
        desc: "Description", qta: "Qty", um: "Unit", prezzo: "Price", sc: "Disc.", imp: "Amount", subtot: "Subtotal", sconto: "Discount", imponibile: "Taxable amount", iva: "VAT", totale: "Total",
        pagamento: "Payment", note: "Notes", bozza: "DRAFT – NOT VALID", pagina: "Page", di: "of", piva: "VAT No.", accetta: "Accept this quotation online:" },
};
const dataFmt = (d, l) => (d ? new Date(d).toLocaleDateString({ it: "it-IT", de: "de-DE", en: "en-GB" }[l] || "it-IT", { timeZone: "Europe/Rome" }) : "");

/** azienda: {ragione_sociale, via, zona, cap, citta, provincia, piva, telefono, email, sito, rea, pec, capitale} */
export async function pdfPreventivo(p, cliente, azienda, linkPubblico) {
  const L = T[p.lingua] || T.it, l = p.lingua || "it";
  const c = calcola(p);
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  doc.setTitle(`${L.titolo} ${p.numero}`); doc.setAuthor(azienda.ragione_sociale || "Cavaleri S.r.l."); doc.setCreator("Cavaleri Business Center");
  const F = await doc.embedFont(Buffer.from(ARCHIVO_400, "base64"), { subset: true });
  const B = await doc.embedFont(Buffer.from(ARCHIVO_700, "base64"), { subset: true });
  const logo = await doc.embedPng(Buffer.from(LOGO_PNG, "base64"));
  const W = 595.28, H = 841.89, M = 48;
  const pagine = []; let pg, y;
  const larg = (t, f, s) => f.widthOfTextAtSize(t, s);
  const pulisci = (t) => String(t ?? "").replace(/[→←↑↓↗]/g, "-").replace(/\t/g, " ");
  const avvolgi = (t, f, s, w) => {
    const out = [];
    for (const par of pulisci(t).split(/\r?\n/)) {
      let riga = "";
      for (const parola of par.split(/\s+/)) {
        const prova = riga ? riga + " " + parola : parola;
        if (larg(prova, f, s) <= w) riga = prova; else { if (riga) out.push(riga); riga = parola; }
      }
      out.push(riga);
    }
    return out;
  };
  const testo = (t, x, yy, o = {}) => pg.drawText(pulisci(t), { x, y: yy, size: o.s || 9.5, font: o.f || F, color: o.c || NAVY });
  const destra = (t, xr, yy, o = {}) => testo(t, xr - larg(pulisci(t), o.f || F, o.s || 9.5), yy, o);
  function nuovaPagina() {
    pg = doc.addPage([W, H]); pagine.push(pg);
    const lw = 150, lh = lw * logo.height / logo.width;
    pg.drawImage(logo, { x: M, y: H - M - lh + 6, width: lw, height: lh });
    const righeAz = [azienda.ragione_sociale, `${azienda.via || ""}${azienda.zona ? " – " + azienda.zona : ""}`, `${azienda.cap || ""} ${azienda.citta || ""}${azienda.provincia ? " (" + azienda.provincia + ")" : ""}`,
      azienda.piva ? `${L.piva} ${azienda.piva}` : "", [azienda.telefono, azienda.email].filter(Boolean).join(" · "), azienda.sito || ""].filter((s) => s && s.trim());
    righeAz.forEach((r, i) => destra(r, W - M, H - M - 2 - i * 11.5, { s: 8.2, c: i ? GRIGIO : NAVY, f: i ? F : B }));
    pg.drawRectangle({ x: M, y: H - M - 78, width: W - 2 * M, height: 1.2, color: BLU });
    if (!["approvato", "inviato", "accettato"].includes(p.stato)) {
      pg.drawText(L.bozza, { x: 120, y: 260, size: 46, font: B, color: rgb(0.85, 0.2, 0.25), opacity: 0.12, rotate: degrees(35) });
    }
    y = H - M - 104;
  }
  const spazio = (h) => { if (y - h < 70) nuovaPagina(); };
  nuovaPagina();

  // Titel und Eckdaten
  testo(L.titolo.toUpperCase(), M, y, { s: 20, f: B, c: BLU });
  const info = [[L.n, p.numero], [L.data, dataFmt(p.creato_il, l)], [L.valido, dataFmt(p.valido_fino, l)]];
  info.forEach(([k, v], i) => { destra(k, W - M - 110, y + 4 - i * 13, { s: 8.5, c: GRIGIO }); testo(v || "–", W - M - 104, y + 4 - i * 13, { s: 9.5, f: B }); });
  y -= 44;
  // Kunde
  if (cliente) {
    testo(L.cliente, M, y, { s: 8.5, c: GRIGIO }); y -= 13;
    const nomi = [cliente.ragione_sociale, cliente.ragione_sociale ? (cliente.nome ? "c.a. " + cliente.nome : "") : cliente.nome, cliente.indirizzo,
      [cliente.cap, cliente.citta, cliente.provincia ? `(${cliente.provincia})` : ""].filter(Boolean).join(" "), cliente.piva ? `${L.piva} ${cliente.piva}` : ""].filter(Boolean);
    nomi.forEach((r, i) => { testo(r, M, y, { s: 10, f: i === 0 ? B : F }); y -= 13; });
    y -= 8;
  }
  if (p.oggetto) {
    testo(L.oggetto, M, y, { s: 8.5, c: GRIGIO }); y -= 13;
    for (const r of avvolgi(p.oggetto, B, 11, W - 2 * M)) { testo(r, M, y, { s: 11, f: B }); y -= 14; }
    y -= 6;
  }
  // Transportdaten
  const tr = p.trasporto || {};
  const campi = [["partenza", tr.partenza], ["destinazione", tr.destinazione], ["data_ritiro", tr.data_ritiro ? dataFmt(tr.data_ritiro, l) : ""], ["merce", tr.merce], ["peso", tr.peso ? `${tr.peso} kg` : ""], ["quantita", tr.quantita], ["modalita", tr.modalita], ["mare", tr.mare]].filter(([, v]) => v);
  if (campi.length) {
    const h = 22 + Math.ceil(campi.length / 2) * 14;
    spazio(h + 10);
    pg.drawRectangle({ x: M, y: y - h + 12, width: W - 2 * M, height: h, color: CHIARO, borderColor: LINEA, borderWidth: 0.8 });
    testo(L.trasporto, M + 12, y - 2, { s: 9, f: B, c: BLU }); let yy = y - 18;
    campi.forEach(([k, v], i) => { const x = M + 12 + (i % 2) * ((W - 2 * M) / 2); testo(`${L[k]}:`, x, yy, { s: 8.5, c: GRIGIO }); testo(String(v).slice(0, 60), x + 70, yy, { s: 9 }); if (i % 2) yy -= 14; });
    y -= h + 10;
  }
  // Positionen
  const col = { desc: M + 8, qta: W - M - 250, um: W - M - 200, prezzo: W - M - 120, sc: W - M - 68, imp: W - M - 8 };
  const testata = () => {
    spazio(40);
    pg.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: NAVY });
    testo(L.desc, col.desc, y, { s: 8.5, f: B, c: rgb(1, 1, 1) }); destra(L.qta, col.qta + 20, y, { s: 8.5, f: B, c: rgb(1, 1, 1) });
    testo(L.um, col.um, y, { s: 8.5, f: B, c: rgb(1, 1, 1) }); destra(L.prezzo, col.prezzo + 22, y, { s: 8.5, f: B, c: rgb(1, 1, 1) });
    destra(L.sc, col.sc + 20, y, { s: 8.5, f: B, c: rgb(1, 1, 1) }); destra(L.imp, col.imp, y, { s: 8.5, f: B, c: rgb(1, 1, 1) });
    y -= 24;
  };
  testata();
  c.righe.forEach((r, i) => {
    const righeD = avvolgi(r.descrizione || "", F, 9.5, col.qta - col.desc - 30);
    const h = righeD.length * 12 + 8;
    if (y - h < 90) { nuovaPagina(); testata(); }
    if (i % 2) pg.drawRectangle({ x: M, y: y - h + 10, width: W - 2 * M, height: h, color: CHIARO });
    righeD.forEach((t, k) => testo(t, col.desc, y - k * 12));
    destra(String(r.quantita).replace(".", l === "en" ? "." : ","), col.qta + 20, y); testo(r.unita || "", col.um, y);
    destra(euro(r.prezzo, l), col.prezzo + 22, y); destra(r.sconto_perc ? `${r.sconto_perc}%` : "", col.sc + 20, y); destra(euro(r.importo, l), col.imp, y, { f: B });
    y -= h;
  });
  // Summen
  const somme = [[L.subtot, c.subtotale]];
  if (c.sconto) somme.push([`${L.sconto} ${c.sconto_perc}%`, -c.sconto]);
  for (const m of c.maggiorazioni) somme.push([`${m.descrizione || ""}${m.tipo === "perc" ? ` (${m.valore}%)` : ""}`, m.importo]);
  somme.push([L.imponibile, c.imponibile], [`${L.iva} ${c.iva_perc}%`, c.iva]);
  spazio(somme.length * 15 + 40);
  y -= 6; pg.drawRectangle({ x: W - M - 240, y: y + 8, width: 240, height: 0.8, color: LINEA });
  for (const [k, v] of somme) { destra(k, W - M - 100, y - 4, { s: 9.5, c: GRIGIO }); destra(euro(v, l), W - M - 8, y - 4); y -= 15; }
  y -= 8;
  pg.drawRectangle({ x: W - M - 240, y: y - 12, width: 240, height: 26, color: BLU });
  destra(L.totale, W - M - 100, y - 3, { s: 11, f: B, c: rgb(1, 1, 1) }); destra(euro(c.totale, l), W - M - 8, y - 3, { s: 12, f: B, c: rgb(1, 1, 1) });
  y -= 44;
  // Hinweise
  const blocchi = [[null, p.iva_nota], [L.pagamento, p.pagamento], [L.note, p.note]].filter(([, v]) => v);
  for (const [k, v] of blocchi) {
    const righeN = avvolgi(v, F, 9, W - 2 * M);
    spazio(righeN.length * 12 + (k ? 16 : 6));
    if (k) { testo(k, M, y, { s: 8.5, f: B, c: BLU }); y -= 13; }
    righeN.forEach((t) => { testo(t, M, y, { s: 9, c: k ? NAVY : GRIGIO }); y -= 12; }); y -= 8;
  }
  if (linkPubblico && ["approvato", "inviato"].includes(p.stato)) {
    spazio(30); testo(L.accetta, M, y, { s: 9, f: B, c: BLU }); y -= 12; testo(linkPubblico, M, y, { s: 8.5, c: BLU });
  }
  // Fußzeile
  const piede = [azienda.ragione_sociale, azienda.piva ? `${L.piva} ${azienda.piva}` : "", azienda.rea ? `REA ${azienda.rea}` : "", azienda.pec ? `PEC ${azienda.pec}` : "", azienda.capitale ? azienda.capitale : ""].filter(Boolean).join(" · ");
  pagine.forEach((pp, i) => {
    pp.drawRectangle({ x: M, y: 46, width: W - 2 * M, height: 0.6, color: LINEA });
    pp.drawText(pulisci(piede), { x: M, y: 32, size: 7.5, font: F, color: GRIGIO });
    const t = `${L.pagina} ${i + 1} ${L.di} ${pagine.length}`;
    pp.drawText(t, { x: W - M - F.widthOfTextAtSize(t, 7.5), y: 32, size: 7.5, font: F, color: GRIGIO });
  });
  return Buffer.from(await doc.save());
}
