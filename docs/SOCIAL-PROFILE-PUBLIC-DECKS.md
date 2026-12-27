# Public decks on player profiles — held integration

This is an isolated, default-off preview component and regression suite, not an installed or deployed feature. Do not wire it into the installed shell or publish the stylesheet in the shell manifest until the existing community publication service is admitted. Coordinate with community publication PR #787 and Commander Discovery PR #1060. Do not create a second deck database, public profile index, alternate auth path or private deck lookup.

## Integration contract

- Resolve the actual public creator identity through the existing admitted service and verified Social profile mapping. Never infer an account ID from a handle, display name or avatar.
- Use the existing authenticated, creator-scoped publication client, calling `feed({creatorId,sort:'newest'},{signal})`. The server must enforce visibility, relationships, blocks and withdrawal; a client flag is never authorization. Reject a mismatched creator page, including items outside the visible preview.
- Supply a dedicated host under the profile action area. Tie its abort signal and current-scope callback to the account, exact peer, route, visibility and block/revocation lifecycle. Clear immediately on invalidation, not merely on the next successful request. Verify withdrawal and privacy refresh behavior with the actual service before enabling.
- Show at most three real published Commander decks, newest first, using the existing exact-printing artwork and card-name resolver; use existing published deck detail and creator-filtered Discovery navigation. Reauthorize both destinations on entry; never navigate to a private owned-deck editor or synthesize deck counts. “View all” is shown only when a real further result exists.
- Share EverCraft typography, graphite material and functional blue. Keep the existing profile layout and Deck Edit palette intact. No global style, service-worker, storage or account changes in this checkpoint.

## Release acceptance (not yet cleared)

The isolated Node suite checks creator isolation, bounded data, default-off behavior, stale requests and revocation, exact navigation eligibility, confirmed empty vs failed responses. A minimal DOM fixture also verifies actual mount callbacks, exact navigation, attached artwork slots, Retry/empty/disabled states and reused-host remount races (including late old-route abort). These are unit fixtures, not native or browser acceptance. Run `node --test tests/social-profile-public-decks.test.mjs`.

Before activation, reconcile the current versions of the Social redesign and community publisher, then mount and test the actual installed profile route in Chromium and WebKit at 320px, 390px, short landscape and desktop. Verify keyboard/focus, long titles, exact artwork, 44px controls, stable scroll and reduced motion; verify real published/private/unpublished/blocked transitions, switching peers/accounts with in-flight requests, real detail opening and creator filtering. Confirm no new network path or Deck Edit color changes. Require existing mandatory protected release gates, exact production revision and authorized signed-in checks. Native high-refresh performance remains a physical-device check; this checkpoint does not certify it.
