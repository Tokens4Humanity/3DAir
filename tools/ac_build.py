"""FlightGear AC3D exterior converter for Blender 5.2 via Blender MCP.
All imported material slots and object inclusion rules are deliberately explicit.
See public/data/catalog.json and docs/SOURCES.md for source and GPL notices.
"""
import bpy,math,sys,re,os,json,importlib.util,xml.etree.ElementTree as ET
from pathlib import Path
from mathutils import Vector
base=Path.home()/'Projects/3Dair'
spec=importlib.util.spec_from_file_location('air_ac3d',base/'tools/ac3d.py')
ac=importlib.util.module_from_spec(spec);spec.loader.exec_module(ac)
out=base/'.local/inspect'
out.mkdir(parents=True,exist_ok=True)
prefix='3Dair • '
def create_scene(key):
 global scene,materials,tag,used,created
 tag='AC.'+key+'.'
 materials={};used=[];created=[]
 name=prefix+key.upper()+' exterior'
 scene=bpy.data.scenes.get(name) or bpy.data.scenes.new(name)
 bpy.context.window.scene=scene
 for old in list(scene.objects):
  if old.get('air3dGenerated'):
   data=old.data
   bpy.data.objects.remove(old,do_unlink=True)
   if data and not data.users:bpy.data.meshes.remove(data)
  else:raise ValueError('Refusing to overwrite an unrelated Blender object')
 scene.unit_settings.system='METRIC'
def material(name,rgb=(.8,.85,.904),rough=.36,metal=.12,image=None,paint=False,channel=None):
 if name in materials:return materials[name]
 m=bpy.data.materials.get(tag+name) or bpy.data.materials.new(tag+name)
 if not m.node_tree:m.use_nodes=True
 m.node_tree.nodes.clear()
 bsdf=m.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
 sink=m.node_tree.nodes.new('ShaderNodeOutputMaterial')
 sink.location=(410,0);bsdf.location=(40,0)
 m.node_tree.links.new(bsdf.outputs['BSDF'],sink.inputs['Surface'])
 bsdf.inputs['Roughness'].default_value=rough;bsdf.inputs['Metallic'].default_value=metal
 bsdf.inputs['Base Color'].default_value=(*rgb,1);m.diffuse_color=(*rgb,1)
 m['paint']=paint
 if channel:m['channel']=channel
 if image:
  if not Path(image).is_file():raise ValueError(str(image))
  tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.location=(-480,0)
  tex.image=bpy.data.images.load(str(image),check_existing=True)
  if not tex.image.packed_file:tex.image.pack()
  m.node_tree.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
  normal=Path(image).with_name(Path(image).stem+'-normal.png')
  if normal.exists():
   nt=m.node_tree.nodes.new('ShaderNodeTexImage');nt.location=(-620,-410)
   nt.image=bpy.data.images.load(str(normal),check_existing=True)
   nt.image.colorspace_settings.name='Non-Color'
   if not nt.image.packed_file:nt.image.pack()
   bump=m.node_tree.nodes.new('ShaderNodeNormalMap');bump.location=(-260,-410)
   bump.inputs['Strength'].default_value=.5
   m.node_tree.links.new(nt.outputs['Color'],bump.inputs['Color'])
   m.node_tree.links.new(bump.outputs['Normal'],bsdf.inputs['Normal'])
 materials[name]=m;return m
def glass():return material('Windscreen',(.012,.029,.054),.17,.41)
def alloy():return material('Alloy',(.42,.465,.52),.26,.78)
def dark():return material('Intake liner',(.015,.021,.029),.67,.16)
def basic():return material('Ceramic white')
def shadow():return material('Graphite',(.045,.054,.072),.43,.58)
def center(vs):
 a,b=ac.limits(vs)
 return tuple((x+y)*.5 for x,y in zip(a,b))
def add(o,material_of,at=(0,0,0),modify=None,rotor=False,skip_smooth=False):
 lab=o['name']
 vs=[ac.add(at,modify(v) if modify else v) for v in o['vs']]
 origin=center(vs) if rotor else ac.ZERO
 if rotor:vs=[(x-origin[0],y-origin[1],z-origin[2]) for x,y,z in vs]
 selected=[]
 for face in o['faces']:
  m=material_of(o,face[2])
  if lab=='Nacelle' and tag.startswith('AC.b3'):
   x,y,z=center([o['vs'][k] for k in face[0]])
   r=math.hypot(x,z)
   if -y<.354:m=alloy()
   elif r<1.062:m=dark()
   elif -y>3.36:m=alloy()
  if m:selected.append((face,m))
 if not selected:return
 me=bpy.data.meshes.new(tag+lab)
 me.from_pydata(vs,[],[f[0] for f,m in selected])
 uv=me.uv_layers.new(name='Paint')
 slots={}
 for poly,(f,m) in zip(me.polygons,selected):
  if m.name not in slots:slots[m.name]=len(slots);me.materials.append(m)
  poly.material_index=slots[m.name]
  poly.use_smooth=not skip_smooth
  for i,t in zip(poly.loop_indices,f[1]):uv.data[i].uv=t
 me.validate();me.update()
 if not skip_smooth:me.set_sharp_from_angle(angle=math.radians(max(27,o['crease'])))
 obj=bpy.data.objects.new(('Rotor.' if rotor else '')+tag+lab,me)
 obj.location=origin;obj['air3dGenerated']=True
 if rotor:obj['rotates']=True
 scene.collection.objects.link(obj)
 used.append(lab);created.append(obj)
 return obj
def finish(key,length=None,span=None,adaptive=False):
 vs=[ac.add(tuple(o.location),tuple(v.co)) for o in created for v in o.data.vertices]
 b0,b1=ac.limits(vs)
 dims=[round(q-p,4) for p,q in zip(b0,b1)]
 # For MAX variants preserve the common nose, wing box, nacelles and tail.
 # Change the two straight fuselage sections using the OEM overall lengths.
 if length or span:
  sx=span/dims[0] if span else 1;sy=length/dims[1] if length else 1
  change=(length or dims[1])-dims[1]
  def scaled(y):
   if not adaptive:return y*sy
   if y>=6:return y+change*.54*min(1,(y-6)/6)
   if y< -6:return y-change*.46*min(1,(-y-6)/6)
   return y
  for o in created:
   ox,oy,oz=o.location
   for v in o.data.vertices:
    v.co.x*=sx;v.co.y=scaled(v.co.y+oy)-scaled(oy)
   o.location.x*=sx;o.location.y=scaled(oy);o.data.update()
 bpy.context.view_layer.update()
 for o in created:o.select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(out/(key+'-detail.glb')),export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_extras=True,export_cameras=False,export_lights=False,export_animations=False,export_materials='EXPORT',export_yup=True)
 bpy.data.libraries.write(str(base/'assets/source'/(key.upper()+'-exterior.blend')),{scene},fake_user=True,compress=True)
 record=dict(original=dims,requested=[span,length],meshes=len(used),parts=used)
 (out/(key+'-build.json')).write_text(json.dumps(record))
 print('Built',key,dims,len(used),'parts')
