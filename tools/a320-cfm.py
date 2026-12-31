"""CFM56-5A static shells and shaft-mounted assemblies. Based on AC A320
figures 2-2-0 004 and 2-12-0 028. GKN 72-21-01 identifies 36 blades with
midspan shrouds. The visual blade section and latches are illustrative."""
from bisect import bisect_right

CFM_SKIN=[(.225,.994,1.041,-.059,.075),(.32,1.005,1.057,-.073,.063),
          (.58,1.03,1.095,-.092,.039),(.87,1.045,1.124,-.109,0),
          (1.2,1.056,1.144,-.118,0),(1.59,1.059,1.151,-.122,0),
          (1.95,1.049,1.143,-.12,0),(2.17,1.037,1.125,-.114,0),
          (2.53,1.007,1.079,-.106,0),(2.87,.957,1.011,-.096,0),
          (3.16,.907,.943,-.087,0),(3.32,.877,.914,-.083,0)]
def cfm_section(d):
    i=max(1,min(len(CFM_SKIN)-1,bisect_right([x[0] for x in CFM_SKIN],d)))
    p,q=CFM_SKIN[i-1:i+1]
    t=(d-p[0])/(q[0]-p[0])
    return [a+(b-a)*t for a,b in zip(p[1:],q[1:])]

def cfm_mount(at,side,suf):
    basept=Vector(at)
    fittings=Fittings('Fan cowl fittings '+suf)
    sweep('Engine skin '+suf,CFM_SKIN,cowl,at,seg=176)
    def surface(d,a,h=.002):
        r,rz,cz,slope=cfm_section(d)
        return basept+Vector(((r+h)*cos(a),-d+slope*sin(a),cz+(rz+h)*sin(a)))
    def side_pt(sign,d,a,h=.002):
        return surface(d,a if sign>0 else pi-a,h)
    for d,width in [(.869,.006),(2.17,.007),(3.038,.0045)]:
        sweep('Panel gap '+suf,[(t,r+.0027,h+.0027,z,rake) for t in (d-width/2,d+width/2) for r,h,z,rake in [cfm_section(t)]],rubber,at,seg=176)
    # The apex of the inboard strake is swept aft. Its base and machined
    # edge are independent of any airline artwork.
    u=-side
    strake=[]
    for d,distance,thickness in [(.881,.002,.003),(.936,.058,.007),(1.14,.186,.011),(1.62,.224,.010),(1.665,.002,.003)]:
        v=side_pt(u,d,.35+(d-1.1)*.025,0)
        strake.append([v+Vector((u*h,0,.32*h+dz)) for h,dz in [(-.022,-thickness),(distance,-thickness*.46),(distance,.001),(distance-.007,thickness*.53),(-.022,thickness)]])
    fittings.grid(cowl,strake,caps=True)
    for sign in (-1,1):
        def edge(d,a,h=.0017):return side_pt(sign,d,a,h)
        # Reverser door breaks and upper & lower seals. The forward fan
        # cowl is a large uninterrupted cylinder on either side.
        for a in [-1.4,-.14,1.296]:
            path=[edge(2.17+j*1.14/41,a) for j in range(42)]
            fittings.stroke(rubber,path,.0031,6)
        for a in [-1.39,.141,1.355]:
            for i in [0,.063]:
                path=[edge(2.175+i+.77*j/36,a+(.04*sin(j*pi/36) if i else 0)) for j in range(37)]
                if i:fittings.stroke(fastener,path,.0016,5)
        for d,alpha,rx,ry in [(1.775,.019,.115,.071),(2.65,.325,.135,.087),(2.565,-.574,.136,.083),(1.39,-1.146,.092,.057)]:
            p=[]
            for i in range(45):
                a=i*math.tau/44
                p.append(edge(d+rx*math.copysign(abs(cos(a))**.45,cos(a)),alpha+ry*math.copysign(abs(sin(a))**.45,sin(a))))
            fittings.stroke(fastener,p,.0019,6,False)
            for x in [-1,1]:
                for z in [-1,1]:
                    a=alpha+z*ry*.72
                    n=Vector((sign*cos(a),0,sin(a)))
                    fittings.pin(edge(d+rx*x*.76,a,.0025),n,.0046)
        for d in [1.328,1.642]:
            a=-.233
            n=Vector((sign*cos(a),0,sin(a)))
            ax=(0,1,0)
            for m,dx,dh,rx,ry in [(rubber,0,.001,.031,.018),(titanium,0,.003,.026,.014),(charcoal,.006,.0044,.013,.008),(chrome,-.009,.005,.009,.009)]:
                fittings.disk(m,edge(d+dx,a,dh),n,rx,ry,ax,20)
        # Inlet pressure relief vent and mounting strip at the pylon.
        for a in [1.14]:
            n=Vector((sign*cos(a),0,sin(a)))
            fittings.disk(titanium,edge(.617,a,.0026),n,.109,.043,(0,1,0),24)
            fittings.disk(shadow,edge(.609,a,.004),n,.086,.029,(0,1,0),24)
    for d in [1.003,1.414,1.835,2.035]:
        for m,width,h in [(rubber,.042,.002),(titanium,.034,.004),(charcoal,.014,.006)]:
            fittings.grid(m,[[surface(t,-pi/2+z,h) for z in [-.125,-.084,-.042,0,.042,.084,.125]] for t in [d-width,d+width]],closed=False)
    fittings.publish()

