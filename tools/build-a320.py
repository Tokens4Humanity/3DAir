"""3Dair. Execute through Blender MCP in a dedicated local Blender 5.2 window.
The original object hierarchy is retained in the review scene. Export is exterior only.
Source geometry FlightGear / FGMEMBERS and FR24 (GPL v2). Changed 2026-12-26.
"""
import bpy, math, os, json
from math import cos,sin,pi
from mathutils import Vector
base=os.path.expanduser('~/Projects/3Dair')
review=bpy.data.scenes.get('3Dair exterior review')
if not review:raise ValueError('Run a320-inspect.py first in this Blender session.')
name='3Dair • A320 exterior'
scene=bpy.data.scenes.get(name) or bpy.data.scenes.new(name)
bpy.context.window.scene=scene
for o in list(scene.objects):
 if o.get('air3dGenerated'):bpy.data.objects.remove(o,do_unlink=True)
scene.unit_settings.system='METRIC'
def link(o):
 scene.collection.objects.link(o)
 o['air3dGenerated']=True
 return o
def mat(n,col,metal=0,rough=.34):
 m=bpy.data.materials.get('3DA.'+n) or bpy.data.materials.new('3DA.'+n)
 # glTF uses Principled BSDF inputs in Blender 5.2, not viewport colors.
 if m.node_tree is None:m.use_nodes=True
 node=m.node_tree.nodes.get('Principled BSDF')
 if node is None:raise ValueError(n+' has no Principled BSDF')
 node.inputs['Base Color'].default_value=(*col,1)
 node.inputs['Metallic'].default_value=metal
 node.inputs['Roughness'].default_value=rough
 m.diffuse_color=(*col,1)
 m.roughness=rough
 m.metallic=metal
 return m
chrome=mat('Polished inlet',(.6,.64,.69),.91,.24)
titanium=mat('Titanium',(.23,.24,.25),.8,.34)
exhaust=mat('Heatshield',(.095,.094,.084),.7,.45)
black=mat('Plenum',(.015,.021,.029),.25,.56)
shadow=mat('Shadow',(.003,.004,.006),.09,.75)
fan=mat('Fan steel',(.092,.10,.118),.79,.44)
white=mat('Lacquer',(.87,.899,.925),.11,.26)
rubber=mat('Joint',(.048,.059,.071),.25,.45)
cowl=mat('Fan cowl',(.82,.849,.868),.18,.27)
red=mat('Port light',(.96,.002,.001),.16,.13)
green=mat('Starboard light',(.004,.9,.09),.16,.13)
lamp=mat('Lens',(.97,.98,1.),.24,.09)
bluegray=mat('Joint shadow',(.36,.39,.45),.34,.4)
# The fin projected beyond the fuselage in the archival file. The aircraft body
# was 37.573 m. Fit the fin separately, leaving the correct fuselage untouched.
raw=review.objects['rootNode']
body=link(raw.copy());body.data=raw.data.copy();body.name='A320 Airframe'
body.parent=None
body.matrix_world=raw.matrix_world
mesh=body.data
origin=-.029
slots=[m.name for m in mesh.materials]
shift={}
for i,m in enumerate(list(mesh.materials)):
 label=m.name
 if 'DefaultWhite' in label and label[-3:] in ['004','006','007','012']:
  identifier='Airframe zone '+label[-3:]
  copy=bpy.data.materials.get(identifier) or m.copy()
  copy.name=identifier;copy['paint']=True
  if label.endswith('007'):copy['fin']=True
  mesh.materials[i]=copy
 elif label.startswith('Glass'):
  mesh.materials[i]=mat('Windscreen' if label.endswith('.001') else 'Cabin glazing',(.008,.025,.048),.41,.155)
 elif label.startswith('Pylon'):mesh.materials[i]=white
 elif label.startswith('CockpitFrame'):mesh.materials[i]=mat('Windscreen bezel',(.55,.59,.63),.45,.31)
