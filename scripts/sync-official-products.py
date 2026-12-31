"""Publish verified products from English Wizards announcements and product catalog."""
import argparse
import datetime as dt
import html
import io
import ctypes
import ctypes.util
import struct
import shutil
import subprocess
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
SHOP = ORIGIN + "/en/shop?pcbestfor=all-best-for&pcproduct=commander-decks&pcset=all-sets"
DOOMSDROP_ID = "secret_lair:doomsdrop"
DOOMSDROP_ARTICLE = ORIGIN + "/en/news/announcements/secret-lair-announces-doomsdrop"
DOOMSDROP_STORE = STORE + "/us/#doomsdrop"
# Exact first-party illustration independently reviewed at its source (not a
# rehost or a generated crop). Seed the announcement even after it leaves news.
REVIEWED_SET_ART = {
    ORIGIN+"/en/products/marvel/marvel-darkhold-destiny": {
        "source": ORIGIN+"/en/news/announcements/marvel-darkhold-destiny-emerges-april-2027",
        "path": "https://images.ctfassets.net/s5n2t79q9icq/7hYwNoVwzmTW73ermmaBwU/a12a326b635adcac28faabf6f46222fa/MDD-8007_UYTGHGFVG_1920x1080_04.jpg",
        "credit": "Illustrated by Magali Villeneuve",
        "alt": "Thor and Doctor Strange wield lightning and magic",
        "focus": [50, 37],
    },
}
# Exact publisher originals with an embedded, visually verified signature.
# Separate from composition review so attribution cannot alter art selection.
REVIEWED_ART_CREDITS = {
    "https://images.ctfassets.net/s5n2t79q9icq/7lujIKXzBmD3KN7xmKR5EJ/ebd5b945abf64d2529661f3c5a143743/NAU_Salinae__the_Ocean_Mother_1920x1080.webp": (
        "Illustrated by MAKORON", ORIGIN+"/en/news/feature/collecting-nauctis-the-sunken-realm"),
}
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
        limit = 8_000_000 if url == SHOP else 4_000_000
        data = response.read(limit+1)
    if len(data) > limit:
        raise ValueError("Official page exceeded size limit")
    return data.decode("utf-8", errors="replace")


def discover(markup):
    links = re.findall(r'<a\b[^>]*\bhref=["\']([^"\']+)["\']', markup, re.I)
    for link in links:
        url = normalized_url(link)
        if url and re.search(r"commander.*decklist|secret-lair|superdrop|collecting-", url.split("/")[-1]):
            yield url


def product_url(value):
    """Admit exact English set landing pages, never arbitrary stores or redirects."""
    try:
        parsed = urllib.parse.urlsplit(urllib.parse.urljoin(ORIGIN, html.unescape(value)))
    except ValueError:
        return None
    if (parsed.scheme == "https" and parsed.netloc in {"magic.wizards.com", "www.magic.wizards.com"}
            and not parsed.query and not parsed.fragment
            and re.fullmatch(r"/en/products/(?:[a-z0-9-]+/)?[a-z0-9-]+/?", parsed.path)
            and not parsed.path.endswith(("/card-image-gallery", "/card-set-archive"))):
        return ORIGIN + parsed.path.rstrip("/")
    return None


def set_key(value):
    value = key(value).removeprefix("magic-the-gathering-").removeprefix("marvel-")
    return value.removesuffix("-commander")


def upcoming_sets(shop):
    # Publisher's actual Coming Soon navigation, not guesses from release dates.
    section = re.search(r"<span[^>]*>\s*Coming Soon\s*</span>\s*Coming Soon\s*<ul[^>]*>(.*?)</ul>", shop, re.I | re.S)
    if not section:
        return {}
    result = {}
    for href, label in re.findall(r"<a\b[^>]*href=[\"']([^\"']+)[\"'][^>]*>(.*?)</a>", section[1], re.I | re.S):
        url = product_url(href)
        if url and text(label):
            result[url] = text(label)
    return result


def catalog_record(shop, entry_id):
    # Bind the publisher's serialized image to this exact rendered Contentful
    # ID. The SSR page sometimes uses only "Commander Deck" and a lazy image.
    records = set()
    for match in re.finditer(r'\{id:"' + re.escape(entry_id) + r'"[^{}]{0,1800}?entryTitle:("(?:\\.|[^"\\])*")[^{}]{0,500}?,image:\{url:("(?:\\.|[^"\\])*")', shop):
        try:
            title = json.loads(match[1])
            image = marketing_url(json.loads(match[2]))
        except (ValueError, TypeError):
            continue
        records.add((title, image))
    return next(iter(records)) if len(records) == 1 else ("", None)


def strategy_tags(description):
    """Publish factual themes, not copies of publisher marketing text."""
    rules = [
        ("Token generation", r"token generation|generate tokens?|create[^.]{0,40}tokens?"),
        ("Sacrifice", r"\bsacrific"),
        ("Lifegain", r"gain(?:ing)? life|rack up life|lifegain"),
        ("Life as a resource", r"spend life|pay life"),
        ("Vampires", r"\bvampires?\b"),
        ("Blink", r"\bblink\b|exile[^.]{0,70}return"),
        ("Enter-the-battlefield effects", r"battlefield entry|enter(?:s|ing)? the battlefield"),
        ("High-power creatures", r"power 4 or more|greatest power|high-power"),
    ]
    return [label for label, pattern in rules if re.search(pattern, description, re.I)]


