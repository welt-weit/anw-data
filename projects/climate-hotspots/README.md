# Climate hotspot and funding-gap dashboard

Free tool for the sustainability and climate space: where are the hotspots that need more
funding, using past data extrapolated into the future and several sources combined. Built from
the ANW Open Dataset Collection (wiki DB `b2825067-9f05-4ff7-98b8-9519ae13b33f`, 430 rows).

Prototype: https://claude.ai/artifact/YMed8GaMwApRVsbciM6FP2 (brief dated 2026-12-21).

## Run

    cd projects/climate-hotspots
    yarn dev            # http://127.0.0.1:4175
    yarn verify         # typecheck, tests, build
    yarn data:update    # downloads every source again and rewrites data/

The page opens on where the pressure grows, then asks who is exposed and who receives the money, each with one map, one list and a country card. Link to one with
`?tab=overview|gap|outlook|exposed|money` (with `&year=2080`, `&high=1` and `&c=NER` for a year, high emissions and a
country), embed its map or list alone with `&view=map` or `&view=list`, and match
the host page with `?theme=light` or `?theme=dark`. The map is MapLibre with OpenStreetMap vector
tiles from OpenFreeMap (keyless, attribution on the map).

## Updating the data

`yarn data:update` downloads every source again and rewrites `data/`. Add `--cached` to reuse the
downloads in `raw/`. It needs Python with `openpyxl` (`pipeline/requirements.txt`). A step that fails
leaves its old data in place and is named at the end. Not covered: `countries.json` (see below).

The finance figures are commitments. Bilateral activities with a Rio climate marker count in full,
so they are higher than what donors report to the UNFCCC.

## Who is exposed and gets little

Climate picks the countries, money orders them. Exposure is a weighted mean of percentiles of heat
pressure by 2035, drought, water stress, river floods, rainfall variability and land below 5 m.
The group is the most exposed third of the World Bank's low and lower-middle income countries,
ordered by adaptation commitments per person (2020-2024), least first. Nothing is modelled.

How much the weights matter was measured on an earlier version of the score (2026-12-21: of the 10
worst-funded, 8 stayed with equal weights, 5 on heat alone, 6 without heat) and is due again. Per person counts against very large countries, and politics,
sanctions and conflict explain much of who gets little.

An earlier version split the money by climate pressure and country size into a "fair share" and
showed a billion-dollar shortfall. It was removed: splitting by population alone gave the same
total, so climate hardly entered it.

## Who receives the money, and 2050

- **Money:** share of adaptation commitments by first recipient, plus main funders, sectors and
  funders active in the region but absent from a country.

## Hotspots and gaps (the opening view)

One map of where the pressure is greatest and who gets little, with a play button and a slider from 2012
to 2080 (`?tab=overview&year=2050&bar=0.45`).

**Ahead (2030 to 2080).** A hotspot is a country whose pressure (the mean of the five pressures under
"Where does it get worse", on fixed scales) reaches the bar: 45 of 100 unless the slider on the page or
`&bar=` moves it (30 to 70). Hotspots are coloured by the adaptation money per person they get against the
middle of the most exposed poorer countries: under half, below, or above; high-income hotspots are shown but
not compared. Money is held at its 2020-24 level in every year, so the animation shows pressure growing
against money that does not. It is not a forecast of funding. Population projections end in 2050, so the
people count after that uses the 2050 growth.

**Back (2012 to 2024).** There is no pressure score for past years, so the group is the most exposed third of
the low and lower-middle income countries (fixed by climate exposure), and each is set against the middle of
the group in that year: the money it got (three-year mean of the OECD commitments, per person living there
today). The glow is measured warming against 1995-2014 (ERA5). Funders reported the adaptation marker from
2010, so earlier years would show nothing, and part of the rise through the early years is better reporting
rather than more money: compare countries within a year, not the level across years.

Code: `web/src/hotspots.ts`.

## Where are the gaps

The second view. For each of five measures of need (climate exposure, pressure by 2050, INFORM
risk 2050, INFORM hazard 2050 and undernourishment; `web/src/gap.ts`) a country's adaptation money per person is set against the median of the
12 countries nearest in need. A country gets "less" (or "more") only if it is under half (over twice)
of that on every measure. It says who is out of line with equally needy countries, not what is fair.
INFORM's hazard figure covers floods, cyclones and drought, but nothing counts sea-level rise on its own, so small island states show as above their
peers, and countries that fund their own adaptation (India, China) show as below. Money is commitments,
2020-2024, loans included; high-income countries are left out. Tested in `web/src/gap.test.ts`.
A first version split the total in proportion to population times need; it made island states look
700 times over and ranked China and India as the biggest gaps, so it was dropped.

