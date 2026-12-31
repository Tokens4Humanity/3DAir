"""Verify the pinned manufacturer references or download missing copies.
Keep them in assets/reference for local measurement. Nothing here is copied
into the browser bundle. An upstream change never replaces a verified file.
"""
from pathlib import Path
import concurrent.futures,hashlib,subprocess,zipfile,json,os,sys
index=Path('assets/reference-index.json')
refs=json.loads(index.read_text())
extra={
 'Boeing/717-airport.pdf':'https://www.boeing.com/content/dam/boeing/v2/airports/acaps/717.pdf',
 'Boeing/737MAX_RevK.pdf':'https://www.boeing.com/content/dam/boeing/v2/airports/acaps/737MAX_RevK.pdf?pubDate=20261113',
 'Embraer/E175.pdf':'https://www.embraer.com/media/o3sjzbwl/e175_spec.pdf',
 'Embraer/E2-planning.pdf':'https://www.embraer.com/media/vmsjxvk5/e-jets-e2_apm_e-jetse2.pdf',
 'ATR/ATR72-600.pdf':'https://www.atr-aircraft.com/wp-content/uploads/2022/06/ATR_Fiche72-600-3.pdf',
 'DeHavilland/Dash8.pdf':'https://dehavilland.com/wp-content/uploads/2025/01/DHC_Dash8_SpecSheet_v9_DIGITAL.pdf',
 'Bombardier/CRJ200.pdf':'https://customer.aero.bombardier.com/webd/BAG/CustSite/BRAD/RACSDocument.nsf/51aae8b2b3bfdf6685256c300045ff31/ec63f8639ff3ab9d85257c1500635bd8/%24FILE/ATT1ES4H.pdf/CRJ200APMR8.pdf',

}
root=Path('assets/reference')
def verify(meta):
 p=root/meta['file']
 assert p.resolve().is_relative_to(root.resolve()) and meta['url'].startswith('https://')
 p.parent.mkdir(parents=True,exist_ok=True)
 d=dict(meta)
 f=p if p.is_file() else p.with_suffix('.part')
 try:
  if f!=p:
   if '--offline' in sys.argv:raise ValueError('missing')
   subprocess.run(['curl','-sSfL','--proto','=https','--retry','2','--max-filesize','160000000','--max-time','120',meta['url'],'-o',str(f)],check=True)
  with f.open('rb') as file:
   signature=file.read(5)
   file.seek(0)
   digest=hashlib.file_digest(file,'sha256').hexdigest() if hasattr(hashlib,'file_digest') else hashlib.sha256(file.read()).hexdigest()
  if d.get('sha256',digest)!=digest:raise ValueError('SHA-256 differs')
  if p.suffix=='.zip':
   with zipfile.ZipFile(f) as z:
    assert z.testzip() is None
    d['files']=z.namelist()
  elif signature!=b'%PDF-':raise ValueError('not a PDF')
  d.update(ok=True,bytes=f.stat().st_size,sha256=digest)
  if f!=p:f.replace(p)
  if 'sha256' not in meta:print('Verified',d['file'],d['bytes'],flush=True)
  return d
 except Exception as e:
  if f!=p:f.unlink(missing_ok=True)
  print('Unverified',d['file'],str(e)[:115],flush=True)
  return None
if __name__=='__main__':
 tasks=refs+[dict(file=k,url=url) for k,url in extra.items() if not any(r['file']==k for r in refs)]
 with concurrent.futures.ThreadPoolExecutor(3) as pool:checked=list(pool.map(verify,tasks))
 passed=sum(x is not None for x in checked)
 print('Verified',passed,'of',len(tasks),'references')
 if '--update' in sys.argv:
  saved=refs+[r for r in checked[len(refs):] if r is not None]
  index.write_text(json.dumps(saved,indent=2)+'\n')
 if passed<len(tasks):raise SystemExit(1)
