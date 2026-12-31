"""Cross sections at registration stations on selected exterior meshes."""
from pathlib import Path
import ac3d,json
for k in 'r22 r44 aa1 pa23 p2002 p2006t p2010 p92 cessna180 cessna195 model18'.split():
 d=json.load(open('.local/ac-index/'+k+'.json'))
 body=next(x for x in ac3d.read_ac(Path(d['path'])) if x['name'].lower()==('boom' if k=='r22' else 'fuselage'))
 print(k,body['texture'],end=' ')
 for plane in [1.1,1.5,2,2.4,2.8,3.2]:
  pts=[]
  for indices,*_ in body['faces']:
   for j,a in enumerate(indices):
    v,w=body['vs'][a],body['vs'][indices[j-1]]
    if v[1]<=-plane<w[1]:
     t=(-plane-v[1])/(w[1]-v[1])
     pts.append((v[0]+t*(w[0]-v[0]),v[2]+t*(w[2]-v[2])))
  if pts:print('%.2f/%.2f'%max(pts),end=' ')
 print()