Peer-group size: counting all non-high-income countries, 18 are "less" and 10 are "more" with 8, 12
and 20 peers alike (20 / 20 / 21 and 12 / 12 / 13 in each run), so the verdict does not hang on the choice
of 12. The page lists only low and lower-middle income countries, so its counts are smaller.

**Likely.** A country where all but one of at least four measures say under half (or over twice),
and the median agrees, is listed after the sure ones as "likely". The headline count stays strict.

**Aid cuts.** The "If the big donors cut as in 2025" layer and the list column take the share of a
country's adaptation money that comes from the United States, Germany, France, the United Kingdom and
Japan, and apply each donor's 2025 fall in total aid (OECD preliminary data, April 2026: United
States -56.9 %, Germany -17.4 %, France -11 %, United Kingdom -11 %, Japan -6 %; these five made
95.7 % of the fall; the OECD projects a further fall in 2026). It illustrates exposure; adaptation
budgets are not known to have moved the same way, and it is not a forecast. The CRS file carries
commitments only, so disbursements and grant against loan are not shown beyond the instrument split.

## Where does it get worse

Every five years from 2030 to 2080 (20-year model averages; water is a straight line between
Aqueduct's 2030, 2050 and 2080), middle or high emissions, all from published models: days over 35 °C (and with a heat
index over 35 °C, which counts humidity), longest dry spell and heaviest five days of rain (CMIP6, World Bank CCKP), water stress (WRI
Aqueduct 4.0) and population growth (World Bank, which ends in 2050). The score is the mean of the
five on fixed scales (`web/src/worse.ts`), so it moves with the period. Weights and scales are our
choice. River and sea floods, crop yields, conflict and incomes are not in it.

Cross-check against INFORM Climate Change for 2050 (`python3 pipeline/test_inform.py`, 65 countries,
2026-12-21): the orders agree only weakly (rank correlation 0.26 with its 2050 risk). Niger, Burkina
Faso, Chad and Mali are in both top tens (middle scenario). Mauritania, which we rank third, is 49th
there, and it ranks Afghanistan, South Sudan, the Central African Republic and DR Congo far above
us: it counts conflict and the ability to cope, we count climate and people.

## Forecasts and AI

- **Funders that may arrive. Not shown on the page since 2026-12-22**, because the IATI check
  below does not confirm it beats the simple region-share rule; the pipeline and
  `data/predictions.json` stay so it can be tested again once the OECD publishes 2025. (`pipeline/predict_funders.py` builds 18 signals per funder and
  country, `pipeline/funder_model.ts` trains): which funders with no adaptation money in a country
  in 2020-2024 commit at least US$ 1 million in 2025-2027. A logistic regression and boosted trees,
  averaged. Signals and model were chosen on 2019-2021, then tested once on 2022-2024: AUC 0.87
  against 0.81 for the best simple rule, and 23% of the three named per country arrived (rule 16%,
  the earlier five-signal model 17%, base rate 2.6%). The page shows the rate observed per band.
  No forecast is written if it loses to the rules. 2025 and 2026 are not published by the OECD yet.
  An early check against IATI activities started since 2025 (`python3 pipeline/test_iati.py`, 29
  funders, matched on title words) does **not** confirm the lead over the rules: named funders show
  up in 7.3% of cases against 3.5% for any pair, but the region-share rule reaches 8.3% (difference
  within chance). Higher odds do show up more often: 2.5%, 7%, 17% across the three main bands.
- Temperature follows each country's trend, shown only if it beats a naive guess on 2011-2025.
- `yarn data:briefings` has Claude write a short text per country (also the last step of
  `data:update`). It needs `ant auth login` or `ANTHROPIC_API_KEY`, sends the figures as one batch,
  rewrites only countries whose figures changed, and drops any text containing a number that is not
  in them. `--dry-run` shows the request; `--limit=N` and `--only=KEN,NER` make a trial run.
  Without credentials, `--dry-run` prints the figures per country; texts written elsewhere go in with
  `--import=file.json` (`{"ISO": "text"}`) through the same number check. All 211 were written that way
  on 2026-12-22. A text is tied to a hash of its figures, so a data update that changes a country's
  figures drops its text until it is written again.

## What is in this folder

| File | State |
|---|---|
| `data/countries.json` | Recovered, checksum matches the prototype. 211 countries. |
| `pipeline/build_dataset.py` | Recovered from the dataset's `meta`. Needs `numpy` and three inputs. |
| `web/` | The dashboard. |
| `prototype/dashboard.html` | Recovered prototype page, kept for reference. Written for the Claude dashboard runtime (`dash.*`), so it does not run here. |

