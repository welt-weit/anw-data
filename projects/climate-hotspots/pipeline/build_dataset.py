# Builds the hotspot dashboard data: per-country temperature trend + 10-year projection,
# rainfall variability, exposure, income, and OCHA FTS 2026 plan coverage.
# Inputs: base.json (World Bank countries/population/GDP pc PPP + NASA POWER monthly 1981-2025 at capital coordinates),
#         fts.json (OCHA FTS 2026 plans with requirements and funding).
import json, math, sys
import numpy as np
SRC = open(__file__).read()
D = json.load(open('base.json')); F = json.load(open('fts.json'))
C = {c['id']: c for c in D['C']}
yrs = np.arange(1981, 2026, dtype=float)
K80 = 1.60   # |z| multiplier giving 80% hold-out coverage (raw t-interval 1.30 covered only 70%)
def ols(x, y):
    n = len(x); xm = x.mean(); ym = y.mean(); sxx = ((x - xm) ** 2).sum()
    b = ((x - xm) * (y - ym)).sum() / sxx; a = ym - b * xm
    s = math.sqrt(((y - (a + b * x)) ** 2).sum() / (n - 2)); return a, b, s, xm, sxx, n
single = {}
for r in F:
    if len(r['locs']) == 1 and r['req'] and r['funding'] is not None and not any(t in r['name'] for t in ('RRP', 'RMRP', '3RP')):
        single.setdefault(r['locs'][0], []).append(r)
WB=json.load(open('wb_more.json'))
def wbv(k,iso):
    v=WB[k].get(iso);return None if v is None else round(float(v[0]),3)
countries, series = [], []
bt = {'T': [], 'P': []}
for iso, pw in D['power'].items():
    T = np.array([pw['T'].get(str(int(y)), np.nan) for y in yrs]); P = np.array([pw['P'].get(str(int(y)), np.nan) for y in yrs])
    if np.isnan(T).any() or np.isnan(P).any() or (T < -90).any() or (P < -90).any(): continue
    a, b, s, xm, sxx, n = ols(yrs, T)
    base = T[yrs <= 2010].mean()
    for y, v in zip(yrs, T): series.append({'iso': iso, 'year': int(y), 'kind': 'obs', 't': round(float(v), 2), 'fit': round(float(a + b * y), 2), 'lo': None, 'hi': None})
    for y in range(2026, 2036):
        m = a + b * y; se = s * math.sqrt(1 + 1 / n + (y - xm) ** 2 / sxx)
        series.append({'iso': iso, 'year': y, 'kind': 'proj', 't': round(float(m), 2), 'fit': round(float(m), 2), 'lo': round(float(m - K80 * se), 2), 'hi': round(float(m + K80 * se), 2)})
    m35 = a + b * 2035; se35 = s * math.sqrt(1 + 1 / n + (2035 - xm) ** 2 / sxx)
    cv = float(P[-25:].std() / P[-25:].mean())
    pl = single.get(iso); plan = max(pl, key=lambda r: r['req']) if pl else None
    countries.append({'iso': iso, 'name': C[iso]['name'], 'region': C[iso]['region']['value'].strip(), 'income': C[iso]['incomeLevel']['value'],
        'lat': float(C[iso]['latitude']), 'lon': float(C[iso]['longitude']),
        'pop': D['pop'].get(iso, [None, None])[1], 'gdp': D['gdp'].get(iso, [None, None])[1],
        't_slope': round(float(b * 10), 2), 't_base': round(float(base), 2), 't_sd': round(float(s), 2),
        't_2035': round(float(m35), 2), 't_2035_lo': round(float(m35 - K80 * se35), 2), 't_2035_hi': round(float(m35 + K80 * se35), 2),
        'emergence': round(float((m35 - base) / s), 2), 'rain_cv': round(cv, 3),
        'undernourish': wbv('undernourish',iso), 'ag_empl': wbv('ag_empl',iso), 'water_stress': wbv('water_stress',iso), 'coast5m': wbv('coast5m',iso),
        'poverty': wbv('poverty',iso), 'elec': wbv('elec',iso), 'water_basic': wbv('water_basic',iso), 'pm25': wbv('pm25',iso),
        'pop_grow': wbv('pop_grow',iso), 'pop_growth_2035': (round(float(WB['pop2035'][iso][0]/D['pop'][iso][1]-1),3) if iso in WB['pop2035'] and D['pop'].get(iso,[None,None])[1] else None),
        'plan_name': plan['name'] if plan else None, 'plan_req': plan['req'] if plan else None,
        'plan_funding': plan['funding'] if plan else None, 'plan_cov': round(plan['funding'] / plan['req'], 3) if plan else None})
    # hold-out backtest: fit 1981-2010, test 2011-2025
    tr = yrs <= 2010; te = ~tr
    for key, Y in (('T', T), ('P', P)):
        a2, b2, s2, xm2, sxx2, n2 = ols(yrs[tr], Y[tr]); pred = a2 + b2 * yrs[te]
        se = s2 * np.sqrt(1 + 1 / n2 + (yrs[te] - xm2) ** 2 / sxx2)
        bt[key].append((np.abs(Y[te] - pred).mean(), np.abs(Y[te] - Y[tr].mean()).mean(), np.abs(Y[te] - Y[tr][-10:].mean()).mean(), (np.abs(Y[te] - pred) <= 1.30 * se).mean()))
back = []
for key, name in (('T', 'Annual mean temperature (deg C)'), ('P', 'Annual mean rainfall (mm/day)')):
    A = np.array(bt[key])
    back.append({'variable': name, 'countries': len(A), 'mae_trend': round(float(A[:, 0].mean()), 3), 'mae_long_mean': round(float(A[:, 1].mean()), 3),
        'mae_last10': round(float(A[:, 2].mean()), 3), 'trend_beats_long_mean': round(float((A[:, 0] < A[:, 1]).mean()), 2),
        'trend_beats_last10': round(float((A[:, 0] < A[:, 2]).mean()), 2), 'interval80_coverage': round(float(A[:, 3].mean()), 2)})
meta = [{'label': 'build_dataset.py', 'value': SRC, 'type': 'code', 'lang': 'python'},
        {'label': 'Inputs', 'value': 'World Bank WDI (undernourishment, agricultural employment, freshwater withdrawal, population below 5 m elevation, poverty at $3/day, electricity and basic water access, PM2.5 exposure, population growth, HNP population projection 2035); NASA POWER monthly T2M and PRECTOTCORR 1981-2025 at each capital; World Bank SP.POP.TOTL and NY.GDP.PCAP.PP.CD (latest 2019-2024); OCHA FTS 2026 plans (requirements, incoming funding)'}]
for name, rows in (('countries', countries), ('series', series), ('backtest', back)):
    json.dump({'rows': rows, 'meta': meta}, open(f'{name}.json', 'w'), separators=(',', ':'))
    print(name, len(rows))
