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

- Measure click to all five outputs usable. Target under five seconds at the 95th percentile on supported phones, with separate cold and warm results. Include repeated runs, larger candidate lists, slow connections, and browser reopen. Compare before and after any worker or caching change.
- Aim for zero factual errors on matched card identities, legality, and rules interactions in labeled fixtures. Review score and recommendation quality across decks with different plans and brackets. Ranking quality and bracket judgment need calibration across decks and pods.
- Keep matching and evidence tests separate from ranking tests. Include Kaalia and Ancient Gold Dragon, Gandalf trigger timing, Gisa sacrifice, spell/land MDFCs, face and printing variants, protected cuts, and both single-swap and batch-introduced combos. Record coverage gaps and reject fabricated role or combo evidence.
- Check that an unchanged deck yields stable results across repeat analyses, and that a real deck edit invalidates all five outputs together.

## Prototype checkpoint

The prototype already stores the score, bracket findings, and engine candidates together. The next snapshot adds display evidence for card roles and ranked candidates. It still uses a bounded candidate pool and shares evaluated swap candidates with Best Synergies. Independent synergy retrieval, complete catalog coverage, bracket and combo calibration, and physical-phone latency are open.
