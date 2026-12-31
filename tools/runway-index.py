"""Filter the public-domain OurAirports runway file for the local data service.

Supply the CSV inputs described at https://ourairports.com/data/ as arguments.
No flight positions are needed to build this table.
"""
import csv
import json
import sys
from pathlib import Path

def read(path):
    with open(path, newline='', encoding='utf-8-sig') as source:
        yield from csv.DictReader(source)

airports = {a['ident']: a['elevation_ft'] for a in read(sys.argv[1])}
rows = []
for r in read(sys.argv[2]):
    if r['closed'] == '1':
        continue
    name = r['airport_ident']
    elevation = airports.get(name) or r['le_elevation_ft'] or r['he_elevation_ft']
    if not elevation:
        continue
    endpoints = []
    for side in ('le_', 'he_'):
        if not r[side+'latitude_deg'] or not r[side+'longitude_deg']:
            break
        endpoints.append([round(float(r[side+'latitude_deg']),6),round(float(r[side+'longitude_deg']),6),
                          int(float(r[side+'elevation_ft'] or elevation)),r[side+'ident']])
    if len(endpoints) < 2:
        continue
    rows.append([name,int(float(r['width_ft'] or 0)),*endpoints[0],*endpoints[1]])
Path('server/runways.json').write_text(json.dumps(rows, separators=(',',':'))+'\n')
print(len(rows), 'runways with both positions and an elevation')
