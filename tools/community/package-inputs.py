"""Build the optional public aircraft inputs from an audited, clean source checkout.

Usage from the project root (Python 3.13):
    python tools/community/package-inputs.py /clean/checkout/.local /empty/output

The output directory must be outside the project. This tool cannot upload anything.
"""
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import zipfile

PROJECT = Path(__file__).resolve().parents[2]
TAG = "v0.1.0"
RELEASE = "https://github.com/Tokens4Humanity/3DAir/releases/download/" + TAG
LIVE = "index-2026-12-25.zip"
LIVE_HASH = "e4c21984cf6274de23ae340482e8225c66cd44cdcda7efd99f850e2715d158e0"
MATERIALS = {
    "marks/origins.json": "a675eac8768c740cda725c30c05ea96d6f32d92e180d50bc424489af734283a5",
    "clearcoat.png": "ed9db6221b53d719ddf6f07ada338efe0d3a69a5aa2c9706abaf31aac6d79b85",
    "clearcoat.json": "a20b1e37e7dd1d7d0cc296e5fa958cb829d8d60640d0bc9e6c28bff4d45d7ff8",
}
MODELS = {"fg-A320neo", "fg-737-MAX", "fg-c172p", "fg-E-jet-family", "fg-a320", "fg-beech-v35"}
NOTICE = re.compile(r"(authors?|copyright|copying|credits?|licen[cs]e|readme|notice)", re.I)
INTERIOR = re.compile(r"/(interior|cockpit|instruments|seats|flightdeck|passengers|cabin)/", re.I)
BLENDER = re.compile(r"\.blend\d*(?:$|[.~])", re.I)


def require(ok, label):
    if not ok:
        raise ValueError(label)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(obj):
    return (json.dumps(obj, indent=2, sort_keys=True, ensure_ascii=False) + "\n").encode()


def safe(name):
    parts = PurePosixPath(name).parts
    require(parts and not name.startswith("/") and not re.search(r"[\\:\x00-\x1f]", name), name)
    require(not any(p in (".", "..", ".git", "__MACOSX") or BLENDER.search(p) for p in parts), name)
    require(all(not p.startswith(".") or (i == 0 and p == ".local") for i, p in enumerate(parts)), name)


def checked(path, expected):
    require(path.is_file() and not path.is_symlink(), path)
    data = path.read_bytes()
    require(digest(data) == expected, path)
    return data


