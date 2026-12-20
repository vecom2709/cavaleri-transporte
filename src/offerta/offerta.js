// Öffentliche Angebotsansicht mit digitaler Annahme (nur über den geheimen Link aus PDF / E-Mail / WhatsApp)
const L = {
  it: { titolo: "Preventivo", n: "N.", data: "Data", valido: "Valido fino al", spett: "Spett.le", tr: "Dettagli del trasporto", partenza: "Ritiro", destinazione: "Destinazione", data_ritiro: "Data ritiro", merce: "Merce", peso: "Peso", quantita: "Quantità", modalita: "Modalità", mare: "Tratta marittima",
    desc: "Descrizione", qta: "Q.tà", um: "U.M.", prezzo: "Prezzo", sc: "Sconto", imp: "Importo", subtot: "Subtotale", sconto: "Sconto", imponibile: "Imponibile", iva: "IVA", totale: "Totale", pagamento: "Pagamento", note: "Note", pdf: "Scarica PDF",
    risposta: "La sua risposta", nome: "Nome e cognome", nota: "Messaggio (facoltativo)", conferma: "Confermo di accettare il preventivo alle condizioni indicate e di essere autorizzato/a a farlo per conto del cliente.", accetta: "Accetto il preventivo", rifiuta: "Rifiuto il preventivo",
    accettato: "Grazie! Il preventivo è stato accettato. Vi contatteremo a breve per organizzare il servizio.", rifiutato: "La sua risposta è stata registrata. Grazie per averci contattato.", scaduto: "Questo preventivo è scaduto. Ci contatti per un'offerta aggiornata.",
    gia_accettato: "Questo preventivo è già stato accettato", gia_rifiutato: "Questo preventivo è stato rifiutato", il: "il", non_trovato: "Preventivo non trovato o link non valido.", err_nome: "Indichi il suo nome.", err_conf: "Confermi l'accettazione con la casella.", errore: "Si è verificato un errore. Riprovi più tardi.", sicuro_rifiuto: "Rifiutare il preventivo?" },
  de: { titolo: "Angebot", n: "Nr.", data: "Datum", valido: "Gültig bis", spett: "An", tr: "Transportdetails", partenza: "Abholung", destinazione: "Ziel", data_ritiro: "Abholdatum", merce: "Ware", peso: "Gewicht", quantita: "Menge", modalita: "Transportart", mare: "Seestrecke",
    desc: "Beschreibung", qta: "Menge", um: "Einh.", prezzo: "Preis", sc: "Rabatt", imp: "Betrag", subtot: "Zwischensumme", sconto: "Rabatt", imponibile: "Nettobetrag", iva: "MwSt.", totale: "Gesamt", pagamento: "Zahlung", note: "Hinweise", pdf: "PDF herunterladen",
    risposta: "Ihre Antwort", nome: "Vor- und Nachname", nota: "Nachricht (optional)", conferma: "Ich bestätige, dass ich das Angebot zu den genannten Bedingungen annehme und dazu für den Kunden berechtigt bin.", accetta: "Angebot annehmen", rifiuta: "Angebot ablehnen",
    accettato: "Vielen Dank! Das Angebot wurde angenommen. Wir melden uns in Kürze zur Organisation.", rifiutato: "Ihre Antwort wurde gespeichert. Vielen Dank für Ihre Anfrage.", scaduto: "Dieses Angebot ist abgelaufen. Bitte kontaktieren Sie uns für ein aktuelles Angebot.",
    gia_accettato: "Dieses Angebot wurde bereits angenommen", gia_rifiutato: "Dieses Angebot wurde abgelehnt", il: "am", non_trovato: "Angebot nicht gefunden oder Link ungültig.", err_nome: "Bitte geben Sie Ihren Namen an.", err_conf: "Bitte bestätigen Sie die Annahme mit dem Kästchen.", errore: "Es ist ein Fehler aufgetreten. Bitte später erneut versuchen.", sicuro_rifiuto: "Angebot ablehnen?" },
  en: { titolo: "Quotation", n: "No.", data: "Date", valido: "Valid until", spett: "To", tr: "Transport details", partenza: "Pickup", destinazione: "Destination", data_ritiro: "Pickup date", merce: "Goods", peso: "Weight", quantita: "Quantity", modalita: "Transport type", mare: "Sea leg",
    desc: "Description", qta: "Qty", um: "Unit", prezzo: "Price", sc: "Disc.", imp: "Amount", subtot: "Subtotal", sconto: "Discount", imponibile: "Net amount", iva: "VAT", totale: "Total", pagamento: "Payment", note: "Notes", pdf: "Download PDF",
    risposta: "Your response", nome: "Full name", nota: "Message (optional)", conferma: "I confirm that I accept the quotation under the stated conditions and am authorised to do so on behalf of the customer.", accetta: "Accept quotation", rifiuta: "Decline quotation",
    accettato: "Thank you! The quotation has been accepted. We will contact you shortly to arrange the service.", rifiutato: "Your response has been recorded. Thank you for contacting us.", scaduto: "This quotation has expired. Please contact us for an updated offer.",
    gia_accettato: "This quotation has already been accepted", gia_rifiutato: "This quotation was declined", il: "on", non_trovato: "Quotation not found or invalid link.", err_nome: "Please enter your name.", err_conf: "Please confirm acceptance with the checkbox.", errore: "An error occurred. Please try again later.", sicuro_rifiuto: "Decline the quotation?" },
};
const tok = new URLSearchParams(location.search).get("t") || "";
const el = document.getElementById("of");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const API = (p, o = {}) => fetch("/api/v1" + p, { ...o, headers: { "x-cav": "1", "content-type": "application/json", ...(o.headers || {}) } });

