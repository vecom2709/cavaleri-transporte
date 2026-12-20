-- Cavaleri Business Center – Grundschema (Etappe 1)
-- Regel: Migrationen werden nie geändert, nur ergänzt.

CREATE TABLE ruoli (
  id          serial PRIMARY KEY,
  chiave      text UNIQUE NOT NULL,
  nome        jsonb NOT NULL,                 -- {"it":"…","de":"…","en":"…"}
  permessi    jsonb NOT NULL DEFAULT '[]',     -- ["preventivi.vedi", …] oder ["*"]
  sistema     boolean NOT NULL DEFAULT false,  -- vordefinierte Rollen nicht löschbar
  creato_il   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE utenti (
  id              serial PRIMARY KEY,
  email           text UNIQUE NOT NULL,
  nome            text NOT NULL,
  ruolo_id        int NOT NULL REFERENCES ruoli(id),
  sede            text,                         -- null = alle Standorte
  lingua          text NOT NULL DEFAULT 'it',
  stato           text NOT NULL DEFAULT 'invitato', -- invitato | attivo | sospeso
  password_hash   text,
  totp_segreto    text,                         -- verschlüsselt
  totp_attivo     boolean NOT NULL DEFAULT false,
  totp_ultimo     bigint,                       -- zuletzt verwendetes Zeitfenster (gegen Wiederverwendung)
  codici_riserva  jsonb NOT NULL DEFAULT '[]',  -- Hashes der Ersatzcodes
  tentativi_falliti int NOT NULL DEFAULT 0,
  bloccato_fino   timestamptz,
  ultimo_accesso  timestamptz,
  creato_il       timestamptz NOT NULL DEFAULT now(),
  aggiornato_il   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessioni (
  id          text PRIMARY KEY,                 -- SHA-256 des Cookie-Tokens
  utente_id   int NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  mfa_ok      boolean NOT NULL DEFAULT false,
  creata_il   timestamptz NOT NULL DEFAULT now(),
  scade_il    timestamptz NOT NULL,
  ultimo_uso  timestamptz NOT NULL DEFAULT now(),
  ip          text,
  agente      text
);
CREATE INDEX sessioni_utente ON sessioni(utente_id);

CREATE TABLE inviti (
  id          text PRIMARY KEY,                 -- SHA-256 des Tokens
  utente_id   int NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  tipo        text NOT NULL DEFAULT 'invito',   -- invito | reset
  scade_il    timestamptz NOT NULL,
  usato_il    timestamptz,
  creato_il   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tentativi_accesso (
  id      bigserial PRIMARY KEY,
  email   text,
  ip      text,
  ok      boolean NOT NULL,
  il      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tentativi_il ON tentativi_accesso(il);

CREATE TABLE registro (
  id          bigserial PRIMARY KEY,
  il          timestamptz NOT NULL DEFAULT now(),
  utente_id   int REFERENCES utenti(id) ON DELETE SET NULL,
  azione      text NOT NULL,
  entita      text,
  entita_id   text,
  dettagli    jsonb,
  ip          text
);
CREATE INDEX registro_il ON registro(il DESC);
CREATE INDEX registro_entita ON registro(entita, entita_id);

CREATE TABLE impostazioni (
  chiave      text PRIMARY KEY,
  valore      jsonb NOT NULL,
  aggiornato_il timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifiche (
  id          bigserial PRIMARY KEY,
  utente_id   int NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  tipo        text NOT NULL,
  titolo      text NOT NULL,
  testo       text,
  link        text,
  creata_il   timestamptz NOT NULL DEFAULT now(),
  letta_il    timestamptz
);
CREATE INDEX notifiche_utente ON notifiche(utente_id, letta_il);

CREATE TABLE clienti (
  id              serial PRIMARY KEY,
  tipo            text NOT NULL DEFAULT 'azienda', -- azienda | privato
  ragione_sociale text,
  nome            text,                           -- Ansprechperson bzw. Privatperson
  piva            text,
  codice_fiscale  text,
  sdi             text,
  pec             text,
  email           text,
  telefono        text,
  indirizzo       text,
  cap             text,
  citta           text,
  provincia       text,
  paese           text DEFAULT 'IT',
  lingua          text NOT NULL DEFAULT 'it',
  etichette       jsonb NOT NULL DEFAULT '[]',
  note            text,
  archiviato      boolean NOT NULL DEFAULT false,
  creato_da       int REFERENCES utenti(id) ON DELETE SET NULL,
  creato_il       timestamptz NOT NULL DEFAULT now(),
  aggiornato_il   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX clienti_ricerca ON clienti (lower(coalesce(ragione_sociale,'') || ' ' || coalesce(nome,'') || ' ' || coalesce(email,'') || ' ' || coalesce(piva,'')));

CREATE TABLE contatti (
  id          serial PRIMARY KEY,
  cliente_id  int NOT NULL REFERENCES clienti(id) ON DELETE CASCADE,
  nome        text NOT NULL,
  ruolo       text,
  telefono    text,
  email       text,
  note        text,
  creato_il   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE comunicazioni (
  id          bigserial PRIMARY KEY,
  cliente_id  int REFERENCES clienti(id) ON DELETE CASCADE,
  utente_id   int REFERENCES utenti(id) ON DELETE SET NULL,
  tipo        text NOT NULL,                    -- nota | chiamata | email | whatsapp | sistema
  testo       text NOT NULL,
  rif_tipo    text,                             -- richiesta | preventivo
  rif_id      int,
  il          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comunicazioni_cliente ON comunicazioni(cliente_id, il DESC);

CREATE TABLE documenti (
  id          serial PRIMARY KEY,
  ambito      text NOT NULL,                    -- cliente | richiesta | preventivo | …
  ambito_id   int NOT NULL,
  nome        text NOT NULL,
  mime        text NOT NULL,
  byte        int NOT NULL,
  chiave_blob text NOT NULL UNIQUE,
  caricato_da int REFERENCES utenti(id) ON DELETE SET NULL,
  creato_il   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX documenti_ambito ON documenti(ambito, ambito_id);

CREATE TABLE richieste (
  id            serial PRIMARY KEY,
  rif           text UNIQUE NOT NULL,
  tipo          text NOT NULL,                  -- trasporto | logistica | edilizia | contatto
  sede          text,                           -- caltanissetta | catania | indifferente
  stato         text NOT NULL DEFAULT 'nuova',  -- nuova | in_lavorazione | preventivo | chiusa | archiviata
  priorita      text NOT NULL DEFAULT 'normale',
  assegnata_a   int REFERENCES utenti(id) ON DELETE SET NULL,
  cliente_id    int REFERENCES clienti(id) ON DELETE SET NULL,
  nome          text,
  azienda       text,
  email         text,
  telefono      text,
  lingua        text NOT NULL DEFAULT 'it',
  dati          jsonb NOT NULL DEFAULT '{}',
  fonte         text NOT NULL DEFAULT 'sito',   -- sito | manuale | telefono | email
  note_interne  text,
  creata_il     timestamptz NOT NULL DEFAULT now(),
  aggiornata_il timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX richieste_stato ON richieste(stato, creata_il DESC);

CREATE TABLE preventivi (
  id              serial PRIMARY KEY,
  numero          text UNIQUE NOT NULL,
  anno            int NOT NULL,
  progressivo     int NOT NULL,
  cliente_id      int REFERENCES clienti(id) ON DELETE SET NULL,
  richiesta_id    int REFERENCES richieste(id) ON DELETE SET NULL,
  stato           text NOT NULL DEFAULT 'bozza', -- bozza | da_approvare | approvato | inviato | accettato | rifiutato | scaduto | annullato
  lingua          text NOT NULL DEFAULT 'it',
  sede            text,
  oggetto         text,
  trasporto       jsonb NOT NULL DEFAULT '{}',
  righe           jsonb NOT NULL DEFAULT '[]',
  maggiorazioni   jsonb NOT NULL DEFAULT '[]',
  sconto_perc     numeric(5,2) NOT NULL DEFAULT 0,
  iva_perc        numeric(5,2) NOT NULL DEFAULT 22,
  iva_nota        text,
  imponibile      numeric(12,2) NOT NULL DEFAULT 0,
  iva             numeric(12,2) NOT NULL DEFAULT 0,
  totale          numeric(12,2) NOT NULL DEFAULT 0,
  pagamento       text,
  validita_giorni int NOT NULL DEFAULT 30,
  valido_fino     date,
  note            text,
  note_interne    text,
  token_pubblico  text UNIQUE,
  creato_da       int REFERENCES utenti(id) ON DELETE SET NULL,
  approvato_da    int REFERENCES utenti(id) ON DELETE SET NULL,
  approvato_il    timestamptz,
  inviato_il      timestamptz,
  risposta_il     timestamptz,
  risposta_nome   text,
  risposta_ip     text,
  risposta_nota   text,
  creato_il       timestamptz NOT NULL DEFAULT now(),
  aggiornato_il   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (anno, progressivo)
);
CREATE INDEX preventivi_stato ON preventivi(stato, creato_il DESC);

CREATE TABLE preventivi_eventi (
  id            bigserial PRIMARY KEY,
  preventivo_id int NOT NULL REFERENCES preventivi(id) ON DELETE CASCADE,
  utente_id     int REFERENCES utenti(id) ON DELETE SET NULL,
  evento        text NOT NULL,
  dettagli      jsonb,
  il            timestamptz NOT NULL DEFAULT now()
);

-- Vordefinierte Rollen (anpassbar; "*" = alle Rechte)
INSERT INTO ruoli (chiave, nome, permessi, sistema) VALUES
 ('superadmin', '{"it":"Vecom Design – amministratore tecnico","de":"Vecom Design – technischer Administrator","en":"Vecom Design – technical administrator"}', '["*"]', true),
 ('direzione', '{"it":"Direzione","de":"Geschäftsleitung","en":"Management"}',
  '["panoramica","richieste.vedi","richieste.modifica","clienti.vedi","clienti.modifica","clienti.esporta","preventivi.vedi","preventivi.modifica","preventivi.approva","preventivi.invia","utenti.gestisci","impostazioni.modifica","registro.vedi","flotta.vedi","flotta.modifica","sedi.vedi","sedi.modifica","personale.vedi","personale.modifica","carriere.gestisci","contenuti.modifica","media.gestisci"]', true),
 ('disposizione', '{"it":"Disposizione","de":"Disposition","en":"Dispatch"}',
  '["panoramica","richieste.vedi","richieste.modifica","clienti.vedi","clienti.modifica","clienti.esporta","preventivi.vedi","preventivi.modifica","preventivi.invia","flotta.vedi","flotta.modifica","sedi.vedi"]', true),
 ('personale', '{"it":"Gestione del personale","de":"Personalverwaltung","en":"HR"}',
  '["panoramica","personale.vedi","personale.modifica","carriere.gestisci"]', true),
 ('magazzino', '{"it":"Gestione magazzino","de":"Lagerverwaltung","en":"Warehouse"}',
  '["panoramica","richieste.vedi","richieste.modifica","clienti.vedi","preventivi.vedi","preventivi.modifica","preventivi.invia","sedi.vedi","sedi.modifica"]', true),
 ('redazione', '{"it":"Redazione sito web","de":"Webseitenredaktion","en":"Website editor"}',
  '["panoramica","contenuti.modifica","media.gestisci"]', true);

INSERT INTO impostazioni (chiave, valore) VALUES
 ('preventivi', '{"prefisso":"CAV","iva_perc":22,"validita_giorni":30,"pagamento":"","iva_note":["Operazione soggetta a IVA 22%"],"note_standard":""}'),
 ('sicurezza', '{"2fa_obbligatoria":true}');
