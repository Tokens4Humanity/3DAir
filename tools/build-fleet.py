from pathlib import Path
base=Path.home()/'Projects/3Dair'
exec((base/'tools/ac_build.py').read_text())
def neo(series):
 key={'319':'a19n','320':'a20n','321':'a21n'}[series]
 create_scene(key)
 root=base/'.local/fg-A320neo/Models'
 cfg=ET.parse(root/('A'+series+'neo.xml'))
 offsets={Path(m.findtext('path')).name:(float(m.findtext('offsets/y-m',0)),-float(m.findtext('offsets/x-m',0)),float(m.findtext('offsets/z-m',0))) for m in cfg.findall('model') if m.findtext('path')}
 blank=root/'Liveries'/('A'+series+'neo-'+('Blank' if series=='320' else 'blank')+'.png')
 if not blank.exists():blank=root/'Fuselages/res'/('A'+series+'neo.png')
 paint=material('Surface',image=blank,paint=True)
 def coat(o,i):
  n=o['name'].lower()
  if 'windsheild' in n or 'window' in n or o['materials'][i][2]>.25:return glass()
  if n.startswith('gear'):return basic()
  if n=='cylinder':return alloy()
  return paint if o['texture'] else basic()
 for o in ac.read_ac(root/'Fuselages/res'/('a'+series+'neo.fuselage.ac')):
  if o['name'].endswith('Int') or o['name'] in ['GearNWell','CockpitFrame']:continue
  add(o,coat)
 for part in ['a320.vstab','a320.hstab','a320.wings','a320neo.winglets']:
  p=root/('Wings' if 'wing' in part else 'Fuselages')/'res'/(part+'.ac')
  offset=offsets.get(part+'.xml',ac.ZERO)
  for o in ac.read_ac(p):
   if o['name']=='Rudder_0':continue
   if part=='a320.wings':
    if o['name']=='Wingtips':continue
    wing=material('Wing',image=p.parent/o['texture']) if o['texture'] else basic()
    add(o,lambda a,b:wing,offset)
   elif part=='a320neo.winglets':
    # Set the sharklet outer points to the 35.8 m span without moving the root.
    def shark(v):
     x,y,z=v
     return (x+math.copysign(.29*max(0,(abs(x)-16.3)/1.31),x),y,z)
    add(o,coat,offset,shark)
   else:add(o,coat,offset)
 engines=ET.parse(root/'Wings/a320.wings.xml').findall('model')
 for engine in engines:
  if 'Engine.LeapX' not in (engine.findtext('name') or ''):continue
  side='left' if 'Left' in engine.findtext('name') else 'right'
  a=math.radians(float(engine.findtext('offsets/heading-deg')))
  b=math.radians(float(engine.findtext('offsets/pitch-deg')))
  offset=ac.add(offsets['a320.wings.xml'],(float(engine.findtext('offsets/y-m')),-float(engine.findtext('offsets/x-m')),float(engine.findtext('offsets/z-m'))))
  def angle(v):
   x,y,z=v;y,z=y*math.cos(b)-z*math.sin(b),y*math.sin(b)+z*math.cos(b)
   return x*math.cos(a)+y*math.sin(a),y*math.cos(a)-x*math.sin(a),z
  for name in ['a320.nacelle.cfmleapx','cfmleapx','a320.pylon.cfmleapx.'+side]:
   for o in ac.read_ac(root/'Engines/res'/(name+'.ac')):
    if name=='cfmleapx' and o['name']=='cylinder':continue
    def engine_mat(o,i):
     n=o['name']
     if n=='Pylon':return basic()
     if n=='fan':return material('Fan',(.16,.18,.2),.34,.69)
     if n=='cone' or i==0:return dark()
     if n=='cylinder':return alloy()
     if n in ['Nacelle','Reverser']:return material('Engine',(.81,.85,.9),.29,.17,channel='cowl')
     return shadow()
    add(o,engine_mat,offset,angle,rotor=o['name']=='fan')
 finish(key,{'319':33.84,'320':37.57,'321':44.51}[series],35.8)
