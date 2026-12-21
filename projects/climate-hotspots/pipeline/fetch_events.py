"""Orange and Red climate events from GDACS since 2021, into data/events.json.

GDACS states no reuse licence (checked 2026-12-21), so the output is gitignored: local use only.
"""
import json, time, urllib.request
from datetime import date
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'data'
URL = ('https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=TC;FL;DR;WF'
       '&fromdate={}&todate={}&alertlevel=Orange;Red&pageSize=100&pageNumber={}')

def page(start, end, n):
    req = urllib.request.Request(URL.format(start, end, n), headers={'User-Agent': 'anw-data'})
    for attempt in range(4):
        try:
            body = urllib.request.urlopen(req, timeout=120).read()
            return json.loads(body)['features'] if body.strip() else []
        except Exception:
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))

def main():
    events = {}
    for year in range(2021, date.today().year + 1):
        for n in range(1, 60):
            features = page(f'{year}-01-01', min(date(year, 12, 31), date.today()), n)
            for f in features:
                p, g = f['properties'], f['geometry']
                if g['type'] != 'Point':
                    continue
                isos = {c.get('iso3') for c in p.get('affectedcountries') or []} | {p.get('iso3')}
                events[f"{p['eventtype']}{p['eventid']}"] = {
                    'type': p['eventtype'], 'level': p['alertlevel'], 'date': p['fromdate'][:10], 'name': p['name'],
                    'lon': round(g['coordinates'][0], 2), 'lat': round(g['coordinates'][1], 2),
                    'iso': sorted(i for i in isos if i)}
            if len(features) < 100:
                break
        print(year, len(events))
    rows = sorted(events.values(), key=lambda e: e['date'])
    meta = [{'label': 'Source', 'value': 'GDACS (United Nations and European Commission), https://www.gdacs.org', 'type': 'text'}]
    (DATA / 'events.json').write_text(json.dumps({'rows': rows, 'meta': meta}, separators=(',', ':')))
    print('events', len(rows), {t: sum(e['type'] == t for e in rows) for t in ('TC', 'FL', 'DR', 'WF')})

if __name__ == '__main__':
    main()
