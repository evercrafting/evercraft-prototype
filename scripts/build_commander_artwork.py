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
    "chk": ("CHK", "Champions of Kamigawa", False),
    "ptk": ("PK", "Portal Three Kingdoms", False),
    "bok": ("BOK", "Betrayers of Kamigawa", False),
    "sok": ("SOK", "Saviors of Kamigawa", False),
    "chr": ("CH", "Chronicles", True),
    "hml": ("HM", "Homelands", True),
    "inv": ("IN", "Invasion", False),
    "mir": ("MI", "Mirage", True),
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
    number = "0" if unnumbered else collector
    multiverse = review.get("publisherMultiverseId")
    name = review.get("name")
    card_slug = slug(name.replace("'", "").replace("’", "")) if label(name) else None
    score = review.get("publisherVisualNcc")
    return bool(type(multiverse) is int and 0 < multiverse < 10_000_000
                and isinstance(resource, str) and re.fullmatch(r"[A-F0-9]{64}", resource)
                and isinstance(card_slug, str)
                # Gatherer removes apostrophes, whereas our commander slug replaces
                # them with a separator. Exact publisher name and multiverse ID are
                # still separately required, so this is not fuzzy identity matching.
                and card_slug == slug(name.replace("'", "").replace("’", ""))
                and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", card_slug)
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
        publisher_exact = bool(first_party and exact_publisher_card_evidence(review, printed) or archival)
        first_party = first_party or archival
        if review.get("publisherEvidenceKind") in {
                "contentful-official-card-image", "official-gallery-card-image", "official-gatherer-card-image"}:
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
                and (archival or provenance(review.get("publisherEvidenceUrl"), "magic.wizards.com"))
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
                               ARCHIVAL_GATHERER_SETS[code][1]) if archival else None)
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


def compile_manifest(records, registry, updated, day, *, prior=(), minimum_rows=MIN_BULK_ROWS,
                     minimum_eligible=MIN_BULK_ELIGIBLE, diagnostics=None):
    by_print, assets, held_ids, held_sets = registry_policy(registry)
    rejected = visual_rejections(registry, assets, by_print)
    rejected_bindings = visual_rejected_bindings(registry, assets, by_print, held_ids)
    seen, illustrations, checked, corrected = set(), set(), set(), set()
    approved, unavailable, counts, gaps = {}, {}, Counter(), Counter()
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
    if diagnostics is not None:
        diagnostics.update(sourceRows=len(seen), unusableEvidence=dict(sorted(gaps.items())),
                           exactFullCardFrontEvidence=full_fronts,
                           missingFullCardFrontEvidence=counts["eligiblePrintings"] - full_fronts,
                           heldByReason=dict(sorted(exceptions.items())))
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
    data = (json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode("utf-8")
    require(len(data) <= MAX_MANIFEST_BYTES, "Oversized artwork manifest output")
    return data

