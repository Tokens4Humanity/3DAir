from pathlib import Path
import sys,subprocess,json,time,os,concurrent.futures,threading,traceback
folder=Path('.local/livesfo/library/sfo-aircraft-library').resolve()
base=folder/'assets/airliners'
logs=Path('.local/sfo-logs').resolve();logs.mkdir(exist_ok=True)
cfg=json.loads((base/'fleet-build-config.json').read_text())
selections=sys.argv[2:]
groups={}
for term in selections:
 key=term.split('/')[0]
 assert key in cfg or key=='b738',key
 groups.setdefault(key,[]).append(term)
def build(pair):
 key,jobs=pair
 log=logs/(key+'.txt')
 print('Starting',key,len(jobs),flush=True)
 start=time.time()
 with log.open('w') as stream:
  script='prepare_airliners.py' if key=='b738' else 'build_fleet_aircraft.py'
  proc=subprocess.run([sys.argv[1],'--background','--factory-startup','--disable-autoexec','--threads','3','--python-exit-code','1','--python',str(folder/'scripts'/script),'--',*jobs],cwd=folder,stdout=stream,stderr=subprocess.STDOUT,timeout=1400)
 elapsed=round(time.time()-start,1)
 print('OK' if proc.returncode==0 else 'FAILED',key,elapsed,flush=True)
 return proc.returncode
with concurrent.futures.ThreadPoolExecutor(2) as pool:
 results=list(pool.map(build,groups.items()))
print('DONE',len(results),'groups,',sum(bool(r) for r in results),'failed',flush=True)
