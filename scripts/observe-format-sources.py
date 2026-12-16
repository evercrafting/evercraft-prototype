"""Observe official format sources without changing active EverCraft rules."""
import argparse
from datetime import datetime, timezone
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import time
from urllib.parse import urljoin, urlsplit
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, build_opener, Request

ORIGIN = "https://magic.wizards.com"
SOURCES = {
    "announcements": "/en/news/announcements",
    "commander": "/en/formats/commander",
    "bannedRestricted": "/en/banned-restricted-list",
    "rulesIndex": "/en/rules",
}
NEWS = re.compile(r"/en/news/(?:announcements|feature)/[a-z0-9-]+")
WIKI = re.compile(
    r'entryTitle:("(?:[^"\\]|\\.)*"),topic:("(?:[^"\\]|\\.)*"),copy:("(?:[^"\\]|\\.)*")'
)
STABLE = frozenset(("commander", "bannedRestricted", "rulesIndex"))
MAX_BYTES = 1_500_000


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        raise ValueError("Unexpected official-source redirect")


def download(path):
    if path not in SOURCES.values():
        raise ValueError("Unapproved official-source path")
    request = Request(ORIGIN + path, headers={"User-Agent": "EverCraftRulesObserver/1.0", "Accept": "text/html"})
    opener = build_opener(NoRedirect)
    for attempt in range(2):
        try:
            with opener.open(request, timeout=12) as response:
                if response.status != 200 or response.headers.get_content_type() != "text/html":
                    raise ValueError("Unexpected official-source response")
                data = response.read(MAX_BYTES + 1)
            break
        except HTTPError as exc:
            # Honor rate limits; do not retry 429 or ordinary 4xx.
            if attempt or exc.code not in {500, 502, 503, 504} or exc.headers.get("Retry-After"):
                raise
        except (TimeoutError, URLError):
            if attempt:
                raise
        time.sleep(2)
    if len(data) > MAX_BYTES:
        raise ValueError("Official-source response exceeded the size limit")
    return data.decode("utf-8-sig")