def shop_products(shop, sets):
    """Read exact named standard and collector entries in publisher product gallery."""
    result = {url: {"standard": {}, "collector": {}} for url in sets}
    aliases = {}
    for url, name in sets.items():
        aliases.setdefault(set_key(name), []).append(url)
    # Scope each card by the semantic gallery marker and its own rendered article.
    markers = list(re.finditer(r'<div\b[^>]*data-product-gallery-item-v=["\'][^"\']+["\'][^>]*>', shop, re.I))
    for i, marker in enumerate(markers):
        entry_id = dict(ATTR.findall(marker[0])).get("data-ctf-id", "")
        if not re.fullmatch(r"[A-Za-z0-9]{8,40}", entry_id):
            continue
        block = shop[marker.end():markers[i+1].start() if i+1<len(markers) else len(shop)]
        article = re.search(r"<article\b[^>]*>(.*?)</article>", block, re.I | re.S)
        if not article:
            continue
        headers = {text(h) for h in re.findall(r"<header\b[^>]*>(.*?)</header>", article[1], re.I | re.S)}
        if len(headers) != 1:
            continue
        name = next(iter(headers))
        entry_title, art = catalog_record(shop, entry_id)
        if re.fullmatch(r"(?:(?:Premium Edition|Collector['’]s Edition) )?Commander Deck", name, re.I):
            # Exact publisher record supplies the individual title even when
            # its rendered gallery heading is generic (e.g. Nauctis).
            content = re.fullmatch(r"[A-Z0-9]{2,8} \| Products \| (Premium |Collector(?:'s)?(?: Edition)? )?Commander Deck \| (.+)", entry_title)
            if not content:
                continue
            kind, deck_name = content.groups()
            if bool(kind) != bool(re.search(r"Premium|Collector", name, re.I)):
                continue
            name = deck_name + (" Premium Edition" if kind and "Premium" in kind else " Collector's Edition" if kind else "") + " Commander Deck"
        match = re.fullmatch(r"(.+?) (Collector['’]s Edition |Premium Edition )?Commander Deck", name, re.I)
        if not match or re.search(r"\b(?:bundle|display|assorted|set of|premium|collector)\b", match[1], re.I):
            continue
        deck, collector = match.groups()
        # Reject generic headings, e.g. Collector's Edition Commander Deck.
        if key(deck) in {"standard", "collector-s-edition", "collectors-edition", "commander"}:
            continue
        before_header = re.split(r"<header\b", article[1], maxsplit=1, flags=re.I)[0]
        labels = {set_key(text(x)) for x in re.findall(r"<span\b[^>]*>(.*?)</span>", before_header, re.I | re.S)}
        matching = {url for label in labels for url in aliases.get(label, [])}
        if len(matching) != 1:
            continue
        url = next(iter(matching))
        description = " ".join(text(x) for x in re.findall(r"<p\b[^>]*>(.*?)</p>", article[1], re.I | re.S))
        row = {"deck": deck, "publisherProductId": entry_id, "strategy": strategy_tags(description)}
        if art:
            row["artwork"] = art
        prices = set(re.findall(r"\bMSRP\s*:?\s*(?:US\s*)?\$([0-9]{1,4}\.[0-9]{2})(?:\s*USD)?", description, re.I))
        if len(prices) == 1:
            row["msrp"] = {"premium_edition" if collector else "standard":float(prices.pop())}
        if collector:
            row["editionType"] = collector.strip()
        target = result[url]["collector" if collector else "standard"]
        slug = key(deck)
        if slug in target and (not target[slug] or target[slug]["publisherProductId"] != entry_id):
            # Ambiguous duplicate product: do not silently replace either image.
            target[slug] = None
        elif slug not in target:
            target[slug] = row
    return result


def catalog_set_date(markup):
    # Ignore state scripts, which contain dates for unrelated linked products.
    body = re.sub(r"<script\b[^>]*>.*?</script>", "", markup, flags=re.I | re.S)
    paragraphs = [text(x) for x in re.findall(r"<p\b[^>]*>(.*?)</p>", body, re.I | re.S)]
    return date_matches(paragraphs, [r"^Release Date\s*:\s*{date}\s*$"])


def check_dimensions(width,height):
    if not (100 <= width <= 6000 and 100 <= height <= 6000 and width*height <= 20_000_000):
        raise ValueError("Artwork dimensions outside budget")


class ImageInspection(tuple):
    """Backwards-compatible geometry plus optional decoded composition evidence."""
    def __new__(cls, geometry, composition=None):
        value = super().__new__(cls, geometry)
        value.composition = composition
        return value


def composition_profile(pixels, width, height):
    """Measure coarse color edges, not identity or artistic merit. The coarse
    grid avoids treating fine-grained compression noise as a focal subject."""
    if width < 8 or height < 8 or len(pixels) != width*height:
        return None
    total = sx = sy = useful = 0
    for y in range(1,height-1):
        for x in range(1,width-1):
            i=y*width+x
            # RGB contrast, averaged over adjacent coarse cells.
            strength=sum(abs(pixels[i-1][c]-pixels[i+1][c])+
                         abs(pixels[i-width][c]-pixels[i+width][c]) for c in range(3))/6
            weight=max(0,min(64,strength)-8)
            total+=weight
            sx+=weight*x/(width-1)
            sy+=weight*y/(height-1)
            if .12<=x/(width-1)<=.88 and .08<=y/(height-1)<=.69:
                useful+=weight
    if not total:
        return {"detail":0,"central":0,"focus":[50,50]}
    return {"detail":round(total/((width-2)*(height-2)),2),
            "central":round(useful/total,3),
            "focus":[round(max(25,min(75,100*sx/total))),
                     round(max(25,min(75,100*sy/total)))]}


