"""Lossless SGI-to-PNG conversion for historical FlightGear exterior textures."""
from pathlib import Path
import json
from PIL import Image
for row in json.loads(Path('.local/inspect/ga-plan.json').read_text()):
 for file in row['source']:
  p=Path(file)
  if p.suffix.lower() not in ('.rgb','.rgba','.sgi'):continue
  out=Path('.local/ga-textures')/row['key']/p.with_suffix('.png').name
  out.parent.mkdir(parents=True,exist_ok=True)
  with Image.open(p) as image:image.save(out)
