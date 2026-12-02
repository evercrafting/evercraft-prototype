# EverCraft handoff

Updated December 2, 2026. Work on `evercrafting/evercraft-prototype`, branch `main`. Preview: https://evercrafting.github.io/evercraft-prototype/#/home. The separate application repository has its own release path.

## Current build

- Includes the refreshed Overview, Decklist, Cards, Upgrades and Analysis. Navigation uses smoked glass. Decks and Decklist searches expand on demand and reset on scrolling or navigation.
- A manual run unlocks score, assessed bracket, card roles and suggested swaps for the current saved list. The dial reveals the score over five seconds before the completion notice. Confirmed on the live Chrome preview. Overview displays land and MDFC counts separately, and the engine counts land-faced MDFCs while excluding transform backs.
- Both profile GIPHY pickers were verified with live search, selection, and persistence after reload. The prototype still uses simulated sign-in and browser-local storage.
- The exact-printing change passes the release feed’s set, collector number and finish into the printing picker. Live Chrome verified that Arcane Signet SLZ #94 opens on the matching edition and finish and exposes its purchase link. Broader coverage remains open.

## Open work, in order

1. Mobile acceptance. Test Safari and installed PWA on an iPhone and Chrome on an Android phone. Cover greeting and library-text replay, glass top and bottom bars, safe areas and keyboard, search expand/reset, five-second analyze and completion timing, Reduce Motion and deck navigation.
2. Card art and gestures. Confirm first visible large image is sharp in Cards, Decklist, Upgrades, and New in Magic. Measure cold and warm open, swipe, flip, zoom, and deliberate swipe-down dismissal. Check rapid taps, offline/reload cache, long scrolling, blank recently listed printings, and exact-printing TCGplayer links. Verify precon and Secret Lair tiles across all tabs and app restarts.
3. Recommendations. Audit the top-five ranking on representative decks and keep fewer results when deserved. Build a separate ranked synergy browser with deck-specific reasons and concrete card interactions, including candidates beyond direct swaps. Exclude unsupported and infinite-combo suggestions by default. Validate suggested changes against Commander legality, assessed bracket, protected cards, and deck goals. Review budget, Focus, preview and apply flows.
4. Analysis quality. Validate score stability on printing-only and small list changes, explain why each assessed bracket applies, verify card-role classification and overlapping counts, and compare ramp, draw, interaction, protection, resilience, engines, sacrifice/tribal, and win conditions against representative decks. Keep analysis inside the selected deck, with no target bracket picker.
5. Deck workflow regression pass. Check import, Add Cards, printing changes, custom covers, pinned order, uniform tiles, commander color identity, section jumps, token detection, and saved state after closing the PWA.
6. At-table tools.
   - Card price scanner / Price Check: scanner routes, camera handling, photo upload and name fallback already exist. Finish and verify the end-to-end price workflow on phones. Recognize a card name, let the user confirm exact set/collector number and finish, then show price, availability and an exact-printing purchase link. Include failure and permission states, photo/name fallback and scan history.
   - Ask a Rules Question: verify card attachment by scan, photo or name, and test answers, sources, ambiguous scenarios and failure recovery.
   - Build the Stack: verify card/ability selection, drag reorder, last-in-first-out resolution and mobile input.
7. Accounts, storage and notifications. Build real Google sign-in, persistent sessions and sign-out. Migrate browser-local decks safely, back up data and sync decks and profiles across devices. Wire release and printing alerts, then connect social notifications as features ship.
8. Friends and sharing. Implement lookup, requests, acceptance/decline, removal, request opt-out and presence privacy. Wire user-controlled read-only deck sharing, external links, revocation and following deck updates. Verify access from separate accounts and when signed out.
9. Pods. Implement creation, invites and acceptance, membership, roles and leaving. Surface member decks and their assessed brackets. Support pod-only deck sharing and revocation. Verify invite and access controls from separate accounts.
10. Direct messages. Build private real-time chat, deck-link previews and notification routing after the accounts and sharing foundations. Keep public feeds and public people-following deferred.
11. Release follow-up. Run iPhone/Android acceptance first, then desktop and broader browser checks. Keep Collection, Wishlist and Bookmarks deferred until the core release is ready.

This is the recoverable backlog from the build and project history. Add newly recovered requests once their status has been checked against GitHub.
