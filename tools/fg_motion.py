"""Read rotation axes and interpolation curves from FlightGear XML, expressed in glTF coordinates."""
import re,math,xml.etree.ElementTree as ET
def xml_model(file):
 return ET.fromstring(file.read_bytes())
def descriptors(xml,names):
 groups={};controls=[];paths={}
 for a in xml.iter('animation'):
  key=a.findtext('name','').strip()
  tags=[t.text.strip() for t in a.findall('object-name') if t.text]
  if key:groups[key]=tags
 def expand(n,seen):
  if n in names:return [n]
  if n in seen:return []
  return [v for tag in groups.get(n,[]) for v in expand(tag,seen|{n})]
 def numeric(a,key,d=0):
  try:return float(a.findtext(key,str(d)).strip())
  except ValueError:return d
 def vec(a,node,suffix=''):
  return [numeric(a,node+'/'+axis+suffix) for axis in 'yzx']
 for a in xml.iter('animation'):
  tags=[t.text.strip() for t in a.findall('object-name') if t.text]
  targets={v for t in tags for v in expand(t,set())}
  if not targets:continue
  kind=a.findtext('type','').strip()
  prop=a.findtext('property','').strip()
  if kind=='spin' and any(re.search('helice|bol|blade|spinner|turbofan|fan|propeller|prop[1-4LR]|prop\.([LR])|Prop[LR]$|prop-left|prop-right',n,re.I) for n in targets):ctrl='fans'
  elif kind in ['rotate','translate'] and re.search(r'gear.*position-norm|gear.*pos-norm|gear.*gear-down',prop,re.I):ctrl='gear'
  elif kind in ['rotate','translate'] and re.search(r'flap-pos-norm|flight/flaps$',prop):ctrl='flaps'
  else:continue
  if a.find('axis/x1-m') is not None:
   pivot=vec(a,'axis','1-m')
   axis=[b-c for b,c in zip(vec(a,'axis','2-m'),pivot)]
  else:
   pivot=vec(a,'center','-m');axis=vec(a,'axis')
  if math.hypot(*axis)<1e-7:continue
  if ctrl=='fans' and abs(axis[2])<.001:continue
  motion={'c':ctrl,'t':{'rotate':'r','spin':'s','translate':'t'}[kind],'a':axis,'p':pivot,'f':numeric(a,'factor',1),'o':numeric(a,'offset-deg',numeric(a,'offset-m',0))}
  if kind=='spin':motion['d']=1 if motion['f']>=0 else -1
  curve=[k for e in a.findall('interpolation/entry') for k in (numeric(e,'ind'),numeric(e,'dep'))]
  if curve:motion['ip']=curve
  for name in sorted(targets):
   if ctrl=='fans' and any(controls[i]['c']=='fans' for i in paths.get(name,[])):continue
   paths.setdefault(name,[]).append(len(controls))
  controls.append(motion)
 return controls,paths
