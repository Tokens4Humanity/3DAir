"""Use the finished, published airline UV atlases in the GPL source archive.
Adapted build execution for 3Dair. Original scripts and source are preserved in
the pinned distribution archive and the patch logic below is reproducible.
"""
import json,zipfile,hashlib,shutil
from pathlib import Path
root=Path('.local/livesfo')
lib='library/sfo-aircraft-library/'
base=lib+'assets/airliners/'
with zipfile.ZipFile(root/'index-2026-12-25.zip') as archive:
 manifest=json.loads(archive.read('MANIFEST.json'))['entries']
 for entry in manifest:
  name=entry['path']
  b=archive.read(name)
  assert hashlib.sha256(b).hexdigest()==entry['sha256'],name
  if name.startswith(base) and '/generated/' in name:
   path=root/name;path.parent.mkdir(exist_ok=True,parents=True);path.write_bytes(b)
 print('Verified',len(manifest),'published manifest entries')
 def get(name):
  return archive.read(lib+'scripts/'+name).decode()
 def save(name,code):
  (root/lib/'scripts'/name).write_text('# 3Dair 2026-12-26. Assemble from published generated maps. GPL v2.\n'+code)
 s=get('fleet_authored_paint.py')
 s=s[:s.index('  temp=original.copy()')]+s[s.index("  path=out/('authored-color-"):]
 s=s.replace('write_png(path,color);','')
 save('fleet_authored_paint.py',s)
 s=get('fleet_paint_projection.py')
 s=s[:s.index(' with bpy.data.libraries.load(str(base/config')]+""" source_counts={}
"""+s[s.index(" out=base/key/'generated'/liv['id'];out.mkdir(parents=True,exist_ok=True);results=[]"):]
 s=s[:s.index('  temp=original_image.copy()')]+s[s.index("  suffix='' if len(groups)"):]
 s=s.replace('write_png(path,color);','').replace('write_png(mask_path,mask);','')
 s=s[:s.index(' for ob in donors:bpy.data.objects.remove')]+s[s.index(" return {'method':'Original cylindrical"):]
 save('fleet_paint_projection.py',s)
print('Prepared GPL build scripts from source archive')
# Keep the pylon attachment inside the casing, clear of the E195-E2 fan path.
jet=root/lib/'scripts/build_reference_jets.py'
s=jet.read_text()
needle='            verts=sum(rings,[])\n            faces=[(32*i+j'
if needle in s and '3Dair pylon seating' not in s:
 s=s.replace(needle,'''            # 3Dair pylon seating, 2026-12-26. GPL-2.0-or-later.
            rings[0]=[(xx,yy,zz+.366*r*max(0.,min(1.,(.615-(xx-x)/length)/.19))) for xx,yy,zz in rings[0]]
            verts=sum(rings,[])
            faces=[(32*i+j''',1)
 jet.write_text(s)