class MainDocument(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.in_main = False
        self.closed = False
        self.ignore = 0
        self.words = []
        self.links = set()
        self.feed(html)
        self.close()
        if not self.closed:
            raise ValueError("Official page has no recognized main content")

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "main" and attrs.get("id") == "primary-area":
            self.in_main = True
        if not self.in_main:
            return
        if tag in {"script", "style", "noscript"}:
            self.ignore += 1
        if tag == "a" and not self.ignore:
            link = urlsplit(urljoin(ORIGIN, attrs.get("href") or ""))
            if link.scheme == "https" and link.netloc in {"magic.wizards.com", "www.magic.wizards.com"}:
                if NEWS.fullmatch(link.path):
                    self.links.add(ORIGIN + link.path)

    def handle_endtag(self, tag):
        if tag == "main" and self.in_main:
            self.in_main = False
            self.closed = True
        if self.in_main and tag in {"script", "style", "noscript"}:
            self.ignore = max(0, self.ignore - 1)

    def handle_data(self, data):
        if self.in_main and not self.ignore:
            value = " ".join(data.split())
            if value:
                self.words.append(value)


def fingerprint(value):
    normalized = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(normalized.encode()).hexdigest()


def observe(key, html):
    main = MainDocument(html)
    text = " ".join(main.words)
    payload = None
    links = []
    if key == "announcements":
        links = sorted(main.links)
        if len(links) < 3:
            raise ValueError("Official announcements archive appears incomplete")
        payload = links
    elif key == "bannedRestricted":
        markers = ("BANNED AND RESTRICTED LISTS", "Standard Banned Cards",
                   "Commander Banned Cards", "Vintage Banned and Restricted Cards")
        if not all(x.casefold() in text.casefold() for x in markers):
            raise ValueError("Official banned/restricted sections are missing")
        payload = text
    elif key == "commander":
        if not all(x in text for x in ("Color Identity", "Command Zone", "BRACKETS", "GAME CHANGERS")):
            raise ValueError("Official Commander reference sections are missing")
        # These tabs are populated by Wizards' serialized content. Decode only
        # literal strings, never execute JavaScript or interpret copy as policy.
        entries = {}
        for raw in WIKI.findall(html):
            title, topic, copy = map(json.loads, raw)
            is_bracket = title.startswith("Format | Commander | Wiki Entry | Commander Bracket")
            is_gc = title.startswith("Formats | Commander Refresh | Game Changer Wiki")
            if not (is_bracket or is_gc):
                continue
            name = ("brackets" if is_bracket else "gameChangers", topic)
            body = " ".join(copy.split())
            if not body or (name in entries and entries[name] != body):
                raise ValueError("Ambiguous Commander wiki topic")
            entries[name] = body
        if not any(group == "brackets" and re.match(r"Bracket \d+:", topic)
                   for group, topic in entries):
            raise ValueError("Commander bracket details are missing")
        if not any(group == "gameChangers" and "<auto-card" in body
                   for (group, _), body in entries.items()):
            raise ValueError("Commander Game Changer entries are missing")
        # Product art and markup are not evidence of format changes.
        identity = text[text.index("Color Identity"):text.index("Different Ways to Play")] if "Different Ways to Play" in text else text
        payload = [identity, [[*name, body] for name, body in sorted(entries.items())]]
    elif key == "rulesIndex":
        if "Comprehensive Rules" not in text:
            raise ValueError("Comprehensive Rules index section is missing")
        paths = sorted(set(re.findall(r'https://media\.wizards\.com/\d{4}/downloads/MagicCompRules[^"<>]*?\.txt', html, re.I)))
        if len(paths) != 1:
            raise ValueError("Official English rules TXT link is missing or ambiguous")
        payload = paths
    else:
        raise ValueError("Unregistered source")
    result = {"url": ORIGIN + SOURCES[key], "sha256": fingerprint(payload)}
    if links:
        result["links"] = links
    return result


def announcement_receipt(url, observed_at, listing_sha):
    if not isinstance(url, str) or not url.startswith(ORIGIN) or not NEWS.fullmatch(url[len(ORIGIN):]):
        raise ValueError("Noncanonical pending announcement URL")
    try:
        stamp = datetime.fromisoformat(observed_at)
    except (TypeError, ValueError) as exc:
        raise ValueError("Invalid pending announcement timestamp") from exc
    if stamp.utcoffset() != timezone.utc.utcoffset(stamp):
        raise ValueError("Pending announcement timestamp must be UTC")
    if not isinstance(listing_sha, str) or not re.fullmatch(r"[a-f0-9]{64}", listing_sha):
        raise ValueError("Invalid listing fingerprint")
    return {"url": url, "observedAt": observed_at, "listingSha256": listing_sha,
            "receiptSha256": fingerprint([url, observed_at, listing_sha])}


def retained_announcements(previous):
    if "pendingAnnouncements" not in previous:
        # Migrate only the prior per-run delta that can be bound to its
        # actual stored listing. Never reinterpret old archive links as new.
        listing = previous.get("sources", {}).get("announcements", {})
        latest = previous.get("newAnnouncementUrls", [])
        if not isinstance(latest, list):
            raise ValueError("Invalid previous announcement delta")
        if latest:
            links = listing.get("links")
            if not isinstance(links, list) or any(url not in links for url in latest):
                raise ValueError("Previous announcement not in its recorded listing")
            if fingerprint(links) != listing.get("sha256"):
                raise ValueError("Previous listing fingerprint does not match")
        rows = [announcement_receipt(url, listing.get("lastVerifiedAt"), listing.get("sha256"))
                for url in latest]
    else:
        rows = previous["pendingAnnouncements"]
    if not isinstance(rows, list):
        raise ValueError("Invalid pending announcement queue")
    indexed = {}
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Invalid pending announcement receipt")
        expected = announcement_receipt(row.get("url"), row.get("observedAt"), row.get("listingSha256"))
        if row != expected or row["url"] in indexed:
            raise ValueError("Corrupt or duplicated pending announcement receipt")
        indexed[row["url"]] = expected
    return indexed


def collect(previous, fetch=download, now=None):
    if not isinstance(previous, dict) or (previous and previous.get("schemaVersion") != 1):
        raise ValueError("Unrecognized source-observation schema")
    pending = retained_announcements(previous)
    current = {"schemaVersion": 1, "checkedAt": now or datetime.now(timezone.utc).isoformat(timespec="seconds"),
               "sources": {}, "changedSources": [], "newAnnouncementUrls": [], "failedSources": []}
    for key, path in SOURCES.items():
        prior = previous.get("sources", {}).get(key)
        try:
            result = observe(key, fetch(path))
        except (OSError, UnicodeError, ValueError):
            current["failedSources"].append(key)
            if prior:
                current["sources"][key] = prior
            continue
        result["lastVerifiedAt"] = current["checkedAt"]
        current["sources"][key] = result
        if not prior or prior["sha256"] == result["sha256"]:
            continue
        if key in STABLE:
            current["changedSources"].append(key)
        if key == "announcements":
            current["newAnnouncementUrls"] = sorted(set(result["links"]) - set(prior["links"]))
            for url in current["newAnnouncementUrls"]:
                pending.setdefault(url, announcement_receipt(url, result["lastVerifiedAt"], result["sha256"]))
    # A listing observation or unchanged rerun does not acknowledge an
    # authoritative article or publication; only a future protected stage can.
    current["pendingAnnouncements"] = [pending[url] for url in sorted(pending)]
    return current


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--previous", type=Path)
    args = parser.parse_args()
    previous = json.loads(args.previous.read_text()) if args.previous and args.previous.exists() else {}
    result = collect(previous)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if result["failedSources"]:
        print("::warning::Official format sources unavailable or structurally changed: "
              + ", ".join(result["failedSources"]))
    if result["changedSources"] or result["newAnnouncementUrls"]:
        print("::notice::Official format source observation changed. Review effective dates before activation.")
    print(json.dumps({**{key: result[key] for key in ("changedSources", "newAnnouncementUrls", "failedSources")},
                      "pendingAnnouncementCount": len(result["pendingAnnouncements"])}))


if __name__ == "__main__":
    main()
