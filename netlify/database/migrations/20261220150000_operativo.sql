-- Cavaleri Business Center – Etappe 2: Fuhrpark, Standorte, Personal, Karriere
-- Nur ergänzend: keine bestehende Tabelle wird verändert außer Rollenrechten und Einstellungen.

CREATE TABLE veicoli (
  id                       serial PRIMARY KEY,
  categoria                text NOT NULL DEFAULT 'trattore',  -- trattore | semirimorchio | rimorchio | motrice | furgone | carrello | altro
  marca                    text,
  modello                  text,
  targa                    text,                              -- intern, nie öffentlich
  telaio                   text,
  anno                     int,
  euro                     text,
  allestimento             text,                              -- z. B. telonato, ribaltabile, gru, frigo
  portata_kg               int,
  km                       int,
  sede                     text,
  stato                    text NOT NULL DEFAULT 'attivo',    -- attivo | manutenzione | fuori_servizio | dismesso
  scad_revisione           date,
  scad_assicurazione       date,
  scad_bollo               date,
  scad_tachigrafo          date,
  scad_atp                 date,
  prossima_manutenzione    date,
  prossima_manutenzione_km int,
  note                     text,
  pubblico                 boolean NOT NULL DEFAULT false,
  pubblico_titolo          jsonb NOT NULL DEFAULT '{}',       -- {it,de,en}
  pubblico_testo           jsonb NOT NULL DEFAULT '{}',
  foto_id                  int,                               -- documenti.id (Bild, nur bei pubblico sichtbar)
  creato_il                timestamptz NOT NULL DEFAULT now(),
  aggiornato_il            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX veicoli_stato ON veicoli (stato);

CREATE TABLE manutenzioni (
  id          serial PRIMARY KEY,
  veicolo_id  int NOT NULL REFERENCES veicoli(id) ON DELETE CASCADE,
  data        date NOT NULL,
  tipo        text NOT NULL DEFAULT 'manutenzione',  -- manutenzione | riparazione | revisione | pneumatici | altro
  km          int,
  officina    text,
  costo       numeric(12,2),
  descrizione text,
  utente_id   int REFERENCES utenti(id) ON DELETE SET NULL,
  creato_il   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX manutenzioni_veicolo ON manutenzioni (veicolo_id, data DESC);

CREATE TABLE sedi (
  id                 serial PRIMARY KEY,
  chiave             text UNIQUE NOT NULL,
  nome               text NOT NULL,
  indirizzo          text,
  cap                text,
  citta              text,
  provincia          text,
  telefono           text,
  email              text,
  referente          text,
  orari              jsonb NOT NULL DEFAULT '{}',   -- {it,de,en}
  servizi            jsonb NOT NULL DEFAULT '[]',
  note_interne       text,
  pubblico_contatti  boolean NOT NULL DEFAULT false, -- Kontaktangaben dürfen auf der Website erscheinen
  aggiornato_il      timestamptz NOT NULL DEFAULT now()
);
-- Nur bestätigte Angaben der bestehenden Website; Catania ohne Adresse/Zeiten (noch nicht bestätigt)
INSERT INTO sedi (chiave, nome, indirizzo, cap, citta, provincia, telefono, email, orari, pubblico_contatti) VALUES
 ('caltanissetta', 'Sede di Caltanissetta', 'Via Empedocle 6 – Zona Industriale', '93100', 'Caltanissetta', 'CL', '+39 0934 931551', 'info@cavaleri.it',
  '{"it":"Lunedì – venerdì, 8:00 – 18:00","de":"Montag – Freitag, 8:00 – 18:00 Uhr","en":"Monday – Friday, 8:00 am – 6:00 pm"}', true),
 ('catania', 'Sede di Catania', NULL, NULL, 'Catania', 'CT', NULL, NULL, '{}', false);

CREATE TABLE dipendenti (
  id                      serial PRIMARY KEY,
  nome                    text NOT NULL,
  cognome                 text,
  funzione                text,
  reparto                 text,                       -- amministrazione | disposizione | autisti | magazzino | officina | commerciale | altro
  sede                    text,
  telefono                text,
  email                   text,
  data_assunzione         date,
  patenti                 text,                       -- z. B. "CE, CQC, ADR"
  scad_patente            date,
  scad_cqc                date,
  scad_carta_tachigrafica date,
  scad_adr                date,
  note_interne            text,
  attivo                  boolean NOT NULL DEFAULT true,
  utente_id               int REFERENCES utenti(id) ON DELETE SET NULL,
  creato_il               timestamptz NOT NULL DEFAULT now(),
  aggiornato_il           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE posizioni (
  id              serial PRIMARY KEY,
  titolo          jsonb NOT NULL DEFAULT '{}',     -- {it,de,en}
  descrizione     jsonb NOT NULL DEFAULT '{}',
  requisiti       jsonb NOT NULL DEFAULT '{}',
  offerta         jsonb NOT NULL DEFAULT '{}',
  sede            text,
  tipo_contratto  text,                            -- tempo_indeterminato | tempo_determinato | stagionale | apprendistato | altro
  attiva          boolean NOT NULL DEFAULT false,
  pubblicata_il   timestamptz,
  scade_il        date,
  creato_da       int REFERENCES utenti(id) ON DELETE SET NULL,
  creato_il       timestamptz NOT NULL DEFAULT now(),
  aggiornato_il   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE candidature (
  id             serial PRIMARY KEY,
  posizione_id   int REFERENCES posizioni(id) ON DELETE SET NULL,   -- NULL = candidatura spontanea
  nome           text NOT NULL,
  email          text NOT NULL,
  telefono       text,
  lingua         text NOT NULL DEFAULT 'it',
  messaggio      text,
  stato          text NOT NULL DEFAULT 'nuova',   -- nuova | in_valutazione | colloquio | assunta | scartata | ritirata
  valutazione    int,
  note_interne   text,
  consenso_il    timestamptz NOT NULL,
  conserva_fino  date NOT NULL,
  creato_il      timestamptz NOT NULL DEFAULT now(),
  aggiornato_il  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX candidature_stato ON candidature (stato, creato_il DESC);

-- Begrenzung öffentlicher Formulare (Hash statt IP)
CREATE TABLE limiti (
  chiave  text NOT NULL,
  il      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX limiti_chiave ON limiti (chiave, il);

-- Fristen-Erinnerungen nur einmal je Objekt, Frist und Stufe
CREATE TABLE promemoria_inviati (
  chiave  text PRIMARY KEY,
  il      timestamptz NOT NULL DEFAULT now()
);

INSERT INTO impostazioni (chiave, valore) VALUES ('carriere', '{"conservazione_mesi":12,"email_notifica":""}') ON CONFLICT (chiave) DO NOTHING;
