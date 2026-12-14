# Final Five primary artwork

These are the exact owner-approved 1674 × 1116 master compositions. No crops, padding, stretching, sharpening, retouching, gradients, duplicated artwork or animation are applied to the image. The previous approved sets remain in version history and rollback artifacts.

| Route | Painting | Original PNG SHA-256 |
| --- | --- | --- |
| Home | Mountain Kingdom | `d408438b68314ea01f1c5409c5fd4ab026049885144fb5aa5e49a770f54f3e92` |
| New Releases | Voyager | `15823321af4690052ec8b4f040e15a490469d75101170047a26167841ab11de0` |
| Card Directory | Forgotten Realm | `2555cc6a59d01731e31eb2ba6c6c9bc2b8ce284c424541f9d185679f204188b7` |
| Library | Golden Athenaeum | `b0ffb6cbadddc500095fa12cafa53e075aec3fcea2742afb1eb321044621cbe2` |
| Tools | Eternal Forge | `151459a2f6f6794188c9c5578c33101c472b22613a56394a9e8c9ccd7503f422` |

Delivery WebP sizes are 888 × 592 and 1290 × 860 (quality 92 and 94), and 1674 × 1116 lossless (decoded RGB identical to the approved master). Responsive selection sends the full lossless size only when display width and density justify it. The active banner is the only high-priority painting. The installed shell caches the five compact renditions; timed idle work prewarms at most one bounded mobile image at a time, respects Save-Data, and doesn't block startup. Existing Pages service worker slot, fallback, and rollback are reused.

## Acceptance

- All five main routes share one ordinary in-flow image, the same full app width and 3:2 proportions, immediately below the safe-area navigation. Scroll naturally moves art behind the unchanged foreground chrome. No additional filter, overlay, pinning, snap point, parallax or fake extension.
- Titles and controls follow the artwork directly. Keep the Home greeting, New Releases eyebrow, Library title and access to all tools. Preserve standard native deck/catalog/release search and route restoration, keyboard focus, and sharp foreground during overlays.
- Capture actual artwork at 320, 390 and 430 px in Chromium and WebKit. Verify Tools at standard widths fits without a scroll range and naturally scrolls when controls do not fit (small screen, zoom, expanded credits).
- Verify first paint, actual native asset dimensions, matching worker and shell, and upgrade/rollback with preserved saved state. Physical-device acceptance and exact Pages publication are separate from browser verification.
