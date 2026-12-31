from pathlib import Path
import gzip,json,datetime,sys,collections
for file in sys.argv[1:]:
 b=Path(file).read_bytes()
 d=json.loads(gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b)
 def ts(t):return str(datetime.datetime.fromtimestamp(d['timestamp']+t,datetime.timezone.utc)).split('+')[0][:19]
 label='';blocks=[]
 for x in d['trace']:
  if not x[8]:continue
  name=x[8].get('flight','').strip()
  if not name or x[3]=='ground':continue
  if name!=label:
   label=name;blocks.append([])
  blocks[-1].append(x)
 print(file,d.get('t'),d.get('r'))
 for block in blocks:
  p,q=block[0],block[-1]
  print(p[8]['flight'].strip(),len(block),ts(p[0]),ts(q[0]),tuple([round(n,2) for n in p[1:4]]),tuple([round(n,2) for n in q[1:4]]))
