"""Humanitarian crisis risk today and in 2050 from INFORM Climate Change (JRC, CC BY 4.0).

Scores from 0 (no risk) to 10. "Middle" is RCP4.5 with SSP2, "high" RCP8.5 with SSP5. Writes
data/inform.json. Needs openpyxl.
"""

import json
import urllib.request
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw" / "inform"
URL = "https://zenodo.org/api/records/14537485/files/INFORM%20Climate%20Change%20Data.xlsx/content"
COLUMNS = {"inform_now": "Risk_baseline", "inform_2050": "Risk_RCP45_SSP2", "inform_2050_high": "Risk_RCP85_SSP5", "coping_gap": "LCC_baseline", "hazard_2050": "HA_RCP45_SSP2", "hazard_2050_high": "HA_RCP85_SSP5"}


def main():
    path = RAW / "inform_cc.xlsx"
    if not path.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(URL, headers={"User-Agent": "anw-data/0.1"})
        with urllib.request.urlopen(request, timeout=600) as response:
            body = response.read()
        path.write_bytes(body)
    table = openpyxl.load_workbook(path, read_only=True, data_only=True)["Data"].iter_rows(values_only=True)
    header = next(table)
    rows = []
    for line in table:
        r = dict(zip(header, line))
        values = {key: round(float(r[column]), 1) for key, column in COLUMNS.items() if r.get(column) not in (None, "")}
        if r.get("ISO3") and values:
            rows.append({"iso": r["ISO3"], **values})
    meta = {"source": "INFORM Climate Change (European Commission, JRC), https://zenodo.org/records/14537485, CC BY 4.0", "script": "pipeline/fetch_inform.py"}
    (ROOT / "data" / "inform.json").write_text(json.dumps({"rows": rows, "meta": [meta]}, separators=(",", ":")))
    print("inform.json:", len(rows), "countries")


if __name__ == "__main__":
    main()
