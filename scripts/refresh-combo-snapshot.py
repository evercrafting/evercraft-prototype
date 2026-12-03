"""Reproduce the reviewed partial snapshot from Commander Spellbook variant IDs."""
import argparse
import hashlib
import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
IDS = ["1274-3693", "628-1495", "690-3966", "2577-2842-5670",
       "1274-2086-2292", "1274-2290", "1864-3519", "4821-5261"]

def normalize(variant):
    uses = variant["uses"]
    results = [x["feature"]["name"] for x in variant["produces"]
               if x["feature"]["name"].startswith("Infinite ")]
    if not results or not variant["legalities"]["commander"] or not all(
            use["card"]["oracleId"] for use in uses):
        raise ValueError(f"{variant['id']} no longer qualifies for review")
    parts = []
    for use in uses:
        card = use["card"]
        parts.append(dict(name=card["name"], oracleId=card["oracleId"],
                          quantity=use["quantity"], commander=use["mustBeCommander"],
                          zones=use["zoneLocations"], face=use["usedFace"],
                          states={key: use[key] for key in (
                              "exileCardState", "libraryCardState", "graveyardCardState",
                              "battlefieldCardState") if use[key]}))
    prerequisites = [variant[key].strip() for key in ("manaNeeded", "easyPrerequisites",
                     "notablePrerequisites") if variant[key].strip()]
    prerequisites += [str(x["quantity"])+" × "+x["feature"]["name"] for x in variant["requires"]]
    return dict(id=variant["id"], cards=[p["name"] for p in parts], parts=parts,
                prerequisites=prerequisites, detail="; ".join(results),
                source=f"https://commanderspellbook.com/combo/{variant['id']}/")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", required=True, help="UTC snapshot date")
    parser.add_argument("--source-dir", type=pathlib.Path, help="Previously captured API responses")
    args = parser.parse_args()
    records = []
    for id in IDS:
        if args.source_dir:
            raw = (args.source_dir / f"{id}.json").read_bytes()
        else:
            request = urllib.request.Request(f"https://backend.commanderspellbook.com/variants/{id}/",
                                             headers={"User-Agent": "EverCraft snapshot audit"})
            with urllib.request.urlopen(request, timeout=20) as response:
                raw = response.read()
        record = normalize(json.loads(raw))
        if record["id"] != id:
            raise ValueError("Unexpected variant identity")
        record["sourceSha256"] = hashlib.sha256(raw).hexdigest()
        records.append(record)
    target = ROOT / "data5.js"
    prefix, marker, tail = target.read_text().partition("// BEGIN REVIEWED COMBO SNAPSHOT\n")
    if not marker:
        raise ValueError("Snapshot marker is missing")
    _, end, suffix = tail.partition("// END REVIEWED COMBO SNAPSHOT")
    if not end:
        raise ValueError("Snapshot end marker is missing")
    data = json.dumps(dict(date=args.date, variants=records), ensure_ascii=False, indent=2)
    target.write_text(prefix + marker + "window.EC5.comboSnapshot = " + data + ";\n" + end + suffix)

if __name__ == "__main__":
    main()
