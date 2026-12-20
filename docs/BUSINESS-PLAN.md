# Cavaleri Business Upgrade 2.0 – Bestandsanalyse und Umsetzungsplan

Stand: 20.12.2026 · Auftrag: „Cavaleri Business Upgrade 2.0“ (Vecom Design) · Entscheidungen von Uwe am 20.12.2026:
Netlify + Netlify Database · Website-Inhalte und Verwaltung in **einem** Programm · E-Mail über das Postfach von Cavaleri (SMTP) · drei Etappen mit lokaler Vorschau.

## 1. Bestand (vor dem Upgrade)

| Bereich | Stand | Bleibt erhalten |
|---|---|---|
| Website | Statischer Generator (`tools/build.py`), 71 Seiten IT/DE/EN, Design nach Vorlage, Originallogo | ja – das Upgrade erweitert, ersetzt nichts |
| Inhalte | `content/*.json` (13 Dateien), Bildbibliothek `static/img/bilder.json` (102 Bilder) | ja – wird in Etappe 3 in die Datenbank übernommen, die JSON-Dateien bleiben als Sicherung |
| Verwaltung | Decap CMS unter `/admin` (Anmeldung mit GitHub) | bis Etappe 3 in Betrieb, danach durch das Business Center ersetzt |
| Anfragen | `netlify/functions/preventivo.mjs`: Prüfung, Spamschutz, Netlify Forms, optional SMTP | ja – speichert ab Etappe 1 zusätzlich in der Datenbank |
| Daten | Keine Datenbank. Netlify Forms enthält 1 Testanfrage (CAV-261219-5F09A). | wird übernommen |
| Hosting | Netlify-Projekt `cavaleri-trasporti-v2` (neu), alte Vorschau `cavaleri-trasporti` unverändert | ja |
| Code | GitHub `vecom2709/cavaleri-transporte` (öffentlich), Zweig `v2`; Upgrade im Zweig `business` | Tag `vor-business-upgrade`, Sicherung `_sicherung/cavaleri-2.0_vor-business-upgrade_2026-12-20.zip` |

Bestätigte Fakten, auf denen aufgebaut wird: siehe `content/*.json` und `docs/OFFENE-PUNKTE.md`. **Nicht bestätigt** und daher nirgends vorbelegt: Flottengröße, Fahrzeugdaten, Kennzeichen, Lagerflächen, Adresse und Öffnungszeiten Catania, Ansprechpartner Catania, MwSt.-Sonderfälle, Zahlungsbedingungen.

## 2. Architektur

- **Öffentliche Website** bleibt statisch (schnell, sicher, SEO). Inhalte kommen ab Etappe 3 aus der Datenbank; „Veröffentlichen“ im Business Center baut die Seite neu.
- **Business Center** unter `/gestione/` – eine Anwendung im Browser (Preact + htm, lokal ausgeliefert, keine Fremdserver), Oberfläche IT/DE/EN.
- **Server**: Netlify Functions (`/api/v1/*`), gemeinsamer Code in `netlify/server/`.
- **Datenbank**: Netlify Database (Postgres), Migrationen in `netlify/database/migrations/` – werden bei jedem Deploy automatisch angewendet, nur ergänzend (nie ändern/löschen).
- **Dateien** (Anhänge, Lebensläufe, Fahrzeug- und Mitarbeiterdokumente): Netlify Blobs, nie öffentlich; Download nur über die API mit Berechtigungsprüfung.
- **PDF**: pdf-lib auf dem Server, Originallogo, Schrift Archivo (OFL).
- **E-Mail**: SMTP-Postfach von Cavaleri, Zugangsdaten verschlüsselt in der Datenbank (AES-256-GCM, Schlüssel `CAV_CHIAVE` nur als Umgebungsvariable).
- **WhatsApp**: nur offizielle „Click to chat“-Links (`wa.me`), keine kostenpflichtige API. Firmennummer erst nach Bestätigung durch Cavaleri.

## 3. Sicherheit

