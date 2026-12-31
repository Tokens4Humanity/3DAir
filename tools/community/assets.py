# /// script
# requires-python = ">=3.11"
# dependencies = ["huggingface_hub==2.9.0"]
# ///
"""Install a pinned library or a selection of aircraft. Never overwrite local edits."""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
import zipfile

from layout import REPO, INDEX, LOCK, category, fingerprint, secure_path, grid_cell, target, GRIDS

ROOT = Path(__file__).resolve().parents[2]
ACCESS = 'https://tokens4humanity.com/datasets'


def require(valid, reason):
    if not valid:
        raise ValueError(reason)


def verify_digest(record):
    require(isinstance(record, list) and len(record) == 2 and type(record[0]) is int
            and 0 <= record[0] <= 512 * 1024**2 and isinstance(record[1], str)
            and re.fullmatch('[a-f0-9]{64}', record[1]), 'Invalid size or SHA-256')


def plan(index, args):
    require(index['version'] == 1, 'Unsupported library version')
    files = index['files']
    mapped, selected = set(), set()
    for code, names in index['aircraft'].items():
        require(re.fullmatch('[A-Z0-9]{2,5}', code) and names and set(names) <= files.keys(), 'Invalid aircraft index')
        mapped.update(names)
        if code in args.aircraft:
            selected.update(names)
    missing = set(args.aircraft) - index['aircraft'].keys()
    require(not missing, 'No aircraft package for '+', '.join(sorted(missing)))
    for name, record in files.items():
        kind = category(name)
        verify_digest(record)
        if args.all:
            selected.add(name)
        elif kind in ('registry', 'audio'):
            continue
        elif kind == 'grids':
            if not args.aircraft:
                selected.add(name)
        elif kind == 'editable' and not args.edit:
            selected.discard(name)
        elif not args.aircraft or name not in mapped:
            selected.add(name)
    return sorted(selected)


class Source:
    def __init__(self, lock, folder=None):
        require(lock['repo'] == REPO and re.fullmatch('[a-f0-9]{40}', lock['revision']),
                'Unexpected dataset or revision')
        self.revision = lock['revision']
        self.folder = folder

    def read(self, name):
        if self.folder:
            return secure_path(self.folder, name)
        from huggingface_hub import hf_hub_download
        try:
            path = hf_hub_download(repo_id=REPO, repo_type='dataset', filename=name,
                                   revision=self.revision, token=True)
        except Exception as exc:
            status = getattr(getattr(exc, 'response', None), 'status_code', None)
            if status in (401, 403, 404) or type(exc).__name__ in ('LocalTokenNotFoundError','GatedRepoError'):
                raise ValueError('Private dataset. Sign in with hf auth login after approval. Request access at '+ACCESS) from None
            # Provider exceptions can contain signed download URLs. Do not print them.
            raise ValueError(f'Could not retrieve {name} ({type(exc).__name__}, HTTP {status}). Retry to resume.') from None
        return Path(path)


def index_for(source, lock, root, offline):
    verify_digest(lock['index'])
    cached = secure_path(root, '.local/community/'+lock['index'][1]+'.json')
    if not source.folder and cached.is_file() and fingerprint(cached) == lock['index']:
        return json.loads(cached.read_bytes())
    require(not offline or source.folder, 'Run npm run assets once to cache the pinned inventory for offline verification.')
    path = source.read(INDEX)
    blob = path.read_bytes()
    require([len(blob), hashlib.sha256(blob).hexdigest()] == lock['index'], 'Library index did not match the GitHub lock')
    cached.parent.mkdir(parents=True, exist_ok=True)
    cached.write_bytes(blob)
    return json.loads(blob)


def destinations(index, names):
    paths = {}
    folded = set()
    for name in names:
        if category(name) == 'grids':
            layer = Path(name).stem
            require(layer in GRIDS and 'index.json' in index['grids'][layer], 'Missing map index')
            rows = {grid_cell(cell, layer):record for cell,record in index['grids'][layer].items()}
        else:
            rows = {target(name):index['files'][name]}
        for rel, record in rows.items():
            verify_digest(record)
            require(str(rel).casefold() not in folded, f'Duplicate output {rel}')
            folded.add(str(rel).casefold())
            paths[rel] = (name, record)
    return paths


