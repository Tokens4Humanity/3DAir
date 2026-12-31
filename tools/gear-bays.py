"""Fit and cut exterior gear doors from the open fleet, using Blender 5.2.

Run tools/gear-sections.mjs first. Each patch is bound to the exact compressed
geometry hash. Barycentric coordinates let each airline retain its own finish,
UV seams and normals. Locations are metres from the aircraft nose (+Z aft).
"""
import math,json,bpy
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
folder=Path('.local/mechanics')
def build(doc):
 pts=[];faces=[];owners=[]
 for part in doc['meshes']:
  if part['joints']:continue
  start=len(pts)
  pts.extend(part['positions'])
  faces.extend([tuple(j+start for j in f) for f in part['faces']])
  owners.extend([part['index']]*len(part['faces']))
 body=BVHTree.FromPolygons(pts,faces,all_triangles=True)
 def sample(x,z):
  p,n,idx,d=body.ray_cast((x,-1,z),(0,1,0),10)
  return (owners[idx],round(p.y,4)) if p else (None,None)
 return sample

from collections import Counter

DEST=Path("public/mechanisms")
DEST.mkdir(exist_ok=True,parents=True)
EPS=1e-8

def pairs(points):
 return zip(points,points[1:]+points[:1])

def cyclic_area(poly):
 return sum(a[0]*b[1]-b[0]*a[1] for a,b in pairs(poly))*.5

def rectangle(x0,x1,z0,z1):
 return [(x0,z0),(x1,z0),(x1,z1),(x0,z1)]

def outline(side,xz):
 return [(side*x,z) for x,z in xz]

def split(poly,plane):
 # Vertices carry XYZ and the first two weights in the original triangle.
 # Keep the seam on both sides so a closed door rejoins without a crack.
 a,b,c,d=plane
 values=[x*a+y*b+z*c+d for x,y,z,*_ in poly]
 if min(values)>=-EPS:return poly,[]
 if max(values)<=EPS:return [],poly
 inside=[];outside=[]
 for i,p in enumerate(poly):
  s=values[i-1];t=values[i]
  if s>EPS and t< -EPS or s< -EPS and t>EPS:
   f=s/(s-t)
   cross=tuple(x+f*(y-x) for x,y in zip(poly[i-1],p))
   inside.append(cross);outside.append(cross)
  if t>=-EPS:inside.append(p)
  if t<=EPS:outside.append(p)
 return inside,outside

def area3(poly):
 if len(poly)<3:return 0
 p=[Vector(v[:3])for v in poly]
 return sum((p[i-1]-p[0]).cross(p[i]-p[0]).length for i in range(2,len(p)))*.5

def rounded(pts):
 return [round(v,6)for v in pts]

class Cut:
 def __init__(self,section,door,lid):
  self.door=door
  if cyclic_area(section)<0:section=section[::-1]
  for i,q in enumerate(section):
   assert cyclic_area([section[i-2],section[i-1],q])>=-EPS,('Expected convex door',door)
  self.planes=[(0,-1,0,lid)]
  for (x,z),(q,r)in pairs(section):
   self.planes.append((z-r,0,q-x,x*r-q*z))
  xs,zs=zip(*section)
  self.x0,self.x1=min(xs),max(xs)
  self.z0,self.z1=min(zs),max(zs)
  self.lid=lid

 def overlaps(self,poly):
  return (max(p[0]for p in poly)>self.x0 and min(p[0]for p in poly)<self.x1
    and max(p[2]for p in poly)>self.z0 and min(p[2]for p in poly)<self.z1
    and min(p[1]for p in poly)<self.lid)

 def crop(self,poly):
  keep=[];part=poly
  for plane in self.planes:
   part,remaining=split(part,plane)
   if len(part)<3:return [],[]
   if len(remaining)>=3:keep.append(remaining)
  if area3(part)<1e-9:return [],[]
  return part,keep

def weights(part):
 out=[]
 for p in part:
  a=max(0,min(1000000,round(p[3]*1000000)))
  b=max(0,min(1000000-a,round(p[4]*1000000)))
  out.extend([a,b])
 return out

