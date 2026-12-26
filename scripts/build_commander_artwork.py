"""Compile a scoped commander cover manifest from a complete provider stream."""
import datetime as dt
import gzip
import json
import re
import unicodedata
import urllib.parse
from collections import Counter
from pathlib import Path

DEFAULT_KIND = "scryfall-default-cards"
BOOTSTRAP_KIND = "verified-exact-print-audit"
# Projected complete Commander coverage plus a 31% illustration reserve remains
# below this decoded ceiling.
# Public delivery is content-encoded; the compiler and browser both enforce
# the same bound before parsing, and retain the last verified manifest on excess.
MAX_MANIFEST_BYTES = 24 * 1024 * 1024
MAX_REVIEWED_ASSETS = 16_000
MAX_COMPRESSED_BYTES = 128 * 1024 * 1024
MAX_DECOMPRESSED_BYTES = 2 * 1024 * 1024 * 1024
MAX_LINE_BYTES = 512 * 1024
MAX_SOURCE_ROWS = 300_000
MIN_BULK_ROWS = 50_000
MIN_BULK_ELIGIBLE = 8_000
UUID = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")
SHA256 = re.compile(r"[0-9a-f]{64}")
EXTRAS = {"art_series", "token", "double_faced_token", "emblem", "planar", "scheme", "vanguard"}
COUNTS = ("eligiblePrintings", "uniqueIllustrations", "approvedExact",
          "approvedIdentical", "held", "missing", "unreviewed")
PROVIDER_CROSSOVER_MARKERS = {"universesbeyond", "godzillaseries"}
ASSET_FIELDS = {"oracleId", "face", "illustrationId", "url", "artist", "credit", "sha256"}
# Exact original Magic sets whose published historical record may have no
# gallery or printed collector. This is not a general Gatherer licensing rule.
# Tuple titles are exact pinned provider set names, not fuzzy publisher names.
# Four audited publisher labels differ: CNS: Magic: The Gathering—Conspiracy;
# BIG: Outlaws of Thunder Junction: The Big Score; M15: Magic 2015 Core Set;
# CM2: Commander Anthology 2018. Their canonical URLs, collector numbers,
# exact names/artists, multiverse IDs and resource identities were independently verified.
# Further exact publisher label exceptions: C13 Commander 2013 Edition,
# CMD Magic: The Gathering-Commander, MM2 Modern Masters 2015 Edition,
# MM3 Modern Masters 2017 Edition, TSB Time Spiral "Timeshifted".
ARCHIVAL_GATHERER_SETS = {
    "leg": ("LE", "Legends", True),
    "ice": ("IA", "Ice Age", True),
    "chk": ("CHK", "Champions of Kamigawa", False),
    "ptk": ("PK", "Portal Three Kingdoms", False),
    "bok": ("BOK", "Betrayers of Kamigawa", False),
    "sok": ("SOK", "Saviors of Kamigawa", False),
    "chr": ("CH", "Chronicles", True),
    "hml": ("HM", "Homelands", True),
    "all": ("AL", "Alliances", True),
    "inv": ("IN", "Invasion", False),
    "mir": ("MI", "Mirage", True),
    "wth": ("WL", "Weatherlight", True),
    "tmp": ("TE", "Tempest", True),
    "pcy": ("PR", "Prophecy", False),
    "pls": ("PS", "Planeshift", False),
    "10e": ("10E", "Tenth Edition", False),
    "cma": ("CMA", "Commander Anthology", False),
    "dmr": ("DMR", "Dominaria Remastered", False),
    "mh2": ("MH2", "Modern Horizons 2", False),
    "rav": ("RAV", "Ravnica: City of Guilds", False),
    "tsp": ("TSP", "Time Spiral", False),
    "ala": ("ALA", "Shards of Alara", False),
    "avr": ("AVR", "Avacyn Restored", False),
    "bng": ("BNG", "Born of the Gods", False),
    "c19": ("C19", "Commander 2019", False),
    "dis": ("DIS", "Dissension", False),
    "dtk": ("DTK", "Dragons of Tarkir", False),
    "ema": ("EMA", "Eternal Masters", False),
    "grn": ("GRN", "Guilds of Ravnica", False),
    "dgm": ("DGM", "Dragon's Maze", False),
    "eve": ("EVE", "Eventide", False),
    "gpt": ("GPT", "Guildpact", False),
    "emn": ("EMN", "Eldritch Moon", False),
    "frf": ("FRF", "Fate Reforged", False),
    "dom": ("DOM", "Dominaria", False),
    "bfz": ("BFZ", "Battle for Zendikar", False),
    "dst": ("DST", "Darksteel", False),
    "gtc": ("GTC", "Gatecrash", False),
    "isd": ("ISD", "Innistrad", False),
    "jou": ("JOU", "Journey into Nyx", False),
    "jud": ("JUD", "Judgment", False),
    "khc": ("KHC", "Kaldheim Commander", False),
    "ktk": ("KTK", "Khans of Tarkir", False),
    "lgn": ("LGN", "Legions", False),
    "lrw": ("LRW", "Lorwyn", False),
    "m13": ("M13", "Magic 2013", False),
    "mbs": ("MBS", "Mirrodin Besieged", False),
    "mh1": ("MH1", "Modern Horizons", False),
    "m19": ("M19", "Core Set 2019", False),
    "plc": ("PLC", "Planar Chaos", False),
    "rna": ("RNA", "Ravnica Allegiance", False),
    "ogw": ("OGW", "Oath of the Gatewatch", False),
    "mor": ("MOR", "Morningtide", False),
    "ons": ("ONS", "Onslaught", False),
    "rix": ("RIX", "Rivals of Ixalan", False),
    "nph": ("NPH", "New Phyrexia", False),
    "one": ("ONE", "Phyrexia: All Will Be One", False),
    "mrd": ("MRD", "Mirrodin", False),
    "roe": ("ROE", "Rise of the Eldrazi", False),
    "rtr": ("RTR", "Return to Ravnica", False),
    "scg": ("SCG", "Scourge", False),
    "shm": ("SHM", "Shadowmoor", False),
    "soi": ("SOI", "Shadows over Innistrad", False),
    "tor": ("TOR", "Torment", False),
    "uma": ("UMA", "Ultimate Masters", False),
    "wwk": ("WWK", "Worldwake", False),
    "zen": ("ZEN", "Zendikar", False),
    "znc": ("ZNC", "Zendikar Rising Commander", False),
    "big": ("BIG", "The Big Score", False),
    "cm2": ("CM2", "Commander Anthology Volume II", False),
    "cns": ("CNS", "Conspiracy", False),
    "apc": ("AP", "Apocalypse", False),
    "exo": ("EX", "Exodus", False),
    "m15": ("M15", "Magic 2015", False),
    "a25": ("A25", "Masters 25", False),
    "brr": ("BRR", "The Brothers' War Retro Artifacts", False),
    "cc1": ("CC1", "Commander Collection: Green", False),
    "cm1": ("CM1", "Commander's Arsenal", False),
    "ddc": ("DDC", "Duel Decks: Divine vs. Demonic", False),
    "ddl": ("DDL", "Duel Decks: Heroes vs. Monsters", False),
    "ddn": ("DDN", "Duel Decks: Speed vs. Cunning", False),
    "c13": ("C13", "Commander 2013", False),
    "cmd": ("CMD", "Commander 2011", False),
    "tsb": ("TSB", "Time Spiral Timeshifted", False),
    "mm2": ("MM2", "Modern Masters 2015", False),
    "mm3": ("MM3", "Modern Masters 2017", False),
    "mmq": ("MM", "Mercadian Masques", False),
    "nem": ("NE", "Nemesis", False),
    "ody": ("OD", "Odyssey", False),
    "ulg": ("GU", "Urza's Legacy", False),
    "usg": ("UZ", "Urza's Saga", False),
    "ddq": ("DDQ", "Duel Decks: Blessed vs. Cursed", False),
    "dds": ("DDS", "Duel Decks: Mind vs. Might", False),
    "ddu": ("DDU", "Duel Decks: Elves vs. Inventors", False),
    "drb": ("DRB", "From the Vault: Dragons", False),
    "pca": ("PCA", "Planechase Anthology", False),
    "v11": ("V11", "From the Vault: Legends", False),
    "v16": ("V16", "From the Vault: Lore", False),
}


class ArtworkSourceError(ValueError):
    """An incomplete, ambiguous or untrusted artwork input."""


def require(condition, label):
    if not condition:
        raise ArtworkSourceError(label)


def uid(value):
    return isinstance(value, str) and UUID.fullmatch(value) is not None


def label(value):
    return isinstance(value, str) and 0 < len(value) <= 180 and value == value.strip() and all(ord(c) >= 32 for c in value)


def timestamp(value):
    try:
        result = dt.datetime.fromisoformat(value)
        require(result.utcoffset() is not None, "Unzoned artwork source timestamp")
        return result.astimezone(dt.timezone.utc)
    except (TypeError, ValueError, OverflowError) as exc:
        raise ArtworkSourceError("Invalid artwork source timestamp") from exc


def scryfall_rendition(url, printing, *, allow_provider_stamp=False):
    if not isinstance(url, str) or len(url) > 240 or not uid(printing):
        return False
    base, sep, query = url.partition("?")
    return re.fullmatch(r"https://cards\.scryfall\.io/(?:art|art_crop)/front/"
                        + f"{printing[0]}/{printing[1]}/{printing}"
                        + r"\.(?:jpg|webp)", base) is not None and (
                            not sep or (allow_provider_stamp and bool(re.fullmatch(r"[0-9]{1,15}", query))))


def provider_front_evidence(image_uris, printing):
    """Accept the current art field and the legacy art_crop spelling as identity evidence only."""
    if not isinstance(image_uris, dict):
        return False
    # During a provider schema transition both may appear. An inconsistent
    # present field is not evidence for the selected printing. The published
    # rendition remains the original registry URL, not either incoming URL.
    renditions = [image_uris[key] for key in ("art", "art_crop") if key in image_uris]
    return bool(renditions) and all(
        scryfall_rendition(url, printing, allow_provider_stamp=True) for url in renditions)


def provenance(url, host):
    if not isinstance(url, str) or len(url) > 600 or any(ord(c) < 32 for c in url):
        return False
    try:
        p = urllib.parse.urlsplit(url)
        return p.scheme == "https" and p.netloc == host and bool(p.path and p.path != "/")
    except ValueError:
        return False


def slug(name):
    folded = unicodedata.normalize("NFKD", name.split(" // ", 1)[0]).lower()
    return re.sub(r"[^a-z0-9]+", "-", folded).strip("-")


