"""Generate neutral, exterior-only business airframes with measured station lofts.

Local study using the two published source files listed under the LiveFly.net
E195-E2 source notice. No other completed aircraft or X-Plane packs are used.
"""
from pathlib import Path
import bpy,sys,hashlib,json,shutil,tempfile,zipfile
if not bpy.app.background or bpy.app.version[:2]!=(5,2):
 raise RuntimeError('Use the isolated worker from the Blender MCP')
root=Path.home()/'Projects/3Dair'
# Profile meshes use the original loft generator. The airliner build has
# a separate copy with a local E195-E2 pylon fix.
selected=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
check=bool(selected and selected[0]=='--verify')
if check:selected=selected[1:]
scratch=tempfile.TemporaryDirectory(prefix='3dair-profiles-')
work=Path(scratch.name)
out=(work/'verify' if check else root/'.local/profiles')
out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(root/'.local/livesfo/index-2026-12-25.zip') as archive:
 def load_original(path,expected):
  blob=archive.read('library/sfo-aircraft-library/'+path)
  if hashlib.sha256(blob).hexdigest()!=expected:raise ValueError('Source mismatch '+path)
  return blob
 for name,expected in [('build_reference_jets.py','96426704861867eb049d46bd43df33c95c6d10378c614ed15e1105006ef8b4bc'),
                       ('fleet_geometry_details.py','376905f629a48eeb56b1940a38359336b9af337aa0706ff16949e6f9c088e9c5')]:
  (work/name).write_bytes(load_original('scripts/'+name,expected))
 data=json.loads(load_original('assets/airliners/reference-jet-profiles.json','8a58af674750ddd5c0c3a0774d5a050fd704a573a4eed7762144b5dfd58e3950'))
sys.path.insert(0,str(work))
from build_reference_jets import Jet,swatch
sys.path.insert(0,str(root/'tools'))
from boeing717 import Boeing717
for spec in sorted((root/'assets/profiles').glob('*.json')):data[spec.stem]=json.loads(spec.read_text())
if not set(selected).issubset(data.keys()-{'e295'}):raise ValueError('Unknown profile key')
for key,config in data.items():
 if selected and key not in selected:continue
 if key=='e295':continue
 bpy.ops.wm.read_factory_settings(use_empty=True)
 livery={'id':'base','name':'Factory finish','paint':{'base':'edf1f4','winglet':'edf1f4','fin':'edf1f4','finBands':[]}}
 jet=(Boeing717 if key=='b712' else Jet)(out,key,config,livery)
 jet.nacelle=swatch('Nacelle paint','edf1f4',.06,.24,.47)
 jet.export()
 if check:
  for name in ['exports/base.glb','exports/base.rig.json','lights.json']:
   file=Path(key)/name
   if (out/file).read_bytes()!=(root/'.local/profiles'/file).read_bytes():raise ValueError('Rebuild mismatch '+str(file))
  print('Verified exterior, motion and lights',key,flush=True)
 else:shutil.copyfile(out/key/'base.blend',root/'assets/source'/(key.upper()+'-exterior.blend'))
scratch.cleanup()
print('3Dair profiles finished',flush=True)
