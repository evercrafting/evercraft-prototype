#!/usr/bin/env python3
"""Immutable, offline rehearsal bundle for the Pages repository.

This intentionally does NOT deploy, grant permissions, or assert provider output.
The manifest digest is a separate trusted receipt required for extraction.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import tarfile
import tempfile

HEX40 = re.compile(r"[0-9a-f]{40}\Z")
HEX64 = re.compile(r"[0-9a-f]{64}\Z")
COMMON = {
    "index.html", "app.js", "sw.js", "manifest.webmanifest", "styles.css",
    "installed-dock-viewport.css",
}
CURRENT = COMMON | {"data/commander-artwork.json", "data/commander-artwork-rights.json"}


def required(role):
    # A historical rollback must preserve the complete tree of that exact
    # revision, even if it predates a subsequently introduced runtime asset.
    # Only the distinct prior-artifact lane may use the historical minimum.
    if role == "candidate":
        return CURRENT
    if role == "prior":
        return COMMON
    raise ValueError("invalid artifact role")
CHUNK = 1024 * 1024


def checked_path(name):
    if (not isinstance(name, str) or not name or name.startswith("/") or "\\" in name
            or any(ord(c) < 32 or ord(c) == 127 for c in name)
            or any(p in ("", ".", "..", ".git") for p in name.split("/"))):
        raise ValueError(f"unsafe archive path: {name!r}")
    return PurePosixPath(name)


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])


def digest(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while data := f.read(CHUNK):
            h.update(data)
    return h.hexdigest()


def inventory(repo, sha, role):
    if not HEX40.fullmatch(sha):
        raise ValueError("a complete pinned commit SHA is required")
    if git(repo, "rev-parse", "--verify", sha + "^{commit}").decode().strip() != sha:
        raise ValueError("not the exact pinned commit")
    tree = git(repo, "rev-parse", sha + "^{tree}").decode().strip()
    files = {}
    for line in git(repo, "ls-tree", "-r", "-z", "--full-tree", sha).split(b"\0"):
        if not line:
            continue
        meta, raw = line.split(b"\t", 1)
        mode, kind, blob = meta.decode("ascii").split()
        name = raw.decode("utf-8")
        checked_path(name)
        if mode not in ("100644", "100755") or kind != "blob" or not HEX40.fullmatch(blob):
            raise ValueError("unsupported non-regular git entry: " + name)
        if name in files:
            raise ValueError("duplicate git entry: " + name)
        files[name] = {"blob": blob, "mode": mode}
    minimum = required(role)
    if not minimum <= files.keys():
        raise ValueError("missing required runtime assets: " + ", ".join(sorted(minimum-files.keys())))
    return tree, files


def inspect(archive, entries, destination=None):
    """Validate each member against git blob hashes; optionally materialize it."""
    result = {}
    seen_dirs = set()
    with tarfile.open(archive, mode="r:") as tar:
        for member in tar:
            name = str(checked_path(member.name))
            if member.isdir():
                if name in seen_dirs or name in entries:
                    raise ValueError("duplicate or conflicting archive directory: " + name)
                seen_dirs.add(name)
                continue
            if not member.isfile() or name not in entries or name in result:
                raise ValueError("unexpected, non-regular or duplicate archive entry: " + name)
            expected = entries[name]
            git_hash = hashlib.sha1(usedforsecurity=False)
            git_hash.update(("blob %d\0" % member.size).encode())
            content_hash = hashlib.sha256()
            size = 0
            raw = tar.extractfile(member)
            if raw is None:
                raise ValueError("unreadable archive entry: " + name)
            output = None
            try:
                if destination is not None:
                    dest = destination.joinpath(*PurePosixPath(name).parts)
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    output = dest.open("xb")
                while chunk := raw.read(CHUNK):
                    size += len(chunk)
                    git_hash.update(chunk)
                    content_hash.update(chunk)
                    if output:
                        output.write(chunk)
            finally:
                raw.close()
                if output:
                    output.close()
            got = {"blob": git_hash.hexdigest(), "mode": expected["mode"],
                   "size": size, "sha256": content_hash.hexdigest()}
            if size != member.size or got["blob"] != expected["blob"]:
                raise ValueError("archive bytes differ from pinned git blob: " + name)
            if (member.mode & 0o111 != 0) != (expected["mode"] == "100755"):
                raise ValueError("archive executable mode differs: " + name)
            if "sha256" in expected and got != expected:
                raise ValueError("archive content differs from approved manifest: " + name)
            if destination is not None:
                dest.chmod(0o755 if expected["mode"] == "100755" else 0o644)
            result[name] = got
    if result.keys() != entries.keys():
        raise ValueError("incomplete archive: " + ", ".join(sorted(entries.keys()-result.keys())[:10]))
    return result


def pack(repo, sha, out, role):
    tree, entries = inventory(repo, sha, role)
    out.mkdir(parents=True, exist_ok=False)
    try:
        archive = out / "artifact.tar"
        subprocess.run(["git", "-C", str(repo), "archive", "--format=tar", "-o", str(archive.resolve()), sha],
                       check=True)
        checked = inspect(archive, entries)
        manifest = {"schema": 1, "role": role, "commit": sha, "tree": tree,
                    "archive_sha256": digest(archive), "files": checked}
        manifest_file = out / "manifest.json"
        manifest_file.write_text(json.dumps(manifest, sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
        return {"commit": sha, "role": role, "tree": tree, "files": len(checked),
                "archive_sha256": manifest["archive_sha256"],
                "manifest_sha256": digest(manifest_file)}
    except BaseException:
        shutil.rmtree(out)
        raise


def unpack(bundle, expected_commit, expected_manifest, destination, role):
    if not HEX40.fullmatch(expected_commit) or not HEX64.fullmatch(expected_manifest):
        raise ValueError("exact commit and separately pinned manifest SHA-256 required")
    manifest_file = bundle / "manifest.json"
    if digest(manifest_file) != expected_manifest:
        raise ValueError("manifest digest mismatch")
    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    if (manifest.get("schema") != 1 or manifest.get("role") != role or manifest.get("commit") != expected_commit
            or not HEX40.fullmatch(manifest.get("tree", ""))):
        raise ValueError("manifest does not identify expected exact commit")
    entries = manifest["files"]
    if not isinstance(entries, dict) or not required(role) <= entries.keys():
        raise ValueError("missing required artifact entries")
    for path, entry in entries.items():
        checked_path(path)
        if (not HEX40.fullmatch(entry.get("blob", "")) or not HEX64.fullmatch(entry.get("sha256", ""))
                or entry.get("mode") not in ("100644", "100755")
                or type(entry.get("size")) is not int or entry["size"] < 0):
            raise ValueError("invalid manifest entry: " + path)
    archive = bundle / "artifact.tar"
    if digest(archive) != manifest.get("archive_sha256"):
        raise ValueError("artifact archive digest mismatch")
    if destination.exists():
        raise ValueError("destination must be new and isolated")
    destination.parent.mkdir(parents=True, exist_ok=True)
    temp = Path(tempfile.mkdtemp(prefix=".verified-artifact-", dir=destination.parent))
    try:
        inspect(archive, entries, temp)
        if destination.exists():
            raise ValueError("destination appeared during verification")
        temp.rename(destination)
    except BaseException:
        shutil.rmtree(temp)
        raise
    return {"commit": expected_commit, "role": role, "tree": manifest["tree"], "files": len(entries),
            "archive_sha256": manifest["archive_sha256"], "manifest_sha256": expected_manifest}


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="operation", required=True)
    p = sub.add_parser("pack")
    p.add_argument("repo", type=Path)
    p.add_argument("commit")
    p.add_argument("out", type=Path)
    p.add_argument("--role", choices=("prior", "candidate"), default="candidate")
    u = sub.add_parser("unpack")
    u.add_argument("bundle", type=Path)
    u.add_argument("commit")
    u.add_argument("manifest_sha256")
    u.add_argument("destination", type=Path)
    u.add_argument("--role", choices=("prior", "candidate"), default="candidate")
    args = parser.parse_args()
    if args.operation == "pack":
        result = pack(args.repo, args.commit, args.out, args.role)
    else:
        result = unpack(args.bundle, args.commit, args.manifest_sha256, args.destination, args.role)
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