def gatherer_slug(name):
    """Return Gatherer's exact Unicode-preserving route slug."""
    value = name.split(" // ", 1)[0].lower().replace("'", "").replace("’", "").replace('"', "")
    value = re.sub(r"[^\w]+", "-", value, flags=re.UNICODE).strip("-")
    return urllib.parse.quote(value, safe="-")


def asset_key(oracle, illustration):
    return f"{oracle}:front:{illustration}"


def exact_treatment_key(oracle, illustration, printing):
    # A treatment-specific source belongs to exactly this reviewed printing,
    # even when the provider reuses its ordinary illustration identifier.
    return f"{asset_key(oracle, illustration)}:print:{printing}"


def exact_publisher_card_evidence(review, printed):
    """A publisher card asset that identifies this exact collector/artist pair."""
    collector = printed.split("/", 1)[1] if isinstance(printed, str) and "/" in printed else None
    kind = review.get("publisherEvidenceKind")
    common = (review.get("publisherCollectorNumber") == collector
            and review.get("publisherArtist") == review.get("artist")
            and provenance(review.get("publisherAssetUrl"), "media.wizards.com")
            and review.get("publisherAssetContentType") in {"image/png", "image/jpeg", "image/webp"}
            and type(review.get("publisherAssetBytes")) is int
            and 0 < review["publisherAssetBytes"] <= 20 * 1024 * 1024
            and isinstance(review.get("publisherAssetSha256"), str)
            and SHA256.fullmatch(review["publisherAssetSha256"])
            and type(review.get("publisherAssetWidth")) is int
            and type(review.get("publisherAssetHeight")) is int
            and 100 <= review["publisherAssetWidth"] <= 10_000
            and 100 <= review["publisherAssetHeight"] <= 10_000)
    if kind == "contentful-official-card-image":
        return bool(common and isinstance(review.get("publisherEntryId"), str)
                    and re.fullmatch(r"[A-Za-z0-9]{20,24}", review["publisherEntryId"]))
    if kind == "official-gallery-card-image":
        score = review.get("publisherVisualNcc")
        return bool(common and type(score) is float and 0.7 <= score <= 1.0)
    return False


def exact_archival_gatherer_evidence(review, printed):
    """Exact first-party historical card record, independently of gallery media."""
    if not isinstance(printed, str) or not re.fullmatch(r"[a-z0-9]{2,8}/[0-9]+", printed):
        return False
    code, collector = printed.split("/")
    scope = ARCHIVAL_GATHERER_SETS.get(code)
    if scope is None:
        return False
    publisher_set, _title, unnumbered = scope
    resource = review.get("publisherResourceId")
    route_variant = review.get("publisherCardNumberVariant")
    number = route_variant or ("0" if unnumbered else collector)
    multiverse = review.get("publisherMultiverseId")
    name = review.get("name")
    card_slug = gatherer_slug(name) if label(name) else None
    score = review.get("publisherVisualNcc")
    return bool(type(multiverse) is int and 0 < multiverse < 10_000_000
                and isinstance(resource, str) and re.fullmatch(r"[A-F0-9]{64}", resource)
                and isinstance(card_slug, str)
                # Only the two positively reviewed non-star Planeshift routes.
                and (route_variant is None or (code == "pls" and collector in {"74", "107"}
                     and route_variant == collector + "a"))
                and card_slug == gatherer_slug(name)
                and review.get("publisherEvidenceUrl") ==
                    f"https://gatherer.wizards.com/{publisher_set}/en-us/{number}/{card_slug}"
                and review.get("publisherAssetUrl") ==
                    f"https://gatherer-static.wizards.com/Cards/medium/{resource}.webp"
                and type(review.get("publisherAssetBytes")) is int
                and 0 < review["publisherAssetBytes"] <= 20 * 1024 * 1024
                and isinstance(review.get("publisherAssetSha256"), str)
                and SHA256.fullmatch(review["publisherAssetSha256"])
                and type(review.get("publisherAssetWidth")) is int
                and type(review.get("publisherAssetHeight")) is int
                and 100 <= review["publisherAssetWidth"] <= 10_000
                and 100 <= review["publisherAssetHeight"] <= 10_000
                and type(score) is float and 0.82 <= score <= 1.0)


# Secret Lair is a mixed-rights product. These exact original Thalia printings
# were independently matched to the publisher product article and printed
# collector/artist, and their untouched provider artwork passed visual review.
EXACT_ORIGINAL_PRODUCT_ARTICLE = 'https://magic.wizards.com/en/news/announcements/secret-lair-drop-series-thalia-tie-mtg-arena-2020-02-28'
EXACT_ORIGINAL_PRODUCT_ARTICLE_SHA256 = 'af2d859ef524ab4dded3d3c6d0a0092b8b0620e152d5e73d9be328f72bb9df17'
EXACT_ORIGINAL_PRODUCT_FIELDS = ('printing', 'name', 'oracleId', 'illustrationId', 'artist', 'publisherAssetUrl', 'publisherAssetSha256', 'sha256')
EXACT_ORIGINAL_PRODUCT_PRINTS = {
    'b05031dc-f99c-49d3-9a20-3453587d8dea': ('sld/37', 'Thalia, Guardian of Thraben', '9b7f1d05-707c-4ed3-9f0e-8ced1232c2ee', 'dba2fba7-c1b0-4d41-a5fb-4e79569d017b', 'Magali Villeneuve', 'https://media.wizards.com/2020/sl2/en_ShkkV38GJp.png', '72675060ed1767bd9c625de729c18b047d4fc8e4d7ba2dd963e87c58d6ed0e15', 'bd355fe19bc27166b0adb28c45574c8e832118a2a0e4c3201e5151ebc0fdc007'),
    '1bbde9d9-1723-4f26-8700-63c459ac80cb': ('sld/38', 'Thalia, Guardian of Thraben', '9b7f1d05-707c-4ed3-9f0e-8ced1232c2ee', '2a7ffff2-044a-485f-81c1-58f76a763ce3', 'Magali Villeneuve', 'https://media.wizards.com/2020/sl2/en_JjLq9V8Q6i.png', '3ab4295867f7c51748d89ca0aab37351a8d9b90e5e4b309510225ea7e089358b', '23e1c580f04d8153df9083679f9bd1e18d35b48b26cb083b0f33cfcdba24f591'),
    '717de388-0c07-4346-9c7e-7b06b14f1cc1': ('sld/39', 'Thalia, Guardian of Thraben', '9b7f1d05-707c-4ed3-9f0e-8ced1232c2ee', '588074d6-ac02-4dd5-9130-e0d50a8e84e2', 'Johannes Voss', 'https://media.wizards.com/2020/sl2/en_kZZf0Vs6Yy.png', 'b9c47ddc33ec5a5bfa0ba669361e004c37c6af2b022f8b3414a3301edb58e503', '33a352bb21c2352f17cdf94bc017ee9b319d8a1e8916018baeb35642102f1919'),
    'd67a5aac-dbda-4e5d-ae4a-eb78dec6765b': ('sld/40', 'Thalia, Guardian of Thraben', '9b7f1d05-707c-4ed3-9f0e-8ced1232c2ee', '1bf590d1-e16b-47ba-abdb-764e511d5ae2', 'Johannes Voss', 'https://media.wizards.com/2020/sl2/en_5dU8NON7gs.png', '887be857520226fbcb3d17389f90bc8cab126e9a9458afffe2cbf33b6c0f215d', 'bee2f7f18a6c08e89f9b46a4d468d045d823f590fab3f3603d3b61c79b0747c1'),
}


