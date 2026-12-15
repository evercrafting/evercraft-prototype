"""Publish products from explicitly dated English Wizards announcement pages."""
import argparse
import datetime as dt
import html
import json
import re
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://magic.wizards.com"
STORE = "https://secretlair.wizards.com"
DOOMSDROP_ID = "secret_lair:doomsdrop"
DOOMSDROP_ARTICLE = ORIGIN + "/en/news/announcements/secret-lair-announces-doomsdrop"
DOOMSDROP_STORE = STORE + "/us/#doomsdrop"
INDEXES = [
    "/en/news", "/en/news/archive?category=announcements",
    "/en/news/archive?category=feature", "/en/formats/commander",
]
DATE = r"(?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}"
TAG = re.compile(r"<[^>]+>")
ATTR = re.compile(r'([\w-]+)\s*=\s*["\']([^"\']*)["\']')


def text(markup):
    return re.sub(r"\s+", " ", html.unescape(TAG.sub("", markup))).strip()


def key(value):
    return re.sub(r"[^a-z0-9]+", "-", (value or "").casefold().replace("’", "").replace("'", "")).strip("-")


def normalized_url(value):
    parsed = urllib.parse.urlsplit(urllib.parse.urljoin(ORIGIN, html.unescape(value)))
    if (parsed.scheme == "https" and parsed.hostname in {"magic.wizards.com", "www.magic.wizards.com"}
            and re.fullmatch(r"/en/news/(?:announcements|feature)/[a-z0-9-]+/?", parsed.path)):
        return ORIGIN + parsed.path.rstrip("/")
    return None


def download(url):
    if urllib.parse.urlsplit(url).hostname != "magic.wizards.com":
        raise ValueError("Unexpected source host")
    req = urllib.request.Request(url, headers={"User-Agent": "EvercraftProductSync/1.0 (evercrafting.github.io)"})
    with urllib.request.urlopen(req, timeout=18) as response:
        if urllib.parse.urlsplit(response.url).hostname not in {"magic.wizards.com", "www.magic.wizards.com"}:
            raise ValueError("Unexpected redirect")
        data = response.read(4_000_001)
    if len(data) > 4_000_000:
        raise ValueError("Official page exceeded size limit")
    return data.decode("utf-8", errors="replace")


def discover(markup):
    links = re.findall(r'<a\b[^>]*\bhref=["\']([^"\']+)["\']', markup, re.I)
    for link in links:
        url = normalized_url(link)
        if url and re.search(r"commander.*decklist|secret-lair|superdrop|collecting-", url.split("/")[-1]):
            yield url


def article_body(markup):
    match = re.search(r'<div\b[^>]*\bid=["\']article-body["\'][^>]*>', markup)
    if not match:
        return ""
    return re.split(r"</main>|<aside\b", markup[match.end():], maxsplit=1, flags=re.I)[0]


def date_matches(paragraphs, patterns):
    dates = set()
    for paragraph in paragraphs:
        for pattern in patterns:
            for match in re.finditer(pattern.replace("{date}", f"({DATE})"), paragraph, re.I):
                try:
                    dates.add(dt.datetime.strptime(match[1], "%B %d, %Y").date().isoformat())
                except ValueError:
                    continue
    return next(iter(dates)) if len(dates) == 1 else None


def sale_time(paragraphs, day):
    times = set()
    zones = {
        "PT": "America/Los_Angeles", "PST": "America/Los_Angeles", "PDT": "America/Los_Angeles",
        "ET": "America/New_York", "EST": "America/New_York", "EDT": "America/New_York",
    }
    for paragraph in paragraphs:
        for match in re.finditer(
            rf"\b({DATE})\s*,?\s+at\s+(1[0-2]|[1-9])(?::([0-5]\d))?\s*([ap])\.?m\.?\s+(PT|PST|PDT|ET|EST|EDT)\b",
            paragraph, re.I
        ):
            date, hour, minute, half, zone = match.groups()
            parsed = dt.datetime.strptime(date, "%B %d, %Y")
            if parsed.date().isoformat() != day:
                continue
            moment = parsed.replace(hour=int(hour)%12+(12 if half.lower()=="p" else 0),
                                    minute=int(minute or 0),tzinfo=ZoneInfo(zones[zone.upper()]))
            if len(zone)==3 and moment.tzname()!=zone.upper():
                continue
            times.add(moment.isoformat(timespec="seconds"))
    return next(iter(times)) if len(times)==1 else None


