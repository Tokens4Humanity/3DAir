"""Small exterior details in Blender, merged by material to bound the number
of WebGL draws. Coordinates in metres, Blender +Y forward and +Z up."""
from collections import defaultdict, Counter
from mathutils.bvhtree import BVHTree

class Fittings:
    def __init__(self,name):
        self.name=name
        self.bucket=defaultdict(lambda:([],[]))
    def add(self,m,points,faces):
        v,f=self.bucket[m]
        i=len(v)
        v.extend(points)
        f.extend(tuple(i+j for j in face) for face in faces)
    def grid(self,m,rings,closed=True,caps=False,reverse=False):
        if not rings or len(rings)<2:return
        n=len(rings[0])
        assert all(len(r)==n for r in rings)
        faces=[]
        for j in range(len(rings)-1):
            for i in range(n if closed else n-1):
                a=j*n+i;b=j*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
        if caps:
            faces.extend([tuple(range(n-1,-1,-1)),tuple(range(n*(len(rings)-1),n*len(rings)))])
        self.add(m,[p for row in rings for p in row],[face[::-1] for face in faces] if reverse else faces)
    def stroke(self,m,curve,r,segments=8,caps=True):
        points=[Vector(p) for p in curve]
        rings=[]
        if isinstance(r,(float,int)):r=[r]*len(points)
        v=None
        for i,p in enumerate(points):
            axis=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
            if v is None:v=Vector((0,0,1) if abs(axis.z)<.88 else (0,1,0))
            u=v.cross(axis).normalized();v=axis.cross(u).normalized()
            rings.append([p+r[i]*(u*cos(j*math.tau/segments)+v*sin(j*math.tau/segments)) for j in range(segments)])
        self.grid(m,rings,caps=caps)
    def disk(self,m,c,normal,rx,ry=None,xaxis=None,count=14):
        n=Vector(normal).normalized()
        if xaxis is None:xaxis=(0,0,1) if abs(n.z)<.88 else (1,0,0)
        v=n.cross(Vector(xaxis)).normalized();u=v.cross(n)
        self.add(m,[c+rx*cos(j*math.tau/count)*u+(ry or rx)*sin(j*math.tau/count)*v for j in range(count)],[tuple(range(count))])
    def pin(self,c,n,r=.0043):
        self.disk(rubber,c,n,r,count=8)
        self.disk(fastener,c+.00043*n,n,.79*r,count=8)
    def publish(self):
        for m,(v,f) in self.bucket.items():
            obj(self.name+' · '+m.name,v,f,m)

fastener=mat('Flush screw',(.245,.254,.266),.58,.38)
bronze=mat('De-iced probe',(.36,.306,.255),.76,.29)
scarlet=mat('Warning enamel',(.51,.012,.014),.12,.28)
charcoal=mat('Arm finish',(.027,.032,.039),.58,.31)
