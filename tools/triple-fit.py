"""Run through Blender 5.2 MCP after node tools/triple-frame.mjs.
Three glTF datums, six individually fitted closed exterior panes each.
Derived from the GPL FlightGear 777-VMD via LiveSFO, 2026-12-27."""
import bpy,math,json
from mathutils import Vector
from pathlib import Path
from collections import defaultdict, Counter
assert bpy.app.version[:2]==(5,2)
base=Path.home()/'Projects/3Dair'
folder=base/'.local/inspect'
output=base/'assets/source'
def components(graph):
    pending=set(graph)
    while pending:
        start=pending.pop()
        stack=[start];seen={start}
        while stack:
            for other in graph[stack.pop()]:
                if other not in seen:
                    seen.add(other);stack.append(other);pending.discard(other)
        yield seen
def outline(af):
    faces=[[tuple(v) for v in f] for f in json.loads((folder/(af+'-frame.json')).read_text())]
    graph=defaultdict(set)
    for a,b,c in faces:
        for i,j in [(a,b),(b,c),(c,a)]:
            graph[i].add(j);graph[j].add(i)
    frame,=[c for c in components(graph) if len(c)==420]
    edges=Counter();reference=[]
    for a,b,c in faces:
        if a not in frame:continue
        reference.append((a,b,c))
        p,q,r=map(Vector,(a,b,c))
        mid=(p+q+r)/3
        exterior=Vector((mid.x,.6,mid.z-3.25)).normalized()
        if (q-p).cross(r-p).normalized().dot(exterior)<.65:continue
        for i,j in [(a,b),(b,c),(c,a)]:edges[tuple(sorted([i,j]))]+=1
    graph=defaultdict(set)
    for (a,b),count in edges.items():
        if count==1:graph[a].add(b);graph[b].add(a)
    results=[]
    for group in components(graph):
        if not (13<=len(group)<=40) or not all(len(graph[p])==2 for p in group):continue
        path=[min(group)]
        while True:
            nxt=next(k for k in sorted(graph[path[-1]]) if len(path)==1 or k!=path[-2])
            if nxt==path[0]:break
            path.append(nxt)
        assert len(path)==len(group)
        results.append([Vector(v) for v in path])
    results.sort(key=lambda seq:min(p.x for p in seq))
    assert [len(r) for r in results]==[24,22,22,22,22,24]
    return results,reference

def build(af):
    loops,source=outline(af)
    scene=bpy.data.scenes.new('3Dair '+af+' windshield')
    scene.unit_settings.system='METRIC'
    parts={'Windshield':([.021,.042,.065],.38,.185),'Graphite seal':([.012,.013,.018],.03,.47),'Glazing retainer':([.36,.41,.445],.56,.31),'Fastener':([.145,.166,.183],.52,.38)}
    data={name:{'pos':[],'norm':[],'idx':[],'properties':props} for name,props in parts.items()}
    def point(name,p,n):
        out=data[name];out['pos'].extend(round(v,6) for v in p);out['norm'].extend(round(v,6) for v in n)
        return len(out['pos'])//3-1
    def strip(name,a,b,n):
        rims=[[point(name,p,n) for p in loop] for loop in [a,b]]
        for k in range(len(a)):
            i,j=k,(k+1)%len(a);a1,a2,b1,b2=rims[0][i],rims[0][j],rims[1][i],rims[1][j]
            data[name]['idx'].extend([a1,a2,b2,a1,b2,b1])
    def fill(name,ring,mid,n):
        start=point(name,mid,n)
        rim=[point(name,p,n) for p in ring]
        for k in range(len(rim)):data[name]['idx'].extend([start,rim[k],rim[(k+1)%len(rim)]])
    for loop in loops:
        mid=sum(loop,Vector())/len(loop)
        outward=Vector((mid.x,.6,mid.z-3.25))
        normal=sum(((a-mid).cross(b-mid) for a,b in zip(loop,loop[1:]+loop[:1])),Vector()).normalized()
        if normal.dot(outward)<0:
            normal.negate();loop.reverse()
        # A mitre at each break in the measured gasket edge keeps the seal
        # and retainer widths constant even near the lower acute corner.
        side=[]
        for i,p in enumerate(loop):
            prev=p-loop[i-1];nxt=loop[(i+1)%len(loop)]-p
            a=normal.cross(prev).normalized();b=normal.cross(nxt).normalized()
            avg=(a+b).normalized()
            side.append(avg/max(.47,a.dot(avg)))
        def ring(inset,depth):
            return [p+v*inset+normal*depth for p,v in zip(loop,side)]
        strip('Graphite seal',ring(-.004,.0003),ring(.002,.0031),normal)
        strip('Glazing retainer',ring(.002,.0031),ring(.014,.0021),normal)
        strip('Graphite seal',ring(.014,.0021),ring(.021,-.003),normal)
        strip('Graphite seal',ring(.021,-.003),ring(.024,-.007),normal)
        fill('Windshield',ring(.024,-.007),mid-normal*.007,normal)
        route=ring(.008,.00335)
        for a,b in zip(route,route[1:]+route[:1]):
            span=(a-b).length
            if span<.075:continue
            u=(b-a).normalized();v=normal.cross(u).normalized()
            count=max(1,round(span/.104))
            for j in range(count):
                c=a.lerp(b,(j+.5)/count)
                fill('Fastener',[c+.00285*(math.cos(k*math.pi/4)*u+math.sin(k*math.pi/4)*v) for k in range(8)],c,normal)
    def asset(name,vertices,faces,properties):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([(x,-z,y) for x,y,z in vertices],[],faces);mesh.update()
        assert not mesh.validate(),name
        obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj)
        mat=bpy.data.materials.new(name);rgb,metal,rough=properties
        mat.diffuse_color=(*rgb,1);mat.metallic=metal;mat.roughness=rough
        mesh.materials.append(mat)
    verts=list(dict.fromkeys(p for tri in source for p in tri))
    asset('Reference frame · '+af,verts,[[verts.index(p) for p in tri] for tri in source],([.78,.79,.80],.11,.38))
    for name,p in data.items():
        pos=p['pos'];idx=p['idx']
        asset(name+' · '+af,[pos[i:i+3] for i in range(0,len(pos),3)],[idx[i:i+3] for i in range(0,len(idx),3)],parts[name])
    bpy.data.libraries.write(str(output/(af.upper()+'-windshield.blend')),{scene},fake_user=True,compress=True)
    (folder/(af+'-windshield.json')).write_text(json.dumps(data,separators=(',',':')))
    print(af,len(loops),'separate panes,',sum(len(p['idx'])//3 for p in data.values()),'triangles')
    # Only the temporary preview objects are discarded. No user scene is changed.
    for obj in list(scene.objects):
        mesh=obj.data;mat=mesh.materials[0]
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.meshes.remove(mesh);bpy.data.materials.remove(mat)
    bpy.data.scenes.remove(scene)
for family in ('b772','b77f','b77w'):build(family)
print('777 window fit complete')
