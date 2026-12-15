"""Publish the card feed and versioned recommendation data from Scryfall."""
import argparse
import datetime as dt
import json
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.scryfall.com"
HEADERS = {"User-Agent": "EvercraftCardSync/1.0 (evercrafting.github.io)", "Accept": "application/json"}
EXCLUDED_LAYOUTS = {"art_series", "token", "double_faced_token", "emblem", "planar", "scheme"}


def request(url):
    target = urllib.parse.urlsplit(url)
    if target.scheme != "https" or target.hostname not in {"api.scryfall.com", "data.scryfall.io"}:
        raise ValueError("Unexpected Scryfall response URL")
    return urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=45)


def get_json(url):
    with request(url) as response:
        return json.load(response)


def search(query):
    url = API + "/cards/search?" + urllib.parse.urlencode({
        "q": query, "unique": "prints", "order": "released", "dir": "desc"
    })
    visited = set()
    while url:
        if url in visited or len(visited) >= 100:
            raise ValueError("Scryfall pagination did not complete")
        visited.add(url)
        page = get_json(url)
        yield from page["data"]
        url = page["next_page"] if page["has_more"] else None
        if url:
            time.sleep(0.15)


def date(value):
    try:
        return dt.date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def preview_row(card, today):
    revealed = (card.get("preview") or {}).get("previewed_at")
    oracle, name = card["oracle_id"], card["name"]
    released = date(card["released_at"])
    faces = card.get("card_faces") or []
    front = faces[0] if faces else card
    return {
        "id": "preview:" + oracle,
        "status": "revealed",
        "set": {"code": card["set"], "name": card["set_name"]},
        "released": released.isoformat(),
        "rel_state": "confirmed",
        "pv": {"previewed_at": revealed or (released.isoformat() if released <= today else "")},
        "card": {
            "n": name, "layout": card["layout"],
            "faces": [{"n": face["name"], "tl": face.get("type_line", ""),
                       "mc": face.get("mana_cost", ""), "ot": face.get("oracle_text", "")}
                      for face in faces],
            "oid": oracle, "sid": card["id"], "tl": card["type_line"],
            "mc": front.get("mana_cost", ""), "mv": card.get("cmc", 0),
            "ot": card.get("oracle_text") or "\n".join(face.get("oracle_text", "") for face in faces),
            "ci": card["color_identity"], "kw": card.get("keywords", []),
            "gc": bool(card.get("game_changer")), "uri": card["scryfall_uri"],
            "cn": card["collector_number"], "reprint": False,
            "legal": "pending_release" if released > today else card["legalities"]["commander"],
        },
    }


RECENT_DAYS = 30


def card_changes(cards, today):
    previews, printings = {}, {}
    earliest = today - dt.timedelta(days=RECENT_DAYS - 1)
    for card in cards:
        released = date(card.get("released_at"))
        if (not released or released < earliest or not card.get("oracle_id")
                or "paper" not in card.get("games", []) or card.get("layout") in EXCLUDED_LAYOUTS):
            continue
        if card.get("reprint"):
            if released <= today:
                key = card["set"], card["collector_number"]
                printings[key] = [card["name"], card["oracle_id"], *key, card["released_at"],
                                  card.get("finishes", []), card.get("promo_types", []), card["scryfall_uri"], card["id"],
                                  card.get("illustration_id") or (card.get("card_faces") or [{}])[0].get("illustration_id")]
            continue
        if released > today:
            revealed = date((card.get("preview") or {}).get("previewed_at"))
            if not revealed or revealed > today:
                continue
        oracle = card["oracle_id"]
        candidate = preview_row(card, today)
        previous = previews.get(oracle)
        if previous is None or (candidate["released"], candidate["card"]["sid"]) < (
                previous["released"], previous["card"]["sid"]):
            previews[oracle] = candidate
    return {
        "schema": 1, "asOf": today.isoformat(),
        "previews": sorted(previews.values(), key=lambda row: row["id"]),
        "prints": [printings[key] for key in sorted(printings)],
    }


def write_json(path, payload):
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def refresh_catalog(output):
    meta = get_json(API + "/bulk-data/oracle-cards")
    timestamp = dt.datetime.fromisoformat(meta["updated_at"]).astimezone(dt.timezone.utc)
    revision = timestamp.strftime("%Y%m%d%H%M%S")
    catalog = output / "catalog" / revision
    manifest = output / "catalog.json"
    previous = json.loads(manifest.read_text())["revision"] if manifest.exists() else None
    if previous == revision and all((catalog / f"upgrade-catalog-{i}.bin").exists() for i in range(6)):
        return
    with tempfile.TemporaryDirectory() as scratch:
        snapshot = Path(scratch) / "oracle.jsonl.gz"
        with request(meta["jsonl_download_uri"]) as response, snapshot.open("wb") as target:
            while chunk := response.read(1024 * 1024):
                target.write(chunk)
        subprocess.run([sys.executable, str(ROOT / "scripts/build-upgrade-catalog.py"),
                        str(snapshot), str(catalog)], check=True)
    write_json(manifest, {"schema": 1, "revision": revision})
    # Keep the previous revision available to clients already downloading it.
    for directory in catalog.parent.iterdir():
        if directory.name not in {revision, previous}:
            for shard in directory.glob("upgrade-catalog-*.bin"):
                shard.unlink()
            directory.rmdir()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--daily", action="store_true")
    parser.add_argument("--fixture", type=Path)
    parser.add_argument("--date", type=dt.date.fromisoformat)
    args = parser.parse_args()
    today = args.date or dt.datetime.now(ZoneInfo("America/Chicago")).date()
    if args.fixture:
        cards = json.loads(args.fixture.read_text())
    else:
        cards = search(f"game:paper date>={today - dt.timedelta(days=RECENT_DAYS - 1)}")
    feed = card_changes(cards, today)
    if not args.fixture and not feed["previews"] and not feed["prints"]:
        raise ValueError("Empty feed. The published copy was not replaced.")
    args.output.mkdir(parents=True, exist_ok=True)
    if args.daily:
        refresh_catalog(args.output)
    write_json(args.output / "releases.json", feed)
    print(f"Prepared {len(feed['previews'])} card releases and {len(feed['prints'])} new printings")


if __name__ == "__main__":
    main()
