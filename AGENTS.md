# Evercraft prototype

- Start by reading [HANDOFF.md](HANDOFF.md). Check the current main branch, recent commits, and open pull requests before selecting a work item. Resume an existing branch or PR when it already covers the task.
- This repository hosts the mobile-first, dark-mode Commander prototype. Its live preview is https://evercrafting.github.io/evercraft-prototype/#/home. Confirm the target repository before touching the separate Evercraft application.
- Keep changes scoped to the requested behavior. Preserve saved decks and browser storage compatibility. Keep analysis inside each deck, count land-faced MDFCs toward effective lands, and avoid recommending infinite combos by default.
- Verify UI changes in a browser at a phone-sized viewport. Exercise the normal entry point and repeat the affected interaction. Record the browser used, any device gaps, and whether the live preview serves the updated build. If changing cached assets, check the matching shell and service worker versions.
- Update HANDOFF.md in the same PR or commit when a task changes status. Record the branch or PR, the verification performed, and the next unfinished priority. Commit resumable checkpoints when appropriate and record where they are. Keep account details, credentials, private links, and unsanitized deck data out of this public repository.

- Spell the score label **EverCraft Score**, with a capital C in Craft.

- Always include land-faced MDFCs in effective lands and show the land/MDFC split. Display a saved deck’s assessed bracket, EverCraft Score, card roles and suggested swaps only after a manual analysis of its current saved list. Bracket is assigned by analysis.
