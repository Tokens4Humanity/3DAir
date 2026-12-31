"""Build portable copies in a separate, factory-startup Blender launched via MCP.

Usage from the project root (arguments after "--" select a few files for QA).
Never execute a file supplied by a contributor in a live editing session.
"""
from pathlib import Path
import array
import hashlib
import json
import re
import sys
import bpy

ROOT = Path.cwd()
WORK = ROOT / '.local/community'
AIRLINERS = ROOT / '.local/livesfo/library/sfo-aircraft-library/assets/airliners'
OUT = WORK / 'portable'
assert bpy.app.background and bpy.app.version[:2] == (5, 2)
assert (ROOT / 'assets/aircraft-sources.json').is_file()
assert not OUT.is_symlink()
bpy.context.preferences.filepaths.save_version = 0


def digest(b):
    return hashlib.sha256(b).hexdigest()


def open_scene(path):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    assert not bpy.data.libraries, 'Linked library needs manual packaging'
    assert not bpy.data.texts, 'Inspect embedded source separately'
    assert bpy.context.scene.objects, 'Scene would open empty'


def geometry():
    h = hashlib.sha256()
    # Test the actual vertex positions and face connectivity after reopening.
    for obj in sorted(bpy.context.scene.objects, key=lambda x: x.name):
        h.update(obj.name.encode())
        h.update(array.array('f', (p for row in obj.matrix_local for p in row)).tobytes())
    for mesh in sorted(bpy.data.meshes, key=lambda x: x.name):
        h.update(mesh.name.encode())
        for elems, prop, kind, size in [(mesh.vertices, 'co', 'f', 3), (mesh.loops, 'vertex_index', 'i', 1),
                                       (mesh.polygons, 'loop_total', 'i', 1)]:
            values = array.array(kind, [0]) * (len(elems) * size)
            elems.foreach_get(prop, values)
            h.update(values.tobytes())
    return (len(bpy.context.scene.objects), len(bpy.data.meshes), h.hexdigest())


def pictures():
    return sorted(digest(p.packed_file.data) for image in bpy.data.images for p in image.packed_files)


def convert(src, rel):
    dst = OUT / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    assert src.resolve().is_relative_to(ROOT) and not src.is_symlink()
    assert dst.resolve().is_relative_to(OUT) and not dst.is_symlink()
    open_scene(src)
    signature = geometry()
    for i, image in enumerate(bpy.data.images):
        if not image.filepath:
            continue
        if not image.packed_files:
            original = Path(bpy.path.abspath(image.filepath)).resolve()
            assert original.is_relative_to(ROOT) and original.is_file(), 'Missing or external texture'
            image.pack()
        assert len(image.packed_files) == 1, 'Check tiled texture'
        name = re.sub(r'[^A-Za-z0-9._-]+', '-', Path(image.filepath).name)
        portable = f'//textures/{i:03d}-{name}'
        # Blender serializes fixed-size fields. Clear residual source paths
        # before shortening them, including the path on the packed copy.
        blank = '//' + '_' * 900
        image.filepath_raw = blank
        image.filepath_raw = portable
        for packed in image.packed_files:
            packed.filepath = blank
            packed.filepath = portable
        if not image.users:
            image.use_fake_user = True
    pixels = pictures()
    tmp = dst.with_suffix('.partial.blend')
    assert not tmp.is_symlink()
    # Omit the editor layout. A file browser inside a saved workspace can
    # retain the author's home directory even when all images are packed.
    # Preserve spare paint maps too. Some source files retain alternates
    # without connecting them to the currently selected material.
    blocks = set(bpy.data.scenes) | {im for im in bpy.data.images if im.packed_files}
    bpy.data.libraries.write(str(tmp), blocks, compress=True)
    open_scene(tmp)
    assert geometry() == signature, 'Geometry changed on save'
    assert pictures() == pixels, 'Packed image data changed on save'
    assert all(not im.filepath or (im.filepath.startswith('//textures/') and im.packed_files)
               for im in bpy.data.images), 'Nonportable image path'
    tmp.replace(dst)
    return dict(file=rel.as_posix(), original=digest(src.read_bytes()), sha256=digest(dst.read_bytes()),
                objects=signature[0], meshes=signature[1], geometry=signature[2], packed=len(pixels))


def run():
    requested = set(sys.argv[sys.argv.index('--') + 1:]) if '--' in sys.argv else set()
    jobs = []
    for folder, name in [(ROOT / 'assets/source', 'base'), (AIRLINERS, 'detailed')]:
        assert folder.is_dir()
        for src in sorted(folder.rglob('*.blend')):
            rel = Path(name) / src.relative_to(folder)
            if not requested or rel.as_posix() in requested:
                jobs.append((src, rel))
    assert jobs and (not requested or len(requested) == len(jobs)), 'No matching scene'
    results, failures = [], []
    for src, rel in jobs:
        try:
            row = convert(src, rel)
            results.append(row)
            print('VERIFIED', rel, row['meshes'], row['packed'], flush=True)
        except Exception as exc:
            print('REVIEW', rel, type(exc).__name__, str(exc)[:155], flush=True)
            failures.append(rel.as_posix())
    report = WORK / ('sample.json' if requested else 'scenes.json')
    report.write_text(json.dumps(dict(verified=results, failures=failures), indent=2) + '\n')
    print('PORTABLE', len(results), 'failed', len(failures), flush=True)
    if failures:
        raise RuntimeError('One or more scenes need review')


if __name__ == '__main__':
    run()
