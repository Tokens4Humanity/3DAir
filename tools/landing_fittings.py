"""Fittings for archive exteriors that had no moving wheels.
The table is local to the archived GLBs. It is not an aircraft data feed.
"""
import json,math
from pathlib import Path
from mathutils import Vector

# Family, nose station from front bound, wheelbase, track, ground offset
# below the lowest original vertex, measured in metres. Some old exports
# include empty bounding geometry ahead of the visible nose.
profiles=json.loads(Path(__file__).with_name('landing-gear-spec.json').read_text())
# Axles per main truck, main and nose tyre radii, main paired-wheel spacing
# and axle pitch. These are visual fits for the individual conversions.
sizes={
 'a220':(1,.532,.33,.79,0),'a320':(1,.584,.38,.93,0),
 'a300':(2,.61,.41,.92,1.43),'a330':(2,.635,.408,.98,1.4),
 'a350':(2,.7,.45,1.02,1.55),'a380':(2,.71,.51,1.1,1.7),
 'b737':(1,.558,.344,.86,0),'b747':(2,.62,.49,1.07,1.48),
 'b757':(2,.559,.4,.86,1.32),'b767':(2,.58,.406,.95,1.39),
 'b777':(3,.661,.533,1.07,1.45),'b787':(2,.635,.432,1.01,1.58),
 'crj':(1,.406,.265,.588,0),'citation':(1,.28,.206,0,0),
 'atr':(1,.376,.234,.51,0),'dash':(1,.422,.28,.458,0),'bae':(1,.428,.27,.68,0)}
# Inset at the original exposed outer faces, relative to each axle.
wells={'b37m':.36,'b38m':.26,'b39m':.11,'b3xm':.31,
 'b736':1.66,'b737':1.31,'b738':.81,'b739':.31,'cs100':-.35,'cs300':-.53,'crj700':0,'crj900':0}

def rectangle(x0,x1,z0,z1):
 return [(x0,z0),(x1,z0),(x1,z1),(x0,z1)]

def suspension(h,k,top,center,R,rows,pitch,side,pair,truck):
 # Oil cylinder, chrome ram, retaining collars, folding links, pins,
 # torque scissors and the longitudinal beam between axles.
 a,b=Vector(top),Vector(center)
 y=Vector((0,1,0));u=Vector((1,0,0));z=Vector((0,0,1))
 def point(q):return a.lerp(b,q)
 if rows>1:
  mid=b+y*R*.12
  truck.rod(k.joint,mid-z*pitch*(rows-1)*.52,mid+z*pitch*(rows-1)*.52,R*.196,24)
  for j in range(rows):
   g=b+z*(j-(rows-1)*.5)*pitch
   truck.rod(k.hub,g-y*R*.075,g+y*R*.32,R*.24,20)
  truck.rod(k.leg,mid-u*R*.245,mid+u*R*.245,R*.235,24)
 r=R*(.176 if side else .207)
 h.rod(k.joint,a-u*.38*R,a+u*.38*R,r*1.35,22)
 h.rod(k.leg,point(.015),point(.661),r,28)
 h.rod(k.hub,point(.641),point(.92),r*.715,24)
 h.rod(k.leg,point(.86),point(1.015),r*1.08,24)
 for f in (.138,.596,.646,.865):
  h.rod(k.joint,point(f-.017),point(f+.017),r*1.145)
 open_link=point(.748)+z*R*.41
 for s in (-1,1):
  d=u*s*r*.88
  h.rod(k.joint,point(.61)+d,open_link+d,R*.034,12)
  h.rod(k.leg,open_link+d,point(.895)+d,R*.034,12)
 h.rod(k.hub,open_link-u*r*1.2,open_link+u*r*1.2,R*.045,12)
 # Keep the actuator and brace on the folding leg, below the pivot.
 side_axis=-side*u if side else z
 upper=point(.10)+side_axis*.41*R
 elbow=point(.29)+side_axis*.6*R
 lower=point(.56)
 h.rod(k.leg,point(.08),upper,.08*R)
 h.rod(k.hub,upper,elbow,.061*R)
 h.rod(k.leg,elbow,lower,.072*R)
 h.rod(k.joint,point(.37),upper,.048*R)
 if side:
  for i in (-1,1):
   hose=[point(.21)+z*r*1.06+u*i*r*.48,point(.615)+z*r*1.1+u*i*r*.48,
         point(.77)+z*r*1.56+u*i*r*.72,point(.9)+z*r*1.11+u*i*r*.86,
         b+u*i*pair*.24]
   for p,q in zip(hose,hose[1:]):h.rod(k.rubber,p,q,R*.021,8)

