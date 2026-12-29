"""Publish the card feed and versioned recommendation data from Scryfall."""
import argparse
import gzip
import shutil
import datetime as dt
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.scryfall.com"
HEADERS = {"User-Agent": "EvercraftCardSync/1.0 (evercrafting.github.io)", "Accept": "application/json"}
EXCLUDED_LAYOUTS = {"art_series", "token", "double_faced_token", "emblem", "planar", "scheme"}


def request(url, *, body=None):
    target = urllib.parse.urlsplit(url)
    if target.scheme != "https" or target.hostname not in {"api.scryfall.com", "data.scryfall.io"}:
        raise ValueError("Unexpected Scryfall response URL")
    headers = HEADERS if body is None else {**HEADERS, "Content-Type": "application/json"}
    return urllib.request.urlopen(urllib.request.Request(url, data=body, headers=headers), timeout=45)


class SearchPage(dict):
    """Provider JSON with separately captured, bounded response metadata."""


def get_json(url):
    with request(url) as response:
        data = json.load(response)
        if urllib.parse.urlsplit(url).path == "/cards/search" and isinstance(data, dict):
            age = response.headers.get("Age", "")
            page = SearchPage(data)
            page.cache_age_seconds = int(age) if re.fullmatch(r"[0-9]{1,7}", age) else None
            return page
        return data


class SearchWindowChanged(ValueError):
    """The provider changed a paginated result while it was being read."""


class SearchBudget:
    # Page/attempt/shard requests share one cap and pace; no new service.
    MAX_REQUESTS = 48

    def __init__(self):
        self.requests = 0

    def before_request(self):
        if self.requests >= self.MAX_REQUESTS:
            raise ValueError("Scryfall search exceeded its bounded request budget")
        if self.requests:
            time.sleep(0.15)
        self.requests += 1


def search(query, *, recovery_day=None):
    # Buffer and verify each scan. Never forward rows from an incomplete scan.
    budget = SearchBudget()
    try:
        accepted = list(_search_pages(query, budget))
    except SearchWindowChanged as error:
        print(f"{error}; restarting at page one", file=sys.stderr)
        time.sleep(2)
        try:
            accepted = list(_search_pages(query, budget))
        except SearchWindowChanged as retry_error:
            if recovery_day is None:
                raise
            print(f"{retry_error}; trying three disjoint date windows", file=sys.stderr)
            accepted = _recover_search_dates(recovery_day, budget)
    yield from accepted


def _confirmed_no_search_matches(exc):
    # An empty, internally constructed date shard can legitimately be a
    # Scryfall 404. Do not interpret CDN/proxy errors, unrecognized messages,
    # parser warnings or a 404 after page one as empty data.
    if exc.code != 404:
        return False
    with exc:
        raw = exc.read(8193)
    if len(raw) > 8192:
        return False
    try:
        body = json.loads(raw)
    except (ValueError, UnicodeError):
        return False
    return (isinstance(body, dict) and body.get("object") == "error"
            and body.get("code") == "not_found" and body.get("status") == 404
            and not body.get("warnings") and isinstance(body.get("details"), str)
            and body["details"].startswith("Your query didn’t match any cards."))


def _recover_search_dates(today, budget):
    floor = today - dt.timedelta(days=PRINTING_DAYS - 1)
    midpoint = floor + (today - floor) // 2
    # This is an exact partition of the original lower-bounded query. The
    # final range has no upper limit, preserving future preview visibility.
    windows = [(floor, midpoint), (midpoint + dt.timedelta(days=1), today),
               (today + dt.timedelta(days=1), None)]
    accepted, seen = [], set()
    for lower, upper in windows:
        window = (f"game:paper date>={lower} date<={upper}" if upper
                  else f"game:paper date>{today}")
        print(f"Checking Scryfall release window {lower} to {upper or 'open'}", file=sys.stderr)
        for row in _search_pages(window, budget, allow_initial_empty=True):
            released = date(row.get("released_at"))
            if not released or released < lower or (upper is not None and released > upper):
                raise ValueError("Scryfall returned a printing outside its date window")
            if row["id"] in seen:
                raise ValueError("Scryfall repeated an exact printing across date windows")
            seen.add(row["id"])
            accepted.append(row)
    return accepted


