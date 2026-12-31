"""Build the FlightGear exteriors in a clean process via Blender MCP 5.2."""
import bpy,subprocess
from pathlib import Path
assert bpy.app.version[:2]==(5,2)
root=Path.home()/'Projects/3Dair'
log=root/'.local/inspect/ga.log'
selection=root/'.local/inspect/ga-selection.json'
import json,re
targets=json.loads(selection.read_text()) if selection.is_file() else []
assert all(re.fullmatch('[a-z0-9]{2,6}',n) for n in targets)
with log.open('wb') as out:
 p=subprocess.Popen([bpy.app.binary_path,'--background','--factory-startup','--disable-autoexec','--threads','4','--python-exit-code','1','--python',str(root/'tools/build-ga.py'),'--',*targets],cwd=root,stdout=out,stderr=subprocess.STDOUT,start_new_session=True)
print('Blender',bpy.app.version_string,'started isolated 3Dair build',p.pid)
