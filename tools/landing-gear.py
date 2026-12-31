"""Restore retractable undercarriages on the original exterior conversions.

Run via landing-gear-mcp.py. Input, clipping and animation coordinates use
metres, X right, Y up, Z aft. Only the isolated worker owns these objects.
"""
import bpy,json,math,sys,importlib.util
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
tools=Path(__file__).resolve().parent
sys.path.insert(0,str(tools))
from ac3d import read_ac
import landing_fittings as fittings
spec=importlib.util.spec_from_file_location('bays',tools/'gear-bays.py')
bays=importlib.util.module_from_spec(spec)
spec.loader.exec_module(bays)
folder=Path('.local/landing-gear')
# Distance from nose axle to mains, main track, forward axle station,
# longitudinal scale of donor skin and clearance under the nacelle.
ejets={'e170':(10.62,5.2,-9.482,1,.54),'e175':(11.40,5.2,-10.82*31.68/30.8167,31.68/30.8167,.54),
       'e190':(13.83,5.94,-11.467,1,.58),'e195':(14.63,5.94,-13.8333*38.65/37.8256,38.65/37.8256,.58)}
def midpoint(points):
 return [(min(a)+max(a))/2 for a in zip(*points)]
def shader(name,color,rough,metal):
 m=bpy.data.materials.new(name)
 m.use_nodes=True
 p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs
 p['Base Color'].default_value=(*color,1)
 p['Roughness'].default_value=rough
 p['Metallic'].default_value=metal
 return m

def exterior(name,points,faces,material,stroke):
 me=bpy.data.meshes.new(name)
 me.from_pydata([(x,-z,y)for x,y,z in points],[],faces)
 me.update()
 me.materials.append(material)
 for p in me.polygons:p.use_smooth=True
 me.set_sharp_from_angle(angle=math.radians(35))
 ob=bpy.data.objects.new(name,me)
 bpy.context.collection.objects.link(ob)
 ob['stroke']=stroke
 ob.select_set(True)
 return ob

def connected(part):
 # Parts in these AC3D files use one painted material for hubs and rubber.
 parent=list(range(len(part['vs'])))
 def root(i):
  while parent[i]!=i:
   parent[i]=parent[parent[i]];i=parent[i]
  return i
 for ids,*_ in part['faces']:
  for i in ids[1:]:parent[root(i)]=root(ids[0])
 groups={}
 for ids,*_ in part['faces']:
  idmap,faces=groups.setdefault(root(ids[0]),({},[]))
  faces.append([idmap.setdefault(i,len(idmap))for i in ids])
 for idmap,faces in groups.values():
  yield [part['vs'][k] for k in idmap],faces

