# Cavaleri S.r.l. – Website 2.0 (Kunde K-2026-0001, Vecom Design)

Transport- und Logistikunternehmen aus Caltanissetta (Sizilien), Baustoffgroßhandel. Website IT (Standard) / DE / EN.
Ziel-Domain www.cavaleri.it. Diese Fassung liegt im Git-Zweig `v2`; die Vorgängerfassung bleibt auf `main` (Live-Vorschau cavaleri-trasporti.netlify.app) und wird **nicht ohne Uwes Freigabe** ersetzt.

## Befehle
- `python tools/build.py` – Seite nach `dist/` bauen (Inhalte aus `content/*.json`)
- `python tools/vorschau.py` – lokale Vorschau http://localhost:8080 inkl. Formularprüfung (versendet nichts)
- `python tools/bilder.py` – Bilder aus `media/` nach `static/img/` (AVIF/WebP/JPEG); `--pruefen` = Ausschnitte prüfen; `--nur name …` = nur diese Bilder
- `python tools/pruefung.py http://localhost:8080 <ordner>` – Screenshots 1440/390, Konsole, Links, Querscrollen
- `python tools/mappa.py <natural-earth.geojson>` – Kartendaten neu erzeugen (nur bei Bedarf)

## Aufbau
- `content/` – alle Texte/Daten, Format `{it:{…}, de:{…}, en:{…}}`; Struktur (Bilder, IDs, Nummern) nur in `it`, DE/EN nur Texte (Listen nach Position)
- `src/css/site.css`, `src/js/site.js` – Design-System und Interaktion (keine Fremdbibliotheken)
- `admin/` – Decap CMS (Verwaltung), `config.yml` mit YAML-Bausteinen (Build löst sie auf)
- `netlify/functions/preventivo.mjs` – Angebotsanfragen: Prüfung, Spam-Schutz, Netlify Forms + optional SMTP
- `media/` – Originale (cavaleri.it, gelieferte Fotos, Katalog, KI-Visualisierungen) · `static/` – ausgelieferte Dateien
- `docs/` – INSTALLATION, MIGRATION (Migrationsliste), OFFENE-PUNKTE (Freigaben), GUIDA-GESTIONE (IT, für Cavaleri)

## Regeln
- Keine erfundenen Zahlen, Partner, Fahrzeugdaten, Fahrpläne, Preise. Offenes → `docs/OFFENE-PUNKTE.md`.
- KI-Bilder tragen im Manifest `herkunft: visual` und werden automatisch als „Visualizzazione grafica“ gekennzeichnet; nie in die Galerie.
- Nur das Originallogo (`media/originali/cavaleri-it/logo.png`).
- DSGVO: keine Cookies, keine Fremdskripte, Google Maps erst nach Klick.
- Design: hell, Cavaleri-Blau #0b428c, Navy-Schrift, rote Schaltfläche nur für „Preventivo“, Schrift Archivo (lokal).

## Standorte
- Zwei Standorte: Caltanissetta (Sitz) und Catania (neu, Dezember 2026). Daten in `content/generale.json` → `sedi`; Startseite `home.catania` + `home.rete_sedi` (Netzkarte), eigene Seite `content/magazzini.json` → `/magazzini-logistica/`.
- Catania: **keine Adresse, Fläche oder Kapazität** veröffentlichen, solange Cavaleri sie nicht bestätigt (siehe OFFENE-PUNKTE).
- Anfrageassistent: Typ `logistica` mit Standortwahl (`sede`), Prüfung in `preventivo.mjs` und `vorschau.py` gleich halten.

## Stand 19.12.2026
Alle Seiten in drei Sprachen gebaut und geprüft (Screenshots, Formular Ende-zu-Ende, Verwaltung lädt). Offen: siehe `docs/OFFENE-PUNKTE.md`, Netlify-Einrichtung siehe `docs/INSTALLATION.md`.