for p in mesh.polygons:
 slot=slots[p.material_index]
 for i in p.vertices:
  if i in shift:continue
  shift[i]=True
  v=mesh.vertices[i].co
  v.x-=origin
  if slot=='DefaultWhite_007':
   v.y+=max(0,(v.z-4.1)/6.75)*1.48
   v.z=4.14+(v.z-4.14)*.945
  if slot=='DefaultWhite_004':v.x*=34.1/33.91
  if slot.startswith('Pylon'):
   v.x+=.51 if v.x<0 else -.51
   v.y+=.50 if v.x<0 else .355
   v.z+=.13*max(0,min(1,(v.y+3)/5))
mesh.update()
# Don't average distinct normals over the razor-thin rudder's trailing edge.
# The legacy file blended both sides together into a conspicuous white stripe.
normals=[q.vector.copy() for q in mesh.corner_normals]
for p in mesh.polygons:
 if slots[p.material_index]!='DefaultWhite_007' or abs(p.normal.x)<.72:continue
 for j in p.loop_indices:
  if normals[j].dot(p.normal)<.84:normals[j]=p.normal.copy()
mesh.normals_split_custom_set(normals)
mesh.update()
def obj(n,vs,fs,m,at=(0,0,0),smooth=True):
 me=bpy.data.meshes.new(n)
 me.from_pydata(vs,[],fs);me.materials.append(m);me.update()
 for p in me.polygons:p.use_smooth=smooth
 o=link(bpy.data.objects.new(n,me));o.location=at
 return o
def sweep(n,points,m,at,reverse=False,seg=112):
 # Ring profile is axial setback, horizontal radius, vertical radius,
 # vertical centre, optional lip rake. Positive Y is the aircraft nose.
 verts=[];faces=[]
 for p in points:
  d,r=p[:2];rz=p[2] if len(p)>2 else r;z=p[3] if len(p)>3 else 0
  for i in range(seg):
   a=2*pi*i/seg
   verts.append((r*cos(a),-d+(p[4] if len(p)>4 else 0)*sin(a),z+rz*sin(a)))
 for j in range(len(points)-1):
  for i in range(seg):
   a=j*seg+i;b=j*seg+(i+1)%seg
   q=(a,b,b+seg,a+seg)
   faces.append(q[::-1] if reverse else q)
 return obj(n,verts,faces,m,at)
def bar(n,points,radius,m,steps=6):
 verts=[];faces=[]
 for ix,pt in enumerate(points):
  direction=(Vector(points[min(ix+1,len(points)-1)])-Vector(points[max(ix-1,0)])).normalized()
  basis=direction.cross(Vector((0,1,0) if abs(direction.y)<.9 else (0,0,1))).normalized()
  perp=direction.cross(basis).normalized()
  for k in range(steps):
   a=k*2*pi/steps
   verts.append(Vector(pt)+radius*(cos(a)*basis+sin(a)*perp))
  if ix:
   for j in range(steps):
    a=steps*(ix-1)+j;b=steps*(ix-1)+(j+1)%steps
    faces.append((a,b,b+steps,a+steps))
 return obj(n,verts,faces,m)
def bulb(n,pos,scale,m):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=pos)
 o=bpy.context.object;o.name=n;o.scale=scale;o.data.materials.append(m);o['air3dGenerated']=True
 for p in o.data.polygons:p.use_smooth=True
 return o
for module in ['a320-machining.py','a320-cfm.py']:
 exec(compile(open(base+'/tools/'+module).read(),module,'exec'),globals())
