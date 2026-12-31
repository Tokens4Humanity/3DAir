"""Download the upstream 777 exteriors and independent single-sheet liveries
from the official FlightGear repository. The ICAO type/paint table is reviewed
separately. Interior geometry, scripts and control panels are not required.
"""
import runpy,concurrent.futures as cf,re
from pathlib import Path
src=runpy.run_path('tools/fg-source.py')
get,ls,root=map(src.get,['get','directory','dst'])
jobs=['777/LICENSE','777/AUTHORS','777/777-set-common.xml']
for suffix in ['200','200ER','200LR','300','300ER','F']:
 name='777-'+('200F' if suffix=='F' else suffix)
 jobs.extend(['777/'+name+'-set.xml','777/Models/'+name+'.xml'])
 if suffix!='F':jobs.append('777/Models/'+name+'.ac')
 for p in ls('777/Models/Liveries-'+suffix+'/'):
  if re.fullmatch(r'[A-Z]{3}(-New-livery|_new|-new)?|white|paint1|UAES|QTRcargo|AFR_Cargo|DAL_N701DN|EGY-SA|SIA-9V-SVK|CCA-B-2059|BAW-waves|AAL-N776AN',Path(p).stem) and p.endswith(('.xml','.png')):jobs.append(p)
print('Upstream files selected',len(jobs),flush=True)
with cf.ThreadPoolExecutor(4) as pool:list(pool.map(get,jobs))
imgs=set()
for f in (root/'777/Models').glob('777-*.ac'):
 tex=set(re.findall(r'^texture\s+"([^"]+)"',f.read_text(errors='replace'),re.M))
 for t in tex:
  if re.fullmatch(r'[\w\d_ /+-]+\.(?:png|rgb|jpg)',t) and not re.search('cockpit|flightdeck|interior|passenger|seat|panel',t,re.I):imgs.add('777/Models/'+t)
print('Body files',sorted(imgs),flush=True)
with cf.ThreadPoolExecutor(4) as pool:list(pool.map(get,sorted(imgs)))
