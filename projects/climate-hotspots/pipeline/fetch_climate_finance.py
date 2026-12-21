"""Climate-related development finance per recipient country, 2000-2024, from the OECD.

Recipient perspective: bilateral donors (Rio markers), development banks and other multilaterals
(climate components), and private donors. Writes data/climate_finance.json (2020-2024 average) and
data/finance_history.json (adaptation per year). Needs openpyxl.
"""

import json
import re
import urllib.request
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
YEARS = range(2020, 2025)
HISTORY = range(2000, 2025)
FILE = "https://webfs.oecd.org/climate/RecipientPerspective/CRDF-RP_all_years_2000-2024.xlsx"
CODES = "https://sdmx.oecd.org/public/rest/codelist/OECD.DCD.FSD/CL_AREA_ORG/latest"
# Spellings in the finance files that differ from the code list.
ALIASES = {
    "China (People's Republic of)": "CHN",
    "Côte d'Ivoire": "CIV",
    "Democratic People's Republic of Korea": "PRK",
    "Lao People's Democratic Republic": "LAO",
    "West Bank and Gaza Strip": "PSE",
}


# Fall in each donor's total aid in 2025, real terms, OECD preliminary data (April 2026): the five
# donors that made 95.7% of the decline. Only used to show how much of a country's adaptation money
# comes from them; adaptation budgets are not known to have moved the same way.
AID_CUTS = {"United States": -56.9, "Germany": -17.4, "France": -11.0, "United Kingdom": -11.0, "Japan": -6.0}