- Anmeldung mit E-Mail + Passwort (scrypt), **Zwei-Faktor-Pflicht** (TOTP-App, z. B. Google Authenticator) mit Ersatzcodes.
- Sitzungen als HttpOnly-/Secure-/SameSite=Strict-Cookie, serverseitig gespeichert (nur Hash), Ablauf 12 h, Abmeldung überall möglich.
- Jede Schnittstelle prüft auf dem Server die Berechtigung der Rolle; Standortbindung (Caltanissetta/Catania) möglich.
- Schutz gegen Durchprobieren (Sperre nach 5 Fehlversuchen), CSRF-Schutz (Origin-Prüfung + eigener Header), strenge CSP.
- **Keine Standardpasswörter**: Der erste Zugang (Vecom Design) entsteht über einen einmaligen Einladungslink, den nur Uwe auf seinem PC erzeugt (`node tools/gestione-invito.mjs`).
- Änderungsprotokoll für jede Änderung (wer, was, wann).
- Interne Mitarbeiterdaten erscheinen nie automatisch öffentlich – nur Felder, die ausdrücklich als „öffentlich“ markiert sind.

## 4. Rollen (anpassbar, eigene Rollen möglich)

| Recht | Vecom (Superadmin) | Geschäftsleitung | Disposition | Personal | Lager | Redaktion |
|---|---|---|---|---|---|---|
| Übersicht | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Anfragen ansehen/bearbeiten | ✓ | ✓ | ✓ | – | ✓ (Lager) | – |
| Kunden (CRM), Export | ✓ | ✓ | ✓ | – | ansehen | – |
| Angebote erstellen | ✓ | ✓ | ✓ | – | ✓ | – |
| Angebote **freigeben** | ✓ | ✓ | – | – | – | – |
| Angebote versenden (nur freigegebene) | ✓ | ✓ | ✓ | – | ✓ | – |
| Flotte, Lagerstandorte (Etappe 2) | ✓ | ✓ | ✓ | – | ✓ | – |
| Mitarbeiter, Bewerbungen (Etappe 2) | ✓ | ✓ | – | ✓ | – | – |
| Website-Inhalte, Medien (Etappe 3) | ✓ | ✓ | – | – | – | ✓ |
| Benutzer und Rollen | ✓ | ✓ | – | – | – | – |
| Einstellungen (Firma, MwSt., SMTP) | ✓ | ✓ | – | – | – | – |
| Vecom Service Center (Etappe 3) | ✓ | – | – | – | – | – |

## 5. Etappen

**Etappe 1 – Kern (jetzt):** Datenbank, Anmeldung, Rollen, 2FA, Protokoll · Anfragezentrum (Website-Anfragen inkl. Lager- und allgemeine Anfragen, Dateien, Status, Zuweisung, Standort-Weiterleitung, Eingangsbestätigung, Umwandlung in Kunde/Angebot) · Kundenverwaltung (Kartei, Kontakte, Verlauf, Notizen, Dokumente, Suche, CSV-Export) · Angebote (Nummernkreis, Positionen, Zuschläge/Rabatte, MwSt. einstellbar, Zahlungsbedingungen, Gültigkeit, Vorschau, PDF, Freigabe, E-Mail, WhatsApp-Link, Online-Annahme, Archiv, Duplizieren) · Übersicht, Benachrichtigungen, Einstellungen, nächtliche Sicherung.

**Etappe 2 – Betrieb:** Fuhrpark (Fahrzeuge, Anhänger, Kategorien, Status, Wartung, Dokumente, öffentliche Flottenseite aus der Datenbank) · Lagerstandorte (Ansprechpartner, Öffnungszeiten, Leistungen, Bilder) · Mitarbeiter (Abteilungen, Standorte, geschützte Dokumente, öffentliche Ansprechpartner) · Karriere (Stellen, Bewerbungen mit Lebenslauf, Status) · Partnerkategorien.

**Etappe 3 – Inhalte und Service:** Website-Inhalte in der Datenbank mit Vorschau, Versionen, Wiederherstellung, neue Seiten, Neuigkeiten · Medienverwaltung (Drag & Drop, automatische Optimierung, Zuschnitt, Galerien, Videos, PDF) · Transport-Erlebnis und Galerie-Kategorien laut Auftrag · Vecom Service Center (Systemzustand, Fehlerprotokoll, Sicherungen/Wiederherstellung, Supportanfragen, Versionen, Dokumentation) · Decap CMS wird abgeschaltet.

