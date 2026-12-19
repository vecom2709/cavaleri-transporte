# Einmalig: Schrift (Archivo, OFL) und Kartendaten (Natural Earth, gemeinfrei) lokal ablegen.
# Danach lädt die Website nichts mehr von fremden Servern.
import json, os, re, urllib.request
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36"}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()

css = get("https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap").decode()
for sub, body in re.findall(r"/\* ([a-z\-]+) \*/\s*@font-face \{(.*?)\}", css, re.S):
    if sub not in ("latin", "latin-ext"): continue
    url = re.search(r"url\((https://[^)]+\.woff2)\)", body).group(1)
    rng = re.search(r"unicode-range: ([^;]+);", body).group(1)
    ziel = os.path.join(R, "static", "fonts", f"archivo-{sub}.woff2")
    open(ziel, "wb").write(get(url))
    open(ziel.replace(".woff2", ".range"), "w").write(rng)
    print(sub, os.path.getsize(ziel), "Bytes")
open(os.path.join(R, "static", "fonts", "OFL.txt"), "w").write(
    "Archivo - Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo)\n"
    "SIL Open Font License 1.1 - https://openfontlicense.org\n")

gj = json.loads(get("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson"))
keep = {"ITA", "FRA", "CHE", "AUT", "SVN", "HRV", "BIH", "MNE", "ALB", "GRC", "TUN", "DZA", "MLT", "SMR", "VAT", "LBY", "DEU", "MCO", "SRB", "MKD", "LIE"}
weg = [{"a3": f["properties"]["ADM0_A3"], "geom": f["geometry"]} for f in gj["features"] if f["properties"].get("ADM0_A3") in keep]
json.dump(weg, open(os.path.join(R, "media", "karte", "laender.json"), "w"))
print("Laender:", len(weg))
