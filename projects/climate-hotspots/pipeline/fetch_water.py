"""Water stress, drought risk and river flood risk per country, from WRI Aqueduct 4.0 (CC BY 4.0).

Baseline scores from 0 (low) to 5 (extremely high), weighted by total water use (Tot), or by
population where only that exists. Writes data/water.json. Needs openpyxl.
"""

import json
import urllib.request
import zipfile
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw" / "aqueduct"
URL = "https://files.wri.org/aqueduct/aqueduct-4-0-country-rankings.zip"
INDICATORS = {"bws": "water_stress_aq", "drr": "drought_risk", "rfr": "flood_risk"}
WEIGHTS = ["Tot", "Pop", "One"]  # in order of preference


def main():
    archive = RAW / "rankings.zip"
    if not archive.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(URL, headers={"User-Agent": "anw-data/0.1"})
        with urllib.request.urlopen(request, timeout=600) as response:
            body = response.read()
        archive.write_bytes(body)
    with zipfile.ZipFile(archive) as z:
        names = [n for n in z.namelist() if n.endswith(".xlsx")]
        with z.open(names[0]) as sheet:
            rows = openpyxl.load_workbook(sheet, read_only=True)["country_baseline"].iter_rows(values_only=True)
            header = next(rows)
            found = {}
            for row in rows:
                r = dict(zip(header, row))
                if r["indicator_name"] in INDICATORS and r["weight"] in WEIGHTS and isinstance(r["score"], (int, float)) and r["score"] >= 0:
                    found.setdefault((r["gid_0"], INDICATORS[r["indicator_name"]]), {})[r["weight"]] = (r["score"], r["label"])
    countries = {}
    for (iso, key), by_weight in found.items():
        score, label = next(by_weight[w] for w in WEIGHTS if w in by_weight)
        countries.setdefault(iso, {"iso": iso}).update({key: round(score, 2), f"{key}_label": label.split(" (")[0]})
    meta = {"source": "WRI Aqueduct 4.0 country rankings, https://www.wri.org/aqueduct", "script": "pipeline/fetch_water.py"}
    (ROOT / "data" / "water.json").write_text(json.dumps({"rows": sorted(countries.values(), key=lambda r: r["iso"]), "meta": [meta]}, separators=(",", ":")))
    print("water.json:", len(countries), "countries")


if __name__ == "__main__":
    main()
