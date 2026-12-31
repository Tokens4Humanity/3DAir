"""Rebuild exterior gear fittings without touching the open scene."""
from pathlib import Path
import bpy,subprocess
assert bpy.app.version[:2] == (5,2)
root=Path.home()/'Projects/3Dair'
folder=root/'.local/mechanics'
assert any(folder.glob('*.json')), 'Run node tools/gear-sections.mjs first'
with (folder/'build.log').open('wb') as log:
 process=subprocess.Popen([bpy.app.binary_path,'--background','--factory-startup',
   '--disable-autoexec','--python-exit-code','1','--python',str(root/'tools/gear-bays.py')],
   cwd=root,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
print('Blender',bpy.app.version_string,'started 3Dair gear assembly worker',process.pid)
