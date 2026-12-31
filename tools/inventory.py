from pathlib import Path
import ac3d,collections,json,re,sys
def inspect(p):
 objs=list(ac3d.read_ac(p))
 rec=[]
 for o in objs:
  mn,mx=ac3d.limits(o['vs'])
  fields=(o['name'],o['texture'],o['parent'],len(o['faces']),mn,mx,sorted(set(f[2] for f in o['faces'])))
  rec.append(fields)
 mn,mx=ac3d.limits([v for o in objs for v in o['vs']])
 return dict(path=str(p),bounds=(mn,mx),size=[round(b-a,2) for a,b in zip(mn,mx)],parts=rec,materials=objs[0]['materials'],counts=collections.Counter(o['texture'] for o in objs))
root=Path('.local')
d=root/'ac-index';d.mkdir(exist_ok=True)
files=list((root/'fg-beech-v35').glob('Models/beech35.ac'))+sorted((root/'fg-717').glob('Models/*.ac'))+sorted((root/'fgaddon').glob('*/Models/*.ac'))+sorted((root/'light').glob('*/Models/*.ac'))
for p in files:
 name=p.stem
 if sys.argv[1:] and name not in sys.argv[1:]:continue
 try:
  r=inspect(p)
  (d/(name+'.json')).write_text(json.dumps(r))
  print(name,len(r['parts']),','.join(map(str,r['size'])),','.join(r['counts'].keys())[:59])
 except Exception as e:print('Issue',name,str(e)[:89])