def _search_pages(query, budget, *, allow_initial_empty=False):
    url = API + "/cards/search?" + urllib.parse.urlencode({
        "q": query, "unique": "prints", "include_variations": "true", "include_multilingual": "true", "order": "released", "dir": "desc"
    })
    visited, cards_seen = set(), set()
    expected_total, first_cache_age = None, None
    while url:
        if url in visited or len(visited) >= 100:
            raise ValueError("Scryfall pagination did not complete")
        visited.add(url)
        budget.before_request()
        try:
            page = get_json(url)
        except urllib.error.HTTPError as exc:
            if not (allow_initial_empty and len(visited) == 1 and _confirmed_no_search_matches(exc)):
                raise
            return
        total, more, rows = page.get("total_cards"), page.get("has_more"), page.get("data")
        if type(total) is not int or total < 0 or type(more) is not bool or not isinstance(rows, list):
            raise ValueError("Scryfall search page is malformed")
        age = getattr(page, "cache_age_seconds", None)
        if expected_total is None:
            expected_total, first_cache_age = total, age
        if total != expected_total or (more and not rows):
            reason = "total_changed" if total != expected_total else "nonterminal_empty"
            # Only emit validated counts and a bounded Age header. No URL,
            # query, rows, arbitrary response headers or provider strings.
            raise SearchWindowChanged(
                f"Scryfall search changed or returned a partial page: {reason}; "
                f"page={len(visited)} expected_total={expected_total} actual_total={total} "
                f"page_count={len(rows)} has_more={str(more).lower()} "
                f"first_age_s={first_cache_age} page_age_s={age}"
            )
        for row in rows:
            key = row.get("id") if isinstance(row, dict) else None
            if not isinstance(key, str) or not key or key in cards_seen:
                raise ValueError("Scryfall returned a missing or duplicate print ID")
            cards_seen.add(key)
            yield row
        if len(cards_seen) > expected_total or (not more and len(cards_seen) != expected_total):
            raise ValueError("Scryfall search did not return its full result count")
        url = page.get("next_page") if more else None
        if more and (not isinstance(url, str) or not url):
            raise ValueError("Scryfall search did not supply the next page")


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
    # Preserve only actual printed P/T evidence, including MDFC fronts.
    # Ordinary backwards-compatible preview fields; no new provider request.
    def printed_stats(value):
        power, toughness = value.get("power"), value.get("toughness")
        return {"pt": f"{power}/{toughness}"} if power is not None and toughness is not None else {}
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
                       "mc": face.get("mana_cost", ""), "ot": face.get("oracle_text", ""),
                       **printed_stats(face)}
                      for face in faces],
            **printed_stats(front),
            "oid": oracle, "sid": card["id"], "tl": card["type_line"],
            "mc": front.get("mana_cost", ""), "mv": card.get("cmc", 0),
            "ot": card.get("oracle_text") or "\n".join(face.get("oracle_text", "") for face in faces),
            "ci": card["color_identity"], "kw": card.get("keywords", []),
            "gc": bool(card.get("game_changer")), "uri": card["scryfall_uri"],
            "cn": card["collector_number"], "reprint": False,
            "legal": "pending_release" if released > today else card["legalities"]["commander"],
        },
    }


PREVIEW_DAYS = 30
PRINTING_DAYS = 45


def printing_order(row):
    return (-date(row[4]).toordinal(), row[2], row[3], row[10], row[8])


def printing_row(card):
    return [card["name"], card["oracle_id"], card["set"], card["collector_number"], card["released_at"],
            card.get("finishes", []), card.get("promo_types", []), card["scryfall_uri"], card["id"],
            card.get("illustration_id") or (card.get("card_faces") or [{}])[0].get("illustration_id"),
            card.get("lang", "en")]


def verified_printing_art(card):
    # A published scan is independent evidence of a reveal. Some entire sets
    # have no preview metadata; placeholders/missing scans are not evidence.
    if card.get("image_status") not in ("highres_scan", "lowres"):
        return False
    images = card.get("image_uris") or (card.get("card_faces") or [{}])[0].get("image_uris") or {}
    exact = card.get("id")
    if not isinstance(exact, str) or not re.fullmatch(r"[0-9a-f-]{36}", exact):
        return False
    for rendition in ("large", "normal"):
        url = urllib.parse.urlsplit(images.get(rendition) or "")
        if (url.scheme == "https" and url.netloc == "cards.scryfall.io"
                and url.path == f"/{rendition}/front/{exact[0]}/{exact[1]}/{exact}.jpg"):
            return True
    return False


def preview_printing_row(card, today):
    revealed = date((card.get("preview") or {}).get("previewed_at"))
    front = (card.get("card_faces") or [card])[0]
    return printing_row(card) + [
        card["set_name"], revealed.isoformat() if revealed and revealed <= today else "",
        bool(card.get("reprint")), card["layout"], card["type_line"],
        card["color_identity"], front.get("mana_cost", "")
    ]


def card_changes(cards, today):
    previews, printings, preview_printings = {}, {}, {}
    earliest = today - dt.timedelta(days=PRINTING_DAYS - 1)
    preview_floor = today - dt.timedelta(days=PREVIEW_DAYS - 1)
    for card in cards:
        released = date(card.get("released_at"))
        if (not released or released < earliest or not card.get("oracle_id")
                or "paper" not in card.get("games", []) or card.get("layout") in EXCLUDED_LAYOUTS):
            continue
        art = verified_printing_art(card)
        revealed = date((card.get("preview") or {}).get("previewed_at"))
        if released > today and art and not (revealed and revealed > today):
            exact = card["id"]
            if exact in preview_printings:
                raise ValueError("Repeated exact preview printing ID")
            preview_printings[exact] = preview_printing_row(card, today)
        # Every released scan, including original printings and showcase art,
        # is discoverable by exact printing; retain older reprint semantics.
        if released <= today and (card.get("reprint") or art):
            exact = card["id"]
            if exact in printings:
                raise ValueError("Repeated exact printing ID")
            printings[exact] = printing_row(card)
        # Functional card discovery and recommendations stay Oracle-unique.
        # Only public actual art or a confirmed preview date admits future cards.
        if card.get("reprint") or released < preview_floor:
            continue
        if released > today and ((revealed and revealed > today) or not (revealed or art)):
            continue
        oracle = card["oracle_id"]
        candidate = preview_row(card, today)
        previous = previews.get(oracle)
        if previous is None or (candidate["released"], candidate["card"]["sid"]) < (
                previous["released"], previous["card"]["sid"]):
            previews[oracle] = candidate
    return {
        "schema": 1, "asOf": today.isoformat(), "printingCoverageDays": PRINTING_DAYS,
        "previews": sorted(previews.values(), key=lambda row: row["id"]),
        "prints": sorted(printings.values(), key=printing_order),
        "previewPrints": sorted(preview_printings.values(), key=printing_order),
    }


