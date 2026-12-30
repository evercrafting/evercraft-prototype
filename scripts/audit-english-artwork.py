#!/usr/bin/env python3
"""Read-only inventory of a complete Scryfall All Cards snapshot.

The exclusion manifest is for general artwork discovery ONLY. It is not an
ID migration, a deletion instruction, evidence that a specific set has an
English printing, or authorization to change a saved printing.
"""
import argparse
import collections
import datetime
import gzip
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

UUID = re.compile(r"^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$")
LANG = re.compile(r"^[a-z]{2,8}$")
MAX_ROWS = 2_000_000
MAX_LINE = 1_000_000
MAX_SOURCE_BYTES = 600_000_000

def uuid(value):
    return isinstance(value, str) and UUID.fullmatch(value) is not None

def usable_scan(images, exact, face):
    if not isinstance(images, dict):
        return False
    for size in ("normal", "large"):
        value = images.get(size)
        if not isinstance(value, str):
            continue
        uri = urlsplit(value)
        if (uri.scheme == "https" and uri.netloc == "cards.scryfall.io"
                and uri.path == f"/{size}/{face}/{exact[0]}/{exact[1]}/{exact}.jpg"):
            return True
    return False

def artwork_identity(card):
    """Verified, ordered artwork of the same Oracle card; unknown is NOT unique."""
    exact, oracle = card.get("id"), card.get("oracle_id")
    if not uuid(exact) or not uuid(oracle):
        return None
    if card.get("image_status") not in ("highres_scan", "lowres"):
        return None
    faces = card.get("card_faces")
    if faces is not None:
        if (not isinstance(faces, list) or not faces or
                any(not isinstance(face, dict) for face in faces)):
            return None
        ids = tuple(face.get("illustration_id") for face in faces)
        if not all(uuid(art) for art in ids):
            return None
    else:
        ids = (card.get("illustration_id"),)
        if not all(uuid(art) for art in ids):
            return None
    if card.get("image_uris"):
        if not usable_scan(card["image_uris"], exact, "front"):
            return None
    elif (not faces or len(faces) != 2 or
          not all(usable_scan(face.get("image_uris"), exact, side)
                  for face, side in zip(faces, ("front", "back")))):
        return None
    return oracle, ids

def rank(card):
    # Stable across input ordering. Prefer a verified high-resolution scan,
    # then an older released edition (minimizes replacing existing artwork
    # when a newer equivalent foreign printing is added).
    return (card["quality"] != "highres_scan", card["released"], card["lang"], card["id"])

