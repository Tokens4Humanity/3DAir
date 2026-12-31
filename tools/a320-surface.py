import bpy,json,os
from mathutils.bvhtree import BVHTree
from pathlib import Path
src=bpy.data.scenes['3Dair • A320 exterior']
b=next(o for o in src.objects if o.name.startswith('A320 Airframe'))
m=b.data
skin=BVHTree.FromPolygons([v.co.copy() for v in m.vertices],[list(p.vertices)for p in m.polygons if 'Airframe zone 012' in m.materials[p.material_index].name])
print(b.matrix_world)
for z in [2.876,2.898,2.937,2.972,3.019,3.10,3.175,3.226,3.284,3.294,3.302]:
 print(z,[round(abs(pt.x),5) if (pt:=skin.ray_cast((-3,y,z),(1,0,0),2)[0]) else None for y in [-2.193,-2.066,-2.046,-2.02,-1.993,-2.393]])
