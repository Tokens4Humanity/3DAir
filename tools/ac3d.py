"""Small AC3D reader for FlightGear exteriors. All transforms remain in metres.
The reader imports geometry only, never cockpit scripts or custom executables.
"""
from pathlib import Path
import math,re,sys
from collections import Counter
I=(1.,0.,0.,0.,1.,0.,0.,0.,1.)
ZERO=(0.,0.,0.)
def apply(matrix,v):
 a,b,c,d,e,f,g,h,i=matrix;x,y,z=v
 return (a*x+b*y+c*z,d*x+e*y+f*z,g*x+h*y+i*z)
def add(a,b):
 return (a[0]+b[0],a[1]+b[1],a[2]+b[2])
def multiply(a,b):
 return tuple(sum(a[i*3+k]*b[k*3+j] for k in range(3)) for i in range(3) for j in range(3))
def transform(v):
 x,y,z=v
 return (-z,-x,y)
def limits(vs):
 return tuple(round(min(t),4) for t in zip(*vs)),tuple(round(max(t),4) for t in zip(*vs))
def read_ac(filepath,axes=None):
 source=Path(filepath)
 data=iter(source.read_text(errors='replace').splitlines())
 if not next(data).startswith('AC3D'):raise ValueError('Not AC3D')
 mats=[]
 def block(kind,origin,rot,parent):
  name=kind;vs=[];faces=[];pts=[];tex='';scale=(1.,1.);offset=(0.,0.);subdiv=0;crease=45
  for line in data:
   key,_,value=line.partition(' ')
   if key=='name':name=value.strip('" ')
   elif key=='loc':origin=add(origin,apply(rot,tuple(map(float,value.split()))))
   elif key=='rot':rot=multiply(rot,tuple(map(float,value.split())))
   elif key=='texture':tex=value.strip('" ')
   elif key=='crease':crease=float(value)
   elif key=='subdiv':subdiv=int(value)
   elif key=='texrep':scale=tuple(map(float,value.split()))
   elif key=='texoff':offset=tuple(map(float,value.split()))
   elif key=='numvert':
    for _ in range(int(value)):
     p=tuple(map(float,next(data).split()[:3]))
     vs.append(transform(add(origin,apply(rot,p))))
   elif key=='numsurf':
    for _ in range(int(value)):
     flags=0;mat=0
     for header in data:
      if header.startswith('SURF '):flags=int(header.split()[1],0)
      if header.startswith('mat '):mat=int(header.split()[1])
      if header.startswith('refs '):break
     pts=[];uv=[]
     for j in range(int(header.split()[1])):
      parts=next(data).split()
      k=int(parts[0])
      if k not in pts:
       pts.append(k);uv.append((float(parts[1])*scale[0]+offset[0],float(parts[2])*scale[1]+offset[1]))
     if len(pts)>=3 and not flags&15:faces.append((pts,uv,mat,flags))
   elif key=='kids':
    if len(vs)==2 and not faces and axes is not None:
     # AC3D stores rotation direction in line refs, not vertex storage order.
     refs=pts if len(pts)==2 else range(2)
     axes[name]=[(vs[j][0],vs[j][2],-vs[j][1]) for j in refs]
    if vs and faces:
     yield dict(name=name,vs=vs,faces=faces,texture=tex,materials=mats,origin=transform(origin),subdiv=subdiv,crease=crease,parent=parent)
    for _ in range(int(value)):
     line=next(data)
     while not line.strip():line=next(data)
     if not line.startswith('OBJECT '):raise ValueError('Missing child in '+name+' '+line[:80])
     yield from block(line[7:],origin,rot,parent+'/'+name)
    return
 for line in data:
  if line.startswith('MATERIAL '):
   color=tuple(map(float,line.split(' rgb ')[1].split()[:3]))
   mats.append((line.split('"')[1],color,float(line.split(' trans ')[1])))
  if line.startswith('OBJECT '):yield from block(line[7:],ZERO,I,'')
def inspect_ac(f):
 objects=list(read_ac(f))
 count=Counter(o['name'] for o in objects)
 print(f,len(objects),'meshes',sum(len(o['faces']) for o in objects),'faces')
 printed=set()
 for i,o in enumerate(objects):
  name=o['name']
  if name in printed and count[name]>8:continue
  printed.add(name)
  p,q=limits(o['vs'])
  print(i,name,'x'+str(count[name]) if count[name]>8 else '',len(o['faces']),'s'+str(o['subdiv']),','.join(str(round(x,2)) for x in p),','.join(str(round(x,2)) for x in q),o['texture'],','.join(map(str,sorted(set(t[2] for t in o['faces'])))))
if __name__=='__main__':
 for f in sys.argv[1:]:inspect_ac(f)
