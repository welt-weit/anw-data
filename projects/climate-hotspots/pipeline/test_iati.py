"""An early check of the funder forecast against IATI, which already covers 2025 and 2026.

`python3 pipeline/test_iati.py`, after predict_funders.py and fetch_iati.py. A rough proxy, not the
forecast's own measure: a funder counts as arrived if it publishes an activity in the country that
started since 2025, names climate or resilience in its title and commits at least US$ 1 million.
Only funders that publish to IATI can be checked.
"""

import datetime
import glob
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NOT_CLIMATE = re.compile(r"(business|investment|enabling) climate|climat (des affaires|d.investissement)|clima de (negocios|inversi)|financial resilience of", re.I)
# OECD funder name -> IATI publishers that are the same organisation.
NAMES = {
    "Germany": ["Federal Ministry for Economic Cooperation and Development (BMZ)"],
    "United Kingdom": ["UK - Foreign, Commonwealth Development Office (FCDO)", "DEPARTMENT FOR SCIENCE, INNOVATION AND TECHNOLOGY"],
    "EU Institutions (excl. EIB)": ["European Commission - Directorate-General for International Partnerships", "Directorate-General for European Civil Protection and Humanitarian Aid Operations (ECHO)"],
    "France": ["AFD"],
    "Italy": ["AICS - Italian Agency for Cooperation and Development"],
    "Denmark": ["Ministry of Foreign Affairs, Denmark"],
    "Netherlands": ["Netherlands Enterprise Agency", "Ministry of Foreign Affairs of the Netherlands"],
    "Canada": ["Foreign Affairs, Trade and Development Canada (DFATD)", "International Development Research Centre"],
    "Sweden": ["Sweden"],
    "Norway": ["Norad - Norwegian Agency for Development Cooperation"],
    "New Zealand": ["New Zealand Ministry of Foreign Affairs and Trade"],
    "Switzerland": ["Swiss Agency for Development and Cooperation (SDC)"],
    "Spain": ["AECID Agencia Española de Cooperación Internacional para el Desarrollo"],
    "Ireland": ["DFAT / Irish Aid"],
    "Belgium": ["Belgian agency for international cooperation (Enabel)"],
    "United States": ["Department of State"],
    "Korea": ["Office for Government Policy Coordination"],
    "Asian Development Bank": ["Asian Development Bank"],
    "African Development Bank": ["African Development Bank"],
    "African Development Fund": ["African Development Bank"],
    "International Development Association": ["World Bank"],
    "International Bank for Reconstruction and Development": ["World Bank"],
    "Inter-American Development Bank": ["Inter-American Development Bank"],
    "Islamic Development Bank": ["Islamic Development Bank"],
    "IFAD": ["International Fund for Agricultural Development"],
    "Green Climate Fund": ["Green Climate Fund"],
    "Global Environment Facility": ["Global Environment Facility"],
    "Global Green Growth Institute": ["Global Green Growth Institute (GGGI)"],
    "Gates Foundation": ["Gates Foundation"],
    "Food and Agriculture Organisation": ["Food and Agriculture Organization (FAO)"],
    "UNDP": ["United Nations Development Programme"],
    "UNICEF": ["UNICEF"],
}


def present():
    """{(iso, OECD funder name)} seen in IATI."""
    listed = json.loads((ROOT / "raw" / "wdi_countries.json").read_text())[1]
    iso3 = {c["iso2Code"]: c["id"] for c in listed}
    funder_of = {}
    for name, publishers in NAMES.items():
        for publisher in publishers:
            funder_of.setdefault(publisher, []).append(name)
    today = (datetime.date.today() - datetime.date(1970, 1, 1)).days
    found = set()
    for path in glob.glob(str(ROOT / "raw" / "iati_*.json")):
        for r in json.loads(Path(path).read_text())["rows"]:
            iso = iso3.get(r.get("country_code") or "")
            share = (r.get("country_percent") or 100) / 100
            if iso and r.get("day_start") and r["day_start"] <= today and (r.get("commitment") or 0) * share >= 1e6 and not NOT_CLIMATE.search(r.get("title") or ""):
                found.update((iso, name) for name in funder_of.get(r["reporting"], []))
    return found


def main():
    seen = present()
    # A funder with nothing anywhere cannot show up, so it cannot be judged.
    judged = {name for _, name in seen}
    rows = [r for r in json.loads((ROOT / "raw" / "funder_scores.json").read_text()) if r[1] in judged]
    by_country = {}
    for r in rows:
        by_country.setdefault(r[0], []).append(r)
    rate = lambda picked: sum((r[0], r[1]) in seen for r in picked) / len(picked)
    top = lambda key: [r for group in by_country.values() for r in sorted(group, key=key, reverse=True)[:3]]
    print(f"{len(judged)} funders can be checked, {len(rows)} pairs, {len(by_country)} countries")
    print(f"any pair:                       {rate(rows):.1%}")
    print(f"model, three per country:       {rate(top(lambda r: r[2])):.1%}")
    print(f"rule (region share), three:     {rate(top(lambda r: r[4])):.1%}")
    print(f"rule (funder's reach), three:   {rate(top(lambda r: r[3])):.1%}")
    for low, high in ((0, 0.1), (0.1, 0.25), (0.25, 0.5), (0.5, 1.01)):
        band = [r for r in rows if low <= r[2] < high]
        if band:
            print(f"  model said {low:.0%}-{min(high, 1):.0%}: seen {rate(band):.1%} of {len(band)}")
    # How much of the gain is new: the same three, per country, chance-resampled.
    a = [sum((r[0], r[1]) in seen for r in sorted(g, key=lambda r: r[2], reverse=True)[:3]) for g in by_country.values()]
    b = [sum((r[0], r[1]) in seen for r in sorted(g, key=lambda r: r[4], reverse=True)[:3]) for g in by_country.values()]
    seed, means, d = 1, [], [(x - y) / 3 for x, y in zip(a, b)]
    for _ in range(2000):
        total = 0.0
        for _ in d:
            seed = seed * 48271 % 2147483647
            total += d[seed % len(d)]
        means.append(total / len(d))
    means.sort()
    print(f"model minus region rule: {sum(d) / len(d):+.1%} (95% {means[50]:+.1%} to {means[1949]:+.1%})")
    for (iso, name) in sorted((r[0], r[1]) for r in top(lambda r: r[2]) if (r[0], r[1]) in seen)[:10]:
        print("  hit:", iso, name)


if __name__ == "__main__":
    main()
