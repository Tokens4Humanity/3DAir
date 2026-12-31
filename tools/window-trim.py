# 3Dair. Exterior flush glazing inserts follow the host skin and its actual
# cutouts. The profile of the rubber seal and metal retainer is illustrative.
from mathutils.bvhtree import BVHTree
def cabin_windows():
    glass=mesh.materials.find('3DA.Cabin glazing')
    assert glass>=0
    pieces={}
    for p in mesh.polygons:
        if p.material_index!=glass:continue
        for v in p.vertices:
            pieces.setdefault(v,set()).update(p.vertices)
    openings=[]
    while pieces:
        todo={next(iter(pieces))}
        group=set()
        while todo:
            v=todo.pop()
            group.add(v)
            todo.update(pieces.pop(v,set())-group)
        openings.append([mesh.vertices[i].co for i in group])
    assert len(openings)==80,len(openings)
    glass_mat=mesh.materials[glass]
    hull=BVHTree.FromPolygons([v.co.copy() for v in mesh.vertices],[list(p.vertices)for p in mesh.polygons if 'Airframe zone 012' in mesh.materials[p.material_index].name])
    seal=mat('Window seal',(.021,.027,.035),.07,.42)
    edge=mat('Glazing flange',(.59,.62,.66),.51,.34)
    trim=mat('Window surround',(.82,.85,.89),.15,.27)
    # Pairs of half extents and radial offset. The seal is raised 6 mm.
    bands=[(.169,.227,-.002,trim),(.165,.223,.003,trim),(.154,.212,.006,trim),
           (.149,.208,.0068,edge),(.144,.203,.0058,edge),(.141,.2,.004,seal),
           (.135,.194,.0027,seal),(.130,.189,.0035,glass_mat),
           (.101,.146,.0061,glass_mat),(.058,.085,.0073,glass_mat)]
    buckets={m:([],[]) for _,_,_,m in bands}
    samples=56
    for pane in openings:
        sign=1 if pane[0].x>0 else -1
        cy=(min(q.y for q in pane)+max(q.y for q in pane))*.5
        cz=(max(q.z for q in pane)-.396)*1.+.198
        def surface(y,z):
            heights=[]
            for d in [-.181,.181]:
                h=hull.ray_cast((sign*3,cy+d,z),(-sign,0,0),2)[0]
                if not h:raise ValueError((cy,z,'No hull intersection'))
                heights.append(abs(h.x))
            return sum(heights)*.5+(heights[1]-heights[0])*(y-cy)/.362
        rings=[]
        for w,h,lift,m in bands:
            line=[]
            for i in range(samples):
                a=i*math.tau/samples
                u,v=cos(a),sin(a)
                y=cy+w*math.copysign(abs(u)**.762,u)
                z=cz+h*math.copysign(abs(v)**.838,v)
                line.append((sign*(surface(y,z)+lift),y,z))
            rings.append(line)
        last=None
        for i in range(1,len(rings)):
            m=bands[i][3]
            vs,faces=buckets[m]
            if m!=last:vs.extend(rings[i-1])
            start=len(vs)-samples
            vs.extend(rings[i])
            for j in range(samples):
                a,b=start+j,start+(j+1)%samples
                face=(a,b,b+samples,a+samples)
                faces.append(face if sign>0 else face[::-1])
            last=m
        # The center has a very shallow crown with a smooth exterior highlight.
        k=len(vs)
        vs.append((sign*(surface(cy,cz)+.008),cy,cz))
        for i in range(samples):
            face=(k-samples+i,k-samples+(i+1)%samples,k)
            faces.append(face if sign>0 else face[::-1])
    for material,(vs,faces) in buckets.items():
        obj('Exterior windows '+material.name,vs,faces,material)
    print('3Dair fitted',len(openings),'exterior passenger window assemblies')
cabin_windows()
