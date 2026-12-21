"""Refreshes every dataset: `yarn data:update`. With --cached, reuses the downloads in raw/."""

import subprocess
import sys
from pathlib import Path

PIPELINE = Path(__file__).resolve().parent
RAW = PIPELINE.parent / "raw"
STEPS = ["fetch_temperature.py", "fetch_context.py", "fetch_events.py", "fetch_climate_finance.py", "predict_funders.py", "fetch_water.py", "fetch_outlook.py", "fetch_displacement.py", "fetch_gcf.py", "fetch_iati.py", "fetch_inform.py", "fetch_conflict.py"]
# Downloads that change at the source. Country outlines do not, so they stay cached.
STALE = ["cckp_*.json", "wdi_*.json", "owid_co2.csv", "area_codes.xml", "crdf/*.xlsx", "unhcr_*.json", "cmip6_*.json", "population_projection.json", "gcf_projects.json", "iati_*.json", "views_forecast.json"]

if "--cached" not in sys.argv:
    for pattern in STALE:
        for path in RAW.glob(pattern):
            path.unlink()

failed = []
for step in STEPS:
    print(f"\n== {step}", flush=True)
    if subprocess.run([sys.executable, "-I", str(PIPELINE / step)]).returncode:
        failed.append(step)
# Last, because it reads what the steps above wrote.
print("\n== briefings.ts", flush=True)
if subprocess.run(["node", str(PIPELINE / "briefings.ts")]).returncode:
    failed.append("briefings.ts")
if failed:
    raise SystemExit(f"\nFailed, their data is unchanged: {', '.join(failed)}")
