# Cavaleri S.r.l. – Website 2.0 (Kunde K-2026-0001, Vecom Design)

Transport- und Logistikunternehmen aus Caltanissetta (Sizilien), Baustoffgroßhandel. Website IT (Standard) / DE / EN.
Ziel-Domain www.cavaleri.it. Diese Fassung liegt im Git-Zweig `v2`; die Vorgängerfassung bleibt auf `main` (Live-Vorschau cavaleri-trasporti.netlify.app) und wird **nicht ohne Uwes Freigabe** ersetzt.

## Befehle
- `python tools/build.py` – Seite nach `dist/` bauen (Inhalte aus `content/*.json`)
- `python tools/vorschau.py` – lokale Vorschau http://localhost:8080 inkl. Formularprüfung (versendet nichts)
- `python tools/bilder.py` – Bilder aus `media/` nach `static/img/` (AVIF/WebP/JPEG); `--pruefen` = Ausschnitte prüfen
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

## Stand 19.12.2026
Alle Seiten in drei Sprachen gebaut und geprüft (Screenshots, Formular Ende-zu-Ende, Verwaltung lädt). Offen: siehe `docs/OFFENE-PUNKTE.md`, Netlify-Einrichtung siehe `docs/INSTALLATION.md`.