# Individually pinned original Magic product card-gallery proofs, including official storefront gallery CDN.
EXACT_ADDITIONAL_PRODUCT_FIELDS = ('printing', 'name', 'oracleId', 'illustrationId', 'artist', 'publisherAssetUrl', 'publisherAssetSha256', 'sha256', 'publisherEvidenceUrl', 'publisherProductArticleSha256', 'publisherEvidenceKind', 'publisherAssetBytes', 'publisherAssetWidth', 'publisherAssetHeight', 'publisherAssetContentType')
EXACT_ADDITIONAL_PRODUCT_PRINTS = {
    '0a1b117d-f2bf-4bf0-b70c-d45e252e1456': ('sld/276', 'Sliver Hivelord', 'e4fe33e7-b952-4152-8c83-81d948756d2f', 'fd3f3c93-225c-4269-bae0-6d8690525b4b', 'Thomas M. Baxa', 'https://media.wizards.com/2021/images/daily/axqrBdybYV.png', '33a373699ee2755a0a2b80e34daa59a9806b2505067fe586f99f736f59381f88', 'da6c0e881bac592365b6ca8ae54b1979037d43a6edb239e7f86d164cda266718', 'https://magic.wizards.com/en/news/announcements/good-times-secret-lairs-out-time-superdrop-2021-08-24', '4d3c2b9eb36a0ec7d0a6f79ca7e3aa1924a6b8371675b946408d0d67253121e5', 'official-gallery-card-image', 215682, 265, 370, 'image/png'),
    'ccbfddff-bf1b-49c3-a169-f45e53150a6c': ('sld/461', 'Sram, Senior Edificer', '7e00b0cd-d212-4604-ba07-da21f4fe00b0', '8d49818b-4967-4c4e-a35c-b763b2e3fbc2', 'Wayne Reynolds', 'https://media.wizards.com/2022/images/daily/92mx8wgmjgy.png', '101d9b0b539bb708316a05e767d87e04a9d42f938114d5aa26168d5a13edf6db', 'ff808dbf9417e39f5e3e346ee51f733e8e77e84dc990de2c9e6c437f8b1d129c', 'https://magic.wizards.com/en/news/announcements/secret-lair-april-superdrop-2022-04-06', '3c10b3d2c6d2a5c5cc787170658483326555be21cd11b64ae6ffea6f5ca9b358', 'official-gallery-card-image', 202965, 265, 370, 'image/png'),
    '06379f71-2125-4d9b-b0d2-b7b80451076c': ('sld/462', 'Balthor the Defiled', 'dfd8e6c2-e425-41fa-af55-985271f771b3', '96f5a274-e063-461d-aa3c-4f6b6fe2ae71', 'Wayne Reynolds', 'https://media.wizards.com/2022/images/daily/g4aghw6s6md.png', '28033246aca33a4113bc65286c35d1b13d6930a748f4059defc33ff6c471c4e6', '57d57a280eae571879f147202f41f4b8d4cd69b241a12a0b3e38cf02ac47a0c2', 'https://magic.wizards.com/en/news/announcements/secret-lair-april-superdrop-2022-04-06', '3c10b3d2c6d2a5c5cc787170658483326555be21cd11b64ae6ffea6f5ca9b358', 'official-gallery-card-image', 208670, 265, 370, 'image/png'),
    'a767f185-bf9c-450a-b699-9a20bb3686c6': ('sld/463', 'Torbran, Thane of Red Fell', '8c3495bf-02e7-4ad9-949d-92eb3d2b662a', '334217c7-1d52-4db5-9aa9-e8670fa222cf', 'Wayne Reynolds', 'https://media.wizards.com/2022/images/daily/kt2h95e3muy.png', 'a3ad3a144d7ad7843fcebdc55308cd8b87ff0a02b3f94ad6fb8f6b9704db6ed5', '983224d21e2e12dd917b62c6bacc29914730c48c500f0bc136abeef635ed1e9d', 'https://magic.wizards.com/en/news/announcements/secret-lair-april-superdrop-2022-04-06', '3c10b3d2c6d2a5c5cc787170658483326555be21cd11b64ae6ffea6f5ca9b358', 'official-gallery-card-image', 217495, 265, 370, 'image/png'),
    'b27b8285-69f7-441e-91b0-7519f306b512': ('sld/464', 'Depala, Pilot Exemplar', 'cc913f28-18ef-485e-8d2b-ae0115523020', 'e60e0be5-9dfb-41e9-bbb9-e60a29213073', 'Wayne Reynolds', 'https://media.wizards.com/2022/images/daily/2gqeqpk23mr.png', '5c1669e67761c2e4a605f60927f43be7dbf073b94ac422f41cb7ffef64264dba', '2369a3bb327c77a13b9daf4e2fa1cc1a3feb26645b84ec2cc31e91c3ca6af06f', 'https://magic.wizards.com/en/news/announcements/secret-lair-april-superdrop-2022-04-06', '3c10b3d2c6d2a5c5cc787170658483326555be21cd11b64ae6ffea6f5ca9b358', 'official-gallery-card-image', 223048, 265, 370, 'image/png'),
    '4eec0470-82bf-4a07-a7d9-e5d40a518041': ('sld/1160', 'Emrakul, the Promised End', '4e7a8817-1a66-45c3-ade9-eac79b40b89f', 'df917fba-8bc1-4109-b72f-45205495beb6', 'John Avon', 'https://media.wizards.com/2023/images/daily/SL2023_SpookyDrop_JohnAvon_Emrekul_Non_Foil_Card_795x1110.png', '03fa8ad84dcfcc7c9ced588ff7a448b1d5641c966c5e96e6b8f9ee915d0ae64c', '34fa4e0e1004eb901ae9384bcab108c2d5d7e0c12b4e7ab3716d14d85ae2eaf7', 'https://magic.wizards.com/en/news/announcements/prepare-for-fright-and-delight-with-secret-lairs-spookydrop', 'f8db2be0ac83053de9d164eb5560fb0569bab5391772e508739ddbd3e76585d4', 'official-gallery-card-image', 1017059, 795, 1110, 'image/png'),
    'ae63d70a-9ecc-4912-aeb7-7d41c91b3b9d': ('sld/1163', 'Progenitus', '2d7e00b6-12f0-4b03-82a6-50e3d1b5395e', 'f2fb06c7-a14a-4289-999e-25a4dadc5b17', 'John Avon', 'https://media.wizards.com/2023/images/daily/SL2023_SpookyDrop_JohnAvon_Progenitus_Non_Foil_Card_795x1110.png', 'c50e584fbcc781763569659a25c14ff8f90aef2bf3b0cdc8319d3659815b27b1', 'eb6ec520c516a4252e14f56f5f5c2617ac94111b3df0056eba3bc600f9ca85c3', 'https://magic.wizards.com/en/news/announcements/prepare-for-fright-and-delight-with-secret-lairs-spookydrop', 'f8db2be0ac83053de9d164eb5560fb0569bab5391772e508739ddbd3e76585d4', 'official-gallery-card-image', 1100902, 795, 1110, 'image/png'),
    'cf75f895-3481-4c21-a85f-c819613bccc3': ('sld/489', 'Akroma, Angel of Wrath', '107f204c-9fd3-490d-8887-be63d14fc6a4', '1ee4b342-54c1-41fe-9629-a8574a7d286e', 'Livia Prima', 'https://cdn-prod.scalefast.com/public/assets/user/10751401/sample/8d3c2549a79e04a4be72b0c6c2916ec3.png', '98c2efaa39a36964a18b084de7755e6353b44da007ccab77f041785394922716', '52a6b61af1cd0da6e75c2b17246447c55cdfb8c7bf91729d5038fbe65d1a4ee0', 'https://secretlair.wizards.com/us/en/product/762460/artist-series-livia-prima', '6c15087a7df827226d13b8a3814a6669f5096b9824aff9ed4cbba343eaa2f961', 'official-store-card-image', 1108623, 744, 1039, 'image/png'),
    '39059423-c4f6-4371-b530-48cdc36e513f': ('sld/490', 'Mikaeus, the Unhallowed', '5d27c63e-d1ef-48af-b51d-01ebc6daeac9', '764e8ba8-418a-4990-b8cb-a639652d50b4', 'Livia Prima', 'https://cdn-prod.scalefast.com/public/assets/user/10751401/sample/4468a5a380dac3bcbc2e8f086d369fbd.png', 'c643087805e29e53add233828c773a1e19837e97985d9ff3ebf7e57ae0a552bd', '4e78528c58a64d651c651f90c46fe1659c4bda0a15834f5dae6712ab74d03c2d', 'https://secretlair.wizards.com/us/en/product/762460/artist-series-livia-prima', '6c15087a7df827226d13b8a3814a6669f5096b9824aff9ed4cbba343eaa2f961', 'official-store-card-image', 1209909, 744, 1039, 'image/png'),
    'ba320b49-5f1a-4487-8d75-504c534cf522': ('sld/491', 'Glissa Sunseeker', 'bf4b9330-72df-426f-820c-77e37f7e9130', '7e144a66-274a-4ece-be08-570d3edc2603', 'Livia Prima', 'https://cdn-prod.scalefast.com/public/assets/user/10751401/sample/d090ca230a3052cdb01f3c436bb341f4.png', 'd75bd30c68f9fcbc89151e174a5f87c2d0d867e53e6673d13f27d7fd5959e273', '4f1416c608b4741fdcafbcd86b11f34d167381bbb707b105a54f2006826dc8a1', 'https://secretlair.wizards.com/us/en/product/762460/artist-series-livia-prima', '6c15087a7df827226d13b8a3814a6669f5096b9824aff9ed4cbba343eaa2f961', 'official-store-card-image', 1313958, 744, 1039, 'image/png'),
    '0f860fcf-eda1-4a83-9be7-80b7c34fff94': ('sld/492', 'Olivia, Mobilized for War', '1f8d387e-e4bb-4e76-a173-f46f7b107b95', '94f7ce9a-8d49-4ef2-9af5-5528df179691', 'Livia Prima', 'https://cdn-prod.scalefast.com/public/assets/user/10751401/sample/dcd8d20505cbd9c25dcef3b2017e3a6e.png', 'fd8cddbcfd966cb91dfb22560da7a4204293381f58e2895dd551eea6218f8568', 'b04321cc8117cd5fac9db3c10ead71adcd7802975964222bff0883c17e8aa4bc', 'https://secretlair.wizards.com/us/en/product/762460/artist-series-livia-prima', '6c15087a7df827226d13b8a3814a6669f5096b9824aff9ed4cbba343eaa2f961', 'official-store-card-image', 1313519, 744, 1039, 'image/png'),
    'd8b718d8-fca3-4b3e-9448-6067c8656a9a': ('cc2/1', 'Liliana, Heretical Healer', 'b96a8ad2-3d86-459b-a34f-19c9dc07c3c4', 'f64241a6-66b1-472f-be34-b0ecaa93d9d9', 'Bastien L. Deharme', 'https://media.wizards.com/2021/cc2/nfw7wbfy.png', '9b12e788bf0e9a78e81259df8988aaa20aeaf520f88d39072fc11478b47d9dad', '1feddf40b42dff4e62f2c87be5ea5bfb86c34609d8e1c26d9217d89a3be23884', 'https://magic.wizards.com/en/news/announcements/commander-collection-black-packaging-and-contents-2021-08-24', '8639520fdd364bbd3dfeece4c648524974c708bbd08d890f812782a1efd6408b', 'official-gallery-card-image', 208296, 265, 370, 'image/png'),
    '779e3944-4342-4151-9963-87e8d41fd2ff': ('cc2/2', 'Ghoulcaller Gisa', '0dd894cb-1968-471c-af08-ea7ec5ce8428', 'e6051299-666b-4e5b-b58c-125235afa370', 'Aaron J. Riley', 'https://media.wizards.com/2021/cc2/jwuefu7we.png', 'ae4d36aea82be3f5baa0d14c8a6d6146d90973fe869d453f8d5f3341e3a1df99', 'af1c487d85065f023618c78ffa6bfb21b0e652116ac7af954e7b0ecbc4b17fc0', 'https://magic.wizards.com/en/news/announcements/commander-collection-black-packaging-and-contents-2021-08-24', '8639520fdd364bbd3dfeece4c648524974c708bbd08d890f812782a1efd6408b', 'official-gallery-card-image', 217618, 265, 370, 'image/png'),
}


def exact_additional_product_evidence(review, printed):
    pinned = EXACT_ADDITIONAL_PRODUCT_PRINTS.get(review.get("sourcePrintId"))
    if not (pinned and tuple(review.get(k) for k in EXACT_ADDITIONAL_PRODUCT_FIELDS) == pinned
            and review.get("publisherCollectorNumber") == printed.split("/", 1)[1]
            and review.get("publisherArtist") == review.get("artist")
            and review.get("approvalEvidenceUrl") == "https://company.wizards.com/en/legal/fancontentpolicy"
            and type(review.get("publisherVisualNcc")) is float
            and 0.97 <= review["publisherVisualNcc"] <= 1.0):
        return False
    if review["publisherEvidenceKind"] == "official-store-card-image":
        # Store CDN is never general artwork authority; only the exact card-gallery
        # URL, first-party product article hash and printed collector/artist above.
        return bool(provenance(review["publisherEvidenceUrl"], "secretlair.wizards.com")
                    and provenance(review["publisherAssetUrl"], "cdn-prod.scalefast.com")
                    and re.fullmatch(r"/public/assets/user/10751401/sample/[a-f0-9]{32}\.png",
                                     urllib.parse.urlsplit(review["publisherAssetUrl"]).path))
    return bool(provenance(review["publisherEvidenceUrl"], "magic.wizards.com")
                and review["publisherEvidenceKind"] == "official-gallery-card-image"
                and exact_publisher_card_evidence(review, printed))


