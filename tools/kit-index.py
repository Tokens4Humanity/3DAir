"""Describe historic livery images using their FlightGear sidecars and actual filenames."""
from pathlib import Path
import collections, json, re, html
data=json.load(open('public/data/catalog.json'))
meta=collections.defaultdict(dict)
for source in data['sources']:
    root=Path('.local/fg-'+('a320' if source=='A320-family' else source))
    for file in sorted(root.glob('Models/Liver*/*'))+sorted(root.glob('Models/Liver*/**/*.xml')):
        if file.suffix.lower()!='.xml':continue
        txt=file.read_text(errors='replace')
        title=re.search(r'<name(?:\s[^>]*)?>([^<]*)</name>',txt)
        if not title:continue
        label=' '.join(html.unescape(title.group(1)).split())
        for found in re.findall(r'>([^<>\n]*?\.png)\s*<',txt,re.I):
            item=found.strip().lstrip('./')
            start='Models/'+item if item.startswith('Liver') else str((file.parent/item).relative_to(root)) if not item.startswith('Models/') else item
            if (root/start).is_file():meta[source][start]=label
        if file.with_suffix('.png').is_file():meta[source].setdefault(str(file.with_suffix('.png').relative_to(root)),label)
result={}
for key,paint in data['paint'].items():
    for code,rec in paint.items():
        name=meta[rec['source']].get(rec.get('path')) or rec.get('description')
        if name:result.setdefault(key,{})[code]=name[:120]
        print(key,code,name or '?',rec.get('path') or '-')
Path('public/data/kit-names.json').write_text(json.dumps(result,ensure_ascii=False,indent=1)+'\n')
