#!/usr/bin/env python3
"""Erstbefüllung: schreibt content/<seite>.json aus tools/seed/{it,de,en}.py.
Danach ist content/ die Quelle (bearbeitet über /admin). Überschreibt nur mit --force."""
import json, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(R, "tools", "seed"))
import it, de, en
SEITEN = ["generale", "home", "marittimo", "trasporti", "magazzini", "flotta", "azienda", "edilizia", "partner", "gallery", "contatti", "preventivo", "legale"]

def pruefe(a, b, pfad):
    """Listen in DE/EN müssen dieselbe Länge haben wie in IT (Zuordnung über die Position)."""
    if isinstance(a, dict) and isinstance(b, dict):
        for k, v in b.items():
            if k not in a: raise SystemExit(f"Unbekannter Schlüssel {pfad}.{k}")
            pruefe(a[k], v, f"{pfad}.{k}")
    elif isinstance(a, list) and isinstance(b, list) and a and isinstance(a[0], dict):
        if len(a) != len(b): raise SystemExit(f"Länge weicht ab: {pfad} ({len(a)} / {len(b)})")
        for i, (x, y) in enumerate(zip(a, b)): pruefe(x, y, f"{pfad}[{i}]")

os.makedirs(os.path.join(R, "content"), exist_ok=True)
for s in SEITEN:
    ziel = os.path.join(R, "content", s + ".json")
    if os.path.exists(ziel) and "--force" not in sys.argv:
        print("vorhanden, unverändert:", s); continue
    daten = {"it": getattr(it, s), "de": getattr(de, s), "en": getattr(en, s)}
    pruefe(daten["it"], daten["de"], s + ".de"); pruefe(daten["it"], daten["en"], s + ".en")
    json.dump(daten, open(ziel, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("geschrieben:", s)