def artwork(attributes, fallback=""):
    image = attributes.get("src") or attributes.get("face") or fallback
    parsed = urllib.parse.urlsplit(image)
    return image if parsed.scheme == "https" and parsed.hostname in {
        "media.wizards.com", "images.ctfassets.net"
    } else None



def marketing_url(value):
    """Only use image assets from the publisher's known delivery origins."""
    if not value or len(value) > 1000:
        return None
    parsed = urllib.parse.urlsplit(urllib.parse.urljoin(ORIGIN, html.unescape(value)))
    if (parsed.scheme != "https" or parsed.username or parsed.password
            or parsed.netloc.lower() not in {"media.wizards.com", "images.ctfassets.net"}
            or not re.search(r"\.(?:avif|webp|jpe?g|png)$", parsed.path, re.I)):
        return None
    if parsed.hostname == "images.ctfassets.net" and not parsed.path.startswith("/s5n2t79q9icq/"):
        return None
    return parsed.geturl()


def marketing_art(value, attributes, source, kind, alt="", credit=""):
    try:
        path = marketing_url(value)
    except ValueError:
        return None
    if not path:
        return None
    width, height = attributes.get("width", ""), attributes.get("height", "")
    if not width.isdigit() or not height.isdigit():
        dimensions = re.search(r"(?:^|[-_])([0-9]{3,4})[xX]([0-9]{3,4})[._-]", urllib.parse.urlsplit(path).path)
        if not dimensions:
            return None
        width, height = dimensions.groups()
    width, height = int(width), int(height)
    if not (960 <= width <= 4800 and 480 <= height <= 3000 and 1.35 <= width / height <= 2.5):
        return None
    return {"kind": kind, "source": source, "path": path, "width": width, "height": height,
            "alt": alt[:180], **({"credit": credit[:140]} if credit else {})}


def relevant_figure_art(body, source, kind, subject):
    """Only explicitly labeled promo figures for this exact subject; never use a neighboring bundle."""
    found = []
    token = key(subject)
    if not token:
        return None
    for figure in re.findall(r"<figure\b[^>]*>.*?</figure>", body, re.I | re.S):
        caption = re.search(r"<figcaption\b[^>]*>(.*?)</figcaption>", figure, re.I | re.S)
        copy = text(caption[1]) if caption else ""
        artist = re.search(r"\b(?:Illustrated by|Art by) [^\n|·©]+", copy, re.I)
        for tag in re.findall(r"<img\b[^>]*>", figure, re.I):
            attr = dict(ATTR.findall(tag))
            alt = html.unescape(attr.get("alt", "")).strip()
            if (token not in key(alt) or not re.search(r"\b(?:promotional|official|key|drop|expansion|set)\s+(?:art(?:work)?|illustration|image)\b", alt, re.I)
                    or re.search(r"\bbundle\b", alt, re.I)):
                continue
            asset = marketing_art(attr.get("src"),attr,source,kind,alt,artist[0].strip(" .") if artist else "")
            if asset:
                found.append(asset)
    return max(found,key=lambda asset:asset["width"]*asset["height"],default=None)


