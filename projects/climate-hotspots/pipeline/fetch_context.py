"""Extra country indicators and the income group: World Bank WDI and Our World in Data CO2. Both CC BY 4.0, keyless.

Run: python3 pipeline/fetch_context.py  (writes data/context.json, keeps the latest value and its year).
"""
import csv, io, json, urllib.request
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'data'
RAW = DATA.parent / 'raw'
SINCE = 2015
WDI = {'aid_pc': 'DT.ODA.ODAT.PC.ZS', 'forest': 'AG.LND.FRST.ZS', 'renewables': 'EG.FEC.RNEW.ZS', 'agri_gdp': 'NV.AGR.TOTL.ZS'}
OWID = {'co2_pc': 'co2_per_capita', 'co2_cum_share': 'share_global_cumulative_co2'}

def get(url, cache):
    f = RAW / cache
    if not f.exists():
        req = urllib.request.Request(url, headers={'User-Agent': 'anw-data'})
        f.write_bytes(urllib.request.urlopen(req, timeout=180).read())
    return f.read_text()

def main():
    RAW.mkdir(exist_ok=True)
    isos = [c['iso'] for c in json.loads((DATA / 'countries.json').read_text())['rows']]
    values = {iso: {'iso': iso} for iso in isos}

    def keep(iso, key, year, value):
        if iso in values and (key not in values[iso] or year > values[iso][key][1]):
            values[iso][key] = [round(float(value), 3), year]

    # The World Bank's own income groups: LIC, LMC, UMC, HIC.
    for r in json.loads(get('https://api.worldbank.org/v2/country/all?format=json&per_page=400', 'wdi_countries.json'))[1]:
        if r['id'] in values and r['incomeLevel']['id'] in ('LIC', 'LMC', 'UMC', 'HIC'):
            values[r['id']]['income'] = r['incomeLevel']['id']

    for key, code in WDI.items():
        url = f'https://api.worldbank.org/v2/country/all/indicator/{code}?format=json&date={SINCE}:2025&per_page=20000'
        for r in json.loads(get(url, f'wdi_{key}.json'))[1]:
            if r['value'] is not None:
                keep(r['countryiso3code'], key, int(r['date']), r['value'])
    owid = get('https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv', 'owid_co2.csv')
    for r in csv.DictReader(io.StringIO(owid)):
        if int(r['year']) >= SINCE:
            for key, column in OWID.items():
                if r[column]:
                    keep(r['iso_code'], key, int(r['year']), r[column])

    meta = [{'label': 'fetch_context.py', 'value': Path(__file__).read_text(), 'type': 'code', 'lang': 'python'}]
    (DATA / 'context.json').write_text(json.dumps({'rows': list(values.values()), 'meta': meta}, separators=(',', ':')))
    for key in [*WDI, *OWID]:
        print(key, sum(key in v for v in values.values()), 'countries')
    print('income', sum('income' in v for v in values.values()), 'countries')

if __name__ == '__main__':
    main()