def exact_original_product_evidence(review, printed):
    # No generic product or set prefix grants an approval. Even another exact
    # card from this article needs its own verified, explicitly reviewed identity.
    if isinstance(printed, str) and "/" in printed and exact_additional_product_evidence(review, printed):
        return True
    pinned = EXACT_ORIGINAL_PRODUCT_PRINTS.get(review.get("sourcePrintId"))
    return bool(pinned and tuple(review.get(k) for k in EXACT_ORIGINAL_PRODUCT_FIELDS) == pinned
                and review.get("publisherEvidenceUrl") == EXACT_ORIGINAL_PRODUCT_ARTICLE
                and review.get("publisherProductArticleSha256") == EXACT_ORIGINAL_PRODUCT_ARTICLE_SHA256
                and review.get("approvalEvidenceUrl") == "https://company.wizards.com/en/legal/fancontentpolicy"
                and review.get("publisherEvidenceKind") == "official-gallery-card-image"
                and exact_publisher_card_evidence(review, printed)
                and review["publisherVisualNcc"] >= 0.97)


# Bounded mixed-product original artwork reviewed via named official product
# announcement and independently verified exact Gatherer printed identity.
# Do not register SLD as a first-party archival set.
EXACT_ORIGINAL_PRODUCT_ARTICLES = {'kaleidoscope-killers': {'url': 'https://magic.wizards.com/en/news/announcements/secret-lair-recap-2019-11-25', 'sha256': '1af5726fd50ebcde55d1d9674973ab6db44d595fad0ffa88d83a61666c8a3854'}, 'year-of-rat': {'url': 'https://magic.wizards.com/en/news/announcements/announcing-secret-lair-drop-series-year-rat-2020-01-16', 'sha256': '874f76a7be172cfbcbc92bd7204d3022657f12ce76b4c2c151de1e302eee2157'}, 'theros-stargazing': {'url': 'https://magic.wizards.com/en/news/announcements/announcing-secret-lair-drop-series-theros-stargazing-2020-02-14', 'sha256': 'f80670948a8177db114a47681b0012fc7be765af8e62fad06e0256df2719ed1f'}, 'omg-kitties': {'url': 'https://magic.wizards.com/en/news/announcements/secret-lair-recap-2019-11-25', 'sha256': '1af5726fd50ebcde55d1d9674973ab6db44d595fad0ffa88d83a61666c8a3854'}}
EXACT_PRODUCT_GATHERER_FIELDS = ('printing', 'name', 'oracleId', 'illustrationId', 'artist', 'publisherMultiverseId', 'publisherResourceId', 'publisherEvidenceUrl', 'publisherAssetUrl', 'publisherAssetSha256', 'sha256', 'publisherProductArticleKey')
EXACT_PRODUCT_GATHERER_PRINTS = {
    '1b3463a8-79f6-4fec-afd6-ad8c412d648c': ('sld/9', 'Reaper King', '70034860-5198-421f-871d-7c1676337b6e', 'dac2fe94-1f36-4bae-994e-e9065978da8d', 'Justine Jones', 479382, 'AA2441122E987BB16C10DA6F0E412FD5BF453E31004BD2C176515A193B2994AB', 'https://gatherer.wizards.com/SLD/en-us/9/reaper-king', 'https://gatherer-static.wizards.com/Cards/medium/AA2441122E987BB16C10DA6F0E412FD5BF453E31004BD2C176515A193B2994AB.webp', '112d0c673da1690ded9819f7a852c17eba84cc09c2ee7742c0bb211c32c4a1bd', '870f70746c29e6a3eeb25d1084d3b72325193244aade6717339e4c04bc6338fc', 'kaleidoscope-killers'),
    '6fad8ca2-032d-40ee-b3d6-29ab2b59ba86': ('sld/10', 'Sliver Overlord', '762d864b-69bc-43ac-af2f-e18186010169', 'cfd018ae-575f-43f7-a33e-6cd32eb05680', 'Justine Jones', 479383, 'D9B372C039FC5412292D5F4A1FA91AE74F43DE84A2D5EE13E1AEABD3B7894C64', 'https://gatherer.wizards.com/SLD/en-us/10/sliver-overlord', 'https://gatherer-static.wizards.com/Cards/medium/D9B372C039FC5412292D5F4A1FA91AE74F43DE84A2D5EE13E1AEABD3B7894C64.webp', 'a4bb86cfa8904e8bffb07a2c87c65d28613e4182ee8a1838a012efd64ef50d6c', '2c46c9b909da3aa011fc628ffec00ab5c052a63a1d87960cff4ba9426760347d', 'kaleidoscope-killers'),
    'ea949741-af94-47ae-a577-2953c69ab71d': ('sld/11', 'The Ur-Dragon', '87b22b09-4f6d-4bc5-9cfc-663e4c7c6981', 'dba1211c-b875-4623-ab95-7d52a30b5eaa', 'Justine Jones', 479384, 'EE0D16CE3EE5DE5018903E732232555F8F9CC0CF093800F405D0851198267F1B', 'https://gatherer.wizards.com/SLD/en-us/11/the-ur-dragon', 'https://gatherer-static.wizards.com/Cards/medium/EE0D16CE3EE5DE5018903E732232555F8F9CC0CF093800F405D0851198267F1B.webp', '8aeb8a8aa7c02e7bfe67486778cdda3028915738146326ebdadcfa0cce35722b', '81a43f588c2cb1f49ae0f92ac9f315561d5faa75aed3d728896944dff5dabfcb', 'kaleidoscope-killers'),
    '16a11a1a-ebdf-495d-9511-33ee22c07521': ('sld/33', 'Ink-Eyes, Servant of Oni', '5d520476-740a-4005-801e-472b24fa6497', '07087227-e6d0-4ac5-91f2-9456934c3ef3', 'JungShan', 479365, '1606159F0667F2A532D95158C50F9648E920AD53FD92721696B7C5406C621ED7', 'https://gatherer.wizards.com/SLD/en-us/33/ink-eyes-servant-of-oni', 'https://gatherer-static.wizards.com/Cards/medium/1606159F0667F2A532D95158C50F9648E920AD53FD92721696B7C5406C621ED7.webp', '85005ec76154cf4503a1b502e6aa6bdb69deeb791edfde5323f7001a648cc163', '3fdac946b773686237111d7c7d0db897331a06c778832bdf406a493b52fdaa42', 'year-of-rat'),
    'f6365e12-c470-40a2-95b0-827ec4404c38': ('sld/68', 'Heliod, God of the Sun', '4ea488b2-5ba0-4565-b928-570c8e03b926', 'd2fe6e71-79b3-4ce3-9402-39784f532e5c', 'Jason A. Engle', 479497, '6796BCFA5000BB1E573B7C023FB4538B233C6A3C98713B2E484D7F35887887E6', 'https://gatherer.wizards.com/SLD/en-us/68/heliod-god-of-the-sun', 'https://gatherer-static.wizards.com/Cards/medium/6796BCFA5000BB1E573B7C023FB4538B233C6A3C98713B2E484D7F35887887E6.webp', '497e80babed2f9542073ce18d5909f1b83c413f80e21cd711d4a97e71d31c392', 'eb39c145eb212f1cdeb001897b1c02260cc365971f524495b3f57e3158246279', 'theros-stargazing'),
    '2fe0295f-c731-4e13-9edd-f0e9a9d81769': ('sld/69', 'Karametra, God of Harvests', '984e763c-5a83-4231-8ec4-1be76846479a', '0f276548-dd94-484c-927e-56d12e2d0c93', 'Jason A. Engle', 479498, '0360E116770F9DD5CE3985DB6FED235529562847D9853D9EC3439D73C869CFAE', 'https://gatherer.wizards.com/SLD/en-us/69/karametra-god-of-harvests', 'https://gatherer-static.wizards.com/Cards/medium/0360E116770F9DD5CE3985DB6FED235529562847D9853D9EC3439D73C869CFAE.webp', 'd67c962d9026ff1272710f54bfbf3b5d95cebdb06133781ebeb60c0ebb83c98b', '069bb468d973a6d53530b6fc9bf60c4c584c8551a37b153305a2d24865a436cd', 'theros-stargazing'),
    '0dc3e4ba-726d-4ec5-be73-c68bc186fb2f': ('sld/70', 'Iroas, God of Victory', '36041cf2-159f-4809-9377-930ac4db545f', 'b964e6df-0da7-4cb1-b35f-0e1220515818', 'Jason A. Engle', 479499, 'A4A6C4934DF3D65BBD7AEDAE3E90A120941D534D31021D77326F4583222FCDFA', 'https://gatherer.wizards.com/SLD/en-us/70/iroas-god-of-victory', 'https://gatherer-static.wizards.com/Cards/medium/A4A6C4934DF3D65BBD7AEDAE3E90A120941D534D31021D77326F4583222FCDFA.webp', 'c2be9e7c96e25593368cd1a527280aadb887856e0727d338a75684270447fcc3', 'a81c531669d40e0bde44b55e0f37fb7d301a91c7ac853343a72218948eb6cc04', 'theros-stargazing'),
    '84bcfb09-ca60-405b-9603-eb3e4b2a8bd0': ('sld/71', 'Thassa, God of the Sea', '69e5df2f-be1f-4608-a90f-3e2f51e2fea4', '430a9811-cc07-4fed-a312-8ea3dfb4b1d1', 'Jason A. Engle', 479500, '70CA93D5984DD32066EBC642FC82547D648B8933268F621214C72D96CEACF511', 'https://gatherer.wizards.com/SLD/en-us/71/thassa-god-of-the-sea', 'https://gatherer-static.wizards.com/Cards/medium/70CA93D5984DD32066EBC642FC82547D648B8933268F621214C72D96CEACF511.webp', '0466e4431e49495bdc5f013297d6f6abb36f655435f92e20d59455a17a8629b3', '5918b313c88de8d032793bd61958213f40b3bccf07e823985161149aea0ec31d', 'theros-stargazing'),
    'e549057e-fb55-4752-903c-41355f9a0589': ('sld/72', 'Ephara, God of the Polis', '5968ecb5-5728-429f-9324-0c108820ebe8', 'ba9d788a-df6d-4c22-bbe5-d92e00df0dc8', 'Jason A. Engle', 479501, '3EA4AA8C47DE3DA3EA84C4ECBE648CEDE7286E93506F1FE5345E7C5E26FA22BD', 'https://gatherer.wizards.com/SLD/en-us/72/ephara-god-of-the-polis', 'https://gatherer-static.wizards.com/Cards/medium/3EA4AA8C47DE3DA3EA84C4ECBE648CEDE7286E93506F1FE5345E7C5E26FA22BD.webp', '839565425b7b3f58545850728d9350519efa36329dfb7785aac8729bc9181036', '02b2e5b6899db82116afc8104eccf10d524e58537f738bed2ad86cd5143ee933', 'theros-stargazing'),
    '9bf153db-742a-42c0-bc8c-5093c1d6e734': ('sld/73', 'Kruphix, God of Horizons', 'b2cefcd6-4b81-479c-86ff-1695b836972c', '9412b507-15b5-48a3-9bad-b1ad9496e9bb', 'Jason A. Engle', 479502, '4049C622EE749D72A866CD3C68D0F24B7604AFFF7ABADF48D9CB32A7204860A6', 'https://gatherer.wizards.com/SLD/en-us/73/kruphix-god-of-horizons', 'https://gatherer-static.wizards.com/Cards/medium/4049C622EE749D72A866CD3C68D0F24B7604AFFF7ABADF48D9CB32A7204860A6.webp', '1d1fd0b66657e7d02ae69d6c4051fb20096b6684038f35b150a9469ed6ee779f', 'd2e5098e0ce851c10f9d797b987572a7bfee913f6bedc9cfac9d42f268c4027b', 'theros-stargazing'),
    'ac8bdb4c-2d68-4cb4-904f-1649427751dc': ('sld/74', 'Erebos, God of the Dead', '1cfc7b12-a595-492d-81ee-bd100ba7de6a', '581d3e93-5863-4d9f-b7c5-422078a4693d', 'Jason A. Engle', 479503, '2D86A5FCBB6D18227F661838EBA882CED95CFE0D1682E6C023DE0C7EA1CCB879', 'https://gatherer.wizards.com/SLD/en-us/74/erebos-god-of-the-dead', 'https://gatherer-static.wizards.com/Cards/medium/2D86A5FCBB6D18227F661838EBA882CED95CFE0D1682E6C023DE0C7EA1CCB879.webp', '3e63ba3904123b2574d694360257d66a493c62c11ffddefaba2504598a9f6dc4', 'a1334661bd49273d654864af3a1f40fd9c1f3a2c10c49cecd359b75b49dcce5b', 'theros-stargazing'),
    '73f9e502-23a3-4f1c-af10-e6c48a5262b2': ('sld/75', 'Phenax, God of Deception', '046ccc8a-ec0d-4dc5-b41d-5e8a6d86812a', '2ae38a04-f788-41a9-b962-6cbf810a2de1', 'Jason A. Engle', 479504, 'DD16CD0005EEC2E3A0CC7CB4EF250467F8BB4F7DFFD2C04C58C003C593CFF164', 'https://gatherer.wizards.com/SLD/en-us/75/phenax-god-of-deception', 'https://gatherer-static.wizards.com/Cards/medium/DD16CD0005EEC2E3A0CC7CB4EF250467F8BB4F7DFFD2C04C58C003C593CFF164.webp', '17c705dcc60335fa486b525204071fb98c1eaf031b7de21020020009180b3503', '76ab914aa561a87b8e857eefa53bfbea468bdd38353610c96c62ccd49c0ad515', 'theros-stargazing'),
    '3380a687-c96b-4e1a-bfd9-3849d085b803': ('sld/76', 'Athreos, God of Passage', 'af206aed-1f58-4f5a-ba42-0e0d1f282940', 'e3100aa4-e29a-46aa-9811-28b4d57dc5be', 'Jason A. Engle', 479505, '51F96A652F1BA0DB0D3592D59E39AB8440C38589D4D48A7BF3FAD66D7C8056CB', 'https://gatherer.wizards.com/SLD/en-us/76/athreos-god-of-passage', 'https://gatherer-static.wizards.com/Cards/medium/51F96A652F1BA0DB0D3592D59E39AB8440C38589D4D48A7BF3FAD66D7C8056CB.webp', 'c639abc33abe264f3addd929e15183fea2fd4f62a165eafdc55902585101470c', '79f07a8601d0ca8aaf68af5f955e70123c7f2d2910e0ce55bf2163b953f3b54a', 'theros-stargazing'),
    'd2698e2d-16d8-4b76-923f-e18775104de0': ('sld/77', 'Purphoros, God of the Forge', '4fdbbec2-e921-4b63-958d-f9ba1e417197', '1b165d2e-42b2-4627-ad9f-6e20e927306c', 'Jason A. Engle', 479506, 'A9D3436D5B8E5E243C30CD56DC0C054F6EDD9EF4A1F8389BA33ECADEF7272EBA', 'https://gatherer.wizards.com/SLD/en-us/77/purphoros-god-of-the-forge', 'https://gatherer-static.wizards.com/Cards/medium/A9D3436D5B8E5E243C30CD56DC0C054F6EDD9EF4A1F8389BA33ECADEF7272EBA.webp', 'fe82b2b60f88df3188183a3ef4ec53aebe0dfaaaf22fbf44d46b36150d0820b2', '8c404236c7180f381b95f24a248fe310c77eb4a185577b4f5448104616403f3a', 'theros-stargazing'),
    '2c8df131-c29d-4181-8dc4-815a581b0209': ('sld/78', 'Mogis, God of Slaughter', 'e5912d21-e188-4b9e-8e92-a6e8196353c6', 'f3397294-764f-484e-bc9f-74c91ee9f202', 'Jason A. Engle', 479507, 'A625CD647AB9E7C0A6A88193FB471257359EA7975CB6506FD0289F2746FC68D5', 'https://gatherer.wizards.com/SLD/en-us/78/mogis-god-of-slaughter', 'https://gatherer-static.wizards.com/Cards/medium/A625CD647AB9E7C0A6A88193FB471257359EA7975CB6506FD0289F2746FC68D5.webp', '2eab2ccdb36df8c9e8848eab7cac5e20e70b7ca52cbe2c61c579d561fac27715', '8bd23230d8beb764e4f098ea9bbc251cd282ed8bf10fc0f60cc64a85ad2e9585', 'theros-stargazing'),
    '93c13445-60e3-43a0-a56a-de91c6442367': ('sld/79', 'Keranos, God of Storms', '2bd6f13a-ae02-426d-8f99-c20c5c08cf55', 'b355d734-963e-4164-b180-a004a82d82e1', 'Jason A. Engle', 479508, 'B6AF8CA1DE2B7266239DB89F4B761C5FA16751F72526E5B0B93D6E4E9C2C9A94', 'https://gatherer.wizards.com/SLD/en-us/79/keranos-god-of-storms', 'https://gatherer-static.wizards.com/Cards/medium/B6AF8CA1DE2B7266239DB89F4B761C5FA16751F72526E5B0B93D6E4E9C2C9A94.webp', 'fcea1ff110f338fec3ea79bf5ee94329842cba440fbc570cbd5a02eab754f52b', '2e49ea55e44b8fd30eb2b016d147f97dd5f9190f6bf399bd80694d7a671e0b6c', 'theros-stargazing'),
    '51ce5e5d-2be2-4cf1-8011-a3c79bf8a573': ('sld/80', 'Nylea, God of the Hunt', '43674fdf-496f-42dc-8a0a-5c42a7c7d910', 'd0204adc-8124-47f2-aac6-62166cc47995', 'Jason A. Engle', 479509, 'C2567422E3F7E7DA8DF5D5C444ACD6B4CDA45780D20E61EF49AFFF7F8D67D28A', 'https://gatherer.wizards.com/SLD/en-us/80/nylea-god-of-the-hunt', 'https://gatherer-static.wizards.com/Cards/medium/C2567422E3F7E7DA8DF5D5C444ACD6B4CDA45780D20E61EF49AFFF7F8D67D28A.webp', '1e8979f2da90bb9142ec25c893de4c879a4042e7feac640ab40a4c433b4cad9a', '6c6f95833333b29b56d40003ac3a38b243d2b52e3279a8c910234465cee3f5bf', 'theros-stargazing'),
    'e144aa4d-3ea7-44fb-b1cb-ad51cf84bba2': ('sld/81', 'Xenagos, God of Revels', 'cb15a8dd-57fe-466f-847e-66476b690a1f', '20e72d4e-7e37-41e5-9b48-ae6e5f7d0e6d', 'Jason A. Engle', 479510, 'ECA1E1A88846C2DD500EEF443295F68AFE0B474BD3A511A61DF075FB237861EE', 'https://gatherer.wizards.com/SLD/en-us/81/xenagos-god-of-revels', 'https://gatherer-static.wizards.com/Cards/medium/ECA1E1A88846C2DD500EEF443295F68AFE0B474BD3A511A61DF075FB237861EE.webp', '0ca093f966e594da3a9b764a319b93f06a1d1fa5525e1c71c15215d4c68eec64', '5f3f90c2da86ceae11c549c162837948a1ddd56cd789d376bf809b43db0aec67', 'theros-stargazing'),
    '109bfa3d-02e0-4395-bd6e-edaad77f25f7': ('sld/82', 'Pharika, God of Affliction', 'b7d05d00-1e69-4d11-bff0-c1ca2026aad6', 'e0e1b0d6-a68b-45ba-b845-052e263e1afe', 'Jason A. Engle', 479511, '2BE0501DC0D8BF1995D80CA7670BEF46D1E7C97AD615A02F380D899EF5E1FDFC', 'https://gatherer.wizards.com/SLD/en-us/82/pharika-god-of-affliction', 'https://gatherer-static.wizards.com/Cards/medium/2BE0501DC0D8BF1995D80CA7670BEF46D1E7C97AD615A02F380D899EF5E1FDFC.webp', '0a65b1cbc953e751fbfe7417252bfb77edfa9dd1c7be3f5fd3b7001d08a6d5f7', 'eb03aae47430d6afdcf73a640e0ca4cdd54402bf07789f034968e1c738595750', 'theros-stargazing'),
    'eda28572-654e-4d43-b88c-cf8c8b0f5eb5': ('sld/25', 'Arahbo, Roar of the World', '66944a11-40a1-4f3a-9f83-52324e0edfef', 'fd175300-a861-4443-be5e-ea9038f91809', 'Erica Williams', 479388, 'BD5D1802AB947B0F19D2501286C44434A819A8487C7EF68578613F19D15BC27F', 'https://gatherer.wizards.com/SLD/en-us/25/arahbo-roar-of-the-world', 'https://gatherer-static.wizards.com/Cards/medium/BD5D1802AB947B0F19D2501286C44434A819A8487C7EF68578613F19D15BC27F.webp', '1a57f5843417542e9fbf89f8530451120d825b8916347036f9db327dc54ffe1a', '8075454e0ebf51d8a845807817c2f775ff84f2579b313bb641986f4474759925', 'omg-kitties'),
    'e856be87-6f2b-4846-87f1-53e2c1c71a16': ('sld/26', 'Mirri, Weatherlight Duelist', '60bc9cd2-2e03-4889-b1ef-fdab9a9a6d08', '6a581bce-3643-497e-ab64-b99bd4471fff', 'Andrea Radeck', 479389, 'E61257289988FEA95688644C3DE8C3B8FBC7D69E219898534C9C7C530DC60A50', 'https://gatherer.wizards.com/SLD/en-us/26/mirri-weatherlight-duelist', 'https://gatherer-static.wizards.com/Cards/medium/E61257289988FEA95688644C3DE8C3B8FBC7D69E219898534C9C7C530DC60A50.webp', 'ea4cb4070a004c78b2ccedaf9055096a0dccd2af5d01bc927ee71c56062221bd', '6cd2b64be06cd5b06191c881385cb7c9b126b3dcf60561f107694843a56029f0', 'omg-kitties'),
}


