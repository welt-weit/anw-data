"""Forecast armed violence for the next twelve months, from VIEWS (Uppsala and PRIO), CC BY-SA 4.0.

State-based conflict only. `chance` is the mean monthly probability of at least 25 battle deaths,
`deaths` the sum of the expected battle deaths. Writes data/conflict.json, which stays under the
same licence (share-alike), so it is kept in its own file.
"""

import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
API = "https://api.viewsforecasting.org/"


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "anw-data/0.1"})
    with urllib.request.urlopen(request, timeout=600) as response:
        return json.load(response)


def main():
    path = RAW / "views_forecast.json"
    if not path.exists():
        run = sorted(r for r in get(API)["runs"] if r.startswith("fatalities003_"))[-1]
        data, url = [], f"{API}{run}/cm/sb?pagesize=1000"
        while url:
            page = get(url)
            data += page["data"]
            url = page["next_page"]
        RAW.mkdir(exist_ok=True)
        path.write_text(json.dumps({"run": run, "data": data}))
    found = json.loads(path.read_text())
    months = sorted({r["month_id"] for r in found["data"]})[:12]
    countries = {}
    for r in found["data"]:
        if r["month_id"] in months and r["isoab"]:
            countries.setdefault(r["isoab"], []).append(r)
    rows = [{"iso": iso, "conflict_chance": round(sum(r["main_dich"] for r in m) / len(m), 3), "conflict_deaths": round(sum(r["main_mean"] for r in m))} for iso, m in sorted(countries.items())]
    first = next(r for r in found["data"] if r["month_id"] == months[0])
    meta = {"source": "VIEWS Conflict Forecasts, https://viewsforecasting.org, CC BY-SA 4.0", "run": found["run"], "from": f"{first['year']}-{first['month']:02}", "script": "pipeline/fetch_conflict.py"}
    (ROOT / "data" / "conflict.json").write_text(json.dumps({"rows": rows, "meta": [meta]}, separators=(",", ":")))
    print("conflict.json:", len(rows), "countries from", meta["from"], "run", found["run"])


if __name__ == "__main__":
    main()