# Reviewed publisher checklists are an independent bound: a complete
# search response and last-good retention cannot detect a never-seen omission.
CHECKLIST = ROOT / "data/printing-release-checklist.json"
UUID = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")
MAX_EXACT_RECOVERY = 75  # Scryfall Cards Collection API limit


FIRST_RELEASE_DAYS = 90
MAX_FIRST_RELEASE_ROWS = 5000
MAX_FIRST_RELEASE_ORACLES = 100000
MAX_CACHED_RELEASE_BYTES = 1024 * 1024


def exact_date(value):
    parsed = date(value)
    return parsed if parsed and isinstance(value, str) and parsed.isoformat() == value else None


def evidence_timestamp(value):
    try:
        stamp = dt.datetime.fromisoformat(value)
        return stamp.astimezone(dt.timezone.utc) if stamp.tzinfo else None
    except (TypeError, ValueError, OverflowError):
        return None


def evidence_id(value):
    return isinstance(value, str) and bool(UUID.fullmatch(value))


class FirstPaperReleaseEvidence:
    """Observe the already verified full default-cards stream. No second fetch.

    Candidate identity = at least one explicitly non-reprint paper printing in
    the last 90 days. Look across *all* paper printings for the earliest date,
    including older reprints and any historical legality. Exact non-reprint ID
    is required to call that earliest printing a confirmed first release.
    """
    def __init__(self, today):
        self.today = today
        self.floor = today - dt.timedelta(days=FIRST_RELEASE_DAYS - 1)
        self.earliest = {}
        self.candidates = set()
        self.invalid = set()
        self.gaps = 0
        self.rows_seen = 0
        self.disabled = False

    def observe(self, records):
        for card in records:
            self.rows_seen += 1
            if not self.disabled:
                self.add(card)
            yield card

    def add(self, card):
        if not isinstance(card, dict):
            self.gaps += 1
            return
        games, layout, oracle = (card.get(k) for k in ("games", "layout", "oracle_id"))
        if isinstance(layout, str) and layout in EXCLUDED_LAYOUTS:
            return
        if not isinstance(games, list) or not all(isinstance(game, str) for game in games):
            self.gaps += 1
            if evidence_id(oracle):
                self.invalid.add(oracle)
            return
        if "paper" not in games:
            return
        if not evidence_id(oracle):
            self.gaps += 1
            return
        released = exact_date(card.get("released_at"))
        printing = card.get("id")
        is_original = card.get("reprint") is False
        if released and self.floor <= released <= self.today and is_original:
            self.candidates.add(oracle)
            if len(self.candidates) > MAX_FIRST_RELEASE_ROWS:
                self.disabled = True
                return
        if not released or not isinstance(layout, str) or not evidence_id(printing):
            self.gaps += 1
            self.invalid.add(oracle)
            return
        if len(self.earliest) >= MAX_FIRST_RELEASE_ORACLES and oracle not in self.earliest:
            self.disabled = True
            return
        if type(card.get("reprint")) is not bool:
            self.gaps += 1
        # Unrevealed/future dates do not qualify as released; tracking dates
        # older than the 90-day window is necessary to disprove recent reprints.
        original_id = printing if is_original else None
        old = self.earliest.get(oracle)
        if old is None or released < old[0]:
            self.earliest[oracle] = (released, original_id)
        elif released == old[0] and original_id is not None:
            self.earliest[oracle] = (released, min(original_id, old[1]) if old[1] else original_id)

    def finish(self, updated, source_rows):
        # Only caller's independently validated complete bulk stream may seal
        # this evidence. An aborted parser, duplicate printing, wrong source
        # origin or truncated download cannot produce a fresh receipt.
        if (self.disabled or source_rows != self.rows_seen or not self.earliest
                or len(self.candidates) > MAX_FIRST_RELEASE_ROWS
                or evidence_timestamp(updated.isoformat()) is None):
            return None
        rows = []
        for oracle in sorted(self.candidates):
            earliest, printing = self.earliest.get(oracle, (None, None))
            if oracle in self.invalid or earliest is None or earliest > self.today:
                earliest, printing = None, None
            rows.append({"oracleId": oracle,
                         "earliestPaperDate": earliest.isoformat() if earliest else None,
                         "firstNonReprintPrintingId": printing})
        return {"schema": 1, "source": "scryfall-default-cards", "asOf": updated.isoformat(),
                "windowStart": self.floor.isoformat(), "windowEnd": self.today.isoformat(),
                "coverage": "partial" if self.gaps else "complete", "rows": rows}


