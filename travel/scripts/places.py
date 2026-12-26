"""Rebuild the local place index with python3 scripts/places.py."""
from io import BytesIO
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile

base = 'https://download.geonames.org/export/dump/'
out = Path(__file__).resolve().parents[1] / 'public' / 'places.tsv'


def source(name):
    with urlopen(base + name) as response:
        return response.read()


def places(name):
    with ZipFile(BytesIO(source(name + '.zip'))) as file:
        for line in file.read(name + '.txt').decode().splitlines():
            yield line.split('\t')


countries = {r[0]: r[4] for line in source('countryInfo.txt').decode().splitlines()
             if line and not line.startswith('#') for r in [line.split('\t')]}
stops = {'Ella Town': 'Ella', 'Sigiriya': 'Sigiriya', 'Udawalawa': 'Udawalawe',
         'Mirissa city': 'Mirissa', 'Nanu Oya': 'Nanu Oya'}
rows = [r for r in places('cities15000') if r[7] != 'PPLX']
for r in places('LK'):
    if r[6] == 'P' and r[2] in stops:
        r[1] = stops[r[2]]
        rows.append(r)

with out.open('w', encoding='utf8') as file:
    for code, country in countries.items():
        print(code, country, sep='\t', file=file)
    for r in sorted(rows, key=lambda row: -int(row[14])):
        if r[17] and r[8] in countries:
            print(r[1], r[8], round(float(r[4]), 3), round(float(r[5]), 3),
                  r[17], '1' if r[7] == 'PPLC' else '', sep='\t', file=file)