def exact_original_product_gatherer_evidence(review, printed):
    pinned = EXACT_PRODUCT_GATHERER_PRINTS.get(review.get("sourcePrintId"))
    score = review.get("publisherVisualNcc")
    return bool(pinned and tuple(review.get(k) for k in EXACT_PRODUCT_GATHERER_FIELDS) == pinned
                and printed == pinned[0] and review.get("publisherEvidenceKind") == "official-gatherer-card-image"
                and review.get("approvalEvidenceUrl") == "https://company.wizards.com/en/legal/fancontentpolicy"
                and review.get("publisherProductArticleKey") in EXACT_ORIGINAL_PRODUCT_ARTICLES
                and type(review.get("publisherAssetBytes")) is int
                and 0 < review["publisherAssetBytes"] <= 20 * 1024 * 1024
                and type(review.get("publisherAssetWidth")) is int
                and type(review.get("publisherAssetHeight")) is int
                and 100 <= review["publisherAssetWidth"] <= 10_000
                and 100 <= review["publisherAssetHeight"] <= 10_000
                and type(score) is float and 0.82 <= score <= 1.0
                and "exactTreatment" not in review)


def batch_publisher_urls(batch):
    """Return the bounded official galleries admitted for one product code."""
    primary = batch.get("publisherEvidenceUrl") if isinstance(batch, dict) else None
    return batch.get("publisherEvidenceUrls", [primary]) if isinstance(batch, dict) else []


