"""Bounded, incremental geometry analysis of already-admitted artwork sources.

No new source approval, image publishing, account data, credential, or scheduler.
The same checked-in JS subject sampler is used by the installed client.
"""
import hashlib
import http.client
import json
import re
import shutil
import subprocess
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "commander-framing.js"
SCHEMA = 1
MAX_ROWS = 25_000
MAX_IMAGE = 8 * 1024 * 1024
MAX_ATTEMPTS = 120
MAX_SECONDS = 70
RECHECK_DAYS = 120
SHA = re.compile(r"[a-f0-9]{64}\Z")
SOURCE = re.compile(r"https://cards\.scryfall\.io/(art|art_crop)/front/([a-f0-9])/([a-f0-9])/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.(webp|jpg)\Z")


def source_id(url):
    match = SOURCE.fullmatch(url) if isinstance(url, str) else None
    if not match:
        return None
    kind, a, b, printing, ext = match.groups()
    return printing if printing[:2] == a + b and (kind, ext) in {("art", "webp"), ("art_crop", "jpg")} else None


def approved_sources(manifest):
    """Only exact URLs in the existing protected catalog; no guessed variants."""
    sources = {}
    for row in manifest.get("assets", {}).values():
        url, digest = row.get("url"), row.get("sha256")
        if source_id(url) and isinstance(digest, str) and SHA.fullmatch(digest):
            if url in sources and sources[url] != digest:
                raise ValueError("Conflicting reviewed artwork source digest")
            sources[url] = digest
    for printing, row in manifest.get("providerFallbacks", {}).items():
        url = row.get("url")
        if source_id(url) == printing and printing not in manifest.get("printings", {}):
            sources.setdefault(url, None)
    if len(sources) > MAX_ROWS:
        raise ValueError("Oversized artwork framing roster")
    return sources


def valid_frame(frame):
    def number(x, low, high):
        return type(x) in (int, float) and low <= x <= high

    def box(x):
        return isinstance(x, list) and len(x) == 4 and all(number(v, 0, 1) for v in x) and x[0] < x[2] and x[1] < x[3]

    return frame is True or (isinstance(frame, dict)
        and set(frame) <= {"x", "y", "w", "h", "z", "subject", "head"}
        and all(number(frame.get(k), lo, hi) for k, lo, hi in (
            ("x", .025, .975), ("y", .025, .975), ("w", .15, 1), ("h", .15, 1), ("z", 1, 1.18)))
        and all(box(frame[k]) for k in ("subject", "head") if k in frame))


def valid_row(row, expected, day):
    return (isinstance(row, list) and len(row) == 5 and isinstance(row[0], str)
            and SHA.fullmatch(row[0]) and (expected is None or row[0] == expected)
            and all(type(v) is int and 40 <= v <= 10_000 for v in row[1:3])
            and type(row[3]) is int and 0 <= row[3] <= day and valid_frame(row[4]))


def engine_revision():
    # Change the prefix when sampling/decoder semantics change independently.
    return hashlib.sha256(b"rgba40-box-v1\0" + ENGINE.read_bytes()).hexdigest()


def retained_frames(manifest, prior, revision, day):
    """Retain only current source identities, current engine and sane records."""
    sources = approved_sources(manifest)
    previous = prior.get("framing", {}) if isinstance(prior, dict) else {}
    if (not isinstance(previous, dict) or previous.get("schema") != SCHEMA
            or previous.get("algorithm") != revision or not isinstance(previous.get("rows"), dict)):
        previous = {}
    rows = {url: row for url, row in previous.get("rows", {}).items()
            if url in sources and valid_row(row, sources[url], day)}
    cursor = previous.get("cursor", "")
    return {"schema": SCHEMA, "algorithm": revision, "cursor": cursor if source_id(cursor) else "", "rows": rows}


def decoder_command():
    """Support both ImageMagick 7 and the older ImageMagick 6 CLI."""
    return shutil.which("magick") or shutil.which("convert")


