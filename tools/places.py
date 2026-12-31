from zipfile import ZipFile
import csv,json
towns=[]
with ZipFile('.local/cities.zip') as archive:
 for row in archive.open('cities15000.txt'):
  a=row.decode('utf-8').rstrip().split('\t')
  if int(a[14])>=35000 or a[7]=='PPLC':towns.append([a[1],a[8],round(float(a[4]),4),round(float(a[5]),4),int(a[14])])
towns.sort(key=lambda t:-t[-1])
ports=[]
for a in csv.DictReader(open('.local/airports.csv')):
 if a['type'] in ['large_airport','medium_airport','small_airport'] and a['scheduled_service']=='yes' and a['iata_code']:
  ports.append([a['municipality'] or a['name'],a['iso_country'],round(float(a['latitude_deg']),4),round(float(a['longitude_deg']),4),a['iata_code'],a['ident']])
with open('public/data/places.json','w') as f:json.dump(dict(towns=towns,ports=ports),f,ensure_ascii=False,separators=(',',':'))
print(len(towns),len(ports))
