# /// script
# requires-python = ">=3.11"
# ///
"""Pack a checked working library into a new private directory. No network calls."""
import argparse
from collections import Counter
import json
from pathlib import Path
import shutil
import subprocess
import zipfile

from layout import category, fingerprint, grid_cell, secure_path, GRIDS, INDEX, SUPPORT

ROOT = Path(__file__).resolve().parents[2]


def pack(out):
    out = out.resolve()
    if out.is_relative_to(ROOT) or out.exists():
        raise ValueError('Choose a new private directory outside the project')
    out.mkdir(mode=0o700, parents=True)
    records, grids = {}, {}
    counts = Counter()

    def add(src, name, expected=None):
        kind = category(name)
        src = secure_path(ROOT, src)
        dest = secure_path(out, name)
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not src.is_file() or dest.exists():
            raise ValueError(f'Check source and destination for {name}')
        shutil.copyfile(src, dest)
        records[name] = fingerprint(dest)
        if expected and records[name][1] != expected:
            raise ValueError(f'Recheck scene in Blender before publishing {name}')
        counts[kind] += 1

    def files(folder):
        root = secure_path(ROOT, folder)
        if not root.is_dir():
            raise ValueError(f'Missing {folder}')
        for src in sorted(root.rglob('*')):
            if src.is_symlink():
                raise ValueError(f'Unexpected symlink in {folder}')
            if src.is_file() and src.name != '.DS_Store':
                yield src.relative_to(ROOT)

    for folder in ('public/fleet', 'public/marks', 'public/materials', 'public/mechanisms',
                   'public/models', 'public/paint', 'public/sky', 'public/sound',
                   'assets/materials', 'assets/profiles'):
        for src in files(folder):
            add(src, src.as_posix())
    for name in SUPPORT:
        add(name, name)
    for name, keys in [('lookup', {'date','fleet','delta','engines','models'}), ('br', {'date','fleet'})]:
        path = 'registry/'+name+'.json'
        source = '.local/'+path
        data = json.loads(secure_path(ROOT, source).read_bytes())
        if set(data) != keys or not data['fleet'] or any(len(row)!=4 for row in data['fleet'].values()):
            raise ValueError(f'Review the fields in {path}')
        add(source, path)
    sounds = json.loads(secure_path(ROOT, 'public/sound/sources.json').read_bytes())['files']
    for effect, credit in sounds.items():
        name = f'audio/sources/{effect}.wav'
        add('.local/'+name, name, credit['sourceSha256'])
    base = Path('.local/community')
    scenes = json.loads(secure_path(ROOT, base/'scenes.json').read_bytes())
    if not scenes['verified'] or scenes['failures']:
        raise ValueError('Blender verification is incomplete')
    add(base/'scenes.json', 'editable/scenes.json')
    for row in scenes['verified']:
        add(base/'portable'/row['file'], 'editable/'+row['file'], row['sha256'])

    # Keep every editable file and shared geometry object individually versioned.
    # Only pack the thousands of tiny static grid cells by map layer.
    (out/'grids').mkdir()
    for layer in GRIDS:
        name = f'grids/{layer}.zip'
        cells = grids[layer] = {}
        with zipfile.ZipFile(out/name, 'w') as archive:
            for src in files('public/data/'+layer):
                if src != grid_cell(src.name, layer):
                    raise ValueError(f'Unexpected cell {src}')
                meta = zipfile.ZipInfo(src.name)
                meta.compress_type = zipfile.ZIP_DEFLATED
                meta.create_system = 3
                meta.external_attr = 0o100644 << 16
                archive.writestr(meta, (ROOT/src).read_bytes())
                cells[src.name] = fingerprint(ROOT/src)
        records[name] = fingerprint(out/name)
        counts[category(name)] += 1
    mapping = json.loads(subprocess.check_output(
        ['node', 'tools/community/airframes.mjs'], cwd=ROOT, input=json.dumps(sorted(records)).encode()))
    info = dict(version=1, files=records, grids=grids, **mapping)
    (out/INDEX).write_text(json.dumps(info, separators=(',', ':'), sort_keys=True)+'\n')
    print(dict(counts), len(info['aircraft']), 'types,', info['variants'], 'variants')
    print(sum(meta[0] for meta in records.values()), 'bytes, index', fingerprint(out/INDEX)[1])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    pack(parser.parse_args().directory)