def webp_geometry(data):
    """Use the system WebP decoder on bounded input; no runtime package install."""
    name = ctypes.util.find_library("webp")
    if not name:
        raise ValueError("WebP decoder unavailable")
    webp = ctypes.CDLL(name)
    webp.WebPGetInfo.argtypes = [ctypes.c_void_p,ctypes.c_size_t,ctypes.POINTER(ctypes.c_int),ctypes.POINTER(ctypes.c_int)]
    webp.WebPGetInfo.restype = ctypes.c_int
    webp.WebPDecodeRGBAInto.argtypes = [ctypes.c_void_p,ctypes.c_size_t,ctypes.c_void_p,ctypes.c_size_t,ctypes.c_int]
    webp.WebPDecodeRGBAInto.restype = ctypes.c_void_p
    w,h=ctypes.c_int(),ctypes.c_int()
    if not webp.WebPGetInfo(data,len(data),ctypes.byref(w),ctypes.byref(h)):
        raise ValueError("Invalid WebP")
    width,height=w.value,h.value
    check_dimensions(width,height)
    # Never allocate from an unbounded image header. Decode into our own buffer.
    output=bytearray(width*height*4)
    target=(ctypes.c_ubyte*len(output)).from_buffer(output)
    if not webp.WebPDecodeRGBAInto(data,len(data),target,len(output),width*4):
        raise ValueError("WebP decode failed")
    alpha=output[3::4]
    left,top,right,bottom=width,height,0,0
    for y in range(height):
        row=alpha[y*width:(y+1)*width]
        if max(row)<=12:
            continue
        top=min(top,y);bottom=y+1
        left=min(left,next(i for i,v in enumerate(row) if v>12))
        right=max(right,width-next(i for i,v in enumerate(reversed(row)) if v>12))
    if right<=left or bottom<=top:
        raise ValueError("Artwork has no visible pixels")
    # Sample an averaged grid directly from the bounded decoded pixels (no
    # third-party library required); do not boost contrast or upscale.
    gw,gh=64,36
    pixels=[]
    for gy in range(gh):
        for gx in range(gw):
            sums=[0,0,0]
            for dy in (.2,.5,.8):
                for dx in (.2,.5,.8):
                    offset=(min(height-1,int((gy+dy)*height/gh))*width+min(width-1,int((gx+dx)*width/gw)))*4
                    for c in range(3):
                        sums[c]+=output[offset+c]
            pixels.append(tuple(v//9 for v in sums))
    return ImageInspection((width,height,(left,top,right,bottom)), composition_profile(pixels,gw,gh))


def jpeg_geometry(data):
    # JPEG is opaque; read the actual SOF marker, not a filename assumption.
    i=2
    while i+4<=len(data):
        if data[i]!=255:
            break
        while i<len(data) and data[i]==255:
            i+=1
        if i>=len(data):
            break
        marker=data[i]; i+=1
        if marker in {0xD8,0xD9,0x01} or 0xD0<=marker<=0xD7:
            continue
        if marker==0xDA or i+2>len(data):
            break
        size=int.from_bytes(data[i:i+2],"big")
        if size<2 or i+size>len(data):
            break
        if marker in {0xC0,0xC1,0xC2,0xC3,0xC5,0xC6,0xC7,0xC9,0xCA,0xCB,0xCD,0xCE,0xCF} and size>=8:
            height,width=struct.unpack(">HH",data[i+3:i+7])
            check_dimensions(width,height)
            return width,height,(0,0,width,height)
        i+=size
    raise ValueError("JPEG dimensions not found")


def stock_jpeg_composition(data, geometry):
    """Hosted Linux already provides ImageMagick. Decode only explicit,
    header-bounded JPEG bytes; emit a fixed-size in-memory sample, never an
    edited asset. Missing/failed decoders cannot certify image composition."""
    if geometry is None:
        return None
    decoder=shutil.which("magick") or shutil.which("convert")
    if not decoder:
        return None
    try:
        sample=subprocess.run([decoder,"-limit","thread","1","-limit","memory","128MiB",
            "-limit","map","128MiB","-limit","disk","0","jpeg:-",
            "-resize","64x36!","-depth","8","rgb:-"],input=data,stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,timeout=8,check=True).stdout
    except (OSError,subprocess.SubprocessError) as error:
        raise ValueError("Stock JPEG decode failed") from error
    if len(sample)!=64*36*3:
        raise ValueError("Unexpected decoded JPEG sample length")
    return composition_profile([tuple(sample[i:i+3]) for i in range(0,len(sample),3)],64,36)


def image_geometry(data):
    # Common publisher assets work on stock hosted Linux without extra packages.
    if data[:4]==b"RIFF" and data[8:12]==b"WEBP":
        return webp_geometry(data)
    # Decode other image formats when the installed decoder is available.
    # JPEG SOF is still a geometry fallback, never composition proof.
    try:
        from PIL import Image
    except ImportError as error:
        if data[:2]==b"\xff\xd8":
            geometry=jpeg_geometry(data)
            return ImageInspection(geometry,stock_jpeg_composition(data,geometry))
        raise ValueError("No verified decoder for this artwork format") from error
    with Image.open(io.BytesIO(data)) as image:
        width,height=image.size
        check_dimensions(width,height)
        bounds=image.convert("RGBA").getchannel("A").point(lambda v:255 if v>12 else 0).getbbox()
        if not bounds:
            raise ValueError("Artwork has no visible pixels")
        pixels=list(image.convert("RGB").resize((64,36),getattr(Image,"Resampling",Image).BOX).getdata())
        return ImageInspection((width,height,bounds), composition_profile(pixels,64,36))


def read_artwork(url, exact_path=False):
    req=urllib.request.Request(url,headers={"User-Agent":"EvercraftProductSync/1.0"})
    with urllib.request.urlopen(req,timeout=12) as response:
        if not marketing_url(response.url):
            raise ValueError("Unverified artwork redirect")
        if exact_path:
            expected,actual=urllib.parse.urlsplit(url),urllib.parse.urlsplit(response.url)
            if (expected.netloc,expected.path)!=(actual.netloc,actual.path):
                raise ValueError("Analysis rendition redirected to another asset")
        data=response.read(12_000_001)
    if len(data)>12_000_000:
        raise ValueError("Artwork exceeds byte budget")
    return data


def inspect_artwork(url):
    """Measure original publisher assets in place; no rehosting or image editing.
    On a minimal runner, use a proportional same-asset Contentful WebP sample
    for composition analysis only. The original remains the displayed URL."""
    url=marketing_url(url)
    if not url:
        raise ValueError("Unverified artwork origin")
    data=read_artwork(url)
    geometry=image_geometry(data)
    w,h,bounds=geometry
    parsed=urllib.parse.urlsplit(url)
    if (data[:2]==b"\xff\xd8" and not getattr(geometry,"composition",None)
            and parsed.hostname=="images.ctfassets.net" and not parsed.query and not parsed.fragment
            and w>=960 and h>=480 and 1.35<=w/h<=2.5):
        # Contentful's exact format/width transformation is not a crop or a
        # source substitution. Use its available native WebP decoder.
        sample_url=parsed._replace(query="fm=webp&w=640&q=100").geturl()
        try:
            sample=read_artwork(sample_url,exact_path=True)
            if sample[:4]!=b"RIFF" or sample[8:12]!=b"WEBP":
                raise ValueError("Publisher did not return a WebP sample")
            decoded=webp_geometry(sample)
            sw,sh,visible=decoded
            if sw!=640 or abs(sw*h-sh*w)>2*w:
                raise ValueError("Publisher sample does not preserve source aspect")
            if not getattr(decoded,"composition",None):
                raise ValueError("Publisher sample lacks decoded composition")
            return ImageInspection((w,h,bounds),decoded.composition)
        except (OSError,ValueError) as error:
            print(f"::warning::Same-image composition sample unavailable: {error}")
    return geometry


def box_frame(url, inspected):
    width, height, (left, top, right, bottom) = inspected
    w, h = right-left, bottom-top
    if not (0 <= left < right <= width and 0 <= top < bottom <= height
            and w >= 60 and h >= 100 and .25 <= w/h <= 1.8
            and w >= width*.15 and h >= height*.3):
        return None
    return {"source": url, "width": width, "height": height, "bounds": [left, top, right, bottom]}


def measured_box_artwork(row, previous, inspect):
    """Measure actual visible packaging pixels, never stretch a small box
    or replace a verified exact image with a broken or inferior rendition."""
    art = marketing_url(row.get("artwork"))
    prior_art = marketing_url(previous.get("artwork"))
    prior_frame = previous.get("artworkFrame") or {}
    retained = prior_frame if prior_art and prior_frame.get("source") == prior_art else None
    current = row.get("artworkFrame") or {}
    if art and current.get("source") == art and not exact_original_variant(art):
        return
    best = retained
    def score(frame):
        if not frame:
            return 0
        x,y,r,b = frame["bounds"]
        return (r-x)*(b-y)
    for candidate in dict.fromkeys(filter(None,(exact_original_variant(art),art))):
        try:
            if retained and retained["source"] == candidate:
                frame = retained
            else:
                frame = box_frame(candidate,inspect(candidate))
            if frame and score(frame) >= score(best):
                best = frame
            if frame and candidate == exact_original_variant(art):
                break
        except (OSError,ValueError) as error:
            print(f"::warning::Box inspection unavailable for {row['id']}: {error}")
    if best:
        row["artwork"] = best["source"]
        row["artworkFrame"] = best
    elif prior_art and art != prior_art:
        # The previous verified publisher URL is safer than a failed new image,
        # even for legacy records without measured transparency bounds.
        row["artwork"] = prior_art
        row.pop("artworkFrame",None)
    elif current.get("source") != art:
        row.pop("artworkFrame",None)



def set_hero_candidates(markup):
    """Exact first-party landing-page hero, not a neighboring product or generic banner."""
    body = re.sub(r"<script\b[^>]*>.*?</script>", "", markup, flags=re.I | re.S)
    hero = re.search(r'<div\b[^>]*data-hero-slanted-box-v=[^>]*>.*?<picture\b[^>]*>(.*?)</picture>', body, re.I | re.S)
    if hero:
        candidates = []
        for tag in re.findall(r'<(?:img|source)\b[^>]*>', hero[1], re.I):
            attrs = dict(ATTR.findall(tag))
            candidates.append(marketing_url(attrs.get("src")))
            for entry in attrs.get("srcset", "").split(","):
                fields = entry.strip().split()
                if fields:
                    candidates.append(marketing_url(fields[0]))
        candidates = list(dict.fromkeys(filter(None,candidates)))
        if candidates:
            # Compare renditions within the exact hero. Do not promote a
            # larger, unrelated social/packaging OG image over a known hero.
            yield from candidates
            return
    # The other official page layout uses its fixed full-screen hero backdrop.
    for tag in re.findall(r'<div\b[^>]*style=[^>]*>', body, re.I):
        style = dict(ATTR.findall(tag)).get("style", "")
        if "position:fixed" in style and "inset:0" in style and "background-size:cover" in style:
            image = re.search(r"background-image:url\(([^)]+)\)", style)
            if image:
                candidate = marketing_url(image[1].strip("\"'"))
                if candidate:
                    yield candidate
                    return
            break
    for tag in re.findall(r'<meta\b[^>]*>', body, re.I):
        attrs = dict(ATTR.findall(tag))
        if attrs.get("property") == "og:image":
            yield marketing_url(attrs.get("content"))


def exact_original_variant(url):
    """Contentful's untransformed original is the same exact publisher asset.
    Never alter signed, cropped, or unknown query parameters on a URL.
    """
    if not url:
        return None
    parts = urllib.parse.urlsplit(url)
    if parts.hostname != "images.ctfassets.net" or not parts.query or parts.fragment:
        return None
    params = urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
    if not params or any(k not in {"q", "w", "h", "fm", "fl"} for k, _ in params):
        return None
    if any(k == "fl" and v not in {"progressive", "lossless"} for k, v in params):
        return None
    return marketing_url(parts._replace(query="").geturl())


def artwork_identity(url):
    """Only equate the exact publisher asset and its permitted renditions."""
    path = marketing_url(url)
    return exact_original_variant(path) or path


def normalize_artist_credit(value):
    # Accept explicit publisher attribution, not a page author, copyright,
    # card name, placeholder, or arbitrary nearby prose.
    copy = re.sub(r"\s+", " ", html.unescape(value or "")).strip()
    match = re.search(r"(?i)(?:^|[|·–—]\s*)(?:Illustrated by|Illustration by|Art by|Artist)\s*:?\s+([^|·©<>]+)", copy)
    if not match:
        return None
    name = match[1].strip(" .")
    if (not 2 <= len(name) <= 100 or not any(c.isalpha() for c in name)
            or any(not (c.isalpha() or c in " .,'’&-‑") for c in name)
            or re.search(r"\b(?:unknown|uncredited|tbd|pending|copyright|rights reserved|wizards of the coast|not available|not credited)\b", name, re.I)):
        return None
    return "Illustrated by " + name


def image_tag_assets(tag):
    attrs = dict(ATTR.findall(tag))
    urls = [attrs.get("src"), attrs.get("data-src")]
    urls.extend(entry.strip().split()[0] for entry in attrs.get("srcset", "").split(",") if entry.strip())
    return {identity for url in urls if url and (identity := artwork_identity(url))}


def exact_image_credits(markup):
    """Image-specific publisher evidence. Never search page-wide artist text.

    A caption is applicable only when its figure or immediately preceding
    image-only block has one distinct asset (responsive renditions count once).
    Multiple distinct names for one asset remain ambiguous.
    """
    evidence = {}
    def add(paths, value):
        credit = normalize_artist_credit(value)
        if credit and len(paths) == 1:
            evidence.setdefault(next(iter(paths)), set()).add(credit)

    # Exclude scripts/styles: serialized or injected markup is not a caption.
    markup = re.sub(r"<(script|style)\b[^>]*>.*?</\1>", "", markup or "", flags=re.I|re.S)
    for tag in re.findall(r"<img\b[^>]*>", markup, re.I):
        attrs = dict(ATTR.findall(tag))
        for field in ("alt", "title", "data-credit"):
            add(image_tag_assets(tag), attrs.get(field))
    def paths(block):
        return set().union(*(image_tag_assets(tag) for tag in re.findall(r"<img\b[^>]*>", block, re.I)))
    for figure in re.findall(r"<figure\b[^>]*>.*?</figure>", markup, re.I|re.S):
        for caption in re.findall(r"<figcaption\b[^>]*>(.*?)</figcaption>", figure, re.I|re.S):
            add(paths(figure), text(caption))
    # Some official editorial layouts use an image-only paragraph followed
    # directly by an explicit credit paragraph instead of semantic figures.
    for block, caption in re.findall(r"(<p\b[^>]*>\s*(?:<a\b[^>]*>\s*)?<img\b[^>]*>\s*(?:</a>\s*)?</p>)\s*<p\b[^>]*>(.*?)</p>", markup, re.I|re.S):
        add(paths(block), text(caption))
    return evidence


def apply_expansion_credit(art, candidates, sources):
    """Enrich only the selected image; never change composition or source link."""
    if not art:
        return art
    identity = artwork_identity(art.get("path"))
    fresh, prior = {}, {}
    for source, markup in sources:
        for credit in exact_image_credits(markup).get(identity, ()):
            fresh.setdefault(credit.casefold(), (credit, source))
    # Curated approvals are exact original-asset evidence, not set-wide names.
    for reviewed in REVIEWED_SET_ART.values():
        if artwork_identity(reviewed["path"]) == identity:
            credit = normalize_artist_credit(reviewed.get("credit"))
            if credit:
                fresh.setdefault(credit.casefold(), (credit, reviewed["source"]))
    embedded = REVIEWED_ART_CREDITS.get(identity)
    if embedded:
        fresh.setdefault(embedded[0].casefold(), embedded)
    for candidate in [art, *candidates]:
        if candidate and artwork_identity(candidate.get("path")) == identity:
            credit = normalize_artist_credit(candidate.get("credit"))
            if credit:
                prior.setdefault(credit.casefold(), (credit, candidate.get("creditSource") or candidate.get("source")))
    result = {k: v for k, v in art.items() if k not in {"credit", "creditSource"}}
    # Newly explicit conflicting names fail closed; a temporary missing page
    # cannot erase last-good evidence for the same immutable image.
    choices = fresh or prior
    if len(choices) == 1:
        credit, source = next(iter(choices.values()))
        result.update(credit=credit, creditSource=source)
    return result


def measured_expansion_art(candidates, previous, inspect):
    """Keep a verified last-good record, prefer exact original pixels, and
    replace art only after measuring the source asset rather than its filename.
    """
    retained = previous if isinstance(previous, dict) and marketing_url(previous.get("path")) else None
    if not inspect:
        return next((asset for asset in candidates if asset and asset.get("width") and asset.get("height")), retained)
    best = None
    seen = set()
    candidate_urls = set()
    def score(asset):
        if not asset:
            return (0, 0, 0, 0)
        w,h=int(asset.get("width") or 0),int(asset.get("height") or 0)
        if asset.get("kind")!="expansion":
            return (0,w*h,0,int(not urllib.parse.urlsplit(asset["path"]).query))
        # An exact, approved illustration outranks a generic marketing field.
        # For unreviewed art, require decoded coarse detail and center coverage
        # before it can displace a previously approved presentation.
        framed=asset.get("artworkComposition") or {}
        role=asset.get("artRole")
        strong=(asset.get("kind")=="expansion" and w>=1200 and h>=675
                and (framed.get("reviewed") is True or
                     framed.get("detail",0)>=4 and framed.get("central",0)>=.45))
        tier=2 if strong and role in {"illustration","announcement"} else 1 if strong else 0
        # Usable pixels in the actual 16:9 hero and smaller portrait-ish tile,
        # rather than raw pixel count that rewards an excessively wide image.
        usable=min(w,h*16/9)*min(h,w*9/16)
        return (tier,int(usable),w*h,int(not urllib.parse.urlsplit(asset["path"]).query))
    # Recheck existing compressed URLs even when the page hasn't changed.
    # A previously measured immutable original need not be downloaded again.
    candidates = [asset for asset in candidates if asset and asset.get("path")]
    if retained:
        candidates.append(retained)
    for candidate in candidates:
        url = marketing_url(candidate["path"])
        if not url or url in candidate_urls:
            continue
        candidate_urls.add(url)
        original = exact_original_variant(url)
        for path in dict.fromkeys(filter(None, (original, url))):
            if path in seen:
                continue
            seen.add(path)
            if (retained and retained.get("qualityVerified") and path == retained["path"]
                    and (retained.get("artworkComposition") or retained.get("kind")!="expansion")):
                verified = {**candidate, **retained}
            else:
                try:
                    inspected=inspect(path)
                    w,h,bounds=inspected
                    if not (960 <= w <= 4800 and 480 <= h <= 3000 and 1.35 <= w/h <= 2.5):
                        continue
                    if candidate.get("kind")=="expansion" and (bounds[2]-bounds[0]<.95*w or bounds[3]-bounds[1]<.95*h):
                        continue
                    verified = {**candidate, "path":path, "width":w, "height":h, "qualityVerified":True}
                    if candidate.get("kind")=="expansion":
                        profile=getattr(inspected,"composition",None)
                        # Reviewed focal point belongs only to the exact original.
                        reviewed=next((v for v in REVIEWED_SET_ART.values()
                                       if v["path"]==path and v["source"]==candidate.get("source")),None)
                        if reviewed:
                            profile={**(profile or {}),"reviewed":True,"focus":reviewed["focus"]}
                        if profile:
                            verified["artworkComposition"]={"version":1,**profile}
                            verified["artworkFocus"]=(retained.get("artworkFocus") or [50,50]
                                if retained and retained.get("path")==path and not reviewed
                                and candidate.get("artRole")=="backdrop" else profile["focus"])
                except (OSError, ValueError) as error:
                    print(f"::warning::Expansion artwork unavailable: {error}")
                    continue
            # Stable source-priority tie: a newly published equal-resolution
            # illustration can replace an older one, not an unrelated later
            # candidate from the same page.
            if score(verified) > score(best):
                best = verified
            if path == original:
                # A successfully measured original is preferable to its
                # permitted resize/format derivative of the same asset.
                break
    # A source outage, crop, or smaller derivative must not downgrade artwork.
    return best if best and score(best) >= score(retained) else retained


def announcement_art(markup, source, product, label):
    """An announcement must mention the exact expansion in its own title and
    link its actual official product page. Never accept adjacent news/ads."""
    body=article_body(markup)
    heading=re.search(r"<h1\b[^>]*>(.*?)</h1>",body,re.I|re.S)
    title=re.search(r"<title\b[^>]*>(.*?)</title>",markup,re.I|re.S)
    heading_text=text(heading[1]) if heading else text(title[1]) if title else ""
    if (not body or not set_key(label) or set_key(label) not in key(heading_text)
            or re.search(r"\b(?:decklists?|bundle|superdrop|secret lair)\b",heading_text,re.I)):
        return []
    links=re.findall(r'<a\b[^>]*\bhref=["\']([^"\']+)["\']',body,re.I)
    if not any(product_url(link)==product for link in links):
        return []
    approved=REVIEWED_SET_ART.get(product) or {}
    result=[]
    figure=relevant_figure_art(body,source,"expansion",label)
    if figure:
        result.append({**figure,"artRole":"illustration"})
    for tag in re.findall(r"<meta\b[^>]*>",markup,re.I):
        attrs=dict(ATTR.findall(tag))
        path=marketing_url(attrs.get("content")) if attrs.get("property")=="og:image" else None
        if not path or re.search(r"\b(?:bundle|decklist|booster|logo|packaging|thumbnail)\b",
                                 urllib.parse.urlsplit(path).path.replace("_"," "),re.I):
            continue
        asset=marketing_art(path,{},source,"expansion",label+" official announcement artwork")
        if asset:
            # Open Graph images have no semantic guarantee; decoded quality
            # evidence is required for automatic promotion. Exact reviewed
            # asset metadata also supplies source attribution.
            if approved.get("source")==source and approved.get("path")==path:
                asset.update(alt=approved["alt"],credit=approved["credit"])
                asset["artRole"]="illustration"
            else:
                asset["artRole"]="announcement"
            result.append(asset)
    return result


def expansion_record(url, label, day, page, known, previous, inspect, articles=()):
    series = url.rsplit("/", 1)[-1]
    prior = next((r for r in previous if r.get("source") == url), {})
    related = [r for r in known if r.get("productSetSource") == url
               or set_key(r.get("set", {}).get("name", "")) == set_key(label)]
    code = next((r["set"]["parent_set_code"] for r in related if r.get("set", {}).get("parent_set_code")), series)
    row = {**prior, "id": prior.get("id") or "expansion:"+code, "title": label,
           "source": url, "series": series, "released": day or prior.get("released"),
           "set": {"code": code, "name": label}}
    # Exact collecting illustrations outrank landing-page marketing images;
    # retain the credited illustration when its verified source remains valid.
    reviewed = [r.get("expansionArtwork") for r in reversed(related) if r.get("expansionArtwork")]
    candidates = [asset for source,markup in articles for asset in announcement_art(markup,source,url,label)]
    candidates += [{**asset,"artRole":"illustration"} for asset in reviewed]
    candidates += [{"kind":"expansion","path":asset,"source":url,"artRole":"backdrop",
                    "alt":"Official set artwork for "+label}
                   for asset in list(dict.fromkeys(filter(None, set_hero_candidates(page))))[:4]]
    art = measured_expansion_art(candidates, prior.get("expansionArtwork"), inspect)
    if art:
        sources = [(url, page), *articles]
        row["expansionArtwork"] = apply_expansion_credit(
            art, [*candidates, prior.get("expansionArtwork")], sources)
        if not row["expansionArtwork"].get("credit"):
            print(f"Expansion attribution pending: {label}; retry on next publisher refresh")
    return row


def catalog_rows(url, label, day, products, known):
    series = url.rsplit("/", 1)[-1]
    related = [r for r in known if product_url(r.get("source") or "") == url
               or r.get("productSetSource") == url
               or set_key((r.get("set") or {}).get("name", "")) == set_key(label)]
    set_info = next((r["set"] for r in related if (r.get("set") or {}).get("code")), None)
    if not set_info:
        set_info = {"name": label + " Commander", "code": series}
    standard = products["standard"]
    premium = products["collector"]
    rows = []
    for slug, item in standard.items():
        if not item:
            continue
        prior = next((r for r in reversed(related) if key(r.get("deck") or "") == slug
                      or r.get("publisherProductId") == item["publisherProductId"]), {})
        row = {**item, "id": prior.get("id") or f"precon:official:{series}:{slug}", "series": series,
               "title": prior.get("title") or item["deck"], "set": set_info,
               "source": prior.get("source") or url, "productSetSource": url,
               "productSource": SHOP, "released": day, "status": "list_pending"}
        # The publisher currently spells this collector SKU Asgaard. Record the
        # explicitly corroborated alias only for this specific release.
        edition = premium.get(slug)
        if not edition and series == "marvel-darkhold-destiny" and slug == "gods-of-asgard":
            edition = premium.get("gods-of-asgaard")
        if edition:
            row["specialEdition"] = {k: v for k, v in edition.items() if k != "strategy"}
            if edition.get("msrp"):
                row["msrp"] = {**prior.get("msrp", {}), **row.get("msrp", {}), **edition["msrp"]}
        rows.append(row)
    return rows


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
    exact_credits = exact_image_credits(body) if kind == "expansion" else {}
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
            if kind == "expansion":
                names = exact_credits.get(artwork_identity(attr.get("src")), set())
                credit = next(iter(names)) if len(names) == 1 else ""
            else:
                credit = artist[0].strip(" .") if artist else ""
            asset = marketing_art(attr.get("src"),attr,source,kind,alt,credit)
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
    selected = max(candidates,key=lambda asset:asset["width"]*asset["height"],default=None)
    return apply_expansion_credit(selected,candidates,[(source, markup)])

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
            or set_key(series) == set_key(row.get("series") or "")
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


def sync(snapshot, fetch=download, inspect=None):
    if fetch is download and inspect is None:
        inspect = inspect_artwork
    bundled = json.loads((ROOT / "feed5.json").read_text())
    incremental = {kind: {row["id"]: row for row in snapshot.get(kind, [])} for kind in ("precons", "sl")}
    known = {kind: bundled[kind] + list(incremental[kind].values()) for kind in incremental}
    expansions = {r["id"]:r for r in snapshot.get("expansions", [])}
    urls = {}
    # The existing umbrella's older provenance points to the storefront,
    # not an article. Keep its exact publisher schedule in the existing scan.
    if any(row.get("id") == DOOMSDROP_ID and row.get("url") == DOOMSDROP_STORE for row in known["sl"]):
        urls[DOOMSDROP_ARTICLE] = None
    news_links = set()
    for index in INDEXES:
        try:
            markup=fetch(ORIGIN + index)
            urls.update(dict.fromkeys(discover(markup)))
            news_links.update(filter(None,(normalized_url(link) for link in re.findall(
                r'<a\b[^>]*\bhref=["\']([^"\']+)["\']',markup,re.I))))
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
    try:
        shop = fetch(SHOP)
        sets = upcoming_sets(shop)
        if not sets:
            print("::warning::Publisher Coming Soon navigation unavailable; retaining known expansion records")
        # Previously verified product pages remain eligible once a set leaves
        # Coming Soon. Don't lose release corrections or list identities.
        for row in known["precons"]:
            url = product_url(row.get("productSetSource") or row.get("source") or "")
            if url and row.get("released", "") >= (dt.date.today()-dt.timedelta(days=30)).isoformat():
                label = re.sub(r" Commander$", "", row.get("set", {}).get("name", ""), flags=re.I)
                if label:
                    sets.setdefault(url,label)
        for old in expansions.values():
            if old.get("released") and old["released"] >= (dt.date.today()-dt.timedelta(days=30)).isoformat():
                url = product_url(old.get("source") or "")
                if url:
                    sets.setdefault(url,old["title"])
        if not sets:
            print("Official shop discovery unavailable; retaining verified products")
        else:
            parsed = shop_products(shop, sets)
            with ThreadPoolExecutor(max_workers=4) as executor:
                date_pages = list(executor.map(fetch_page, sets))
            for (url, label), page in zip(sets.items(), date_pages):
                day = catalog_set_date(page)
                # Independent expansion records do not require Commander products or previews.
                if page:
                    # Discover exact set-specific articles without increasing
                    # the scheduled frequency or displacing product/list scans.
                    key_slug=set_key(label)
                    linked=set(filter(None,(normalized_url(link) for link in re.findall(
                        r'<a\b[^>]*\bhref=["\']([^"\']+)["\']',page,re.I))))
                    candidates=sorted(link for link in news_links|linked if key_slug and
                        key_slug in link.rsplit("/",1)[-1] and not re.search(
                            r"decklists?|secret-lair|superdrop",link.rsplit("/",1)[-1]))
                    exact=REVIEWED_SET_ART.get(url,{}).get("source")
                    prior_art=next((v.get("expansionArtwork",{}) for v in expansions.values() if v.get("source")==url),{})
                    prior_source=normalized_url(prior_art.get("source") or "")
                    candidates=list(dict.fromkeys(filter(None,[exact,prior_source,*candidates])))[:4]
                    page_cache=dict(zip(sources,pages))
                    articles=[(link,page_cache[link] if link in page_cache else fetch_page(link)) for link in candidates]
                    expansion = expansion_record(url,label,day,page,known["precons"],list(expansions.values()),inspect,articles)
                    expansions[expansion["id"]] = expansion
                    verified = True
                expected = len(parsed[url]["standard"])
                if not day:
                    print(f"Product coverage unavailable: {label}: exact release date not verified")
                    continue
                rows = catalog_rows(url,label,day,parsed[url],known["precons"])
                print(f"Product coverage: {label}: {len(rows)}/{expected} named standard decks; "
                      f"{sum(bool(r.get('specialEdition')) for r in rows)} matched collector editions")
                prior_named = {key(r.get("deck") or "") for r in known["precons"]
                               if r.get("deck") and (r.get("productSetSource") == url or
                                   set_key(r.get("set", {}).get("name", "")) == set_key(label))}
                missing = prior_named - {key(r["deck"]) for r in rows}
                # The landing page is an independent signal that a product
                # line exists; don't certify a zero-row catalog as complete.
                has_deck_line = bool(re.search(r">\s*(?:Commander Decks|Collector['’]s Edition Commander Decks|Premium Edition Commander Decks)\s*<", page, re.I))
                if missing or len(rows) != expected or (has_deck_line and not rows):
                    print(f"::warning::Incomplete official product coverage for {label}; "
                          f"retaining {len(missing)} previously verified named decks")
                if any(not r.get("artwork") for r in rows):
                    print(f"::warning::Exact product artwork unavailable for one or more {label} decks")
                for row in rows:
                    previous = incremental["precons"].get(row["id"], {})
                    if previous.get("status") == "list_confirmed" or any(
                            r.get("id") == row["id"] and r.get("status") == "list_confirmed" for r in known["precons"]):
                        row.pop("status")
                    incremental["precons"][row["id"]] = {**previous, **row}
                    known["precons"].append(row)
                verified = verified or bool(rows)
    except (OSError, ValueError) as error:
        print(f"Official shop scan unavailable: {error}; retaining verified products")
    if inspect:
        # All existing product imagery uses the same measured exact-source
        # contract; do not lose a previously verified box or promotional image.
        prior = {kind:{r["id"]:r for r in bundled[kind]+snapshot.get(kind,[])}
                 for kind in ("precons","sl")}
        floor = (dt.date.today()-dt.timedelta(days=30)).isoformat()
        boxes = [row for row in incremental["precons"].values()
                 if row.get("deck") and marketing_url(row.get("artwork"))
                 and row.get("released","") >= floor]
        promos = [row for row in incremental["sl"].values()
                  if row.get("promotionalArtwork") and (not row.get("start") or row["start"] >= floor)]
        def measure_box(row):
            measured_box_artwork(row,prior["precons"].get(row["id"],{}),inspect)
        def measure_promo(row):
            old = prior["sl"].get(row["id"],{}).get("promotionalArtwork")
            art = measured_expansion_art([row["promotionalArtwork"]],old,inspect)
            if art:
                row["promotionalArtwork"] = art
            else:
                row.pop("promotionalArtwork",None)
        with ThreadPoolExecutor(max_workers=4) as executor:
            list(executor.map(measure_box,boxes[:60]))
            list(executor.map(measure_promo,promos[:30]))
    if not verified:
        raise ValueError("No official product updates could be verified; previous snapshot kept.")
    return {"schema": 1, "expansions": sorted(expansions.values(), key=lambda row: row["id"]), **{kind: sorted(rows.values(), key=lambda row: row["id"])
                           for kind, rows in incremental.items()}}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    previous = json.loads(args.output.read_text()) if args.output.exists() else {}
    current = sync(previous)
    current["checkedAt"] = dt.datetime.now(dt.timezone.utc).isoformat()
    if not current["precons"] and not current["sl"] and not current["expansions"]:
        raise SystemExit("No validated official products were available.")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    staged = args.output.with_suffix(".tmp")
    staged.write_text(json.dumps(current, ensure_ascii=False, separators=(",", ":")) + "\n")
    staged.replace(args.output)
    print(f"Verified {len(current['expansions'])} expansions, {len(current['precons'])} precons and {len(current['sl'])} Secret Lair drops")


if __name__ == "__main__":
    main()
