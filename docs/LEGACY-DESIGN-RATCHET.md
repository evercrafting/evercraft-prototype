# Legacy design source ratchet
Current EverCraft frontend changes should use the existing shared action, field,
glass material, sheet, focus, status, disabled, and selected treatments. Avoid
creating new legacy action aliases or neutral white/blue-gray button overrides.
Keep intentional provider branding, colors for states, contrast, artwork, QR
fidelity, and native accessibility. Design changes still need computed style
and interaction QA on the actual route, including hidden and protected states.

`node --test tests/legacy-design-ratchet.test.cjs` checks current first-party
frontend source, inline HTML or JS template styles, common literal class hooks,
and stylesheet rules. The existing release gate already runs the suite through
normal unit-test discovery. No additional permissions, workflow, or package are
required. The guard intentionally excludes vendored code and the archived,
superseded/noindex prototype snapshots v2/v3/v4; current Pages aliases, app,
installed Social, account provider styles, and standalone helper pages remain
in scan scope. It does not claim to parse every runtime-generated selector or
infer visually computed style.

The checked-in `tests/legacy-design-allowances.json` is a counted record for
patterns present now, not an endorsement of legacy use. A migration may delete
or decrement corresponding keys only; do not regenerate the ledger to accept a
new legacy pattern. An approved design-system exception should be narrowly
scoped to the audited selector and route and noted in the release review, not
implemented by excluding a path or disabling the check. A difference is reported
at exact file, selector or render hook plus count. To inspect the candidate
without changing it, run `node scripts/legacy-design-inventory.cjs`.

## Tonal control migration

The shared tonal tokens established in #739 are the source of truth for ordinary neutral controls. Use `--ec-tonal-control`, `--ec-tonal-control-active`, `--ec-tonal-popover`, and existing control-radius/touch/focus tokens; do not reintroduce blue-gray outlines, redundant rails or legacy `--raise` selected paint. The Library now joins the shared search skin, and its layout switch, sort, New Deck action and three creation rows use the same tonal palette. Keep deliberate deck-cover/Commander identity outlines, focus/validation rings, presence, art and card frame geometry independent. Existing route behavior and shared sheet mounting/gestures remain authoritative. Audit each route and its hidden overlays with computed paint and responsive browser coverage before removing any further legacy rule; do not guess that a raw color is obsolete.

Ordinary text inputs, textareas and native selects join the shared tonal field foundation; new ordinary native fields use the existing primitives and tokens rather than duplicating a field palette or custom select skin. Preserve functional focus and invalid states, native selection, 44px touch geometry and existing approved exceptions. The route-based native-field browser test is the computed-style guard; do not treat source inventory alone as visual proof.

Ordinary non-consequential utility actions, view selectors and simple choice rows use the shared utility and segmented control hooks documented in the search/control standard. Do not restore outlined Decklist option tracks, ruled choice/FAQ lists or legacy attachment/scan utility paint. Primary/secondary/consequential/destructive and provider actions retain their approved roles, rather than being converted to utility paint. The computed route test checks the shared style on real controls and verifies the existing interaction semantics.

Settings entry and budget radio paint now join the ordinary utility/segmented foundation. Do not revive the outlined blue checked radio, duplicate profile entry palette, ruled ordinary Settings rows or legacy drawer account strip. Keep semantic switch and security actions distinct. Dense smoked drawer backing is the established `.94` tint on the shared background-only plane, not a new component, blur owner or scroll child.

New Releases ordinary Fits my decks, grid/list segments and full-text reminder actions now use the existing tonal roles. Do not restore the decorative pill outline, change heading height across selection states, add repeated product/reminder row rules, or replace a saved-reminder semantic state. Preserve approved product-cover colors and all Card Directory/header work; remaining shared legacy selectors with other consumers require a consumer audit before removal.

Ordinary exact-printing finish/filter choices, dismiss and generic cart utility use the shared tonal fill and selected tokens, without changing the exact selected printing frame, provider link or primary apply action. Owner Edit Profile entry and Analysis bracket info entry share the utility foundation; preserve approved Profile editor fields, metric grid, Score fire, and bracket semantics. Global Notifications All/Unread uses the shared compact selection track, 64px minimum segment width and transparent ordinary row rules; preserve unread color/avatars, animation, dismissal and privacy. Keep the approved shared circular sheet close and Commander quick-action safeguards authoritative.

Playtest's ordinary workspace console/zone material uses the shared graphite browsing surface; reserve the existing geometry, card artwork, selected-card outline and semantic primary actions. The quick token additions and manual utility actions use the shared tonal control, and the observation textarea uses the shared field paint and keyboard focus. Remove decorative statistic rules without changing numeric layout. Deck options rows use quiet spacing and rounded focus targets; retain the distinct destructive separator, shared close, export text-preview material, consequential actions and share/clipboard/gesture behavior. Verify actual 320, 390, short landscape and desktop interactions in both engines.

Import review Retry/Edit and manual EverCraft invitation completion are ordinary utility actions and must reuse the shared tonal paint, active/hover and accessible focus states. Import review panels use the existing graphite browsing surface; printing and matched-line disclosures retain native semantics and at least 44px touch height, while meaningful warning and consequential confirmation states remain distinct. Overview card-role rows use quiet spacing, preserving the section boundary, layout, actual analysis and card art; native disclosure focus must be visible. Guest entry uses the same tonal fill and focus via the existing inline fallback token without changing its 50px pill geometry, provider-specific action appearance, sign-in behavior, guest routing, legal content or branding. Preserve all account and imported-deck state and test actual mobile/desktop routes in both engines.

Decklist quick-add suggestions use the existing `--ec-tonal-popover` surface and shared active control fill. Keep transparent one-pixel layout-preserving rules, native Add/Find selector, exact 370px anchored scroll geometry, 44px plus action and 36×50 preview art. Native focus and disabled/legality states remain separate. The source no longer keeps obsolete paint beneath later corrections; `tests/decklist-quick-add.browser.cjs` verifies computed actual rows as part of the existing interaction test.

The in-app address-migration invitation uses the shared tonal popover, active and ordinary control fills with transparent layout-preserving edges and 44px native actions. Its standalone-safe token fallbacks, exact fixed positioning, dock offset, link and genuine dismissal persistence are intentional; retain keyboard-only focus, existing copy, routing and local storage semantics. A valid prior dismissal receipt is permanent on that device/origin, including receipts from the former seven-day snooze. Recheck it before delayed presentation and after cross-tab dismissal or page restoration. The direct move page stays available; do not change the separate migration transaction or hide the invitation to pass a test.