def featured_expansion_art(markup, body, title, source, deck):
    # A publisher's Collecting article is scoped to one expansion. Don't
    # promote OG images from decklists, stores, generic bundles or news pages.
    slug = source.rsplit("/",1)[-1]
    if not slug.startswith("collecting-") or not re.match(r"^Collecting\b", title, re.I):
        return None
    set_name = re.sub(r" Commander$", "", deck["set"]["name"], flags=re.I)
    if key(set_name) not in key(title) or re.search(r"\b(?:bundle|superdrop)\b", title, re.I):
        return None
    figure = relevant_figure_art(body,source,"expansion",set_name)
    candidates = [figure] if figure else []
    for tag in re.findall(r"<meta\b[^>]*>",markup,re.I):
        attrs = dict(ATTR.findall(tag))
        if attrs.get("property") != "og:image":
            continue
        image = attrs.get("content","")
        if re.search(r"\b(?:bundle|decklist|booster|logo|packaging|thumbnail)\b",urllib.parse.urlsplit(image).path.replace("_"," "),re.I):
            continue
        asset=marketing_art(image,{},source,"expansion",set_name+" official expansion artwork")
        if asset:
            candidates.append(asset)
    return max(candidates,key=lambda asset:asset["width"]*asset["height"],default=None)

def deck_rows(content):
    rows = Counter()
    for line in content.strip().splitlines():
        line = text(line)
        if not line:
            continue
        value = re.fullmatch(r"(?:(\d{1,3})\s*x?\s+)?([^\[\]<>]+?)(?:\s+\[[A-Za-z0-9]+\])?", line)
        if not value:
            return None
        quantity, name = int(value[1] or 1), value[2].strip()
        if not quantity or not name:
            return None
        rows[name] += quantity
    return [[qty, name] for name, qty in rows.items()] if sum(rows.values()) == 100 else None


def parse_precons(body, paragraphs, url, known):
    article_key = url.rsplit("/", 1)[-1]
    if "commander" not in article_key and not article_key.startswith("collecting-"):
        return []
    series = re.sub(r"^collecting-|-commander-decklists?$", "", article_key)
    released = date_matches(paragraphs, [r"\breleases? on {date}", r"\brelease date\s*:\s*{date}"])
    products = {}
    for tag in re.findall(r"<img\b[^>]*>", body, re.I):
        attrs = dict(ATTR.findall(tag))
        match = re.fullmatch(r"(.+?) Commander Deck", html.unescape(attrs.get("alt", "")), re.I)
        if match and not re.search(r"premium|collector|bundle|display|packaging", match[1], re.I):
            title = match[1]
            suffix = re.search(r"\s*\(([^)]+)\)$",title)
            if suffix and key(suffix[1])==series:
                title=title[:suffix.start()]
            products.setdefault(key(title), {"title": title, "artwork": artwork(attrs)})
    for attrs, contents in re.findall(r"<deck-list\b([^>]*)>(.*?)</deck-list>", body, re.I | re.S):
        title = html.unescape(dict(ATTR.findall(attrs)).get("deck-title", ""))
        main = re.search(r"<main-deck\b[^>]*>(.*?)</main-deck>", contents, re.I | re.S)
        if not title or not main:
            continue
        deck = deck_rows(main[1])
        if deck:
            products.setdefault(key(title), {"title": title})["list"] = deck

    for slug in list(products):
        canonical=slug.removesuffix("-"+series)
        if canonical!=slug and canonical in products and "list" not in products[slug]:
            if products[slug].get("artwork") and not products[canonical].get("artwork"):
                products[canonical]["artwork"]=products[slug]["artwork"]
            del products[slug]
    output = []
    for slug, product in products.items():
        # Match known entries only when their Wizard source or series also matches.
        previous = next((row for row in known if key(row.get("deck", "")) == slug and (
            url in {normalized_url(row.get("source") or ""), normalized_url(row.get("list_src") or "")}
            or series == row.get("series")
            or (row.get("source") and series in row["source"].rsplit("/", 1)[-1])
        )), {})
        day = released or previous.get("released")
        if not day:
            continue
        row = {
            "id": previous.get("id") or f"precon:official:{series}:{slug}",
            "series": series, "deck": product["title"], "title": previous.get("title") or product["title"],
            "set": previous.get("set") or {"name": series.replace("-", " ").title()},
            "source": previous.get("source") or url, "released": day,
            "status": "list_pending",
        }
        if product.get("artwork"):
            row["artwork"] = product["artwork"]
        if "list" in product:
            row.update(status="list_confirmed", list=product["list"], list_src=url)
            # Wizards' published Commander deck markup places the face commander first.
            row["commanders"] = previous.get("commanders") or [product["list"][0][1]]
        output.append(row)
    return output