def valid_first_release_evidence(value, today):
    keys = {"schema", "source", "asOf", "windowStart", "windowEnd", "coverage", "rows"}
    if (not isinstance(value, dict) or set(value) != keys or type(value["schema"]) is not int
            or value["schema"] != 1 or value["source"] != "scryfall-default-cards"
            or value["coverage"] not in ("complete", "partial")
            or evidence_timestamp(value["asOf"]) is None or not isinstance(value["rows"], list)
            or len(value["rows"]) > MAX_FIRST_RELEASE_ROWS):
        return False
    start, end = exact_date(value["windowStart"]), exact_date(value["windowEnd"])
    if not start or not end or (end - start).days != FIRST_RELEASE_DAYS - 1 or end > today:
        return False
    stamp = evidence_timestamp(value["asOf"])
    if abs((stamp.date() - end).days) > 3:
        return False
    seen = set()
    for row in value["rows"]:
        if (not isinstance(row, dict) or set(row) != {"oracleId", "earliestPaperDate", "firstNonReprintPrintingId"}
                or not evidence_id(row["oracleId"]) or row["oracleId"] in seen):
            return False
        seen.add(row["oracleId"])
        earliest = exact_date(row["earliestPaperDate"])
        printing = row["firstNonReprintPrintingId"]
        if ((row["earliestPaperDate"] is not None and (earliest is None or earliest > end))
                or (printing is not None and (earliest is None or not evidence_id(printing)))):
            return False
    return True


def attach_first_release_evidence(feed, previous, fresh, today):
    # Preserve the existing public release/feed/cache envelope. Optional
    # evidence has its own unchanged timestamp during a daily-source outage.
    old = previous.get("firstPaperReleases") if isinstance(previous, dict) else None
    candidates = [v for v in (fresh, old) if valid_first_release_evidence(v, today)]
    candidates.sort(key=lambda v: evidence_timestamp(v["asOf"]), reverse=True)
    for evidence in candidates:
        proposed = {**feed, "firstPaperReleases": evidence}
        if len(json.dumps(proposed, ensure_ascii=False, separators=(",", ":")).encode("utf-8")) + 1 <= MAX_CACHED_RELEASE_BYTES:
            return proposed
    return feed


def expected_printings(today, *, by_release=False):
    data = json.loads(CHECKLIST.read_text(encoding="utf-8"))
    if data.get("schema") != 1:
        raise ValueError("Unrecognized printing-release checklist")
    floor = today - dt.timedelta(days=PRINTING_DAYS - 1)
    expected, releases = {}, {}
    for release in data["releases"]:
        source = urllib.parse.urlsplit(release["source"])
        released = date(release["date"])
        if (not released or source.scheme != "https" or source.netloc != "magic.wizards.com"
                or not source.path.startswith("/en/news/") or not release["printings"]):
            raise ValueError("Invalid printing-release checklist provenance")
        for printing in release["printings"]:
            exact, set_code, number, language, art, finishes = printing
            if (not UUID.fullmatch(exact) or not UUID.fullmatch(art) or not set_code
                    or not number or not language or not isinstance(finishes, list)
                    or not finishes or len(set(finishes)) != len(finishes)
                    or not set(finishes) <= {"foil", "nonfoil", "etched"}):
                raise ValueError("Invalid exact printing-release checklist identity")
            if not floor <= released <= today:
                continue
            if exact in expected:
                raise ValueError("Duplicate checked exact printing ID")
            expected[exact] = (set_code, number, language, art, set(finishes), released.isoformat())
            key = (release["id"], source.path, released)
            releases.setdefault(key, {})[exact] = expected[exact]
    return releases if by_release else expected


def matches_expected_printing(row, expected):
    set_code, number, language, art, finishes, released = expected
    return ((row[2], row[3], row[10], row[9], row[4]) == (set_code, number, language, art, released)
            and isinstance(row[5], list) and finishes <= set(row[5]))


