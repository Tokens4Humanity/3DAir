from pathlib import Path
import json
base=Path('.local/livesfo/library/sfo-aircraft-library/assets/airliners')
models=json.loads((base/'fleet-build-config.json').read_text())
build=[]
for key,cfg in models.items():
 if not (base/key/'exports').exists():continue
 for m in cfg['liveries']:
  id=m['id'];p=base/key/'exports'/id
  if id.startswith('frontier'):continue
  if (p.with_suffix('.rig.json').exists() or key=='a320' and id in ['delta','jetblue']) and not p.with_suffix('.glb').exists():build.append(key+'/'+id)
order=['a321','a21n','a221','a223','a320','b38m','b739','b737','e75l','b77w','a319','b752','b789-current','a359','a35k','b763','b744f']
build.sort(key=lambda t:order.index(t.split('/')[0]) if t.split('/')[0] in order else 100)
if not (base/'b738/exports/delta.glb').exists():build.insert(0,'b738')
if not (base/'b744-components/neutral.blend').exists():build.insert(0,'b744-components/neutral')
Path('.local/inspect/sfo-queue.json').write_text(json.dumps(build,indent=2))
print('Queued',len(build))
