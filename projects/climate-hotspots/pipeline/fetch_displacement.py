"""Forcibly displaced people per country, from the UNHCR Refugee Data Finder (CC BY 4.0).

Latest complete year. idps: displaced inside the country; abroad: refugees and asylum seekers who
came from it; hosted: refugees and asylum seekers living in it. Writes data/displacement.json.
"""

import json
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
YEAR = date.today().year - 1
URL = "https://api.unhcr.org/population/v1/population/?limit=1000&year={}&{}_all=true&page={}"


def number(value):
    # The API writes some zeros as "0" and missing values as "-".
    return int(value) if str(value).isdigit() else 0


def items(side):
    path = RAW / f"unhcr_{side}_{YEAR}.json"
    if not path.exists():
        RAW.mkdir(exist_ok=True)
        found, page, pages = [], 1, 1
        while page <= pages:
            request = urllib.request.Request(URL.format(YEAR, side, page), headers={"User-Agent": "anw-data/0.1"})
            with urllib.request.urlopen(request, timeout=300) as response:
                body = json.load(response)
            found += body["items"]
            pages, page = body["maxPages"], page + 1
        path.write_text(json.dumps(found))
    return json.loads(path.read_text())


def main():
    countries = {}
    empty = {"idps": 0, "abroad": 0, "hosted": 0}
    for side in ("coo", "coa"):
        for row in items(side):
            iso = row.get(f"{side}_iso")
            if not iso or len(iso) != 3:
                continue
            c = countries.setdefault(iso, {"iso": iso, **empty})
            people = number(row["refugees"]) + number(row["asylum_seekers"])
            if side == "coo":
                c["abroad"] += people
                c["idps"] += number(row["idps"])
            else:
                c["hosted"] += people
    if not countries:
        raise SystemExit(f"UNHCR returned nothing for {YEAR}")
    meta = {"source": "UNHCR Refugee Data Finder, https://www.unhcr.org/refugee-statistics", "script": "pipeline/fetch_displacement.py", "year": YEAR}
    (ROOT / "data" / "displacement.json").write_text(json.dumps({"rows": sorted(countries.values(), key=lambda r: r["iso"]), "meta": [meta]}, separators=(",", ":")))
    print("displacement.json:", len(countries), "countries,", YEAR)


if __name__ == "__main__":
    main()
