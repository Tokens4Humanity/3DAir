"""Closed exterior only. Reference AC A320 2-11-0, Figure 003 (July 2026).
Probe locations follow the arrangement diagram. Fittings and trim are visual
reconstructions, not manufacturer CAD or maintenance drawings."""
def build_forebody():
    batch=Fittings('Forebody')
    gasket=mat('Rubber gasket',(.009,.013,.018),.04,.47)
    oxide=mat('Diverter alloy',(.47,.48,.51),.52,.32)
    salt=mat('Laminated border',(.026,.054,.072),.36,.2)
    positions=[v.co.copy() for v in mesh.vertices]
    def material(p):return mesh.materials[p.material_index].name
    shell=[list(p.vertices) for p in mesh.polygons if material(p)=='Airframe zone 012']
    hull=BVHTree.FromPolygons(positions,shell)
    glass=[p for p in mesh.polygons if material(p)=='3DA.Windscreen']
    outer=BVHTree.FromPolygons(positions,shell+[list(p.vertices) for p in mesh.polygons if material(p)=='3DA.Windscreen' or 'CockpitFrame' in material(p)])
    def on_surface(v,n):
        point=outer.ray_cast(v+n*.125,-n,.26)[0]
        if point is None:return v
        return point if (point-v).length<.038 else v
    def contours():
        graph=defaultdict(set)
        edges=Counter()
        for p in glass:
            t=[tuple(round(v,5) for v in positions[i]) for i in p.vertices]
            for i,v in enumerate(t):
                edges[tuple(sorted((v,t[i-1])))]+=1
        for (u,v),count in edges.items():
            if count!=1:continue
            graph[u].add(v);graph[v].add(u)
        assert all(len(v)==2 for v in graph.values())
        while graph:
            q=min(graph);ring=[]
            while q in graph:
                ring.append(Vector(q))
                q=next((x for x in graph.pop(q) if x in graph),None)
            yield ring
    panes=list(contours())
    assert len(panes)==6
    pivots=[]
    for ring in panes:
        center=sum(ring,Vector())/len(ring)
        side=1 if center.x>0 else -1
        front=abs(center.x)<.7
        vent=.7<abs(center.x)<1.07
        n=sum(((v-center).cross(ring[(i+1)%len(ring)]-center) for i,v in enumerate(ring)),Vector()).normalized()
        if n.dot(Vector((side,1,.6)))<0:
            ring.reverse();n=-n
        # A local inward/outward bisector at each corner produces an even
        # gasket width on both the curved and straight edges of each pane.
        path=[]
        for i,a in enumerate(ring):
            before=(a-ring[i-1]).normalized().cross(n).normalized()
            after=(ring[(i+1)%len(ring)]-a).normalized().cross(n).normalized()
            normal=(before+after).normalized()/max(.74,(before+after).normalized().dot(after))
            path.append((a,normal))
        profile=[(-.018,.0011,salt),(-.009,.0023,salt),(-.005,.0046,gasket),
                 (.001,.0068,gasket),(.006,.0064,gasket),(.0095,.0044,titanium),
                 (.013,.0034,oxide),(.018 if vent else .023,.0023,oxide)]
        rows=[[] for p in profile]
        for j,(p,normal) in enumerate(path):
            q,other=path[(j+1)%len(path)]
            divisions=math.ceil((p-q).length/.042)
            for i in range(divisions):
                basept=p.lerp(q,i/divisions)
                edge=normal.lerp(other,i/divisions)
                for k,(w,h,_) in enumerate(profile):
                    v=basept+w*edge
                    rows[k].append(on_surface(v,n)+n*h)
        for k in range(1,len(profile)):
            batch.grid(profile[k][2],[rows[k-1],rows[k]],reverse=True)
        for i,(p,d) in enumerate(path):
            q,dq=path[(i+1)%len(path)]
            length=(q-p).length
            if length<.099:continue
            count=max(1,round(length/.067))
            for j in range(count):
                t=(.5+j)/count
                pt=p.lerp(q,t)+(.013 if vent else .016)*d.lerp(dq,t)
                batch.pin(on_surface(pt,n)+n*.0046,n,.0031 if vent else .0037)
        if not front:continue
        # Parked blades run along the lower edge. The two linkages are
        # independent, with a pivot on the lower centre post of each side.
        near=next(v for v in ring if abs(v.x)<.14 and v.z<3.02)
        far=next(v for v in ring if abs(v.x)>.84 and 3.10<v.z<3.11)
        right=(far-near).normalized()
        up=right.cross(n).normalized()
        if up.z<0:up=-up
        def blade(t,h=.013):
            p=near.lerp(far,t)+.028*up
            return on_surface(p,n)+n*h
        batch.stroke(gasket,[blade(i/18,.0075) for i in range(1,18)],.006,8)
        batch.stroke(charcoal,[blade(i/18,.017) for i in range(1,18)],.0065,8)
        for t in [.14,.39,.61,.86]:
            batch.stroke(titanium,[blade(t,.011),blade(t,.023)],.0072,8)
        for t,l,r in [(.275,.14,.39),(.735,.61,.86)]:
            batch.stroke(charcoal,[blade(l,.02),blade(t,.032),blade(r,.02)],.0052,8)
        batch.stroke(charcoal,[blade(.275,.032),blade(.51,.049),blade(.735,.032)],.0064,8)
        p=on_surface(near-.052*up+.027*right,n)
        pivots.append(p)
        batch.stroke(rubber,[p-.008*n,p+.006*n],.028,20)
        batch.stroke(titanium,[p+.003*n,p+.032*n],.0185,14)
        batch.stroke(charcoal,[p+.02*n,p+.052*n],.021,12)
        batch.stroke(chrome,[p+.049*n,p+.058*n],.0105,6)
        end=blade(.51,.052)
        arm=[p+.039*n,p+.052*n+.096*right,p+.056*n+.15*right,end-.048*right,end]
        batch.stroke(charcoal,arm,[.016,.014,.011,.0085,.009],10)
        batch.stroke(titanium,[arm[2]+.012*up,end+.012*up],.0035,6)
        batch.stroke(charcoal,[end-.027*right,end+.022*right],.0145,10)
        batch.pin(end+.014*n,n,.006)
    assert len(pivots)==2
    # Trace the radome around the actual mesh. Coordinates are sampled from
    # the outside on every radial and axial section, keeping all strips flush.
    def radial(y,t,h):
        d=Vector((sin(t),0,cos(t)))
        c=Vector((0,y,1.895+.019*max(0,15.2-y)))
        point,normal,_,_=hull.ray_cast(c+2*d,-d,2.01)
        assert point is not None, (y,t)
        if normal.dot(d)<0:normal=-normal
        return point+h*normal
    def cut(t):return 14.786-.08*cos(t)
    batch.stroke(fastener,[radial(cut(a),a,.0013) for a in (i*math.tau/208 for i in range(209))],.0024,6,False)
    for i in range(8):
        a=i*math.tau/8
        finish=15.67 if i%2==0 else 15.62
        start=cut(a)+.012
        path=[radial(start+(finish-start)*j/58,a,.0028) for j in range(59)]
        batch.stroke(oxide,path,.0048,8)
        batch.stroke(white,[radial(start+(finish-start)*j/58,a,.0064) for j in range(59)],.0023,5)
    def plane(side,y,z):
        p,n,_,_=hull.ray_cast((side*3,y,z),(-side,0,0),3)
        if not p:raise RuntimeError(('Sensor outside hull',side,y,z))
        if n.x*side<0:n=-n
        return p,n
    for side in (-1,1):
        # The captain's side carries the standby probe as well.
        for kind,y,z in [('Pitot',12.834,2.16),('TAT',13.42,1.435)]+([('Standby',13.023,1.699)] if side<0 else []):
            temp=kind=='TAT'
            p,n=plane(side,y,z)
            forward=Vector((0,1,0));u=(forward-n*n.y).normalized()
            v=n.cross(u)*side
            def contact(t,r,h):
                a,b=plane(side,y+cos(t)*r,z+sin(t)*r)
                return a+h*b
            radius=.149 if temp else .181
            for i in range(8):
                t=(i+(.24 if not temp else .4))*math.tau/8
                batch.grid(scarlet,[[contact(t+j*.043,r,.0018) for j in range(8)] for r in [radius,radius+.010]],closed=False)
            rx=.079 if temp else .093
            def plate(t,lift):
                point,local=plane(side,y+rx*cos(t),z+.046*sin(t))
                return point+local*lift
            batch.grid(bronze,[[plate(j*math.tau/36,lift) for j in range(36)] for lift in [-.002,.005]],caps=True)
            for i in range(6):
                a=math.tau*i/6
                h,d=plane(side,y+cos(a)*(rx-.012),z+.035*sin(a))
                batch.pin(h+d*.006,d,.0048)
            # Swept support and hollow, forward-facing probe tip.
            dest=p+n*(.101 if temp else .134)+forward*.008
            rings=[]
            for t,rx,rz in [(0,.063,.021),(.09,.059,.019),(.73,.043,.014),(1,.038,.012)]:
                h=p.lerp(dest,t)-u*(.02*(1-t))
                rings.append([h+u*rx*cos(a*math.tau/18)+v*rz*sin(a*math.tau/18) for a in range(18)])
            batch.grid(bronze,rings,caps=True)
            tip=dest+forward*(.08 if temp else .155)
            batch.stroke(bronze,[dest-.043*forward,dest-.034*forward,dest+.034*forward,tip-.008*forward,tip],[.007,.014,.013,.011,.010],16)
            batch.disk(shadow,tip+forward*.0005,forward,.0067,count=16)
            if temp:batch.stroke(titanium,[dest+.044*forward,tip+.003*forward],.014,15,False)
        for y,z in [(10.003,2.012),(9.616,1.992)]:
            p,n=plane(side,y,z)
            batch.disk(fastener,p+.001*n,n,.063,count=30)
            batch.disk(chrome,p+.002*n,n,.059,count=30)
            for j in range(8):
                a=math.tau*j/8
                q,b=plane(side,y+.017*cos(a),z+.017*sin(a))
                batch.disk(shadow,q+b*.003,b,.0022,count=7)
            batch.disk(rubber,p+.003*n,n,.0053)
        for y,z in [(8.095,1.875)]+([(8.095,2.269)] if side<0 else []):
            p,n=plane(side,y,z)
            batch.disk(titanium,p+.002*n,n,.073,count=36)
            batch.disk(oxide,p+.003*n,n,.066,count=36)
            batch.stroke(chrome,[p,p+.071*n],[.028,.018],18)
            q=p+.068*n
            a=Vector((0,-1,.056)).normalized()
            rings=[]
            for t,r in [(0,.016),(.022,.015),(.121,.009)]:
                h=q+a*t
                rings.append([h+r*Vector((0,0,1))*cos(i*math.tau/12)+n*.007*sin(i*math.tau/12) for i in range(12)])
            batch.grid(bronze,rings,caps=True)
    batch.publish()
    print('3Dair built windscreen hardware for',len(panes),'panes, two wipers and exterior air data system')
build_forebody()
