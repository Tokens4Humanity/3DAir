"""Build the neutral reference aircraft in a clean process via Blender MCP 5.2."""
import bpy,subprocess
from pathlib import Path
assert bpy.app.version[:2]==(5,2)
root=Path.home()/'Projects/3Dair'
log=root/'.local/inspect/profiles.log'
selection=root/'.local/inspect/profile-selection.json'
import json,re
targets=json.loads(selection.read_text()) if selection.is_file() else []
assert all((i==0 and n=='--verify') or re.fullmatch('[a-z0-9]{2,6}',n) for i,n in enumerate(targets))
with log.open('wb') as out:
 p=subprocess.Popen([bpy.app.binary_path,'--background','--factory-startup','--disable-autoexec','--threads','4','--python-exit-code','1','--python',str(root/'tools/build-profiles.py'),'--',*targets],cwd=root,stdout=out,stderr=subprocess.STDOUT,start_new_session=True)
print('Blender',bpy.app.version_string,'started isolated 3Dair build',p.pid)