**Missing:** `build1.py` (NASA POWER + World Bank base, writes `base.json`), `build2.py`
(`fts.json`), `wb_more.py` / `wb_more2.py` (`wb_more.json`), `model.py`, `calib.py`, `mk.js`
(map shapes). Without them `countries.json` cannot be rebuilt. It still supplies the country list
and the older development indicators; its temperature and rainfall figures are replaced by
`data/temperature.json`.

Rerun order once the fetchers exist: build1, build2, wb_more, wb_more2, build_dataset.

## Sources and licences

| Source | Used for | Licence |
|---|---|---|
| ERA5 via the World Bank Climate Change Knowledge Portal, country averages 1981-2025 | temperature, rainfall | CC BY 4.0 (contains Copernicus Climate Change Service information) |
| World Bank WDI + HNP projections | population, income, development indicators | CC BY 4.0 |
| OCHA FTS 2026 plans | funding coverage (32 single-country plans) | usable with attribution |
| Natural Earth 50m | map outlines | public domain |
| World Bank WDI: aid per person, forest, renewables, farming share | context, optional factors | CC BY 4.0 |
| Our World in Data, CO₂ dataset | emissions per person and cumulative share | CC BY 4.0 |
| GDACS Orange/Red climate alerts since 2021 | map markers, per-country list, optional factor | **no reuse licence stated**: `events.json` is gitignored, confirm before publishing |
| OECD climate-related development finance, recipient view, 2020-2024 | climate, adaptation and development-bank finance per country | OECD publishes data as CC BY 4.0: OECD's general terms allow copying, adapting and commercial reuse with credit; data may carry third-party restrictions stated in its metadata, so **confirm for the CRS files before publishing** |
| WRI Aqueduct 4.0 country rankings | water stress, drought and river flood risk | CC BY 4.0 |
| VIEWS Conflict Forecasts, viewsforecasting.org (Uppsala University, PRIO) | armed violence, next 12 months | CC BY-SA 4.0, share-alike: `data/conflict.json` keeps it |
| INFORM Climate Change (JRC), zenodo.org/records/14537485 | crisis risk today and 2050 | CC BY 4.0 |
| UNHCR Refugee Data Finder, latest year | people displaced, fled and hosted | CC BY 4.0: **confirm before publishing** |
| Green Climate Fund project API | approved money, projects, share paid out, per country | **non-commercial reuse only**: `gcf.json` is gitignored, ask GCF before publishing |
| IATI publishers via d-portal.org | climate and resilience activities since 2025 | **differs by publisher**: `iati.json` is gitignored, check each before publishing |
| OpenStreetMap data via OpenFreeMap | base map | ODbL, attribution on the map |

Excluded: WorldClim (non-commercial, no redistribution), ND-GAIN (no licence stated).

## Verified findings

- Temperature trend extrapolation has skill (ERA5 country averages, fit 1981-2010, test
  2011-2025): error 0.34 C against 0.74 for the long-run mean; better in 99% of countries.
- Rainfall trend extrapolation has **no** skill (better in 46%). Show past variability only,
  never a rainfall forecast.
- The 80% band uses a multiplier of 1.35, chosen on the same test window so that it covers 80%.
- Heat pressure = CMIP6 warming by 2050 (middle scenario, against 1995-2014) / residual SD of the measured yearly temperature.

## Known weaknesses

- FTS is a proxy, conflict-dominated, with a single-country plan for only 32 countries. No open
  climate-adaptation finance dataset found yet (Climate Funds Update licence unstated, GCF restricted).
- Country averages hide differences inside large countries; sub-national data would show them.
  Kosovo has no ERA5 average and keeps the capital-point figures.
- World Bank values are the latest of 2012-2024, so ages differ. The governance indicator failed
  to load. 15 countries lack population or income.
- The score is percentile-based and weight-dependent; the ranking itself is not validated.

## Live endpoints probed 2026-12-21

Fresh and keyless: NWS alerts, USGS quakes, GDACS, Energy-Charts, ECMWF open forecasts, NOAA
coral heat (ERDDAP), OCHA FTS (`api.hpc.tools/v1`), CCKP (static). Free key needed: GFW,
OpenAQ, EIA, Ember, HDX HAPI. Broken or throttled: UK Carbon Intensity, Open-Meteo free API,
ThinkHazard, Climate Watch, GrantNav.

## Next steps (proposed)

1. Recover or rewrite the fetch scripts.
2. Decide delivery: static site with scheduled data refresh, embeddable by iframe.
3. Run `yarn data:update` on a schedule.
4. Move from country averages to sub-national data (CCKP, CHELSA).
5. Live pulse layer: GDACS events, ECMWF extremes, NOAA coral heat, joined to plan funding.
6. Register free keys (Frank decides which): Ember, OpenAQ, GFW, HDX HAPI.
7. Validate the ranking against an external hazard or risk index; write the methodology page.