def cfm_rotor(at,suf):
    blade=mat('Fan airfoil',(.057,.066,.079),.68,.37)
    abrasion=mat('Fan leading edge',(.195,.206,.223),.85,.29)
    barrel=mat('Spinner graphite',(.014,.019,.024),.31,.31)
    rim=mat('Fan abradable track',(.164,.16,.135),.29,.54)
    sweep('Blade tip track '+suf,[(.735,.874),(.754,.87),(.98,.87),(1.03,.873)],rim,at,True,seg=176)
    sweep('Fan shadow '+suf,[(1.063,.888),(1.07,.001)],shadow,at)
    # Airfoil stations are radius, sweep angle, angular chord, leading
    # edge setback, axial chord and convexity. Close each foil so the
    # exposed edge and pressure side are visible even at oblique angles.
    stations=[(.226,-.005,.149,.802,.184,.011),(.269,-.003,.146,.792,.19,.0114),
              (.321,.002,.143,.783,.191,.0118),(.397,.012,.141,.771,.196,.012),
              (.471,.023,.139,.766,.192,.0125),(.528,.029,.138,.76,.188,.0126),
              (.617,.032,.136,.755,.18,.0123),(.713,.038,.134,.749,.171,.0118),
              (.784,.043,.132,.745,.164,.0102),(.836,.049,.129,.744,.16,.0094),
              (.864,.053,.126,.746,.157,.0085)]
    # Suction and pressure surfaces meet gently at the nose of each foil.
    def point(j,k,s,face=1):
        r,phi,width,d,chord,h=stations[k]
        a=j*math.tau/36+phi+width*(.5-s)
        bend=math.sin(s*pi)**.8
        a+=(.016*bend+h*face*(.13+.48*bend)/r)
        return Vector((r*cos(a),-d-chord*s,r*sin(a)))
    rotor=Fittings('Rotor')
    for j in range(36):
        profile=[(.012,1),(.048,1),(.16,1),(.34,1),(.55,1),(.76,1),(.92,1),(1,1),(1,-1),(.85,-1),(.55,-1),(.24,-1),(.048,-1),(.012,-1)]
        rows=[[point(j,k,t,face) for t,face in profile] for k in range(len(stations))]
        rotor.grid(blade,rows,closed=False)
        rotor.grid(abrasion,[[row[-1],point(j,k,0,-.52),point(j,k,0,.52),row[0]] for k,row in enumerate(rows)],closed=False)
        # Interblade shroud is placed behind the leading edges.
        a=point(j,5,.31);b=point(j+1,5,.31,-1)
        rotor.stroke(blade,[a,b],.0065,6)
    for m,(v,f) in rotor.bucket.items():
        name='Rotor.' if m==blade else 'RotorEdge.'
        obj(name+suf,v,f,m,at)
    profile=[(.385,.001),(.386,.015),(.389,.03),(.4,.055),(.422,.08),
             (.451,.106),(.482,.128),(.536,.157),(.608,.183),(.68,.207),
             (.726,.223),(.761,.232),(.786,.234),(.83,.235),(.992,.236)]
    sweep('RotorHub.'+suf,profile,barrel,at,seg=112)
    sweep('RotorBand.'+suf,[(.726,.2234),(.729,.2243),(.735,.2254)],rubber,at,seg=112)
    # Ribbon follows the actual spinner profile rather than floating off
    # the cone. The two sides converge smoothly at the painted tip.
    def depth(r):
        i=max(1,min(len(profile)-1,bisect_right([x[1] for x in profile],r)))
        p,q=profile[i-1:i+1]
        return p[0]+(q[0]-p[0])*(r-p[1])/(q[1]-p[1])
    rotor=Fittings('Rotor')
    rows=[]
    for j in range(152):
        t=j/151
        a=math.tau*(1.145*t+.056)
        r=.028+.154*t
        width=.0085+.011*t
        if t<.047:width*=.18+.82*math.sqrt(1-(1-t/.047)**2)
        if t>.964:width*=.18+.82*math.sqrt(max(0,1-((t-.964)/.036)**2))
        rows.append([((r+k*width)*cos(a),-depth(r+k*width)+.0027,(r+k*width)*sin(a)) for k in [-1,-.67,-.333,0,.333,.67,1]])
    rotor.grid(white,rows,closed=False)
    for j in range(18):
        t=j*math.tau/18
        p=Vector((.214*cos(t),-.7,.214*sin(t)))
        n=Vector((cos(t),.322,sin(t))).normalized()
        rotor.disk(fastener,p+n*.0015,n,.0057,count=10)
        rotor.disk(charcoal,p+n*.002,n,.0021,count=6)
    for m,(v,f) in rotor.bucket.items():
        kind='RotorStripe.' if m==white else 'RotorRim'+('Stud.' if m==charcoal else 'Bolt.')
        obj(kind+suf,v,f,m,at)
