"""Audit aircraft source inputs. With --fetch, restore missing pinned inputs.
No add-on scripts, aircraft scripts or .blend files are executed here.
"""
from pathlib import Path
import concurrent.futures,hashlib,json,re,subprocess,sys,urllib.parse,zipfile
root=Path('.local')
root.mkdir(exist_ok=True)
lock=Path('assets/aircraft-sources.json')
svn='https://svn.code.sf.net/p/flightgear/fgaddon/!svn/rvr/22010/trunk/Aircraft/'
def digest(path):
    with path.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def git(repo,*args):
    return subprocess.check_output(['git','-C',str(repo),*args],text=True).strip()
def github(url):return re.fullmatch('https://github.com/[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+',url)
def record():
    repos={}
    for folder in [root/'fr24',*sorted(root.glob('fg-*/'))]:
        if not (folder/'.git').is_dir() or folder.name in ('fg-717','fg-777','fg-737NG'):continue
        origin=git(folder,'remote','get-url','origin')
        assert github(origin)
        repos[folder.name]={'url':origin,'commit':git(folder,'rev-parse','HEAD')}
    base=root/'fgaddon'
    plan=json.loads((root/'inspect/ga-plan.json').read_text())
    groups={v.split('/')[2] for f in plan for v in f['source'] if v.startswith('.local/fgaddon/')}
    files={}
    for folder in sorted(groups):
        for p in sorted((base/folder).rglob('*')):
            if not p.is_file() or p.name=='index.fg' or p.suffix.lower()=='.pdf':continue
            files[str(p.relative_to(base))]=digest(p)
    return dict(git=repos,fgaddon=dict(base=svn,files=files),light=dict(url='https://airtraffic.stream/fleet/light-planes-source.zip',sha256=digest(root/'light/source.zip')))
if '--record' in sys.argv and not lock.exists():
    lock.write_text(json.dumps(record(),indent=2)+'\n')
spec=json.loads(lock.read_text())
fetch='--fetch' in sys.argv
# The Q400 repository contains different ACA.png/aca.png and QLK.png/qlk.png
# blobs in the same folder. A380-omega includes paths macOS cannot check out.
# Select the precise files used by the build and compare each Git blob. Keep
# this list independent of the catalog, which is an output from tools/pack.
sparse={
 'fg-A380-omega':('COPYING','A6-EOA D-AIMB VH-OQB G-XLEA 9V-WEB ETD 9M-MNA'),
 'fg-Q400':('LICENSE.txt','SAS alaska wideroe luxair porter qlk austrian aca')
}
def selection(name):
    if name not in sparse:return []
    license_name,codes=sparse[name]
    return [license_name,*['Models/Liveries/'+x+'.png' for x in codes.split()]]
base_only='--base-only' in sys.argv
for name,item in spec['git'].items():
    if base_only and name!='fr24':continue
    url=item['url'];sha=item['commit'];p=root/name
    assert github(url) and re.fullmatch(r'[a-zA-Z0-9._-]+',name) and name not in ('.','..') and re.fullmatch('[a-f0-9]{40}',sha)
    selected=selection(name)
    if not p.exists() and fetch:
        p.mkdir()
        git(p,'init','--quiet')
        git(p,'remote','add','origin',url)
        git(p,'fetch','--depth=1','origin',sha)
        if selected:
            git(p,'update-ref','--no-deref','HEAD',sha)
            git(p,'restore','--source='+sha,'--staged','--worktree','--',*selected)
        else:git(p,'checkout','--detach','--quiet',sha)
    assert git(p,'rev-parse','HEAD')==sha,name
    if selected:
        for path in selected:
            assert git(p,'hash-object','--no-filters',path)==git(p,'rev-parse','HEAD:'+path),str(p/path)
    else:assert git(p,'diff','--name-only','HEAD')=='',name+' has working tree changes'
if base_only:
    assert 'fr24' in spec['git']
    files=git(root/'fr24','ls-files','source').splitlines()
    print('Flightradar24 upstream checkout verified,',sum(f.endswith('.blend') for f in files),'public Blender files')
    sys.exit(0)
print(len(spec['git']),'aircraft and paint-kit repositories verified')
def ensure(path,url,expected):
    if not path.is_file() and fetch:
        path.parent.mkdir(parents=True,exist_ok=True)
        tmp=path.with_name(path.name+'.part')
        subprocess.run(['curl','-fsSL','--proto','=https','--retry','2','--max-time','190','--max-filesize','190000000',url,'-o',str(tmp)],check=True)
        assert digest(tmp)==expected,path
        tmp.replace(path)
    assert path.is_file() and digest(path)==expected,path
def addon(item):
    file,sha=item
    p=root/'fgaddon'/file
    assert p.resolve().is_relative_to((root/'fgaddon').resolve())
    ensure(p,svn+urllib.parse.quote(file),sha)
files=spec['fgaddon']['files']
with concurrent.futures.ThreadPoolExecutor(4) as pool:list(pool.map(addon,files.items()))
print(len(files),'FGAddon source files verified')
light=root/'light';z=light/'source.zip'
assert spec['light']['url']=='https://airtraffic.stream/fleet/light-planes-source.zip'
ensure(z,spec['light']['url'],spec['light']['sha256'])
with zipfile.ZipFile(z) as archive:
    assert archive.testzip() is None
    for name in archive.namelist():
        target=light/name
        assert target.resolve().is_relative_to(light.resolve())
        if not target.exists() and fetch:archive.extract(name,light)
        if not name.endswith('/'):assert target.read_bytes()==archive.read(name),name
print('Light-plane source archive and files verified')
