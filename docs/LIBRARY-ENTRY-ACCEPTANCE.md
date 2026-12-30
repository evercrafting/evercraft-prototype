# Personal Library entry and platform input acceptance

Keep one exact cover per Library tile with the commander name, mana, deck name, existing status/count/score/bracket/value and artwork credit in the lower-left stack. Last Opened, pin and menu stay upper-right. Home’s featured deck layout and all five primary artwork assets are unchanged. All five primary pages share one lower-left caption baseline, main heading size and localized scrim; Home keeps its personalized greeting, and Directory and Tools retain their original title animation. The possessive Library heading now overlays the lower-left of the original 3:2 Golden Athenaeum, with the possessive name as the smaller line and Library as the strong line. The gradient is applied only at the lower-left and title no longer takes a separate band. New Releases has the same layout on Voyager, with the calendar opposite and Search New Releases remaining full width below the art. Only WHAT’S NEXT animates on true page entry (340 ms, opacity and 5 px rise); tabs, search/filter and release rerenders do not restart it. Reduced motion skips it.

## Library interaction

The shared search material stays mounted, enabled and stationary alongside the real Sort control. Tapping the magnifier or field focuses the existing native input directly. No delayed opening, duplicate field, or custom keyboard appears. Filtering/sorting still includes decks beyond the rendered batch; same-result typing leaves the first-page cover nodes and decoded images mounted. Subsequent pages retain the query, pin order, and existing actions. Prioritized first covers remain eager; optional manifest and speculative cover/card warmup run only when the actual Library is still mounted.

Minimum QA: 320 and 390px Chromium and WebKit, real touch and hardware-style focus, cold load and warm dock re-entry, long name/artist, cover layers, sorting, deep result and capacity checks. Verify exact shell/worker, no storage schema changes, and same-profile rollback before the native Pages release.

## Platform accessory audit

Card Directory, New Releases, Personal Library, Decklist and Add Cards use native search inputs. The discovery deck selector uses one native search field; the exact printing picker itself has native filter controls rather than a second search field. Installed Social search and lookup are native text inputs; the conversation composer is a separate native textarea. The in-place deck title uses editable text and an in-app Save button rather than an alternate input. There is no app-owned Previous/Next/Done keyboard strip on these routes. The existing viewport handlers fit occluded sheets or keep header controls sharp; leave shared compositor/overlay behavior in its designated release lane.

The [HTML Standard](https://html.spec.whatwg.org/multipage/interaction.html#input-modalities:-the-enterkeyhint-attribute) defines `enterkeyhint` as a hint for the virtual Enter key label, not control of a browser accessory. WebKit tracks the native iOS Safari Accessory Bar's Previous/Next behavior in [203292](https://bugs.webkit.org/show_bug.cgi?id=203292) and [242060](https://bugs.webkit.org/show_bug.cgi?id=242060). Apple's [`inputAccessoryView`](https://developer.apple.com/documentation/uikit/uiresponder/inputaccessoryview) is for native UIKit responders, not DOM inputs in this PWA. The observed strip is consistent with the platform accessory, not something EverCraft should hide using programmatic blur, readonly tricks, viewport overlays or custom keyboards. Simulated WebKit viewport and hardware-focus QA do not represent physical iPhone keyboard checks.

## Compact list density (Dec 29, owner reference: Vincent)

At ordinary phone widths the list card is 116 CSS px (the owner's Vincent
screenshot). The pinned role is intentionally larger, 144px. Below 360px,
the common 136px/164px roles accommodate a second title line. All rows in
one role and viewport share height, art and options rails, title baseline,
and credit baseline, with no height change when prices or analysis arrive.
Full title, commander and artist credit remain available in accessible text
and the deck's existing details. The actual portrait fallback is contained,
not cropped or stretched. Gallery and Home are not altered.

The append-only `library-compact-density.browser.cjs` checks real saved
analysis, mixed statuses and quote-backed prices, long labels, all rendered
rows including non-fixture decks, the latest-opened role, no overlap, and
the related bounded visual targets. A fixture containing only clones with
the same score or missing prices does not establish compact-list acceptance.