def build(k):
 key=k.key
 fam,nose,wb,track,below=profiles[key]
 rows,R,N,pair,pitch=sizes[fam]
 k.track=track;k.wheelbase=wb
 k.floor=k.doc['min'][1]-below
 cx=k.x0;nose+=k.doc['min'][2];main=nose+wb
 # A ray on a narrow cambered hinge can miss the edge. Interpolate the
 # two adjacent panels, without moving the hinge to the cabin roof.
 def skin(x,z):
  a=[k.height(x+i,z+j)for i,j in [(0,0),(.032,0),(-.032,0),(0,.032),(0,-.032)]]
  return min(h for h in a if h is not None)
 def equip(label,stroke,top,axle,radius,pair,rows=1,pitch=0,side=0,is_main=True):
  h=k.hardware(k,stroke,label)
  truck=h
  if not side and rows>1:
   # The multi-axle body trucks on the 747, A380 and A340-600 have a
   # second joint. Level the beam as its supporting arm rotates forward.
   j=k.stroke(label+' beam',axle,-k.legs[stroke]['ip'][1],0,axle)
   k.legs[j]['parent']=stroke
   truck=k.hardware(k,j,label+' beam')
  suspension(h,k,top,axle,radius,rows,pitch,side,pair,truck)
  x,y,z=axle
  for i in range(rows):
   truck.running_gear(x,y,z+(i-(rows-1)*.5)*pitch,radius,pair,radius*(.66 if is_main else .59),main=is_main)
  h.save()
  if truck is not h:truck.save()
  k.legs[stroke].update(wheels=(2 if pair else 1)*rows,rows=rows)
 def longitudinal(label,x,z,radius,spacing,count,row_pitch,direction,outer=False):
  # Strut covers remain open. The longer doors close once the wheel clears.
  wide=(spacing*.5+.42*radius) if spacing else radius*.55
  front=z-max(radius*1.32,(count-1)*row_pitch*.5+radius*.8)
  rear=z+max(radius*1.32,(count-1)*row_pitch*.5+radius*.8)
  length=max(radius*2.35,min((skin(x+.045,z)-k.floor)*.95,radius*4.55))
  if outer and fam=='dash':
   wide=.398
   length=1.13
  if direction>0:
   a,b,lo,hi=z-length,front,front,rear
  else:
   a,b,lo,hi=rear,z+length,front,rear
  for s,t in ((-1,'left'),(1,'right')):
   hinge=x+s*wide
   if b-a>.2*radius:
    k.panel(label+' '+t+' bay',hinge,x,a,b,s*86,True)
   k.panel(label+' '+t+' strut',hinge,x,lo,hi,s*83)
  surface=skin(x+.045,z)
  depth=radius*(.47 if outer else 1.1)
  k.rim(rectangle(x-wide,x+wide,min(a,lo),max(b,hi)),surface+depth,depth)
  axle=(x,k.floor+radius,z)
  pin=(x,surface+depth*.8,z-.27*radius*direction)
  if outer and fam=='dash':
   pin=(x,surface+.17,z-.65)
   angle=86
  elif label=='Nose':
   # Fold high enough to clear the upswept chin and forward bay edge.
   angle=112 if direction>0 else 103
  else:
   pin=(x,surface+radius*1.14,z-.15*radius)
   angle=101
  stroke=k.stroke(label,pin,angle*direction,0,axle)
  equip(label,stroke,pin,axle,radius,spacing,count,row_pitch,0,label!='Nose')
 # Match the direction of longitudinal retraction to the family.
 retract=-1 if fam in ('atr','dash','crj','bae') else 1
 longitudinal('Nose',cx,nose,N,N*1.27 if fam!='citation' else 0,1,0,retract)
 for s,label in ((-1,'Left main'),(1,'Right main')):
  x=cx+s*track*.5
  if fam=='dash':
   longitudinal(label,x,main,R,pair,1,0,-1,True)
   continue
  pod=fam in ('atr','bae')
  pin_x=cx+s*({'atr':1.45,'bae':1.32}[fam] if pod else track*.5-R*.2)
  # A swept wing passes further aft on its outer side. Stay forward of
  # flap actuators and aft of the engine pylon at the trunnion.
  center=main+{'a346':-.32,'a359':-.62,'a332':-.34,'cs100':-.21,'cs300':-.31,
   'crj700':-.14,'crj900':-.14,'a321':-.19,'citation':-.28,'atr42':-.12}.get(key,0)
  front=center-R*.95;rear=center+R*.92
  outer=pin_x+s*R*.72
  inner=cx+s*({'atr':1.12,'bae':.96,'citation':2.17,'crj':1.24}.get(fam,track*.31))
  if pod:outer=pin_x+s*.16
  surface=skin(pin_x,center)
  pin_y=surface+R*(1.15 if pod else .38)
  # Explicitly bounded pairs let the wing cover move with the strut and
  # the body-side panel close over the deeper part of the bay.
  k.panel(label+' outer',outer,inner,front,rear,s*83)
  k.panels[-1]['ip'][-1]=s*74
  k.rim(rectangle(inner,outer,front,rear),surface+.34*R,.34*R)
  axle=(x,k.floor+R,main)
  if key in wells:
   dz=wells[key]
   hub,depth,angle={'b737':(1.04,1.76,84),'a220':(1.02,2.01,78),'crj':(.685,1.35,77)}[fam]
   if key=='cs300':depth+=.21
   if key.startswith('b3')and 'm' in key:depth+=.11
   stroke,pin=k.exposed(label,s,x,k.floor+R,main,(hub-.5*pair*math.cos(math.radians(angle)),k.floor+depth,main+dz),angle,center)
  else:
   # Secondary trucks on the 747/A380 and the A340 centre gear have
   # independent fore-aft bays. Leave the centre section clear for them.
   if not pod and fam!='citation':
    margin={'a343':1.15,'a346':1.29,'b744':2.68,'b748':2.68,'a380':3.14}.get(key,.12)
    z0=main-(rows-1)*pitch*.5-R*1.09
    z1=main+(rows-1)*pitch*.5+R*1.09
    # Leave a fixed keel between the doors. A full half-span panel can
    # exceed the belly clearance on short-legged conversions.
    room=min(skin(cx+s*margin,z) for z in (z0,main,z1))-k.floor
    start=cx+s*max(margin,abs(inner-cx)-room*.84)
    if abs(start-inner)>.23:
     k.panel(label+' inboard',start,inner,z0,z1,-s*83,True)
     k.rim(rectangle(start,inner,z0,z1),surface+.14,R*.67)
   pin=(pin_x,pin_y,center)
   stroke=k.stroke(label,pin,-s*(108 if pod else 87),s,axle)
  equip(label,stroke,pin,axle,R,pair,rows,pitch,s)
 if key in ('a343','a346'):
  longitudinal('Centre main',cx,main+.38,R,pair,1 if key=='a343' else 2,pitch,1)
 if fam in ('b747','a380'):
  for s,label in ((-1,'Left body'),(1,'Right body')):
   longitudinal(label,cx+s*(2.64 if fam=='a380' else 1.92),main+(3.91 if fam=='a380' else 1.96),
    R,pair,3 if fam=='a380' else 2,pitch,1)