Jede Etappe: automatische Tests, Screenshots Desktop/Handy, lokale Vorschau für Uwe, danach Veröffentlichung als **Vorschau-Deploy** (kostenlos) und erst nach Freigabe als Produktion.

## 6. Kosten (ehrlich)

Uwes Netlify-Team läuft im **Credit-Modell** (Konto seit 30.08.2026). Kostenloser Plan: 300 Credits pro Monat für alle Projekte des Teams zusammen.

| Verbrauch | Credits |
|---|---|
| Produktions-Deploy (auch jedes „Veröffentlichen“ von Inhalten) | 15 je Deploy |
| Vorschau-/Zweig-Deploys | kostenlos |
| Datenbank-Rechenzeit | 10 je GB-Stunde |
| Funktionen | 10 je GB-Stunde |
| Datenverkehr | 20 je GB |
| Netlify Forms | kostenlos |

Einschätzung: Für Entwicklung und Vorschau reicht der kostenlose Plan. **Für den echten Betrieb** (tägliche Nutzung der Verwaltung, Datenbank, Website-Besucher, Inhaltsänderungen) wird der kostenlose Plan voraussichtlich knapp; sind die Credits aufgebraucht, pausieren die Projekte des Teams bis zum Monatsende. Empfehlung für den Livegang: **Netlify Personal (9 $/Monat, 1.000 Credits)** im Konto von Cavaleri oder Vecom – **nur nach Freigabe**, es wird nichts automatisch gebucht.

Weitere laufende Kosten: keine. SMTP über das vorhandene Postfach von Cavaleri, WhatsApp nur über kostenlose Links, keine externen Dienste.

## 7. Benötigte Zugangsdaten / Angaben (trägt Cavaleri selbst ein oder bestätigt)

- SMTP des Firmenpostfachs (Server, Port, Benutzer, Passwort, Absender) – Eingabe direkt im Business Center unter Einstellungen.
- E-Mail-Adresse(n) der Disposition je Standort für Benachrichtigungen.
- MwSt.-Satz und Sonderfälle (Standard Italien 22 %, Reverse Charge/Ausfuhr nur nach Bestätigung des Steuerberaters).
- Zahlungsbedingungen und Gültigkeitsdauer für Angebote.
- Firmendaten für das PDF: REA, PEC, Gesellschaftskapital (fehlen bisher).
- WhatsApp-Nummer der Firma (erst nach Bestätigung).
- Liste der Mitarbeiter mit Rollen für die Zugänge.

## 8. Stand Etappe 1 (20.12.2026) – umgesetzt und getestet

**Umgesetzt:** Datenbank-Schema (Migration `20261220110000_grundschema.sql`) · Schnittstelle `/api/v1/*` (eine Netlify-Funktion, Rechteprüfung serverseitig je Route) · Erstzugang nur über einmaligen Einladungslink (`tools/gestione-invito.mjs`, Wert `CAV_SETUP`), keine Standardpasswörter · Passwort-Regeln, scrypt, Sperre nach 5 Fehlversuchen, Zwei-Faktor (TOTP) Pflicht mit Schutz gegen Wiederverwendung des Codes, 8 Ersatzcodes · Sitzungscookie HttpOnly/SameSite=Strict, CSRF-Schutz · Rollen mit Berechtigungen, eigene Rollen (niemand vergibt Rechte, die er selbst nicht hat), Standort-Zuordnung · Änderungsprotokoll · Anfragezentrum (Website-Anfragen aller Arten, neues allgemeines Kontaktformular auf der Kontaktseite, manuelle Anfragen, Anhänge privat, Status/Priorität/Zuständigkeit, Standort-Weiterleitung per E-Mail, Eingangsbestätigung, Umwandlung in Kunde und Angebot) · Kundenverwaltung (Kartei, Ansprechpersonen, Verlauf, Dokumente, Archiv, CSV-Export mit Schutz gegen Formeln) · Angebote (Nummernkreis je Jahr, Positionen mit Rabatt, Zuschläge/Abzüge in € oder %, MwSt. und Hinweis einstellbar, Zahlungsbedingungen, Gültigkeit mit automatischem Ablauf, Freigabe-Pflicht vor Versand, PDF mit Originallogo und Entwurfs-Wasserzeichen, E-Mail mit PDF, WhatsApp-Link, öffentliche Ansicht mit digitaler Annahme/Ablehnung, Duplizieren, Verlauf) · Übersicht mit Kennzahlen und Verlauf · Benachrichtigungen · Einstellungen (Firmendaten, Angebote, SMTP verschlüsselt, Benachrichtigungen) · Profil (Passwort, Ersatzcodes, überall abmelden) · Oberfläche IT/DE/EN, Handy-tauglich · nächtliche Sicherung (geplante Funktion, 30 Tage) mit Wiederherstellungs-Werkzeug.