def audit_official_printing_coverage(official, feed, today):
    """Read existing source snapshots. Names diagnose gaps; only checked IDs verify."""
    if official.get("schema") != 1 or not isinstance(official.get("sl"), list):
        raise ValueError("Unrecognized official-product snapshot")
    if (feed.get("schema") != 1 or not isinstance(feed.get("prints"), list)
            or not date(feed.get("asOf")) or date(feed["asOf"]) > today):
        raise ValueError("Unrecognized or future-dated printing snapshot")
    floor = today - dt.timedelta(days=PRINTING_DAYS - 1)
    checked = expected_printings(today, by_release=True)
    rows = feed["prints"]
    if any(not isinstance(row, list) or len(row) < 10 or not isinstance(row[8], str) for row in rows):
        raise ValueError("Invalid exact row in printing snapshot")
    exact = {row[8]: row for row in rows}
    if len(exact) != len(rows):
        raise ValueError("Duplicate exact printing ID in snapshot")
    # Literal names are deliberately only a diagnostic. A renamed card, token,
    # different edition or shared release date cannot certify exact recovery.
    literal_names = {(row[4], str(row[0]).strip().casefold()) for row in rows if row[2] == "sld"}
    report, seen_checked = [], set()

    def append_product(product_key, names, expected, *, official_present):
        product_id, source_path, released = product_key
        if expected:
            missing = sum(k not in exact or len(exact[k]) < 11 or not matches_expected_printing(exact[k], v)
                          for k, v in expected.items())
            status = "checked-exacts-missing" if missing else "checked-exacts-complete"
        else:
            missing = None
            status = "contents-known-exacts-unverified"
        report.append({
            "id": product_id, "released": released.isoformat(),
            "source": f"https://magic.wizards.com{source_path}", "status": status,
            "officialSnapshotPresent": official_present,
            "listedNames": len(names), "checkedPrintings": len(expected), "missingCheckedPrintings": missing,
            "literalNamesMatchedOnReleaseDate": sum((released.isoformat(), name.casefold()) in literal_names for name in names),
        })

    for product in official["sl"]:
        if not isinstance(product, dict) or not isinstance(product.get("id"), str):
            continue
        released = date(str(product.get("start") or "")[:10])
        source = urllib.parse.urlsplit(str(product.get("source") or ""))
        if (not released or not floor <= released <= today
                or source.scheme != "https" or source.netloc not in {"magic.wizards.com", "www.magic.wizards.com"}
                or not source.path.startswith("/en/news/")):
            continue
        product_key = (product["id"], source.path, released)
        expected = checked.get(product_key, {})
        listed = product.get("listedCards")
        names = {c["n"].strip() for c in listed if isinstance(c, dict)
                 and isinstance(c.get("n"), str) and c["n"].strip()} if isinstance(listed, list) else set()
        if not names and not expected:
            continue
        if expected:
            seen_checked.add(product_key)
        append_product(product_key, names, expected, official_present=True)

    # Reviewed checklists can survive an incomplete official product snapshot.
    # Report the missing product row separately from exact card-feed coverage.
    for product_key, expected in checked.items():
        if product_key not in seen_checked:
            append_product(product_key, set(), expected, official_present=False)
    return {"schema": 1, "printingAsOf": feed["asOf"], "products": sorted(report, key=lambda p: (p["released"], p["id"]))}


def exact_provider_collection(missing, purpose):
    if len(missing) > MAX_EXACT_RECOVERY:
        raise ValueError(f"{purpose.capitalize()} exceeds bounded exact recovery; retained prior feed")
    # Read-only exact retrieval; never guess an edition from card name or date.
    time.sleep(0.15)
    body = json.dumps({"identifiers": [{"id": exact} for exact in missing]}).encode()
    with request(API + "/cards/collection", body=body) as response:
        result = json.load(response)
    cards = result.get("data") if isinstance(result, dict) else None
    if (not isinstance(cards, list) or result.get("object") != "list"
            or result.get("not_found") != [] or result.get("has_more", False) is not False
            or any(not isinstance(card, dict) for card in cards)
            or sorted(str(card.get("id", "")) for card in cards) != missing):
        raise ValueError(f"Incomplete exact {purpose} recovery; retained prior feed")
    return cards


def reconcile_printing_checklist(feed, today):
    expected = expected_printings(today)
    if not expected:
        return
    current = {row[8]: row for row in feed["prints"]}
    missing = sorted(exact for exact, key in expected.items()
                     if exact not in current or not matches_expected_printing(current[exact], key))
    if not missing:
        return
    cards = exact_provider_collection(missing, "printing")
    recovered = {row[8]: row for row in card_changes(cards, today)["prints"]}
    if any(exact not in recovered or not matches_expected_printing(recovered[exact], expected[exact])
           for exact in missing):
        raise ValueError("Recovered printing failed exact release checks; retained prior feed")
    current.update(recovered)
    feed["prints"] = sorted(current.values(), key=printing_order)
    print(f"Recovered {len(recovered)} checked printing(s) by exact Scryfall ID")


def reconcile_retained_previews(feed, previous, today):
    # A verified search can still omit a known preview while its exact current
    # provider record remains eligible. Re-read only the missing exact IDs,
    # then use the same oracle grouping and eligibility logic as the publisher.
    floor = today - dt.timedelta(days=PREVIEW_DAYS - 1)
    available = {row["id"]: row for row in feed["previews"]}
    expected = {}
    for row in previous.get("previews", []):
        released = date(row.get("released"))
        if released is None or released < floor or row["id"] in available:
            continue
        card = row.get("card") or {}
        exact, oracle = card.get("sid"), card.get("oid")
        if (not isinstance(exact, str) or not exact or not isinstance(oracle, str)
                or not oracle or row["id"] != "preview:" + oracle or exact in expected.values()):
            raise ValueError("Invalid retained preview identity; retained prior feed")
        expected[row["id"]] = exact
    if not expected:
        return
    cards = exact_provider_collection(sorted(expected.values()), "preview")
    recovered = {row["id"]: row for row in card_changes(cards, today)["previews"]}
    if (set(recovered) != set(expected)
            or any(recovered[oracle]["card"]["sid"] != exact for oracle, exact in expected.items())):
        raise ValueError("Recovered preview failed exact eligibility or identity; retained prior feed")
    available.update(recovered)
    feed["previews"] = sorted(available.values(), key=lambda row: row["id"])
    print(f"Recovered {len(recovered)} still-eligible preview(s) by exact Scryfall ID")


