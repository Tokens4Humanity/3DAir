import bpy,json,os
from pathlib import Path
src=bpy.data.scenes['3Dair • A320 exterior']
b=next(o for o in src.objects if o.name.startswith('A320 Airframe'))
def patches(b,label):
    mesh=b.data
    slots=[i for i,m in enumerate(mesh.materials) if label in m.name]
    pieces={}
    for p in mesh.polygons:
        if p.material_index not in slots:continue
        for v in p.vertices:
            pieces.setdefault(v,set()).update(p.vertices)
    sets=[]
    while pieces:
        todo={next(iter(pieces))}
        group=set()
        while todo:
            v=todo.pop()
            group.add(v)
            todo.update(pieces.pop(v,set())-group)
        sets.append(group)
    return [[list(mesh.vertices[i].co) for i in g] for g in sets]
result={k:patches(b,k) for k in ['Cabin glazing','Windscreen']}
for k,v in result.items():
 print(k,len(v),'unique counts',sorted(set(len(q) for q in v)))
Path(os.path.expanduser('~/Projects/3Dair/.local/inspect/a320-panes.json')).write_text(json.dumps(result))
