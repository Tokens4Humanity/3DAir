"""Model-specific selection and placement for compound FlightGear exteriors.
All offsets are metres. Blender coordinates are (starboard, forward, up).
The exported motion tracks use (starboard, up, aft).
"""
from pathlib import Path
import math,re,sys,hashlib
import ac3d
base=Path('.local/fgaddon')
policy='https://wiki.flightgear.org/Hangars'
specs={
 '777-200LR':('B77L','Boeing 777-200LR / Freighter','777-200LR.xml',r'cabinlighting|^taxiL-on|^LandingLights$',None),
 '777-200ER':('B772','Boeing 777-200 / ER','777-200ER.xml',r'cabinlighting|^taxiL-on|^LandingLights$',None),
 '777-300ER':('B77W','Boeing 777-300ER','777-300ER.xml',r'cabinlighting|^taxiL-on|^LandingLights$',None),
 'beech35':('BE35','Beechcraft Bonanza V35','beech-v35.xml',r'int$|inner$|intakeplug|noseprojection|propdisk|^doorhandle$',None),
 'c310a':('C310','Cessna 310A','c310a.xml',r'interior|ashtray|Trim(Needle|Wheel)|Panel|Instrument|Overhead|DomeLight|Glareshield|Glovebox|SunVisor|FrictionKnob|seat|pedestal|pocket|Compartment|Vents|CabinDoorHandle|OpenableWindow(Handle|Latch)',None),
 'cessna150':('C150','Cessna 150','c150.xml',r'\.int\b|leather|window.(frame|lock)|\.handle|Propeller\.|eltled|fuellevel|attache|^axis$|bottom',None),
 'CitationX':('C750','Cessna Citation X','Citation-X.xml',r'\.on$|^step$|^Land[12]$|^Bcn[12]$|^Strb|^Taxi$',None),
 'ATR-72-500':('AT75','ATR 72-500','ATR-72-500.xml',r'Int$|^Stair|NoWindows',None),
 'r22':('R22','Robinson R22 Beta II','R22.xml',r'^Fblade|^Tdisc|^flare$',None),
 'r44':('R44','Robinson R44','r44.xml',r'^HDR|^TVcam|^flotteurs',None),
 's76c':('S76','Sikorsky S-76C','s76c.xml',r'fast|^AI\.|^shaded|cargo.hold|\.on$|^Twhite',None),
 'jetranger':('B06','Bell 206 JetRanger','jetranger.xml',r'^HDR|^caches',None),
 'b1900d':('B190','Beechcraft 1900D','B1900D.xml',r'Fastprop|Slowprop|flare|Strobe|^Beacon[12]$|\.glow|^Taxi-light$|^Navlights$',None),
 'dhc-6':('DHC6','De Havilland Twin Otter','DHC6.xml',r'float\.|tiedown|hotspot|interior|prop.disk|bluntnose|strobe|^sphere$',None)
}
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def extensions(descriptors,xml_model):
 results=[]
 for name,(code,label,descriptor,skip,extra) in specs.items():
  from pathlib import Path
  import json
  d=json.loads(Path('.local/ac-index',name+'.json').read_text())
  p=Path(d['path'])
  folder=p.parent
  xml=folder/descriptor
  tree=xml_model(xml)
  names=[n for n,texture,*_ in d['parts'] if not re.search(skip,n,re.I)]
  if name.startswith('777-'):
   names=[n for n,texture,*_ in d['parts'] if texture not in ('light_spot.png','transparent.png') and n in names]
  if code=='C310':
   from xml.etree import ElementTree as E
   guide={}
   list(ac3d.read_ac(p,guide))
   for a in tree.iter('animation'):
    axis=a.find('axis')
    if axis is None:continue
    axisName=axis.findtext('object-name')
    if axisName not in guide:continue
    for i,coords in enumerate(guide[axisName]):
     for axisLetter,val in zip('yzx',coords):E.SubElement(axis,axisLetter+str(i+1)+'-m').text=str(val)
    if a.findtext('property')=='surface-positions/flaps-deg':
     a.find('property').text='surface-positions/flap-pos-norm'
     if a.find('factor') is None:E.SubElement(a,'factor').text='1'
     a.find('factor').text=str(float(a.findtext('factor'))*35)
  override={'UVCheck.png':'Liveries/redstripe.png'} if code=='BE35' else {}
  if code=='S76':
   override={'S76livery4.png':'S76livery.png','S76livery3.png':'S76livery.png'}
  if code in ('B772','B77W','B77L'):
   override={'paint1.png':'Liveries-300ER/white.png'}
  textures={folder/override.get(t,t) for n,t,*_ in d['parts'] if n in names and t}
  sources=[p,xml]+sorted(textures)
  credits=[]
  docs=folder.parent
  for doc in sorted(docs.glob('*-set.xml')):
   sources.append(doc)
   try:
    meta=xml_model(doc)
    for author in meta.findall('.//authors/author/name')+meta.findall('sim/author'):
     if author.text:credits.append(author.text.strip())
   except:pass
  licence='GPL-2.0-or-later'
  scope='Official FlightGear FGAddon hangar terms. No per-directory notice found. Retain the upstream and verify individual rights before redistribution.'
  notice=next((x for x in docs.iterdir() if x.name.upper() in ['LICENSE','COPYING','LICENSE.MD','LICENSE.TXT']),None)
  if notice:
   text=notice.read_text(errors='replace')[:750]
   assert 'GENERAL PUBLIC LICENSE' in text,name
   licence='GPL-3.0' if 'Version 3' in text else 'GPL-2.0'
   sources.append(notice)
   scope='Package '+notice.name
  website=None
  if code=='BE35':
   website='https://github.com/flyingfisch/beech-v35/tree/15090d5e2307217f55d912e448738c1344a52665'
   credits=['flyingfisch, bitwisetech, i4dnf and helijah']
   sources.append(docs/'CREDITS.md')
  for note in ['Read-Me.txt','README.md','AUTHORS']:
   if (docs/note).is_file():sources.append(docs/note)
  parts=[]
  motions,paths=descriptors(tree,set(names))
  def spin(objects,pivot,axis,rate=1):
   idx=len(motions);motions.append({'c':'fans','t':'s','p':pivot,'a':axis,'d':rate})
   for n in objects:paths[n]=[idx]
  def attach(file,prefix,offset=(0,0,0),rotate=(0,0,0),accept=lambda n:True):
   data=list(ac3d.read_ac(file))
   included=[o['name'] for o in data if accept(o['name'])]
   parts.append(dict(path=str(file),prefix=prefix,offset=offset,rotate=rotate,include=included))
   sources.append(file)
   for o in data:
    if o['name'] in included and o['texture']:sources.append(file.parent/o['texture'])
   full=[prefix+n for n in included];names.extend(full)
   return full
  if code=='S76':
   spin([n for n in names if re.match('^blade|Rotorhub',n)],[0,.151,0],[0,1,0])
   spin(['TailHub','TailRotor'],[-.377,.424,8.12],[1,0,0],4)
  if code=='R44':sources.append(Path('.local/ga-textures/r44/texture.png'))
  if code=='R22':
   credits=['Syd Adams and Heiko Schulz (HHS), FlightGear R22']
   scope='GNU GPL v2 or later notice in Models/R22.xml'
   spin([n for n in names if re.match('^Mblade|^Plink|^Hinge|^Shaft|^Hub',n)],[0,0,0],[0,1,0])
   spin(['Tailshaft','Tblades'],[0,-.934,4.396],[-1,0,0],4.8)
  if code in ('B06','R44'):
   axes=[('main',-2,(0,.811,1.068),.26),('tail',90,(-.235,-5.15,.048),.098)]
   if code=='R44':axes=[('main',0,(0,2.218,1.41),.195),('tail',90,(-.247,-3.609,.395),.115)]
   for which,angle,offset,bladeZ in axes:
    rot=folder/'Externals'/(which.title()+'Rotor')
    for s in ['blade',which+'rotor','all-'+which+'rotor']:sources.append(rot/(s+'.xml'))
    main=which=='main'
    tilt=(angle,0,0) if main else (0,-angle,0)
    axis=[0,math.cos(math.radians(angle)),math.sin(math.radians(angle))] if main else [-1,0,0]
    v=[axis[0],-axis[2],axis[1]]
    bladeOrigin=[x+bladeZ*y for x,y in zip(offset,v)]
    hub=attach(rot/(which+'rotor.ac'),which+'.',offset,tilt)
    blades=[]
    for i in [0,1]:
     blades.extend(attach(rot/'blade.ac',which+'.blade'+str(i)+'.',bladeOrigin,(tilt[0],tilt[1],180*i),lambda n:n.startswith(('axe','blade'))))
    spin(hub+blades,[offset[0],offset[2],-offset[1]],axis,1 if main else 5)
  if code=='AT75':
   sources.append(folder/'ATR-72-500-engine.xml')
   for direction,y in [('left',-3.86),('right',3.86)]:
    prop=attach(folder/'ATR-72-500-engine.ac',direction+'.',(y,4.827,-.61),accept=lambda n:n in {'Nacelle','PropBlades6','PropCone','Rear'})
    spin([n for n in prop if 'Prop' in n],[y,-.61,-4.827],[0,0,-1])
  if code=='DHC6':
   sources.append(folder/'wheels.xml')
   attach(folder/'wheels.ac','wheel.',accept=lambda n:bool(re.match('FrtWheel|FrtStrut|LHstrut|RHstrut|Lwheel|Rwheel|frt.d',n)))
  if name.startswith('777-'):
   credits=['Syd Adams, Karla, Justin Smithies, Sidi Liang, Yongfan Li, Valkmjolnir, Lars Van Hattum and the FlightGear 777 contributors in 777/AUTHORS.']
  if code=='C310':credits.append('TheFGFSEagle and contributors to c310-family')
  if code=='B06':credits.append('Emmanuel Baranger and Bell-206-JetRanger contributors')
  if not credits:credits=['FlightGear '+docs.name+' contributors']
  src={str(q):digest(q) for q in sources}
  counts={c:sum(1 for n in names if any(motions[k]['c']==c for k in paths.get(n,[]))) for c in ('fans','gear','flaps')}
  print(name,code,len(names),'parts',*counts.values(),licence)
  results.append(dict(code=code,label=label,key='b772er' if code=='B772' else code.lower(),file=str(p),source=src,credits=list(dict.fromkeys(credits)),include=names,internal=[n for n in names if code=='C310' and re.search(r'(?:Wheel|Brake|Gear(?!Door|Well))',n)],motions=motions,paths=paths,attachments=parts,textureAlias=override,licence=licence,terms=scope,package=docs.name,website=website,policy=policy if not notice else None))
 return results
