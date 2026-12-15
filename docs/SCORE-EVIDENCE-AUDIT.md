# EverCraft Score audit and calibration plan

## Model 3 review candidate

The score measures how a saved list supports its own game plan. A repeat run of the same list and card data uses a deterministic formula. Commander Bracket remains a separate assessment.

| Component | Points | Changes in the candidate |
| --- | ---: | --- |
| Game plan | 30 | 24 for plan support and 6 for identifiable finishers, including scaling combat and qualifying drain. Conditional alternate wins require more board-state evidence. |
| Card flow | 18 | Land-only searches no longer earn general tutor points. |
| Mana | 16 | Hybrid checks count each eligible land once. Lands, land-faced MDFCs, ramp and colored-source checks still contribute. |
| Interaction | 14 | Explicit counters for a target spell or ability qualify as answers. |
| Timing | 12 | Useful plays by three mana contribute on every plan. Specialized plans split this between early actions and their own timing needs. |
| Resilience | 10 | Seven points measure protection and recovery. Three measure redundancy in plan pieces. |

Both full analysis and incremental swap projections use the same component calculation. Existing analyses retain their original score in History and require a manual rerun to get the new model. The version check also prevents presenting earlier swap deltas as current.

The frozen comparison used 11 complete lists covering flash tokens, cheat attack, Zombies, Auras, Equipment, landfall and other plans. Every list retained its bracket and opening-land odds. Eleven scores stayed deterministic under list reversal and alternate printing metadata. The Aura precon changed from Politics to Enchantress. The larger changes were +21.5 for Virtue and Valor and +13.5 for Limit Break. These shifts are sensitivity findings. The benchmark has no independent ranking labels or game results. The score is still a deck construction heuristic. The source snapshot and full saved list behind the screenshot are unavailable, so its 53.8 is not a benchmark input.

The model has no exact cast-turn forecast, commander-removal replay, or conditional combo simulation. Keep any claim about cross-archetype superiority or win rates pending blind reviewer judgment and game observations.

Run the public synthetic cases with `node --test tests/score-calibration.test.cjs`. To repeat the frozen comparison, set `EVERCRAFT_SCORE_BASELINE` to the previous engine file and `EVERCRAFT_SCORE_FIXTURES` to the checksum-pinned fixture described below. Set `EVERCRAFT_SCORE_REPORT=1` for per-deck differences.

## Continuous calibration

The candidate schedules the synthetic regression suite daily and on relevant pull requests. Each run records the engine revision and pass/fail results. It uses checked-in synthetic cases and does not require account data or access to player decks. Keep model weights behind regression checks and review so scores stay stable between releases.

A separate opt-in contribution path would ask players what the deck is trying to do, which judgment was off, and whether a suggested swap was helpful. An optional game report could capture a missed early land drop, commander downtime, a failed rebuild or how the game ended. Repeated scans alone would only measure usage. A first collection phase should store the model version, broad plan, component results and the selected feedback, with duplicate submissions collapsed. Keep private decklists and account details out of the audit. Any future request for an exact list should explain the use and ask for separate permission. No player telemetry is collected by this candidate.

Review aggregate feedback by archetype and bracket to make underrepresented decks visible. Turn credible misses into reproducible benchmark cases. Validate candidates on whole commander families held out of tuning, then send a measured change through the same release checks.

## Previous model audit
### What the previous build measured

The score starts with the saved Commander list, Oracle card data, and a detected or confirmed deck plan. The engine combines weighted card roles, plan-specific targets, and coarse mana and curve checks. It subtracts up to six points for detectable tensions and rounds to one decimal. The production analysis path uses the lean tension model. The score runs independently from recommendation ranking, price filters and the bracket floor. The screenshot alone does not contain the 100-card revision, plan setting or Oracle snapshot required to reproduce its 53.8.

| Component | Max | Inputs | Blind spot |
| --- | ---: | --- | --- |
| Plan | 30 | Weighted plan matches from nonland, noncommander cards | Raw match count can miss missing enablers or a credible second route |
| Card flow | 18 | Draw and access effects, repeatability and plan fit | Prerequisites, timing and whether the effect is live in a typical game |
| Mana | 16 | Up to 10 ramp, 4 effective lands relative to a curve-based target, 2 colored-source checks | Early untapped sources, shared hybrid sources, fetch availability and actual turns |
| Interaction | 14 | Answers, wipes, protection and timing, adjusted for plan | Threat coverage, overlapping answers and protection against exile or sacrifice |
| Timing | 12 | Plan-specific tempo signals and average mana value | Real sequencing, commander tax and holding up mana |
| Redundancy | 10 | Count of cards matching plan payoff tags | Independent plans, resilience to removal and rebuilding |

