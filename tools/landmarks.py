"""Generate regional exterior landmark lists from the GeoNames daily dump
and OurAirports. Heights are source MSL metres until tools/landmarks.mjs
applies a geoid offset. Cities use the natural population cutoff of the map.
"""
import json,csv,math
from pathlib import Path
from zipfile import ZipFile
from collections import defaultdict, Counter
cells=defaultdict(list)
types=Counter()
missing=Counter()
def write(kind,lat,lon,height,name,rank):
 if not -90<=lat<=90 or not -180<=lon<=180:return
 key='%s_%s'%(max(0,min(35,math.floor((lat+90)/5))),math.floor((lon+180)/5)%72)
 cells[key].append([kind,round(lat,5),round(lon,5),height,name,rank])
 types[kind]+=1
with ZipFile('.local/world-places.zip') as archive:
 for row in archive.open('allCountries.txt'):
  if b'\tT\t' not in row and b'\tP\t' not in row:continue
  t=row.split(b'\t')
  if len(t)<19:continue
  mountain=t[7] in (b'MT',b'PK',b'VLC')
  city=t[6]==b'P' and (int(t[14] or 0)>=35000 or t[7]==b'PPLC')
  if not city and not mountain:continue
  name=t[1].decode()
  z=int(t[15] or t[16] or -9999)
  kind='m' if mountain else 't'
  if z < -450 or z>9000:missing[kind]+=1;z=None
  write(kind,float(t[4]),float(t[5]),z,name,(int(t[14] or 0)if city else (2 if t[7]==b'VLC' else int(bool(t[15])))))
with open('.local/airports.csv') as table:
 for t in csv.DictReader(table):
  if t['scheduled_service']!='yes' or not t['iata_code'] or t['type'] not in ['large_airport','medium_airport','small_airport']:continue
  if t['elevation_ft']=='':missing['a']+=1
  write('a',float(t['latitude_deg']),float(t['longitude_deg']),int(float(t['elevation_ft'])*.3048) if t['elevation_ft'] else None,t['iata_code']+' · '+(t['municipality'] or t['name']),int(t['type']=='large_airport'))
print('sources',types,'missing height',missing,len(cells))
Path('.local/inspect/places-source.json').write_text(json.dumps(cells,ensure_ascii=False,separators=(',',':')))