**Prüfung:** `node tests/api.test.mjs` – 42 automatische Prüfungen gegen eine frische Datenbank (Anmeldung, 2FA, Sperre, Rollen 403, Anfrage → Kunde → Angebot → Freigabe → PDF → E-Mail → Online-Annahme, Summen, Export, Protokoll, Sicherung/Wiederherstellung). Oberfläche mit Playwright durchgeklickt (Desktop 1440 px, Handy 390 px, IT/DE), keine Konsolenfehler.

**Lokal ansehen:** `npm install`, `python3 tools/build.py`, `node tools/dev.mjs` → http://localhost:8090/gestione/ ; Erstzugang: `node tools/gestione-invito.mjs http://localhost:8090 <email> "<Name>"` (Link liegt danach als Datei auf dem Desktop). Lokal wird nichts verschickt; E-Mails landen als Datei in `~/.cavaleri-gestione-locale/posta/` (außerhalb von OneDrive, weil die Synchronisierung die lokale Datenbank beschädigt).

**Vor dem Livegang nötig (Freigaben):** Netlify Database im Projekt aktivieren (`netlify database init`/Dashboard) · Umgebungsvariablen `CAV_CHIAVE` (32 Byte, Verschlüsselung SMTP/2FA) und `CAV_SETUP` (einmaliger Einrichtungswert) setzen · Regionsangabe und Auftragsverarbeitungsvertrag (DPA) für die Datenschutzerklärung · SMTP-Daten durch Cavaleri · Entscheidung zum Netlify-Plan (siehe §6).

## 9. Stand Etappe 2 (20.12.2026) – umgesetzt und getestet

**Umgesetzt:** Migration `20261220150000_operativo.sql` (nur ergänzend) · **Fuhrpark** mit Fahrzeugakte, Fristen, Wartungsbuch, Dokumenten und optionaler Veröffentlichung (nur freigegebene Felder, nie Kennzeichen/Fahrgestell/Kilometer/Fristen; Foto nur aus den eigenen Dokumenten des Fahrzeugs) – erscheint auf der Flottenseite als zusätzlicher Bereich, nur wenn Fahrzeuge freigegeben sind · **Standorte** Caltanissetta/Catania mit Kontakt, Öffnungszeiten IT/DE/EN, Leistungen, Dokumenten; Freigabe-Schalter – Catania-Karte der Lager-Seite zeigt freigegebene Angaben zusätzlich · **Personal** intern mit Qualifikationen, Fristen und geschützten Dokumenten (nichts öffentlich) · **Karriere**: Stellen IT/DE/EN, neue Website-Seite *Lavora con noi / Karriere / Careers* (Footer-Link), Bewerbung mit Lebenslauf (PDF/DOC/DOCX, Dateityp-Prüfung, Spamschutz, Anfragegrenze), Bewerbungsverwaltung mit Status und Bewertung, automatische Löschung nach Aufbewahrungsfrist (DSGVO) · **Nachtlauf** zusätzlich: Fristen-Erinnerungen (30/14/7/1/0 Tage, dann wöchentlich, je Stufe einmal) und Bewerbungslöschung · Übersicht mit Fristen und neuen Bewerbungen · Datumswerte ohne Zeitzonen-Verschiebung.

**Bewusst verschoben auf Etappe 3:** Partnerverwaltung und öffentliche Ansprechpartner aus der Personalverwaltung – beides hängt an der Veröffentlichung von Website-Inhalten aus der Datenbank. So gibt es keinen Schalter, der auf der Website nichts bewirkt.

