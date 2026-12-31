"""Resolve only direct references to exterior geometry, XML and surface textures."""
import concurrent.futures,runpy,re,json,os,sys,hashlib
from pathlib import Path
src=runpy.run_path('tools/fg-source.py')
get,ls,root,url=map(src.get,['get','directory','dst','url'])
def batch(files):
 with concurrent.futures.ThreadPoolExecutor(4) as pool:list(pool.map(get,dict.fromkeys(files)))
def collect(keys):
 files=[];acfiles=[]
 for key in keys:
  if not (root/key/'index.fg').is_file():continue
  top=ls(key+'/')
  files.extend(a for a in top if a.endswith('-set.xml'))
  for folder in top:
   if not folder.lower().endswith('/models/'):continue
   entries=ls(folder)
   for a in entries:
    fn=a.split('/')[-1]
    if not fn or re.search('cockpit|cabin|pedestal|flightdeck|pilot|interior|luggage|shadow|pedal|panel|light|gpu|propdisk|preflight|effects|instrument|marker|beacon|StallWarn',fn,re.I):continue
    if fn.lower().endswith('.ac') and fn!='null.ac':acfiles.append(a);files.append(a)
    if fn.endswith('.xml'):files.append(a)
 print('Selected',len(acfiles),'AC3D geometry files and',len(files)-len(acfiles),'metadata files',flush=True)
 batch(files)
 found=[]
 for a in acfiles:
  p=root/a
  if not p.is_file():continue
  textures=set(re.findall(r'^texture\s+"([^"]+)"',p.read_text(errors='replace'),re.M))
  for texture in textures:
   clean=texture.replace('\\','/').lstrip('./')
   if not clean or re.search(r'\.\.|:|[\\<>$]|interior|cabin|panel|instrument|cockpit|seats|propblur|lights|pilot|shadow|garmin',texture,re.I):continue
   if not re.fullmatch(r'[\w +,.()/-]+\.(?:png|jpe?g|rgb|bmp|tga|dds)',clean,re.I):continue
   found.append(str(Path(a).parent/clean))
 print('Selected',len(found),'texture references',flush=True)
 batch(found)
if __name__=='__main__':collect(sys.argv[1:] or src['targets'])
