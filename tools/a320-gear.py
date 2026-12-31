"""Rejoin the merged A320 exterior with FlightGear's moving parts. GPL v2.
The two airframes share surface topology. Match by triangle centre in the
original model frame and preserve the converted paint UVs and split normals.
See Airbus A320 AC, July 2026, 2-2-0 Fig 004 for the wheel stations.
"""
from pathlib import Path
from mathutils.kdtree import KDTree
import importlib.util
def local_module(n):
 spec=importlib.util.spec_from_file_location('air_'+n,base+'/tools/'+n+'.py')
 mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
 return mod
ac=local_module('ac3d');motion=local_module('fg_motion')
fg=Path(base)/'.local/fg-a320'
skin=(1.,-.002,18.37059,2.5987)
wing=(34.1/33.91,.0036,3.2275,1.5734)
motions=[]
def move(pos,frame):
 x,y,z=pos
 scale,dx,dy,dz=frame
 return Vector((x*scale+dx,y+dy,z+dz))
def mechanism(file,names,frame,reverse=False):
 scale,dx,dy,dz=frame
 ctl,path=motion.descriptors(motion.xml_model(fg/'XMLs'/file),set(names))
 first=len(motions)
 for m in ctl:
  x,h,d=m['p'];m['p']=[x*scale+dx,h+dz,d-dy];m['a'][0]*=scale
  motions.append(m)
 return {k:[i+first for i in (reversed(v) if reverse else v)] for k,v in path.items()}
def mark(o,part,axes,gear=False):
 o['part']=part
 if axes:o['m']=axes
 if gear:o['internal']=True
 return o
def detach():
 from collections import Counter,defaultdict
 groups=defaultdict(list)
 targets=[];paths={}
 for file,frame,n,rev in [('a320.fuselage',skin,('Gear',),True),('Wings/a320.wings',wing,('FlapL','FlapR','FairingL','FairingR'),True)]:
  parts=[a for a in ac.read_ac(fg/'Models'/(file+'.ac')) if a['name'].startswith(n)]
  paths.update(mechanism(file+'.xml',[a['name'] for a in parts],frame,rev))
  for part in parts:
   tag=part['name']
   if tag not in paths:continue
   coords=[move(p,frame) for p in part['vs']]
   for face,uv,_,_ in part['faces']:
    assert len(face)==3
    targets.append((sum((coords[k] for k in face),Vector())/3,tag))
 tree=KDTree(len(targets))
 for i,(pt,_) in enumerate(targets):tree.insert(pt,i)
 tree.balance()
 for p in mesh.polygons:
  pt,idx,d=tree.find(p.center)
  tag=targets[idx][1] if d<.0005 else ''
  groups[tag].append(p.index)
 counts=Counter(t for _,t in targets)
 report={'counts':dict(counts),'found':{k:len(v) for k,v in groups.items()},'paths':paths}
 (Path(base)/'.local/inspect/gear-match.json').write_text(json.dumps(report,indent=2))
 assert all(len(groups[k])==count for k,count in counts.items()),report
 assert sum(len(v) for v in groups.values())==len(mesh.polygons)
 normals=[c.vector.copy() for c in mesh.corner_normals]
 uvdata=mesh.uv_layers.active.data
 for tag,faces in groups.items():
  subset=[mesh.polygons[i] for i in faces]
  idx={v:0 for f in subset for v in f.vertices}
  idx={v:i for i,v in enumerate(idx)}
  geo=bpy.data.meshes.new('A320 '+(tag or 'outer skin'))
  geo.from_pydata([mesh.vertices[v].co.copy() for v in idx],[],[[idx[v] for v in f.vertices] for f in subset])
  matids=list(dict.fromkeys(f.material_index for f in subset))
  for i in matids:geo.materials.append(mesh.materials[i])
  uv=geo.uv_layers.new(name='UVMap').data
  split=[]
  for p,f in zip(geo.polygons,subset):
   p.material_index=matids.index(f.material_index);p.use_smooth=f.use_smooth
   for a,b in zip(p.loop_indices,f.loop_indices):
    uv[a].uv=uvdata[b].uv;split.append(normals[b])
  geo.update();geo.normals_split_custom_set(split)
  if tag:
   o=link(bpy.data.objects.new('A320 '+tag,geo))
   o.matrix_world=body.matrix_world
   mark(o,tag,paths[tag])
  else:body.data=geo
 print('A320 restored',len(counts),'panels',len(targets),'triangles')
