"""Reproduce the exact upstream portions of the LiveSFO GPL model release."""
from pathlib import Path
import concurrent.futures,hashlib,subprocess,re,json,os,sys
data=Path('.local')
root=data/'sfo-upstreams'
root.mkdir(exist_ok=True)
manifest=json.loads((data/'live-links.json').read_text())
def valid(file,item):
 return file.is_file() and file.stat().st_size==item['bytes'] and hashlib.sha256(file.read_bytes()).hexdigest()==item['sha256']
def git(folder,*args,**kwargs):
 return subprocess.run(['git','-C',str(folder),*args],check=True,capture_output=True,timeout=420,**kwargs).stdout
def get(repo):
 config=manifest['repositories'][repo]
 tree=config['tree']
 items=[a for a in manifest['files'] if a['repository']==repo]
 assert re.fullmatch(r'[A-Za-z0-9._-]+/[A-Za-z0-9._-]+',repo)
 assert re.fullmatch('[a-f0-9]{40}',tree)
 for a in items:
  assert (root/a['library']).resolve().is_relative_to(root.resolve()) and not a['path'].startswith('/') and '..' not in a['path'].split('/')
 candidate=data/('fg-'+repo.split('/')[1])
 folder=root/repo
 if all(valid(root/a['library'],a) for a in items):return len(items)
 try:
  if candidate.is_dir() and all(valid(candidate/a['path'],a) for a in items):folder=candidate
  else:
   if not (folder/'.git').is_dir():
    folder.mkdir(exist_ok=True,parents=True)
    git(folder,'init','--quiet')
    git(folder,'remote','add','origin','https://github.com/'+repo+'.git')
    git(folder,'config','remote.origin.promisor','true')
    git(folder,'config','remote.origin.partialclonefilter','blob:none')
   git(folder,'fetch','--quiet','--no-tags','--depth=1','--filter=blob:none','origin',tree)
   lines=''.join('/'+re.sub(r'([*?\[\]\\])',r'\\\1',a['path'])+'\n' for a in items)
   git(folder,'sparse-checkout','set','--no-cone','--stdin',input=lines.encode())
   git(folder,'checkout','--quiet','--detach',tree)
  for a in items:
   dst=root/a['library']
   if valid(dst,a):continue
   src=folder/a['path']
   contents=src.read_bytes() if valid(src,a) else git(folder,'cat-file','blob',a['blob'])
   if hashlib.sha256(contents).hexdigest()!=a['sha256']:raise ValueError('Digest mismatch: '+a['path'])
   dst.parent.mkdir(exist_ok=True,parents=True)
   dst.write_bytes(contents)
  print('Verified',repo,len(items),flush=True);return len(items)
 except Exception as e:
  print('Failed',repo,str(e)[:270],getattr(e,'stderr',b'')[:230],flush=True);return 0
with concurrent.futures.ThreadPoolExecutor(3) as pool:
 count=sum(pool.map(get,manifest['repositories']))
print('Verified',count,'of',len(manifest['files']))
if count!=len(manifest['files']):raise SystemExit(1)
