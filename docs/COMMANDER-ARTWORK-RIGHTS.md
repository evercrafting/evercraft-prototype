# Commander artwork rights registry: review and maintenance

Baseline: public prototype Pages main `14c00e23899d03ee0fb6c22fadf8e04a943649ee` ([#663](https://github.com/evercrafting/evercraft-prototype/pull/663)). Scope and acceptance: [#558 audit](https://github.com/evercrafting/evercraft-prototype/issues/558#issuecomment-7858940303). This is existing-use documentation, not a new artwork grant. No private decks were read, and no new underlying images are enabled.

## Decision

- [Wizards Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) permits qualifying free, unofficial fan creations subject to conditions, including keeping notices intact and respecting third-party IP. Its FAQ distinguishes fan creations from verbatim redistribution; [Wizards Terms](https://company.wizards.com/en/legal/terms) also apply. It is not a blanket authorization for all Scryfall assets, standalone art libraries, monetized or gated use, logos or licensed crossovers.
- [Scryfall API documentation](https://scryfall.com/docs/api), [imagery documentation](https://scryfall.com/docs/api/images) and [terms](https://scryfall.com/docs/terms) govern service/rendition access, not underlying artwork ownership. Keep original card notices intact; art-only presentation carries adjacent artist and copyright attribution. Treat provider `art`/legacy `art_crop` as a candidate rendition, not a permission or a guarantee that text and marks are absent. Search browser could not fetch Scryfall docs in this review; checked the recent directly retrieved primary snapshot, and do not infer an updated grant from it.
- Exactly six existing, individually reviewed clean fronts continue with the same provider URL/bytes and adjacent credit; the registry fingerprint is from independently captured unchanged bytes (all decoded 626×457). Two Gisa JPEGs were validated against their previously reviewed exact-provider captures; the other four are the prior WebP captures. An identical single-front Scryfall printing relationship may resolve only to those same existing reviewed assets and credits, never its own provider rendition. Public Scryfall records and Wizards official publication document attribution and identity; the cited public PRs document EverCraft's prior scoped usage, not independent authorizations for new assets.
- A catalog-wide ownership list is not established; see the product-scoped batches below. Adding a new `reviewedAssets` row requires affirmative evidence that this existing public use is covered, official publisher and precise provider provenance, exact selected paper print/Oracle/front/illustration and artist, original unchanged decoded clean rendition with captured hash, visible copyright/credit, and no unresolved third-party scope. No AI reconstruction, removal of text, logos or watermarks, title matching, guessed URLs, same artist alone, or automatic rights adoption. Keep other results distinguishable as missing, held or unreviewed. Provider identity/metadata mismatches and changed byte checks must fail closed; persistent manifests may retain last verified evidence when sync is incomplete, not silently approve new data.
- Registry content is not a manual printing list. In catalog-time generation, every eligible printing gets its relationship from the existing provider snapshot by exact print, Oracle and face/illustration identity. Negative overrides stay explicit; an unreviewed print can never qualify merely by belonging to a familiar set. At this baseline the six reviewed artwork entries were the only positive allowlist seeds; no new asset, attachment or bulk image is stored here.

## User-reported examples: identification is not selection evidence

| Product evidence | Classification |
| --- | --- |
| [Hero of Light FCA 1](https://api.scryfall.com/cards/fca/1), Yoshitaka Amano, [Wizards' named alternate and set](https://magic.wizards.com/en/news/feature/final-fantasy-release-notes) | Known licensed example; exact current installed selection is not inferred from a deck title. Source art is not equivalent to Adeline MID 1. No separate EverCraft use grant found. |
| [Gandalf the White LTR 442](https://api.scryfall.com/cards/ltr/442), Kieran Yanner, [licensed product](https://magic.wizards.com/en/news/feature/collecting-the-lord-of-the-rings-tales-of-middle-earth), [Middle-earth Enterprises licensing](https://www.middleearth.com/licensing) | Prior public deck list mentioned LTR 442; that is not live installed proof. Product's licensing is not permission for EverCraft standalone art. LTR alternatives don't clear this hold. |
| [Giada SLD 1586](https://api.scryfall.com/cards/sld/1586), Miguel Mercado, Miku, Font of Pop; [Crypton usage guidance](https://piapro.net/intl/en_for_creators.html) | A character-derivative permission does not grant the right to re-use Wizards' existing commissioned illustration. Hold, not interchangeable with Eric Deschamps Giada. |
| [MAR 22 Venom](https://api.scryfall.com/cards/mar/22) and [SPM 1 Anti-Venom](https://api.scryfall.com/cards/spm/1), [Wizards' Marvel product](https://magic.wizards.com/en/news/announcements/marvel-legends-teams-up-with-spider-man) | Licensed holds; no affirmative standalone third-party permission identified. A licensed Marvel named reprint is not an approved first-party Skithiryx illustration. |
| Skithiryx, the Blight Dragon | Reviewed MUL 17 Kekai Kotaki and verified same-art aliases are eligible; Chippy SOM 79/2XM 107/MUL 82 is a different unreviewed illustration family; Abigail Larson SLD 1562 and licensed Venom MAR 22 differ. Reported title does not identify selected edition. |
| Gisa, the Hellraiser | Separate Oracle ID `696363c9-e8a7-4c65-b65c-4a94891ec43d`, **not** Ghoulcaller Gisa. [OTJ 89](https://api.scryfall.com/cards/otj/89) and POTJ 89p/89s are Chris Rahn `0f595efb-69fc-4493-a2a0-88ae6b23102b`; [OTJ 288](https://api.scryfall.com/cards/otj/288) is Greg Staples `0e515c23-479b-4cb8-8535-a0fd74644525`. [Wizards published an art card](https://magic.wizards.com/en/news/card-image-gallery/outlaws-of-thunder-junction-art-cards), but not evidence for a previously approved unchanged art source in EverCraft. All four unreviewed; no selection inferred. |
| Kaalia of the Vast | Reviewed 2XM 204 Michael Komarck and verified same-art aliases are eligible. SLD 1563 Abigail Larson has distinct illustrated content and an existing integrated-text concern; the [official drop confirms a new commission](https://magic.wizards.com/en/news/announcements/secret-lair-our-boss-is-on-vacation-superdrop), not a cleared clean rendition. No fallback that substitutes Komarck for any different selected art. |

## Coverage and remaining uncertainty

The public focused audit at the baseline covered 73 exact paper records across nine named Oracle identities: six reviewed exact rendition seeds, nineteen positively verified identical associations (deployed #660 plus #663), sixteen known licensed holds, and thirty-two otherwise distinct/unreviewed. The four newly checked Gisa-the-Hellraiser printings give a spot-check of 77 records across ten identities: **25 eligible associations (6 exact + 19 identical), 16 licensed holds, 36 other distinct/unreviewed** (these include the separate Kaalia integrated-text hold). No expansion is warranted by this evidence. A net-new missing-source count for the complete catalog is **unknown**, not zero.

The earlier exact provider queries counted **12,113** paper Commander-eligible printing results and **6,082** art-unique results with their default exclusion flags; these are denominator observations, not a new comprehensive per-print rights audit. The known deployed 25 associations are ~0.21% of that printing denominator and the six distinct reviewed assets ~0.10% of the art-unique denominator. Do not classify the other 12,088 by subtraction; updated pipeline metrics must use a real exact-print snapshot with explicit coverage, held, missing and unreviewed categories. Baseline bundled Oracle catalog contained 31,606 legal paper records and 3,582 front-aligned legendary-creature type lines, not the exact print or valid commander denominator.

## Catalog-wide source evidence and permission batches · Dec 19, 2026 CT

The existing Scryfall bulk source is the broadest validated exact-print candidate source. The Dec 19 22:06 UTC generation contained 120,309 records; 12,158 eligible commander printings and 6,087 distinct front illustration IDs. Rights and provider evidence are different: the registry currently admits 25 associations from six reviewed originals; 6 are explicitly held, 91 lack sufficient art-front or Oracle evidence, and 12,036 are unreviewed. Of the held and unreviewed records with enough identity/artist data to batch, 12,042 grouped into 6,016 exact Oracle/front/illustration/artist review groups; six of these groups include an explicit hold. A clean art URL, correct set, identical name or credit alone does not clear a group.

Audit the separate intact-card path by exact print ID. A small set of split-on-one-surface adventure, prepare and flip records place their full card image on the parent record; they are not missing playable images just because face-local art evidence is absent. This is source metadata, not a count of downloaded/decoded images or proof of broader rights. Daily publisher diagnostics now state the full-front evidence count without promoting any clean image or changing the manifest schema.

- **Wizards-controlled illustrations:** [Wizards’ Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) is the conditional route for qualifying free, unofficial fan content. Record a scope determination for EverCraft's exact-art cover use (guest access, same interface attribution, no asset-library redistribution, existing display and cache behavior) and verify that each batch is actually Wizards-controlled. For permission outside, or uncertainty about, that policy use the [Wizards Help request form](https://support.wizards.com/hc/en-us/requests/new); no response is not approval.
- **Crossovers, artist-controlled or uncertain artwork:** cover reuse needs affirmative scope from the relevant rights holder or authorized licensor for the incorporated IP and commissioned art. The named crossover's publisher gallery, card distribution or art-card printing does not by itself extend its licensing to EverCraft. Record one scoped decision per independently cleared batch/illustration; the existing index then maps verified identical printings automatically.
- **Alternatives:** [official Wizards art-card galleries](https://magic.wizards.com/en/news/card-image-gallery/outlaws-of-thunder-junction-art-cards) and Scryfall provide authoritative identity candidates, not blanket clean-image rights. [WPN marketing asset terms](https://wpn.wizards.com/en/marketing-materials-policy) are purpose-limited; [MTGJSON's software/document license](https://www.mtgjson.com/license/) is not an artwork license. Use intact exact card fronts in the existing permitted presentation when no clean scope is established. Never clip notices, use a different printing, or republish restricted images in an alternate channel.

A future approved expansion must exercise the warm old shell against the new registry/catalog pairing and verify the first real eligible catalog update after authorized publication. Existing serving manifest stability does not prove future additions or clear restricted files.

## First-party product batches under the published policy

Treat the Wizards Fan Content Policy points 1–4 and FAQ on fan pages as the basis for qualifying use of Wizards-controlled art within the free, unofficial deck builder. This is not a new license. No separate written permission is required where that published permission applies. A competitor's disclosed revenue or account model is not evidence of a license. Guest Home and Card Directory were exercised against the live branded shell without payment, installation, or sign-in. Optional retailer links are not a payment/access gate or a grant for commissioned sponsorship. Do not expand any paid, exclusive, or unverified commission model in this release.

The December 19 batch covers released, English, non-reprint, non-promo seeds from [Bloomburrow](https://magic.wizards.com/en/products/bloomburrow/card-image-gallery), [Foundations](https://magic.wizards.com/en/products/foundations/card-image-gallery), [Murders at Karlov Manor](https://magic.wizards.com/en/products/murders-at-karlov-manor/card-image-gallery), and [Wilds of Eldraine](https://magic.wizards.com/en/products/wilds-of-eldraine/card-image-gallery). The official galleries substantiate the original Magic characters and product scope; Scryfall supplies exact print/face/illustration IDs, matching artist and exact unchanged high-resolution renditions. The guild dossier and Calamity field-note designs were excluded as source renditions because the provider crop can still contain framed marks or written annotations. The only additional printings admitted are the same front illustration, exact Oracle and artist, across reprints; a separate artist or illustration remains a fallback. No licensed or artist-owned scope is inferred merely from a gallery or same card title.

Against the Dec 19 provider snapshot (120,309 records, 12,158 eligible), 198 provisional first-party provider image records passed full decode and gallery-name matching. Deduplication of exact illustration families and exclusions left 128 new unique source renditions, all independently matched to the bytes at their shipped CDN path. The catalog now has 134 exact seeds and 210 identical links (344 mappings, +319); held remains 6, missing 91, unreviewed 11,717. Intact exact front evidence remains 12,158/12,158, which is not a count of clean renditions or separate image permissions.

The runtime uses the new integrity-pinned registry and bootstrap together. The protected daily publisher can add new exact printing relationships to these established illustrations, and the old shell rejects the expanded manifest without discarding its prior legitimate fallback. No workflow or access change. Newly introduced illustrations still need a documented rights batch and verified rendition, not blanket consent. For crossovers or other independently owned art, clause 3 requires permission from the relevant copyright holder for the artwork and incorporated IP; the FAQ requires Wizards’ prior written approval only for Wizards use outside its policy. Preserve the exact intact-card fallback where permitted, rather than treating attribution as permission.

### Additional original Magic product batches

Add [Duskmourn](https://magic.wizards.com/en/products/duskmourn-house-of-horror/card-image-gallery), [The Lost Caverns of Ixalan](https://magic.wizards.com/en/products/the-lost-caverns-of-ixalan/card-image-gallery), [Modern Horizons 3](https://magic.wizards.com/en/products/modern-horizons-3/card-image-gallery), and [Outlaws of Thunder Junction](https://magic.wizards.com/en/products/outlaws-of-thunder-junction/card-image-gallery) under the same published policy. The official primary product galleries and Scryfall print metadata are used for positive scope and identity checks; no separately branded collateral or spin-off set is included (for example, Jurassic World inserts do not qualify under the Ixalan batch). Keep the unchanged card front available and never replace a selected illustration with a different variant of that commander.

There were 254 potential source print records; 252 official-name matches decoded from the provider. Excluded 27 source renditions with visibly framed paranormal effects or printed wanted-poster text; do not crop out the text. Duplicate approved illustration families collapse to one asset, not one output printing. The new 171 unchanged canonical provider renditions (DSK 26, LCI 56, MH3 45, OTJ 44) match both stamped and canonical URLs. This adds 393 exact printing mappings (171 sources plus 222 verified aliases). The resulting catalog contains 305 exact sources and 432 compatible aliases, 737 mappings across 12,158 eligible records, with prior holds and missing-identity counts unchanged. Gisa, the Hellraiser OTJ #89 is Chris Rahn’s exact illustration; OTJ #288's different text-containing poster remains fallback. Hero of Light and other separately held crossovers still use intact selected-print cards where permitted.

### Bulk crossover isolation

The daily compiler checks Scryfall’s `universesbeyond` and `godzillaseries`
printing flags before any same-illustration match. These are exclusion
signals, not licensing metadata, and absence is not clearance. [Wizards'
Ikoria product notes](https://magic.wizards.com/en/news/card-preview/collecting-ikoria-2020-04-02)
identify the Toho treatments in an otherwise original Magic set; Scryfall’s
IKO #275 is tagged Godzilla but is not returned by its Universes Beyond
search. Conversely, oval stamps appear on some licensed cards. Neither set
name, security stamp nor Oracle equality can grant permission. The [Wizards
Secret Lair announcement](https://magic.wizards.com/en/news/announcements/secret-lair-universes-beyond-update-2021-06-07)
documents separate mechanically equivalent names/art, which must resolve
independently. Do not apply a blanket hold to mixed sets (including Secret Lair)
or to ordinary original artworks with positive evidence merely because some
variants are licensed.

The source company’s terms, a scoped affirmative source and valid exact
artwork evidence remain distinct. Use original standard editions from primary
Wizards product galleries (including the older dedicated gallery format), not
a promo, crossover insert, treatments page or marketing asset masquerading
as an original. Recent galleries identify the specific named cards; older
galleries can match the exact front card name and the originating set path on
the official card image. Require Scryfall’s separate original paper
printing/face identifier, exact unchanged decoded art, and a matching artist;
retain names, attribution, source and digest. Missing or special treatment
evidence is not a claim that permission was denied. Keep the verified exact
unaltered-card fallback, with the native notice and attribution visible,
on surfaces that support it.

Catalog scale snapshot (Scryfall Default Cards updated 2026-12-19 22:06 UTC):
120,309 provider rows; 12,158 eligible exact paper printings. The 17 additional
scoped original product galleries added 371 canonical images and 838 exact
same-illustration links (+1,209). The package now measures 676 exact sources
and 1,270 identical links (1,946 covered). Of the remainder, 3,850 are held
(3,844 additional provider-tagged rows plus six previously recorded exact
holds), 60 lack required illustration/face/Oracle evidence, and 6,302 remain
outside verified artwork scope. The last group is **not** a declaration of
third-party ownership or a request for blanket written approval. The complete
intact-print fallback evidence remains 12,158. Every existing approved link
was preserved. Registry: 722,983 bytes; catalog: 705,300 bytes; each stays
below the existing 2 MiB integrity limit before HTTP compression.

Products added: The Brothers’ War, Aetherdrift, Dominaria United, Edge of
Eternities, Ikoria (standard original prints only), Kaldheim, Modern Horizons
2, Innistrad: Midnight Hunt, March of the Machine, Kamigawa: Neon Dynasty,
Phyrexia: All Will Be One, Streets of New Capenna, Secrets of Strixhaven,
Tarkir: Dragonstorm, Theros Beyond Death, Innistrad: Crimson Vow, and
Zendikar Rising. Exact gallery URLs and individual verified source metadata
are in the integrity-pinned registry. Linked reprints must share the same
Oracle, illustration, front and artist. Do not import a fallback as cover art.

### Commander 2020 (standard originals)

The [dedicated Commander 2020 gallery](https://magic.wizards.com/en/news/card-image-gallery/commander-2020-edition)
identifies the exact names of the original Commander 2020 cards. Its card
images share the publisher's Ikoria media directory, so the folder alone is
not evidence that a printing belongs to either scope. Only the exact named
original C20 printing, English regular front, Scryfall illustration and
artist match, and verified unchanged canonical artwork qualify. Do not
extend this batch to the separate Godzilla variants.

The same measured provider snapshot now has 696 exact sources and 1,278
verified same-illustration reprints: 1,974 of 12,158 eligible printings.
This adds twenty original sources and eight identical links, preserving all
earlier mappings. Holds and missing evidence remain 3,850 and 60 respectively;
6,274 printings are outside verified scope. Registry size 744,241 bytes;
catalog size 717,306 bytes, each below the existing 2 MiB limit.

### Original product expansion — Dec 20, 2026 CT

Continue the scoped first-party policy with the original paper English
non-promo, non-reprint, high-resolution printings from these official
product galleries: Commander 2019, Commander 2021, Commander Masters
(original named cards only), Commander Legends, Dominaria, Lorwyn Eclipsed,
Throne of Eldraine, Core Set 2020, Core Set 2021, March of the Machine:
The Aftermath, Strixhaven: School of Mages, and War of the Spark.
The exact primary gallery URLs are individually recorded in the registry.
For the older galleries the exact front name is corroborated by the
gallery's image label; the modern CMS galleries expose the named card
entry in the official set gallery. The Commander 2021 gallery shares the
STX media path; do not infer the set from that path alone. Separate promo,
showcase, etched, inverted, extended-art, variation and licensed
treatments were not admitted by this batch.

Against the same 120,309-row Default Cards snapshot, 253 additional
unique sources matched the selected printing, front, Oracle, illustration
and artist. All 253 images decoded, the provider-stamped bytes matched the
exact canonical bytes, and the unchanged renditions were visually
inspected for framed text and overlays. No image bytes are committed.
The compiler preserved all 1,974 previous exact bindings and added 684
verified same-illustration links. The candidate covers **2,911/12,158**
(949 exact, 1,962 identical); 3,850 held, 60 missing evidence and 5,337
outside verified scope. The exact full-card front evidence remains
12,158/12,158. Registry 1,014,703 bytes and catalog 938,927 bytes are
within the existing 2 MiB guard. Future distinct art still requires
affirmative provenance and clean unchanged bytes; an existing reviewed
illustration's exact new printing can be admitted automatically by the
unchanged protected daily publisher. Do not broaden the third-party
permission boundary. The natural scheduled publication and actual live
consumer adoption are independent release evidence.

### Commander Masters exact rendition expansion — Dec 20, 2026 CT

Resume from the protected 3,968-printing checkpoint. The official
[Commander Masters card gallery](https://magic.wizards.com/en/products/commander-masters/card-image-gallery)
publishes 1,067 card identities through Wizards' Contentful delivery data.
For an exact CMM reprint or alternate rendition to become a reviewed source,
the Contentful collector number, front name and artist must all match the
frozen Scryfall Default Cards record. The official face image must decode and
retain its publisher URL and digest; the separate canonical and provider-
stamped Scryfall art rendition bytes must be identical. The compiler admits a
reviewed reprint only when this exact publisher-entry evidence is complete.
Missing, malformed, ambiguous or mismatched evidence fails closed and cannot
be replaced by a title match or a different illustration.

Of 94 distinct eligible CMM illustration candidates outside the released
catalog, 92 matched one exact official entry. All 92 official 744×1039 PNG
card faces and unchanged provider art renditions decoded. The art crops were
visually reviewed as one batch; no card frame, rules text, watermark or other
integrated overlay was found. Two candidates remain unreviewed because the
publisher and provider artist strings differ: Tatyova, Benthic Druid CMM 687
(`Bell Oyino` / `Boell Oyino`) and Daretti, Scrap Savant CMM 531 (`Dan Scott`
/ `Dan Murayama Scott`). Do not normalize those names without new positive
exact evidence.

The candidate adds 92 exact reviewed sources and 301 verified
same-Oracle/front/illustration/artist aliases, producing **4,361/12,158**
covered printings (1,556 exact and 2,805 identical). Held remains 3,850,
missing identity/front evidence remains 60, and 3,887 remain unreviewed. The
registry is 1,804,338 bytes and the generated catalog is 1,374,004 bytes. The
released bounded scaling envelope independently verifies 16,000 reviewed
assets, 24 MiB decoded and 6 MiB encoded while preserving streaming limits,
monotonic prior bindings and last-good retention. Exact full cards and saved
foil selections remain on interactive card surfaces; the reviewed art is
decorative only and carries adjacent artist and Wizards copyright credit.

### Dominaria United showcase renditions — Dec 20, 2026 CT

Resume from the protected 4,361-printing checkpoint. Wizards publishes the
separate [Dominaria United variant gallery](https://magic.wizards.com/en/news/card-image-gallery/dominaria-united-variants)
beside the already-reviewed standard product gallery. A bounded supplemental
gallery allowlist permits those two exact official pages for `dmu`; it does
not turn the product code or media directory into blanket evidence. Every new
review row records the official rendered card asset URL, digest, byte count,
dimensions, printed collector number and artist, plus the exact Scryfall
print/Oracle/front/illustration and artist.

The official gallery contains both ordinary and foil showcase card renders.
Collectors 287–327 are the first exact English showcase sequence and expose
41 distinct illustrations. All 41 official 265×370 PNG card faces were
visually reviewed and matched to the exact provider full-card render; normalized
image correlation was 0.735586–0.860647. The separate canonical and stamped
626×457 provider art bytes are identical for every source. The art renditions
were reviewed clean: no frame, rules text, watermark, title or other integrated
overlay is present. The matching 328–368 printings share the same exact Oracle,
front, illustration and artist and are linked by the compiler rather than
duplicating assets.

This batch adds 41 reviewed sources and 41 verified identical-print aliases,
producing **4,443/12,158** covered printings (1,597 exact and 2,846 identical).
Held remains 3,850, missing identity/front evidence remains 60, and 3,805
remain unreviewed. The rights registry is 1,869,174 bytes and the generated
catalog is 1,401,470 bytes. The former 2 MiB catalog ceiling was already
replaced by the tested 16,000-asset, 24 MiB decoded and 6 MiB encoded fail-closed
envelope; this candidate remains far below those bounds and retains monotonic
last-good controls. DMU 369 is a separately localized Phyrexian-language
printing, and DMU 435/436 are later reprint treatments without matching exact
official gallery evidence in this batch; all three remain fallback. No
third-party or crossover scope changes.

### Phyrexia: All Will Be One variant renditions — Dec 20, 2026 CT

Resume from the protected 4,443-printing checkpoint. Wizards publishes the
separate [Phyrexia: All Will Be One variant gallery](https://magic.wizards.com/en/news/card-image-gallery/phyrexia-all-will-be-one-variants)
beside the already-reviewed standard product gallery. The registry admits only
those two bounded official pages for `one`; a shared set code or media folder
does not establish exact evidence. Each new review row records the official
rendered card asset URL, digest, byte count, dimensions, printed collector and
artist, plus the exact Scryfall print/Oracle/front/illustration and artist.

The review admits 37 distinct exact illustration sources: collectors 298, 299,
301–303, 305–307, 309, 311–312, 315–324, 330–334, 345–346, 349–350, 354,
356–357, 406–407 and 415–416. All 37 official 744×1039 PNG faces decoded and
were visually matched to the exact provider render; normalized image
correlation was 0.723517–0.983251. The separate canonical and provider-stamped
626×457 art renditions are byte-identical for every source. Batch visual review
found no card frame, rules text, watermark, title or other integrated overlay
in the art crops. Thirty further printings share the exact Oracle, front,
illustration and artist and therefore bind to the reviewed source without
duplicating assets.

This candidate adds 37 reviewed sources and 30 verified identical-print links,
producing **4,510/12,158** covered printings (1,634 exact and 2,876 identical).
Held remains 3,850, missing identity/front evidence remains 60, and 3,738 remain
unreviewed. The rights registry is 1,928,114 bytes and the generated catalog is
1,425,383 bytes. The separately tested 16,000-asset, 24 MiB decoded and 6 MiB
encoded envelope remains the controlling bound and retains monotonic prior
bindings and last-good rejection. ONE #10 stays unresolved: no exact English
render for that printing was found in the bounded official variant gallery, so
nearby Elesh Norn treatments cannot substitute for it. No crossover or other
third-party scope changes.

### March of the Machine Multiverse Legends renditions — Dec 20, 2026 CT

Resume from the protected 4,510-printing checkpoint. Wizards publishes a
dedicated [Multiverse Legends gallery](https://magic.wizards.com/en/news/card-image-gallery/march-of-the-machine-multiverse-legends)
separate from the already-reviewed March of the Machine product gallery. The
registry admits only that bounded official page for `mul`; neither the shared
MOM media directory nor the product code is blanket evidence. Each new review
row records the official rendered card asset URL, digest, byte count,
dimensions, printed collector and artist, plus the exact Scryfall
print/Oracle/front/illustration and artist.

The review admits 77 distinct exact illustration sources: collectors 1–16,
18–52, 54–65, 68–69, 72, 76, 79–82, 88, 94, 100, 104, 106 and 116. All 77
official 646×902 PNG faces decoded and were matched to the exact provider card
and art render; normalized full-card or art-region image correlation was
0.726979–0.979466. The separate canonical and provider-stamped 626×457 art
renditions are byte-identical for every source. Batch visual review found no
card frame, rules text, watermark, title or other integrated overlay in the art
crops. One hundred seventy-six further printings share the exact Oracle, front,
illustration and artist and therefore bind to the reviewed source without
duplicating assets.

This candidate adds 77 reviewed sources and 176 verified identical-print links,
producing **4,763/12,158** covered printings (1,711 exact and 3,052 identical).
Held remains 3,850, missing identity/front evidence remains 60, and 3,485 remain
unreviewed. The rights registry is 2,050,749 bytes and the generated catalog is
1,489,018 bytes. The measured 16,000-asset, 24 MiB decoded and 6 MiB encoded
fail-closed envelope remains the controlling bound beyond the former 2 MiB
limit, with monotonic prior bindings and last-good rejection unchanged. MUL #53
and its serialized aliases remain unresolved because the official card credits
ILLUSTRANESIA while the exact provider records identify Septian Fajrianto; no
identity equivalence is inferred. No crossover or other third-party scope
changes.

### Double Masters 2022 base and variant renditions — Dec 20, 2026 CT

Resume from the protected 4,763-printing checkpoint. Wizards publishes the
bounded [Double Masters 2022 base gallery](https://magic.wizards.com/en/news/card-image-gallery/double-masters-2022-card-image-gallery)
and [separate variant gallery](https://magic.wizards.com/en/news/card-image-gallery/double-masters-2022-variant-card-image-gallery).
The registry admits only those two official pages for `2x2`; the product code
or shared media directory is not blanket evidence. Each review row records the
official rendered-card URL, digest, byte count, dimensions, printed collector
and artist, plus the exact Scryfall print/Oracle/front/illustration and artist.

The review admits 40 distinct exact illustration sources: collectors 2, 3, 18,
66, 84, 101, 169, 171, 192, 201–203, 207, 216, 221, 229, 236, 248, 254, 270,
271, 274, 275, 277, 281, 282, 287, 289, 290, 297, 336–338, 376, 377, 379 and
382–384, 387. All 40 official 265×370 PNG faces decoded and were visually
matched to the exact provider full-card render; normalized correlation was
0.846496–0.971236. The separate canonical and provider-stamped artwork bytes
match every source digest. Visual review of all 40 crops found no card frame,
rules text, watermark, title or other integrated overlay. One hundred
twenty-three further printings share the exact Oracle, front, illustration and
artist and therefore bind to the reviewed source without duplicating assets.

This candidate adds 40 reviewed sources and 123 verified identical-print links,
producing **4,926/12,158** covered printings (1,751 exact and 3,175 identical).
Held remains 3,850, missing identity/front evidence remains 60, and 3,322 remain
unreviewed; exact intact full-card evidence remains complete for all 12,158
eligible printings. The rights registry is 2,114,885 bytes and the generated
catalog is 1,525,961 bytes. Crossing the former 2 MiB registry ceiling is
intentional only because the already released bounded transport replaces it:
the 16,000-asset projection is 23,463,522 decoded/551,991 gzip bytes for rights
and 9,488,284/643,714 bytes for the catalog, inside the 24 MiB decoded and 6 MiB
encoded fail-closed limits. Monotonic prior bindings and last-good rejection
remain unchanged. No crossover or other third-party scope changes.

### Commander Legends: Battle for Baldur's Gate renditions — Dec 20, 2026 CT

Resume from the protected 4,926-printing checkpoint. Wizards publishes separate
bounded galleries for the [main set](https://magic.wizards.com/en/news/card-image-gallery/commander-legends-battle-for-baldurs-gate),
[variants](https://magic.wizards.com/en/news/card-image-gallery/commander-legends-battle-for-baldurs-gate-variants),
and the [Commander decks](https://magic.wizards.com/en/news/card-image-gallery/commander-legends-battle-for-baldurs-gate-commander-card-image-gallery).
The registry admits only those three pages for `clb`; neither the product code,
shared media directory nor the Dungeons & Dragons brand is blanket evidence.
Every admitted row records the exact official 265×370 rendered-card URL, digest,
byte count, printed collector and artist alongside the exact Scryfall print,
Oracle, front, illustration and artist.

The review admits 164 distinct exact illustration sources. All official faces
decoded and were visually compared with the exact provider full-card render;
normalized correlation is 0.824815–0.976880. Elminster #362 is the exact same
collector, face, illustration and Tyler Jacobson credit despite the lower scan
color correlation and was separately inspected. Canonical and provider-stamped
artwork bytes match each source digest. Visual review of all 164 artwork crops
found no card frame, title, rules text, watermark or unrelated overlay. Will
Kenrith #738 and Rowan Kenrith #805 remain unreviewed because their provider
artwork crops retain a visible card type line; that chrome is not cropped away
or misrepresented as clean art.

The 164 reviewed sources produce 183 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,273/12,158** (1,915 exact and 3,358
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,975 remain unreviewed. Exact intact full-card evidence remains complete for
all 12,158 eligible printings. The rights registry is 2,377,132 bytes and the
generated catalog is 1,638,118 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior bindings,
last-good cache controls and full-card editor/viewer behavior remain unchanged.
No crossover or other third-party permission scope is expanded.

### Adventures in the Forgotten Realms renditions — Dec 20, 2026 CT

Resume from the protected 5,273-printing checkpoint. Wizards publishes separate
bounded galleries for the [main set](https://magic.wizards.com/en/news/card-image-gallery/d-and-d-adventures-in-the-forgotten-realms-card-image-gallery),
[variants](https://magic.wizards.com/en/news/card-image-gallery/adventures-in-the-forgotten-realms-variants),
and the [Commander decks](https://magic.wizards.com/en/news/card-image-gallery/adventures-in-the-forgotten-realms-commander).
The registry admits only those exact pages for `afr` and `afc`; the product
codes, shared media directory and Dungeons & Dragons brand are not blanket
evidence. Every admitted row records the official 265×370 rendered-card URL,
digest, byte count, printed collector and artist alongside the exact provider
print, Oracle, front, illustration and artist.

The review admits 60 distinct exact illustration sources: 47 AFR and 13 AFC.
All official faces decoded and were visually compared with the exact provider
full-card render; normalized correlation is 0.957242–0.989249. Canonical and
provider-stamped artwork bytes match all 60 source digests. Visual review found
no card frame, title, rules text, watermark or unrelated overlay in any admitted
crop. AFR #287, #290, #292, #293, #296 and #298 remain full-card only because
their provider artwork crops retain a visible strip of the showcase dragon
frame. Those bytes are neither cropped nor transformed into a false clean-art
source.

The 60 reviewed sources produce 93 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,426/12,158** (1,975 exact and 3,451
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,822 remain unreviewed. Exact intact full-card evidence remains complete for
all 12,158 eligible printings. The rights registry is 2,474,230 bytes and the
generated catalog is 1,682,285 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior bindings,
last-good cache controls and full-card editor/viewer behavior remain unchanged.
No Dungeons & Dragons or other third-party permission scope is expanded beyond
the exact first-party publisher gallery evidence recorded for each source.

### Streets of New Capenna renditions — Dec 20, 2026 CT

Resume from the protected 5,426-printing checkpoint. Wizards publishes separate
bounded galleries for the [main set](https://magic.wizards.com/en/news/card-image-gallery/streets-of-new-capenna),
[variants](https://magic.wizards.com/en/news/card-image-gallery/streets-of-new-capenna-variants),
and the [Commander decks](https://magic.wizards.com/en/news/card-image-gallery/streets-of-new-capenna-commander).
The registry admits only those exact pages for `snc` and `ncc`; product codes or
other New Capenna releases are not blanket evidence. Every admitted row records
the official 265×370 rendered-card URL, digest, byte count, printed collector
and artist alongside the exact provider print, Oracle, front, illustration and
artist.

The review admits 27 distinct exact illustration sources: 18 SNC and 9 NCC. All
official faces decoded and were visually compared with the exact provider
full-card render; normalized correlation is 0.965064–0.983019. Canonical and
provider-stamped artwork bytes match all 27 source digests. Visual review found
no card frame, title, rules text, watermark or unrelated overlay in any admitted
crop. SNC #468 and #469 remain full-card only because the bounded publisher
galleries do not picture that distinct Richard Whitters concept-praetor
illustration. The Igor Kieryluk rendition pictured as SNC #346/#446 remains a
separate exact illustration and is admitted normally.

The 27 reviewed sources produce 45 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,498/12,158** (2,002 exact and 3,496
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,750 remain unreviewed. Exact intact full-card evidence remains complete for
all 12,158 eligible printings. The rights registry is 2,517,702 bytes and the
generated catalog is 1,702,631 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior bindings,
last-good cache controls and full-card editor/viewer behavior remain unchanged.
No unpictured release or other third-party permission scope is inferred.

### Kamigawa: Neon Dynasty renditions — Dec 20, 2026 CT

Resume from the protected 5,498-printing checkpoint. Wizards publishes separate
bounded galleries for the [main set](https://magic.wizards.com/en/news/card-image-gallery/kamigawa-neon-dynasty-card-image-gallery),
[variants](https://magic.wizards.com/en/news/card-image-gallery/kamigawa-neon-dynasty-variants),
and [Commander](https://magic.wizards.com/en/news/card-image-gallery/kamigawa-neon-dynasty-commander).
The registry admits only those exact pages for `neo` and `nec`; product codes or
other Kamigawa releases are not blanket evidence. Every admitted row records the
official rendered-card URL, digest, byte count, printed collector and artist
alongside the exact provider print, Oracle, front, illustration and artist.

The review admits 15 distinct exact illustration sources: 8 NEO and 7 NEC. All
official faces decoded and were visually compared with the exact provider
full-card render; normalized correlation is 0.841482–0.978453. Canonical and
provider-stamped artwork bytes match all 15 source digests. Visual review found
no card frame, title, rules text, watermark or unrelated overlay in any admitted
crop. Twenty-two other exact showcase/neon provider artwork crops remain
full-card only because their raw artwork crops visibly retain frame rails or
chrome. NEO #513 remains full-card only because none of the bounded galleries
pictures that distinct Richard Whitters concept-praetor illustration. No crop
was substituted with a different printing or illustration.

The 15 reviewed sources produce 9 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,522/12,158** (2,017 exact and 3,505
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,726 remain unreviewed. Exact intact full-card evidence remains complete for
all 12,158 eligible printings. The rights registry is 2,542,032 bytes and the
generated catalog is 1,711,907 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior bindings,
last-good cache controls and full-card editor/viewer behavior remain unchanged.
No unpictured release or cosmetically unsuitable artwork-only crop is inferred.

### Innistrad: Midnight Hunt renditions — Dec 20, 2026 CT

Resume from the protected 5,550-printing checkpoint. Wizards publishes separate
bounded galleries for the [main set](https://magic.wizards.com/en/news/card-image-gallery/innistrad-midnight-hunt-card-image-gallery),
[variants](https://magic.wizards.com/en/news/card-image-gallery/innistrad-midnight-hunt-variants),
and [Commander](https://magic.wizards.com/en/news/card-image-gallery/innistrad-midnight-hunt-commander).
The registry admits only those exact pages for `mid` and `mic`; product codes or
other Innistrad releases are not blanket evidence. Every admitted row records
the official rendered-card URL, digest, byte count, printed collector and artist
alongside the exact provider print, Oracle, front, illustration and artist.

The review admits 16 distinct exact illustration sources: 14 MID and 2 MIC. All
official faces decoded and were visually compared with the exact provider
full-card render; normalized full-card correlation is 0.954901–0.989786.
Canonical and provider-stamped artwork bytes match all 16 source digests. Visual
review found no card frame, title, rules text, watermark or unrelated overlay in
any admitted crop. MID #304, #309 and #311 remain exact full-card only because
their raw Equinox showcase artwork crops visibly retain colored frame rails and
corner ornament. No crop was substituted with a different printing or
illustration.

The 16 reviewed sources produce 6 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,572/12,158** (2,050 exact and 3,522
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,676 remain unreviewed. Exact intact full-card evidence remains complete for
all 12,158 eligible printings. The rights registry is 2,595,373 bytes and the
generated catalog is 1,731,871 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior bindings,
last-good cache controls and full-card editor/viewer behavior remain unchanged.
No unpictured release or cosmetically unsuitable artwork-only crop is inferred.

### Bounded 2020–2021 product and rendition expansion — Dec 20, 2026 CT

Resume from the protected 5,572-printing checkpoint. This batch audits the
bounded official galleries for [Commander 2020](https://magic.wizards.com/en/news/card-image-gallery/commander-2020-edition),
[Ikoria](https://magic.wizards.com/en/news/card-image-gallery/ikoria-lair-behemoths)
and its [variants](https://magic.wizards.com/en/news/card-image-gallery/ikoria-lair-behemoths-variants-2020-04-06),
[Zendikar Rising](https://magic.wizards.com/en/news/card-image-gallery/zendikar-rising-card-image-gallery)
and its [variants](https://magic.wizards.com/en/news/card-image-gallery/zendikar-rising-variants),
[Commander 2021](https://magic.wizards.com/en/news/card-image-gallery/commander-2021-edition-card-image-gallery),
and [Strixhaven](https://magic.wizards.com/en/news/card-image-gallery/strixhaven-school-of-mages-card-image-gallery)
plus its [variants](https://magic.wizards.com/en/news/card-image-gallery/strixhaven-school-of-mages-variants).
Each set keeps its own bounded page allowlist; a shared media directory or
nearby product code is not evidence for another printing.

The audit matched 73 distinct uncovered illustrations to 125 official face
assets. Thirty exact clean sources passed collector, printed name, artist,
Oracle, front and illustration identity: 9 C20, 7 C21, 5 IKO, 6 STX and 3 ZNR.
All 30 official faces decoded, normalized full-card correlation was
0.887969–0.982538, and the separate canonical and provider-stamped artwork
bytes matched 30/30. Batch visual review found no card frame, rules text,
watermark, title or unrelated overlay in the admitted crops.

Forty-three candidates fail closed. KHM #286 and #299–#332 retain printed
rails, ornamental corners or a bottom frame rule; IKO #375, #378–#381 and
#383–#384 retain printed crossover character-name banners. KHM #406 did not
exact-match the bounded official face. None is cropped, transformed or
replaced with a nearby rendition. The ZNC and KHC candidates also remain
unreviewed because the bounded product pages did not provide their exact
official faces; decklist proximity is not substituted for image evidence.

The 30 reviewed sources produce 57 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,659/12,158** (2,080 exact and 3,579
identical). Held remains 3,850, missing identity/front evidence remains 60,
and 2,589 remain unreviewed. Exact intact full-card evidence remains complete
for all 12,158 eligible printings. The rights registry is 2,643,865 bytes and
the generated catalog is 1,755,266 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior
bindings, last-good cache controls, selected foil and full-card editor/viewer
behavior remain unchanged. No third-party permission scope is expanded.

### Modern Horizons 3 Commander exact renditions — Dec 20, 2026 CT

Resume from the protected 5,659-printing checkpoint. Wizards publishes the
bounded [Modern Horizons 3 card gallery](https://magic.wizards.com/en/products/modern-horizons-3/card-image-gallery),
including the original Modern Horizons 3 Commander cards. The registry admits
only that exact page for `m3c`. A set code, nearby collector number, shared
media directory or another treatment is not evidence for an unpictured
printing. Each candidate must match collector, printed front name, artist,
Oracle, front and illustration identity to the frozen provider record.

The audit examined 41 eligible printings across 17 distinct illustrations for
nine Commander names. Nine exact sources passed all identity checks. Their
official 744×1039 PNG card faces decoded and matched the exact provider full
card with normalized correlation of 0.999522–0.999654. Their separate
canonical and provider-stamped 626×457 or 745×460 art renditions are
byte-identical.
Visual review found no card frame, rules text, watermark, title or other
integrated overlay in the admitted art crops.

Eight alternate illustrations fail closed: M3C #9, #11, #13, #16, #137,
#139, #141 and #142 retain the printed top frame rail in the raw provider art
crop. They are not trimmed, transformed or replaced with a base illustration.
Each remains available as its exact intact full-card fallback wherever that
display is permitted, including its selected finish.

The nine reviewed sources produce 25 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,693/12,158** (2,089 exact and 3,604
identical). Held remains 3,850, missing identity/front evidence remains 60,
and 2,555 remain unreviewed. Exact intact full-card evidence remains complete
for all 12,158 eligible printings. The rights registry is 2,658,273 bytes and
the generated catalog is 1,763,236 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior
bindings, last-good cache controls, same-interface artist/Wizards credit,
selected foil and full-card editor/viewer behavior remain unchanged. This
batch does not expand third-party or crossover permission scope.

### Innistrad: Crimson Vow renditions — Dec 20, 2026 CT

Resume from the protected 5,522-printing checkpoint. Wizards publishes separate
bounded galleries for the [main set](https://magic.wizards.com/en/news/card-image-gallery/innistrad-crimson-vow-card-image-gallery),
[variants](https://magic.wizards.com/en/news/card-image-gallery/innistrad-crimson-vow-variants),
and [Commander](https://magic.wizards.com/en/news/card-image-gallery/innistrad-crimson-vow-commander).
The registry admits only those exact pages for `vow` and `voc`; product codes or
other Innistrad releases are not blanket evidence. Every admitted row records
the official rendered-card URL, digest, byte count, printed collector and artist
alongside the exact provider print, Oracle, front, illustration and artist.

The review admits 17 distinct exact illustration sources: 13 VOW and 4 VOC. All
official faces decoded and were visually compared with the exact provider
full-card render; normalized correlation is 0.951912–0.983285. Canonical and
provider-stamped artwork bytes match all 17 source digests. Visual review found
no card frame, title, rules text, watermark or unrelated overlay in any admitted
crop. Ten other official-matched Eternal Night/Dracula provider artwork crops
remain full-card only because their raw crops retain visible gold frame rails,
corner arcs or printed title banners. VOW #341, #342 and #344 remain full-card
only because none of the bounded official faces exact-matches those distinct
showcase illustrations. No crop was substituted with a different printing.

The 17 reviewed sources produce 11 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,550/12,158** (2,034 exact and 3,516
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,698 remain unreviewed. Exact intact full-card evidence remains complete for
all 12,158 eligible printings. The rights registry is 2,569,492 bytes and the
generated catalog is 1,722,487 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior bindings,
last-good cache controls and full-card editor/viewer behavior remain unchanged.
No unpictured release or cosmetically unsuitable artwork-only crop is inferred.

### Murders at Karlov Manor Commander exact renditions — Dec 20, 2026 CT

Resume from the protected 5,859-printing checkpoint. Wizards publishes the
bounded [Murders at Karlov Manor card gallery](https://magic.wizards.com/en/products/murders-at-karlov-manor/card-image-gallery),
including a distinct `MKC` filter for the original Commander product. The
registry admits only the base gallery and that exact filter for `mkc`; the
shared `mkm` media directory, a nearby collector number or another treatment
does not establish an unpictured printing.

The audit examined 25 uncovered eligible MKC printings across 12 distinct
illustrations. Twelve exact English sources passed the published Contentful
entry, collector, printed name, artist, Oracle, front and illustration checks.
All official 744×1039 PNG faces decoded and matched the corresponding provider
full card with normalized correlation of 0.999522–0.999719. The separate
canonical and provider-stamped artwork bytes matched 12/12. Visual review found
no card frame, title, rules text, watermark or unrelated overlay in any
admitted artwork crop.

The 12 reviewed sources produce 29 further exact Oracle/front/illustration/
artist links, bringing coverage to **5,900/12,158** (2,199 exact and 3,701
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,348 remain unreviewed. Exact intact full-card evidence remains complete for
all 12,158 eligible printings. The rights registry is 2,840,264 bytes and the
generated catalog is 1,835,335 bytes, within the released 16,000-asset,
24 MiB decoded and 6 MiB encoded fail-closed envelope. Monotonic prior
bindings, last-good cache controls, artist-only display captions with
same-interface full attribution, selected finish and full-card editor/viewer
behavior remain unchanged. No third-party or crossover permission scope is
expanded.

### Remastered and original Commander renditions — Dec 20, 2026 CT

Resume from the protected 5,900-printing checkpoint. This batch audits the
bounded official galleries for [Ravnica Remastered](https://magic.wizards.com/en/products/ravnica-remastered/card-image-gallery),
[The Lost Caverns of Ixalan](https://magic.wizards.com/en/products/the-lost-caverns-of-ixalan/card-image-gallery),
[Innistrad Remastered](https://magic.wizards.com/en/products/innistrad-remastered/card-image-gallery),
[Bloomburrow](https://magic.wizards.com/en/products/bloomburrow/card-image-gallery)
and [Duskmourn: House of Horror](https://magic.wizards.com/en/products/duskmourn-house-of-horror/card-image-gallery).
Each set admits only its bounded product gallery and exact set filter. A shared
media directory, collector number, nearby treatment or decklist is not evidence
for an unpictured printing.

The audit examined 132 uncovered eligible English printings across 98 distinct
illustrations and resolved 130 exact Wizards Contentful card faces. Eighty-six
clean sources passed exact entry, collector, printed front name, provider print,
Oracle, front, illustration and artist identity: 21 RVR, 15 LCC, 13 INR, 21 BLC
and 16 DSC. All 86 official faces decoded and matched the exact provider full
card; normalized full-card correlation was 0.825577–0.999869. The lower BLC
scores are the exact raised/alternate publisher treatments, also confirmed by
their collector/name identity and direct artwork comparison. Canonical and
provider-stamped artwork bytes matched 86/86. Visual review found no card frame,
title, rules text, watermark or unrelated overlay in any admitted crop.

Twelve distinct illustrations remain exact full-card fallback. LCC #17–#20
retain prominent treatment rails/corner ornament. INR #481, #482, #485 and
#489–#491 retain printed movie-poster title or rules text. INR #14b and #157b
have no exact suffix-matched publisher face in the bounded gallery. None is
trimmed, transformed or replaced with a base illustration; embedded notices and
the selected finish remain intact wherever the full card is displayed.

The 86 reviewed sources produce 105 further exact Oracle/front/illustration/
artist links, bringing coverage to **6,091/12,158** (2,285 exact and 3,806
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,157 remain unreviewed. Exact intact full-card evidence remains complete for all
12,158 eligible printings. The pretty registry is 2,986,876 bytes (2,513,521
compact) and the generated catalog is 1,895,092 bytes, within the released
16,000-asset, 24 MiB decoded and 6 MiB encoded fail-closed envelope. This is the
measured bounded replacement for the superseded 2 MiB ceiling; monotonic prior
bindings, exact digest pins, sequential reads and last-good cache controls remain
unchanged. Artist-only cover captions retain same-interface full attribution;
selected foil and full-card editor/viewer behavior remain unchanged. No
third-party or crossover permission scope is expanded.

### Kaldheim and Foundations Jumpstart exact renditions — Dec 20, 2026 CT

This continuation is staged on the exact protected #740 merge, not an independently
verified production release. The bounded [Kaldheim base gallery](https://magic.wizards.com/en/news/card-image-gallery/kaldheim-card-image-gallery),
[Kaldheim variant gallery](https://magic.wizards.com/en/news/card-image-gallery/kaldheim-variants),
and [Foundations Jumpstart filter](https://magic.wizards.com/en/products/foundations/card-image-gallery?cigset=J25)
provide the exact first-party card-face evidence, not blanket coverage of other
sets, promos or treatments.

The Kaldheim audit examined 37 uncovered English printings and 36 illustrations.
Thirty distinct full-card candidates met the conservative byte and normalized
visual-match checks. Thirty raw crops retain printed framing, including a thin bottom rail on KHM #286
(Valki, God of Lies) caught by the established 2020–2021 fallback regression
and full-resolution edge inspection. Six other distinct illustrations lack a
sufficiently exact card-face match. No Kaldheim art-only source is added.
All of these remain exact intact full-card fallbacks without altered crops.

All 25 uncovered English Foundations Jumpstart sources matched unique official
Contentful entries and exact collectors/names, with 0.999566–0.999826 normalized
full-card correlations. Separate canonical and provider-stamped art bytes match
all 25 admitted sources, and direct visual inspection confirms no printed
frame, title, rules text, watermark or unrelated overlay in any admitted crop.
The two Brothers Yamazaki illustrations remain distinct, and J25 #57 Adeline
uses Susumu Kuroi's exact illustration rather than a different Adeline print.

The full 120,309-provider-row compiler retains all preceding artwork bindings,
adds 25 exact sources and one identical rendition, and reaches **6,117/12,158**
(2,310 exact, 3,807 identical). Held 3,850, missing 60, unreviewed 2,131; exact
intact full-card evidence remains 12,158/12,158. No rights expansion, synthetic
artwork, crop alteration, source substitution or user-data changes. Candidate
registry/catalog and pin integrity require normal protected acceptance and
both-origin, ordinary-launch live verification in sequence after #740.

### First-party product and Commander follow-up — Dec 20, 2026 CT

Resume from the protected 6,117-printing KHM/J25 checkpoint. This independent
batch audits the bounded official galleries for
[Outlaws of Thunder Junction](https://magic.wizards.com/en/products/outlaws-of-thunder-junction/card-image-gallery),
[Wilds of Eldraine](https://magic.wizards.com/en/products/wilds-of-eldraine/card-image-gallery),
[Aetherdrift](https://magic.wizards.com/en/products/aetherdrift/card-image-gallery),
[The Lost Caverns of Ixalan](https://magic.wizards.com/en/products/the-lost-caverns-of-ixalan/card-image-gallery),
[Bloomburrow](https://magic.wizards.com/en/products/bloomburrow/card-image-gallery),
[Duskmourn: House of Horror](https://magic.wizards.com/en/products/duskmourn-house-of-horror/card-image-gallery),
[Modern Horizons 3](https://magic.wizards.com/en/products/modern-horizons-3/card-image-gallery)
and [Edge of Eternities](https://magic.wizards.com/en/products/edge-of-eternities/card-image-gallery).
The accepted lanes are OTC, WOC, DRC, DFT, LCI, BLB, DSK, MH3, EOE and EOC.
Each set admits only its bounded product gallery and exact set filter; a shared
media directory, product association, collector number or nearby treatment does
not establish an unpictured printing.

The audit examined 110 still-uncovered eligible English printings across 79
distinct illustrations. It resolved 82 exact Wizards Contentful faces and
admitted 62 distinct clean sources after exact entry, collector, printed front
name, provider print, Oracle, front, illustration and artist checks: 9 OTC,
7 WOC, 5 DRC, 3 DFT, 4 LCI, 6 BLB, 6 DSK, 7 MH3, 9 EOE and 6 EOC. Every official
744×1039 face decoded and matched the exact provider full card; normalized
full-card correlation was 0.996897–0.999818. Canonical and provider-stamped
artwork bytes matched 62/62. Direct review found no card title, rules text,
watermark, copyright overlay or unrelated image in any admitted crop.

Twenty-eight ONC, BRC and DMC printings across 17 distinct illustrations have no
collector/name-exact face in the bounded official product records. They remain
exact full-card fallback. No parent-set image, repeated character, base treatment
or nearby collector number is substituted for those printings.

The 62 reviewed sources produce 47 further exact Oracle/front/illustration/
artist links, bringing coverage to **6,226/12,158** (2,372 exact and 3,854
identical). Held remains 3,850, missing identity/front evidence remains 60, and
2,022 remain unreviewed. Exact intact full-card evidence remains complete for all
12,158 eligible printings. The pretty registry is 3,136,657 bytes (2,639,689
compact; 489,914 gzip) and the generated catalog is 1,948,601 bytes (743,756
gzip), within the released 16,000-asset, 24 MiB decoded and 6 MiB encoded
fail-closed envelope. The measured envelope, sequential digest verification,
monotonic bindings and last-good cache controls remain the bounded scaling
solution after the superseded 2 MiB registry ceiling. Artist-only cover captions
retain same-interface full attribution; selected foil and intact full-card
editor/viewer behavior remain unchanged. No third-party or crossover permission
scope is expanded.

### Reconciliation, exact printed-frame correction, and archival sources — Dec 20, 2026 CT

Main #745 was merged concurrently with #746. The subsequent native-edge review
identified actual printed framing/title rails in 42 exact source renditions
(44 bindings), not discrepancies in the provider/publisher identity. The
established clean-art standard excludes ornamental printed rails as well as
titles and rules text. Retire those precise descriptors to the unchanged
full-card fallback. The rights registry records the complete exact descriptors,
source print IDs and printed-frame reason in `visualRejectedAssets`. The
publisher can remove only a byte-identical prior descriptor listed there;
it rejects mismatched corrections and any reassignment of those old bindings.
Every other prior asset and binding is unchanged. The new shell pins the
corrected registry/catalog; the old retained catalog cannot reintroduce a
descriptor omitted from the new registry. No crop manipulation, rights
expansion or generic monotonicity waiver.

Reconcile #746's 65 reviewed sources: two already have exact same-illustration
bindings from #745 (C16/195 Edric via OTC/221 and MH2/416 Titania via EOC/111).
Retain those existing sources and add 63 previously absent legacy sources.
Seven framed/uncertain and eleven unmatched legacy identities remain fallback
except CMR Prossh, now positively matched via A25/214's exact clean rendition.

Additional bounded official galleries: Double Masters (2XM), Masters 25 (A25),
Iconic Masters (IMA), Phyrexia: All Will Be One Commander (ONC), and Time Spiral
Remastered (TSR), plus the examined Dominaria Remastered gallery and its
variants. Reviewed 85 uncovered English printings representing 65 distinct
identities. Fifty-eight matched official and provider faces; 44 admitted after
direct collector, artist, canonical/stamped byte and all four crop-edge checks.
All twelve DMR and two TSR bonus-sheet framed/uncertain crops stay fallback;
seven other identities lacked sufficiently exact evidence. No substitutions.

The reconciled 120,309-record compilation adds 107 new reviewed sources and
300 bindings relative to #745, corrects 42 frame-containing sources/44
bindings, and preserves the 18 clean recovered first-party sources and two
overlapping previously established identities. **6,482/12,158** approved
(2,437 exact, 4,045 identical); 3,850 held, 60 missing, 1,766 unreviewed.
Exact full-card evidence remains complete for all 12,158. The new candidate
requires protected gate and ordinary-client adoption; mirror #195 tracks
branded navigation-only HTML mutation; subsequent explicit precache-header
verification on both origins matched all checked pins. Older-client retention
remains separately observable and has not been attributed to the navigation
mutation.

### Double Feature exact monochrome follow-up — Dec 20, 2026 CT

The bounded [official Double Feature gallery](https://magic.wizards.com/en/news/card-image-gallery/innistrad-double-feature)
contains all 34 outstanding eligible English faces. Compare exact printed
collector and artist, original provider card treatment, unchanged canonical
and stamped artwork bytes, monochrome composition and all four native crop
edges. Admit 33 exact clean sources, retaining the original grayscale
illustration and not substituting a color rendition. DBL/246 Tovolar remains
an intact selected-full-card fallback: its normalized full-card comparison
(0.899585) misses the established 0.90 threshold. No threshold change.

Combined with the preceding reconciled package: **6,515/12,158** (2,470
exact and 4,045 identical), 3,850 held, 60 missing and 1,733 unreviewed.
The complete 120,309-record compilation preserves every preceding package
binding and descriptor and retains exact intact full-card front evidence for
all 12,158 eligible printings.

### Shell version compatibility boundary

The client and worker accept release identifiers at most 2,050 characters.
Protected #749's concatenated version is 2,016 characters; appending the
previously planned artwork marker would reach 2,050 exactly and further
routine releases would exceed the supported handoff/cache recognition
protocol. Preserve the existing limit, content-integrity pins and safe
adoption rules. Start a compact release identifier unique to the reconciled
source/registry/catalog and main shell, keep recent meaningful markers, and
fail shell generation/checks before any future oversized or malformed
identifier is emitted. This prevents a separate imminent compatibility
regression; it is not an asserted explanation for the already observed
older-worker persistence before that limit was reached.

### Reality Fracture / Secrets of Strixhaven exact-product follow-up — Dec 20, 2026 CT

Begin from protected #746 merge `242e39b3a383bf4c3e9a52dca11e036ac5368d3c`
with 6,515 approved bindings and production verification 50680386398
PASS. Both hosted origins returned the exact pinned registry, catalog,
worker and shell under explicit precache headers. The retained ordinary
branded browser still reports the older active worker after normal reload;
this is separately tracked in mirror #195, not claimed solved by the compact
release identity. No forced cache/storage clearing or integrity weakening.

Inspect 65 outstanding English eligible modern printings (51 distinct
illustrations) in Reality Fracture (FRA/FRC), Secrets of Strixhaven (SOS/SOC)
and Mystery Booster 2 (MB2). Exact official Contentful gallery entries
matched 53 faces, none for MB2. Compare exact collector, printed name and
artist, full-card treatment, canonical versus stamped provider bytes and
all four crop edges. Twenty distinct identities fail canonical-stamped or
exact-match gates; 22 further source crops visibly contain printed rails,
rounded frames, or uncertain edges. Do not approve those sources.
Nine clean exact sources survive: FRA/221, /241, /403, /408, /411, /419;
FRC/4; SOC/7 and /333. Quintorius's planeswalker crop is a different crop
geometry from the printed card, with exact full-card match and visually
confirmed clean identical illustration. Six additional English printings
match the exact oracle, front illustration and artist. Preserve original
artwork bytes, source and copyright; no crossover rights expansion.

Full 120,309-record compiler preserves all 6,515 protected bindings
and asset descriptors, adds 15 bindings, and retains exact intact-card front
evidence for all 12,158. Candidate 6,530 (2,479 exact + 4,051 identical),
3,850 held, 60 missing and 1,718 unreviewed.

### Exact treatment correction — first-place foil, December 20

The 6,530 candidate above exposed a distinct-printing defect in the prior
catalog: the provider reports the same illustration identity and artist for
ordinary DFT and gold first-place foil, even though the art pixels differ.
Inspect all 30 previously approved first-place foil bindings side by side:
the exact selected canonical and timestamped renditions agree byte-for-byte
(30/30); the ordinary comparison rendition matches its pinned reviewed
source digest (30/30). All selected artwork has visibly changed gold color
treatment, including the six more subtle showcase variants (mean absolute
RGB channel difference 10.124–72.861 at matching dimensions). The prior
ordinary-color source is not the exact selected printing's art treatment.

Retire exactly those 30 aliases, not their 30 valid source assets or any
unrelated aliases. The new pinned visualRejectedBindings entries record
selected UUID, collector, exact rendition and SHA-256, former source UUID,
asset identity and source SHA-256. The compiler requires the exact tagged
printing, artist, source identity and matching previous binding before
allowing a specific removal. Unreviewed first-place foil cannot inherit
ordinary-source art based solely on shared illustration ID; do not change
other promo types or grant new rights. The runtime rejects any stale
publisher/persistent catalog that restores a corrected binding and keeps
the selected intact-card fallback on every cover and full-card viewer.
The current one-art-per-illustration registry cannot represent both distinct
treatments as artwork-only without a separately reviewed model extension;
do not falsely count the gold variants as covered.

Review all 14 outstanding eligible Special Guests printings against exact
official gallery image records; 13 illustration groups show native printed
rails/rounded frames in at least one rendition. SPG/93 (ordinary) and
SPG/103 (gold) share the provider illustration identity but visibly differ;
neither is admitted. Retain their exact intact fronts; no permission or
eligibility expansion.

Full 120,309-record compile: nine sources and 15 bindings added, 30 proven
incorrect aliases retired, exact distinct-printing source assets otherwise
unchanged. Candidate 6,500/12,158 (2,479 exact, 4,021 identical), 3,850 held,
60 missing, 1,748 unreviewed. Every eligible printing retains exact intact
front evidence. The numerical decrease from 6,515 is a correctness fix,
not reduced eligibility or a new rights hold. Preserve protected main
6353b1f (including #753 installed index adoption and #750 shared controls),
then apply the usual immutable authority and exact release gate.

### Exact-only gold treatment source extension — candidate

The preceding correction intentionally removed false aliases before admitting
any replacement. The existing 30 ordinary sources and all other mappings
remain intact. Independently obtain the exact official Aetherdrift DFT and
Special Guests card gallery records for the 32 remaining first-place-foil
eligible printings. Match collector, name, official artist, Contentful
record and official card image; compare complete card and actual art bytes.
31/32 pass exact official identity, canonical/stamped equality and complete
card NCC (minimum 0.994806). Inspect all four crop edges: the 30 DFT gold
sources and SPG/103 contain clean art. DFT/525 remains unreviewed over the
provider's Deathburger versus publisher's DeathBurger credit variance; the
exact official artist-matching gate is not weakened. SPG/93 remains intact
fallback and cannot inherit SPG/103's gold treatment.

A treatment-specific reviewed source uses the existing oracle, front face
and illustration identity plus `:print:<exact-print UUID>` in its asset
key. The prior descriptor schema and every unaffected key stay intact.
Only a documented first-party exact publisher review can use the explicit
firstplacefoil marker; the compiler requires the same exact tag and reviewed
identity on the provider record. No alias may bind to that exact-print key,
even if illustration and artist match. The 30 recorded corrections permit
only the reviewed replacement with the exact selected URL and SHA-256,
while still refusing the former ordinary alias. The runtime validates
those same corrections and source-only keys; stale publisher data and
arbitrary new aliases fail closed. Exact evidence and test assertions
retain the original art and selected printing for all cover surfaces;
ordinary printings and Deck Editor/Viewer full cards unchanged.

Full 120,309-row candidate compiler reconciles both the earlier 6,515
catalog and the corrected 6,500 catalog with no new removals or changed
existing assets/bindings. Added 31 exact sources; 6,531/12,158 art-only
bindings (2,510 exact + 4,021 identical), 3,850 held, 60 missing,
1,717 unreviewed. All 12,158 intact card fronts retain exact evidence.
Combined into #755 after the corrected-only gate passed its tests but
main advanced. Preserve the exact current #754 changes and require the
existing freshly pinned protected release checks before publication.

### DFT 399 printed-frame follow-up — December 20

Independent QA after #746 found that DFT 399 (Mu Yanling, Wind Rider;
Aetherdrift showcase) was still admitted as a clean artwork crop. The
unchanged provider rendition `sha256`
`4799a06dbaa5c8a66cc2b1ec137173ebe9e362c1cedfd7b13cafd061d572aa63`
includes the printed showcase frame on the left edge, so it is not
artwork-only. DFT/399 and the identical DFT/409 binding used that crop.
The same printed-frame correction used for the other 42 sources retires
this descriptor to `visualRejectedAssets` and returns both printings to
the exact full-card fallback. Ordinary DFT/52 and gold DFT/437 Mu Yanling
sources stay bound. No recrop, rights expansion or other reviewed source
changes. Coverage moves from 6,531/12,158 (2,510 exact, 4,021 identical)
to 6,529/12,158 (2,509 exact, 4,020 identical); held 3,850, missing 60,
unreviewed 1,719. A permanent regression keeps every visually rejected
framed crop out of the clean reviewed assets and catalog.

### Installed artwork cache headroom

Normal-origin verification after the compact shell release still retained the
older active worker even though both origins served all 142 candidate assets
and every 121 integrity-pinned response matched. The active shell snapshot is
13,547,222 decoded bytes. The long-tail card-art cache could independently grow
to 900 responses, while the protected launch working set already keeps the 36
most useful images. That combination can consume the storage headroom needed to
create the next complete shell atomically, especially on constrained installed
clients.

Bound the evictable long tail to 480 card-art responses and 96 lazy local-art
responses. Before opening a candidate shell cache, trim only the oldest excess
entries from those two evictable caches. Where the browser exposes a storage
estimate, continue in 32-entry batches until at least 20 MiB remains free for
the measured 13.55 MiB candidate plus Cache Storage overhead and catalog growth.
Never touch the 36-entry launch set,
the active shell, its exact rollback shell, saved decks, selected printings or
verified artwork metadata. Candidate installation remains atomic and fails
closed if storage is still unavailable. This reserves measured installation
headroom without weakening integrity, last-good rollback or offline launch.

### Exact first-party Gatherer archive batch — Dec 20, 2026 CT

Continue from the protected 6,531-printing release. For original Magic cards
whose historical product pages predate a usable bounded image gallery, the
publisher's current Gatherer record provides a first-party exact-card record,
not blanket set permission. The compiler permits only the explicitly bounded
original sets listed in its archival table. Every reviewed source must match
the exact Gatherer set code/name, canonical card name, English collector (or
the documented `0` value on legacy unnumbered records), artist, numeric
Multiverse ID and 64-character image resource ID. The corresponding official
Gatherer card image must decode, match the selected full-card provider record,
and retain exact byte, dimensions and normalized visual-correlation evidence.
The separate canonical and timestamped provider art rendition bytes must be
identical. A title match, nearby collector, different Multiverse ID, normalized
artist string, guessed resource URL or provider image alone fails closed.

The reviewed batch contains 98 clean, unchanged sources across Tenth Edition
(7), Betrayers of Kamigawa (23), Champions of Kamigawa (35), Invasion (13),
and Saviors of Kamigawa (20).
All native crop edges were inspected; embedded signatures remain untouched and
no frame, title rail, rules text, watermark or replacement artwork was
introduced. Those sources create 98 exact and 85 verified identical-
illustration bindings; after preserving the DFT 399/409 printed-frame rejection,
the candidate has **6,712/12,158** covered printings (2,607 exact and 4,105
identical). Held remains 3,850, missing identity/front evidence remains 60, and
1,536 remain unreviewed. Exact intact full-card evidence remains 12,158/12,158.
Registry size is 3,551,473 bytes and generated catalog size is 2,110,295 bytes;
the released 16,000-asset, 24 MiB decoded and 6 MiB encoded
envelope—not the obsolete 2 MiB file threshold—remains the controlling bound.

Decorative surfaces show the exact artist-only caption. Same-interface full
attribution retains source, artist, Wizards copyright and rights basis. Full
card Editor, Decklist and Viewer images, including selected foil, remain exact
and unmodified. This batch does not include Secret Lair, crossover, promo or
uncertain third-party art and does not broaden ticket #5485211.

### Original-Magic residual Gatherer audit — Dec 20, 2026 CT

The next bounded lane audits 180 exact original-Magic sources across Legends,
Ice Age, Chronicles, Homelands, Alliances, Mirage, Weatherlight, Tempest,
Portal Three Kingdoms, Prophecy, Planeshift, Odyssey, Torment, Ravnica and Time
Spiral. 178 sources have positive exact publisher identity and visual evidence.
Twenty Chronicles records are verified reprints of the same illustration IDs
as their Legends originals; the original Legends source remains the canonical
review row and the exact Chronicles printings bind through the verified
identical-illustration path. Reconciliation preserves #771's already-live
canonical choice for two overlapping illustrations, so 156 new source rows add
216 net bindings beyond #771. Combined coverage is **7,013/12,158** (2,782
exact + 4,231 identical), with 3,850 held, 60 missing and 1,235 unreviewed.

The `107★` Ertai, the Corrupted and `74★` Tahngarth, Talruum Hero records are
not admitted: their current official Gatherer `107b` / `74b` resources render
different artwork from the exact provider star printings. Both retain exact
intact full-card fallback. No nearby regular art is substituted. All admitted
native art edges were reviewed without removing signatures or notices. The
evidence digest is `7242ab55caf36f071289b5e955c83fe6de42de0c05bca480a98d83c7023f4e58`;
registry/catalog decoded sizes are 3,824,980 / 2,221,684 bytes, within the
existing bounded runtime envelope. Further reconciliation with protected #775
and #777 preserves their independent canonical choices and adds 123 new exact
sources and 176 net bindings, reaching **7,323/12,158** (2,950 exact, 4,373
identical, 3,850 held, 60 missing, 925 unreviewed). The combined manifest is
byte-identical to the 120,309-row compiler replay; exact full-card front
evidence remains 12,158/12,158. Immutable data authority
`6de18ad1a11b63948d28fdeadbf97a51dec76550`, registry 3,450,614 bytes
SHA-256 `21dda841591f6756c63586c5acb64d4ecf07f1722079eeff896301b40ee9bbf2`,
catalog 2,331,069 bytes SHA-256
`3873f8be6687238e226016e1ccdc95cd5d0c1d7f6209e00364709e5c6d71c0ce`.
Final #780 reconciliation preserves the actual 7,160-binding main snapshot
and adds 176 bindings / 123 sources. Total **7,336/12,158**, 2,963 exact,
4,373 identical, 912 unreviewed, 3,850 held, 60 missing. The compiled catalog
and registry are 2,338,186 and 3,469,937 bytes, SHA-256 respectively
`04fcfe5a4dde42b56c2e4a3ff69f81bc4115cdfafb1c629fad08d19958e0b49c` and
`2af1e535e8171c36fd68defbd618d28054c4e2c8df4808fab0a7ef8d59a33612` at
`91d46f72e398a9ca5ee2d4fc4ce80544c40b5602`. This remains original Magic only
and does not change any external rights hold or ticket #5485211.

### Additional exact original-Magic Gatherer evidence (Dec 20, 2026)

From 180 examined source candidates, 98 matched exact publisher and provider
image evidence; native-size inspection accepted 33 clean sources and rejected
65 printed-frame renditions. The original-Magic scope table admits only
verified CMA, DMR, MH2, RAV, and TSP rows. Ten framed printings bind to a
different, independently reviewed, exact Oracle/illustration/artist-matched
source; rejected bytes are never delivered as artwork. No crop manipulation,
inferred artwork, or blanket Gatherer permission is introduced. The pinned
full-roster replay (120,309 provider records) adds 85 bindings without changing
any prior approved binding or descriptor. Candidate coverage: 6,797/12,158
(2,640 exact and 4,157 identical), 3,850 held, 60 missing identity/front
prerequisites, 1,451 unreviewed. Exact intact full-card evidence: 12,158/12,158.
All existing explicit visual exclusions are preserved. This is a bounded
review, not final catalog acceptance. Further source review and retained client
acceptance remain required.

### Named Commander Collection: Black exact fronts

Two individually reviewed original Magic edition sources (no broad CC2 whitelist):
- CC2/1 Liliana, Heretical Healer — Bastien L. Deharme; exact front only, official `nfw7wbfy.png` card, NCC 0.970157.
- CC2/2 Ghoulcaller Gisa — Aaron J. Riley; official `jwuefu7we.png` card, NCC 0.974384.

Both are documented in the [official named product and contents announcement](https://magic.wizards.com/en/news/announcements/commander-collection-black-packaging-and-contents-2021-08-24), exact article SHA-256 `8639520fdd364bbd3dfeece4c648524974c708bbd08d890f812782a1efd6408b`. Official collector and artist footers, unchanged exact provider canonical/stamped bytes, and clean full-size standalone artwork verified independently. The compiler pins each tuple; no other edition or newly permitted rights inferred. Catalog candidate 7,338/12,158 (2,965 exact / 4,373 identical), 3,850 held, 60 missing, 910 unreviewed. Registry SHA-256 `665f94cef899a2c7b0453653cf4b511d9dfd7bb86e7fbf8e03e5bfea367953fa`, catalog `e013dc059522bf88da651bf9b7472eda91f2caf33731c4cbd8916d40a3159ef6`, exact authority `0b10dfe58ca441b88d4604242a9b50ca8afa15e3`. All 12,158 exact intact full-card fronts remain available; no fallback substitution.

### Temporary exact provider fallback — Dec 21

At the owner's request, the catalog now carries a separate
`providerFallbacks` map for eligible, still-unreviewed exact printing fronts in
existing documented first-party Magic product batches. This is not the reviewed
registry, does not expand its rights evidence, and does not assert individual
visual approval. No new product authorization or crossover clearance has been
inferred. Explicit holds, provider crossover signals, rejected visual assets
and bindings, special first-place foil treatments, unclear or absent printing
evidence, promos, non-English and non-high-resolution records are excluded.
Artist credit, exact provider source, canonical identity, intact full-card
failure path and existing legal attribution remain. This scoped temporary
fallback supersedes the earlier blanket unreviewed-rendition prohibition only
for these qualifying records. Reviewed assets take precedence; no substitutions.
