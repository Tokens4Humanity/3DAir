from pathlib import Path
import json,subprocess,hashlib,zipfile
entry={'name':'index-2026-12-25.zip',
 'browser_download_url':'https://github.com/LiveSFO/fleet-source/releases/download/index-2026-12-25/index-2026-12-25.zip',
 'digest':'sha256:e4c21984cf6274de23ae340482e8225c66cd44cdcda7efd99f850e2715d158e0'}
print(entry['browser_download_url'],entry['digest'],flush=True)
d=Path('.local/livesfo');d.mkdir(exist_ok=True,parents=True)
z=d/entry['name']
def matches(path):
 if not path.is_file() or path.stat().st_size!=419818635:return False
 with path.open('rb') as f:return 'sha256:'+hashlib.file_digest(f,'sha256').hexdigest()==entry['digest']
if not z.is_file():
 # A slow link must not leave a partial archive at the trusted final path.
 partial=z.with_suffix('.zip.part')
 for attempt in range(4):
  if matches(partial):break
  if partial.is_file() and partial.stat().st_size>=419818635:partial.unlink()
  cmd=['curl','-fsSL','--proto','=https','--connect-timeout','30','--speed-limit','1024','--speed-time','90',
   '--max-time','3600','--max-filesize','419818635','--continue-at','-','-o',str(partial),entry['browser_download_url']]
  result=subprocess.run(cmd)
  if result.returncode==33 and partial.exists():partial.unlink() # server lacks Range support
  if result.returncode==0 and matches(partial):break
 if not matches(partial):raise RuntimeError('Incomplete or unverified LiveSFO archive. Retry to resume.')
 partial.replace(z)
if not matches(z):raise RuntimeError('Wrong LiveSFO archive. Move it out of .local/livesfo and retry.')
with zipfile.ZipFile(z) as f:
 assert f.testzip()==None
 print(len(f.namelist()),'files')
 assert all((d/k).resolve().is_relative_to(d.resolve()) for k in f.namelist())
 for k in f.namelist():
  if not (d/k).exists():f.extract(k,d)
linkfile=Path('.local/live-links.json')
if not linkfile.exists():linkfile.write_bytes((d/'UPSTREAM-LINKS.json').read_bytes())
assert linkfile.read_bytes()==(d/'UPSTREAM-LINKS.json').read_bytes()