class Package:
    def __init__(self, out, group):
        self.group = group
        self.path = out / f"3DAir-{group}-inputs.zip"
        self.zip = zipfile.ZipFile(self.path, "x", allowZip64=True)
        self.files = {}
        self.names = set()
        self.revisions = {}

    def add(self, name, data):
        safe(name)
        require(name.casefold() not in self.names, "Duplicate " + name)
        require(not data.startswith(b"BLENDER"), name)
        if name != ".local/livesfo/" + LIVE:
            require(not data.startswith(b"PK\x03\x04") and not name.lower().endswith(".zip"), name)
        self.names.add(name.casefold())
        entry = zipfile.ZipInfo(name, (2026, 12, 31, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        method = zipfile.ZIP_STORED if name.lower().endswith((".png", ".jpg", ".jpeg", ".zip")) else zipfile.ZIP_DEFLATED
        self.zip.writestr(entry, data, compress_type=method, compresslevel=6)
        self.files[name] = digest(data)

    def finish(self):
        for file in ("GPL-2.0.txt", "GPL-3.0.txt"):
            self.add(f".local/inputs/{self.group}/{file}", (PROJECT / "public/models" / file).read_bytes())
        guide = f"""3DAir {TAG} • {self.group} aircraft inputs

These data files are optional. The browser fleet is included in Git.
Get the matching scripts, individual credits and build steps from
https://github.com/Tokens4Humanity/3DAir/tree/{TAG}/docs/AIRCRAFT-RIGHTS.md
https://github.com/Tokens4Humanity/3DAir/tree/{TAG}/docs/BUILD.md

See assets/aircraft-sources.json in that tag for original repositories and versions.
Each upstream file keeps its own terms. Preserve its authorship and notices.
Our source selection excludes Blender files, version control and workstation metadata.
The aircraft guide links to the original publishers for their full upstream trees.
No access to a private 3DAir workspace is required.
"""
        self.add(f".local/inputs/{self.group}/README.txt", guide.encode())
        receipt = encode({"tag": TAG, "revisions": self.revisions, "files": self.files})
        self.add(f".local/inputs/{self.group}.json", receipt)
        self.zip.close()
        size = self.path.stat().st_size
        require(size < 2**31, "Asset exceeds GitHub's file size limit")
        with self.path.open("rb") as stream:
            sha = hashlib.file_digest(stream, "sha256").hexdigest()
        print(self.path.name, len(self.files), "files,", size, "bytes", sha, flush=True)
        return {"file": self.path.name, "sha256": sha, "bytes": size, "receipt": digest(receipt),
                "entries": len(self.files)}


def git(folder, *args):
    return subprocess.check_output(["git", "-C", str(folder), *args])


def collect_repos(src, lock, base, paint):
    for key, repo in sorted(lock["git"].items()):
        path = src / key
        require(re.fullmatch(r"(?:fr24|fg-[A-Za-z0-9.-]+)", key), key)
        require((path / ".git").is_dir() and git(path, "rev-parse", "HEAD").decode().strip() == repo["commit"], key)
        dest = base if key == "fr24" or key in MODELS else paint
        dest.revisions[key] = repo["commit"]
        # Sparse checkouts have deliberately selected files on case-insensitive hosts.
        tree = dict(line.split(b"\t", 1)[::-1] for line in git(path, "ls-tree", "-rz", "HEAD").split(b"\0") if line)
        for raw in sorted(n for n in git(path, "ls-files", "-z").split(b"\0") if n):
            rel = raw.decode()
            item = PurePosixPath(rel)
            ext = item.suffix.lower()
            if any(part.startswith(".") for part in item.parts) or BLENDER.search(rel):
                continue
            legal = NOTICE.search(item.name) and ext in {"", ".txt", ".md"}
            if key == "fr24":
                model = rel.startswith("models/") and ext in {".glb", ".gltf"} and "falcon" not in rel
                original = rel.startswith("source/") and ext == ".zip"
                if not (legal or model or original):
                    continue
            else:
                model = (rel.startswith("Models/") and not INTERIOR.search(rel)
                         and ext in {".ac", ".xml", ".png", ".jpg", ".jpeg", ".rgb", ".svg", ".eff", ".txt", ".md"}
                         and (key in MODELS or rel.startswith("Models/Liver") or len(item.parts) == 2))
                if not (legal or model):
                    continue
            name = ".local/" + key + "/" + rel
            safe(name)
            mode, kind, oid = tree[raw].split()
            source = path / rel
            if mode == b"120000":
                # Some upstream paints are links. Copy their checked regular-file targets only.
                link = bytes(source.readlink())
                require(hashlib.sha1(b"blob %d\0" % len(link) + link).hexdigest() == oid.decode(), name)
                source = source.resolve(strict=True)
                target = source.relative_to(path).as_posix()
                safe(target)
                require(not BLENDER.search(target), name)
                mode, kind, oid = tree[target.encode()].split()
            require(kind == b"blob" and mode in (b"100644", b"100755") and not source.is_symlink(), name)
            data = source.read_bytes()
            require(hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest() == oid.decode(), name)
            if ext != ".zip":
                dest.add(name, data)
                continue
            # Copy the DAE and texture files only. Original ZIPs also contain Mac metadata.
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                for f in archive.infolist():
                    if f.is_dir() or any(p.startswith(".") or p == "__MACOSX" for p in PurePosixPath(f.filename).parts):
                        continue
                    require(PurePosixPath(f.filename).suffix.lower() in {".dae", ".png", ".jpg"}, f.filename)
                    dest.add(name[:-4] + "/" + f.filename, archive.read(f))
    catalog = json.loads((PROJECT / "public/data/catalog.json").read_bytes())
    for group in catalog["paint"].values():
        for kit in group.values():
            key = "fg-" + ("a320" if kit["source"] == "A320-family" else kit["source"])
            if key not in lock["git"]:
                continue  # FGAddon, regional conversions and the detailed fleet have separate records.
            for field in ("path", "engine"):
                if kit.get(field):
                    name = f".local/{key}/{kit[field]}"
                    require(name in base.files or name in paint.files, "Missing paint " + name)


def collect_detail(src, dest):
    data = checked(src / "livesfo" / LIVE, LIVE_HASH)
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        for entry in archive.infolist():
            safe(entry.filename)
            require(not entry.filename.lower().endswith((".zip", ".7z", ".tar", ".gz")), entry.filename)
            require(entry.external_attr >> 28 != 10, "Symlink " + entry.filename)
        require(archive.testzip() is None, LIVE)
        manifest = archive.read("UPSTREAM-LINKS.json")
        served = json.loads(archive.read("SERVED.json"))
    dest.add(".local/livesfo/" + LIVE, data)
    dest.add(".local/live-links.json", manifest)
    for record in json.loads(manifest)["files"]:
        path = "sfo-upstreams/" + record["library"]
        safe(path)
        dest.add(".local/" + path, checked(src / path, record["sha256"]))
    for key in sorted(served["reverse"]):
        # Use the same first geometry manifest as tools/sfo-reference.mjs.
        expected = next(sha for name, sha in served["assets"][key]["files"].items()
                        if re.fullmatch(r"a/[a-f0-9]{16}\.gltf", name))
        path = f"m-source/{key}.gltf"
        safe(path)
        dest.add(".local/" + path, checked(src / path, expected))


def main(src, out):
    require(not out.is_relative_to(PROJECT) and not out.is_relative_to(src), "Use an external folder")
    out.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(not any(out.iterdir()), "Use an empty output folder")
    lock = json.loads((PROJECT / "assets/aircraft-sources.json").read_bytes())
    base, paint, detail = (Package(out, group) for group in ("base", "paint", "detailed"))
    collect_repos(src, lock, base, paint)
    for rel, sha in sorted(lock["fgaddon"]["files"].items()):
        safe(rel)
        base.add(".local/fgaddon/" + rel, checked(src / "fgaddon" / rel, sha))
    with zipfile.ZipFile(io.BytesIO(checked(src / "light/source.zip", lock["light"]["sha256"]))) as light:
        for entry in light.infolist():
            if not entry.is_dir() and not BLENDER.search(entry.filename):
                base.add(".local/light/" + entry.filename, light.read(entry))
    materials = PROJECT / "assets/materials"
    origins = json.loads(checked(materials / "marks/origins.json", MATERIALS["marks/origins.json"]))
    for name, sha in sorted({**MATERIALS, **{f"marks/{k}.svg": v["sha256"] for k, v in origins.items()}}.items()):
        safe(name)
        paint.add("assets/materials/" + name, checked(materials / name, sha))
    results = {"base": base.finish(), "paint": paint.finish()}
    collect_detail(src, detail)
    results["detailed"] = detail.finish()
    (out / "inputs.lock.json").write_bytes(encode({"url": RELEASE, "packs": results}))
    (out / "SHA256SUMS").write_text("".join(f"{r['sha256']}  {r['file']}\n" for r in results.values()))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]).resolve(strict=True), Path(sys.argv[2]).resolve())
