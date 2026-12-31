"""Read common FlightGear properties as data, and translate their axes to glTF.
All scripts and instruments in the aircraft packages remain outside the viewer.
"""
import json,re,math,sys,hashlib
from pathlib import Path
import xml.etree.ElementTree as ET
root=Path('.local')
from fg_motion import xml_model,descriptors
# ICAO code, description, retractable undercarriage, optional exclusions.
specs={
 'DH8B':('DH8B','De Havilland Dash 8-200',True,r'^(?:stairs|fuselage\.int|wing\.int)$'),
 'DH8C':('DH8C','De Havilland Dash 8-300',True,r'^(?:stairs|fuselage\.int|wing\.int)$'),
 'DH8D':('DH8D','De Havilland Dash 8-400',True,r'^(?:stairs|fuselage\.int|wing\.int)$'),
 'c152':('C152','Cessna 152',False),
 'pa24-250':('PA24','Piper PA-24 Comanche',True),
 'erj145':('E145','Embraer ERJ 145',True),
 'phenom':('E50P','Embraer Phenom 100',True),
 'pc12':('PC12','Pilatus PC-12',True),
 'pc24':('PC24','Pilatus PC-24',True),
 'da40':('DA40','Diamond DA40',False),
 'da42':('DA42','Diamond DA42',True),
 'c421':('C421','Cessna 421 Golden Eagle',True),
 'm20':('M20T','Mooney M20M',True),
 'tbm930':('TBM9','Daher TBM 930',True),
 'pa32':('P32R','Piper Saratoga',True),
 'caravan':('C208','Cessna 208 Caravan',False,'float|flott|^ailerons$|^gouvernail|^attaches$|^roueA?F[DG]$|^rame$|^trousF$|^axeF[DG]$'),
 'cessna210':('C210','Cessna 210',True),
 'kingair':('BE20','Beechcraft Super King Air',True),
 'cessna180':('C180','Cessna 180 Skywagon',False,r'^axes$|flotteur|rouebush'),
 'cessna195':('C195','Cessna 195 Businessliner',False,r'^axes$|flotteur|gouvernail|^ailerons$|^attaches$'),
 'aa1':('AA1','Grumman American AA-1',False),
 'pa23':('PA23','Piper PA-23 Apache',True,r'float|flott|^axeF|^roueF|^roueAF|^trousF|gouvernail'),
 'p2002':('SIRA','Tecnam P2002 Sierra',False),
 'p2006t':('P06T','Tecnam P2006T',True,r'flir|seaspray|satcom|turret'),
 'p2010':('TWEN','Tecnam P2010',False),
 'p92':('ECHO','Tecnam P92 Echo',False,r'flotteurs|^structures|damper|strut|^roue[AF].|^axeF'),
 'model18':('BE18','Beechcraft Model 18',True,r'flott|echelle|barres|ajout|gouvernail'),
 'pa18':('PA18','Piper Super Cub',False),
 'falcon50':('FA50','Dassault Falcon 50',True),
 'bae125':('H25B','BAe 125',True),
 'pa28':('P28A','Piper PA-28',False),
 'sr22':('SR22','Cirrus SR22',False),
 'c182s':('C182','Cessna 182 Skylane',False,r'\.cs|hotspot|TieDown|^Plane|^chrome_spinner$|^TrenDEL_|Prop$|^Blade[1-3]\.001$|^WheelFairing|^Windscreen\.|^Window\.[LR]\.001|^(ExtLight|navlight|navlighttransp|navlightgreen|navlightred|strobe|taxilight|landinglight|winterkit)$'),
}
def build(name,spec):
 code,label,retract,*extra=spec
 data=json.loads((root/'ac-index'/(name+'.json')).read_text())
 p=Path(data['path'])
 license_file=next((x for x in p.parent.parent.iterdir() if x.name.upper() in ['LICENSE','COPYING','LICENSE.TXT']),None)
 if name=='pa24-250':license_file=p.parent/'pa24-250-base-model.xml'
 if not license_file or 'GNU GENERAL PUBLIC LICENSE' not in license_file.read_text(errors='replace')[:600].upper():
  raise ValueError('Check licensing '+name)
 xml=p.with_suffix('.xml')
 if name=='pa24-250':xml=license_file
 parts=data['parts']
 include=[];required=set()
 for n,t,parent,nfaces,*other in parts:
  if name=='c152' and not re.fullmatch(r'antenna(VHF|VOR)|BeaconLight|cone_slow|Elevator(Trim)?|Fairing[LNR]|Fuselage(_lower)?|HTail|[lr]_fuel_cap|[LR]Door-(ext(-handle(-m)?)?|window)|(Left|Right)(_Strut|_Wheel|Aileron|NavLight)|[LR]Flap|[LR][LU]_wingfix_cover|[LR]strut_cover|[LR]window|Nose_Wheel(_Strut)?|PitotTube|propeller_slow|RearWindows|Rudder|[LU][op][wp]er_damper|VTail|WindShield(\.00[124])?|[LR]Wing|wingfix',n):continue
  if name=='pa24-250' and not re.fullmatch(r'NoseWellSides|NoseWheelDoor|exhaust|VHF-antena|AntenaTx[12]|AntiServoTab|Rudder|vertical-stab|Stabilator|ldg(LightBox|Bulb|LightLense)-[RL]|pito|Spinner|Propeller|air-filter-intake|fuselage|tail-cone|RearNavLightsOff|(Left|Right)NavLight|Beacon|(Left|Rignt)WindowFrames|CabinDoorExtLatch|DoorExt|door-window|front-window|Windshield|rear-windows|BaggageDoor|BaggageLock|Nose(Axle|Fork|Wheel|Cylinder)|sczors-.*|(Left|Right)(MainAxle|GearDoor|Cylinder|Fork|Brake(Line)?|Wheel|Aileron|Flap)|well-cylinder|wing',n):continue
  if re.search('hotspot|interior|tiedown|cabin|instrument|cockpit|pilot',parent,re.I):continue
  if re.search('propblur|propdisc|^HDR|^vitreporteG\\.001$|^seat|^passenger|^interior|^panel|^cockpit|^perso|^pilot|^shadow|^prop_disk|^prop_blur|^instrument|^hublots_hdr',n,re.I):continue
  if extra and re.search(extra[0],n,re.I):continue
  include.append(n)
  if t:required.add(t)
 for texture in required:
  if not (p.parent/texture).is_file():raise FileNotFoundError(texture)
 motions,paths=descriptors(xml_model(xml),set(include))
 internal=[]
 if retract:
  internal=[n for n in include if re.search('^(?:roue|axe|verin|articule|contreaxe|deflecteur)',n,re.I)]
 if name=='c182s':paths['Spinner']=paths['Blade1']
 counts={c:sum(1 for n in include if any(motions[k]['c']==c for k in paths.get(n,[]))) for c in ('fans','gear','flaps')}
 names=[]
 for metaxml in sorted(p.parent.parent.glob('*-set.xml')):
  try:
   meta=xml_model(metaxml)
   names+=[e.text.strip() for e in meta.findall('.//authors/author/name') if e.text and e.text.strip()]
   if meta.findtext('sim/author'):names.append(meta.findtext('sim/author'))
  except ET.ParseError:continue
 if name.startswith('DH8'):names=['MaverickAlex, Florian K, Bea Wolf, Joshua Davidson and DHC-8 contributors, including Sven Seipp, Jonathan Redpath, rjrm and Andreas Spiekermann. See DHC-8/README.md.']
 if name=='c152':names=['Adrián Fernández, Gilberto Agostinho and the contributors in c152/README.md']
 if name=='pa24-250':names=['Dave Perry and FlightGear contributors, from the 1962 Comanche 250 model. GPL-2.0-or-later notice in the aircraft and exterior model descriptors.']
 if name=='c182s':names=['HHS81 and the FlightGear Cessna 182S contributors, listed in c182s/README.md']
 if name in ['sr22','pa28','aa1','p92','p2002','p2006t','p2010','cessna180','cessna195','pa23','model18'] and not names:names=['Emmanuel Baranger and FlightGear contributors']
 files=[p,xml,license_file]+[p.parent/t for t in sorted(required)]
 alias={}
 if name=='p2006t':
  alias={'texture.png':'Liveries/2048x2048/Full_White.png'}
  files.extend(p.parent/f for f in [alias['texture.png'],'Liveries/Readme.txt','Liveries/Full_White.xml'])
  names.append('Paolo Amoroso, Full White paint kit, 2023')
 if name=='pa23':files.append(root/'ga-textures/pa23/civil.png')
 src={str(q):hashlib.sha256(q.read_bytes()).hexdigest() for q in files}
 print(name,code,len(include),'parts',*counts.values(),len(internal),','.join(n for n in include if n.lower().startswith('helice') and n not in paths))
 return dict(code=code,label=label,key=code.lower(),file=str(p),textureAlias=alias,credits=list(dict.fromkeys(names)),source=src,include=include,internal=internal,motions=motions,paths=paths)
if __name__=='__main__':
 plan=[]
 for name,spec in specs.items():
  plan.append(build(name,spec))
 import runpy
 plan+=runpy.run_path('tools/ga-extensions.py')['extensions'](descriptors,xml_model)
 (root/'inspect/ga-plan.json').write_text(json.dumps(plan,indent=2))