async function carica() {
  let d;
  try { const r = await API("/pubblico/preventivo?t=" + encodeURIComponent(tok)); if (!r.ok) throw r.status; d = await r.json(); }
  catch { el.innerHTML = `<div class="of-scheda"><p class="of-esito no">${L.it.non_trovato}<br>${L.de.non_trovato}<br>${L.en.non_trovato}</p></div>`; return; }
  const l = L[d.lingua] ? d.lingua : "it", T = L[l];
  document.documentElement.lang = l; document.title = `${T.titolo} ${d.numero} – Cavaleri S.r.l.`;
  const loc = { it: "it-IT", de: "de-DE", en: "en-GB" }[l];
  const eur = (n) => new Intl.NumberFormat(loc, { style: "currency", currency: "EUR" }).format(Number(n) || 0);
  const dt = (s) => (s ? new Intl.DateTimeFormat(loc, { dateStyle: "long", timeZone: "Europe/Rome" }).format(new Date(s)) : "–");
  const tr = Object.entries(d.trasporto || {}).filter(([, v]) => v);
  const a = d.azienda;
  document.getElementById("of-piede").textContent = [a.ragione_sociale, [a.via, a.cap, a.citta].filter(Boolean).join(" "), a.piva && "P.IVA " + a.piva, a.telefono, a.email].filter(Boolean).join(" · ");
  let risposta = "";
  if (d.stato === "accettato") risposta = `<p class="of-esito ok">✓ ${T.gia_accettato}${d.risposta_il ? ` ${T.il} ${dt(d.risposta_il)}` : ""}.</p>`;
  else if (d.stato === "rifiutato") risposta = `<p class="of-esito no">${T.gia_rifiutato}${d.risposta_il ? ` ${T.il} ${dt(d.risposta_il)}` : ""}.</p>`;
  else if (d.stato === "scaduto") risposta = `<p class="of-esito info">${T.scaduto}</p>`;
  else risposta = `<form id="of-form" novalidate><h2>${T.risposta}</h2><p class="of-err" id="of-err" hidden></p>
      <label>${T.nome}<input name="nome" autocomplete="name" required maxlength="120"></label>
      <label>${T.nota}<textarea name="nota" rows="3" maxlength="1000"></textarea></label>
      <label class="of-spunta"><input type="checkbox" name="conferma"><span>${T.conferma}</span></label>
      <div class="of-btn"><button type="submit" class="accetta" data-a="accetta">${T.accetta}</button><button type="submit" class="rifiuta" data-a="rifiuta">${T.rifiuta}</button></div></form>`;
  el.innerHTML = `<article class="of-scheda">
    <h1>${T.titolo} ${esc(d.numero)}</h1>
    <div class="of-meta"><span>${T.data}: <b>${dt(d.creato_il)}</b></span>${d.valido_fino ? `<span>${T.valido}: <b>${dt(d.valido_fino)}</b></span>` : ""}${d.cliente ? `<span>${T.spett}: <b>${esc(d.cliente.ragione_sociale || d.cliente.nome)}</b></span>` : ""}</div>
    ${d.oggetto ? `<p class="of-ogg">${esc(d.oggetto)}</p>` : ""}
    ${tr.length ? `<div class="of-tr" aria-label="${T.tr}">${tr.map(([k, v]) => `<div><span>${T[k] || esc(k)}:</span> ${esc(v)}</div>`).join("")}</div>` : ""}
    <table><thead><tr><th>${T.desc}</th><th class="dx">${T.qta}</th><th>${T.um}</th><th class="dx">${T.prezzo}</th><th class="dx">${T.sc}</th><th class="dx">${T.imp}</th></tr></thead>
    <tbody>${d.righe.map((r) => `<tr><td class="desc">${esc(r.descrizione)}</td><td class="dx" data-e="${T.qta}">${r.quantita}</td><td data-e="${T.um}">${esc(r.unita)}</td><td class="dx" data-e="${T.prezzo}">${eur(r.prezzo)}</td><td class="dx" data-e="${T.sc}">${r.sconto_perc ? r.sconto_perc + "%" : ""}</td><td class="dx" data-e="${T.imp}"><b>${eur(r.importo)}</b></td></tr>`).join("")}</tbody></table>
    <dl class="of-tot"><dt>${T.subtot}</dt><dd>${eur(d.subtotale)}</dd>${d.sconto ? `<dt>${T.sconto} ${d.sconto_perc}%</dt><dd>−${eur(d.sconto)}</dd>` : ""}
      ${d.maggiorazioni.map((m) => `<dt>${esc(m.descrizione)}</dt><dd>${eur(m.importo)}</dd>`).join("")}
      <dt>${T.imponibile}</dt><dd>${eur(d.imponibile)}</dd><dt>${T.iva} ${d.iva_perc}%</dt><dd>${eur(d.iva)}</dd><dt class="g">${T.totale}</dt><dd class="g">${eur(d.totale)}</dd></dl>
    ${d.iva_nota ? `<p class="of-note">${esc(d.iva_nota)}</p>` : ""}${d.pagamento ? `<p class="of-note"><b>${T.pagamento}</b>${esc(d.pagamento)}</p>` : ""}${d.note ? `<p class="of-note"><b>${T.note}</b>${esc(d.note)}</p>` : ""}
    <p style="margin-top:22px"><a class="of-pdf" href="/api/v1/pubblico/preventivo/pdf?t=${encodeURIComponent(tok)}" target="_blank" rel="noopener">⤓ ${T.pdf}</a></p>
  </article><section class="of-scheda">${risposta}</section>`;
  const f = document.getElementById("of-form");
  if (!f) return;
  let azione = "accetta";
  f.querySelectorAll("button[data-a]").forEach((b) => b.addEventListener("click", () => (azione = b.dataset.a)));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = document.getElementById("of-err"), nome = f.nome.value.trim();
    const mostra = (m) => { err.textContent = m; err.hidden = false; };
    if (!nome) return mostra(T.err_nome);
    if (azione === "accetta" && !f.conferma.checked) return mostra(T.err_conf);
    if (azione === "rifiuta" && !confirm(T.sicuro_rifiuto)) return;
    f.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      const r = await API("/pubblico/preventivo/risposta", { method: "POST", body: JSON.stringify({ t: tok, azione, nome, nota: f.nota.value.trim(), conferma: f.conferma.checked }) });
      if (!r.ok) throw r.status;
      f.outerHTML = `<p class="of-esito ${azione === "accetta" ? "ok" : "info"}">${azione === "accetta" ? "✓ " + T.accettato : T.rifiutato}</p>`;
    } catch { mostra(T.errore); f.querySelectorAll("button").forEach((b) => (b.disabled = false)); }
  });
}
carica();
