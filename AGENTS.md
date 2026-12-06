# Evercraft prototype

- Start by reading [HANDOFF.md](HANDOFF.md). Check the current main branch, recent commits, and open pull requests before selecting a work item. Resume an existing branch or PR when it already covers the task.
- This repository hosts the mobile-first, dark-mode Commander prototype. Its live preview is https://evercrafting.github.io/evercraft-prototype/#/home. Confirm the target repository before touching the separate Evercraft application.
- Keep changes scoped to the requested behavior. Preserve saved decks and browser storage compatibility. Keep analysis inside each deck, count land-faced MDFCs toward effective lands, and avoid recommending infinite combos by default.
- Verify UI changes in a browser at a phone-sized viewport. Exercise the normal entry point and repeat the affected interaction. Record the browser used, any device gaps, and whether the live preview serves the updated build. If changing cached assets, check the matching shell and service worker versions.
- Update HANDOFF.md in the same PR or commit when a task changes status. Record the branch or PR, the verification performed, and the next unfinished priority. Commit resumable checkpoints when appropriate and record where they are. Keep account details, credentials, private links, and unsanitized deck data out of this public repository.

- Spell the score label **EverCraft Score**, with a capital C in Craft.

- Always include land-faced MDFCs in effective lands and show the land/MDFC split. Display a saved deck’s assessed bracket, EverCraft Score, card roles and suggested swaps only after a manual analysis of its current saved list. Bracket is assigned by analysis.

## Working with multiple coding agents

- Start with the [shared release workflow](docs/RELEASE-WORKFLOW.md). A new chat can resume routine work on an assigned branch without a second approval for editing, local tests, pushing that branch, or opening a review-ready PR, provided access is already granted. Read the current PR and handoff first; do not start a parallel implementation. This does not grant permissions or authorize a live deploy.

- If assigned a prototype task, use the repository access already granted to make the requested changes, run the relevant checks, and push an owned branch. Mark a tested pull request ready for review rather than leaving it as a draft, unless a specific blocker prevents review. In that case, record the blocker and continue any independent work.
- One designated integration agent or protected release job coordinates production changes. The owner has approved routine live releases for assigned Evercraft work through that route, without a second approval on each passing PR. Keep required checks and reviews, confirm exactly what the deploy will publish, and respect any staging-only or hold instruction. Other agents should not push directly to main, change protection, or force-push shared branches.
- These instructions do not grant GitHub permissions. If a required action is blocked, report the exact repository and permission needed. Never request credentials or broad admin access as a workaround, and do not bypass branch protection.

## Evercraft application repository and release safety (added December 4, 2026)

- The real Evercraft application is a separate **private** repository. Its source of truth is Cursor Origin `jonathan-adam/evercraft` (https://cursor.com/codebase/jonathan-adam/evercraft). A private GitHub copy, `evercrafting/evercraft`, exists but is **stale** (last updated December 2, 2026) and does not contain the Social work. Do not use it to decide whether a feature exists.
- Before touching the application, read `AGENTS.md`, `docs/HANDOFF.md`, and `docs/RELEASE_AND_ROLLBACK.md` in the Origin repository on branch `docs/bot-handoff`. Those files are not on Origin `main` yet. They hold the environment status, migration status, who owns what, and the release and rollback playbook. If you cannot open that repository, report that you need access to Origin `jonathan-adam/evercraft` and stop. Do not recreate the app here or rely on the stale copy.
- Merging a pull request into the application repo's `main` branch auto-deploys the live app. Merging into its Social staging branch auto-deploys staging. The Origin handoff docs pull requests were left unmerged on purpose so they would not trigger those deploys. Read the docs on `docs/bot-handoff` until a later, approved release merge lands them.
- This prototype is published by GitHub Pages from `main`, so merging here changes what Jonathan sees on his Home Screen install (docs only still republish the page). Keep the page origin, path, service-worker scope, and browser storage keys stable so saved decks survive.
- Hard rules for any bot: never restore a backup over production (restore only into a new, separate project); back up before any migration or production release; never commit secrets, connection strings, tokens, or database contents to this public repository; update the matching `HANDOFF.md` after every meaningful change.
- Social Build owns browser checks and the rollout of Social to the application. Production data migrations, spending, and access or credential changes are outside routine release approval.
