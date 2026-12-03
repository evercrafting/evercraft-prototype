# Recommendation benchmark and combo guard

Benchmarked main `94e7682`, the starting draft `10a579b`, and the candidate with [predeclared expectations](RECOMMENDATION-EXPECTATIONS.md). Fixture SHA-256 is `73d2cf2160a6aa8559c6ae502ef9f79879bf5c50cb521ddb4aa984e7f285b5bf`. The local owner's fixture pack contains three saved decks and eight published precons. The saved lists stay out of this draft. Run `node tests/upgrade-role-evidence.cjs /path/to/analysis-decks.json.gz --rankings` for the current ranking and `node tests/analysis-snapshot.bench.cjs /path/to/main /path/to/analysis-decks.json.gz` for engine parity and timing.

The source-text review corrected two assumptions in the frozen expectations. Belladonna Took draws on the second resolution of its token-entry trigger in a turn. Cloud's Limit Break is tiered removal for tapped creatures. Its text has no Equipment or Vehicle requirement. In Cloud's list, that removal can remove tapped attackers or answer several opponents' threats while leaving Cloud's dedicated Equipment slots intact.

| Deck | Main to starting draft | Candidate changes against starting draft |
| --- | --- | --- |
| Gandalf | Galadriel's Dismissal → Fateful Absence became Galadriel's Dismissal → Bennie Bracks, Zoologist. Neither incoming card covers kicked mass phasing. | Keeps Dismissal. Keeps Belladonna Took over Archivist of Oghma because generic draw does not replace the token-entry life and draw engine. |
| Kaalia | Windcrag Siege → Idol of Oblivion was featured on both. | Keeps access to doubled attack triggers. Skullclamp remains eligible for the 1/1 tokens Ancient Gold Dragon can make. |
| Gisa | Pact of the Serpent → Cemetery Reaper and Sting → Warren Soultrader appeared on both. | Keeps creature-type draw and repeated untaps for Gisa. A Zombie lord and a new outlet can still appear as fits on their own merits. |
| Heavenly Inferno | Featured list unchanged. | Featured list unchanged. |
| Sworn to Darkness | Featured list unchanged. | Featured list unchanged. |
| Limit Break | Cloud's Limit Break → Caretaker's Talent on both. | Keeps scalable tapped-creature removal. Cloud's Equipment fits remain available independently. |
| Explorers of the Deep | Featured list unchanged. | Featured list unchanged. |
| Veloci-Ramp-Tor | Savage Stomp → Staff of the Storyteller on both. | Keeps discounted interaction that also grows a Dinosaur. |
| Virtue and Valor | Tanglespan Lookout → Idol of Oblivion on both. | Keeps draw tied to Aura entries. |
| Divine Convocation | Fallowsage → Idol of Oblivion on both. | Keeps draw from tapping Fallowsage, including for convoke. |
| Eternal Might | Featured list unchanged. | Featured list unchanged. |

Nine mismatched cuts removed. No substitutes filled those slots in the local replay. The catalog and role-evidence inputs decide how many recommendations qualify. Explanations still disclose tradeoffs for the swaps that remain. The benchmark does not validate every remaining suggestion. For example, Cait Sith's impulse access and combat power trade against Fateful Absence's instant interaction, and Selfless Spirit covers only some of Galadriel's Dismissal's protection uses in Kaalia.

The score and bracket engine is byte-identical to the starting #41 draft. All eleven automatic scores and bracket results match exactly. This is a regression check. Independent play-intent and power judgments are open.

## Reviewed combo sample

Reused the eight Commander Spellbook variants reviewed on prototype checkpoint `b0cc6d5`. See [the shipped snapshot](../combo-snapshot.js) for variant URLs, required pieces, Oracle IDs, counts, starting zones, commander requirements, game-state prerequisites, results, and SHA-256 of each upstream payload. Rebuild with `python scripts/refresh-combo-snapshot.py --date 2026-12-02 --source-dir /path/to/captured-responses`. Omit `--source-dir` to fetch the same variant IDs from the current API and review any differences before updating. The captured Dec. 2 responses regenerated the shipped snapshot byte-for-byte.

Deck matching uses main-list quantities and commander identity. Exact name is a fallback only when Oracle ID is unavailable. A saved list reveals no actual gameplay zones or conditions. When the matcher receives explicit zones, it rejects incompatible entries. Analysis links listed setups with their prerequisites and labels coverage partial. The previous Gravecrawler risk rule still catches some setups outside the snapshot and is described as a risk.

Top Five and Best Synergies suppress newly introduced covered setups by default. Preview and Apply use the same guard on the entire batch. Existing matches remain visible and do not block unrelated swaps. The explicit opt-out leaves the warning visible and preserves protected cards and legality. No assessment implies that a deck is infinite-free.

## Verification and remaining gates

- Local Chromium at 390 × 844 measured 166–329 ms on the first analyzed page and 59–80 ms on immediate repeats for the three owner decks. The eleven-deck engine replay measured 34–68 ms cold and 11–27 ms warm for this candidate (median per list across three runs). Browser timings include the local UI and are not iPhone measurements.
- Local Chromium at 390 px exercised all five outputs, unchanged repeat runs, an edit during a held analysis request, failed load, partial Oracle responses, Budget, Focus and featured cut uniqueness.
- Automated cases exercise an existing match, a single new swap, a two-swap introduction, partial matches, identity mismatch, sideboard exclusion, commander requirements, explicit incorrect zones, and explicit opt-out. The tradeoff tests enforce the focused cuts and verify the same combo guard on both recommendation surfaces.
- GitHub Pages is the public prototype. The existing Evercraft app staging Worker serves a separate repo. The connected Header Review project exposes no existing private preview for this draft. Local Chromium proof is available with the draft evidence. Physical iPhone timing and independent reviewer sign-off remain open.