def summarize(records):
    seen = set()
    english = {}
    foreign = collections.defaultdict(list)
    by_language = collections.defaultdict(collections.Counter)
    sets = collections.defaultdict(collections.Counter)
    exclusions = []
    source_rows = 0
    eligible_bytes = 0
    for card, size in records:
        source_rows += 1
        exact, lang = card.get("id"), card.get("lang")
        if not uuid(exact) or exact in seen:
            raise ValueError("Missing/duplicate provider exact ID")
        seen.add(exact)
        if not isinstance(lang, str) or not LANG.fullmatch(lang):
            raise ValueError("Malformed provider language")
        games = card.get("games")
        if not isinstance(games, list):
            raise ValueError("Missing provider games")
        if "paper" not in games:
            continue
        set_code = card.get("set")
        if not isinstance(set_code, str) or not set_code:
            raise ValueError("Missing provider set")
        released = card.get("released_at")
        try:
            datetime.date.fromisoformat(released)
        except (ValueError, TypeError):
            released = "9999-12-31"
        count = by_language[lang]
        count["before"] += 1
        count["bytesBefore"] += size
        eligible_bytes += size
        sets[set_code]["before"] += 1
        key = artwork_identity(card)
        row = {"id": exact, "lang": lang, "set": set_code, "released": released,
               "quality": card.get("image_status"), "size": size}
        if lang == "en":
            count["englishRetained"] += 1
            count["bytesAfter"] += size
            sets[set_code]["after"] += 1
            if key is not None:
                # Prefer the best English scan in the full historical source.
                if key not in english or rank(row) < rank(english[key]):
                    english[key] = row
        elif key is not None:
            foreign[key].append(row)
        else:
            count["unresolvedRetained"] += 1
            count["bytesAfter"] += size
            sets[set_code]["after"] += 1
    for identity, rows in foreign.items():
        target = english.get(identity)
        reason = "english-artwork"
        if target is None:
            target = min(rows, key=rank)
            reason = "foreign-artwork-representative"
            by_language[target["lang"]]["exclusiveRetained"] += 1
            by_language[target["lang"]]["bytesAfter"] += target["size"]
            sets[target["set"]]["after"] += 1
        for row in rows:
            if row["id"] == target["id"]:
                continue
            count = by_language[row["lang"]]
            count["excludedEnglishEquivalent" if reason == "english-artwork"
                  else "excludedForeignEquivalent"] += 1
            sets[row["set"]][reason] += 1
            exclusions.append({"id": row["id"], "set": row["set"], "lang": row["lang"],
                               "representative": target["id"], "representativeSet": target["set"],
                               "representativeLang": target["lang"],
                               "released": row["released"], "representativeReleased": target["released"],
                               "reason": reason, "oracle": identity[0], "illustrations": identity[1]})
    totals = collections.Counter()
    for count in by_language.values():
        count["after"] = count["englishRetained"] + count["exclusiveRetained"] + count["unresolvedRetained"]
        assert count["before"] == count["after"] + count["excludedEnglishEquivalent"] + count["excludedForeignEquivalent"]
        totals.update(count)
    assert totals["bytesBefore"] == eligible_bytes
    assert totals["before"] - totals["after"] == len(exclusions)
    return {
        "sourceRows": source_rows, "paper": dict(totals),
        "languages": {lang: dict(by_language[lang]) for lang in sorted(by_language)},
        "sets": {code: dict(sets[code]) for code in sorted(sets)},
        "verifiedEnglishArtworkGroups": len(english),
        "verifiedForeignOnlyArtworkGroups": sum(key not in english for key in foreign),
    }, sorted(exclusions, key=lambda row: row["id"])

def snapshot_records(path):
    with gzip.open(path, "rb") as source:
        i = 0
        while line := source.readline(MAX_LINE + 1):
            i += 1
            if i > MAX_ROWS or len(line) > MAX_LINE or not line.endswith(b"\n"):
                raise ValueError("Snapshot exceeds bounds or has incomplete JSONL record")
            card = json.loads(line)
            if not isinstance(card, dict) or card.get("object") != "card":
                raise ValueError("Unexpected source row")
            yield card, len(line)
        if not i:
            raise ValueError("Empty source snapshot")

def audit(snapshot, metadata):
    meta = json.loads(metadata.read_text(encoding="utf-8"))
    uri = urlsplit(meta.get("jsonl_download_uri", ""))
    if (meta.get("type") != "all_cards" or meta.get("object") != "bulk_data" or
            uri.scheme != "https" or uri.netloc != "data.scryfall.io" or
            not re.fullmatch(r"/all-cards/all-cards-[0-9]{14}\.jsonl\.gz", uri.path) or
            not isinstance(meta.get("compressed_size"), int) or
            snapshot.stat().st_size != meta["compressed_size"] or
            not 0 < snapshot.stat().st_size <= MAX_SOURCE_BYTES):
        raise ValueError("Not a complete declared Scryfall All Cards snapshot")
    stamp = datetime.datetime.fromisoformat(meta["updated_at"])
    if stamp.tzinfo is None:
        raise ValueError("Unverified source timestamp")
    with snapshot.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    report, exclusions = summarize(snapshot_records(snapshot))
    report.update({"schema": 1, "mode": "read-only-discovery-projection",
                   "source": {"uri": meta["jsonl_download_uri"], "updatedAt": meta["updated_at"],
                              "compressedBytes": meta["compressed_size"], "sha256": digest}})
    if report["sourceRows"] < 100_000 or report["paper"]["before"] < 100_000:
        raise ValueError("Implausibly small full catalog")
    return report, exclusions

