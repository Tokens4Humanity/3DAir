"""The Black Marble 2016 grayscale GeoTIFFs are observations, used as an
emission mask. No provider imagery or map tiles are cached by this tool."""
from pathlib import Path
import concurrent.futures,hashlib,subprocess,sys,json
root=Path('.local/marble');root.mkdir(exist_ok=True,parents=True)
base='https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/'
names=[letter+str(y) for y in [1,2] for letter in 'ABCD']
manifest=root/'origin.json'
def get(tag):
 path=root/(tag+'.tif')
 url=base+'BlackMarble_2016_'+tag+'_geo_gray.tif'
 if not path.is_file():
  temp=path.with_suffix('.part')
  subprocess.run(['curl','-fsSL','--proto','=https','--max-time','180','--max-filesize','260000000','--retry','2',url,'-o',str(temp)],check=True)
  assert temp.read_bytes()[:4] in [b'II*\0',b'MM\0*']
  temp.replace(path)
 digest=hashlib.sha256(path.read_bytes()).hexdigest()
 print(tag,path.stat().st_size,digest[:12],flush=True)
 return {'id':tag,'url':url,'bytes':path.stat().st_size,'sha256':digest}
with concurrent.futures.ThreadPoolExecutor(3) as pool:
 items=list(pool.map(get,names))
if manifest.is_file():assert items==json.loads(manifest.read_text())
manifest.write_text(json.dumps(items,indent=2))
