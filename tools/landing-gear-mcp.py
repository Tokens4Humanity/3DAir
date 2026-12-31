"""Launch the fittings worker from the Blender MCP session. Leave the user's file alone."""
import bpy,subprocess
from pathlib import Path
assert bpy.app.version[:2] == (5,2)
root=Path.home()/'Projects/3Dair'
folder=root/'.local/landing-gear'
assert (folder/'e170.json').is_file(), 'Run node tools/landing-gear-inputs.mjs first'
keys=globals().get('gear_keys',[])
assert all(k.isalnum() and k.islower() for k in keys)
with (folder/'build.log').open('wb') as log:
 process=subprocess.Popen([bpy.app.binary_path,'--background','--factory-startup','--disable-autoexec',
   '--python-exit-code','1','--python',str(root/'tools/landing-gear.py'),'--',*keys],
   cwd=root,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
print('Blender',bpy.app.version_string,'started 3DAir landing gear worker',process.pid)
