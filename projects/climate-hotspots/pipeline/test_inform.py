"""Cross-check of the 2050 ranking (web/src/worse.ts) against INFORM Climate Change (JRC, CC BY 4.0).

`python3 pipeline/test_inform.py`, with the file from https://zenodo.org/records/14537485 saved as
raw/inform/inform_cc.xlsx. It covers 2050 only. Same countries as the page's list: low and
lower-middle income, at least a million people. Needs openpyxl and Node.
"""

import json
import subprocess
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent

# The page's own score, so the check cannot drift from what is shown.
SCORES = """
import { readFileSync } from 'node:fs'
import { worsening } from './web/src/worse.ts'
const rows = (name) => new Map(JSON.parse(readFileSync(`data/${name}.json`, 'utf8')).rows.map((r) => [r.iso, r]))
const [countries, outlook, context] = ['countries', 'outlook', 'context'].map(rows)
const out = {}
for (const [iso, c] of countries) {
	const full = { ...c, ...outlook.get(iso) }
	if (!['LIC', 'LMC'].includes(context.get(iso)?.income) || (c.pop ?? 0) < 1e6) continue
	const [middle, high] = [false, true].map((h) => worsening(full, { period: 2050, high: h })?.score)
	if (middle != null && high != null) out[iso] = { name: c.name, middle, high }
}
console.log(JSON.stringify(out))
"""


def ranks(values):
    order = sorted(range(len(values)), key=lambda i: values[i])
    out = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        for k in range(i, j + 1):
            out[order[k]] = (i + j) / 2
        i = j + 1
    return out


def agreement(a, b):
    """Spearman rank correlation: 1 is the same order, 0 is no relation."""
    x, y = ranks(a), ranks(b)
    mx, my = sum(x) / len(x), sum(y) / len(y)
    top = sum((p - mx) * (q - my) for p, q in zip(x, y))
    return top / (sum((p - mx) ** 2 for p in x) * sum((q - my) ** 2 for q in y)) ** 0.5


def main():
    ours = json.loads(subprocess.run(["node", "--input-type=module", "-e", SCORES], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    table = openpyxl.load_workbook(ROOT / "raw" / "inform" / "inform_cc.xlsx", read_only=True, data_only=True)["Data"].iter_rows(values_only=True)
    header = next(table)
    inform = {r["ISO3"]: r for r in (dict(zip(header, row)) for row in table)}
    isos = [i for i in ours if i in inform]
    print(f"{len(isos)} countries in both")
    for label, mine, scenario in (("middle", "middle", "RCP45_SSP2"), ("high", "high", "RCP85_SSP5")):
        value = lambda iso, key: float(inform[iso][key])
        theirs = {
            "risk in 2050": [value(i, f"Risk_{scenario}") for i in isos],
            "rise in risk": [value(i, f"Risk_{scenario}") - value(i, "Risk_baseline") for i in isos],
            "rise in hazard": [value(i, f"HA_{scenario}") - value(i, "HA_baseline") for i in isos],
        }
        a = [ours[i][mine] for i in isos]
        print(f"\n{label} scenario, ours against INFORM:")
        top = lambda values, n: {isos[k] for k in sorted(range(len(isos)), key=lambda k: -values[k])[:n]}
        for what, b in theirs.items():
            print(f"  {what:15} agreement {agreement(a, b):+.2f}, shared in top 10: {len(top(a, 10) & top(b, 10))}, in top 20: {len(top(a, 20) & top(b, 20))}")
        level = theirs["risk in 2050"]
        place = {isos[k]: n + 1 for n, k in enumerate(sorted(range(len(isos)), key=lambda k: -level[k]))}
        print("  our top 10 (their rank by 2050 risk, their score of 10):")
        for i in sorted(isos, key=lambda i: -ours[i][mine])[:10]:
            print(f"    {ours[i]['name']}: {place[i]}, {inform[i][f'Risk_{scenario}']}")
        mine_top = top(a, 20)
        print("  in their top 10 but not our top 20:", ", ".join(f"{ours[i]['name']} ({inform[i][f'Risk_{scenario}']})" for i in sorted(top(level, 10) - mine_top, key=lambda i: place[i])))


if __name__ == "__main__":
    main()
