"""Install the optional GitHub release packs into a clean checkout, or verify them."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import zipfile

ROOT = Path(__file__).resolve().parents[2]


def check(ok, label):
    if not ok:
        raise ValueError(label)


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def target(name):
    rel = PurePosixPath(name)
    check(name.startswith((".local/", "assets/materials/")) and str(rel) == name and ".." not in rel.parts, name)
    check(not re.search(r"[\\:\x00-\x1f]|\.blend\d*(?:$|[.~])|/\.git(?:/|$)", name, re.I), name)
    path = ROOT / rel
    check(path.resolve() == path, f"Unexpected link at {name}")
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", nargs="?", type=Path, help="directory containing all three release ZIP files")
    parser.add_argument("--verify", action="store_true", help="check the installed inputs without writing anything")
    args = parser.parse_args()
    if args.verify == bool(args.directory):
        parser.error("Pass either a ZIP directory or --verify")
    packs = json.loads((ROOT / "assets/inputs.lock.json").read_bytes())["packs"]
    plan = []
    for group, pack in packs.items():
        name = f".local/inputs/{group}.json"
        source = None
        if args.verify:
            receipt = target(name).read_bytes()
        else:
            source = args.directory / pack["file"]
            check(source.stat().st_size == pack["bytes"] and sha(source) == pack["sha256"], source)
            with zipfile.ZipFile(source) as archive:
                receipt = archive.read(name)
        check(hashlib.sha256(receipt).hexdigest() == pack["receipt"], name)
        files = json.loads(receipt)["files"]
        files[name] = pack["receipt"]
        check(len(files) == pack["entries"], "Unexpected receipt size")
        missing = {}
        for file, value in files.items():
            dest = target(file)
            if args.verify or dest.exists():
                check(dest.is_file() and sha(dest) == value, f"Missing or modified {file}")
            else:
                missing[file] = value
        plan.append((source, missing))
        print(group, len(files), "files verified against the release", flush=True)
    # Check all archives and existing files before creating the first file.
    for source, missing in plan:
        if not missing:
            continue
        with zipfile.ZipFile(source) as archive:
            for file, value in missing.items():
                data = archive.read(file)
                check(hashlib.sha256(data).hexdigest() == value, file)
                dest = target(file)
                dest.parent.mkdir(parents=True, exist_ok=True)
                with dest.open("xb") as stream:
                    stream.write(data)
        print("Installed", len(missing), "files from", source.name)


if __name__ == "__main__":
    main()
