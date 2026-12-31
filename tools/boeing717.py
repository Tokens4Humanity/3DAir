"""3Dair 717-200 exterior. Dimensions in metres, nose at station zero.

The airport planning DXF and manual supply dimensions. No meshes from a
previous 717 or MD-80 model are used. Derived using the GPL loft generator
listed in LiveFly.net's E195-E2 source notice.
"""
import math
import numpy as np
from build_reference_jets import Jet,swatch,roundrect,stations
from mathutils import Vector

class Boeing717(Jet):
 def __init__(self,*args):
  super().__init__(*args)
  self.fairing=swatch('Belly coating','edf1f4',.07,.27,.39)
  self.seam=swatch('Static panel line','667178',.21,.41)
  self.lightseal=swatch('Window gasket','353f47',.24,.39)
  self.radome=swatch('Radome joint','a5adb4',.07,.52)
  self.heat=swatch('Nozzle thermal shroud','817f77',.65,.35)
  self.lamp=swatch('Exterior lens','425870',.29,.2,.6)
  self.fanInk=swatch('Spinner marking','edf1f4',.13,.37)

 def ring(self,name,x,y,z,r,material,w=.011,rz=None):
  rz=rz or r
  return self.revolved(name,[(x-w,r,rz,0),(x+w,r,rz,0)],material,(0,y,z),count=96)

 def fuselage(self):
  super().fuselage()
  self.objects[-1].data.materials[0]=self.fairing
  z,r,rz=stations(self.profile,.758)
  self.ring('Radome break',.758,0,z,r+.005,self.radome,.009,rz+.005)
  for sign,side in ((-1,'Port'),(1,'Starboard')):
   self.pane(side+' static port',roundrect(2.954,2.573,.104,.179,.023),sign,self.steel,.009)
   for i,x in enumerate((2.942,2.968)):
    self.pane(side+' pressure port '+str(i),roundrect(x,2.586,.012,.014,.005),sign,self.duct,.016)
  self.revolved('APU exhaust surround',[(34.305,.258,.398,3.588),(34.342,.244,.382,3.588),
   (34.344,.167,.214,3.588),(34.276,.161,.212,3.588)],self.heat,count=84)
  self.revolved('APU exhaust recess',[(34.281,.165,.211,3.588),(34.28,.001,.001,3.588)],self.bay,count=68)

 def side(self,x,z,sign,stand=.008):
  if x>2.42 or z<3.484:return super().side(x,z,sign,stand)
  centre,r,rz=stations(self.profile,x)
  # Project forward glass nearly to the crown, with a centre post gap.
  k=min(.99905,(z-centre)/rz)
  return x,sign*(r+stand)*math.sqrt(1-k*k),centre+(rz+stand)*k
 def forward_window(self,label,width,z,centre,material,stand,slant=0):
  # Follow the crown of the nose by solving the elliptical skin at the
  # specified front-view ordinate rather than splitting at the centreline.
  rows,cols=12,18
  vertices=[];faces=[]
  for i in range(rows+1):
   t=i/rows
   radius=min(.052,min(t,1-t)*.35)
   bevel=.052-math.sqrt(max(0,.052**2-(.052-radius)**2))
   for j in range(cols+1):
    y=centre+(width-2*bevel)*(j/cols-.5)+slant*t
    height=z+t*(.345 if material==self.glass else .376)
    a,b=1.6,4.2
    for _ in range(17):
     x=(a+b)/2
     cz,ry,rz=stations(self.profile,x)
     if cz+rz*math.sqrt(max(.0,1-(y/ry)**2))<height:a=x
     else:b=x
    vertices.append((x-stand,y,height+stand*.4))
    if i and j:
     k=i*(cols+1)+j
     faces.append((k,k-1,k-cols-2,k-cols-1))
  obj=self.mesh(label,vertices,faces,material,reverse=True)
  return obj
 def glazing(self):
  self.forward_window('Centre windscreen seal',.47,3.523,0,self.lightseal,.027)
  self.forward_window('Centre windscreen',.432,3.539,0,self.glass,.041)
  for sign,side in ((-1,'Port'),(1,'Starboard')):
   self.forward_window(side+' front windscreen seal',.493,3.523,sign*.511,self.lightseal,.027,-.085*sign)
   self.forward_window(side+' front windscreen',.45,3.539,sign*.511,self.glass,.041,-.085*sign)
   for i,corners in enumerate(self.config['cockpit'][1:]):
    outline=[tuple(p) for p in corners]
    centre=np.mean(outline,axis=0)
    seam=[tuple(centre+1.069*(Vector(point)-Vector(centre))) for point in outline]
    self.pane(side+' flight deck gasket '+str(i),seam,sign,self.lightseal,.016)
    self.pane(side+' windshield '+str(i),outline,sign,self.glass,.029)
   self.pane(side+' eyebrow glass',[(2.82,3.973),(3.069,3.973),(3.163,4.21),(3.013,4.207),(2.82,4.037)],sign,self.glass,.019)
   positions=[6.35+i*.478 for i in range(23)]+[17.39,17.90,18.42]+[18.93+i*.479 for i in range(11)]
   for i,x in enumerate(positions):
    label=side+' cabin window '+str(i+1)
    self.pane(label+' bezel',roundrect(x,3.484,.265,.36,.078,5),sign,self.steel,.008)
    self.pane(label+' seal',roundrect(x,3.484,.243,.338,.075,5),sign,self.lightseal,.013)
    self.pane(label,roundrect(x,3.484,.227,.321,.071,6),sign,self.cabin,.021)
   for i,(x,z,w,h) in enumerate(self.config['doors'][0 if sign<0 else 1]):
    label=side+' hatch '+str(i+1)
    for k,j,material in ((0,.016,self.seal),(.045,.009,self.steel)):
     self.outline(label+' border '+str(k),roundrect(x,z,w-k,h-k,w*.145,10),sign,material,j)
    if i==0:
     self.pane(label+' viewing port',roundrect(x+.175,z+.142,.112,.128,.05),sign,self.glass,.024)
     self.pane(label+' hand recess',roundrect(x-.045,z-.079,.201,.057,.024),sign,self.seal,.021)
     self.pane(label+' handle',roundrect(x-.031,z-.08,.155,.029,.012),sign,self.steel,.025)
     for j in range(4):
      self.pane(label+' hinge '+str(j),roundrect(x-.433,z-.507+j*.334,.059,.089,.009),sign,self.steel,.018)
     self.outline(label+' air stair',roundrect(4.332,2.224,.936,.268,.062),sign,self.seal,.017)
    else:
     self.pane(label+' handle',roundrect(x,z+.33,.185,.063,.021),sign,self.seal,.025)
   if sign>0:
    for x,w in [(10.29,1.39),(24.83,1.13)]:
     self.outline(side+' luggage hatch '+str(x),roundrect(x,1.737,w,.847,.087),sign,self.seal,.012)

 def wheel(self,name,x,y,r,w):
  # Outside profile of the tires and separation of their centres in the
  # front view. Keep the centreline track and wheelbase from the manual.
  side=1 if name.endswith(' 2') else -1
  offset,width=(.326,.353) if r>.4 else (.156,.181)
  y+=side*(offset-.34*r)
  return super().wheel(name,x,y,r,width)

 def gear(self):
  result=super().gear()
  for side,sign in (('Port',-1),('Starboard',1)):
   # The two main tires have a wider track than the generator defaults.
   axle=next(o for o in self.objects if o.name==side+' main axle')
   for v in axle.data.vertices:
    v.co.y=sign*2.4384+(v.co.y-sign*2.4384)*1.77
  return result

 def wing_point(self,rows,span,chord,sign,skin=0):
  x,y,z=super().wing_point(rows,span,chord,sign,skin)
  if rows is self.config['wing']:
   scale=max(0,1-(span-1.6)/12.6)
   z+=scale*(.245-.68*chord-.092*math.sin(math.pi*chord))
  return x,y,z

 def pylon(self,name,engine,sign):
  rows=[(.631,24.623,31.237,2.964,.186),(1.171,24.681,30.838,2.981,.175),
   (1.676,24.871,30.255,3.012,.143),(2.149,24.986,29.683,3.062,.121),
   (2.483,25.102,29.317,3.091,.102)]
  return self.wing_panel(name,rows,rows[0][0],rows[-1][0],0,1,sign,self.white)

 def wings(self):
  super().wings()
  rows=self.config['wing']
  for s,side in ((-1,'Port'),(1,'Starboard')):
   # Slat joints, walkway limits and service panels.
   for i,span in enumerate((2.64,4.76,6.99,9.12,11.31,13.43)):
    pts=[self.wing_point(rows,span,c,s,1) for c in (.013,.043,.08,.137,.198)]
    pts=[(x,y,z+.004) for x,y,z in pts]
    for j in range(len(pts)-1):self.cyl(f'{side} slat joint {i}.{j}',pts[j],pts[j+1],.005,self.seal,6)
   for i,(a,b,c) in enumerate(((1.928,10.05,.22),(1.942,8.92,.557),(3.8,13.82,.12))):
    pts=[self.wing_point(rows,q,c,s,1) for q in np.linspace(a,b,24)]
    verts=[(x+off,y,z+.004) for x,y,z in pts for off in (-.009,.009)]
    self.mesh(side+' walkway '+str(i),verts,[(j,j+1,j+3,j+2) for j in range(0,len(verts)-2,2)],self.seam,reverse=s<0)
   for i,span in enumerate((2.07,2.31)):
    x,y,z=self.wing_point(rows,span,.012,s,1)
    self.revolved(side+' root lamp '+str(i),[(x-.13,.014,.014,z-.04),(x-.06,.089,.072,z-.04),(x+.09,.112,.085,z-.04)],self.lamp,(0,y,0),count=32)

 def tail(self):
  super().tail()
  for obj in self.objects:
   if obj.name=='Belly beacon lens':obj.location.z+=.196
  for light in self.lights:
   if light['name']=='Belly beacon':light['position'][1]+=.196
  self.revolved('Horizontal stabilizer fairing',[(32.621,.016,.02,8.001),(32.962,.226,.202,8.014),
   (33.447,.263,.274,8.063),(34.625,.242,.239,8.055),(35.892,.189,.184,8.024),
   (36.984,.104,.103,7.914),(37.573,.008,.01,7.85)],self.white,count=60)
  for s,side in ((-1,'Port'),(1,'Starboard')):
   for x,z in [(32.401,5.562),(33.543,7.014),(34.606,8.196)]:
    lead,trail,w=stations(self.config['fin'],z)
    hinge=lead+.703*(trail-lead)
    y=s*(w*.911+.008)
    self.cyl(side+' rudder hinge '+str(x),(hinge-.122,y,z),(hinge+.12,y,z+.012),.029,self.seam,12)

 def engine(self,sign,side):
  x,y,z,L,r=self.config['engine'];y*=sign
  self.pylon(side+' pylon',self.config['engine'],sign)
  def shell(label,profile,coat,n=96):
   return self.revolved(side+' BR715 '+label,[(x+a,b,b,depth) for a,b,depth in profile],coat,(0,y,z),count=n)
  shell('polished intake',[(.104,.766,.082),(.053,.774,.082),(.021,.791,.081),(.004,.826,.079),(.012,.868,.079),(.044,.887,.082),(.139,.912,.081),(.259,.931,.077)],self.edge)
  shell('inlet seal',[(.26,.934,.077),(.276,.934,.077)],self.seal)
  shell('inlet sound lining',[(.828,.749,.062),(.582,.75,.066),(.297,.755,.073),(.101,.766,.082)],self.liner)
  shell('fan shroud',[(1.055,.006,.062),(1.021,.739,.062),(.816,.75,.062)],self.bay)
  # BR715 fan OD per Rolls-Royce. Blade profile and sweep are representative.
  fanx=x+.743
  fan=self.fan(side,fanx,y,z+.062,.7366)
  cone=shell('spinner',[(.316,.012,.062),(.329,.046,.062),(.409,.091,.062),(.464,.124,.062),(.684,.226,.062),(.826,.237,.062)],self.duct)
  spiral=[]
  for t in np.linspace(.08,1,55):
   theta=t*math.tau*1.13
   for u in (-.09,.09):
    ratio=.038+.194*t
    spiral.append((x+.313+.394*t,y+ratio*math.cos(theta+u),z+.062+ratio*math.sin(theta+u)))
  mark=self.mesh(side+' spinner spiral',spiral,[(j,j+1,j+3,j+2) for j in range(0,len(spiral)-2,2)],self.fanInk)
  self.motion('fans','spin',[fan,cone,mark],(1,0,0),(fanx,y,z+.062),spin=1)
  shell('fan cowl',[(.275,.934,.077),(.6,.946,.061),(1.22,.961,.037),(1.88,.973,.004),(2.485,.975,-.008),(2.924,.961,-.006)],self.nacelle)
  shell('joint',[(2.92,.963,-.006),(2.944,.962,-.006)],self.seal)
  sleeve=shell('reverser sleeve',[(2.94,.96,-.006),(3.29,.935,-.003),(3.647,.906,0),(4.06,.852,.005),(4.28,.827,.012)],self.nacelle)
  self.motion('reversers','translate',[sleeve],(1,0,0),(x+2.94,y,z),.51)
  shell('nozzle seam',[(4.278,.828,.012),(4.321,.822,.013)],self.seam)
  shell('exhaust shroud',[(4.318,.82,.013),(4.626,.77,.021),(5.09,.719,.023),(5.543,.615,.024),(5.834,.54,.028),(5.902,.507,.028),(5.902,.486,.028),(5.663,.461,.024)],self.heat)
  shell('turbine duct',[(5.668,.463,.024),(5.031,.423,.026),(5.01,.003,.026)],self.bay)
  shell('exhaust cone',[(5.01,.23,.022),(5.4,.175,.023),(5.85,.008,.026)],self.hot)
  for i in range(4):
   a=math.pi*(1.243+.116*i);c=y+.969*math.cos(a);d=z+.969*math.sin(a)
   self.cyl(f'{side} cowl fitting {i}',(x+1.942,c,d),(x+2.079,c,d),.023,self.steel,10)