class Assembly:
 def __init__(self,doc):
  self.doc=doc
  self.sample=build(doc)
  self.dim=doc['dims']
  self.a220=doc['af']=='a223'
  self.track=6.731 if self.a220 else 9.30
  self.wheelbase=15.2324 if self.a220 else 19.69 if doc['af']=='b762f' else 22.76
  self.Z=self.dim['noseZ']+self.wheelbase
  self.cuts=[];self.panels=[];self.liners=[];self.stroke=[]
  self.edits=[]
  self.plan()
  self.machine()
  self.cut()

 def height(self,x,z):
  # On this source, only the port wing has a pre-cut strut recess. Use
  # its intact opposite surface to recover the exterior of the missing door.
  if self.a220 and x<0 and z>10:x=-x
  n,y=self.sample(x,z)
  return y

 def door(self,name,x,front,aft,angle,close=False):
  p=Vector((x,self.height(x,front),front))
  end=Vector((x,self.height(x,aft),aft))
  axis=(end-p).normalized()
  ip=[0,0,.165,angle,.842,angle,1,0 if close else angle]
  self.panels.append(dict(name=name,p=rounded(p),a=rounded(axis),ip=ip))
  return len(self.panels)

 def rim(self,points,ceiling,depth=1.6):
  # Only close the surface visible through the opening. No cabin or
  # wheel-well interior is needed for this external inspection.
  if cyclic_area(points)<0:points=points[::-1]
  center=sum((Vector(p)for p in points),Vector((0,0)))/len(points)
  lower=[];upper=[]
  for a,b in pairs(points):
   a=Vector(a);b=Vector(b)
   count=math.ceil((a-b).length/.095)
   for i in range(count):
    x,z=a.lerp(b,i/count)
    y=self.height(x,z)
    if y is None:continue
    lower.append(rounded((x,y+.003,z)))
    upper.append(rounded((x,min(ceiling,y+depth),z)))
  assert len(lower)>=3
  self.liners.append([lower,upper])

 def plan(self):
  if self.a220:
   h,start,split,end,ceiling=.436,1.205,3.012,3.92,3.0
  else:
   h,start,split,end,ceiling=.694,.858,3.52,4.98,4.82
  self.rim(rectangle(-h,h,start,end),ceiling,2.38)
  for side,hand in [(-1,'port'),(1,'starboard')]:
   for i,(a,b,closing)in enumerate([(start,split,True),(split,end,False)]):
    name='Nose '+hand+(' forward'if not i else ' aft')
    panel=self.door(name,side*h,a,b,side*(93 if closing else 87),closing)
    self.cuts.append(Cut(rectangle(0,side*h,a,b),panel,ceiling))
   z=self.Z
   if self.a220:
    # Paired circular openings leave the lower sidewalls exposed at cruise.
    circle=[(side*(1.093+.604*math.cos(i*math.tau/40)),z+.612*math.sin(i*math.tau/40))for i in range(40)]
    self.cuts.append(Cut(circle,-1,2.898))
    self.rim(circle,2.963,1.65)
    a,b=z-.876,z+.013
    panel=self.door('Main '+hand+' strut',side*3.635,a,b,side*99)
    if side==1:self.panels[panel-1]['mirror']=3
    box=rectangle(side*1.665,side*3.635,a,b)
    self.cuts.append(Cut(box,panel,2.587))
    self.rim(box,2.609,.143)
   else:
    # Inboard doors return to the fairing. The outboard panel stays by
    # the leg, leaving the deployed truck and all four wheels in view.
    a,b=z-1.487,z+1.487
    x0,x1,x2=.688,2.59,5.32
    inner=self.door('Main '+hand+' inboard',side*x0,a,b,-side*87,True)
    self.cuts.append(Cut(rectangle(side*x0,side*x1,a,b),inner,3.095))
    self.rim(rectangle(side*x0,side*x1,a,b),3.12,.87)
    a,b=z-1.04,z+1.258
    outer=self.door('Main '+hand+' outboard',side*x2,a,b,side*89)
    box=outline(side,[(x1,a-.397),(x2-.45,a),(x2,a+.32),(x2,b-.27),(x2-.28,b),(x1,b+.161)])
    self.cuts.append(Cut(box,outer,3.347))
    self.rim(box,3.408,.34)


 def machine(self):
  # Match C and D on the Airbus drawing and the Boeing axle spacing.
  # Rotate about adjusted hard points instead of hiding the bogies on
  # the way up. The motion table is reversible for interactive scrubbing.
  for mesh in self.doc['meshes']:
   if not mesh['joints']:continue
   j=mesh['joints'][0]
   assert j['t']=='r' and j['c']=='gear'
   pivot=Vector(j['p'])
   side=0 if abs(pivot.x)<.01 else 1 if pivot.x>0 else -1
   shift=Vector((0,0,0))
   if side:
    shift.x=side*(self.track-self.dim['track'])*.5
    shift.z=self.Z-self.dim['mainZ']
    pivot+=shift
    pivot.x-=side*(.173 if self.a220 else .33)
    pivot.y+=.248 if self.a220 else .303
   elif self.a220:
    shift.x=.0325
    pivot.y+=.075
   up=-side*85 if self.a220 and side else (114 if self.a220 else 95 if side else 120)
   fit=dict(index=mesh['index'],side=side,shift=rounded(shift),p=rounded(pivot),up=up)
   if not self.a220 and side and mesh['name']=='gear strut':
    # Two distinct components were welded to the leg's animation by the
    # source rig. Preserve their attachment stations. Their arms fold
    # independently about a knee when the bogie moves toward the keel.
    fits=[]
    for start,stop in [(0,70),(70,118)]:
     vertices=[Vector(p)+shift for p in mesh['positions'][start:stop]]
     assert all(all(start<=v<stop for v in f) or all(v<start or v>=stop for v in f) for f in mesh['faces'])
     ys=[v.y for v in vertices]
     x=min(abs(v.x)for v in vertices)+.055
     assert 3.04<x<3.86
     z=(min(v.z for v in vertices)+max(v.z for v in vertices))*.5
     fixed=rounded((side*x,max(ys),z))
     foot=rounded((side*self.track*.5,min(ys)+.071,z))
     fits.append([fixed,foot])
    fit['stays']=fits
    fit['firstRigid']=118
   if self.a220:
    # Each wheel is a welded connected component of the original gear
    # mesh. Record its vertex run rather than recolouring the belly paint.
    count=len(mesh['positions'])
    pair=.889 if side else .4717
    wheels=[]
    for i in [count-1348,count-674]:
     pts=mesh['positions'][i:i+674]
     bounds=[(min(q[k]for q in pts),max(q[k]for q in pts))for k in range(3)]
     center=Vector([(u+v)*.5 for u,v in bounds])+shift
     radius=(bounds[1][1]-bounds[1][0])*.5
     assert abs(radius-(.5325 if side else .33))<.015,mesh['index']
     sign=1 if center.x>side*self.track*.5 else -1
     dx=side*self.track*.5+sign*pair*.5-center.x
     center.x+=dx
     wheels.append(dict(start=i,count=674,c=rounded(center),dx=round(dx,6),
                        radius=round(radius,5),width=round(bounds[0][1]-bounds[0][0],5)))
    assert abs(abs(wheels[0]['c'][0]-wheels[1]['c'][0])-pair)<1e-5
    fit['wheels']=wheels
   self.stroke.append(fit)

 def cut(self):
  tally=Counter()
  for m in self.doc['meshes']:
   if m['joints']:continue
   edits=[]
   for face,abc in enumerate(m['faces']):
    tri=[(*m['positions'][i],int(k==0),int(k==1))for k,i in enumerate(abc)]
    if not any(item.overlaps(tri)for item in self.cuts):continue
    area=area3(tri)
    if area<1e-8:continue
    scraps=[tri];parts=[]
    for item in self.cuts:
     todo=scraps;scraps=[]
     for poly in todo:
      if not item.overlaps(poly):
       scraps.append(poly)
       continue
      part,rest=item.crop(poly)
      if not part:
       scraps.append(poly)
       continue
      x,y,z=[sum(p[i]for p in part)/len(part)for i in range(3)]
      # Keep upper surfaces, e.g. the far side of the thin wing skin.
      # Remove only secondary lower fairing skins inside an opening.
      ny=(Vector(tri[1][:3])-Vector(tri[0][:3])).cross(Vector(tri[2][:3])-Vector(tri[0][:3])).y
      sy=self.height(x,z)
      outer=sy is not None and abs(y-sy)<.036
      if not outer and ny>=0:
       scraps.append(poly)
       continue
      scraps.extend(rest)
      owner=item.door if outer else -1
      if self.a220 and owner==3:owner=-1
      parts.append((owner,part))
      tally[owner]+=1
    if not parts:continue
    pieces=parts+[(0,poly)for poly in scraps if area3(poly)>1e-9]
    # Every square millimetre of the donor skin is accounted for.
    measured=sum(area3(p)for _,p in pieces)
    assert abs(measured-area)<max(area*.0004,1e-5),(face,area,measured)
    edits.append([face,[[k,*weights(p)]for k,p in pieces if k>=0]])
   if edits:
    self.edits.append(dict(index=m['index'],count=len(m['faces']),edits=edits))
  mirrored={p.get('mirror')for p in self.panels}
  assert all(i in mirrored or tally[i] for i in range(1,len(self.panels)+1)),tally
  print(self.doc['id'],'panels',dict(tally),'edits',[(p['index'],len(p['edits']))for p in self.edits])

 def save(self):
  data=dict(geometry=self.doc['geometry'],track=self.track,mainZ=round(self.Z,5),
            panels=self.panels,liners=self.liners,stroke=self.stroke,meshes=self.edits)
  (DEST/(self.doc['geometry']+'.json')).write_text(json.dumps(data,separators=(',',':'))+'\n')

if __name__=='__main__':
 assert bpy.app.version[:2] == (5,2)
 import sys
 sys.path.insert(0,str(Path(__file__).parent))
 from a221_fittings import fit_a221
 for fname in sorted(folder.glob('????????????????.json')):
  d=json.loads(fname.read_text())
  if d['af']=='a221':
   fit_a221(d,DEST,Cut,weights,area3)
  if d['af']in('a223','b762f','b763','b763f'):
   Assembly(d).save()