def ejet(series):
 key='e'+series;create_scene(key)
 root=base/'.local/fg-E-jet-family/Models'
 def coat(o,i):
  n=o['name'];t=o['texture']
  if o['materials'][i][2]>.4:return glass()
  if n.startswith('fan.'):return material('Fan',(.13,.15,.17),.37,.79)
  if n.startswith('exhaust'):return alloy()
  if t.startswith('blank'):return material('Surface',image=root/('blank'+series+'.png'),paint=True)
  if t=='ERJ-wing.png':return material('Wing',image=root/t)
  if n=='beacon':return material('Beacon',(.95,.008,.001),.2,.23)
  if n=='cylinder' and i==0:return dark()
  return basic()
 for o in ac.read_ac(root/('erj'+series+'.ac')):
  n=o['name']
  if n.endswith('.in') or n.startswith(('gear.','tire.')) or n=='box' and len(o['faces'])<42:continue
  add(o,coat,rotor=n.startswith('fan.'))
 finish(key,31.68 if series=='175' else 38.65,26 if series=='175' else 28.72)
def cessna():
 key='c172';create_scene(key)
 root=base/'.local/fg-c172p/Models'
 def coat(o,i):
  n=o['name'].lower();t=o['texture']
  if n.startswith('glas') or n.endswith('window') or 'lightcover' in n:return glass()
  if n=='propeller':return material('Propeller',(.024,.024,.021),.46,.22)
  if t in ['fuselage.png','tail.png','wing.png','prop.png','lights.png']:return material(t,image=root/t)
  if 'wheel' in n or 'hole' in n:return dark()
  if 'exhaust' in n:return alloy()
  return basic()
 for o in ac.read_ac(root/'c172-common.ac'):
  n=o['name'].lower()
  if n in ['landinglight','taxilight','wing_1c'] or o['texture'] in ['lights.png','interior.png']:continue
  if any(word in n for word in ['hotspot','carpet','glovebox','panel','seat','blocker','cowlplug','interior','tiedown','courtesy','beaconoff','propeller.fast','fuelcompartment','oilcompartment']):continue
  add(o,coat,rotor=n=='propeller')
 finish(key)
def maxjet(num):
 key={7:'b37m',8:'b38m',9:'b39m',10:'b3xm'}[num];create_scene(key)
 root=base/'.local/fg-737-MAX/Models'
 def coat(o,i):
  n=o['name'];t=o['texture']
  if n=='windshield':return glass()
  if n.endswith('.interior'):return dark()
  if n.endswith('fan'):return material('Fan',(.19,.2,.22),.52,.62)
  if 'chrome' in n or 'exhaust' in n or 'pitot' in n:return alloy()
  if t.startswith('737-'):return material('Surface',image=root/t,paint=True)
  if t=='CFM-LEAP.png':return material('Engine',image=root/t,channel='engine')
  if n=='beacon':return material('Beacon',(.92,.03,.01),.2,.26)
  if 'black' in t or 'grey' in t or 'opening' in n or t=='tire.png':return shadow()
  if t and (root/t).exists():return material(t,image=root/t)
  return basic()
 for o in ac.read_ac(root/('737-'+str(num)+'.ac')):
  n=o['name']
  if n.startswith(('mlg.','interior.','overlay.','cargo.')) or n.startswith('nlg.') and not n.startswith('nlg.door'):continue
  if n.endswith('I') and n.startswith(('cdoor.','door.','hinge.')):continue
  if '.interior' in n:o['name']=n.replace('.interior','.intake');add(o,lambda a,b:dark());continue
  add(o,coat,rotor=n.endswith('.fan'))
 finish(key,{7:35.6,8:39.5,9:42.1,10:43.8}[num],35.9,True)
def make(keys):
 for key in keys:
  if key=='c172':cessna()
  if key.startswith('e'):ejet(key[1:])
  if key.startswith('a'):neo({'a19n':'319','a20n':'320','a21n':'321'}[key])
  if key.startswith('b'):maxjet({'b37m':7,'b38m':8,'b39m':9,'b3xm':10}[key])
manifest=out/'fleet-queue.json'
make(json.loads(manifest.read_text()) if manifest.exists() else ['a19n','a20n','a21n','b37m','b38m','b39m','b3xm','e175','e195','c172'])
