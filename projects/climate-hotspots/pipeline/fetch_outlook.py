"""Projections to 2030, 2050 and 2080, all published by others and labelled as such:

warming, days above 35 C, longest dry spell and heaviest five-day rain from CMIP6 climate models
(World Bank CCKP, CC BY 4.0), population (World Bank projections, CC BY 4.0, which end in 2050) and
water stress (WRI Aqueduct 4.0, CC BY 4.0; run fetch_water.py first). "Middle" is SSP2-4.5 and
Aqueduct business as usual, "high" is SSP5-8.5 and Aqueduct pessimistic. Writes data/outlook.json.
Needs openpyxl.
"""

import json
import urllib.request
import zipfile
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
CCKP = "https://cckpapi.worldbank.org/cckp/v1/cmip6-x0.25_climatology_{}_median_{}_ensemble_all_mean/{}?_format=json"
SERIES = "https://cckpapi.worldbank.org/cckp/v1/cmip6-x0.25_timeseries_{0}_timeseries_annual_{1}_median_{2}_ensemble_all_mean/{3}?_format=json"
# Our name -> CCKP variable.
VARIABLES = {"hot_days": "hd35", "humid_days": "hi35", "dry_days": "cdd", "rain": "rx5day"}
# Years shown. Each is the mean of the 20 model years around it (2050: 2040-2059).
YEARS = range(2030, 2081, 5)
WATER = (2030, 2050, 2080)
SCENARIOS = {"": "ssp245", "_high": "ssp585"}
POPULATION = "https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?source=40&format=json&date=2026:2050&per_page=20000"


def cached(url, name):
    path = RAW / name
    if not path.exists():
        RAW.mkdir(exist_ok=True)
        request = urllib.request.Request(url, headers={"User-Agent": "anw-data/0.1"})
        with urllib.request.urlopen(request, timeout=600) as response:
            body = response.read()
        path.write_bytes(body)
    return json.loads(path.read_text())


def main():
    isos = [c["iso"] for c in json.loads((ROOT / "data" / "countries.json").read_text())["rows"]]
    rows = {iso: {"iso": iso} for iso in isos}
    def model(variable, product, period, scenario):
        url = CCKP.format(f"{variable}_{product}_annual_{period}", scenario, ",".join(isos))
        data = cached(url, f"cckp_{variable}_{period}_{scenario}.json")["data"]
        return {iso: next(iter(values.values()), None) for iso, values in data.items()}

    def put(key, values):
        for iso, value in values.items():
            if iso in rows and value is not None:
                rows[iso][key] = round(value, 2)

    for suffix, scenario in SCENARIOS.items():
        put(f"warm_2050{suffix}", model("tas", "anomaly", "2040-2059", scenario))
    for name, variable in VARIABLES.items():
        # "Today" from the same yearly series as the steps: the two CCKP products do not agree.
        url = SERIES.format(variable, "1950-2014", "historical", ",".join(isos))
        past = cached(url, f"cckp_{variable}_annual_historical.json")["data"]
        for iso, values in past.items():
            then = [v for k, v in values.items() if 1995 <= int(k[:4]) <= 2014 and v is not None]
            if len(then) == 20:
                put(f"{name}_now", {iso: sum(then) / 20})
        for suffix, scenario in SCENARIOS.items():
            url = SERIES.format(variable, "2015-2100", scenario, ",".join(isos))
            data = cached(url, f"cckp_{variable}_annual_{scenario}.json")["data"]
            for year in YEARS:
                for iso, values in data.items():
                    around = [v for k, v in values.items() if year - 10 <= int(k[:4]) < year + 10 and v is not None]
                    if len(around) == 20:
                        put(f"{name}_{year}{suffix}", {iso: sum(around) / 20})

    for r in cached(POPULATION, "population_projection.json")[1]:
        iso = r["countryiso3code"]
        if iso in rows and r["value"] and (r["date"] == "2026" or int(r["date"]) in YEARS):
            rows[iso][f"pop_{r['date']}"] = int(r["value"])

    with zipfile.ZipFile(RAW / "aqueduct" / "rankings.zip") as z:
        with z.open(next(n for n in z.namelist() if n.endswith(".xlsx"))) as sheet:
            table = openpyxl.load_workbook(sheet, read_only=True)["country_future"].iter_rows(values_only=True)
            header = next(table)
            for row in table:
                r = dict(zip(header, row))
                if r["indicator_name"] == "bws" and r["weight"] == "Tot" and r["scenario"] in ("bau", "pes") and r["gid_0"] in rows:
                    if int(r["year"]) in WATER and isinstance(r["score"], (int, float)) and r["score"] >= 0:
                        suffix = "" if r["scenario"] == "bau" else "_high"
                        rows[r["gid_0"]][f"water_{int(r['year'])}{suffix}"] = round(r["score"], 2)

    # Aqueduct gives 2030, 2050 and 2080; the years between are a straight line.
    for row in rows.values():
        for suffix in SCENARIOS:
            for low, high in zip(WATER, WATER[1:]):
                a, b = row.get(f"water_{low}{suffix}"), row.get(f"water_{high}{suffix}")
                if a is not None and b is not None:
                    for year in range(low + 5, high, 5):
                        row[f"water_{year}{suffix}"] = round(a + (b - a) * (year - low) / (high - low), 2)

    # Annual warming against 1995-2014, median of the CMIP6 models: the path the chart draws.
    path = {}
    for suffix, scenario in SCENARIOS.items():
        past = cached(SERIES.format("tas", "1950-2014", "historical", ",".join(isos)), "cckp_tas_annual_historical.json")["data"]
        future = cached(SERIES.format("tas", "2015-2100", scenario, ",".join(isos)), f"cckp_tas_annual_{scenario}.json")["data"]
        for iso, values in future.items():
            then = [v for k, v in past.get(iso, {}).items() if 1995 <= int(k[:4]) <= 2014 and v is not None]
            years = [values.get(f"{y}-07") for y in range(2015, 2101)]
            if len(then) == 20 and all(v is not None for v in years):
                path.setdefault(iso, {"iso": iso})["high" if suffix else "middle"] = [round(v - sum(then) / 20, 2) for v in years]
    warming = {"rows": sorted((r for r in path.values() if "middle" in r and "high" in r), key=lambda r: r["iso"]), "meta": [{"source": "World Bank CCKP (CMIP6, annual mean temperature, median of models; 2015 onward in the arrays)", "script": "pipeline/fetch_outlook.py"}]}
    (ROOT / "data" / "warming.json").write_text(json.dumps(warming, separators=(",", ":")))

    meta = {"source": "World Bank CCKP (CMIP6), World Bank population projections, WRI Aqueduct 4.0", "script": "pipeline/fetch_outlook.py"}
    (ROOT / "data" / "outlook.json").write_text(json.dumps({"rows": [r for r in rows.values() if len(r) > 1], "meta": [meta]}, separators=(",", ":")))
    for key in ["warm_2050", "hot_days_2035", "dry_days_2080", "rain_2050", "pop_2045", "water_2065_high"]:
        print(key, sum(key in r for r in rows.values()), "countries")


if __name__ == "__main__":
    main()