def reconcile_retained_preview_printings(feed, previous, today):
    available = {row[8]: row for row in feed["previewPrints"]}
    released = {row[8]: row for row in feed["prints"]}
    floor = today - dt.timedelta(days=PRINTING_DAYS - 1)
    missing = {row[8]: row for row in previous.get("previewPrints", [])
               if len(row) == 18 and date(row[4]) and date(row[4]) >= floor
               and row[8] not in available and row[8] not in released}
    if not missing:
        return
    cards = exact_provider_collection(sorted(missing), "preview printing")
    recovered = card_changes(cards, today)
    future = {row[8]: row for row in recovered["previewPrints"]}
    past = {row[8]: row for row in recovered["prints"]}
    if any(exact not in future and exact not in past for exact in missing):
        raise ValueError("Recovered preview printing failed exact eligibility; retained prior feed")
    for exact, old in missing.items():
        row = future.get(exact) or past.get(exact)
        if row[1:4] != old[1:4] or row[10] != old[10]:
            raise ValueError("Recovered preview printing changed exact identity; retained prior feed")
    available.update(future)
    released.update(past)
    feed["previewPrints"] = sorted(available.values(), key=printing_order)
    feed["prints"] = sorted(released.values(), key=printing_order)


def recover_retained_printings(feed, previous, today):
    floor = today - dt.timedelta(days=PRINTING_DAYS - 1)
    available = {row[8]: row for row in feed["prints"]}
    missing = {row[8]: row for row in previous.get("prints", [])
               if len(row) >= 11 and date(row[4]) and floor <= date(row[4]) <= today
               and row[8] not in available}
    if not missing:
        return
    recovered = {row[8]: row for row in card_changes(
        exact_provider_collection(sorted(missing), "retained printing"), today)["prints"]}
    if any(exact not in recovered or recovered[exact][1:4] != row[1:4]
           or recovered[exact][10] != row[10] for exact, row in missing.items()):
        raise ValueError("Recovered released printing failed exact identity; retained prior feed")
    available.update(recovered)
    feed["prints"] = sorted(available.values(), key=printing_order)


def validate_retained_printings(feed, previous, today):
    # Transient provider omissions must not erase previously known entries
    # still in the supported window. An actual delisting is a review case.
    floor = today - dt.timedelta(days=PRINTING_DAYS - 1)
    available = {row[8] for row in feed["prints"]}
    missing = [
        row[8] for row in previous.get("prints", [])
        if len(row) >= 9 and date(row[4]) is not None
        and floor <= date(row[4]) <= today and row[8] not in available
    ]
    if missing:
        raise ValueError(f"Printing feed omitted {len(missing)} still-eligible published printing(s); retained prior feed")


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
    prune_catalog_revisions(catalog.parent, revision, previous)


ARTWORK_MANIFEST_NAME = "commander-artwork.json"


def prune_catalog_revisions(catalog_root, revision, previous):
    # Keep the previous revision available to clients already downloading it.
    for directory in catalog_root.iterdir():
        if directory.name == ARTWORK_MANIFEST_NAME and directory.is_file() and not directory.is_symlink():
            continue
        if directory.name not in {revision, previous}:
            for shard in directory.glob("upgrade-catalog-*.bin"):
                shard.unlink()
            directory.rmdir()


def scheduled_commander_artwork(env):
    # Reuse the exact protected card-data job context; no extra workflow lane
    # or ordinary/local/manual CLI path may stream this provider catalogue.
    return (env.get("GITHUB_ACTIONS") == "true"
            and env.get("GITHUB_REPOSITORY") == "evercrafting/evercraft-prototype"
            and env.get("GITHUB_REF") == "refs/heads/main"
            and env.get("GITHUB_EVENT_NAME") == "schedule"
            and env.get("EVENT") == "schedule"
            and env.get("SCHEDULE") == "51 12 * * *")


class NoArtworkRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_artwork(url):
    """Artwork transport is distinct: never follow an HTTP redirect."""
    opener = urllib.request.build_opener(NoArtworkRedirect)
    return opener.open(urllib.request.Request(url, headers=HEADERS), timeout=45)


def load_artwork_metadata():
    url = API + "/bulk-data/default-cards"
    with request_artwork(url) as response:
        if response.geturl() != url or response.status != 200:
            raise ValueError("Unexpected artwork metadata source")
        raw = response.read(65537)
    if len(raw) > 65536:
        raise ValueError("Oversized artwork metadata response")
    return json.loads(raw)


def scheduled_commander_framing(env):
    # Same protected publisher, no new lane or schedule. Push to main starts
    # the initial backfill; ordinary scheduled refreshes advance it.
    return (env.get("GITHUB_ACTIONS") == "true"
            and env.get("GITHUB_REPOSITORY") == "evercrafting/evercraft-prototype"
            and env.get("GITHUB_REF") == "refs/heads/main"
            and env.get("GITHUB_EVENT_NAME") == env.get("EVENT")
            and (env.get("EVENT") == "push" or
                 env.get("EVENT") == "schedule" and env.get("SCHEDULE") in {"7,37 * * * *", "51 12 * * *"}))


