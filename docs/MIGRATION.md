# Migrationsliste www.cavaleri.it → Cavaleri 2.0

Quelle: vollständiger Abzug der Originalseite am 19.12.2026 (7 Seiten, 143 Dateien, Katalog-PDF 24 Seiten), abgelegt unter `Desktop\cavaleri\original-cavaleri.it\` (`INHALT.md`, `STRUKTUR.txt`, `inventar.json`).

## Seiten und Adressen

| Original | Neu | Weiterleitung |
|---|---|---|
| `/`, `/home`, `/index.php` | `/` | 301 |
| `/azienda`, `/azienda.php` | `/azienda/` | 301 |
| `/trasporti`, `/trasporti.php` | `/trasporti/` + 9 Leistungsseiten `/trasporti/<leistung>/` | 301 |
| `/ingrosso-edilizia`, `.php` | `/ingrosso-edilizia/` | 301 |
| `/gallery`, `.php` | `/gallery/` | 301 |
| `/contatti`, `.php` | `/contatti/` + `/preventivo/` | 301 |
| `/privacy-policy` | `/privacy-policy/` (neu geschrieben, die alte war eine fremde Vorlage mit „vetroshop“) | 301 |
| `/cavaleri-srl-catalogo.pdf` | gleiche Adresse | – |
| – | neu: `/flotta/`, `/collegamenti-marittimi/`, `/partner/`, `/note-legali/`, DE `/de/…`, EN `/en/…` | – |

## Inhalte

| Inhalt | Original | Neu |
|---|---|---|
| Firmenname, Anschrift, P.IVA, Telefon 931551/584577, E-Mail | Fußzeile, Kontakt | Kopf/Fuß, Kontakt, strukturierte Daten |
| Drei Geschwister und ihre Rollen | Home, Azienda | Home, Azienda (Direzione), Kontakt |
| Geschichte 1974/1976/1979/2007/2018/2019 | Azienda + Katalog S. 2 | Azienda: interaktive Zeitleiste, Katalogtext ergänzt (Most-Trauben, Weinbergpfähle, „Serradifalco 1989“) |
| ~30 Mitarbeiter, 2.000 m², 30.000 m², h24, Versicherung all risk | Home, Azienda, Trasporti | Kennzahlen, Texte |
| Flotte „80“ / „50“ | Home/Azienda vs. Trasporti | **offen** (siehe OFFENE-PUNKTE.md) |
| Seewege Genova, Ravenna, Livorno, Civitavecchia, Napoli | Home | Karte + Liste + Ablauf |
| Monier seit ~40 Jahren | Home | Home, Partner, Leistungen |
| Astre Italia (Ende 2018), Astre Plus, Bentivoglio, Maddaloni, Palettenverteilung | Trasporti | Partner, Leistung Distribuzione pallet, Karte |
| Leistungen inerti, cereali, rifiuti, carico completo, legname, materiale edile, groupage, deposito, logistica | Trasporti, Azienda | 9 Leistungsseiten |
| 12 Produktgruppen | Ingrosso | Produktkatalog mit 14 Familien (inkl. Katalog: Poroton, Tavelle, Granulati, Porfido, Cubetti) |
| Ausstellung, Beratung, Lieferung auf die Baustelle | Ingrosso | Ingrosso (Servizi) |
| 10 Markenlogos (Wierer, Monier, Laquattro, Colacem, Poroton, La Moderna, Bacchi, Leca, Calcementi Jonici, Unicalce) | Ingrosso (nur Grafik) | Ingrosso + Partner |
| Ansprechpartner Amministrazione/Logistica/Commercio/Deposito | Kontakt | Kontakt (Karten mit Telefon/E-Mail) |
| Angebotsformular (Name, Stadt, E-Mail, Telefon, Abholort, Ziel, Warenart, Maße, Gewicht, Details) | Kontakt | 4-Schritt-Assistent mit allen alten Feldern + Erweiterungen |
| Facebook, Instagram, YouTube | Fuß | Fuß, Kontakt, strukturierte Daten |
| Google-Maps-Eintrag „Cavaleri S.R.L.“ | Kontakt | Kontakt, erst nach Klick geladen (DSGVO) |
| Katalog-PDF | Download | Download (Fuß, Ingrosso) |

## Bilder (alle Originale übernommen)

- 20 Galeriebilder (`gallery/01g–20g`), Seitenbilder (`slider1–3`, `home1–5`, `azienda*`, `trasporti*`, `ingrosso-edilizia*`, `astre-plus`, `contatti`, `footer`), 10 Markenlogos, Originallogo `logo.png` (2397 × 876, freigestellt) → `media/originali/cavaleri-it/`.
- Vom Kunden gelieferte Fotos (Scania-Flotte, Kipper, Auflieger, Einschiffung, Porträts) und das Video vom Betriebshof → `media/originali/fornite/`, `media/originali/video/`.
- Katalogbilder (1974-Foto, Produktbilder) → aus dem PDF ausgeschnitten.
- Doppelte Motive (z. B. `trasporti10` = `gallery/11g`) erscheinen in der Galerie nur einmal in der besten Auflösung.

## Nicht übernommen (mit Grund)

- Text über eine „Villa in stile contemporaneo“ + Telefon 0934 575872 in der Fußzeile: stammt aus einer fremden Vorlage.
- Alte Datenschutzerklärung: fremde Vorlage ohne Firmendaten, verweist auf „vetroshop“ und Google Analytics – ersetzt.
- Iubenda-Cookie-Skripte, jQuery, Owl Carousel, lightGallery: die neue Seite braucht keine Fremdskripte.

## Erweiterung Dezember 2026 – neuer Standort Catania
- Neue Seite `/magazzini-logistica/` (DE `/de/magazzini-logistica/`, EN `/en/magazzini-logistica/`) – kein Gegenstück auf der alten cavaleri.it, daher keine Weiterleitung nötig.
- Startseite: neue Bereiche „Nuova sede – Catania“ (direkt unter dem Kopfbild) und „Due sedi. Una grande rete. Un unico partner.“ (Netzkarte).
- Galerie: neue Kategorie „Nuova sede Catania“ mit den zwei Originalfotos.
- Partner: ASTRE (europäisches Netzwerk) und Serapide Trans ergänzt.
- Anfrage: neuer Typ „Magazzino e logistica“, Standortwahl Caltanissetta/Catania/indifferente.
