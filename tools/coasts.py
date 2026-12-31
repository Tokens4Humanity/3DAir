# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy","pyogrio==0.13.0","shapely==2.2.0","rasterio==1.5.2"]
# ///
"""uv run tools/coasts.py. Rasterize independent land fractions, including
the coast, large lakes and islands. No other imagery or radiance data used."""
from pathlib import Path
import pyogrio.raw as ogr, shapely as geo, rasterio.features as raster, numpy as np
from rasterio.transform import from_bounds
import hashlib,gzip,subprocess,json,zipfile
sources=Path('.local/coast');dest=Path('public/data/coasts')
for root in (sources,dest):root.mkdir(exist_ok=True,parents=True)
index={'credit':'© OpenStreetMap contributors 2026, ODbL 1.0, processed by osmdata.openstreetmap.de. Inland lakes from Natural Earth, public domain.',
       'license':'https://opendatacommons.org/licenses/odbl/1-0/','attribution':'https://www.openstreetmap.org/copyright',
       'projection':'WGS84, NW origin -180,90. Each 5 degree cell is the constant 0 or 255 or a gzip-compressed 1200 by 1200 field of land fractions sampled at 4x4 positions, scaled to [0,255].',
       'sources':{},'cells':{}}
def load(name,url):
    path=sources/(name+'.zip')
    if not path.exists():
        tmp=path.with_suffix('.part')
        subprocess.run(['curl','-fsSL','--proto','=https','--max-time','600','--retry','2','--max-filesize','1200000000',url,'-o',str(tmp)],check=True)
        tmp.replace(path)
    with path.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
    with zipfile.ZipFile(path) as z:layer,=[n for n in z.namelist() if n.endswith('.shp')]
    meta,_,raw,_=ogr.read('/vsizip/'+str(path.resolve())+'/'+layer,columns=[])
    assert meta['crs']=='EPSG:4326'
    index['sources'][name]={'url':url,'sha256':sha,'count':len(raw)}
    shapes=geo.from_wkb(raw)
    tree=geo.STRtree(shapes)
    print(name,len(raw),flush=True)
    return shapes,tree
land=load('land','https://osmdata.openstreetmap.de/download/land-polygons-split-4326.zip')
lakes=load('lakes','https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_lakes.zip')
n=1200
def generate(i,j):
    w=-180+i*5;s=85-j*5;key=f'{i}-{j}'
    box=geo.box(w,s,w+5,s+5)
    shapes=land[0][land[1].query(box,predicate='intersects')]
    if not len(shapes):return 0
    holes=lakes[0][lakes[1].query(box,predicate='intersects')]
    if not len(holes) and geo.contains(shapes,box).any():return 255
    k=4;size=n*k
    geom=[(g,1) for g in shapes]+[(g,0) for g in holes]
    rasterized=raster.rasterize(geom,out_shape=(size,size),dtype='uint8',transform=from_bounds(w,s,w+5,s+5,size,size))
    if not rasterized.any():return 0
    if rasterized.all():return 255
    sums=rasterized.reshape(n,k,n,k).sum(axis=(1,3),dtype=np.uint16)
    field=((sums*255+8)//16).astype('uint8').tobytes()
    (dest/(key+'.bin')).write_bytes(gzip.compress(field,compresslevel=6,mtime=0))
    return hashlib.sha256(field).hexdigest()[:20]
for j in [9,10]+[x for x in range(36) if x not in [9,10]]:
    for i in range(72):index['cells'][f'{i}-{j}']=generate(i,j)
    print('row',j,len(index['cells']),flush=True)
(dest/'index.json').write_text(json.dumps(index,separators=(',',':')))
