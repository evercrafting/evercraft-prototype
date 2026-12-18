# Empty states

Use `.ec-empty-state` for first-use panels and `.ec-empty-state--message` for standalone no-results messages. Add `.ec-empty-actions` and `.ec-empty-action` only to actions that already belong to that state. Keep familiar action labels and established routes. Hide purely decorative icons from accessibility tools. Use keyboard focus, scalable text, at least 44 px targets, and reduced-motion CSS. Never use this component to restyle destructive actions, errors, loading, or all primary buttons.

| Surface | Exact-base audit disposition |
| --- | --- |
| Home, guest or account with zero saved decks | Replace the bright generic primary action and companion button with the shared graphite panel and actions. Sample, test and showcase decks still do not suppress onboarding. |
| Library | Migrate the existing no-match message only; leave deck tiles, tools and bulk actions untouched. |
| Card Directory and New Releases | Existing route-specific empty blocks, search retry, and release filter messages are non-primary. Preserve live announcements, filters and data-error distinctions. |
| Notifications, release reminders and activity | Existing inline muted empty/loading text. Keep announcement semantics and do not convert to action cards. |
| Deck search/commander picker, upgrades and synergies | Existing inline search, filter and evaluation feedback. Keep loading, empty and error states distinct. |
| Playtest and card-viewer printing fallback | Specialized game-zone and error placeholders; no first-use buttons to restyle. |

## Release check

Verify the candidate with completely fresh storage and an authorized disposable account with zero saved decks. Check the Home actions at 320 px, on iPhone WebKit and Android Chromium, desktop, keyboard and reduced motion. Open the existing New Deck sheet and Import screen, then return without creating anything. Confirm no empty card appears once a real test deck exists. On the installed app verify warm activation, offline reload and rollback while preserving local data. Confirm the exact deployed app/CSS and service worker on both Origins.
