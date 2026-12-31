# /// script
# requires-python = ">=3.13"
# dependencies = ["numpy","pyogrio==0.13.0","shapely==2.2.0","rasterio==1.5.2"]
# ///
"""Pack the OSM land polygons used by coasts.py at 2,048 samples per degree.
Run tools/coasts.py first to obtain the independent, licensed coastline source.
There are no satellite images, photogrammetry tiles or derived colours here.
"""
from pathlib import Path
import gzip, hashlib, json, sys, zipfile
import numpy as np
import pyogrio.raw as ogr
import rasterio.features as raster
from rasterio.transform import from_bounds
import shapely as geo

src = Path('.local/coast/land.zip')
dest = Path(sys.argv[1] if len(sys.argv)>1 else 'public/data/shore')
dest.mkdir(parents=True,exist_ok=True)
credits = json.loads(Path('public/data/coasts/index.json').read_text())
source = credits['sources']['land']
with src.open('rb') as f:
    assert hashlib.file_digest(f,'sha256').hexdigest() == source['sha256']
with zipfile.ZipFile(src) as z:
    layer, = [name for name in z.namelist() if name.endswith('.shp')]
meta, _, raw, _ = ogr.read('/vsizip/'+str(src.resolve())+'/'+layer,columns=[])
assert meta['crs']=='EPSG:4326'
shapes=geo.from_wkb(raw)
del raw
tree=geo.STRtree(shapes)
geo.prepare(shapes)
size=2048
print('Loaded',len(shapes),'land polygons',flush=True)
def cell(i,j):
    w,n=i-180,90-j
    bounds=(w,n-1,w+1,n)
    box=geo.box(*bounds)
    parts=shapes[tree.query(box,predicate='intersects')]
    if not len(parts):return 's'
    if geo.contains(parts,box).any():return 'l'
    clipped=geo.clip_by_rect(parts,w-.001,n-1.001,w+1.001,n+.001)
    polys=[(shape,1) for shape in clipped if not shape.is_empty]
    if not polys:return 's'
    data=raster.rasterize(polys,out_shape=(size,size),dtype='uint8',
                          transform=from_bounds(*bounds,size,size))
    if not data.any():return 's'
    if data.all():return 'l'
    # Majority of the bytes represent either solid land or open water.
    packed=np.packbits(data,bitorder='big').tobytes()
    (dest/f'{i}-{j}.bin').write_bytes(gzip.compress(packed,compresslevel=5,mtime=0))
    return 'c'

index={'credit':'© OpenStreetMap contributors 2026 via osmdata.openstreetmap.de',
       'attribution':credits['attribution'],'license':credits['license'],'source':source,
       'projection':'WGS84. One degree per cell, NW origin -180,90. L to R, N to S. l = land, s = sea, c = mixed. Gzip row-major bits, MSB first. 1 = land.',
       'size':size,'rows':['' for _ in range(180)]}
for j in range(180):
    index['rows'][j]=''.join(cell(i,j) for i in range(360))
    print(j,index['rows'][j].count('c'),flush=True)
# Publish the manifest only when all referenced cells exist. An interrupted
# build should never replace a complete index with a partial one.
manifest=dest/'index.json.tmp'
manifest.write_text(json.dumps(index,separators=(',',':')))
manifest.replace(dest/'index.json')
print('Coastal cells',sum(row.count('c') for row in index['rows']),flush=True)