def parse_lairs(body, paragraphs, title, url, known):
    if not re.search(r"secret lair|superdrop|(?:zeta set).*sale", title, re.I):
        return []
    store_links = [html.unescape(link) for link in re.findall(r'<a\b[^>]*\bhref=["\']([^"\']+)["\']', body, re.I)
                   if link.startswith(STORE + "/")]
    prior = [row for row in known if normalized_url(row.get("source") or "") == url]
    if not store_links and not prior:
        return []
    patterns = [
        r"\b(?:launches?|go(?:es)? on sale|sale begins|sale starts|becomes available) on {date}",
        r"\bOn {date},[^.]{0,140}\b(?:will go on sale|will be available)",
    ]
    umbrella = url == DOOMSDROP_ARTICLE and key(title) == "secret-lair-announces-doomsdrop"
    if umbrella:
        patterns.append(r"\barrives? in the Secret Lair storefront on {date}")
    date = date_matches(paragraphs, patterns)
    if not date:
        return []
    confirmed_time = sale_time(paragraphs,date)
    if umbrella:
        # This publisher page describes several SKUs, but the single stored
        # announcement is what people followed. Never transfer it to the SKUs.
        prior_row = next((row for row in reversed(known) if row.get("id") == DOOMSDROP_ID),None)
        if not store_links or not prior_row or prior_row.get("url") != DOOMSDROP_STORE:
            return []
        if re.fullmatch(r"cancell?ed(?:_sale)?|postponed|ended|sale_ended|sold_out",prior_row.get("status") or ""):
            return []
        matching = [p for p in paragraphs if date_matches([p], patterns) == date]
        confirmed_time = sale_time(matching,date)
        old_start = prior_row.get("start") or ""
        row = {
            "id": DOOMSDROP_ID, "title": prior_row["title"],
            "status": prior_row.get("status") or "announced",
            "start": confirmed_time or (old_start if old_start[:10] == date else date),
            "url": DOOMSDROP_STORE, "source": url, "updateSource": url,
        }
        if old_start and old_start[:10] != date:
            row["end"] = None
        return [row]
    groups = []
    sections = re.split(r"<h2\b[^>]*>(.*?)</h2>", body, flags=re.I | re.S)
    for heading, section in zip(sections[1::2], sections[2::2]):
        name = text(heading)
        if not re.match(r"Secret Lair\b", name, re.I) or re.search(r"bundle\b", name, re.I):
            continue
        prices, listed = [], []
        for li in re.findall(r"<li\b[^>]*>(.*?)</li>", section, re.I | re.S):
            match = re.fullmatch(r"([^:]{2,48}):\s*\$(\d+(?:\.\d{2})?)\s+USD", text(li), re.I)
            if match:
                prices.append({"edition": match[1], "usd": float(match[2])})
            card = re.fullmatch(r"(\d{1,2})\s*[×x]\s+(.{2,100})",text(li))
            if card:
                listed.append({"n":card[2],"listed":f"{card[1]}x {card[2]}"})
        if not prices and not listed:
            continue
        art_tag = re.search(r"<magic-card\b[^>]*>", section, re.I)
        promo = relevant_figure_art(section,url,"drop",name)
        groups.append((name, prices, artwork(dict(ATTR.findall(art_tag[0]))) if art_tag else None, listed, promo))
    if not groups and len(prior)==1:
        groups=[(prior[0]["title"], [], None, [], None)]
    output = []
    for name, prices, art, listed, promo in groups:
        prior_row = next((row for row in prior if key(row["title"]) == key(name)), {})
        old_start = prior_row.get("start") or ""
        row = {
            "id": prior_row.get("id") or f"secret_lair:official:{key(title)}:{key(name)}",
            "title": name, "superdrop": prior_row.get("superdrop") or title,
            "start": confirmed_time or (old_start if old_start[:10] == date else date),
            "url": prior_row.get("url") or store_links[0].split("?")[0], "source": url,
        }
        if old_start[:10] != date:
            row["end"] = None
        if prices:
            row["price"] = prices
        if art:
            row["artwork"] = art
        if promo:
            row["promotionalArtwork"] = promo
        if listed:
            row["listedCards"] = listed
        output.append(row)
    return output


