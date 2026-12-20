// Ausgangsstand der Website-Inhalte (aus content/*.json) – wird beim ersten Öffnen der Inhaltsverwaltung in die Datenbank übernommen.
import azienda from "../../content/azienda.json" with { type: "json" };
import contatti from "../../content/contatti.json" with { type: "json" };
import edilizia from "../../content/edilizia.json" with { type: "json" };
import flotta from "../../content/flotta.json" with { type: "json" };
import gallery from "../../content/gallery.json" with { type: "json" };
import generale from "../../content/generale.json" with { type: "json" };
import home from "../../content/home.json" with { type: "json" };
import legale from "../../content/legale.json" with { type: "json" };
import magazzini from "../../content/magazzini.json" with { type: "json" };
import marittimo from "../../content/marittimo.json" with { type: "json" };
import notizie from "../../content/notizie.json" with { type: "json" };
import pagine from "../../content/pagine.json" with { type: "json" };
import partner from "../../content/partner.json" with { type: "json" };
import preventivo from "../../content/preventivo.json" with { type: "json" };
import trasporti from "../../content/trasporti.json" with { type: "json" };
export const CONTENUTI_BASE = { azienda, contatti, edilizia, flotta, gallery, generale, home, legale, magazzini, marittimo, notizie, pagine, partner, preventivo, trasporti };
