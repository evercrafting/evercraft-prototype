#!/usr/bin/env python3
"""Read-only verifier of a retained GitHub Pages ZIP. No extraction or deployment.
Pins must come from independently verified protected deployment records, not
from arbitrary operator input. Passing this check is NOT production admission.
"""
import argparse
import base64
import hashlib
import json
import pathlib
import re
import tarfile
import zipfile
from urllib.parse import urlsplit

MAX_ARCHIVE = 512 * 1024 * 1024
MAX_ENTRIES = 20000
MAX_FILE = 256 * 1024 * 1024
HEX = re.compile(r"^[a-f0-9]{64}$")

def require(condition, reason):
    if not condition:
        raise ValueError(reason)

def safe_name(name, directory=False):
    require(isinstance(name, str) and "\\" not in name and not any(ord(c) < 32 for c in name), "invalid archive path")
    if name in (".", "./") and directory:
        return ""
    if name.startswith("./"):
        name = name[2:]
    if directory:
        name = name.rstrip("/")
    parts = name.split("/")
    require(name and not name.startswith("/") and all(x not in ("", ".", "..") for x in parts), "unsafe archive path")
    return name

def no_duplicates(items):
    result = {}
    for key, val in items:
        require(key not in result, "duplicate integrity key")
        result[key] = val
    return result

def verify(path, archive_sha, index_sha, sw_sha, *, minimum_pins=100):
    for pin in (archive_sha, index_sha, sw_sha):
        require(isinstance(pin, str) and HEX.fullmatch(pin), "invalid independently pinned digest")
    path = pathlib.Path(path)
    require(0 < path.stat().st_size <= MAX_ARCHIVE, "invalid zip size")
    with path.open("rb") as f:
        require(hashlib.file_digest(f, "sha256").hexdigest() == archive_sha, "archive SHA-256 mismatch")
    digests = {}
    files_and_dirs = set()
    worker = None
    with zipfile.ZipFile(path) as z:
        members = z.infolist()
        require(len(members) == 1 and members[0].filename == "artifact.tar" and 0 < members[0].file_size <= MAX_ARCHIVE, "unexpected ZIP contents")
        with z.open(members[0]) as stream, tarfile.open(fileobj=stream, mode="r|") as tar:
            total = 0
            for item in tar:
                require(len(files_and_dirs) < MAX_ENTRIES and (item.isdir() or item.isreg()), "invalid archive member type or count")
                name = safe_name(item.name, item.isdir())
                require(name not in files_and_dirs, "duplicate archive path")
                files_and_dirs.add(name)
                if item.isdir():
                    continue
                total += item.size
                require(0 <= item.size <= MAX_FILE and total <= MAX_ARCHIVE, "archive payload too large")
                reader = tar.extractfile(item)
                if name == "sw.js":
                    require(item.size <= 1024 * 1024, "service worker too large")
                    worker = reader.read()
                    value = hashlib.sha256(worker)
                else:
                    value = hashlib.file_digest(reader, "sha256")
                digests[name] = value.hexdigest()
    for name in digests:
        require(not any("/".join(name.split("/")[:i]) in digests for i in range(1, len(name.split("/")))), "file/directory collision")
    require(digests.get("index.html") == index_sha and digests.get("sw.js") == sw_sha, "shell or worker digest mismatch")
    require(worker is not None, "missing service worker")
    match = re.findall(rb"const SHELL_INTEGRITY = (\{[\s\S]*?\n\});", worker)
    require(len(match) == 1, "missing or ambiguous shell integrity manifest")
    manifest = json.loads(match[0], object_pairs_hook=no_duplicates)
    require(isinstance(manifest, dict) and len(manifest) >= minimum_pins and "./" in manifest and "index.html" in manifest, "incomplete shell manifest")
    for key, digest in manifest.items():
        url = urlsplit(key)
        require(not url.scheme and not url.netloc and not url.fragment and "%" not in url.path, "invalid pinned URL")
        name = "index.html" if url.path == "./" else safe_name(url.path)
        expected = digests.get(name)
        require(expected is not None and digest == "sha256-" + base64.b64encode(bytes.fromhex(expected)).decode(), "pinned shell asset mismatch: " + key)
    return {"archive_sha256": archive_sha, "index_sha256": index_sha, "sw_sha256": sw_sha, "files": len(digests), "integrity_pins": len(manifest), "stable_eligible": False}

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("zip")
    p.add_argument("--archive-sha", required=True)
    p.add_argument("--index-sha", required=True)
    p.add_argument("--sw-sha", required=True)
    a = p.parse_args()
    print(json.dumps(verify(a.zip, a.archive_sha, a.index_sha, a.sw_sha), sort_keys=True))
