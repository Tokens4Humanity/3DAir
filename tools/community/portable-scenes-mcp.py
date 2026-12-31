"""Launch portable scene verification from an established Blender MCP connection."""
from datetime import datetime
from pathlib import Path
import subprocess
import bpy

if bpy.app.version[:2] != (5, 2) or bpy.app.background:
    raise RuntimeError("Use the dedicated Blender 5.2 LTS window through Blender MCP")
root = Path.home() / 'Projects/3Dair'
script = root / 'tools/community/portable-scenes.py'
assert script.is_file()
out = root / '.local/community'
out.mkdir(parents=True, exist_ok=True)
log = out / ('scenes-' + datetime.now().strftime('%Y%m%d-%H%M%S') + '.log')
with log.open('xb') as stream:
    worker = subprocess.Popen(
        [bpy.app.binary_path, '--background', '--factory-startup', '--disable-autoexec',
         '--python-exit-code', '1', '--python', str(script), '--'],
        cwd=root, stdout=stream, stderr=subprocess.STDOUT, start_new_session=True)
print('Worker', worker.pid, 'started. Check the complete report in', log)