def decode_sample(data, url):
    """Decode one bounded JPEG/WebP, only emit dimensions + 40x40 RGBA.

    Use the existing publisher's verified ImageMagick CLI; no external model or
    service. Never pipe arbitrary paths or formats to it.
    """
    jpeg = url.endswith(".jpg")
    if not (data.startswith(b"\xff\xd8\xff") if jpeg else data[:4] == b"RIFF" and data[8:12] == b"WEBP"):
        raise ValueError("Unexpected artwork encoding")
    decoder = decoder_command()
    if not decoder:
        raise FileNotFoundError("ImageMagick decoder unavailable")
    cmd = [decoder, "-limit", "thread", "1", "-limit", "memory", "64MiB", "-limit", "map", "64MiB",
           "-limit", "disk", "0", "-limit", "width", "10000", "-limit", "height", "10000",
           "jpg:-" if jpeg else "webp:-", "-auto-orient", "-format", "%w %h\n", "-write", "info:-",
           "-filter", "Box", "-resize", "40x40!", "-alpha", "on", "-depth", "8", "rgba:-"]
    result = subprocess.run(cmd, input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=5)
    dimensions, separator, pixels = result.stdout.partition(b"\n")
    if not separator or len(pixels) != 40 * 40 * 4 or not re.fullmatch(rb"[0-9]{2,5} [0-9]{2,5}", dimensions):
        raise ValueError("Unexpected artwork sample")
    width, height = map(int, dimensions.split())
    if not 40 <= width <= 10_000 or not 40 <= height <= 10_000:
        raise ValueError("Artwork dimensions out of bounds")
    # Reuse the actual deterministic subject sampler, including conservative
    # handling of rival/ambiguous subjects; true is a completed low-confidence fit.
    js = "const F=require(process.argv[1]),fs=require('node:fs');const b=fs.readFileSync(0);const p=F.raster(b,40,40);process.stdout.write(JSON.stringify(F.sample(p)||true));"
    result = subprocess.run(["node", "-e", js, str(ENGINE)], input=pixels, stdout=subprocess.PIPE,
                            stderr=subprocess.DEVNULL, check=True, timeout=5)
    frame = json.loads(result.stdout)
    if not valid_frame(frame):
        raise ValueError("Malformed artwork sample result")
    return width, height, frame


def analyze_source(url, expected, day, request, decode=decode_sample):
    if not source_id(url):
        raise ValueError("Unapproved artwork source")
    with request(url) as response:
        if response.geturl() != url or response.status != 200 or response.headers.get_content_type() != (
                "image/jpeg" if url.endswith(".jpg") else "image/webp"):
            raise ValueError("Unexpected artwork image response")
        if response.headers.get("Content-Encoding", "identity") != "identity":
            raise ValueError("Unexpected artwork transfer encoding")
        length = response.headers.get("Content-Length")
        if length is not None and (not length.isdecimal() or not 0 < int(length) <= MAX_IMAGE):
            raise ValueError("Artwork image exceeds transfer limit")
        data = response.read(MAX_IMAGE + 1)
        if not data or len(data) > MAX_IMAGE or length is not None and len(data) != int(length):
            raise ValueError("Incomplete or oversized artwork image")
    digest = hashlib.sha256(data).hexdigest()
    if expected is not None and digest != expected:
        raise ValueError("Reviewed artwork digest changed")
    width, height, frame = decode(data, url)
    row = [digest, width, height, day, frame]
    if not valid_row(row, expected, day):
        raise ValueError("Invalid frame result")
    return row


def advance_frames(manifest, request, *, day=None, revision=None, clock=time.monotonic,
                   sleep=time.sleep, max_attempts=MAX_ATTEMPTS, max_seconds=MAX_SECONDS, analyze=analyze_source):
    """Fair cursor, bounded partial batch; failures cannot starve later sources."""
    day = int(time.time() // 86400) if day is None else day
    revision = engine_revision() if revision is None else revision
    sources = approved_sources(manifest)
    result = retained_frames(manifest, manifest, revision, day)
    rows, cursor = result["rows"], result["cursor"]
    # Missing first, then periodically revalidate mutable exact provider URLs.
    missing = sorted(url for url in sources if url not in rows)
    stale = sorted(url for url, row in rows.items() if sources[url] is None and day - row[3] >= RECHECK_DAYS)
    def rotate(items):
        return [url for url in items if url > cursor] + [url for url in items if url <= cursor]
    work = rotate(missing) + rotate(stale)
    start = clock()
    attempted = failed = 0
    for url in work:
        if attempted >= max_attempts or clock() - start >= max_seconds:
            break
        result["cursor"] = url
        attempted += 1
        try:
            row = analyze(url, sources[url], day, request)
            if not valid_row(row, sources[url], day):
                raise ValueError("Invalid analyzer result")
            rows[url] = row
        except (ValueError, OSError, http.client.HTTPException, subprocess.SubprocessError):
            # Keep last-good geometry on temporary transport/decoder errors.
            failed += 1
        # Existing provider contract: no burst requests or retry loop.
        sleep(.12)
    return result, {"eligibleSources": len(sources), "analyzed": len(rows), "attempted": attempted, "failed": failed}
