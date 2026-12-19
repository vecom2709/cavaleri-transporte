# Cavaleri 2.0 – Installations- und Betriebsanleitung

## 1. Lokal ansehen (Windows, Mac, Linux)

Voraussetzung: Python 3.12 oder neuer mit `pip install -r requirements.txt`.

```
python tools/build.py          # baut die Seite nach dist/
python tools/vorschau.py       # http://localhost:8080  (Strg+C beendet)
```

Der Angebotsassistent funktioniert in der Vorschau vollständig (Prüfung, Spam-Schutz, Uploads), **versendet aber nichts**: Anfragen landen in `_anfragen_lokal/` und die Seite sagt das auch.

Neue oder geänderte Fotos in `media/` → `python tools/bilder.py` erzeugt AVIF, WebP und JPEG in allen Breiten (`static/img/`). Bilder, die später über die Verwaltung hochgeladen werden, rechnet der Build selbst um.

## 2. Auf Netlify veröffentlichen

Das bestehende Netlify-Projekt **cavaleri-trasporti** zeigt noch die Vorgängerfassung. Bitte **nicht überschreiben**, bevor Cavaleri die neue Fassung abgenommen hat.

Empfohlener Weg:
1. Repository `vecom2709/cavaleri-transporte` – Zweig `v2` enthält die neue Website (die bisherige bleibt auf `main`).
2. Netlify → Projekt → *Project configuration → Build & deploy → Link repository* → GitHub, Repo wählen. Build-Befehl und Ordner liest Netlify aus `netlify.toml`.
3. *Branch deploys* für `v2` einschalten → Vorschau unter `v2--cavaleri-trasporti.netlify.app`, ohne die Hauptadresse anzufassen.
4. Umgebungsvariablen (*Project configuration → Environment variables*):
   - `FORM_SECRET` – lange zufällige Zeichenkette (Spam-Schutz)
   - `MAIL_TO` – Empfänger der Anfragen (Standard info@cavaleri.it)
   - optional für direkten Versand mit Bestätigung an den Kunden: `SMTP_HOST`, `SMTP_PORT` (465), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` – Zugangsdaten des Firmenpostfachs, **trägt Cavaleri selbst ein**
   - `CMS_BRANCH` – Zweig, den die Verwaltung bearbeitet (Standard `v2`, nach dem Livegang `main`)
5. *Forms*: Formularerkennung einschalten (*Forms → Enable form detection*), danach *Form notifications → Email notification* für das Formular „preventivo“ an die bestätigte Firmenadresse.

## 3. Wie eine Anfrage zugestellt wird

Browser → `/api/preventivo` (Netlify Function) → serverseitige Prüfung (Pflichtfelder, E-Mail, Telefon, Dateityp nach Inhalt, max. 3 Dateien / 4 MB, verstecktes Feld, signierter Zeitstempel, max. 6 Anfragen pro Stunde und Adresse) →
- **immer**: Netlify Forms (E-Mail an die Firma, Ablage mit Anhängen im Netlify-Dashboard, CSV-Export),
- **zusätzlich**, wenn SMTP hinterlegt ist: E-Mail mit Anhängen an `MAIL_TO` und Bestätigung mit Referenznummer an den Kunden.

Der Kunde sieht nach dem Absenden seine Referenznummer (z. B. `CAV-261219-1A2B3`). Kommt keine Zustellung zustande, meldet die Seite einen Fehler mit Telefonnummer – es wird nie ein Erfolg vorgetäuscht.

## 4. Verwaltung (`/admin/`)

Decap CMS, quelloffen, auf dem eigenen Server ausgeliefert. Einrichtung einmalig:
1. GitHub → *Settings → Developer settings → OAuth Apps → New*: Homepage `https://<netlify-adresse>`, Callback `https://api.netlify.com/auth/done`.
2. Netlify → *Project configuration → Access & security → OAuth → Install provider → GitHub* mit Client-ID und Secret.
3. Mitarbeiter von Cavaleri als Mitglieder des Repositorys einladen (Rolle *Write* = bearbeiten; Freigabe/Veröffentlichung über den Redaktionsablauf *Bozza → In revisione → Pronto*).

Was dort gepflegt wird: Firmendaten, Ansprechpartner, Kennzahlen, alle Seitentexte in IT/DE/EN, Kopfbilder, Leistungen, Flotte, Seehäfen, Produkte, Partner und Marken, Galerie und Video, SEO-Titel/Beschreibungen, Rechtstexte, Mediathek, Dokumente (Katalog).

**Sicherung und Wiederherstellung**: jede Änderung ist eine Version im Repository (vollständige Historie). Jede Veröffentlichung ist bei Netlify ein eigener Deploy – *Deploys → älteren Stand → Publish deploy* stellt sofort einen früheren Stand wieder her. Anfragen lassen sich unter *Forms* als CSV sichern.

## 5. Livegang auf www.cavaleri.it

1. Abnahme durch Cavaleri und Uwe.
2. `v2` nach `main` zusammenführen, Netlify-Produktionszweig `main`, `CMS_BRANCH=main`.
3. `INDICIZZA=1` setzen (erst dann erlauben Seiten und robots.txt die Indexierung), `SITE_URL=https://www.cavaleri.it`.
4. Domain bei Netlify hinzufügen, DNS beim bisherigen Anbieter umstellen; HTTPS stellt Netlify automatisch aus.
5. Nach der Umstellung: Sitemap `https://www.cavaleri.it/sitemap.xml` in der Google Search Console einreichen. Die alten Adressen (`/azienda.php` usw.) leiten per 301 weiter.

## 6. Technik in Kürze

- Statische Seiten aus `content/*.json` (`tools/build.py`), kein Framework, keine Fremdskripte, keine Cookies.
- Eigene Schrift Archivo (OFL), eigene Icons, eigene Karte aus Natural Earth (gemeinfrei).
- Bilder AVIF/WebP/JPEG mit `srcset`, Lazy Loading, Dateinamen mit Prüfsumme (1 Jahr Cache).
- Sicherheitskopfzeilen inkl. strenger Content-Security-Policy (`netlify.toml`).
- Mehrsprachig IT/DE/EN mit `hreflang`, Sitemap mit Sprachfassungen, strukturierte Daten (LocalBusiness, Service, BreadcrumbList).
