# Cavaleri Business Center – Manuale d'uso

*Versione 3 (fase 1: accesso, richieste, clienti, preventivi · fase 2: flotta, sedi, personale, carriere · fase 3: contenuti del sito, media, Service Center) · Realizzazione: Vecom Design*

Il Business Center è l'area di gestione riservata di Cavaleri S.r.l. Si apre dal browser all'indirizzo **`/gestione/`** del sito (ad esempio `https://www.cavaleri.it/gestione/` dopo la pubblicazione). Funziona su computer, tablet e smartphone. Lingue dell'interfaccia: italiano, tedesco, inglese (selettore in alto a destra).

---

## 1. Primo accesso

1. Riceve da Vecom Design o dalla Direzione un **link di invito personale** (valido 7 giorni, utilizzabile una sola volta).
2. Apre il link e sceglie una **password personale**: almeno 12 caratteri con maiuscole, minuscole, numeri o simboli (oppure almeno 16 caratteri). Non sono ammessi il nome dell'azienda o la propria e-mail.
3. Attiva la **verifica in due passaggi**: installi sul telefono un'app di autenticazione (Microsoft Authenticator, Google Authenticator, 2FAS o simile), scansioni il codice QR e inserisca il codice a 6 cifre.
4. Il sistema mostra **8 codici di riserva**. Li conservi in un luogo sicuro (non sul telefono): servono se il telefono non è disponibile. Ogni codice vale una sola volta.

**Accessi successivi:** e-mail + password, poi il codice a 6 cifre dell'app (oppure un codice di riserva).

**Sicurezza:** dopo 5 password errate l'account viene bloccato per 15 minuti. La sessione dura al massimo 12 ore. Nel profilo può uscire da tutti i dispositivi in un clic. Non esistono password predefinite.

---

## 2. Panoramica