class Hardware:
 """Turned exterior hardware. Batch by material and leg for the glTF packer."""
 def __init__(self,kit,stroke,label):
  self.kit=kit;self.label=label;self.stroke=stroke;self.bins={}

 def lathe(self,mat,center,axis,profile,steps=24):
  vertices,faces=self.bins.setdefault(mat,([],[]))
  start=len(vertices)
  axis=Vector(axis).normalized()
  u=axis.orthogonal().normalized();v=axis.cross(u)
  ring=[math.cos(i*math.tau/steps)*u+math.sin(i*math.tau/steps)*v for i in range(steps)]
  for h,r in profile:
   pt=Vector(center)+axis*h
   vertices.extend(pt+d*r for d in ring)
  for j in range(len(profile)-1):
   for i in range(steps):
    a=start+j*steps+i;b=start+j*steps+(i+1)%steps
    faces.append([a,b,b+steps,a+steps])

 def rod(self,mat,start,end,r,steps=16):
  a,b=Vector(start),Vector(end)
  h=(b-a).length*.5
  self.lathe(mat,(a+b)*.5,b-a,[(-h,.0001),(-h,r*.89),(-h*.91,r),(h*.91,r),(h,r*.89),(h,.0001)],steps)

 def running_gear(self,x,y,z,R,pair,width,source=False,main=True):
  k=self.kit
  self.rod(k.joint,(x-pair*.5,y,z),(x+pair*.5,y,z),R*.14,24)
  for s in ((-1,1) if pair else (1,)):
   axle=x+s*pair*.5; axis=(s,0,0);center=(axle,y,z)
   def turn(mat,curve,n=32):
    self.lathe(mat,center,axis,[(width*h,R*r)for h,r in curve],n)
   if not source:
    # Rounded shoulders, four circumferential channels and a bead lip.
    tread=[(-.438,.502),(-.49,.56),(-.5,.72),(-.467,.83),(-.411,.914),(-.338,.964),(-.3,.987)]
    for h in (-.22,-.075,.075,.22):
     value=1-.12*h*h
     tread.extend([(h-.02,value),(h-.012,value-.032),(h+.012,value-.032),(h+.02,value)])
    tread.insert(15,(0,1.0))
    tread.extend([(-h,r)for h,r in reversed(tread[:7])])
    turn(k.rubber,tread,64)
    turn(k.hub,[(-.39,.001),(-.39,.512),(.432,.512),(.45,.482),(.385,.402),(.385,.001)],44)
   face=.42 if source else .39
   turn(k.joint,[(face-.16,.01),(face-.16,.435),(face,.435),(face,.01)],40)
   turn(k.hub,[(face-.03,.01),(face+.02,.445),(face+.06,.448),(face+.06,.407),(face+.03,.38),(face+.035,.21),(face+.106,.174),(face+.11,.01)],44)
   turn(k.joint,[(face+.10,.126),(face+.12,.126),(face+.12,.01)],24)
   if main:
    turn(k.joint,[(-.59,.01),(-.59,.324),(-.535,.417),(-.485,.455),(-.395,.459)],36)
    turn(k.hub,[(-.557,.278),(-.557,.368),(-.535,.388),(-.535,.28)],32)
   count=10 if main else 8
   for i in range(count):
    a=i*math.tau/count
    for ring,d,h,r,mat,n in [(.294,0,.048,.067,k.joint,10),(.389,.5,.067,.027,k.leg,6)]:
     t=a+d*math.tau/count
     yy=y+R*ring*math.sin(t);zz=z+R*ring*math.cos(t)
     self.rod(mat,(axle+s*width*face,yy,zz),(axle+s*width*(face+h),yy,zz),r*R,n)

 def save(self):
  for m,(vs,faces)in self.bins.items():
   exterior(self.label+' '+m.name,vs,faces,m,self.stroke)

