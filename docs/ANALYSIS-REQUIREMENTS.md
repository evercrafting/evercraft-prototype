# Analyze Deck

One click evaluates the exact saved list and publishes one result. Overview, Analysis, Upgrades, and the card viewer use that result. Unsaved edits leave it intact. A change to the saved deck invalidates it. Reanalyzing identical inputs against identical datasets should produce the same results. Printing and foil changes alone preserve the analysis.

| Output | Evidence required |
| --- | --- |
| EverCraft Score | Show how resources, access, interaction, pressure, and resilience contribute to the score for the deck's plan. Count land-faced MDFCs among effective lands. Include dependence on the commander and ways to recover from disruption. |
| Commander Bracket | Evaluate the bracket criteria independently of the score, record the rules version and findings with named cards, and disclose incomplete combo coverage. Keep the assessed bracket distinct from the user's upgrade target. |
| Best Synergies | Rank eligible additions by the strength of their interaction with the commander or specific cards in the saved deck. Explain the interaction and prerequisites. A strong fit can appear here without a specific cut when the safety checks cover it. |
| Top 5 swaps | Rank evaluated cut/add pairs by their net benefit and explain what each cut gives up. Enforce Commander legality, protected cards, bracket target, budget, Focus, and the known-infinite setting. Return fewer than five if fewer qualify. Check a batch together for legality and combos that only appear in combination. |
| In This Deck | Persist the roles and explanation for every analyzed card. Separate established rules facts, deck-specific interactions with named cards, and unverified cases. Support cards with multiple roles and distinguish conditions such as attacking, entering attacking, and dealing combat damage. |

## What to compute during Analyze

1. Capture a stable key from saved Oracle identities and quantities, commander configuration, deck plan, relevant preferences, and engine and dataset versions.
2. Read the local versioned card records and evaluate shared deck facts once. Index color identity, roles, card interactions, and checked combo requirements before the user clicks. Retain source and version information for each confirmed finding.
3. Retrieve a bounded set of candidates from the indexed catalog for this deck's colors, roles, and plan. Rank synergy fits on verified interactions. Rescore shortlisted cut/add pairs against the same base result, keeping sufficient alternatives for budget and Focus. Preserve the deck's original results if a preview is canceled or a run fails.
4. Persist the outputs as a unit and publish them together after checking that the saved input key still matches. Treat prices and artwork as separate from calculating the score and roles. Shortlist filters can run over saved results when their inputs are already available.

## Acceptance

- Measure click to all five outputs usable. Benchmark five- and ten-second budgets and target a 95th percentile of ten seconds or less on supported phones. Report cold and warm results separately. Include repeated runs, larger candidate lists, slow connections, and browser reopen.
- Aim for zero factual errors on matched card identities, legality, and rules interactions in labeled fixtures. Review score and recommendation quality across decks with different plans and brackets. Ranking quality and bracket judgment need calibration across decks and pods.
- Keep matching and evidence tests separate from ranking tests. Include Kaalia and Ancient Gold Dragon, Gandalf trigger timing, Gisa sacrifice, spell/land MDFCs, face and printing variants, protected cuts, and both single-swap and batch-introduced combos. Record coverage gaps and reject fabricated role or combo evidence.
- Check that an unchanged deck yields stable results across repeat analyses, and that a real deck edit invalidates all five outputs together.

## Prototype checkpoint

The prototype already stores the score, bracket findings, and engine candidates together. The next snapshot adds display evidence for card roles and ranked candidates. It still uses a bounded candidate pool and shares evaluated swap candidates with Best Synergies. Independent synergy retrieval, complete catalog coverage, bracket and combo calibration, and physical-phone latency are open.

## Score audit and calibration

In the current GitHub Pages engine, score maxima are plan fit 30, card flow 18, mana 16, interaction 14, timing 12, and redundancy 10. The engine subtracts up to six points for tensions. Timing is a heuristic and redundancy is based on plan-piece count. The result does not model a full game. The prototype assigns its displayed bracket from a rules floor and marks combo coverage incomplete.

An audit of the bundled lists reproduced 75.3 for Kaalia, 81.3 for Gisa, and 85.9 for Gandalf. All three got the full 10 redundancy points. In the bundled Kaalia list, replacing Armageddon with a Swamp moved the score to 75.5 and the bracket from 4 to 3. The score and bracket also matched when each input list was reversed. These checks verify the current calculation. They do not validate strategic strength or a bracket rating for any personalized list.

1. Keep EverCraft Score focused on reliable execution of the selected plan. Report threat timing and the Commander Bracket assessment separately. Record both the construction floor and the evidence for the expected play experience. Keep incomplete combo coverage visible.
2. Replace the current redundancy proxy with measured recovery and useful alternative lines. Evaluate normal draws and disruptions separately, including commander removal, a board wipe, and interruption of a key engine. Count independent routes and weigh enablers and payoffs together. Keep simulation milestones bounded to what the model can verify, such as castable mana, plan online, a supported threat, and turns to rebuild.
3. Use deterministic, seeded samples on the same draws for deck variants. Use the extra time for deeper candidate and alternative-cut checks, verified combo conditions, and more samples where ranking or milestone uncertainty remains material. Stop when the result is stable. Show uncertainty when the evidence or simulation model is incomplete.
4. Freeze a blind evaluation set across archetypes, including fair high-bracket decks, tuned combos, precons, MDFCs, and commander-dependent decks. Include known improvements, neutral printing changes, regressions, and deliberate changes in bracket constraints. Compare the current engine, revised budgets, and DeckCheck on identical saved decklists with fixed settings and dates. Keep held-out decks and real pod play logs separate from the data used to tune weights.
5. Judge the budgets by identical-input repeatability, accuracy on rules fixtures, agreement with independent reviewers on meaningful swaps, and calibration against observed milestones and recovery. Track the quality of the explanation alongside the recommendation. Adopt ten seconds only when the extra work measurably improves outcomes over five seconds on held-out decks. Show actual observed performance variation alongside the score where there is enough evidence.
