"""Generate local, aircraft-only registry records. Run with uv run --with pymupdf.
No ownership, contact or address information is copied into the lookup.
The FAA zip is read directly from disk, never unpacked or served.
"""
import csv,hashlib,io,json,re,subprocess,sys,zipfile
from pathlib import Path
import pymupdf
folder=Path('.local/inspect/registry')
folder.mkdir(exist_ok=True,parents=True)
base='https://www.faa.gov/licenses_certificates/aircraft_certification/aircraft_registry/releasable_aircraft_download/index.cfm'
zurl='https://registry.faa.gov/database/ReleasableAircraft.zip'
source=folder/'faa.zip'
if not source.exists() or '--refresh' in sys.argv:
 tmp=folder/'faa.part'
 subprocess.run(['curl','-LsSf','-A','3Dair research/1.0','-e',base,'--max-filesize','180000000','--max-time','200','--retry','2',zurl,'-o',str(tmp)],check=True)
 assert zipfile.is_zipfile(tmp)
 tmp.replace(source)
archive=zipfile.ZipFile(source)
date='%04d-%02d-%02d'%archive.getinfo('MASTER.txt').date_time[:3]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
refs=[{'home':base,'url':zurl,'masterDate':date,'sha256':sha(source)}]
deltas={}
for key,f in [('a320','delta%27s-a320-fleet-list.pdf'),('a330','delta_airbus_a330_fleet_list_09-01-2013.pdf'),('767','delta%27s-767-fleet-list.pdf')]:
 path=Path('assets/reference/Delta/fleet-'+key+'.pdf')
 path.parent.mkdir(exist_ok=True,parents=True)
 url='https://www.deltamuseum.org/docs/site/aircraft-pages/delta-aircraft/'+f
 if not path.exists():subprocess.run(['curl','-LsSf','--max-time','30',url,'-o',str(path)],check=True)
 refs.append({'url':url,'sha256':sha(path)})
 pages=pymupdf.open(path)
 for page in pages:
  text=' '.join(page.get_text().split())
  for m in re.finditer(r'(?:Boeing|Airbus) ([A-Z0-9-]+) (?:P&W )?([A-Z0-9-]+) (\d{3,4}) (N[0-9A-Z]+) (\d+)',text):
   model,engine,ship,reg,sn=m.groups()
   deltas[reg]=(model,engine.replace('CFM56-5-A','CFM56-5A'),ship,int(sn),len(refs)-1,page.number+1)
def rows(name):
 table=csv.reader(io.TextIOWrapper(archive.open(name+'.txt'),encoding='utf-8-sig',errors='replace'))
 columns=[c.strip() for c in next(table)]
 if name=='MASTER':
  assert [columns[i] for i in [0,1,2,3,4,20,33]]==['N-NUMBER','SERIAL NUMBER','MFR MDL CODE','ENG MFR MDL','YEAR MFR','STATUS CODE','MODE S CODE HEX']
 else:assert columns[:3]==['CODE','MFR','MODEL']
 return table
def table(name):return {r[0].strip():[v.strip() for v in r[1:3]] for r in rows(name) if len(r)>2}
ac=table('ACFTREF');eng=table('ENGINE')
known={
 'Airbus':r'^AIRBUS(?: |$)|^AIRBUS CANADA',
 'Yabora':r'^YABORA INDUSTRIA AERONAUTICA',
 'Boeing':r'^BOEING(?: |$)',
 'Embraer':r'^EMBRAER(?: |$)|^EMBRAER-',
 'Cessna':r'^CESSNA(?: |$)',
 'Piper':r'^(?:NEW )?PIPER(?: |$)',
 'Cirrus':r'^CIRRUS(?: |$)',
 'Gulfstream':r'^GULFSTREAM(?: |$)|^GULFSTREAM-',
 'Beechcraft':r'^(?:RAYTHEON AIRCRAFT|BEECH|BEECHCRAFT|HAWKER BEECHCRAFT)(?: |$)',
 'Bombardier':r'^BOMBARDIER(?: |$)|^CANADAIR(?: |$)',
 'Bell':r'^BELL(?: |$)',
 'Diamond':r'^DIAMOND(?: |$)',
 'Pilatus':r'^PILATUS(?: |$)',
 'Textron':r'^TEXTRON AVIATION',
 'Robinson':r'^ROBINSON HELICOPTER',
 'Dassault':r'^DASSAULT(?: |$)|^FALCON JET',
 'De Havilland':r'^DE HAVILLAND',
 'Sikorsky':r'^SIKORSKY(?: |$)',
 'Mooney':r'^MOONEY(?: |$)',
 'HondaJet':r'^HONDA AIRCRAFT',
 'McDonnell Douglas':r'^MCDONNELL DOUGLAS'
}
def brand(m):return next((k for k,p in known.items() if re.search(p,m)),None)
brands={i:brand(row[0]) for i,row in ac.items()}
models={};engines={};fleet={};dl={};dupes=set()
valid=0
for r in rows('MASTER'):
 if len(r)<34 or r[20].strip()!='V':continue
 valid+=1
 number,sn,code,ecode,year=[v.strip() for v in r[:5]]
 reg='N'+number
 ident=r[33].strip().upper()
 if not re.fullmatch(r'A[0-9A-F]{5}',ident) or not re.fullmatch(r'N[1-9][0-9]{0,4}[A-Z]{0,2}',reg):continue
 if ident in fleet or ident in dupes:
  dupes.add(ident);fleet.pop(ident,None);dl.pop(ident,None);continue
 if not brands.get(code):continue
 model=ac[code][1]
 if not re.fullmatch(r'[A-Z0-9. /+()-]{1,30}',model):continue
 models[code]=[brands[code],model]
 e=eng.get(ecode,('',''))[1]
 if not re.fullmatch(r'[A-Z0-9. /+()-]{1,35}',e) or not re.search(r'\d',e):ecode=''
 if ecode:engines[ecode]=e
 fleet[ident]=[reg,code,ecode,int(year) if year.isdigit() and 1900<=int(year)<=int(date[:4])+1 else None]
 if reg in deltas:
  name,engine,ship,serial,ref,page=deltas[reg]
  if not(sn.isdigit() and serial==int(sn)):continue
  # The FAA omits ER on some Boeing subtypes. Use the same base type only.
  if name.removesuffix('ER')!=model.removesuffix('ER'):continue
  dl[ident]=[ship,engine,ref,page]
out=Path('.local/registry')
out.mkdir(exist_ok=True)
assert len(fleet)>100000 and dl['A4000F'][:2]==['3257','CFM56-5A3']
(out/'lookup.json').write_text(json.dumps(dict(date=date,fleet=fleet,models=models,engines=engines,delta=dl),separators=(',',':')))
summary={'sources':refs,'statusV':valid,'indexed':len(fleet),'types':len(models),'engines':len(engines),'duplicatesOmitted':len(dupes),'museumCrossChecks':len(dl)}
Path('public/data/registry.json').write_text(json.dumps(summary,indent=2)+'\n')
print({k:v for k,v in summary.items() if k!='sources'},date)