def registry_policy(registry):
    require(isinstance(registry, dict) and type(registry.get("schemaVersion")) is int
            and registry["schemaVersion"] == 1, "Invalid artwork review registry")
    reviews = registry.get("reviewedAssets")
    holds = registry.get("heldExamples", [])
    held_sets = registry.get("heldSetCodes", [])
    require(isinstance(reviews, list) and 0 < len(reviews) <= MAX_REVIEWED_ASSETS
            and isinstance(holds, list) and isinstance(held_sets, list)
            and all(isinstance(s, str) and re.fullmatch(r"[a-z0-9]{2,8}", s) for s in held_sets)
            and len(set(held_sets)) == len(held_sets), "Invalid artwork review scope")
    batches = registry.get("firstPartyBatches", {})
    require(isinstance(batches, dict) and len(batches) <= 100, "Invalid first-party artwork batches")
    for code, batch in batches.items():
        urls = batch_publisher_urls(batch)
        require(re.fullmatch(r"[a-z0-9]{2,8}", code) and code not in held_sets
                and isinstance(batch, dict)
                and set(batch) in ({"publisherEvidenceUrl", "basis"},
                                   {"publisherEvidenceUrl", "publisherEvidenceUrls", "basis"})
                and batch["basis"] == "wizards-fan-content-policy"
                and isinstance(urls, list) and 0 < len(urls) <= 4
                and urls[0] == batch["publisherEvidenceUrl"] and len(set(urls)) == len(urls)
                and all(provenance(url, "magic.wizards.com") and re.fullmatch(
                    r"/en/(?:products/[a-z0-9-]+/card-image-gallery|news/card-image-gallery/[a-z0-9-]+)",
                    urllib.parse.urlsplit(url).path) for url in urls),
                "Invalid documented first-party artwork batch")
    provider_policy = registry.get("providerFallbackPolicy")
    if provider_policy is not None:
        require(isinstance(provider_policy, dict)
                and set(provider_policy) == {"version", "includeLicensed", "originalExact", "licensedExact"}
                and provider_policy["version"] == "exact-provider-v2"
                and type(provider_policy["includeLicensed"]) is bool
                and isinstance(provider_policy["originalExact"], dict)
                and len(provider_policy["originalExact"]) <= 100
                and isinstance(provider_policy["licensedExact"], list)
                and len(provider_policy["licensedExact"]) <= 100
                and all(uid(i) for i in provider_policy["licensedExact"])
                and (provider_policy["includeLicensed"] or not provider_policy["licensedExact"]),
                "Invalid exact provider fallback policy")
        for printing, record in provider_policy["originalExact"].items():
            require(uid(printing) and isinstance(record, dict)
                    and uid(record.get("oracleId")) and uid(record.get("illustrationId"))
                    and scryfall_rendition(record.get("url"), printing)
                    and label(record.get("artist")) and label(record.get("observation"))
                    and provenance(record.get("publisherEvidenceUrl"), "magic.wizards.com")
                    and SHA256.fullmatch(record.get("sha256", "")),
                    "Invalid original exact provider evidence")
    exact_articles = registry.get("exactOriginalProductArticles", {})
    require(isinstance(exact_articles, dict) and (not exact_articles or exact_articles == EXACT_ORIGINAL_PRODUCT_ARTICLES),
            "Invalid exact original product article evidence")
    by_print, assets, held_ids = {}, {}, set()
    for entry in holds:
        require(isinstance(entry, dict) and uid(entry.get("printingId"))
                and label(entry.get("reason")) and entry["printingId"] not in held_ids,
                "Invalid explicit artwork hold")
        held_ids.add(entry["printingId"])
    for review in reviews:
        require(isinstance(review, dict), "Invalid artwork review")
        printing = review.get("sourcePrintId")
        oracle, illustration = review.get("oracleId"), review.get("illustrationId")
        url, digest = review.get("sourceUrl"), review.get("sha256")
        printed = review.get("printing")
        code = printed.split("/", 1)[0] if isinstance(printed, str) else ""
        batch = batches.get(code)
        first_party = (review.get("scope") == "documented-first-party-cover" and batch
                       and isinstance(printed, str) and re.fullmatch(r"[a-z0-9]{2,8}/[0-9]+", printed)
                       and review.get("publisherEvidenceUrl") in batch_publisher_urls(batch)
                       and review.get("sourceRecordUrl") == "https://api.scryfall.com/cards/" + printed
                       and review.get("copyright") == "© Wizards of the Coast LLC")
        archival = (review.get("scope") == "documented-first-party-gatherer-cover"
                    and code not in held_sets and exact_archival_gatherer_evidence(review, printed)
                    and review.get("sourceRecordUrl") == "https://api.scryfall.com/cards/" + printed
                    and review.get("copyright") == "© Wizards of the Coast LLC"
                    and review.get("approvalEvidenceUrl") == "https://company.wizards.com/en/legal/fancontentpolicy")
        exact_product = (review.get("scope") == "documented-first-party-exact-product-cover"
                         and code not in held_sets and exact_original_product_evidence(review, printed)
                         and review.get("sourceRecordUrl") == "https://api.scryfall.com/cards/" + printed
                         and review.get("copyright") == "© Wizards of the Coast LLC")
        product_gatherer = (review.get("scope") == "documented-first-party-exact-product-gatherer-cover"
                            and code not in held_sets and exact_articles == EXACT_ORIGINAL_PRODUCT_ARTICLES
                            and exact_original_product_gatherer_evidence(review, printed)
                            and review.get("sourceRecordUrl") == "https://api.scryfall.com/cards/" + printed
                            and review.get("copyright") == "© Wizards of the Coast LLC")
        publisher_exact = bool(first_party and exact_publisher_card_evidence(review, printed) or archival or exact_product or product_gatherer)
        first_party = first_party or archival or exact_product or product_gatherer
        if review.get("publisherEvidenceKind") in {
                "contentful-official-card-image", "official-gallery-card-image", "official-gatherer-card-image", "official-store-card-image"}:
            require(publisher_exact, "Invalid exact publisher artwork evidence")
        mime = review.get("contentType")
        require(uid(printing) and uid(oracle) and uid(illustration)
                and review.get("face") == "front" and review.get("clean") is True
                and (review.get("scope") == "existing-public-cover-approved" or first_party)
                and label(review.get("artist")) and label(review.get("credit"))
                and label(review.get("copyright")) and review["credit"] == "Art by " + review["artist"]
                and isinstance(review.get("commanderSlug"), str)
                and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", review["commanderSlug"])
                and scryfall_rendition(url, printing)
                and isinstance(digest, str) and SHA256.fullmatch(digest)
                and mime == ("image/webp" if url.endswith(".webp") else "image/jpeg")
                and provenance(review.get("sourceRecordUrl"), "api.scryfall.com")
                and (archival or product_gatherer or exact_product or provenance(review.get("publisherEvidenceUrl"), "magic.wizards.com"))
                and printing not in by_print and printing not in held_ids,
                "Invalid approved commander artwork evidence")
        treatment = review.get("exactTreatment")
        require("exactTreatment" not in review or (treatment == "firstplacefoil" and publisher_exact and not archival),
                "Treatment-specific source requires exact first-party publisher evidence")
        key = exact_treatment_key(oracle, illustration, printing) if treatment else asset_key(oracle, illustration)
        require(key not in assets, "Ambiguous reviewed artwork identity")
        by_print[printing] = (key, review["commanderSlug"], printed if first_party else None,
                              publisher_exact, treatment,
                              (review["publisherMultiverseId"], review["name"],
                               ARCHIVAL_GATHERER_SETS[code][1] if archival else "Secret Lair Drop") if archival or product_gatherer else None)
        assets[key] = {"oracleId": oracle, "face": "front", "illustrationId": illustration,
                       "url": url, "artist": review["artist"], "credit": review["credit"], "sha256": digest}
    return by_print, assets, held_ids, set(held_sets)


def front(card):
    faces = card.get("card_faces")
    if faces is None:
        return card
    require(isinstance(faces, list) and faces and all(isinstance(f, dict) for f in faces),
            "Malformed provider faces")
    return faces[0]


