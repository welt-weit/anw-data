"""Whole-country temperature and rainfall (ERA5, via the World Bank Climate Change Knowledge
Portal, CC BY 4.0), the trend hold-out test, and country outlines (Natural Earth).

Writes data/temperature.json, series.json, backtest.json and countries.geojson. Stdlib only.
"""
import json, math, time, urllib.request
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'data'
RAW = DATA.parent / 'raw'  # outside data/, which the web build publishes
YEARS = list(range(1981, 2026))
TRAIN = 30  # fit 1981-2010, test 2011-2025
CCKP = ('https://cckpapi.worldbank.org/cckp/v1/era5-x0.25_timeseries_{0}_timeseries_annual_1950-2025_mean_'
        'historical_era5_x0.25_mean/{1}?_format=json')

def get(url, cache):
    f = RAW / cache
    if f.exists():
        return json.loads(f.read_text())
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'anw-data'})
            body = urllib.request.urlopen(req, timeout=90).read().decode()
            data = json.loads(body)
            f.write_text(body)
            return data
        except Exception:
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))

def mean(v):
    return sum(v) / len(v)

def ols(x, y):
    xm, ym = mean(x), mean(y)
    sxx = sum((a - xm) ** 2 for a in x)
    b = sum((a - xm) * (v - ym) for a, v in zip(x, y)) / sxx
    a0 = ym - b * xm
    s = math.sqrt(sum((v - (a0 + b * a)) ** 2 for a, v in zip(x, y)) / (len(x) - 2))
    return a0, b, s, xm, sxx, len(x)

def write(name, rows):
    meta = [{'label': 'fetch_temperature.py', 'value': Path(__file__).read_text(), 'type': 'code', 'lang': 'python'}]
    (DATA / f'{name}.json').write_text(json.dumps({'rows': rows, 'meta': meta}, separators=(',', ':')))
    print(name, len(rows))

def shapes():
    geo = get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
              'ne_50m_admin_0_countries.geojson', 'ne_50m.geojson')
    fix = {'KOS': 'XKX', 'SDS': 'SSD', 'PSX': 'PSE'}

    def trim(c):
        return [round(c[0], 2), round(c[1], 2)] if isinstance(c[0], (int, float)) else [trim(x) for x in c]

    features = []
    for f in geo['features']:
        iso, g = f['properties']['ADM0_A3'], f['geometry']
        if iso != 'ATA':
            features.append({'type': 'Feature', 'properties': {'iso': fix.get(iso, iso), 'name': f['properties']['NAME']},
                             'geometry': {'type': g['type'], 'coordinates': trim(g['coordinates'])}})
    (DATA / 'countries.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': features}, separators=(',', ':')))
    print('countries.geojson', len(features))

def standard_error(spread, n, year, xm, sxx):
    return spread * math.sqrt(1 + 1 / n + (year - xm) ** 2 / sxx)

def holdout(values):
    """Errors of the 1981-2010 trend on 2011-2025, and each year's miss in standard errors."""
    a, b, s, xm, sxx, n = ols(YEARS[:TRAIN], values[:TRAIN])
    test = list(zip(YEARS[TRAIN:], values[TRAIN:]))
    err = [abs(v - (a + b * y)) for y, v in test]
    return (mean(err), mean([abs(v - mean(values[:TRAIN])) for _, v in test]),
            mean([abs(v - mean(values[TRAIN - 10:TRAIN])) for _, v in test]),
            [e / standard_error(s, n, y, xm, sxx) for e, (y, _) in zip(err, test)])

def main():
    RAW.mkdir(parents=True, exist_ok=True)
    isos = [c['iso'] for c in json.loads((DATA / 'countries.json').read_text())['rows']]
    tas, pr = (get(CCKP.format(v, ','.join(isos)), f'cckp_{v}.json')['data'] for v in ('tas', 'pr'))
    measured = {}
    for iso in isos:
        T = [tas.get(iso, {}).get(f'{y}-07') for y in YEARS]
        P = [pr.get(iso, {}).get(f'{y}-07') for y in YEARS]
        if None not in T and None not in P:
            measured[iso] = (T, P)
    tests = {key: [holdout(v[i]) for v in measured.values()] for i, key in enumerate('TP')}
    # The multiplier that makes the 80% band cover 80% of the test years.
    z = sorted(x for r in tests['T'] for x in r[3])
    k80 = round(z[math.ceil(0.8 * len(z)) - 1], 2)

    series, rows = [], []
    for iso, (T, P) in measured.items():
        a, b, s, xm, sxx, n = ols(YEARS, T)
        base = mean(T[:TRAIN])
        for y, v in zip(YEARS, T):
            series.append({'iso': iso, 'year': y, 'kind': 'obs', 't': round(v, 2), 'fit': round(a + b * y, 2), 'lo': None, 'hi': None})
        for y in range(2026, 2036):
            m, se = a + b * y, standard_error(s, n, y, xm, sxx)
            series.append({'iso': iso, 'year': y, 'kind': 'proj', 't': round(m, 2), 'fit': round(m, 2),
                           'lo': round(m - k80 * se, 2), 'hi': round(m + k80 * se, 2)})
        m, se = a + b * 2035, standard_error(s, n, 2035, xm, sxx)
        recent = P[-25:]
        cv = math.sqrt(mean([(v - mean(recent)) ** 2 for v in recent])) / mean(recent)
        rows.append({'iso': iso, 't_slope': round(b * 10, 2), 't_base': round(base, 2), 't_sd': round(s, 2),
                     't_2035': round(m, 2), 't_2035_lo': round(m - k80 * se, 2), 't_2035_hi': round(m + k80 * se, 2),
                     'emergence': round((m - base) / s, 2), 'rain_cv': round(cv, 3)})
        # Forecast only what beat the naive guess.
    back = []
    for key, name in (('T', 'Annual mean temperature (deg C)'), ('P', 'Annual rainfall (mm)')):
        A = tests[key]
        back.append({'variable': name, 'countries': len(A),
                     'mae_trend': round(mean([r[0] for r in A]), 3), 'mae_long_mean': round(mean([r[1] for r in A]), 3),
                     'mae_last10': round(mean([r[2] for r in A]), 3), 'trend_beats_long_mean': round(mean([r[0] < r[1] for r in A]), 2),
                     'trend_beats_last10': round(mean([r[0] < r[2] for r in A]), 2),
                     'interval80_coverage': round(mean([x <= k80 for r in A for x in r[3]]), 2)})
    write('temperature', rows)
    write('series', series)
    write('backtest', back)
    shapes()
    print('80% multiplier:', k80, '| no country average:', sorted(set(isos) - set(measured)))
    for r in back:
        print(r)

if __name__ == '__main__':
    main()
