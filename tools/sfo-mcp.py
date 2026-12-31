"""Run verified GPL aircraft-only exports through the active Blender 5.2 MCP.
An isolated worker protects all scenes and unsaved edits in the user's Blender UI.
"""
import bpy,json,subprocess,re
from pathlib import Path
assert bpy.app.version[:2]==(5,2)
root=Path.home()/'Projects/3Dair'
queue=root/'.local/inspect/sfo-queue.json'
jobs=json.loads(queue.read_text())
assert jobs and all(re.fullmatch('[a-z0-9-]+(?:/[a-z0-9-]+)?',s) for s in jobs)
worker=root/'tools/sfo-worker.py'
log=root/'.local/inspect/sfo.log'
with log.open('wb') as out:
 p=subprocess.Popen(['/usr/bin/python3',str(worker),bpy.app.binary_path,*jobs],cwd=root,stdout=out,stderr=subprocess.STDOUT,start_new_session=True)
print('Blender',bpy.app.version_string,'started isolated 3Dair exterior build',p.pid,'for',len(jobs),'selections')