**Prüfung:** `node tests/api.test.mjs` – jetzt 56 Prüfungen (zusätzlich Fahrzeuge, Veröffentlichung ohne Kennzeichen, Standort-Freigabe, Rollen 403 für Personal/Flotte, Fristen-Erinnerungen, Stellen, Bewerbung mit Lebenslauf, Dateityp-Prüfung, Zugriff auf Lebenslauf, Löschung nach Frist). Oberfläche und Website mit Playwright geprüft (Desktop/Handy), keine Konsolenfehler, kein seitliches Scrollen.

## 10. Stand Etappe 3 (20.12.2026) – umgesetzt und getestet

**Umgesetzt:** Migration `20261220180000_contenuti.sql` (nur ergänzend) · **Inhaltsverwaltung** im Business Center: alle 14 Inhaltsdateien der Website, Editor nach der vorhandenen Feldbeschreibung (`admin/config.yml`), IT/DE/EN mit Rückfall auf Italienisch, Listen mit Hinzufügen/Verschieben/Löschen (Übersetzungen laufen mit), Bildwähler (Website-Bilder + Medienbibliothek), Entwurf → **Vorschau** → **Veröffentlichen**, Versionen mit Wiederherstellung, Schutz gegen Skripte in Inhalten · **Medienbibliothek**: Fotos werden im Browser in WebP+JPEG (480–2400 px) umgerechnet (keine zusätzlichen Dienste), PDF/MP4 bis 5 MB, Alternativtext/Bildunterschrift IT/DE/EN, Kennzeichnung generierter Bilder, Löschschutz für verwendete Dateien, Auslieferung unter `/m/` mit Langzeit-Cache · **Partner** pflegbar inkl. „Visibile sul sito“ · **Galerie-Kategorien** laut Auftrag ergänzt (Anhänger, Team, Arbeitsabläufe; nur sichtbar mit Bildern) · **Notizie** (Übersicht + Artikelseiten, NewsArticle-Daten) und **zusätzliche Seiten** (eigene Adresse, Abschnitte, Footer-Link, Schutz vor belegten Adressen) · **Vecom Service Center**: Supportanfragen (alle Benutzer, E-Mail an Vecom), Systemzustand mit Einrichtungs-Check, Fehlerprotokoll (Serverfehler werden automatisch erfasst), Sicherungen (manuell, Download, Wiederherstellung mit Bestätigung und vorheriger Sicherheitskopie), Dokumentation/Handbuch, Vertragsstatus ohne kostenpflichtige Aktivierung · **Decap CMS abgeschaltet** (`/admin/` → `/gestione/`) · Link „Area riservata“ im Footer.

**Veröffentlichung online (Einrichtung nötig, nach Freigabe):** Netlify-Projekt mit dem GitHub-Repository verbinden (Build läuft dann bei Netlify: `node tools/esporta-contenuti.mjs && python3 tools/build.py`) · Umgebungsvariablen `CAV_EXPORT_TOKEN` (≥ 24 Zeichen), `CAV_EXPORT_URL` (Website-Adresse), `CAV_BUILD_HOOK` (Build-Hook Produktion), für die Vorschau Zweig `anteprima` mit Zweig-Deploys + `CAV_BUILD_HOOK_ANTEPRIMA` + `CAV_URL_ANTEPRIMA`, optional Deploy-Benachrichtigung (HTTP POST an `/api/v1/interno/deploy-notifica`, Signatur `CAV_WEBHOOK_SECRET`). Jede Veröffentlichung ist ein Produktions-Deploy (15 Credits); Vorschau-Deploys sind kostenlos.

**Bewusst nicht umgesetzt:** Videos über 5 MB über das Business Center (Grenze der Netlify-Funktionen) – größere Videos über Vecom Design oder YouTube. Zuschnitt von Bildern im Browser (die Website wählt den Ausschnitt per Bildgestaltung; bei Bedarf später).

**Prüfung:** `node tests/api.test.mjs` – jetzt 71 Prüfungen. Lokal durchgespielt: Entwurf → Vorschau (Port 8091 zeigt den Entwurf, die Website noch nicht) → Veröffentlichen (Website neu gebaut, neuer Titel online) – ohne Konsolenfehler.
