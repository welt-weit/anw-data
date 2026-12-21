"""Which funders are likely to start giving a country adaptation money? Stdlib plus openpyxl, and Node.

One row per funder and country pair with no adaptation money in the five years up to a cut-off.
"Arrives" means at least US$ 1 million committed in the three years after it. This script builds the
rows into raw/funder_frames.json; funder_model.ts trains, tests and writes data/predictions.json.
"""

import json
import math
import subprocess
import sys
from pathlib import Path

import openpyxl

# Isolated mode (python -I, as update.py runs it) leaves the script's own folder off the path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch_climate_finance import FILE, RAW, ROOT, country_codes, download

MIN = 1000  # US$ thousand
LAST = 2024  # last year in the file
# Every cut-off with three later years to judge it by, then the one to forecast from.
CUTS = [*range(2010, LAST - 2), LAST]


def read_pairs():
    """{(funder, iso): {year: (adaptation, all climate)}} in US$ thousand, and each funder's type."""
    codes = country_codes()
    book = openpyxl.load_workbook(download(FILE, RAW / "crdf" / "all.xlsx"), read_only=True)
    rows = book["All"].iter_rows(values_only=True)
    header = next(rows)
    column = lambda start: next(i for i, h in enumerate(header) if h.startswith(start) and h.endswith("2024 USD thousand"))
    recipient, funder, kind, year = (header.index(h) for h in ("Recipient Name", "Provider Name", "Provider Type", "Year"))
    climate, adaptation = column("Climate-related development finance"), column("Adaptation-related")
    pairs, kinds = {}, {}
    for row in rows:
        iso = codes.get(row[recipient])
        if not iso or not row[funder]:
            continue
        kinds[row[funder]] = str(row[kind] or "").lower()
        years = pairs.setdefault((row[funder], {"XKV": "XKX"}.get(iso, iso)), {})
        a, c = years.get(int(row[year]), (0, 0))
        years[int(row[year])] = (a + float(row[adaptation] or 0), c + float(row[climate] or 0))
    book.close()
    return pairs, kinds


def total(years, first, last, column=0):
    return sum(years.get(y, (0, 0))[column] for y in range(first, last + 1))


def log(value):
    return math.log1p(max(0, value))


def frame(pairs, kinds, countries_by_iso, cut):
    """Every pair that could arrive after `cut`: its signals, using nothing later than `cut`.

    Income and population are left out: only their latest values are to hand, which would leak hindsight.
    """
    active = {k for k, years in pairs.items() if total(years, cut - 2, cut) > 0}
    funders = sorted({f for f, _ in active})
    countries = sorted({i for _, i in active})
    region = {i: c["region"] for i, c in countries_by_iso.items()}
    funds = {f: {i for g, i in active if g == f} for f in funders}
    funded_by = {i: {f for f, j in active if j == i} for i in countries}
    before = {k for k, years in pairs.items() if total(years, cut - 5, cut - 3) > 0}
    funded_before = {f: {i for g, i in before if g == f} for f in funders}
    there_before = {i: sum(1 for _, j in before if j == i) for i in countries}
    peers = {i: [j for j in countries if j != i and region.get(j) == region.get(i)] for i in countries}
    # Funders that tend to work in the same countries, and countries that tend to share funders.
    alike = {f: {g: len(funds[f] & funds[g]) / len(funds[f] | funds[g]) for g in funders if g != f} for f in funders}
    nearest = {i: sorted(((len(funded_by[i] & funded_by[j]) / len(funded_by[i] | funded_by[j]), j) for j in countries if j != i), reverse=True)[:10] for i in countries}
    volume = {f: sum(total(pairs[(f, i)], cut - 2, cut) for i in funds[f]) for f in funders}
    received = {i: sum(total(pairs[(f, i)], cut - 2, cut) for f in funded_by[i]) for i in countries}
    climate_in = {f: {i for (g, i), years in pairs.items() if g == f and total(years, cut - 4, cut, 1) > 0} for f in funders}
    rows = []
    for f in funders:
        entered = funds[f] - funded_before[f]
        for i in countries:
            years = pairs.get((f, i), {})
            if total(years, cut - 4, cut) > 0:
                continue
            near = peers[i]
            n = max(1, len(near))
            last = max((y for y, v in years.items() if v[0] > 0 and y <= cut), default=None)
            weight = sum(s for s, _ in nearest[i]) or 1
            signals = [
                len(funds[f]) / len(countries),  # how widely this funder works
                sum(j in funds[f] for j in near) / n,  # in how much of the region
                len(funded_by[i]) / len(funders),  # how many others are here
                float(total(years, 2000, cut - 5) > 0),  # funded it before
                float(total(years, cut - 4, cut, 1) > 0),  # already funds other climate work here
                log(total(years, cut - 4, cut, 1)),  # and how much
                0 if last is None else 1 / max(1, cut - last - 3),  # how lately it left
                len(entered) / len(countries),  # is it expanding
                sum(j in entered for j in near) / n,  # and in this region
                log(volume[f]),
                log(received[i]),
                (len(funded_by[i]) - there_before[i]) / len(funders),  # is the country drawing funders
                sum(alike[f].get(g, 0) for g in funded_by[i]) / max(1, len(funded_by[i])),  # keeps company with those here
                sum(s for s, j in nearest[i] if j in funds[f]) / weight,  # works in similar countries
                len(funds[f] & set(near)) / max(1, len(funds[f])),  # how much of its work is in this region
                sum(j in climate_in[f] for j in near) / n,
                float("development bank" in kinds.get(f, "")),
                float("private" in kinds.get(f, "")),
            ]
            rows.append([i, f, [round(v, 5) for v in signals], int(total(years, cut + 1, cut + 3) >= MIN)])
    return rows


def main():
    pairs, kinds = read_pairs()
    countries = {c["iso"]: c for c in json.loads((ROOT / "data" / "countries.json").read_text())["rows"]}
    frames = RAW / "funder_frames.json"
    frames.write_text(json.dumps({"last": LAST, "frames": {cut: frame(pairs, kinds, countries, cut) for cut in CUTS}}))
    subprocess.run(["node", str(ROOT / "pipeline" / "funder_model.ts"), str(frames)], check=True)


if __name__ == "__main__":
    main()
