# Browse controls and action roles

Use the Card Directory's existing artwork, price, and status tile in new card results. Default to the three-column grid when artwork leads; offer the same icon-only Grid/List group with accessible names and pressed state. The group belongs beside relevant sorting/filter controls, not above artwork as a floating strip. Standalone results should have a useful empty state and a reachable native control to reveal another batch. Best Synergies appends 12 locally ranked items at a time, keeps the mounted prefix and existing images, and starts artwork requests only when cards are near the scroll pane. It does not fetch another catalog or re-evaluate strategy.

- `.ec-action` sets the shared minimum 44 CSS px touch size. Use `.ec-action--icon` for the square touch target; keep an accessible name, pressed state where relevant, and the existing surface material.
- Pair `.btn` with `.ec-action--browse` or `.ec-action--secondary` for graphite progress/navigation and non-committing previews. Do not style sorting, paging or Preview as Save.
- Pair `.btn` with `.ec-action--consequential` only for confirmed apply/save/submit actions. Preserve the existing validation, explicit commit boundary and disabled semantics. Reserve `.ec-action--destructive` for genuine destructive actions; unselecting a swap is not deletion.
- Use the existing base accent for established unrelated primary actions. These modifiers are opt-in, not a global override. Collections can reuse the roles and result shells without duplicating catalog, art, account, or action logic.

Test Grid/List artwork and stable layout, long names and Oracle text, empty/filtered/sorted results, all native paging controls, returning from both card viewers with the same query and offset, interruption and keyboard focus, and positive/invalid draft review. Verify mobile Chromium and WebKit and installed service-worker upgrade/rollback. Only a verified Pages deployment is live.
