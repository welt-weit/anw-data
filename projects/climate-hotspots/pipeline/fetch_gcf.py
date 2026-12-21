"""Green Climate Fund projects per country, from https://api.gcfund.org/v1/projects (no key).

GCF allows reuse for non-commercial purposes only (greenclimate.fund/terms-and-conditions, checked
2026-12-21), so data/gcf.json is gitignored: local use until GCF gives written permission.
"""

import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
URL = "https://api.gcfund.org/v1/projects"
DROPPED = {"Lapsed", "Discontinued"}


def main():
    path = RAW / "gcf_projects.json"
    if not path.exists():
        RAW.mkdir(exist_ok=True)
        request = urllib.request.Request(URL, headers={"User-Agent": "anw-data/0.1"})
        with urllib.request.urlopen(request, timeout=300) as response:
            body = response.read()
        path.write_bytes(body)
    countries = {}
    for p in json.loads(path.read_text()):
        if p["Status"] in DROPPED:
            continue
        paid = sum(d["AmountDisbursedUSDeq"] or 0 for d in p["Disbursements"] or [])
        direct = any(e.get("Access") == "Direct" and e.get("Type") == "National" for e in p["Entities"] or [])
        for country in p["Countries"] or []:
            iso = country.get("ISO3")
            approved = sum(f.get("GCF") or 0 for f in country.get("Financing") or [])
            if not iso:
                continue
            c = countries.setdefault(iso, {"iso": iso, "projects": 0, "approved": 0, "national": 0, "own_approved": 0, "own_paid": 0, "latest": []})
            c["projects"] += 1
            c["approved"] += approved
            c["national"] += direct
            # Payments are reported per project, so only one-country projects can be attributed.
            if len(p["Countries"] or []) == 1:
                c["own_approved"] += p["TotalGCFFunding"] or 0
                c["own_paid"] += paid
            c["latest"].append(((p["ApprovalDate"] or "")[:10], p["ProjectName"].strip(), p["ProjectURL"]))
    rows = []
    for c in countries.values():
        c["latest"] = [{"date": d, "name": n, "url": u} for d, n, u in sorted(c["latest"], reverse=True)[:3]]
        c["approved"] = round(c["approved"] / 1e6, 2)
        own = c.pop("own_approved")
        c["paid_share"] = round(c.pop("own_paid") / own, 3) if own else None
        rows.append(c)
    meta = {"source": "First published by the Green Climate Fund, https://greenclimate.fund", "script": "pipeline/fetch_gcf.py",
            "unit": "approved: US$ million of GCF money, all years; paid_share: one-country projects only"}
    (ROOT / "data" / "gcf.json").write_text(json.dumps({"rows": sorted(rows, key=lambda r: r["iso"]), "meta": [meta]}, separators=(",", ":")))
    total = sum(r["approved"] for r in rows)
    print(f"gcf.json: {len(rows)} countries, US$ {total / 1000:.1f} billion approved")


if __name__ == "__main__":
    main()