La pagina iniziale mostra i numeri del momento (richieste nuove e aperte, preventivi aperti e da approvare, accettati nel mese, clienti attivi, imponibile accettato nell'anno), le ultime richieste, gli ultimi preventivi e l'andamento degli ultimi 6 mesi. Ogni riquadro porta all'elenco corrispondente. Ogni utente vede solo ciò che il suo ruolo consente.

La **campanella** in alto segnala le notifiche nuove (nuove richieste per la propria sede, preventivi da approvare, preventivi accettati o rifiutati dal cliente).

---

## 3. Richieste

Tutte le richieste inviate dal sito (preventivo trasporto, magazzino e logistica, materiale edile, modulo contatti) arrivano qui automaticamente, con gli allegati del cliente. Si possono registrare anche richieste ricevute per **telefono o e-mail** (pulsante *Nuova richiesta*).

Nel dettaglio di una richiesta:

- **Stato**: Nuova → In lavorazione → Preventivo creato → Chiusa / Archiviata
- **Priorità** e **Assegnata a** (collega responsabile)
- **Note interne** (non visibili al cliente)
- **Documenti**: allegati del cliente e file aggiunti dal personale (privati, scaricabili solo con accesso)
- **Crea / collega cliente**: se l'e-mail corrisponde a un cliente esistente viene collegato, altrimenti viene creata la scheda cliente
- **Crea preventivo**: apre un preventivo già compilato con i dati della richiesta

Gli utenti con una **sede** assegnata (Caltanissetta o Catania) vedono solo le richieste della propria sede e quelle senza preferenza.

---

## 4. Clienti

Elenco con ricerca (nome, e-mail, partita IVA, città, telefono), filtro aziende/privati e archivio. La scheda cliente contiene:

- dati anagrafici e fiscali (partita IVA, codice fiscale, SDI, PEC, indirizzo, lingua)
- **persone di contatto**
- **storico comunicazioni** (telefonate, e-mail, WhatsApp, incontri, note) – invii di preventivi e risposte del cliente vengono registrati automaticamente
- preventivi e richieste collegati
- documenti

*Esporta CSV* (solo con il permesso relativo) scarica l'elenco clienti per Excel. I clienti non si cancellano: si **archiviano** e si possono ripristinare.

---

## 5. Preventivi

### Creare
Da una richiesta (*Crea preventivo*), dalla scheda cliente o dall'elenco (*Nuovo preventivo*). Il numero viene assegnato automaticamente: **CAV-anno-progressivo** (es. CAV-2026-0001; il prefisso si cambia nelle Impostazioni).

### Compilare
- cliente, oggetto, lingua del PDF (IT/DE/EN), sede
- dettagli del trasporto (ritiro, destinazione, data, merce, peso, quantità, modalità, tratta marittima)
- **voci**: descrizione, quantità, unità, prezzo unitario, sconto % – l'ordine si cambia con ▲▼
- **supplementi e riduzioni** in euro o in percentuale (ad es. traghetto, assicurazione)
- sconto globale %, aliquota IVA, nota IVA, condizioni di pagamento, validità in giorni
- note per il cliente (nel PDF) e note interne (mai nel PDF)

I totali si aggiornano mentre si scrive; il calcolo definitivo viene ripetuto dal server al salvataggio.

### Approvare e inviare
1. *Richiedi approvazione* → chi ha il permesso di approvare riceve una notifica.
2. *Approva* (solo utenti autorizzati). **Prima dell'approvazione il preventivo non può essere inviato**; il PDF porta la scritta «BOZZA – NON VALIDO».
3. *Invia per e-mail*: testo precompilato nella lingua del preventivo, PDF allegato. L'invio avviene dalla casella di Cavaleri configurata nelle Impostazioni.
4. *Condividi su WhatsApp*: apre WhatsApp con il link al preventivo per il numero del cliente.
5. Il cliente apre il **link personale**, vede il preventivo, scarica il PDF e lo **accetta o rifiuta online** indicando il proprio nome. Lei riceve subito una notifica.

Se un preventivo approvato viene modificato, torna in bozza e va approvato di nuovo. I preventivi scaduti vengono segnati automaticamente. *Duplica* crea una copia con nuovo numero. Ogni passaggio resta nello **Storico**.

Stati: Bozza · Da approvare · Approvato · Inviato · Accettato · Rifiutato · Scaduto · Annullato.

---

## 6. Flotta

Elenco di trattori, semirimorchi, rimorchi, motrici, furgoni e carrelli con ricerca e filtri (categoria, stato). Nella scheda del veicolo:

- dati tecnici: marca, modello, targa, telaio, anno, classe Euro, allestimento, portata, chilometri, sede, stato (in servizio, in manutenzione, fuori servizio, dismesso)
- **scadenze**: revisione, assicurazione, bollo, tachigrafo, ATP, prossima manutenzione (data e km) – colore arancione entro 14 giorni, rosso se scadute
- **manutenzioni e interventi**: data, tipo, km, officina, costo, descrizione (i km del veicolo si aggiornano automaticamente)
- **documenti**: libretto, assicurazione, foto, fatture officina (privati)
- **pubblicazione sul sito** (facoltativa): titolo e descrizione in IT/DE/EN e una foto reale del veicolo. Il veicolo compare nella pagina *Flotta* del sito nella sezione «La flotta in dettaglio». **Targa, telaio, chilometri, scadenze e note non vengono mai pubblicati.** Senza veicoli pubblicati la sezione non appare.

**Promemoria automatici:** ogni notte il sistema controlla le scadenze e avvisa chi gestisce la flotta 30, 14, 7 e 1 giorno prima, il giorno stesso e poi ogni settimana finché la scadenza non viene aggiornata. Le scadenze dei prossimi 30 giorni compaiono anche nella Panoramica.

---

## 7. Sedi e magazzini

Una scheda per Caltanissetta e una per Catania: indirizzo, telefono, e-mail, referente, orari in IT/DE/EN, servizi, note interne e documenti. Con la casella **«Mostra contatti e orari di questa sede sul sito»** i dati compaiono sul sito (per Catania nella scheda della nuova sede della pagina *Magazzini & Logistica*). Inserire solo dati confermati; senza la casella i dati restano interni.

---

## 8. Personale

Archivio interno dei dipendenti: nome, funzione, reparto, sede, contatti, data di assunzione, patenti e abilitazioni, **scadenze** (patente, CQC, carta tachigrafica, ADR) con promemoria automatici, note interne e documenti protetti (contratti, attestati). **I dati del personale non compaiono mai sul sito** e sono visibili solo a chi ha il permesso «Personale».

---

## 9. Carriere

- **Posizioni aperte**: titolo, descrizione, requisiti e «cosa offriamo» in italiano (obbligatorio), tedesco e inglese (facoltativi), sede, tipo di contratto, data di fine pubblicazione. Con **«Pubblicata sul sito»** la posizione appare subito nella nuova pagina **Lavora con noi** del sito (link nel piè di pagina), senza nuova pubblicazione del sito.
- **Candidature**: arrivano dal modulo del sito con curriculum (PDF o Word, max 5 MB) e consenso privacy; anche senza posizioni aperte è possibile una candidatura spontanea. Chi gestisce le carriere riceve una notifica (e un'e-mail, se impostata). Il candidato riceve una conferma di ricezione, se la posta è configurata.
- Nella candidatura: stato (nuova, in valutazione, colloquio, assunta, scartata, ritirata), valutazione a stelle, note interne, download del CV.
- **Protezione dei dati**: le candidature vengono cancellate automaticamente con il CV alla scadenza del periodo di conservazione (impostazione *Carriere*, predefinito 12 mesi), tranne le persone assunte. Si possono anche eliminare manualmente.

---

## 10. Contenuti del sito

Tutti i testi e le immagini del sito (home, azienda, trasporti, magazzini, flotta, collegamenti marittimi, edilizia, partner, gallery, contatti, note legali, notizie e pagine aggiuntive) si modificano in **Sito web → Contenuti**.

1. Aprire una pagina dall'elenco. I campi sono ordinati come sul sito; i gruppi si aprono con un clic.
2. Schede **Italiano / Tedesco / Inglese**: l'italiano contiene tutto (testi, immagini, ordine degli elementi). In tedesco e inglese si traducono solo i testi; un campo vuoto mostra sul sito il testo italiano.
3. Elenchi (punti di forza, partner, foto della gallery, tappe della storia …): **Aggiungi**, **▲▼** per l'ordine, cestino per eliminare – solo nella scheda Italiano; le traduzioni seguono automaticamente.
4. **Immagini**: «Scegli immagine» apre la libreria con le immagini del sito e quelle caricate in *Media*.
5. **Salva bozza**: le modifiche restano interne. Più persone possono preparare modifiche su pagine diverse.
6. **Anteprima**: crea una versione di prova del sito con tutte le bozze (link «Apri anteprima», circa 1–3 minuti).
7. **Pubblica modifiche**: il sito viene ricostruito con le bozze (circa 1–3 minuti). Ogni pubblicazione crea una **versione**.
8. **Versioni**: ogni stato pubblicato si può riportare in bozza e ripubblicare – nulla va perso.

**Partner**: in *Contenuti → Partner e marchi* (nome, logo, sito, tipo/categoria, testo, ordine, «Visibile sul sito»). Inserire solo partnership confermate dall'azienda.
**Gallery**: categorie disponibili anche *Rimorchi e semirimorchi*, *Il nostro team*, *Al lavoro*; una categoria compare sul sito solo se contiene foto.
**Notizie**: *Contenuti → Notizie*: data, titolo, riassunto, testo, immagine, «Pubblicata». La pagina *Notizie* e il link nel piè di pagina compaiono dalla prima notizia pubblicata.
**Pagine aggiuntive**: *Contenuti → Pagine aggiuntive*: indirizzo (es. `trasporto-frigo` → /trasporto-frigo/), titolo, introduzione, immagine, sezioni con testo e immagine, link nel piè di pagina facoltativo. Indirizzi già usati dal sito non sono ammessi.
Nei testi: una riga vuota separa i paragrafi, `**parola**` scrive in grassetto, `[testo](https://…)` crea un link.

---

## 11. Media

Libreria di foto, PDF e video del sito. Trascinare i file nella zona di caricamento oppure sceglierli dal computer.

- **Foto** (JPG, PNG, WEBP): vengono ridimensionate e ottimizzate automaticamente nel browser in più formati (WebP e JPEG, fino a 2400 px) – il sito carica sempre la dimensione adatta.
- **PDF e video MP4**: fino a 5 MB (video più grandi: tramite Vecom Design o YouTube).
- Per ogni file: testo alternativo e didascalia IT/DE/EN, categoria, indicazione **«Immagine generata/visualizzazione»** – queste immagini vengono contrassegnate sul sito. Pubblicare solo foto reali dell'azienda come foto.
- Un file usato nei contenuti non può essere eliminato (il sistema indica dove è usato).

---

## 12. Vecom Service Center

- **Richieste di supporto** (tutti gli utenti): domanda o segnalazione a Vecom Design con priorità; arriva per e-mail a Vecom Design (se la posta è configurata) e come notifica. Lo stato e la risposta sono visibili nella richiesta.
- **Documentazione**: questo manuale e i contatti di Vecom Design; stato del contratto di assistenza. Servizi a pagamento solo secondo accordo scritto.
- Solo per Vecom Design: **stato del sistema** (database, configurazione, ultimo backup), **registro errori**, **backup** (backup manuale, download, ripristino con conferma «RIPRISTINA» – prima viene salvata una copia di sicurezza).

---

## 13. Utenti e ruoli *(Direzione / Vecom Design)*

- **Invita utente**: nome, e-mail, ruolo, sede (vuota = tutte le sedi), lingua. Il sistema crea il link di invito (inviato anche per e-mail se la posta è configurata).
- **Sospendi / Riattiva**, **Nuovo link di accesso** (password dimenticata), **Azzera 2FA** (telefono perso).
- **Ruoli predefiniti**: Direzione, Disposizione, Gestione del personale, Gestione magazzino, Redazione sito web, Vecom Design (amministratore tecnico). Si possono creare **ruoli propri** scegliendo i permessi. Nessuno può assegnare permessi che non possiede.

Tutti i permessi sono controllati sul server, non solo nell'interfaccia.

---

## 14. Impostazioni *(Direzione / Vecom Design)*

- **Dati aziendali**: compaiono nel PDF dei preventivi (inserire solo dati confermati: REA, PEC, capitale sociale ecc.).
- **Preventivi**: prefisso, IVA predefinita, validità, condizioni di pagamento, note IVA disponibili, note standard.
- **Posta (SMTP)**: server, porta, utente e password della casella di Cavaleri (la password viene salvata cifrata). Pulsante *Invia e-mail di prova*.
- **Notifiche**: indirizzi e-mail della disposizione per Caltanissetta e Catania (ricevono le nuove richieste della propria sede), conferma di ricezione automatica al cliente.
- **Carriere**: periodo di conservazione delle candidature (mesi) ed e-mail per l'avviso di nuove candidature.

---

## 15. Registro attività *(Direzione / Vecom Design)*

Ogni operazione rilevante (accessi, modifiche, approvazioni, invii, download di documenti, impostazioni) viene registrata con data, utente e indirizzo IP. Il registro non si può modificare.

---

## 16. Protezione dei dati

- I dati sono salvati nel database del progetto Netlify di Cavaleri. La regione di conservazione e il contratto per il trattamento dei dati (DPA) con Netlify vanno indicati nell'informativa privacy prima dell'uso con dati reali.
- Documenti e allegati sono privati: nessun indirizzo pubblico, download solo dopo l'accesso e con il permesso corretto.
- Sicurezza: password cifrate (scrypt), verifica in due passaggi obbligatoria, cookie di sessione protetti, protezione contro richieste esterne (CSRF), blocco dopo tentativi errati, registro attività.
- **Backup automatico ogni notte** (ultimi 30 giorni conservati, compresi flotta, sedi, personale, carriere, contenuti del sito con tutte le versioni e l'elenco dei media; i file stessi restano nell'archivio protetto). Il ripristino viene eseguito da Vecom Design su richiesta.

---

## 17. Assistenza

Vecom Design · kontakt@vecom-design.it

In caso di problemi indichi: pagina, ora, cosa stava facendo e – se possibile – uno screenshot. Non invii mai password o codici di riserva per e-mail o WhatsApp.