def eligible(card, day):
    games, layout, legality = card.get("games"), card.get("layout"), card.get("legalities")
    require(isinstance(games, list) and all(isinstance(x, str) for x in games)
            and isinstance(layout, str) and type(card.get("digital")) is bool
            and isinstance(legality, dict), "Malformed provider card eligibility")
    if ("paper" not in games or card["digital"] or layout in EXTRAS
            or card.get("oversized") is True or legality.get("commander") != "legal"):
        return False
    try:
        released = dt.date.fromisoformat(card.get("released_at"))
    except (TypeError, ValueError) as exc:
        raise ArtworkSourceError("Malformed provider release date") from exc
    if released > day:
        return False
    first = front(card)
    type_line = str(first.get("type_line") or card.get("type_line") or "").split("//", 1)[0]
    type_words = re.split(r"[—\n]", type_line, maxsplit=1)[0]
    rules = re.sub(r"\([^)]*\)", "", str(first.get("oracle_text") or card.get("oracle_text") or ""))
    return bool(re.search(r"\bLegendary\b.*\bCreature\b", type_words, re.I)
                or re.search(r"\bLegendary\s+Enchantment\b.*\bBackground\b", type_line, re.I)
                or re.search(r"^[^.\n]{1,120}\bcan be your commander\.", rules, re.I | re.M)
                or (re.search(r"\bLegendary\b", type_words, re.I)
                    and ((re.search(r"\b(?:Vehicle|Spacecraft)\b", type_line, re.I)
                          and isinstance(first.get("power"), str) and isinstance(first.get("toughness"), str))
                         or (re.search(r"\bPlaneswalker\b", type_words, re.I)
                             and re.search(r"isn['’]t on the battlefield, it['’]s a[^.]*creature", rules, re.I)))))


def json_input(path):
    with Path(path).open("rb") as stream:
        raw = stream.read(MAX_MANIFEST_BYTES + 1)
    require(len(raw) <= MAX_MANIFEST_BYTES, "Oversized artwork manifest input")
    try:
        data = json.loads(raw)
    except (UnicodeError, ValueError, RecursionError) as exc:
        raise ArtworkSourceError("Malformed artwork manifest input") from exc
    require(isinstance(data, dict), "Invalid artwork manifest input")
    return data


def visual_rejections(registry, assets, by_print):
    """Exact, reviewed printed-frame corrections; no blanket prior-regression waiver."""
    entries = registry.get("visualRejectedAssets", [])
    require(isinstance(entries, list) and len(entries) <= MAX_REVIEWED_ASSETS,
            "Invalid visual artwork corrections")
    rejected, source_ids = {}, set()
    for row in entries:
        require(isinstance(row, dict) and set(row) == {"sourcePrintId", "printing", "asset", "reason"}
                and row["reason"] == "printed-frame"
                and uid(row["sourcePrintId"]) and isinstance(row["printing"], str)
                and re.fullmatch(r"[a-z0-9]{2,8}/[0-9]+", row["printing"])
                and isinstance(row["asset"], dict) and set(row["asset"]) == ASSET_FIELDS,
                "Invalid exact visual artwork correction")
        asset, source = row["asset"], row["sourcePrintId"]
        require(uid(asset["oracleId"]) and uid(asset["illustrationId"]) and asset["face"] == "front"
                and scryfall_rendition(asset["url"], source)
                and label(asset["artist"]) and asset["credit"] == "Art by " + asset["artist"]
                and isinstance(asset["sha256"], str) and SHA256.fullmatch(asset["sha256"]),
                "Invalid corrected artwork source descriptor")
        key = asset_key(asset["oracleId"], asset["illustrationId"])
        require(key not in rejected and key not in assets and source not in source_ids and source not in by_print,
                "Conflicting visual artwork correction")
        rejected[key] = row
        source_ids.add(source)
    return rejected


def visual_rejected_bindings(registry, assets, by_print, held_ids):
    """Reject only a proven mismatched selected printing, not its ordinary art."""
    entries = registry.get("visualRejectedBindings", [])
    require(isinstance(entries, list) and len(entries) <= MAX_REVIEWED_ASSETS,
            "Invalid visual binding corrections")
    rejected = {}
    fields = {"printingId", "printing", "assetKey", "sourcePrintId", "sourceSha256",
              "selectedArtSha256", "selectedArtUrl", "reason"}
    for row in entries:
        require(isinstance(row, dict) and set(row) == fields
                and row["reason"] == "firstplacefoil-color-treatment"
                and uid(row["printingId"]) and uid(row["sourcePrintId"])
                and isinstance(row["printing"], str)
                and re.fullmatch(r"[a-z0-9]{2,8}/[0-9]+", row["printing"])
                and isinstance(row["assetKey"], str)
                and isinstance(row["sourceSha256"], str) and SHA256.fullmatch(row["sourceSha256"])
                and isinstance(row["selectedArtSha256"], str) and SHA256.fullmatch(row["selectedArtSha256"])
                and row["selectedArtSha256"] != row["sourceSha256"]
                and scryfall_rendition(row["selectedArtUrl"], row["printingId"]),
                "Invalid exact visual binding correction")
        printing, key, source = row["printingId"], row["assetKey"], row["sourcePrintId"]
        replacement = by_print.get(printing)
        valid_replacement = (replacement is not None and replacement[4] == "firstplacefoil"
                             and replacement[0] == exact_treatment_key(
                                 assets[key]["oracleId"], assets[key]["illustrationId"], printing)
                             and assets[replacement[0]]["sha256"] == row["selectedArtSha256"]
                             and assets[replacement[0]]["url"] == row["selectedArtUrl"]) if key in assets else False
        require(printing not in rejected and (replacement is None or valid_replacement)
                and printing not in held_ids and source in by_print and by_print[source][0] == key
                and assets[key]["sha256"] == row["sourceSha256"],
                "Conflicting visual binding correction")
        rejected[printing] = dict(row, replacementKey=replacement[0] if valid_replacement else None)
    return rejected


def prior_bindings(prior, assets, result, coverage, updated, rejected, rejected_bindings):
    for earlier in prior:
        require(type(earlier.get("schema")) is int and earlier["schema"] == 1,
                "Invalid previous artwork manifest")
        source, earlier_assets, mappings = (earlier.get(k) for k in ("source", "assets", "printings"))
        require(isinstance(source, dict) and source.get("kind") in (DEFAULT_KIND, BOOTSTRAP_KIND)
                and isinstance(earlier_assets, dict) and bool(earlier_assets)
                and isinstance(mappings, dict) and bool(mappings), "Invalid or newer previous artwork manifest")
        earlier_time = timestamp(source.get("updatedAt"))
        require(source["kind"] == BOOTSTRAP_KIND or earlier_time <= updated,
                "Verified artwork bulk source went backwards")
        for key, value in earlier_assets.items():
            require(isinstance(value, dict) and set(value) == ASSET_FIELDS,
                    "Invalid previous reviewed artwork descriptor")
            correction = rejected.get(key)
            if correction:
                require(correction["asset"] == value and mappings.get(correction["sourcePrintId"]) == key
                        and key not in assets, "Visual correction does not match previous reviewed artwork")
            else:
                require(assets.get(key) == value, "A reviewed existing artwork asset changed")
        for printing, key in mappings.items():
            require(uid(printing) and isinstance(key, str) and key in earlier_assets,
                    "Invalid previous artwork binding")
            if key in rejected:
                require(printing not in result, "Corrected artwork binding was reassigned")
            elif printing in rejected_bindings and key == rejected_bindings[printing]["assetKey"]:
                correction = rejected_bindings[printing]
                require(earlier_assets[key]["sha256"] == correction["sourceSha256"]
                        and mappings.get(correction["sourcePrintId"]) == key
                        and result.get(printing) == correction["replacementKey"],
                        "Visual binding correction does not match previous reviewed artwork")
            else:
                require(result.get(printing) == key, "Approved artwork binding missing or changed")
        if source["kind"] == DEFAULT_KIND:
            previous = earlier.get("coverage")
            require(isinstance(previous, dict)
                    and all(type(previous.get(k)) is int and previous[k] >= 0 for k in COUNTS)
                    and previous["eligiblePrintings"] <= coverage["eligiblePrintings"],
                    "Artwork provider eligibility decreased; review source before replacement")


class TransferLimit:
    def __init__(self, stream, length=None):
        self.stream, self.length, self.bytes_read = stream, length, 0

    def read(self, size=-1):
        require(0 <= size <= 1024 * 1024, "Unbounded artwork stream request")
        data = self.stream.read(size)
        self.bytes_read += len(data)
        require(self.bytes_read <= MAX_COMPRESSED_BYTES, "Oversized compressed artwork source")
        return data


def iter_jsonl(stream, *, content_length=None):
    compressed = TransferLimit(stream, content_length)
    total = 0
    try:
        with gzip.GzipFile(fileobj=compressed) as decoded:
            while raw := decoded.readline(MAX_LINE_BYTES + 1):
                total += len(raw)
                require(total <= MAX_DECOMPRESSED_BYTES and len(raw) <= MAX_LINE_BYTES,
                        "Oversized decompressed artwork record or source")
                require(raw.endswith(b"\n"), "Incomplete artwork source line")
                try:
                    yield json.loads(raw)
                except (UnicodeError, ValueError, RecursionError) as exc:
                    raise ArtworkSourceError("Malformed artwork source JSONL") from exc
    except (EOFError, gzip.BadGzipFile) as exc:
        raise ArtworkSourceError("Truncated or invalid gzip artwork source") from exc
    require(content_length is None or compressed.bytes_read == content_length,
            "Artwork source byte count does not match advertised size")


def source_bulk(meta, now):
    require(isinstance(meta, dict) and meta.get("object") == "bulk_data"
            and meta.get("type") == "default_cards", "Wrong Scryfall artwork bulk object")
    updated = timestamp(meta.get("updated_at"))
    require(now - dt.timedelta(days=3) <= updated <= now + dt.timedelta(hours=1),
            "Stale or impossible Scryfall artwork bulk timestamp")
    url = meta.get("jsonl_download_uri")
    expected = f"https://data.scryfall.io/default-cards/default-cards-{updated.strftime('%Y%m%d%H%M%S')}.jsonl.gz"
    require(url == expected, "Unexpected Scryfall artwork bulk download URL")
    return url, updated


