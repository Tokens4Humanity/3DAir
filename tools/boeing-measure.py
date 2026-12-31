from pathlib import Path
import ezdxf,sys,collections,zipfile,io
f=sys.argv[1]
with zipfile.ZipFile('assets/reference/Boeing/'+f+'.zip') as z:
 doc=ezdxf.read(io.StringIO(z.read(next(n for n in z.namelist() if n.lower().endswith('.dxf'))).decode('cp1252',errors='ignore').replace('\r','')))
print(doc.units,doc.dxfversion)
m=doc.modelspace()
print(collections.Counter(e.dxftype() for e in m))
print(collections.Counter(e.dxf.layer for e in m).most_common(26))
for e in list(m.query('INSERT'))[:9]:print(e.dxf.name,e.dxf.insert)
for e in list(m.query('TEXT'))[:15]:print(e.dxf.text,e.dxf.insert)
from ezdxf.path import make_path
from PIL import Image,ImageDraw
import json
s=.494
im=Image.new('RGB',(1490,945),'white')
c=ImageDraw.Draw(im)
entries=[]
for e in m:
 if e.dxftype() not in ('LINE','POLYLINE','ARC'):continue
 path=make_path(e)
 pts=[(round(v.x,4),round(v.y,4)) for v in path.flattening(.06,3)]
 if len(pts)<2:continue
 entries.append(pts)
 c.line([((x-222)*s,(2184-y)*s) for x,y in pts],fill='#13283a',width=1)
for x in range(300,3260,200):
 c.text(((x-222)*s,924),str(x),fill='red')
for y in range(300,2180,100):
 c.text((2,(2184-y)*s),str(y),fill='red')
im.save('.local/inspect/'+f+'-drawing.png')
Path('.local/inspect/'+f+'-lines.json').write_text(json.dumps(entries))
