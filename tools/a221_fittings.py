"""Fit the Delta A220-100's existing retracting legs and folding panels.

The two wheel pairs and wheelbase use Airbus BD500-3AB48-13800-00,
table 4. Local deflections and pin positions are visual estimates.
Run through the isolated Blender MCP build in tools/gear-bays-mcp.py.
"""
from pathlib import Path
import math,json
import bpy
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree

def fit_a221(doc,out,Cut,weights,area3):
 assert bpy.app.version[:2] == (5,2)
 assert doc['geometry']=='9c639d83dc68a0cd'
 parts={m['index']:m for m in doc['meshes']}
 noseZ=doc['dims']['noseZ']
 mainZ=noseZ+13.0988
 track=6.731
 shift=mainZ-16.20625
 stroke=[]
 changes=[]
 def ease(t):
  t=max(0,min(1,t))
  return t*t*(3-2*t)
 def shape(p):
  x=abs(p.x)
  # Shift the main bay and both leaves together. Blend the new station
  # into the existing fairing so that the wing itself remains untouched.
  bay=(1-ease((x-3.32)/.72))*(1-ease((p.y-3.02)/.77))
  bay*=ease((p.z-12.65)/2.8)*(1-ease((p.z-17.02)/2.64))
  lip=ease((x-1.05)/.42)*(1-ease((x-1.83)/.64))
  lip*=ease((p.z-15.09)/.51)*(1-ease((p.z-15.81)/.33))
  return bay*(shift-.118*lip)
 def tree(verts,faces):
  return BVHTree.FromPolygons(verts,faces,all_triangles=True)
 shapes={}
 for idx in [1,3]+list(range(17,28)):
  m=parts[idx]
  pos=[Vector(p)for p in m['positions']]
  shapes[idx]=pos
  if idx not in (1,23,24,26,27):continue
  # The same adjustment applies on both sides of each material seam.
  displacements=[]
  for j,p in enumerate(pos):
   dz=round(shape(p),6)
   if dz:displacements.append([j,dz]);p.z+=dz
  changes.append(dict(index=idx,count=len(pos),offsets=displacements))
 for idx,side in [(21,0),(22,-1),(25,1)]:
  m=parts[idx];pos=shapes[idx]
  joint=m['joints'][0]
  start=len(pos)-720
  base=Vector((0,0,shift if side else noseZ-3.405))
  pivot=Vector(joint['p'])+base
  if not side:pivot.z+=.046
  pair=.889 if side else .4717
  wheels=[]
  rake=side*.3205
  for i,q in enumerate(pos):
   q+=base
   if i<start:q.x+=rake*min(1,max(0,(2.5352-q.y)/2.00395))
  for i in [start,start+360]:
   assert all(all(i<=v<i+360 for v in f)or all(v<i or v>=i+360 for v in f) for f in m['faces'])
   pts=pos[i:i+360]
   bounds=[(min(q[k]for q in pts),max(q[k]for q in pts))for k in range(3)]
   center=Vector([(u+v)*.5 for u,v in bounds])
   radius=(bounds[1][1]-bounds[1][0])*.5
   assert abs(radius-(.53125 if side else .33125))<.002
   sign=1 if center.x>side*3.04 else -1
   dx=round(side*track*.5+sign*pair*.5-center.x,6)
   center.x+=dx
   for q in pts:q.x+=dx
   wheels.append(dict(start=i,count=360,dx=dx,c=[round(v,6)for v in center],
    radius=round(radius,6),width=round(bounds[0][1]-bounds[0][0],6)))
  assert abs(abs(wheels[0]['c'][0]-wheels[1]['c'][0])-pair)<.00001
  stroke.append(dict(index=idx,side=side,rake=round(rake,6),shift=[round(v,6)for v in base],
       p=[round(v,6)for v in pivot],wheels=wheels))

 def pose(idx,v,smooth):
  mat=Matrix.Identity(4)
  for j in parts[idx]['joints']:
   p=Vector(j['p'])
   if idx>21:p.z+=shift
   if idx==21:p.z+=noseZ-3.405+.046
   if idx<21:
    if 'ip' in j:
     t=min(1.,v/(.16 if smooth else .1),(1-v)/(.16 if smooth else .1))
     angle=j['ip'][3]*(ease(t)if smooth else t)
    else:angle=j['f']*(ease(v/.18)if smooth else v)
   else:
    limits=(.175,.825)if idx==21 else (.16,.94)if j['o']else (.03,.82)if abs(j['f'])==140 else (.01,.92)
    t=ease((v-limits[0])/(limits[1]-limits[0]))if smooth else v
    angle=j['o']+j['f']*t
   mat @= Matrix.Translation(p)@Matrix.Rotation(math.radians(angle),4,Vector(j['a']))@Matrix.Translation(-p)
  return mat
 # This conversion has an additional uncut patch of lower wing skin
 # on the starboard side. Trim that patch to the existing perimeter.
 edits=[]; polys=[]; verts=[]
 front_edge=15.74+shift-.121
 cut=Cut([(1.57,front_edge),(1.85,front_edge),(2.46,15.705+shift),
          (3.256,15.84+shift),(3.256,16.59+shift),(1.57,16.739+shift)],-1,2.426)
 for idx,face in enumerate(parts[1]['faces']):
  tri=[(*shapes[1][k],int(i==0),int(i==1))for i,k in enumerate(face)]
  drop=[]
  if (9100<=idx<=9119 or idx in (10019,10020))and cut.overlaps(tri):
   drop,rest=cut.crop(tri)
  if drop:
   edits.append([idx,[[0,*weights(s)]for s in rest if area3(s)>1e-8]])
   assert abs(area3(tri)-area3(drop)-sum(area3(s)for s in rest))<1e-5
  else:rest=[tri]
  for poly in rest:
   at=len(verts)
   polys.extend((at,at+j-1,at+j)for j in range(2,len(poly)))
   verts.extend(p[:3]for p in poly)
 assert len(edits)==15
 print('starboard trim',[e[0]for e in edits])
 skin=tree(verts,polys)
 front=tree(shapes[3],parts[3]['faces'])
 failures={}
 for smooth in (True,False):
  for i in range(101):
   def at(idx):
    mat=pose(idx,i/100,smooth)
    return tree([mat@p for p in shapes[idx]],parts[idx]['faces'])
   for idx,doors in [(21,[17,18,19,20]),(22,[23,24]),(25,[26,27])]:
    leg=at(idx)
    for k in ([3] if idx==21 else [1])+doors:
     body=skin if k==1 else front if k==3 else at(k)
     bad=body.overlap(leg)
     if not bad:continue
     first=len(shapes[idx])-720
     hits=[face for face,fl in bad if max(parts[idx]['faces'][fl])>=first]
     if hits:failures.setdefault((smooth,idx,k),[]).append((i,len(hits),hits[0]))
 print('A221 interference',[(k,v[0],v[-1])for k,v in failures.items()])
 assert not failures,'tyre intersects housing'
 # Keep a black cavity off the skin. Select the recessed walls and roofs
 # in the original mesh, excluding the fairing and exterior coatings.
 lining=[]
 for i in [1,3]:
  group=[]
  for j,face in enumerate(parts[i]['faces']):
   if i==1 and j in {e[0]for e in edits}:continue
   tri=[Vector(parts[i]['positions'][v])for v in face]
   p=sum(tri,Vector())/3
   if i==3:
    keep=all(abs(q.x)<.42 for q in tri)
   else:
    keep=(.38<abs(p.x)<3.32 and 15.52<p.z<16.93 and p.y<2.91 and
      all(abs(q.x)<3.35 and 15.51<q.z<16.96 and q.y<2.93 for q in tri)and
      max(q.y for q in tri)>2.455)
   if keep:group.append(j)
  lining.append(dict(index=i,count=len(parts[i]['faces']),faces=group))
 result=dict(geometry=doc['geometry'],native=True,track=track,mainZ=round(mainZ,6),
  dz=round(shift,6),stroke=stroke,changes=changes,lining=lining,meshes=[dict(index=1,count=len(parts[1]['faces']),edits=edits)])
 print('A221',sum(len(m['offsets'])for m in changes),'displacements',[(v['index'],len(v['faces']))for v in lining])
 (out/(doc['geometry']+'.json')).write_text(json.dumps(result,separators=(',',':'))+'\n')