detach()
# The wheel envelopes use the hangar aircraft's profiles. Brake stack,
# circumferential grooves, valve caps and wheel bolts are representative.
tire=mat('Tire compound',(.017,.018,.021),.015,.72)
tread=mat('Recessed tread',(.004,.0045,.0055),.01,.86)
strut=mat('Gear enamel',(.585,.614,.632),.28,.32)
brake=mat('Brake stacks',(.085,.084,.085),.58,.51)
hub=mat('Wheel face',(.69,.718,.715),.42,.3)
piston=mat('Piston shaft',(.48,.51,.51),.94,.18)
blackrim=mat('Hub recess',(.036,.039,.043),.3,.51)
def wheels(label,axes,off,nose):
 parts={}
 x0,y0,z0=off
 scale=.381/.5715 if nose else 1
 width=.112 if nose else .2032
 center=.25 if nose else .464
 rad=.381 if nose else .5715
 outer=.198 if nose else .268
 for side in (-1,1):
  def ring(points,m,cy=0,cz=0,seg=72):
   vs,fs=parts.setdefault(m,([],[]))
   for j,(u,r) in enumerate(points):
    base=len(vs)
    for k in range(seg):
     a=k*2*pi/seg
     vs.append((x0+side*(center+u),y0+cy+cos(a)*r,z0+cz+sin(a)*r))
    if j:
     for k in range(seg):
      a=base-seg+k;b=base-seg+(k+1)%seg
      f=(a,b,b+seg,a+seg)
      fs.append(f if side==1 else f[::-1])
  # Raised shoulder and continuous grooves in the tread. Each groove has
  # actual depth so that the rubber remains readable at glancing angles.
  low=outer-.016
  face=[(-.83*width,low),(-.98*width,outer+.018),(-width,rad*.716),(-.986*width,rad*.83),(-.916*width,rad*.89),(-.81*width,rad*.945),(-.64*width,rad*.979)]
  indices=(-.37,0,.37) if nose else (-.466,-.16,.16,.466)
  for t in indices:
   d=width*t;h=rad*(1-.038*t*t)
   groove=.009*scale
   face.extend([(d-groove,h-.0004),(d-groove*.68,h-.002),(d-groove*.59,h-.011*scale)])
   ring([(d-groove*.59,h-.011*scale),(d+groove*.59,h-.011*scale)],tread)
   face.extend([(d+groove*.59,h-.011*scale),(d+groove*.68,h-.002),(d+groove,h-.0004)])
  face.extend([(-u,r) for u,r in reversed(face[:7])])
  face.append(face[0])
  ring(face,tire)
  ring([(-width,outer-.023),(-width,outer+.005),(-.92*width,outer+.012),(.9*width,outer+.012),(.998*width,outer+.006),(width,outer-.006),(width,outer-.017),(.94*width,outer-.025),(.66*width,outer-.029),(.61*width,outer-.05),(.58*width,outer*.45),(.71*width,outer*.4),(.85*width,outer*.36),(.88*width,outer*.28),(.9*width,.001)],hub)
  ring([(width*.885,outer*.28),(.89*width,outer*.28),(.895*width,outer*.27),(.9*width,outer*.265)],blackrim)
  ring([(.896*width,.225*outer),(.943*width,.221*outer),(.99*width,.167*outer),(1.003*width,.002)],strut)
  for i in range(10 if nose else 14):
   a=i*2*pi/(10 if nose else 14)
   for dist,col,prof,n in [(.61,blackrim,[(.588,.066),(.613,.072),(.633,.066),(.633,.0)],12),(.61,hub,[(.621,.045),(.654,.045),(.665,0)],6),(.436,brake,[(.61,.045),(.72,.04),(.724,.0)],6)]:
    dy,dz=math.cos(a)*outer*dist,math.sin(a)*outer*dist
    ring([(u*width,r*outer) for u,r in prof],col,dy,dz,n)
  if not nose:
   ring([(-.454,.001),(-.454,.13),(-.419,.151),(-.417,.201),(-.382,.224),(-.31,.225),(-.286,.229),(-.233,.231),(-.17,.264),(-.151,.001)],brake)
   for j in range(5):ring([(-.365+.019*j,.22),(-.364+.019*j,.233),(-.354+.019*j,.232),(-.353+.019*j,.218)],blackrim,seg=48)
  else:ring([(-.21,.002),(-.21,.108),(-.2,.124),(-.091,.184),(-.087,.002)],strut,seg=48)
 for m,(vs,fs) in parts.items():
  g=obj(label+' '+m.name,vs,fs,m)
  g.data.set_sharp_from_angle(angle=math.radians(49))
  mark(g,label+' wheel set',axes,True)
exec(compile(open(base+'/tools/a320-fittings.py').read(),'a320-fittings.py','exec'),globals())
def legs():
 # Nominal stowed fuselage centreline. The loader applies a uniform span
 # correction to include the wingtip lenses inside the 34.10 m envelope.
 for name,side in [('nlg',0),('mlg.left',-1),('mlg.right',1)]:
  nose=side==0
  rel='LandingGears/a320.'+name
  parts=list(ac.read_ac(fg/'Models'/(rel+'.ac')))
  tires='Nose Tires' if nose else 'Main Tires'
  axle=(0,.3061469,-1.9329357) if nose else (0,0,0)
  frame=(1.,side*3.795*(34.182/34.10),15.82869-5.07-(0 if nose else 12.64)-axle[1],2.5987-(1.8306008 if nose else 3.9469424))
  paths=mechanism(rel+'.xml',[p['name'] for p in parts]+[tires],frame,nose)
  assert tires in paths
  label={'nlg':'Nose','mlg.left':'Port','mlg.right':'Starboard'}[name]
  for part in parts:
   tag=part['name']
   o=obj(label+' gear '+tag,[move(pt,frame) for pt in part['vs']],[face for face,*_ in part['faces']],piston if tag=='OLEO' else strut)
   o.data.set_sharp_from_angle(angle=math.radians(48))
   mark(o,label+' '+tag,paths.get(tag,paths[tires]),True)
  wheels(label,paths[tires],move(axle,frame),nose)
  fittings(label,paths[tires],move(axle,frame),nose)
legs()
(Path(base)/'.local/inspect/a320-motion.json').write_text(json.dumps({'motions':motions,'detents':{'takeoff':.375,'approach':.65,'landing':1},'airframe':'a320','dims':{'L':37.57,'span':34.1,'H':12.1}},indent=1))