def request_framing_image(url):
    from commander_artwork_frames import source_id
    if not source_id(url):
        raise ValueError("Unexpected artwork framing URL")
    opener = urllib.request.build_opener(NoArtworkRedirect)
    headers = {"User-Agent": HEADERS["User-Agent"], "Accept": "image/webp,image/jpeg"}
    return opener.open(urllib.request.Request(url, headers=headers), timeout=4)


def serialize_framed_catalog(manifest, original):
    # Metadata is advisory. Never prevent the independently verified artwork
    # catalogue from publishing because its optional frame envelope is too big.
    from build_commander_artwork import MAX_MANIFEST_BYTES
    raw = (json.dumps(manifest, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")
    if len(raw) > MAX_MANIFEST_BYTES or len(gzip.compress(raw, compresslevel=6)) > 6 * 1024 * 1024:
        print("::warning::Commander framing exceeds the public transport envelope; retaining source catalogue", file=sys.stderr)
        return original
    return raw


def refresh_commander_artwork_frames(output):
    """Advance existing published exact-art geometry, never replace source records."""
    import http.client
    from commander_artwork_frames import advance_frames, decoder_command
    from build_commander_artwork import json_input, registry_policy
    path = output / "catalog" / ARTWORK_MANIFEST_NAME
    pending = path.with_suffix(".framing-pending")
    owned = False
    try:
        if not path.is_file() or path.is_symlink() or path.parent.is_symlink() or pending.exists() or pending.is_symlink():
            return
        if (os.environ.get("EVERCRAFT_FRAMING_DECODER_READY") == "0" or
                not decoder_command() or not shutil.which("node")):
            print("::warning::Commander framing decoder unavailable; retaining last-good metadata", file=sys.stderr)
            return
        original = path.read_bytes()
        manifest = json.loads(original)
        # The prior generated branch is protected; the current rights registry
        # must still exactly agree on all reviewed source descriptors and policy.
        registry = json_input(ROOT / "data" / "commander-artwork-rights.json")
        _, assets, _, _ = registry_policy(registry)
        policy = registry.get("providerFallbackPolicy")
        if (manifest.get("schema") != 1 or manifest.get("source", {}).get("kind") != "scryfall-default-cards"
                or manifest.get("assets") != assets or (policy and manifest.get("providerFallbackPolicy") !=
                    {k: policy[k] for k in ("version", "includeLicensed")})):
            print("Commander framing awaits current verified source catalogue")
            return
        framing, stats = advance_frames(manifest, request_framing_image)
        if framing != manifest.get("framing"):
            manifest["framing"] = framing
            payload = serialize_framed_catalog(manifest, original)
            if payload != original:
                with pending.open("xb") as target:
                    owned = True
                    target.write(payload)
                pending.replace(path)
        print("Commander framing coverage: " + json.dumps(stats, separators=(",", ":")))
    except (ValueError, OSError, http.client.HTTPException, RecursionError) as exc:
        print("::warning::Commander framing retained-last-good: " + type(exc).__name__, file=sys.stderr)
    finally:
        if owned:
            pending.unlink(missing_ok=True)


def refresh_commander_artwork(output, today, *, now=None, release_evidence=None):
    """One daily stream; artwork failures must not block card publication."""
    import http.client
    import zlib
    from build_commander_artwork import (
        MAX_COMPRESSED_BYTES, ArtworkSourceError, compile_manifest, iter_jsonl,
        json_input, require, source_bulk,
    )

    catalog = output / "catalog"
    manifest = catalog / ARTWORK_MANIFEST_NAME
    temporary = catalog / (ARTWORK_MANIFEST_NAME + ".pending")
    prior_present = manifest.is_file() and not manifest.is_symlink()
    owns_temporary = False
    try:
        require(catalog.is_dir() and not catalog.is_symlink() and not manifest.is_symlink()
                and not temporary.exists() and not temporary.is_symlink(),
                "Invalid protected artwork catalog path")
        registry = json_input(ROOT / "data" / "commander-artwork-rights.json")
        packaged = ROOT / "data" / "commander-artwork.json"
        prior = [json_input(path) for path in (packaged, manifest) if path.is_file()]
        url, updated = source_bulk(
            load_artwork_metadata(), now or dt.datetime.now(dt.timezone.utc))
        diagnostics = {}
        with request_artwork(url) as response:
            length = response.headers.get("Content-Length") or ""
            require(response.geturl() == url and response.status == 200
                    and response.headers.get_content_type() in {"application/gzip", "application/x-gzip", "application/octet-stream"}
                    and response.headers.get("Content-Encoding", "identity") == "identity"
                    and re.fullmatch(r"[1-9][0-9]{0,8}", length)
                    and int(length) <= MAX_COMPRESSED_BYTES, "Invalid artwork download metadata")
            records = iter_jsonl(response, content_length=int(length))
            first_releases = FirstPaperReleaseEvidence(today) if release_evidence is not None else None
            if first_releases is not None:
                records = first_releases.observe(records)
            payload = compile_manifest(records, registry, updated, today, prior=prior, diagnostics=diagnostics)
        # The daily source transaction may add/remove printings. Preserve only
        # frame rows still tied to an exact admitted source and current engine.
        if prior_present and prior[-1].get("framing"):
            from commander_artwork_frames import engine_revision, retained_frames
            next_catalog = json.loads(payload)
            next_catalog["framing"] = retained_frames(next_catalog, prior[-1], engine_revision(), int(time.time() // 86400))
            payload = serialize_framed_catalog(next_catalog, payload)
        with temporary.open("xb") as pending:
            owns_temporary = True
            pending.write(payload)
        temporary.replace(manifest)
        # No private IDs, paths, provider errors or unrelated card contents in logs.
        counts = json.loads(payload)["coverage"]
        print("Commander artwork verified: " + json.dumps(counts, separators=(",", ":")))
        print("Commander artwork source evidence: " + json.dumps(diagnostics, separators=(",", ":")))
        if first_releases is not None:
            recency = first_releases.finish(updated, diagnostics.get("sourceRows"))
            if recency is not None:
                release_evidence["value"] = recency
                print("First paper release evidence: " + str(len(recency["rows"])) + " candidates")
        return "verified"
    except (ValueError, OSError, http.client.HTTPException, zlib.error, RecursionError) as exc:
        # Parser error strings are fixed, application-authored diagnostics.
        detail = str(exc) if isinstance(exc, ArtworkSourceError) else type(exc).__name__
        state = "retained-last-good" if prior_present else "not-published"
        level = "::warning::" if os.environ.get("GITHUB_ACTIONS") == "true" else ""
        print(f"{level}Commander artwork {state}; independent card publication can continue: {detail}",
              file=sys.stderr)
        return state
    finally:
        try:
            if owns_temporary:
                temporary.unlink(missing_ok=True)
        except OSError:
            pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--daily", action="store_true")
    parser.add_argument("--fixture", type=Path)
    parser.add_argument("--date", type=dt.date.fromisoformat)
    parser.add_argument("--audit-official-products", type=Path, help="Read-only comparison of an existing official products snapshot with output/releases.json")
    args = parser.parse_args()
    today = args.date or dt.datetime.now(ZoneInfo("America/Chicago")).date()
    if args.audit_official_products:
        if args.daily or args.fixture:
            parser.error("Audit mode cannot refresh data or use a provider fixture")
        official = json.loads(args.audit_official_products.read_text(encoding="utf-8"))
        feed = json.loads((args.output / "releases.json").read_text(encoding="utf-8"))
        report = audit_official_printing_coverage(official, feed, today)
        omitted = sum(not row["officialSnapshotPresent"] for row in report["products"])
        if omitted:
            prefix = "::warning::" if os.environ.get("GITHUB_ACTIONS") == "true" else ""
            print(f"{prefix}Official product snapshot omitted {omitted} reviewed release(s); see exact printing audit.", file=sys.stderr)
        print(json.dumps(report, separators=(",", ":")))
        return
    if args.fixture:
        cards = json.loads(args.fixture.read_text())
    else:
        cards = search(f"game:paper date>={today - dt.timedelta(days=PRINTING_DAYS - 1)}", recovery_day=today)
    feed = card_changes(cards, today)
    if not args.fixture:
        reconcile_printing_checklist(feed, today)
    if not args.fixture and not feed["previews"] and not feed["prints"]:
        raise ValueError("Empty feed. The published copy was not replaced.")
    previous = args.output / "releases.json"
    retained = {}
    if previous.is_file() and not args.fixture:
        retained = json.loads(previous.read_text(encoding="utf-8"))
        recover_retained_printings(feed, retained, today)
        validate_retained_printings(feed, retained, today)
        reconcile_retained_previews(feed, retained, today)
        reconcile_retained_preview_printings(feed, retained, today)
    args.output.mkdir(parents=True, exist_ok=True)
    release_evidence = {}
    if args.daily:
        refresh_catalog(args.output)
        if not args.fixture and not args.date and scheduled_commander_artwork(os.environ):
            refresh_commander_artwork(args.output, today, release_evidence=release_evidence)
    if not args.fixture and not args.date and scheduled_commander_framing(os.environ):
        refresh_commander_artwork_frames(args.output)
    if not args.fixture and not args.date:
        checked = dt.datetime.now(dt.timezone.utc).isoformat()
        feed["checkedAt"] = checked
        prior = {row["id"]: row for row in retained.get("previews", [])}
        for row in feed["previews"]:
            if not row["pv"]["previewed_at"]:
                # Actual observation, not asserted spoiler publication date.
                row["pv"]["observed_at"] = prior.get(row["id"], {}).get("pv", {}).get("observed_at") or checked
    feed = attach_first_release_evidence(feed, retained, release_evidence.get("value"), today)
    write_json(args.output / "releases.json", feed)
    print(f"Prepared {len(feed['previews'])} card releases, {len(feed['prints'])} released printings and {len(feed['previewPrints'])} exact future art printings")


if __name__ == "__main__":
    main()
