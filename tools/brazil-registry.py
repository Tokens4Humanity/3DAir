"""Write a minimal, local technical lookup. Owner and sales data are discarded."""
import csv, io, json, re, hashlib, sys, urllib.request, collections
from pathlib import Path
src='https://sistemas.anac.gov.br/dadosabertos/Aeronaves/RAB/dados_aeronaves.csv'
inputs=sys.argv[1:]
if inputs: data=Path(inputs[0]).read_bytes()
else:
    with urllib.request.urlopen(src,timeout=240) as r:data=r.read()
stream=io.StringIO(data.decode('utf-8-sig'))
date=re.fullmatch(r'Atualizado em: (\d{4}-\d{2}-\d{2})',next(stream).strip())[1]
makers={'CESSNA AIRCRAFT':'Cessna','EMBRAER':'Embraer','NEIVA':'Neiva','PIPER AIRCRAFT':'Piper','ROBINSON HELICOPTER':'Robinson','BEECH AIRCRAFT':'Beechcraft','BEECHCRAFT CORPORATION':'Beechcraft','HAWKER BEECHCRAFT':'Beechcraft','AIR TRACTOR':'Air Tractor','CIRRUS DESIGN':'Cirrus','TEXTRON AVIATION':'Textron','BELL HELICOPTER':'Bell','AIRBUS S.A.S.':'Airbus','HELIBRAS':'Helibras','RAYTHEON AIRCRAFT':'Raytheon','BOEING COMPANY':'Boeing','YABORA INDUSTRIA AERONAUTICA S.A':'Embraer','PILATUS':'Pilatus','AIRBUS HELICOPTERS':'Airbus Helicopters','GULFSTREAM AEROSPACE':'Gulfstream','BOMBARDIER':'Bombardier','LEARJET':'Learjet','AEROSPATIALE':'Aérospatiale','DE HAVILLAND':'De Havilland'}
rawcount=0
rows=collections.defaultdict(list)
for r in csv.DictReader(stream,delimiter=';'):
    rawcount+=1
    if r['DT_CANC'] or not r.get('CD_TIPO_ICAO'):continue
    key=r['MARCAS'].strip().replace('-','')
    code,model,year=r['CD_TIPO_ICAO'].strip(),r['DS_MODELO'].strip(),r['NR_ANO_FABRICACAO'].strip()
    if not re.fullmatch(r'P[PRSTU][A-Z]{3}',key) or not re.fullmatch('[A-Z0-9]{2,4}',code):continue
    if not re.fullmatch(r'[A-Z0-9 ./()\-+]{2,38}',model) or model in ('0000','NAO INFORMADO'):continue
    make=makers.get(r['NM_FABRICANTE'].strip())
    if not make:continue
    rows[key[:2]+'-'+key[2:]].append([code,make,model,int(year) if re.fullmatch(r'(19|20)[0-9]{2}',year) else None])
fleet={k:v[0] for k,v in rows.items() if len(v)==1}
if rawcount<25000 or len(fleet)<7200:raise ValueError('Incomplete ANAC snapshot')
info={'source':'Registro Aeronáutico Brasileiro · Agência Nacional de Aviação Civil, Brasil','home':'https://sistemas.anac.gov.br/dadosabertos/Aeronaves/RAB/','url':src,'date':date,'sha256':hashlib.sha256(data).hexdigest(),'records':len(fleet),'fields':['registration','ICAO aircraft type','normalized manufacturer','model','year'],'changes':'Technical fields only. Cancellations, ambiguous entries and unrecognized manufacturers are excluded. Manufacturer names simplified. No owners, operators or financial records retained. This table does not supply Mode S codes.'}
Path('.local/registry').mkdir(parents=True,exist_ok=True)
Path('.local/registry/br.json').write_text(json.dumps({'date':date,'fleet':fleet},ensure_ascii=False,separators=(',',':')))
Path('public/data/br-registry.json').write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n')
print(rawcount,'rows read,',len(fleet),'active technical entries',date)
