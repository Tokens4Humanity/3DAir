"""Reconstruct the visible A220 fan, lip, lining and spinner in metres.
The fan diameter and count are published dimensions. Twist, shape and
longitudinal stations are visual estimates. Nothing here models airflow.
The engine mount is sampled from each compressed LiveSFO A220.
"""
import math,json,bpy,numpy as np
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin,cos,pi,tau
assert bpy.app.version[:2]==(5,2)
folder=Path('.local/mechanics')
bpy.ops.wm.read_factory_settings(use_empty=True)
def mesh(name,pts,faces):
 g=bpy.data.meshes.new(name)
 g.from_pydata(pts,[],faces)
 assert not g.validate(),name
 g.update()
 for p in g.polygons:p.use_smooth=True
 o=bpy.data.objects.new(name,g)
 bpy.context.collection.objects.link(o)
 return o

R=73*.0254/2
count=18
row=22
throat=R+.006
N=160
def blade_section(s,t,side):
 # A swept tip and a twisted hollow aerofoil, with a round leading edge.
 r=.215+(R-.215)*t
 lead=-.105-.014*t+.104*math.sin(1.37*pi*t)-.084*t**3
 width=.396-.082*t+.022*sin(pi*t)
 front=.607-.069*t-.065*t**4+.032*sin(pi*t)
 depth=.306-.136*t
 # Coordinates perpendicular to the local chord in the unrolled cylinder.
 c=math.hypot(width*r,depth)
 thick=(.018-.010*t)*sin(pi*s**.61)**.67
 h=side*thick+.021*sin(pi*s)*(1-.48*t)
 a=lead+s*width+depth*h/(c*r)
 z=front+s*depth-width*r*h/c
 return [r*cos(a),r*sin(a),z]
def blade():
 n=14
 pts=[];faces=[];weights=[]
 for i in range(row+1):
  t=(1-cos(pi*i/row))*.5
  for j in range(2*n):
   s=(1-cos(j*pi/n))*.5
   pts.append(blade_section(s,t,1 if j<=n else -1))
   weights.append(round(s,6))
   if i:
    a=(i-1)*2*n+j;b=(i-1)*2*n+(j+1)%(2*n)
    faces.append([a,b,b+2*n,a+2*n])
 faces.extend([list(reversed(range(2*n))),[row*2*n+j for j in range(2*n)]])
 o=mesh('PW1500G fan blade',pts,faces)
 # Check for self-intersection against the neighbouring blade on both sides.
 tree=BVHTree.FromPolygons(pts,faces)
 for k in range(1,count):
  a=tau*k/count
  next_points=[(x*cos(a)-y*sin(a),y*cos(a)+x*sin(a),z)for x,y,z in pts]
  adjacent=BVHTree.FromPolygons(next_points,faces)
  assert len(tree.overlap(adjacent))==0,('Intersecting blades',k)
  other=o.copy();bpy.context.collection.objects.link(other);other.rotation_euler.z=a
 # Export one blade. Its 17 neighbours and opposite engine share the same data.
 o.data.calc_loop_triangles()
 return dict(xyz=[round(c,6)for p in pts for c in p],chord=weights,
  triangles=[j for p in o.data.loop_triangles for j in p.vertices])
def ring(name,path,turn=False):
 pts=[];faces=[]
 for i,(r,z)in enumerate(path):
  for j in range(N):
   a=tau*j/N
   pts.append([r*cos(a),r*sin(a),z])
   if i:
    q=N*(i-1)+j;p=N*(i-1)+(j+1)%N
    f=[q,p,p+N,q+N]
    faces.append(f[::-1] if turn else f)
 mesh(name,pts,faces)
 return path
def mounting(d):
 lip=next(m for m in d['meshes'] if 'rolled inlet' in m['name'])
 # The inlet axis is checked against the original outer cowling and pylon.
 keep=[m for m in d['meshes'] if not m['joints'] and 'PW1500G' not in m['name']]
 pts=[];faces=[]
 for m in keep:
  n=len(pts)
  pts.extend(m['positions'])
  faces.extend([tuple(i+n for i in f) for f in m['faces']])
 tree=BVHTree.FromPolygons(pts,faces,all_triangles=True)
 rims=[]
 for sign in (-1,1):
  points=np.array([v for v in lip['positions'] if v[0]*sign>0])
  mount=np.unique(points[points[:,2]>np.max(points[:,2])-.012],axis=0)
  assert len(mount)==32
  mean=mount.mean(axis=0)
  U,S,V=np.linalg.svd(mount-mean,full_matrices=False)
  axis=V[-1]*np.sign(V[-1,2])
  samples=[]
  for t in np.arange(.01,1.14,.02):
   for j in range(N):
    a=tau*j/N
    p,n,k,rad=tree.ray_cast(mean+axis*t,(cos(a),sin(a),0),2)
    assert p
    samples.append(rad)
  assert min(samples)>throat
  # Roll up to the exact 32-edge seam, with four intermediate vertices per edge.
  ordered=sorted(mount.tolist(),key=lambda pt:round(math.atan2(pt[1]-mean[1],pt[0]-mean[0])*32/tau)%32)
  rims.append(ordered)
  print(d['id'],sign,'mount centre',np.round(mean,5),'minimum wall allowance',round(min(samples)-throat,5))
 return rims
lip=ring('Rolled intake lip',[(1.154,.2),(1.149,.152),(1.139,.11),(1.126,.077),(1.109,.048),(1.09,.027),(1.069,.012),(1.051,.004),(1.032,0),(1.016,.002),(.999,.01),(.982,.024),(.969,.043),(.958,.067),(.949,.098),(.942,.136),(.938,.18),(.936,.227)],True)
liner=ring('Acoustic liner',[lip[-1],(.935,.276),(.934,.319),(throat,.384),(throat,.46),(throat,.69),(throat,.913),(throat,1.01),(.924,1.034),(.38,1.06),(.24,1.06)],True)
cap=ring('Spinner',[(.0001,.15),(.011,.151),(.03,.155),(.053,.164),(.079,.179),(.102,.198),(.124,.223),(.15,.26),(.17,.3),(.191,.35),(.207,.395),(.218,.438),(.225,.472),(.229,.51),(.232,.538),(.232,.551),(.231,.553),(.231,.557),(.234,.559),(.236,.59),(.238,.632),(.248,.726),(.255,.87),(.26,.967),(.268,1.066)])
data=dict(count=count,diameter=R*2,blade=blade(),lip=lip,liner=liner,cap=cap,segments=N,mounts={})
for f in sorted(folder.glob('????????????????.json')):
 d=json.loads(f.read_text())
 if d['af'] not in ['a223','a221']:continue
 data['mounts'][d['geometry']]=mounting(d)
assert len(data['mounts'])==4
assert min(r for r,z in liner if z<=.92)*cos(pi/N)>R+.005
# Store the reusable front module in aircraft coordinates. Align +Z aft to
# Blender's -Y and the upwards radial direction to +Z for local inspection.
o=bpy.data.objects.new('A220 fan module',None)
bpy.context.collection.objects.link(o)
for obj in list(bpy.context.scene.objects):
 if obj!=o:obj.parent=o
o.rotation_euler.x=pi/2
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path('assets/source/PW1500G-exterior.blend').resolve()),compress=True)
Path('public/materials/pw1500g.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
print(count,'blades at',2*R,'m. No blade overlaps. Minimum wall gap',throat*cos(pi/N)-R,'m.')