def provider_full_front(card, face, printing):
    """Evidence of an intact same-print card, never authority for an art crop."""
    images = face.get("image_uris")
    if not images and card.get("layout") in {"adventure", "prepare", "flip"}:
        # These faces share one printed surface; the provider puts images
        # on the parent. Transforming/DFC faces remain separate.
        images = card.get("image_uris")
    if not isinstance(images, dict):
        return False
    prefix = rf"https://cards\.scryfall\.io/(?:normal|large|small|png)/front/{printing[0]}/{printing[1]}/{printing}"
    return any(isinstance(images.get(kind), str) and
               re.fullmatch(prefix + r"\.(?:jpg|png|webp)(?:\?\d{1,15})?", images[kind])
               for kind in ("normal", "large", "small", "png"))


def artwork_hold_reason(card, printing, set_code, held_ids, held_sets):
    # The provider tags some licensed variants inside otherwise original Magic
    # sets. The tag is negative evidence only; its absence never grants rights.
    if printing in held_ids:
        return "explicit-print"
    if isinstance(set_code, str) and set_code in held_sets:
        return "explicit-set"
    promo_types = card.get("promo_types", [])
    require(isinstance(promo_types, list) and all(isinstance(item, str) for item in promo_types),
            "Malformed provider artwork treatment")
    if PROVIDER_CROSSOVER_MARKERS.intersection(promo_types):
        return "provider-crossover-marker"
    return None


def provider_fallback_descriptor(card, first, registry, excluded, hold=None):
    """Exact provider-hosted decoration, never a reviewed asset or a rights grant."""
    printing, code = card.get("id"), card.get("set")
    policy = registry.get("providerFallbackPolicy", {})
    modern = policy.get("version") == "exact-provider-v2"
    include_licensed = modern and policy.get("includeLicensed") is True
    exact = policy.get("originalExact", {}).get(printing) if modern else None
    licensed_hold_allowed = include_licensed and (hold == "provider-crossover-marker"
        or hold == "explicit-print" and printing in policy.get("licensedExact", []))
    batch = registry.get("firstPartyBatches", {}).get(code)
    documented = isinstance(batch, dict) and batch.get("basis") == "wizards-fan-content-policy" and provenance(batch.get("publisherEvidenceUrl"), "magic.wizards.com")
    if (not uid(printing) or printing in excluded
            or not (documented or exact or modern)
            or (hold and not (exact or licensed_hold_allowed))
            or card.get("lang") != "en"
            or card.get("image_status") not in (("highres_scan", "lowres") if modern else ("highres_scan",))
            or (not modern and card.get("promo") is not False)
            or "firstplacefoil" in card.get("promo_types", [])):
        return None
    images = first.get("image_uris")
    oracle, illustration, artist = card.get("oracle_id"), first.get("illustration_id"), first.get("artist")
    name = first.get("name") or card.get("name")
    if (not uid(oracle) or not uid(illustration) or not label(artist)
            or not isinstance(name, str) or not provider_front_evidence(images, printing)
            or not provider_full_front(card, first, printing)):
        return None
    commander_slug = slug(name)
    if not re.fullmatch(r"[a-z0-9-]{1,160}", commander_slug):
        return None
    source = (images.get("art_crop") or images.get("art")).split("?", 1)[0]
    row = {"oracleId": oracle, "illustrationId": illustration, "slug": commander_slug,
           "set": code, "artist": artist, "url": source}
    if exact:
        # Named original product, positively reviewed unchanged provider rendition.
        require(exact.get("printing") == f"{code}/{card.get('collector_number')}"
                and all(exact.get(k) == row[k] for k in ("oracleId", "illustrationId", "slug", "artist", "url"))
                and provenance(exact.get("publisherEvidenceUrl"), "magic.wizards.com")
                and label(exact.get("observation")) and SHA256.fullmatch(exact.get("sha256", "")),
                "Exact original provider fallback identity changed")
        # Never override a newly detected provider crossover or set-level hold.
        if (hold and hold != "explicit-print") or code in registry.get("heldSetCodes", []) or PROVIDER_CROSSOVER_MARKERS.intersection(card.get("promo_types", [])):
            return None
    if modern:
        row["licensed"] = bool(hold and not exact)
    return row


def compile_manifest(records, registry, updated, day, *, prior=(), minimum_rows=MIN_BULK_ROWS,
                     minimum_eligible=MIN_BULK_ELIGIBLE, diagnostics=None):
    by_print, assets, held_ids, held_sets = registry_policy(registry)
    rejected = visual_rejections(registry, assets, by_print)
    rejected_bindings = visual_rejected_bindings(registry, assets, by_print, held_ids)
    seen, illustrations, checked, corrected = set(), set(), set(), set()
    approved, unavailable, counts, gaps = {}, {}, Counter(), Counter()
    provider_fallbacks = {}
    fallback_exclusions = ({row["sourcePrintId"] for row in registry.get("visualRejectedAssets", [])}
                           | set(rejected_bindings))
    full_fronts = 0
    exceptions = Counter()
    for card in records:
        require(isinstance(card, dict) and card.get("object") == "card" and uid(card.get("id")),
                "Malformed Scryfall bulk card identity")
        printing = card["id"]
        require(printing not in seen and len(seen) < MAX_SOURCE_ROWS, "Duplicate or oversized artwork card roster")
        seen.add(printing)
        review = by_print.get(printing)
        if not eligible(card, day):
            require(not review, "A reviewed source is no longer an eligible printing")
            continue
        counts["eligiblePrintings"] += 1
        first = front(card)
        full_fronts += provider_full_front(card, first, printing)
        oracle, illustration = card.get("oracle_id"), first.get("illustration_id")
        set_code, lang = card.get("set"), card.get("lang")
        if uid(illustration):
            illustrations.add(illustration)
        hold = artwork_hold_reason(card, printing, set_code, held_ids, held_sets)
        if hold:
            require(not review, "Reviewed source is subject to an artwork hold")
            unavailable[printing] = "held"
            exceptions[hold] += 1
            counts["held"] += 1
            fallback = provider_fallback_descriptor(card, first, registry, fallback_exclusions, hold)
            if fallback:
                provider_fallbacks[printing] = fallback
            continue
        image_uris = first.get("image_uris")
        problems = []
        if not uid(oracle):
            problems.append("oracle")
        if not isinstance(set_code, str) or not re.fullmatch(r"[a-z0-9_-]{1,24}", set_code):
            problems.append("set")
        if not isinstance(lang, str) or not re.fullmatch(r"[a-z0-9_-]{2,12}", lang):
            problems.append("language")
        if not uid(illustration):
            problems.append("illustration")
        if not provider_front_evidence(image_uris, printing):
            problems.append("front")
        if problems:
            require(not review, "Reviewed artwork source is missing or mismatches exact identity/front evidence")
            gaps.update(problems)
            unavailable[printing] = "missing"
            counts["missing"] += 1
            continue
        base_key = asset_key(oracle, illustration)
        distinct_treatment = "firstplacefoil" in card.get("promo_types", [])
        specific = bool(review and review[4] == "firstplacefoil")
        key = exact_treatment_key(oracle, illustration, printing) if specific else base_key
        descriptor = assets.get(key)
        if review:
            name = first.get("name") or card.get("name")
            require(review[0] == key and descriptor and specific == distinct_treatment
                    and lang == "en" and isinstance(name, str)
                    and (review[5] is None or (name == review[5][1]
                         and card.get("set_name") == review[5][2]
                         and isinstance(card.get("multiverse_ids"), list)
                         and any(type(mid) is int and mid == review[5][0] for mid in card["multiverse_ids"])))
                    and slug(name) == review[1] and first.get("artist") == descriptor["artist"]
                    and (review[2] is None or (review[2] == f"{set_code}/{card.get('collector_number')}"
                         and card.get("image_status") == "highres_scan"
                         and card.get("promo") is False
                         and (card.get("reprint") is False
                              or (card.get("reprint") is True and review[3])))),
                    "Reviewed source no longer matches exact provider identity or artist")
            checked.add(printing)
        if printing in rejected_bindings:
            correction = rejected_bindings[printing]
            renditions = {url.split("?", 1)[0] for field, url in image_uris.items()
                          if field in ("art", "art_crop")}
            require(distinct_treatment and assets.get(base_key)
                    and correction["assetKey"] == base_key
                    and ((not review and correction["replacementKey"] is None)
                         or (specific and correction["replacementKey"] == key))
                    and correction["printing"] == f"{set_code}/{card.get('collector_number')}"
                    and first.get("artist") == assets[base_key]["artist"]
                    and correction["selectedArtUrl"] in renditions,
                    "Corrected binding no longer matches exact treatment identity")
            corrected.add(printing)
        # The provider shares illustration IDs between ordinary color and gold
        # first-place foil. Matching artist/illustration is not sufficient for
        # this explicit treatment. Keep an exact-print full-card fallback.
        if descriptor and first.get("artist") == descriptor["artist"] and (review or not distinct_treatment):
            approved[printing] = key
            counts["approvedExact" if review else "approvedIdentical"] += 1
        else:
            counts["unreviewed"] += 1
            fallback = provider_fallback_descriptor(card, first, registry, fallback_exclusions)
            if fallback:
                provider_fallbacks[printing] = fallback
    if diagnostics is not None:
        diagnostics.update(sourceRows=len(seen), unusableEvidence=dict(sorted(gaps.items())),
                           exactFullCardFrontEvidence=full_fronts,
                           missingFullCardFrontEvidence=counts["eligiblePrintings"] - full_fronts,
                           heldByReason=dict(sorted(exceptions.items())),
                           exactProviderFallbacks=len(provider_fallbacks))
    require(len(seen) >= minimum_rows and counts["eligiblePrintings"] >= minimum_eligible
            and set(by_print) == checked and set(rejected_bindings) == corrected and bool(approved),
            "Artwork provider roster incomplete; retain last-good")
    counts["uniqueIllustrations"] = len(illustrations)
    coverage = {k: counts[k] for k in COUNTS}
    require(sum(coverage[k] for k in COUNTS[2:]) == coverage["eligiblePrintings"],
            "Artwork coverage buckets do not partition eligible printings")
    prior_bindings(prior, assets, approved, coverage, updated, rejected, rejected_bindings)
    payload = {"schema": 1, "source": {"kind": DEFAULT_KIND, "updatedAt": updated.isoformat()},
               "assets": assets, "printings": approved, "coverage": coverage, "unavailable": unavailable}
    if provider_fallbacks:
        payload["providerFallbacks"] = provider_fallbacks
    if registry.get("providerFallbackPolicy"):
        policy = registry["providerFallbackPolicy"]
        payload["providerFallbackPolicy"] = {k: policy[k] for k in ("version", "includeLicensed")}
    data = (json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")
    require(len(data) <= MAX_MANIFEST_BYTES, "Oversized artwork manifest output")
    return data