## Business Center (/gestione/)
- Server: `netlify/functions/api.mjs` (Router `/api/v1/*`), Logik in `netlify/server/` (db, sicurezza, accesso, http, archivio, posta, pdf, backup, rotte/*). Datenbank: Netlify Database, Migrationen in `netlify/database/migrations/` – **angewendete Migrationen nie ändern**, nur neue anhängen.
- Oberfläche: `src/gestione/` (Preact + htm ohne Build, Texte IT/DE/EN in `js/i18n.js`), öffentliche Angebotsseite `src/offerta/`. `tools/build.py` kopiert beides nach `dist/`.
- Lokal: `node tools/dev.mjs` (eigene Datenbank in `~/.cavaleri-gestione-locale/` außerhalb von OneDrive, nichts wird verschickt; mit Strg+C beenden, nicht hart abbrechen), Erstzugang `node tools/gestione-invito.mjs http://localhost:8090 <email> "<Name>"`.
- Tests: `node tests/api.test.mjs` (muss grün sein vor jedem Deploy).
- Handbuch für Cavaleri: `docs/MANUALE-BUSINESS-CENTER.md`; Plan und Stand: `docs/BUSINESS-PLAN.md`.

## Website-Inhalte seit Etappe 3 (wichtig)
- Im Betrieb liegen die Inhalte in der **Datenbank** (Tabelle `contenuti`, mit Versionen). `content/*.json` ist nur noch Ausgangsstand (erste Übernahme) und Rückfall ohne Business Center. Änderungen an `content/*.json` erscheinen online NICHT mehr, sobald `CAV_EXPORT_TOKEN` gesetzt ist – Inhalte im Business Center ändern (oder neue Felder: `admin/config.yml` erweitern → `src/gestione/schema.json` wird beim Build erzeugt, Build-Code mit `.get()` robust halten).
- Build: `node tools/esporta-contenuti.mjs && python3 tools/build.py` (holt veröffentlichte Inhalte über `/api/v1/interno/esporta`; Vorschau-Zweig `anteprima` holt Entwürfe). Medien der Bibliothek: Namen `m-…`, ausgeliefert über `netlify/functions/media.mjs` unter `/m/`.
- Decap CMS ist abgeschaltet (`/admin/` → `/gestione/`). `admin/config.yml` bleibt die Feldbeschreibung.
- Lokale Vorschau: „Veröffentlichen“ baut `dist/` neu, „Anteprima“ baut `dist-anteprima/` (Port 8091). Sauber beenden: POST `/__stop` mit Kopf `x-cav-stop` (Datei `stop` im Datenordner) oder Strg+C.

## Netlify (seit 20.12.2026 eingerichtet)
- Projekt `cavaleri-trasporti-v2` ist mit GitHub verbunden (`v2` = Produktion, `anteprima` = Vorschau); `CAV_EXPORT_TOKEN` ist gesetzt → Inhalte kommen aus der Datenbank.
- Ein Push baut NICHT automatisch. Nach Code-Änderungen: `business` → `v2` und `anteprima` pushen, dann `..\_einrichtung\netlify-einrichten.ps1 -Schritt build` (≈ 15 Credits je Produktions-Deploy, Vorschau kostenlos).
- Vorschau-Deploys sind nur lesend (api.mjs/preventivo.mjs prüfen `ctx.deploy.context`; build.py schreibt `_redirects` für `/gestione/`, `/offerta/`).
- Neue Umgebungsvariablen brauchen einen neuen Deploy, bevor Funktionen sie sehen. Free-Plan: keine Scope-Auswahl, keine „secret“-Markierung.

## Startseite (seit 20.12.2026 nach Uwes Vorlage)
- Aufmacher `hero_2027`, Karte `mappa_hero` (Häfen/Strecken in `HX_PORTI`/`HX_ROTTE`, Italien leicht in die Breite gezogen wie in der Vorlage), Sedi `sedi_hub`; Inhalte in `content/home.json` → `vetrina`.
- Neue Inhaltsfelder werden über den Datenbankstand gelegt (`unisci` in `netlify/server/rotte/contenuti.mjs` und in `tools/esporta-contenuti.mjs`) – Änderungen der Mitarbeitenden bleiben erhalten.

