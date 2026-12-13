# Playtest acceptance companion

Part of the single [Deck Overview and Playtest acceptance checklist](DECK-OVERVIEW-ACCEPTANCE.md), not a new simulator or data store.

- Retain the shared exact-printing viewer, deck identity, local notes, turn and commander controls, and existing deck-state transition. The table is manual goldfishing, not a rules engine. Nothing in the counter, trial or hand edits mutates the live deck.
- Verify multiplayer London mulligans against [Wizards' current rules](https://magic.wizards.com/en/rules): CR 103.5, 103.5c and 103.8c. Draw all seven on each attempt, first multiplayer mulligan costs zero cards, then bottom chosen cards in order when keeping. A fresh hand resets the mulligan. Commander tax applies per commander cast from command zone (CR 903.8).
- Opening odds use the shuffled library excluding commanders, seven initial cards, a draw each turn, no mulligans/search/extra draws. Land-face MDFCs are optional; transform-only back lands are not MDFC options. No claims of guaranteed color, timing or castability. Live next-land percentage excludes the known bottom until those cards are the only remaining cards.
- A single Test Next candidate asks for an explicit eligible replacement. Protect command-zone cards and protected cuts, reject self-swaps, excess copies and off-color cards. Verify exact saved print/finish before using it; a bad or unavailable match leaves the active session and saved deck unchanged. Trial notes remain existing explicit saves.
- Mobile Chromium/WebKit exercise start, mulligan, inspect, draw, commander, odds, trial selection and correct rejection. Confirm exact data stays separate from saved deck and survives the normal update/rollback path. Do not imply physical hardware coverage from virtual tests.