def parse_product_page(markup, url, known):
    body = article_body(markup)
    if not body:
        return [], []
    paragraphs = [text(value) for value in re.findall(r"<p\b[^>]*>(.*?)</p>", body, re.I | re.S)]
    title = re.search(r"<title\b[^>]*>(.*?)</title>", markup, re.I | re.S)
    title = text(title[1]).split(" | Magic: The Gathering")[0] if title else ""
    decks = parse_precons(body, paragraphs, url, known["precons"])
    for deck in decks:
        art = featured_expansion_art(markup,body,title,url,deck)
        if art:
            deck["expansionArtwork"] = art
    return decks, parse_lairs(body, paragraphs, title, url, known["sl"])


def sync(snapshot, fetch=download):
    bundled = json.loads((ROOT / "feed5.json").read_text())
    incremental = {kind: {row["id"]: row for row in snapshot.get(kind, [])} for kind in ("precons", "sl")}
    known = {kind: bundled[kind] + list(incremental[kind].values()) for kind in incremental}
    urls = {}
    # The existing umbrella's older provenance points to the storefront,
    # not an article. Keep its exact publisher schedule in the existing scan.
    if any(row.get("id") == DOOMSDROP_ID and row.get("url") == DOOMSDROP_STORE for row in known["sl"]):
        urls[DOOMSDROP_ARTICLE] = None
    for index in INDEXES:
        try:
            urls.update(dict.fromkeys(discover(fetch(ORIGIN + index))))
        except (OSError, ValueError) as error:
            print(f"Index unavailable: {index}: {error}")
    urls.update(dict.fromkeys(normalized_url(row.get(field) or "")
                              for rows in known.values() for row in rows for field in ("source", "list_src")))

    def fetch_page(url):
        try:
            return fetch(url)
        except (OSError, ValueError) as error:
            print(f"Source unavailable: {url}: {error}")
            return ""

    sources = list(filter(None, urls))[:55]
    with ThreadPoolExecutor(max_workers=4) as executor:
        pages = list(executor.map(fetch_page,sources))
    verified = False
    for url, page in zip(sources,pages):
        precons, lairs = parse_product_page(page, url, known)
        verified = verified or bool(precons or lairs)
        for kind, products in (("precons", precons), ("sl", lairs)):
            for row in products:
                previous = incremental[kind].get(row["id"], {})
                if previous.get("status") == "list_confirmed" and row.get("status") == "list_pending":
                    row.pop("status")
                incremental[kind][row["id"]] = {**previous, **row}
                known[kind].append(row)
    if not verified:
        raise ValueError("No official product updates could be verified; previous snapshot kept.")
    return {"schema": 1, **{kind: sorted(rows.values(), key=lambda row: row["id"])
                           for kind, rows in incremental.items()}}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    previous = json.loads(args.output.read_text()) if args.output.exists() else {}
    current = sync(previous)
    if not current["precons"] and not current["sl"]:
        raise SystemExit("No validated official products were available.")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    staged = args.output.with_suffix(".tmp")
    staged.write_text(json.dumps(current, ensure_ascii=False, separators=(",", ":")) + "\n")
    staged.replace(args.output)
    print(f"Verified {len(current['precons'])} precons and {len(current['sl'])} Secret Lair drops")


if __name__ == "__main__":
    main()