Bracket is a separate construction and play-expectation conversation. A calculated floor can show why a list cannot fit below a bracket on available evidence. Play speed, combo coverage and player intent still matter. Bracket 5 in particular requires competitive intent. See the [October 2025 Wizards update](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-october-21-2025) and the [February 2026 update](https://magic.wizards.com/en/news/announcements/commander-brackets-beta-update-february-9-2026).

## Findings and behavior in this branch

- The scoring sheet previously displayed engine metadata in place of the calculation. It now reads the six components and exact tension deduction from the same run that produced the total. It identifies the plan and the practical check for each section. Counts describe the heuristics used by that run. Existing analyses can capture the breakdown with a manual rerun.
- Opening mana reports exact first-seven probabilities for zero or one land option and five or more. This counts library slots, excludes commanders, separates regular lands from spell-front land MDFCs, and excludes transform-only land backs. It has no effect on the score. For 38 land options in a 99-card library, the two probabilities are 17.1% and 7.4%, respectively. An MDFC can be either a land or a spell, so this is a count of options, with casting and mulligan decisions outside the calculation.
- A controlled alternate-win replacement on an unclear plan leaves both Score and Plan unchanged. Giving every card that says “win the game” automatic points would pay equally for live and unattainable conditions. A replacement model needs to represent prerequisites, access and the rest of the deck before assigning value.
- Redundancy capped at 10 for Gandalf, Kaalia and Gisa despite different approaches and failure modes. Virtue and Valor still detects as Politics. These failures rule out treating the current score as a calibrated win-rate or a universal cross-archetype power scale.
- The colored-source calculation can add the same dual source twice on a hybrid requirement. For mixed colored requirements it evaluates per-color thresholds, which do not prove that distinct, untapped sources can pay a cost together. [Frank Karsten’s colored-source study](https://www.peasant-magic.com/articles/magic-deckbuilding/how-many-sources-do-you-need-to-consistently-cast-your-spells) is a reference benchmark, with its own land, mulligan and consistency assumptions. Replay colored source allocation and swap projections together before changing the mana points.

## Evidence required for a replacement scoring model

Keep the current score as a baseline. Evaluate new measures alongside it on frozen inputs first. Version the rules, Oracle dataset, combo catalog, plan classification and calculation independently so a rerun can distinguish a deck edit from a model change.

| Layer | Proposed measure | Acceptance cases |
| --- | --- | --- |
| Data | Oracle identities, face and zone semantics, role provenance, unknown data | Printing/foil/price invariance; modal vs transform; Adventure, split, companion and partners; newer Oracle; stale or missing records |
| Plan and individual card fit | Commander-accessible enablers, payoffs and finishers by route, with shared dependencies counted once | Sephiroth sacrifice fodder/outlet/payoff chains; Gandalf flash and trigger targets; Kaalia attack and cheat targets; Gisa commander-independent Zombie engines; Equipment carriers and attachment |
| Mana and consistency | Castability of actual key spells by turn, with named assumptions about mulligans and sequencing | Two-color dual/hybrid allocation, untapped sources, restricted mana, fetch targets, forced tapped lands, rocks vs land drops, commander tax |
| Resilience and defense | Independent engine access following specified removal scenarios | Commander removed twice; creatures wiped; graveyard exiled; control deck holds up interaction; death triggers generate enough rebuild value |
| Closing games | Credible primary and secondary routes with required state and actual time windows | Combat or drain pressure; alternate win that belongs in the list; improbable payoff; known infinite setup; narrow tutor that cannot find the missing piece |
| Swaps | Recompute the whole-list delta and show what was gained, lost and still missing | Same-price role replacements; preserve intentional stax, protected cards and unique jobs; no cut that breaks the sole answer or finisher; focus and cap apply to adds and synergy candidates |

Use independent reviewers who see anonymized lists and stated intent before seeing engine numbers. Collect pairwise construction judgments, primary and secondary routes, expected turn windows, protected cuts and their rationale. Include distinct Commander pods and record game observations such as first castable interaction, poor opening mana, commander downtime and recovery after a reset. Compare same-list perturbations, archetype-level error, reviewer disagreement, unsupported claims and ranking reversals. Hold out entire commander families so variants of the same list cannot leak across the split. Keep pod outcomes and reviewer judgements separate. A reported game result is affected by pilot, matchup and politics.

Release a replacement score only after it beats the baseline on the agreed held-out comparisons without regressing important archetypes or legal-list behavior. Publish the supported scenarios and uncertainty. The first result to ship from any simulation should state the exact event, such as casting a named spell by turn three under the specified mulligan model. Avoid interpreting goldfish turns as game wins.

## Verification

The frozen eleven-deck audit uses the fixture with SHA-256 in [the previous audit](BATCH2-ANALYSIS-AUDIT.md). It contains owned snapshots and stock precons. Run:

```sh
node tests/batch2-analysis-audit.cjs /path/to/analysis-decks.json.gz
node tests/analysis-snapshot.bench.cjs /path/to/6c682ea-checkout /path/to/analysis-decks.json.gz
```

All eleven matched baseline Score, Bracket, roles, swaps and synergy outputs. Reversing entries preserves Score and Bracket. Changing printing-only fields preserves the full result. The benchmark compares the opening distribution with a closed-form hypergeometric calculation and tests modal versus transform land backs. The controlled counterfactuals still give the expected component credit to ramp, draw, instant removal and protection.

Phone-width Chromium exercised the regular Analyze button on Gandalf, Kaalia and Gisa, reopened the sheet, and then exercised the saved-run and failure paths in `tests/analysis-snapshot.browser.cjs`. Physical device rendering, independent reviewer calibration and gameplay validation remain open. The prototype Pages deployment is outside this branch verification.