def discovery_index(report, exclusions, destination):
    """Build bounded, set-scoped browse exclusions; never change an exact record.

    This is an inactive candidate artifact. The consumer must verify revision,
    SHA-256, expected set/shape, freshness and the complete shard before using
    it. Stale/offline/missing coverage is unresolved, not a deletion signal.
    """
    source = report["source"]
    stamp = datetime.datetime.fromisoformat(source["updatedAt"])
    today = stamp.astimezone(ZoneInfo("America/Chicago")).date().isoformat()
    by_set = collections.defaultdict(list)
    seen = set()
    for row in exclusions:
        code, exact = row["set"], row["id"]
        if not re.fullmatch(r"[a-z0-9]{2,12}", code) or not uuid(exact) or exact in seen:
            raise ValueError("Invalid or duplicate discovery exclusion")
        seen.add(exact)
        if row["id"] == row["representative"]:
            raise ValueError("Self-exclusion is forbidden")
        by_set[code].append(row)
    if len(seen) != report["paper"]["before"] - report["paper"]["after"]:
        raise ValueError("Projection count does not reconcile")
    destination.mkdir(exist_ok=False)
    root = {"schema": 1, "source": source, "asOf": today, "sets": {}}
    for code, rows in sorted(by_set.items()):
        ids = sorted(row["id"] for row in rows)
        # A future English scan may be fine in an all-art gallery, but must
        # not remove a released foreign printing from a released-only view.
        deferred = sorted(row["id"] for row in rows
                          if row["representativeReleased"] > today)
        payload = (json.dumps({"schema": 1, "set": code, "sourceSha256": source["sha256"],
                               "exclude": ids, "deferInReleased": deferred},
                              separators=(",", ":")) + "\n").encode()
        if len(payload) > 2 * 1024 * 1024:
            raise ValueError("Discovery shard exceeds transport bound")
        (destination / (code + ".json")).write_bytes(payload)
        root["sets"][code] = {"count": len(ids), "bytes": len(payload),
                             "sha256": hashlib.sha256(payload).hexdigest()}
    # No root index until every shard was generated. A failed partial build is
    # never a valid index and must not replace a prior verified publication.
    (destination / "index.json").write_text(
        json.dumps(root, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8")
    return root


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("metadata", type=Path)
    parser.add_argument("--report", required=True, type=Path)
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--index-dir", type=Path, help="Optional inactive per-set browse projection")
    args = parser.parse_args()
    if len({p.resolve() for p in [args.snapshot,args.metadata,args.report,args.manifest]}) != 4:
        parser.error("Inputs and output files must be distinct")
    report, exclusions = audit(args.snapshot, args.metadata)
    # Never overwrite any existing file, nor touch the provider/production.
    if args.manifest.exists() or args.report.exists() or (args.index_dir and args.index_dir.exists()):
        parser.error("Audit destinations must not already exist")
    with args.manifest.open("x", encoding="utf-8") as out:
        json.dump({"schema": 1, "mode": report["mode"], "source": report["source"],
                   "exclusions": exclusions}, out, separators=(",", ":"))
        out.write("\n")
    with args.report.open("x", encoding="utf-8") as out:
        json.dump(report, out, indent=2, sort_keys=True)
        out.write("\n")
    if args.index_dir:
        discovery_index(report, exclusions, args.index_dir)
    print(json.dumps({k: report[k] for k in ("sourceRows", "paper", "verifiedEnglishArtworkGroups",
                                            "verifiedForeignOnlyArtworkGroups")}, sort_keys=True))

if __name__ == "__main__":
    main()
