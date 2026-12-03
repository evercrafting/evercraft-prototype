# Batch 2 Analysis audit

Baseline is prototype main `cca87d2`. This checkpoint changes no Score weights, Bracket rules, engine bundle or rank data.

## Score and Bracket

The six score parts max out at 30 Plan, 18 Card flow, 16 Mana, 14 Interaction, 12 Timing, and 10 Redundancy. The engine subtracts up to six points for tensions. Plan uses inferred or explicitly confirmed intent. Mana incorporates effective lands, ramp, and color sources. Timing uses curve and plan-specific tempo signals. Redundancy counts plan pieces. It does not measure recovery from a wipe or commander removal.

Bracket is a construction floor computed independently from Score. The prototype considers listed Game Changers, mass land denial, and extra-turn signals. Counting two extra-turn cards is a chaining heuristic. Deck lists do not establish when a line will happen or the intended table. The bracket output leaves combo coverage partial and cannot identify cEDH intent. A one-card list edit can legitimately cross a bracket threshold without a comparable Score movement.

| Fixture | Score | Floor | Plan | Flow | Mana | Interaction | Timing | Redundancy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Gandalf | 85.9 | 4 | 25.7 | 18 | 13.3 | 14 | 10.8 | 10 |
| Kaalia | 75.3 | 4 | 23.6 | 8.7 | 14.1 | 12.8 | 6.1 | 10 |
| Gisa | 81.3 | 3 | 28.9 | 14.9 | 15.8 | 8.7 | 5 | 10 |
| HeavenlyInferno_CMD | 57.7 | 2 | 16.6 | 4.1 | 10.6 | 14 | 3.9 | 8.5 |
| SwornToDarkness_C14 | 35.6 | 1 | 6.2 | 8.6 | 14.6 | 3.2 | 0.5 | 4.6 |
| LimitBreakFinalFantasyVii_FIC | 46.2 | 1 | 5 | 11.9 | 14.3 | 9.7 | 1.7 | 5.7 |
| ExplorersOfTheDeep_LCC | 51.9 | 1 | 9.7 | 15 | 13.8 | 7.1 | 1.6 | 4.6 |
| VelociRampTor_LCC | 43.3 | 1 | 4.2 | 10.2 | 14.7 | 9.4 | 0.2 | 4.6 |
| VirtueAndValor_WOC | 45.9 | 1 | 6.7 | 12.9 | 15.5 | 6.4 | 1.4 | 5 |
| DivineConvocation_MOC | 59.6 | 1 | 13.9 | 15.5 | 11.3 | 10.6 | 0.8 | 9.5 |
| EternalMight_DRC | 64 | 1 | 15.6 | 15.8 | 13.9 | 9.6 | 1.1 | 10 |

These are forward reproducibility checks on frozen lists and the bundled Game Changer catalog. They do not establish a power ranking for any current owner list. All eleven retained the full output when edition, collector number, finish, art and price metadata changed. A browser replay also kept the saved analysis current through a printing-only edit and confirmed that all five outputs depended on the same saved run.

The held-out cases are controlled one-card replacements in a 100-card synthetic list with identical commander, land count, and curve. The four role checks increased the expected inputs without changing Bracket. A rules-equivalent neutral replacement kept both results unchanged.

| Replacement introduced | Score before → after | Relevant input before → after |
| --- | --- | --- |
| Ramp | 7.8 → 8.8 | Mana 6.0 → 7.0 |
| Draw | 7.8 → 9.7 | Card flow 0.0 → 1.1 |
| Instant removal | 7.8 → 10.8 | Interaction 0.0 → 2.1 |
| Instant protection | 7.8 → 9.2 | Interaction 0.0 → 1.4 |
| Alternate win | 7.8 → 7.8 | Plan 0.0 → 0.0 |

The alternate-win case exposes a gap in an undetected plan. The already-capped owner Redundancy scores and the Politics label on Virtue and Valor also need calibration. Those are review findings. The synthetic alternate win is not a proposed weight or a model of a real deck. No evidence supported additional analysis time or tuning these weights.

## Rules and recommendations

- Corrected the offline Game Changer badges. Ancient Tomb was missing until the catalog or analysis engine loaded. The bundled list follows the [October 21, 2025 list](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-october-21-2025) and the [February 9, 2026 additions](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-february-9-2026). A successful live catalog takes precedence. The audit checks Ancient Tomb, Grand Arbiter Augustin IV, Farewell, Biorhythm and two exclusions. The local fallback now shows its dated basis in Analysis.
- Added the printed power and toughness check for legendary Vehicles to match legendary Spacecraft and the [Edge of Eternities Commander rules update](https://magic.wizards.com/en/news/feature/edge-of-eternities-release-notes). Added regressions for distinct named partner groups, duplicate editions, unbounded copies, modal versus transformed land faces and the Gisa Zombie token.
- Older saved recommendations now check the same card identity, color legality, protected cuts, known bracket impact and plan roles before they are shown. Current recommendations keep the existing Budget, Focus, legality and protection tests. The eleven-deck before/after replay matched all current Score, Bracket, and engine recommendations. Deck-specific recommendation evidence was exercised on Gandalf, Kaalia, Gisa and Limit Break.
- The [Dec. 2 combo snapshot](../combo-snapshot.js) checks eight listed variants with known Oracle identities, counts and commander requirements. These are Heliod/Ballista, Mikaeus/Triskelion, Sanguine Bond/Exquisite Blood, Warren Soultrader/Gravecrawler/Blood Artist, Kitchen Finks/Viscera Seer/Heliod, Spike Feeder/Heliod, Prossh/Food Chain, and Dramatic Reversal/Isochron Scepter. It checks zones, faces and card states when supplied. An explicit mismatch now rejects a claimed setup. A saved deck has unknown game state, so setup matches remain conditional. The default upgrade guard blocks newly introduced covered setups and separately flags Gravecrawler with either Phyrexian Altar or Warren Soultrader. Unlisted loops, actual mana available, counters, sequencing and table behavior are outside that check.

## Reproduction and blind review

- Use `node tests/batch2-analysis-audit.cjs FIXTURE` and `node tests/analysis-snapshot.bench.cjs BASELINE_DIR FIXTURE`. The frozen fixture is `tests/fixtures/analysis-decks.json.gz` from prototype checkpoint `c46b8a3`. Its SHA-256 is `73d2cf2160a6aa8559c6ae502ef9f79879bf5c50cb521ddb4aa984e7f285b5bf`.
- The eleven engine timings varied across repeat executions of identical engine bytes. The first three browser fixture runs were 157–271 ms with reduced motion. These figures cover local compute and UI publication and exclude the ten-second reveal. An immediate rerun reached 2.4 seconds in one local case. This is no basis for a handset latency estimate or for extending the reveal.
- Reuse the existing blind packet (anonymous IDs D01–D11). All eleven checksums and 100-card totals matched. Deck compositions matched the prototype fixture after normalizing apostrophes and front-face labels. Reviewers should receive only the existing packet and return independent construction judgments and expected play range before seeing this report. No reviewer responses were located and none were sent. Independent judgment, pod observations and physical iPhone timing remain open.
