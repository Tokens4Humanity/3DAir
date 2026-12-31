"""Launch the inlet fit in an isolated file, keeping the open scene intact."""
from pathlib import Path
import bpy,subprocess
assert bpy.app.version[:2] == (5,2)
root=Path.home()/'Projects/3Dair'
folder=root/'.local/mechanics'
assert any(folder.glob('*.json')), 'Run node tools/gear-sections.mjs first'
with (folder/'pw1500g.log').open('wb') as log:
 process=subprocess.Popen([bpy.app.binary_path,'--background','--factory-startup',
   '--disable-autoexec','--python-exit-code','1','--python',str(root/'tools/pw1500g.py')],
   cwd=root,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
print('Blender',bpy.app.version_string,'started 3Dair A220 fan worker',process.pid)
