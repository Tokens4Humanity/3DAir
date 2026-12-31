"""Allowlist for the private aircraft workspace. Shared by packer and installer."""
import hashlib
from pathlib import Path
import re

REPO = 'tokens4humanity/3DAir'
INDEX = 'library.json'
LOCK = Path('assets/library.lock.json')
GRIDS = ('coasts', 'landmarks', 'night', 'shore')
SUPPORT = ('src/archive-fittings.json', 'src/fan-geometry.json', 'src/landing-gear-index.json',
           'tools/landing-gear-spec.json')
RULES = {
    'runtime': r'''public/(?:
        fleet/(?:a/[0-9a-f]{16}\.gltf|t/[0-9a-f]{16}\.png|g/[0-9a-f]{16}\.bin|credits\.json)|
        marks/(?:[\w-]+\.webp|credits\.json)|
        materials/(?:enamel\.png|pw1500g\.json|kits/(?:[\w-]+\.webp|index\.json))|
        mechanisms/(?:[0-9a-f]{16}\.json|gear/[\w-]+\.glb)|
        models/(?:[\w-]+\.glb|GPL-[23]\.0\.txt|amvlab-LICENSE\.txt)|
        paint/[\w-]+/[\w.-]+\.webp|
        sky/volume\.png|sound/(?:[\w-]+\.wav|sources\.json)
    )''',
    'editable': r'''(?:editable/(?:base/[\w.-]+\.blend|detailed/[\w-]+/[\w.-]+\.blend|scenes\.json)|
         assets/(?:profiles/[\w-]+\.json|materials/(?:clearcoat\.(?:png|json)|marks/(?:[\w-]+\.svg|origins\.json))))''',
    'audio': r'audio/sources/(?:air|exhaust|intake|prop|rotor)\.wav',
    'registry': r'registry/(?:lookup|br)\.json',
    'grids': r'grids/(?:coasts|landmarks|night|shore)\.zip',
}
RULES = {category: re.compile(pattern, re.VERBOSE | re.ASCII) for category, pattern in RULES.items()}


def category(name):
    if name in SUPPORT:
        return 'runtime'
    if isinstance(name, str) and '..' not in name and '/.' not in name:
        for key, pattern in RULES.items():
            if pattern.fullmatch(name):
                return key
    raise ValueError(f'Unexpected library path {name!r}')


def grid_cell(name, layer):
    if layer not in GRIDS or not re.fullmatch(r'(?:index\.json|\d{1,4}[-_]\d{1,4}\.(?:json|bin))', name, re.ASCII):
        raise ValueError(f'Unexpected map cell {name!r}')
    return Path('public/data') / layer / name


def target(name):
    kind = category(name)
    if kind == 'grids':
        raise ValueError('Grid archives must be expanded to checked cells')
    if name.startswith('editable/'):
        return Path('assets') / name
    if kind in ('registry', 'audio'):
        return Path('.local') / name
    return Path(name)


def fingerprint(path):
    with path.open('rb') as f:
        return [path.stat().st_size, hashlib.file_digest(f, 'sha256').hexdigest()]


def secure_path(root, relative):
    root = root.resolve()
    path = root
    for part in Path(relative).parts:
        if part in ('..', '.', '') or not re.fullmatch(r'[a-zA-Z0-9_.-]+', part):
            raise ValueError(f'Invalid path {relative}')
        path = path / part
        if path.is_symlink():
            raise ValueError(f'Refusing symlink {path}')
    if not path.resolve().is_relative_to(root):
        raise ValueError(f'Path outside project {relative}')
    return path
