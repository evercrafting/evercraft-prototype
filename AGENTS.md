# Evercraft prototype

- Start by reading [HANDOFF.md](HANDOFF.md). Check the current main branch, recent commits, and open pull requests before selecting a work item. Resume an existing branch or PR when it already covers the task.
- This repository hosts the mobile-first, dark-mode Commander prototype. The existing installed Home Screen app uses https://evercrafting.github.io/evercraft-prototype/#/home. Confirm the target repository before touching a separate EverCraft release surface.
- Keep changes scoped to the requested behavior. Preserve saved decks and browser storage compatibility. Keep analysis inside each deck, count land-faced MDFCs toward effective lands, and avoid recommending infinite combos by default.
- Verify UI changes in a browser at a phone-sized viewport. Exercise the normal entry point and repeat the affected interaction. Record the browser used, any device gaps, and whether the live preview serves the updated build. If changing cached assets, check the matching shell and service worker versions.
- Update HANDOFF.md in the same PR or commit when a task changes status. Record the branch or PR, the verification performed, and the next unfinished priority. Commit resumable checkpoints when appropriate and record where they are. Keep account details, credentials, private links, and unsanitized deck data out of this public repository.

- Spell the score label **EverCraft Score**, with a capital C in Craft.

- Always include land-faced MDFCs in effective lands and show the land/MDFC split. Display a saved deck’s assessed bracket, EverCraft Score, card roles and suggested swaps only after a manual analysis of its current saved list. Bracket is assigned by analysis.

## Success confirmations
- Reuse the shared success notice for a completed, verified action. Use one concise line in approved emerald text with the emerald checkmark and compact smoked-glass surface. Center it horizontally above the visible contextual dock and any active action bar. Keep the existing entrance, dismissal, keyboard/reduced-motion support, and live announcement. Do not create a per-feature toast, custom success color, or top-positioned success style.
- Use action-first copy that fits on narrow screens, such as “Card added,” “Deck saved,” or “Changes undone.” Use the existing accessible Undo action when it prevents data loss. An actionable control must remain reachable without covering any active navigation, save action, keyboard, or input.
- Only emit success after the operation has actually completed. Pending, partial, unavailable, and failed operations must retain accurate messaging and their appropriate neutral, warning, or error states. A completed local action may be confirmed as local; never imply cloud sync or backup unless it occurred. Do not restyle those as success or use a toast to replace necessary consent.
- Exercise the real interaction in the shared toast regression suite on mobile Chromium and WebKit, including installed layout, narrow widths, bottom controls, reduced motion and a failure case. Include newly migrated success-producing interactions in existing regression coverage and verify the actual published build.

## Floating dismiss and directional controls
- Apply `ec-floating-control` with the existing rounded SVG to each icon-only close/dismiss X and standalone floating navigation arrow or chevron. Keep a descriptive accessible name, a minimum 44 × 44 CSS px target, a centered 18px ivory glyph and the shared circular smoked-glass paint. Do not add per-feature borders, glow, or press animation. Inline row chevrons, text links, destructive Remove, and field Clear controls are different actions.
- Preserve placement and visibility, keyboard focus and Escape, safe areas, and the feature's existing swipe/dismiss callbacks. The keyboard-only focus indicator must remain visible, while pointer focus stays unoutlined; respect reduced motion. The existing Social compatibility selectors reuse the same paint without changing signed-in behavior. Do not style archived prototypes as if they were the current shell.
- Cover current usage in the source guard and verify geometry, hit testing, keyboard, gesture parity and representative live routes in mobile, desktop and installed-style browser modes. Physical device and authenticated claims require actual evidence.

## Working with multiple coding agents

- Start with the [shared release workflow](docs/RELEASE-WORKFLOW.md). A new chat can resume routine work on an assigned branch without a second approval for editing, local tests, pushing that branch, or opening a review-ready PR, provided access is already granted. Read the current PR and handoff first; do not start a parallel implementation. This does not grant permissions or authorize a live deploy.

- If assigned a prototype task, use the repository access already granted to make the requested changes, run the relevant checks, and push an owned branch. Mark a tested pull request ready for review rather than leaving it as a draft, unless a specific blocker prevents review. In that case, record the blocker and continue any independent work.
- One designated integration agent or protected release job coordinates production changes. The owner has approved routine live releases for assigned Evercraft work through that route, without a second approval on each passing PR. Keep required checks and reviews, confirm exactly what the deploy will publish, and respect any staging-only or hold instruction. Other agents should not push directly to main, change protection, or force-push shared branches.
- These instructions do not grant GitHub permissions. If a required action is blocked, report the exact repository and permission needed. Never request credentials or broad admin access as a workaround, and do not bypass branch protection.

## Choose the correct release surface

- **Existing phone install:** this repository's GitHub Pages site is the product reference for the current Home Screen installation. Confirm the exact published Pages revision and the served shell/service worker before saying a change is live on the phone. A successful release of the separately hosted app is not that evidence.
- **Installed account and Social:** use the authorized service owner and capability-specific protected QA route. A phone UI PR, renewal-only run, or separately hosted release does not verify Social access, membership, account changes, or device tests.
- **Separately hosted app:** the private release owner verifies its own staging, production, and rollback. Historical source repositories and handoff branches are not a release map. If you cannot see the private release desk, keep scoped Pages work moving and route protected work to the authorized release owner. Do not copy private links or ask for broader permissions here.
- A merge into this repo's `main` can republish Pages, including documentation changes. Keep the install origin, scope, and local data intact. Preserve existing release checks and the prior artifact. Never restore over production or use credentials, account data, or private deck backups here.

- For upper navigation and overlay changes, use the [shared shell paint and mount rules](docs/UPPER-NAVIGATION.md). Keep direct-body overlay/native-dialog ownership, one background-only material and an independent sharp foreground; do not add another scroll, safe-area or keyboard owner for a feature portal.
