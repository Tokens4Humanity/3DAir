import os,bpy
from collections import Counter
s=bpy.data.scenes['3Dair exterior review']
o=s.objects['rootNode']
m=o.data
loc=[o.matrix_world@v.co for v in m.vertices]
out=open(os.path.expanduser('~/Projects/3Dair/.local/inspect/parts.txt'),'w')
for a in m.materials:
 ix=m.materials.find(a.name)
 polys=[p for p in m.polygons if p.material_index==ix]
 coords=[loc[v] for p in polys for v in p.vertices]
 if not coords:continue
 mi=[round(min(c[j] for c in coords),3) for j in range(3)]
 ma=[round(max(c[j] for c in coords),3) for j in range(3)]
 uv=[m.uv_layers.active.data[i].uv for p in polys for i in p.loop_indices]
 print(a.name,len(polys),mi,ma,[round(min(c[j] for c in uv),3) for j in (0,1)],[round(max(c[j] for c in uv),3) for j in (0,1)],file=out)
for y in range(-22,16):
 c=[v for v in loc if abs(v.y-y)<.55 and abs(v.x)<2.06]
 if c:print(y,[(round(min(v[j] for v in c),2),round(max(v[j] for v in c),2)) for j in (0,2)],file=out)
out.close()
print('root material bounds recorded')
