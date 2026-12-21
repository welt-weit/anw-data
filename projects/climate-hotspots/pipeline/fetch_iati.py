"""Climate activities funders have published since 2025, from IATI through d-portal. Stdlib only.

IATI is where funders publish their own activities, so it runs far ahead of the OECD files. There is
no usable adaptation tag here: an activity is picked by words in its title. Licences differ by
publisher, so data/iati.json is gitignored until each is confirmed. Run after fetch_context.py,
which caches the World Bank country list.
"""

import datetime
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
API = "https://d-portal.org/q?form=json&"
SINCE = "2025-01-01"
# English, French, Spanish and Portuguese titles; "clima" also matches climate and climatique.
WORDS = ["clima", "adaptation", "adaptación", "resilien", "résilien", "drought", "sécheresse", "flood"]
LIMIT = 20000
# "Climate" in the sense of doing business.
NOT_CLIMATE = re.compile(r"(business|investment|enabling) climate|climat (des affaires|d.investissement)|clima de (negocios|inversi)|financial resilience of", re.I)
SHOWN = 8


def cached(word):
    path = ROOT / "raw" / f"iati_{word}.json"
    if not path.exists():
        query = {"select": "aid,reporting,title,commitment,day_start,country_code,country_percent", "from": "act,country",
                 "day_start_gt": SINCE, "title_like": f"%{word}%", "limit": LIMIT}
        request = urllib.request.Request(API + urllib.parse.urlencode(query), headers={"User-Agent": "anw-data/0.1"})
        with urllib.request.urlopen(request, timeout=300) as response:
            path.write_bytes(response.read())
        time.sleep(2)  # a small public service
    rows = json.loads(path.read_text())["rows"]
    if len(rows) >= LIMIT:
        print(f"WARNING: '{word}' hit the limit of {LIMIT}, some activities are missing")
    return rows


def main():
    (ROOT / "raw").mkdir(exist_ok=True)
    listed = json.loads((ROOT / "raw" / "wdi_countries.json").read_text())[1]
    iso3 = {c["iso2Code"]: c["id"] for c in listed}
    epoch = datetime.date(1970, 1, 1)
    # Some publishers put a closing date where the start belongs, so a start after today says nothing.
    today = (datetime.date.today() - epoch).days
    countries = {}
    for word in WORDS:
        for row in cached(word):
            iso = iso3.get(row.get("country_code") or "")
            if iso and row.get("title") and row.get("day_start") and row["day_start"] <= today and not NOT_CLIMATE.search(row["title"]):
                countries.setdefault(iso, {})[row["aid"]] = row
    out = []
    for iso, activities in sorted(countries.items()):
        rows = sorted(activities.values(), key=lambda r: -(r.get("day_start") or 0))
        # An amount is only shown where the whole activity is for this country.
        one = lambda r: r.get("commitment") if (r.get("country_percent") or 100) >= 100 else None
        biggest = sorted(rows, key=lambda r: -(one(r) or 0))[:SHOWN]
        funders = {}
        for r in rows:
            funders[r["reporting"]] = funders.get(r["reporting"], 0) + 1
        out.append({
            "iso": iso,
            "count": len(rows),
            "funders": sorted(funders.items(), key=lambda kv: -kv[1])[:5],
            "activities": [{
                "title": r["title"][:160],
                "by": r["reporting"],
                "start": (epoch + datetime.timedelta(days=int(r["day_start"]))).isoformat(),
                "usd": round(one(r) / 1e6, 2) if one(r) else None,
                "url": "https://d-portal.org/ctrack.html#view=act&aid=" + urllib.parse.quote(r["aid"], safe=""),
            } for r in biggest],
        })
    meta = {"source": "IATI publishers via d-portal.org", "script": "pipeline/fetch_iati.py", "since": SINCE, "words": WORDS,
            "fetched": datetime.date.today().isoformat()}
    (ROOT / "data" / "iati.json").write_text(json.dumps({"rows": out, "meta": [meta]}, separators=(",", ":")))
    print("iati.json:", len(out), "countries,", sum(r["count"] for r in out), "activities")


if __name__ == "__main__":
    main()