def install(root, args, index, source):
    names = plan(index, args)
    entries = destinations(index, names)
    needed, conflicts = {}, []
    for rel, (name, record) in entries.items():
        path = secure_path(root, rel)
        if not path.exists():
            needed.setdefault(name, []).append(rel)
        elif not path.is_file() or fingerprint(path) != record:
            conflicts.append(str(rel))
    if conflicts:
        raise ValueError(f'Preserving {len(conflicts)} changed file(s). Move edits aside before retrying. First: '+conflicts[0])
    size = sum(index['files'][name][0] for name in needed)
    print(f'{len(entries):,} installed paths in selection, {len(needed):,} objects needed ({size/2**20:.1f} MiB).', flush=True)
    if args.dry_run:
        return
    require(not args.verify or not needed, 'Missing files. First: '+next(iter(needed),''))
    if not needed:
        print('All selected paths verified.')
        return
    # Stage on the destination volume. Stop before publishing any file on hash failure.
    work = secure_path(root, '.local/community')
    work.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=work, prefix='install-') as tmp:
        stage = Path(tmp)

        def copy(name):
            src = source.read(name)
            require(fingerprint(src) == index['files'][name], 'Bad download for '+name)
            if category(name) == 'grids':
                layer = Path(name).stem
                with zipfile.ZipFile(src) as z:
                    rows = index['grids'][layer]
                    require(len(z.infolist()) == len(rows) and set(z.namelist()) == rows.keys(), 'Unexpected archive contents')
                    for rel in needed[name]:
                        member = z.getinfo(rel.name)
                        require(member.file_size == rows[rel.name][0], 'Grid size mismatch')
                        dest = stage / rel
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        with z.open(member) as data, dest.open('xb') as f:
                            shutil.copyfileobj(data, f)
            else:
                dest = stage / needed[name][0]
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dest)
            for rel in needed[name]:
                require(fingerprint(stage/rel) == entries[rel][1], f'Checksum mismatch for {rel}')

        with ThreadPoolExecutor(max_workers=6) as pool:
            jobs = [pool.submit(copy, name) for name in needed]
            try:
                for i, done in enumerate(as_completed(jobs), start=1):
                    done.result()
                    if i % 100 == 0:
                        print(f'Checked {i:,} of {len(jobs):,} objects', flush=True)
            except BaseException:
                for job in jobs:
                    job.cancel()
                raise
        for group in needed.values():
            for rel in group:
                path = secure_path(root, rel)
                path.parent.mkdir(parents=True, exist_ok=True)
                # Atomic create without replacement. Only link our temporary copy,
                # never a contributor's editable file directly to the shared HF cache.
                os.link(stage/rel, path)
    print('All selected files installed and verified. Restart the local server if it was running.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--aircraft', action='append', type=str.upper, default=[], metavar='ICAO',
                        help='Install one type for Aircraft Lab. Repeat to combine types.')
    parser.add_argument('--edit', action='store_true', help='Include verified portable scenes and paint sources')
    parser.add_argument('--all', action='store_true', help='Full runtime, editable files, map grids and technical registries')
    parser.add_argument('--verify', action='store_true', help='Check installed files offline without downloading')
    parser.add_argument('--dry-run', action='store_true', help='Read only the inventory and show transfer size')
    parser.add_argument('--source', type=Path, help='Use a previously downloaded dataset folder')
    args = parser.parse_args()
    require(not (args.all and args.aircraft), 'Use --all or select specific aircraft')
    require(not (args.verify and args.dry_run), 'Use --verify or --dry-run')
    lock = json.loads(secure_path(ROOT,LOCK).read_bytes())
    source = Source(lock, args.source)
    index = index_for(source, lock, ROOT, args.verify)
    install(ROOT, args, index, source)


if __name__ == '__main__':
    os.umask(0o077)
    try:
        main()
    except (OSError, KeyError, ValueError, zipfile.BadZipFile) as exc:
        sys.exit(str(exc))