for side in [-1,1]:
 x=side*5.75
 at=(x,4.545,.714)
 suf='Port' if side<0 else 'Starboard'
 # Approximate CFM56-5A external profile based on Airbus A320 AC 2-12-0 fig 028.
 sweep('Inlet lip '+suf,[(.225,.845,.845,0,.068),(.123,.843,.843,0,.071),(.064,.846,.846,0,.074),(.02,.86,.866,-.006,.082),(0,.893,.91,-.017,.084),(.01,.927,.947,-.021,.09),(.042,.956,.979,-.029,.088),(.094,.974,1.005,-.037,.084),(.176,.987,1.031,-.052,.08),(.226,.994,1.041,-.059,.075)],chrome,at,seg=176)
 cfm_mount(at,side,suf)
 sweep('Bypass exhaust lip '+suf,[(3.319,.877,.914,-.083),(3.38,.865,.901,-.08),(3.40,.859,.894,-.08),(3.40,.837,.868,-.08)],titanium,at)
 sweep('Bypass channel '+suf,[(3.405,.838,.87,-.08),(2.85,.851,.87,-.073),(2.75,.545,.545,-.065)],shadow,at)
 sweep('Inlet acoustic lining '+suf,[(.223,.846,.846,0,.068),(.34,.85,.85,0,.045),(.91,.891,.891,0),(.93,.891),(1.08,.88)],mat('Acoustic liner',(.095,.106,.12),.34,.59),at,True,seg=176)
 sweep('Inlet ring '+suf,[(.314,.847,.847,0,.046),(.326,.847,.847,0,.046)],titanium,at,True)
 sweep('Core nozzle '+suf,[(2.70,.615,.608,-.045),(3.45,.598,.598,-.07),(3.67,.561,.56,-.075),(3.69,.548,.55,-.075),(4.34,.419,.418,-.094),(4.64,.365,.365,-.105)],titanium,at)
 sweep('Nozzle rim '+suf,[(4.635,.366,.366,-.105),(4.703,.36,.36,-.105),(4.706,.328,.328,-.105)],exhaust,at)
 sweep('Nozzle opening '+suf,[(4.706,.328,.328,-.105),(4.52,.332,.332,-.105),(4.499,.001,.001,-.105)],shadow,at)
 sweep('Centerbody '+suf,[(4.48,.142,.142,-.105),(4.71,.083,.083,-.105),(4.79,.06,.06,-.105),(4.798,.001,.001,-.105)],exhaust,at)
 cfm_rotor(at,suf)
 # Wing tip fence, position lights and a clear strobe.
 tx=17.03*side
 vs=[(tx,-4.73,2.935),(tx,-5.88,3.54),(tx,-6.105,3.52),(tx,-5.88,2.915),(tx,-6.01,2.335),(tx,-5.86,2.355)]
 tip=obj('Wing tip fence',vs,[(0,1,2,3),(0,3,4,5)],white,smooth=False)
 tip.modifiers.new('Skin','SOLIDIFY').thickness=.021
 be=tip.modifiers.new('Soft edge','BEVEL');be.width=.009;be.segments=2
 bulb('Nav.'+suf,(tx,-4.884,2.956),(.061,.108,.053),red if side<0 else green)
 bulb('Strobe.'+suf,(tx,-5.848,3.486),(.046,.062,.047),lamp)
# Dorsal aerials, fairing, anti-collision lens and static ports.
for y,z,scale in [(7.68,4.50,.95),(-9.65,4.50,.78),(-2.0,4.50,.7)]:
 v=[(a,b,c) for a in [-.025,.025] for b,c in [(y+.11,z),(y-.19,z),(y-.28,z+.38*scale),(y-.18,z+.38*scale)]]
 obj('Blade antenna',v,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(3,2,6,7),(0,3,7,4),(1,5,6,2)],white,smooth=False)
bulb('Radome',(-.02,-7.26,4.517),(.474,.90,.208),white)
bulb('Beacon',(0,.048,4.571),(.088,.09,.062),red)
exec(compile(open(base+'/tools/a320-nose.py').read(),'a320-nose.py','exec'),globals())
exec(compile(open(base+'/tools/window-trim.py').read(),'window-trim.py','exec'),globals())
exec(compile(open(base+'/tools/a320-gear.py').read(),'a320-gear.py','exec'),globals())
# Do not export the review scene or the user's startup scene.
bpy.context.view_layer.update()
for o in scene.objects:o.select_set(True)
out=base+'/.local/inspect/a320-detail.glb'
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_extras=True,export_cameras=False,export_lights=False,export_animations=False,export_materials='EXPORT',export_yup=True)
bpy.data.libraries.write(base+'/assets/source/A320-exterior.blend',{scene},fake_user=True,compress=True)
print('3Dair exterior exported:',len(scene.objects),'objects,',sum(len(o.data.polygons) for o in scene.objects if o.type=='MESH'),'polygons',os.stat(out).st_size,'bytes')
