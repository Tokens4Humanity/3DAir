import bpy, json, os
from mathutils import Vector
base=os.path.expanduser("~/Projects/3Dair")
name='3Dair exterior review'
s=bpy.data.scenes.get(name) or bpy.data.scenes.new(name)
bpy.context.window.scene=s
for obj in list(s.objects):
 if obj.get('3Dair'):bpy.data.objects.remove(obj,do_unlink=True)
bpy.ops.import_scene.gltf(filepath=base+'/.local/converted/a320.glb')
info=[]
for obj in s.objects:
 obj['3Dair']=True
 if obj.type!='MESH':continue
 coords=[obj.matrix_world@Vector(v) for v in obj.bound_box]
 mi=[round(min(c[j] for c in coords),3) for j in range(3)]
 ma=[round(max(c[j] for c in coords),3) for j in range(3)]
 info.append([obj.name,mi,ma,len(obj.data.polygons),[m.name for m in obj.data.materials if m]])
with open(base+'/.local/inspect/a320.json','w') as f:json.dump(info,f,indent=1)
print(bpy.app.version_string,len(info),'meshes',sum(a[3] for a in info),'faces')