def download(url, path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(url, headers={"User-Agent": "anw-data/0.1"})
        with urllib.request.urlopen(request, timeout=600) as response:
            body = response.read()
        path.write_bytes(body)
    return path


def country_codes():
    xml = download(CODES, RAW / "area_codes.xml").read_text()
    found = re.findall(r'<structure:Code id="([A-Z]{3})">.*?<common:Name xml:lang="en">([^<]*)', xml, re.S)
    codes = {name.replace("&apos;", "'"): iso for iso, name in found}
    codes.update(ALIASES)
    return codes


# First two digits of the CRS channel code.
CHANNELS = {"23": "local_ngo", "62": "local_private", "12": "government", "21": "intl_ngo", "22": "donor_ngo",
            "11": "donor_public", "41": "un", "44": "world_bank", "46": "regional_bank", "47": "other_multilateral"}


def who_funds(detail, regions):
    """Per recipient: main providers, how the money is delivered, sectors, and who is absent."""
    years = len(YEARS)
    funds_in = {iso: {p for p, v in d["providers"].items() if v > 0} for iso, d in detail.items()}
    out = []
    for iso, d in sorted(detail.items()):
        total = sum(d["providers"].values())
        if total <= 0:
            continue
        top = lambda table, n: [[k, round(v / 1000 / years, 2)] for k, v in sorted(table.items(), key=lambda kv: -kv[1])[:n] if v > 0]
        peers = [i for i in funds_in if i != iso and regions.get(i) == regions.get(iso) and regions.get(iso)]
        # Funders active in at least half of the region that give this country under 0.5% of its money.
        counts = {}
        for i in peers:
            for provider in funds_in[i]:
                counts[provider] = counts.get(provider, 0) + 1
        absent = sorted(((n / len(peers), p) for p, n in counts.items() if n >= len(peers) / 2 and d["providers"].get(p, 0) < total * 0.005), reverse=True)
        out.append({
            "iso": {"XKV": "XKX"}.get(iso, iso),
            "providers": top(d["providers"], 6),
            "sectors": top(d["sectors"], 5),
            "channels": {k: round(100 * v / total, 1) for k, v in sorted(d["channels"].items())},
            "absent": [[p, round(share * 100)] for share, p in absent[:5]],
            "total": round(total / 1000 / years, 2),
            # Money from the donors named in AID_CUTS, whether or not they are among the top six.
            "cut_donors": {p: round(d["providers"].get(p, 0) / 1000 / years, 2) for p in AID_CUTS if d["providers"].get(p, 0) > 0},
        })
    return out


def main():
    codes = country_codes()
    totals, history, detail, unmatched = {}, {}, {}, set()
    path = download(FILE, RAW / "crdf" / "all.xlsx")
    book = openpyxl.load_workbook(path, read_only=True)
    rows = book["All"].iter_rows(values_only=True)
    header = next(rows)

    def column(start):
        # Constant prices, so that years can be added up.
        found = [i for i, h in enumerate(header) if h.startswith(start) and h.endswith("2024 USD thousand")]
        if len(found) != 1:
            raise SystemExit(f"column '{start}' not found, the file layout changed")
        return found[0]

    name, provider, year_at = (header.index(h) for h in ("Recipient Name", "Provider Type", "Year"))
    climate, adaptation = column("Climate-related development finance"), column("Adaptation-related")
    by, sector, channel = (header.index(h) for h in ("Provider Name", "Sector Name", "Channel of Delivery Code"))
    for row in rows:
        recipient, year = row[name], int(row[year_at])
        if recipient not in codes:
            unmatched.add(recipient)
            continue
        iso = codes[recipient]
        adapted = float(row[adaptation] or 0)
        if year in HISTORY:
            history.setdefault(iso, [0.0] * len(HISTORY))[year - HISTORY.start] += adapted
        if year in YEARS:
            total = totals.setdefault(iso, {"climate": 0, "adaptation": 0, "mdb": 0})
            amount = float(row[climate] or 0)
            total["climate"] += amount
            total["adaptation"] += adapted
            d = detail.setdefault(iso, {"providers": {}, "sectors": {}, "channels": {}})
            delivery = CHANNELS.get(str(row[channel] or "")[:2], "other")
            for table, key in (("providers", row[by]), ("sectors", row[sector]), ("channels", delivery)):
                if key:
                    # "III.1. Agriculture, Forestry, Fishing" -> "Agriculture, Forestry, Fishing"
                    key = re.sub(r"^[IVX]+\.\d+\. ", "", key).strip()
                    d[table][key] = d[table].get(key, 0) + adapted
            if row[provider] == "Multilateral development bank":
                total["mdb"] += amount
    book.close()

    unknown = sorted(n for n in unmatched if n and not re.search("regional|unspecified", n))
    if unknown:
        print("WARNING, recipients without a code (add to ALIASES):", unknown)
    # US$ thousand over the period -> US$ million a year. DAC writes Kosovo as XKV.
    rows = sorted(
        ({"iso": {"XKV": "XKX"}.get(iso, iso), **{k: round(v / 1000 / len(YEARS), 2) for k, v in t.items()}} for iso, t in totals.items()),
        key=lambda r: r["iso"],
    )
    meta = {
        "source": "OECD climate-related development finance, recipient perspective, https://webfs.oecd.org/climate/RecipientPerspective/",
        "script": "pipeline/fetch_climate_finance.py",
        "period": f"{YEARS.start}-{YEARS.stop - 1}",
        "unit": "US$ million a year, commitments, 2024 prices",
        "definition": "Bilateral activities marked for adaptation or mitigation, counted in full, plus the climate "
        "components reported by multilateral providers. mdb is the multilateral development banks' share of climate.",
    }
    (ROOT / "data" / "climate_finance.json").write_text(json.dumps({"rows": rows, "meta": [meta]}, separators=(",", ":")))
    years = sorted(
        ({"iso": {"XKV": "XKX"}.get(iso, iso), "adaptation": [round(v / 1000, 2) for v in values]} for iso, values in history.items()),
        key=lambda r: r["iso"],
    )
    past = {**meta, "period": f"{HISTORY.start}-{HISTORY.stop - 1}", "unit": "US$ million, commitments, 2024 prices, from the first year on"}
    (ROOT / "data" / "finance_history.json").write_text(json.dumps({"rows": years, "meta": [past]}, separators=(",", ":")))
    countries = json.loads((ROOT / "data" / "countries.json").read_text())["rows"]
    funders = who_funds(detail, {c["iso"]: c["region"] for c in countries})
    note = {**meta, "unit": "Adaptation finance, US$ million a year, 2020-2024; channels in percent"}
    (ROOT / "data" / "funders.json").write_text(json.dumps({"rows": funders, "meta": [note]}, separators=(",", ":")))
    print("funders.json:", len(funders), "countries")
    print(f"climate_finance.json: {len(rows)} countries, finance_history.json: {len(years)}")


if __name__ == "__main__":
    main()
