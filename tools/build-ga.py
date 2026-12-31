"""Blender 5.2 importer for the light, regional and business aircraft selection."""
from pathlib import Path
import hashlib
base=Path.home()/'Projects/3Dair'
exec((base/'tools/ac_build.py').read_text())
def surface(o,index):
 name,rgb,trans=o['materials'][index]
 if key in ['r22','be35','c310','c150','c750','at75','s76','b06','b190','dhc6','b77l','b77w','b772er','b773'] and re.search(r'windshield|window(?!frame)|glass|windscreen',o['name'],re.I) and not re.search('frame|navlight|lamp',o['name'],re.I):return glass()
 if key=='c310' and re.search('propellerblade',o['name'],re.I):return shadow()
 if key in ['dh8b','dh8c','dh8d','c152','pa24'] and re.search(r'window|windshield|wing.glass',o['name'],re.I) and not re.search(r'frame',o['name'],re.I):return glass()
 if trans>.38 or re.search(r'^(vitre(?!lampes)|window\.|windscreen|verriere|hublot)',o['name'],re.I):return glass()
 if o['texture']:
  tex=folder/record.get('textureAlias',{}).get(o['texture'],o['texture'])
  if key=='r44' and tex.name=='texture.png':tex=base/'.local/ga-textures/r44/texture.png'
  if key=='pa23' and tex.name=='texture.png':tex=base/'.local/ga-textures/pa23/civil.png'
  if tex.suffix.lower() in ('.rgb','.rgba','.sgi'):tex=base/'.local/ga-textures'/key/tex.with_suffix('.png').name
  return material('Exterior '+tex.stem,image=tex)
 if re.search('chrome|inox|alu|titan',name,re.I):return alloy()
 return material('Finish '+name+' '+str(index),tuple(min(1,max(.002,c)) for c in rgb),.38,.11)
selected=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
for record in json.loads((out/'ga-plan.json').read_text()):
 key=record['key'];file=base/record['file'];folder=file.parent
 if selected and key not in selected:continue
 for path,digest in record['source'].items():
  assert hashlib.sha256((base/path).read_bytes()).hexdigest()==digest
 create_scene(key)
 for o in ac.read_ac(file):
  name=o['name']
  if name not in record['include']:continue
  if key=='r22' and name in ('Mblade2','Hinge2','Plink2'):
   obj=add(o,surface,modify=lambda v:(-v[0],-v[1],v[2]))
  elif key=='s76' and re.match('^blade[1-4]',name):
   # The source supplies four identical local blades. Its XML distributes
   # them 90 degrees apart before the shared main spindle turns.
   from mathutils import Matrix
   rot=Matrix.Rotation((int(name[5])-1)*math.pi/2,3,'Z')
   obj=add(o,surface,modify=lambda v:tuple(rot@Vector(v)))
  else:obj=add(o,surface)
  if obj is None:continue
  obj['part']=name
  if name in record['paths']:obj['m']=record['paths'][name]
  if name in record['internal']:obj['internal']=True
 from mathutils import Euler
 for item in record.get('attachments',[]):
  path=base/item['path'];folder=path.parent
  rotation=Euler(tuple(math.radians(v) for v in item['rotate']),'ZYX').to_matrix()
  for o in ac.read_ac(path):
   if o['name'] not in item['include']:continue
   name=o['name']=item['prefix']+o['name']
   obj=add(o,surface,at=item['offset'],modify=lambda v:tuple(rotation@Vector(v)))
   if obj is None:continue
   obj['part']=name
   if name in record['paths']:obj['m']=record['paths'][name]
 assert set(used)==set(record['include']),set(record['include'])-set(used)
 finish(key)
print('3Dair GA finished',flush=True)
