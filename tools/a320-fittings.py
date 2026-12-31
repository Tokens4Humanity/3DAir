"""Small exterior fittings. These are visual approximations from photos.
See Wikimedia Commons / File:A320-main-landing-gear.jpg and
File:A320neo_Nose_Landing_Gear.jpg. No photo content is embedded.
"""
hydraulic=mat('Flexible brake line',(.014,.019,.022),.07,.52)
coupler=mat('Hydraulic coupler',(.26,.26,.23),.75,.29)
lens=mat('Runway lamp',(.75,.83,.88),.51,.13)
reflector=mat('Reflector',(.41,.44,.47),.9,.095)
warning_stripe=mat('Steering stop',(.36,.015,.008),.19,.4)
def fittings(label,axes,off,nose):
 batches={}
 def tube(path,r,m,steps=12,cap=True):
  vs,fs=batches.setdefault(m,([],[]))
  path=[Vector(pt)+off for pt in path]
  radii=r if isinstance(r,list) else [r]*len(path)
  start=len(vs);normal=None
  for i,(pt,radius) in enumerate(zip(path,radii)):
   tangent=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
   if normal is None:normal=tangent.orthogonal().normalized()
   normal=(normal-normal.dot(tangent)*tangent).normalized()
   perp=tangent.cross(normal)
   root=len(vs)
   for k in range(steps):
    a=k*2*pi/steps
    vs.append(pt+radius*(cos(a)*normal+sin(a)*perp))
   if i:
    for k in range(steps):
     a=root+k;b=root+(k+1)%steps
     fs.append([a-steps,b-steps,b,a])
  if cap:
   fs.append([start+k for k in reversed(range(steps))])
   fs.append([root+k for k in range(steps)])
 def nozzle(origin,axis,segments):
  v=Vector(origin);direction=Vector(axis).normalized()
  for a,b,r1,r2,m in segments:
   tube([v+direction*a,v+direction*b],[r1,r2],m,32)
 for side in [-1,1]:
  if nose:
   # Turnoff lights face to port and starboard, below the torque link collar.
   base=(.29*side,-.125,.875)
   tube([(.17*side,-.157,.88),(.275*side,-.163,.88)],.037,strut)
   nozzle(base,(side*.8,.6,-.19),[(-.052,.008,.056,.073,brake),(.008,.025,.073,.073,strut),(.025,.034,.07,.07,reflector),(.034,.042,.063,.057,lens)])
   bulb_pos=(side*.098,.078,.764)
   tube([(.065*side,-.11,.75),(.098*side,.045,.758)],.033,strut)
   nozzle(bulb_pos,(0,1,-.10),[(-.076,-.023,.047,.085,brake),(-.023,.025,.084,.085,strut),(.025,.039,.084,.084,reflector),(.039,.046,.078,.074,lens)])
   tube([(.071*side,-.117,.724),(.056*side,-.023,.692),(.108*side,.014,.706),(.135*side,.041,.753)],.009,hydraulic)
   tube([(.236*side,-.18,.87),(.21*side,-.244,.97),(.14*side,-.327,1.05),(.121*side,-.322,1.30),(.098*side,-.395,1.57)],.011,hydraulic)
   tube([(.082*side,-.335,1.48),(.137*side,-.242,1.13),(.136*side,-.088,1.056)],.012,coupler)
   tube([(.155*side,-.092,.886),(.20*side,-.095,.886)],.04,coupler,6)
  else:
   # A pair of brake hoses runs down each leg, around the axle to the stacks.
   for i in [0,1]:
    x=(.069+i*.026)*side
    tube([(x,-.06,2.38),(x,-.107,1.968),(x,-.125,1.34),(x,-.13,1.13),(x,-.159,.855),(x,-.126,.645),(x,-.134,.41),(.135*side,-.14,.323),(.216*side,-.146,.212),(.223*side,-.153,.14)],.009,hydraulic,10)
    for z in [.48,1.09,1.63]:
     tube([(x,-.125,z-.021),(x,-.125,z+.021)],.014,coupler,6)
   tube([(.10*side,.013,.32),(.126*side,.076,.25),(.19*side,.157,.216),(.19*side,.155,.13)],.013,hydraulic)
   tube([(.168*side,-.09,.27),(.183*side,-.146,.192)],.021,coupler,8)
 if nose:
  for z,m in [(.56,warning_stripe),(.653,coupler),(.695,strut)]:
   y=-z*.159
   tube([(0,y+.004,z-.021),(0,y-.004,z+.021)],.098,m,24)
 else:
  for z,r in [(.649,.122),(.705,.119),(.975,.145),(1.122,.145),(1.785,.149)]:
   tube([(0,.058,z-.014),(0,.061,z+.014)],r,strut,24)
  for z in [.293,.674]:
   tube([(-.114,.264,z),(.114,.264,z)],.028,coupler)
  # Outer gear shield and its three fastenings.
  sign=-1 if label=='Port' else 1
  vs,fs=batches.setdefault(strut,([],[]))
  idx=len(vs)
  outline=[(-.159,.687),(.224,.712),(.271,1.535),(.174,2.274),(-.147,2.274)]
  for dx in [.194,.218]:
   for y,z in outline:vs.append(Vector((dx*sign,y,z))+off)
  fs+= [[idx+k for k in range(5)],[idx+5+k for k in reversed(range(5))]]
  for n in range(5):
   a=idx+n;b=idx+(n+1)%5;fs.append([b,a,a+5,b+5])
  for z in [.79,1.26,1.79]:
   tube([(.095*sign,.048,z),(.229*sign,.048,z)],.019,coupler,8)
 for m,(vs,fs) in batches.items():
  g=obj(label+' '+m.name+' fittings',vs,fs,m)
  g.data.set_sharp_from_angle(angle=math.radians(42))
  mark(g,label+' fittings',axes,True)