class Kit(bays.Assembly):
 hardware=Hardware
 def __init__(self,key):
  self.doc=json.loads((folder/(key+'.json')).read_text())
  self.key=key
  self.a220=False
  self.edits=[];self.panels=[];self.cuts=[];self.liners=[];self.legs=[]
  self.x0=(self.doc['min'][0]+self.doc['max'][0])*.5
  self.base=self.doc['min'][1]-1
  points=[];tri=[]
  for m in self.doc['meshes']:
   if m['joints']:continue
   start=len(points)
   points.extend(m['positions'])
   tri.extend(tuple(j+start for j in f)for f in m['faces'])
  self.bvh=BVHTree.FromPolygons(points,tri,all_triangles=True)
  self.rubber=shader('Tread rubber',(.009,.010,.013),.83,.01)
  self.hub=shader('Wheel hub',(.42,.46,.49),.42,.51)
  self.leg=shader('Undercarriage enamel',(.55,.59,.62),.35,.35)
  self.joint=shader('Scissor link',(.18,.21,.23),.4,.61)

 def height(self,x,z):
  def ray(a,b):
   hit=self.bvh.ray_cast((a,self.base,b),(0,1,0))[0]
   return hit.y if hit else None
  surface=ray(x,z)
  # A ray exactly on a door seam can reach the cabin roof instead.
  # Recover the underside from both adjacent surfaces in that case.
  if self.key in ejets and z< -7 and (surface is None or surface>self.base+2.7):
   near=[ray(x+i,z+j)for i,j in [(-.015,0),(.015,0),(0,-.015),(0,.015)]]
   ok=[h for h in near if h is not None and h<self.base+2.7]
   if ok:return sum(ok)/len(ok)
  return surface

 def panel(self,name,x1,x2,z1,z2,angle,close=False):
  # Hinge along the actual slope of the skin. A part of the wing may
  # have very little room between its lower and upper skins.
  ys=[self.height(x,z)for x in (x1,x2)for z in (z1,z2)]
  lid=max(y for y in ys if y!=None)+.12
  i=self.door(name,x1,z1,z2,angle,close)
  self.cuts.append(bays.Cut(bays.rectangle(x1,x2,z1,z2),i,lid))
  return lid

 def stroke(self,name,pivot,angle,side,axle):
  self.legs.append(dict(name=name,p=bays.rounded(pivot),a=[0,0,1] if side else [1,0,0],
   ip=[0,angle,.17,angle,.83,0,1,0],axle=bays.rounded(axle)))
  return len(self.legs)-1

 def exposed(self,label,s,x,y,z,well,angle,pin):
  # Solve two rotations about a common trunnion. The exposed hub centre
  # must meet the existing circular opening without sliding the top pin.
  b,v,w=well
  X=abs(x-self.x0)
  c=math.cos(math.radians(angle));t=math.sin(math.radians(angle))
  q=(X-c*b+t*v)/(1-c);r=-t/(1-c)
  py=((X*X+y*y+z*z-b*b-v*v-w*w)*.5-q*(X-b)-pin*(z-w))/(r*(X-b)+y-v)
  px=q+r*py
  beta=math.atan2(w-pin,t*(b-px)+c*(v-py))-math.atan2(z-pin,y-py)
  beta=(math.degrees(beta)+180)%360-180
  pivot=(self.x0+s*px,py,pin)
  stroke=self.stroke(label,pivot,-s*angle,s,(x,y,z))
  self.legs[stroke].update(exposed=True,fold=dict(a=[1,0,0],p=bays.rounded(pivot),
   ip=[0,beta,.17,beta,.83,0,1,0]))
  return stroke,pivot

 def ejet(self):
  key=self.key
  wheelbase,track,nose,scale,clearance=ejets[key]
  self.track=track;self.wheelbase=wheelbase
  self.floor=self.doc['min'][1]-clearance
  x0=self.x0
  main=nose+wheelbase
  big=key in ('e190','e195')
  parts=list(read_ac('.local/fg-E-jet-family/Models/erj'+key[1:]+'.ac'))
  front,split,back=nose-2.055*scale,nose-.145*scale,nose+.39*scale
  for s,label in ((-1,'Left'),(1,'Right')):
   self.panel(label+' forward nose',x0+s*.39,x0,front,split,s*88,True)
   lid=self.panel(label+' aft nose',x0+s*.295,x0,split,back,s*84)
  self.rim(bays.rectangle(x0-.39,x0+.39,front,split),lid+1.2)
  self.rim(bays.rectangle(x0-.295,x0+.295,split,back),lid+1.2)
  for s,label,suffix in ((0,'Nose','n'),(-1,'Left main','l'),(1,'Right main','r')):
   x,z=x0+s*track*.5,main if s else nose
   radius=(.5207 if big else .4826) if s else .3048
   pair=(.87 if big else .71) if s else .40
   width=(.4064 if big else .3302) if s else .1956
   axle=self.floor+radius
   # Keep the trunnion in the rigid wing box, ahead of the moving
   # trailing edge. The E190 conversion has a shorter chord here.
   pin={'e170':.87,'e175':-.34,'e190':1.57,'e195':.48}[key] if s else z
   skin=self.height(x if s else x+.045,pin)
   y=skin+(.18 if s else .24)
   print(key,label,'axle',bays.rounded((x,axle,z)),'skin',round(skin,3),'pin',round(y,3))
   px=x
   if s:
    well={'e170':.36,'e175':-1.,'e190':1.97,'e195':.63}[key]
    z1,z2={'e170':(.12,1.47),'e175':(-1.18,.39),'e190':(1.09,1.77),'e195':(-.03,.86)}[key]
    # The outer wheel faces on these E-Jets remain visible in flight.
    # Preserve the source's circular recesses and hinge the wing covers.
    outer=x+s*.28;join=x0+s*1.72
    self.panel(label+' strut',outer,join,z1,z2,s*83)
    self.panels[-1]['ip'][-1]=s*65
    self.rim(bays.rectangle(join,outer,z1,z2),skin+.16,depth=.17)
    offset=self.floor+(1.74 if big else 1.59)
    stroke,(px,y,pin)=self.exposed(label,s,x,axle,z,(.76,offset,well),80 if big else 76,pin)
   else:stroke=self.stroke(label,(x,y,pin),104,s,(x,axle,z))
   tire=next(o for o in parts if o['name']=='tire.'+suffix)
   tx,ty,tz=midpoint(tire['vs'])
   R=max(v[2]-tz for v in tire['vs'])
   wheels=list(connected(tire))
   for pts,faces in wheels:
    cx,_,_=midpoint(pts)
    half=(max(p[0]for p in pts)-min(p[0]for p in pts))*.5
    rx=x+math.copysign(pair*.5,cx-tx)
    is_tire=max(p[2]-tz for p in pts)>R*.85
    xyz=[(rx+(a-cx)*width*.5/half,axle+(c-tz)*radius/R,z-(b-ty)*radius/R) for a,b,c in pts]
    exterior(label+(' tyre' if is_tire else ' rim'),xyz,faces,self.rubber if is_tire else self.hub,stroke)
   struts=[o for o in parts if o['name']=='gear.'+suffix]
   h=max(p[2]-tz for o in struts for p in o['vs'])
   for o in struts:
    xyz=[(x+(a-tx)*pair/(.625 if s else .412)+(px-x)*max(0,(c-tz)/h),axle+(c-tz)*(y-axle)/h,z-(b-ty)*radius/R+(pin-z)*max(0,(c-tz)/h)) for a,b,c in o['vs']]
    exterior(label+' strut',xyz,[f[0] for f in o['faces']],self.leg if len(o['faces'])>500 else self.joint,stroke)

   self.legs[stroke].update(wheels=2,rows=1)
   hardware=Hardware(self,stroke,label)
   hardware.running_gear(x,axle,z,radius,pair,width,source=True,main=bool(s))
   hardware.save()

 def save(self):
  self.cut()
  for patch in self.edits:
   m=self.doc['meshes'][patch.pop('index')]
   patch.update(node=m['node'],primitive=m['primitive'])
  data=dict(key=self.key,hash=self.doc['hash'],nodes=self.doc['nodes'],floor=self.floor,
   track=self.track,wheelbase=self.wheelbase,panels=self.panels,liners=self.liners,legs=self.legs,meshes=self.edits)
  (folder/(self.key+'.spec.json')).write_text(json.dumps(data,separators=(',',':')))
  result=bpy.ops.export_scene.gltf(filepath=str((folder/(self.key+'.glb')).resolve()),export_format='GLB',
   use_selection=True,export_apply=True,export_extras=True,export_cameras=False,export_lights=False,
   export_animations=False,export_materials='EXPORT',export_yup=True)
  assert 'FINISHED'in result

if __name__=='__main__':
 assert bpy.app.version[:2]==(5,2)
 keys=sys.argv[sys.argv.index('--')+1:] or [*ejets,*fittings.profiles]
 errors=[]
 for key in keys:
  try:
   bpy.ops.wm.read_factory_settings(use_empty=True)
   kit=Kit(key)
   if key in ejets:kit.ejet()
   else:fittings.build(kit)
   kit.save()
  except Exception as exc:
   import traceback
   print('Check',key,str(exc),flush=True)
   traceback.print_exc()
   errors.append(key)
 assert not errors,errors
 print('Complete',*keys,flush=True)
