import os,bpy
o=bpy.data.scenes['3Dair exterior review'].objects["rootNode"]
m=o.data
loc=[o.matrix_world@v.co for v in m.vertices]
out=open(os.path.expanduser('~/Projects/3Dair/.local/inspect/uv.txt'),'w')
for a in m.materials:
 ix=m.materials.find(a.name)
 polys=[p for p in m.polygons if p.material_index==ix]
 if not polys:continue
 if a.name.startswith('DefaultWhite_012'):
  print(a.name, file=out)
  for y in [12,9,6,3,-4,-10,-15]:
   pts=[(loc[loop.vertex_index],m.uv_layers.active.data[loop.index].uv) for p in polys for i in p.loop_indices if (loop:=m.loops[i]) and abs(loc[loop.vertex_index].y-y)<1.9]
   for side in [-1,1]:
    find={}
    for q,uv in pts:
     if q.x*side<0:continue
     k=round(q.z*2)/2
     if k not in find or abs(q.y-y)<find[k][0]:find[k]=(abs(q.y-y),q,uv)
    print(y,side,' '.join('%.2f=>%.1f,%.1f'%(q.z,uv.x*512,(1-uv.y)*512) for _,q,uv in sorted(find.values(),key=lambda x:x[1].z)),file=out)
 if a.name.startswith('DefaultWhite_007'):
  pts=[(loc[loop.vertex_index],m.uv_layers.active.data[loop.index].uv) for p in polys for i in p.loop_indices if (loop:=m.loops[i])]
  print('fin',file=out)
  print([tuple(round(f,2) for f in (*q,uv.x*512,(1-uv.y)*512)) for q,uv in sorted(pts,key=lambda x:x[0].y)[:8]],file=out)
 if a.name.startswith('DefaultWhite_004'):
  pts=[(loc[loop.vertex_index],m.uv_layers.active.data[loop.index].uv) for p in polys for i in p.loop_indices if (loop:=m.loops[i])]
  print('tip',file=out)
  print([tuple(round(f,2) for f in (*q,uv.x*512,(1-uv.y)*512)) for q,uv in sorted(pts,key=lambda x:x[0].x)[:8]],file=out)
out.close()
print(o.matrix_world)
