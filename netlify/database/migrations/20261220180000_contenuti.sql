-- Cavaleri Business Center – Etappe 3: Website-Inhalte, Medien, Veröffentlichungen, Service Center (nur ergänzend)

CREATE TABLE contenuti (
  chiave          text PRIMARY KEY,            -- Dateiname ohne .json (home, generale, partner …)
  pubblicato      jsonb,                       -- veröffentlichter Stand {it,de,en}
  bozza           jsonb,                       -- Entwurf (NULL = keiner)
  versione        int NOT NULL DEFAULT 0,
  bozza_da        int REFERENCES utenti(id) ON DELETE SET NULL,
  bozza_il        timestamptz,
  pubblicato_da   int REFERENCES utenti(id) ON DELETE SET NULL,
  pubblicato_il   timestamptz
);
CREATE TABLE contenuti_versioni (
  id         serial PRIMARY KEY,
  chiave     text NOT NULL,
  versione   int NOT NULL,
  dati       jsonb NOT NULL,
  utente_id  int REFERENCES utenti(id) ON DELETE SET NULL,
  nota       text,
  il         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chiave, versione)
);
CREATE TABLE pubblicazioni (
  id         serial PRIMARY KEY,
  tipo       text NOT NULL,                    -- produzione | anteprima
  stato      text NOT NULL DEFAULT 'richiesta', -- richiesta | avviata | completata | errore | non_configurata
  chiavi     jsonb NOT NULL DEFAULT '[]',
  nota       text,
  utente_id  int REFERENCES utenti(id) ON DELETE SET NULL,
  dettagli   jsonb,
  il         timestamptz NOT NULL DEFAULT now(),
  fine_il    timestamptz
);
CREATE TABLE media (
  id              serial PRIMARY KEY,
  nome            text UNIQUE NOT NULL,        -- Name für Inhalte, z. B. m-7f3a9c (Präfix m-)
  tipo            text NOT NULL,               -- immagine | pdf | video
  nome_originale  text,
  titolo          jsonb NOT NULL DEFAULT '{}', -- Alternativtext {it,de,en}
  didascalia      jsonb NOT NULL DEFAULT '{}',
  categoria       text,
  larghezza       int,
  altezza         int,
  varianti        jsonb NOT NULL DEFAULT '[]', -- [{w, webp, jpg}] bzw. [{file}]
  byte            int NOT NULL DEFAULT 0,
  generata        boolean NOT NULL DEFAULT false, -- KI-/Visualisierung: wird auf der Website gekennzeichnet
  creato_da       int REFERENCES utenti(id) ON DELETE SET NULL,
  creato_il       timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE supporto (
  id            serial PRIMARY KEY,
  oggetto       text NOT NULL,
  testo         text NOT NULL,
  priorita      text NOT NULL DEFAULT 'normale', -- bassa | normale | alta | urgente
  stato         text NOT NULL DEFAULT 'aperta',  -- aperta | in_lavorazione | risolta | chiusa
  pagina        text,
  utente_id     int REFERENCES utenti(id) ON DELETE SET NULL,
  risposta      text,
  creato_il     timestamptz NOT NULL DEFAULT now(),
  aggiornato_il timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE errori (
  id       bigserial PRIMARY KEY,
  il       timestamptz NOT NULL DEFAULT now(),
  metodo   text,
  percorso text,
  messaggio text,
  dettagli text
);
CREATE INDEX errori_il ON errori (il DESC);

INSERT INTO impostazioni (chiave, valore) VALUES ('servizio', '{"contratto":"","email_supporto":"kontakt@vecom-design.it"}') ON CONFLICT (chiave) DO NOTHING;
