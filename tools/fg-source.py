"""Reproducible, exterior-only selection from FlightGear's public FGAddon SVN.
Read the pinned directories, never follow local paths in model files. Copy notices
and source geometry files unchanged. Never execute aircraft add-on code.
"""
from pathlib import Path
import concurrent.futures,hashlib,subprocess,re,sys,os,json,urllib.parse,time
base='https://svn.code.sf.net/p/flightgear/fgaddon/!svn/rvr/22010/trunk/Aircraft/'
dst=Path('.local/fgaddon')
dst.mkdir(exist_ok=True,parents=True)
targets=['Embraer-ERJ-145','CitationX','Pilatus-PC-12','pc-12','Pilatus-PC-24','Embraer-Phenom-100','ATR-72-500','Cessna-208B','Cessna-208-Caravan','Cessna-210','Cessna-421-Golden-Eagle','Diamond-Da40','Diamond-Da42','TBM-930','Mooney-M-20','pa24-250','pa28-161','Bell-206-JetRanger','Sikorsky-76C','Sikorsky-S92','ec130','Beechcraft-King-Air','c150','c152','c310-family','Piper-PA-32','Piper-PA-18','Falcon-50','Citation-Bravo','b1900d','BAe-125','Cessna337','DHC-8','dhc6','daher-tbm-family']
def url(path):
 return base+urllib.parse.quote(path)
def get(path):
 folder=path.endswith('/')
 name=path+('index.fg' if folder else '')
 f=dst/name
 assert f.resolve().is_relative_to(dst.resolve())
 if f.exists() and f.stat().st_size>0:return f
 f.parent.mkdir(parents=True,exist_ok=True)
 tmp=f.with_suffix(f.suffix+'.tmp')
 r=subprocess.run(['curl','-LsSf','--max-time','90','--retry','2','--retry-delay','2','--max-filesize','75000000',url(path),'-o',str(tmp)],capture_output=True)
 if r.returncode:
  tmp.unlink(missing_ok=True)
  print('Fetch error',path,r.stderr.decode()[-90:],flush=True);return
 tmp.replace(f);return f
def directory(path):
 f=get(path)
 if not f:return []
 return [path+urllib.parse.unquote(a) for a in re.findall('href="([^"]+)"',f.read_text()) if not re.search('(^[/!?.]|:|\.\.)',a)]
def name(a):return a.split('/')[-1]
def index(key):
 files=directory(key+'/')
 for a in files:
  if re.match('license|copying|licence|read.me|readme|authors|credits|copyright|changelog|notice',name(a),re.I) and not a.endswith('/'):get(a)
 model=[a for a in files if a.lower().endswith('/models/')]
 if not model:return
 data=directory(model[0])
 for a in data:
  if a.endswith('/') and re.search(r'/liver(y|ies)/$',a,re.I):directory(a)
  if re.match('license|copying|licence|read.me|readme|authors|credits|copyright|notice',name(a),re.I) and not a.endswith('/'):get(a)
 print(key,' '.join(name(a) for a in data if a.lower().endswith(('.ac','.obj','.gltf','.glb'))),flush=True)
def main():
 with concurrent.futures.ThreadPoolExecutor(4) as pool:
  if len(sys.argv)==1:list(pool.map(index,targets))
  else:
   items=[]
   for arg in sys.argv[1:]:
    if arg.endswith('.json'):items.extend(json.loads(Path(arg).read_text()))
    elif arg.endswith('/'):directory(arg)
    else:items.append(arg)
   list(pool.map(get,dict.fromkeys(items)))
if __name__=='__main__':main()
