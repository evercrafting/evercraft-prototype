# English-first public artwork catalog — read-only checkpoint (2026-12-30)

Owner assignment: prototype backlog #1136, English-first artwork acceptance.
This is the inactive audit and admission-policy checkpoint in the existing
product sequence. It does not change published data, saved cards, search
results, prices, collection ownership, release workflows or installed assets.

## Full source inventory

Downloaded the complete public Scryfall All Cards JSONL gzip snapshot once.
Provider metadata timestamp: `2026-12-29T22:23:56.459+00:00`.
Compressed size: 218,785,818 bytes, exact match to metadata.
SHA-256: `9ef6932794436b46857e2ee9bc23c6009051b935f1656243515449118e415b0c`.
Source: `https://data.scryfall.io/all-cards/all-cards-20261229222356.jsonl.gz`.
All 552,394 card rows parsed through the gzip integrity/trailer
check, with globally unique exact IDs. Paper scope: 543,225. Digital-only
and non-paper records remain independent.

| Category | Exact source records |
|---|---:|
| Paper printings before | 543,225 |
| All English printings retained | 108,501 |
| Non-English with verified English art | 353,328 |
| Redundant non-English with foreign representative | 509 |
| Verified foreign-only artwork representatives | 424 |
| Unresolved non-English, retained for review | 80,463 |
| Conservative general-art projection | 189,388 |

The projection removes 353,837 records from general artwork
discovery (65.14%). Raw paper JSONL (not installed storage or production
database size) is 2,970,824,785 bytes before and 1,013,737,935
bytes projected after. This is a source inventory, NOT proof that EverCraft
stores all those provider records locally. No record has been deleted.

Unresolved: 77,958 lack a verified scan, 2,480 lack an illustration ID for
at least one face, 20 lack an illustration ID, and 5 lack Oracle identity.
They are not proof of unique art; retain exact metadata, fail open rather than
silently erase potentially unique art. Future evidence can resolve them.

FIC: 2,416 exact paper source records, 1,912 proven English-art duplicates,
504 projected public browse candidates. All reported translated FIC
Alphinaud Leveilleur #33 (5) and #140 (3), Altered Ego #317 (5), Angel of the
Ruins #229 (5) with actual art have verified equivalent English FIC art.
Their English exact printings remain, including distinct collector numbers.

| Language | Source paper | Projected | Verified foreign-only | Unresolved |
|---|---:|---:|---:|---:|
| ar | 1 | 0 | 0 | 0 |
| de | 60,334 | 10,808 | 51 | 10,757 |
| dw | 5 | 5 | 5 | 0 |
| en | 108,501 | 108,501 | 0 | 0 |
| es | 54,824 | 10,812 | 3 | 10,809 |
| fr | 60,634 | 10,615 | 1 | 10,614 |
| grc | 3 | 0 | 0 | 0 |
| he | 1 | 0 | 0 | 0 |
| it | 54,193 | 10,360 | 2 | 10,358 |
| ja | 64,088 | 9,365 | 300 | 9,065 |
| ko | 15,408 | 2,482 | 1 | 2,481 |
| la | 1 | 0 | 0 | 0 |
| ph | 49 | 12 | 12 | 0 |
| pt | 38,896 | 9,965 | 1 | 9,964 |
| qya | 7 | 4 | 4 | 0 |
| ru | 21,761 | 1,849 | 1 | 1,848 |
| sa | 1 | 0 | 0 | 0 |
| tlh | 15 | 5 | 0 | 5 |
| zhs | 40,921 | 7,545 | 42 | 7,503 |
| zht | 23,582 | 7,060 | 1 | 7,059 |

## Policy and generated data

- Key is canonical Oracle UUID plus the ordered verified illustration UUIDs
  of all faces. Both actual images on a physically double-faced card must
  have valid exact provider URIs. Single-scan logical multiface cards also
  require illustration IDs for every logical face. Missing or uncertain
  metadata is unresolved. Never match by name, artist or collector number.
- All English editions and finishes remain exact. Prefer an English artwork
  representative across historical sets; otherwise retain one deterministic,
  high-resolution-first foreign representative. A future English equivalent
  must not suppress a currently released foreign scan in a released-only view.
- Exclusion records retain source and representative ID, language, set,
  release dates, Oracle and all artwork IDs. They are **browse-only** evidence,
  never an ID migration or a substitute physical printing.
- Candidate public index contains 287 set shards (13,839,884 bytes raw in
  aggregate; largest 282,305 bytes; root 32 KB). A card browser fetches only
  its needed set shard, then validates schema, exact source SHA, size, count,
  SHA-256, sorted membership, and freshness. Never load the 126 MB private
  dry-run mapping in the app. Missing/stale/corrupt coverage fails open.
- The snapshot, large exact exclusion map and derived shards were produced
  only in local scratch, not committed/published; regenerate from an
  authenticated source snapshot. The source snapshot is retained locally as
  the audit rollback/reproduction input, not a live deployment rollback.
- Exact print selections, prices, ownership, imports, scanner results, shared
  decks, printing picker, direct IDs and explicit language/printing archive
  must never consume the browse filter.

## Reproduce and test

Supply a complete provider All Cards snapshot and its metadata JSON; this
command makes no network requests and only creates new audit files:

```sh
python scripts/audit-english-artwork.py all-cards.jsonl.gz all-cards-meta.json \
  --report report.json --manifest exclusions.json --index-dir candidate-index
python tests/english-artwork-audit.test.py
node --test tests/english-artwork-admission.test.cjs
```

15 focused local tests passed (11 Python + 4 Node). No phone engine,
authenticated saved reference, protected gate, live release, installed
storage measurement or production deletion is claimed.

## Remaining before activation

1. Coordinate the existing Sets/card-detail sequence and exact current base.
2. Wire the verified sharded index into existing card-data publication and
   last-good/source-revision retention; do not add another workflow. Publish
   only verified complete source data, with a previous artifact for rollback.
3. Apply admission to actual directory/search, release-feed and discovery
   browse surfaces using the existing bounded pagination/cache and accurate
   projected counts. Keep a clearly scoped exact-print/language archive.
   Update release feed presentation separately from its retained exact
   integrity/checklist data. Do not insert a replacement English print from
   a different set into set-specific pricing/results.
4. Audit actual installed/cache and backend catalog bytes and reference
   retention (aggregate, with no private deck records in public GitHub).
   Establish verified rollback and old exact lookup/reference acceptance.
5. Test fresh/stale/offline, future releases and later-page English, actual
   browse sort/pagination, protected WebKit/Chromium, and actual live build.
   Release in the existing single protected lane. Do not delete production
   rows or change saved references as part of this checkpoint.
