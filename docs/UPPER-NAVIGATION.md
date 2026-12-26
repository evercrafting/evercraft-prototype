# Upper navigation and overlay paint

The installed Pages app keeps three planes: the existing app scroll pane, unfiltered foreground navigation, and the existing direct-body overlays/native dialogs. The four scrolling roots (Home, Library, Card Directory, New Releases) own an inert primary-header-frost paint element. At rest the header is matte charcoal; once scrolling content reaches it the same geometry uses dark smoked crystal glass over the **background only**. Tools keeps a charcoal header at every size. Deck Overview, Decklist, Analysis, Upgrades and Playtest use a shared compact contextual height and safe inset, with no duplicate installed offset. The five approved 3:2 art planes, deck dock and shared search appearance are unchanged.

## Rulers and compositing

- CSS owns shell-nav-safe, shell-nav-row, and shell-nav-border; legacy glass-bar offsets resolve from them so the scroll pane and navigation share a ruler. No header height, focus or destination changes on scroll.
- The current route uses data-shell-chrome. Existing passive, coalesced header scroll handling toggles the single scrolled state. The 16 px paint uses restrained saturation and tint; unsupported engines retain solid charcoal. The bar, icon/text row, controls, and artwork never get a filter or opacity from the header. The existing temporary visual-keyboard promotion applies a transform to foreground controls, independently of whether glass is visible.
- mountShellOverlay is the sanctioned local start path. It synchronously retires page material and appends direct-body siblings in original order; sheets still get their backdrop immediately before them. Direct relationships are part of existing CSS, scroll/inert locking and gesture code. Native dialog top layers and installed Social keep original mounting and ownership. A CSS first-paint guard and body/native-dialog observer remain for legacy clients and independently owned overlays.
- Shared sheets, drawer and card details use a pointer-inert material pseudo-element behind unfiltered content. A higher overlay, established viewer transitions and active sheet pulls suppress obsolete material sampling. The global and contextual bottom dock use the same background-only, pointer-inert `#capin::before` material; the actual dock and all navigation controls are unfiltered, including in the no-transparency fallback. Keep the glass budgets and dock safe-area geometry on this shared component, never on a control-bearing container. Notifications start with an immediate dark scrim, not whole-panel opacity animation. This prevents ghost content/labels behind the panel even if the compositor cannot sample that backdrop. The grip remains visible during pulls; dismissal remains transform-only. Title/actions and filter chips can wrap rather than hiding controls when text is enlarged in a narrow viewport.
- Adding a surface does not justify a new fixed host, scroll listener, keyboard handler or independently animated blur. Keep focus restoration, history, swipe and inert ownership in the existing feature, and preserve selector/printing/scanner/channel-specific details. Do not share authenticated test material, change permissions, or add dependencies for this shell.

## Acceptance

1. In actual rendered Chromium and WebKit at 320/390/430 px, confirm the five #450 paintings are unchanged at rest, no duplicate safe-area band on deck contextual headers, and no primary paint on Tools. Scroll in both directions and check the bar/dock don't move or resize; use measured pattern/foreground pixels in tests/upper-navigation-crystal.browser.cjs.
2. Verify real Notifications with synthetic photo/animated GIF, repeated open/swipe/close, reduced motion and accessible focus. The grip/text/photo remain crisp and don't fade during entry; no readable underlying Home chrome or cards show through.
3. Verify keyboard opening and viewport offset/scale without header reflow, overlay body mounting/native top layers, nested printing/filter/confirmation, Add Cards history/scroll, and card viewer gestures. Run existing synthetic tests, not real profiles or decks.
4. Verify matching installed shell/worker and natural upgrade and rollback in the same fixture profile. Live evidence and physical-device behavior are separate from the browser matrix.

Virtual compositor limit: this Linux WPE runner reports CSS backdrop support but can leave high-frequency background stripes unblurred even in an independent fixed backdrop probe. The checked dark tint/foreground separation remains safe in that case. Chromium pixel sampling verifies the 16 px filter visibly blurs the backdrop and leaves text pixel cores unchanged. Don't claim a physical iOS blur pass from CSS properties or a WPE screenshot.

## Layer order and ownership

These tokens name the existing bands rather than renumbering them. They are not permission to move independently owned Social surfaces into the Pages compositor.

| Plane | Existing order | Ownership |
| --- | ---: | --- |
| App content and artwork | normal flow | Only the scroll pane; no new stacking context |
| Navigation material | 19 | Inert app background paint, not the native status edge |
| Navigation controls | 20 | Sharp foreground; temporary independent keyboard paint only |
| Dock | 45 | Existing deck/primary dock, no geometry change |
| Card viewer / Add Cards | 60 / 65 | Existing gesture and history owners |
| Sheet scrim / sheet | 70 / 71 | Direct-body siblings in that order |
| Drawer scrim / drawer | 90 / 91 | Existing drawer focus and swipe owner |
| Scanner | 95 | Existing camera owner |
| Enlarged viewer / native status sampler | 1000 / 1100 | Existing fullscreen gesture plane / permanent installed-iPhone sample, no DOM paint or input |
| Native modal | browser top layer | User-agent ownership, not numerically reordered |

The foreground row and the dedicated material behind a sheet use local layer tokens, not these global bands. A local negative material index must remain inside its existing fixed/stacking parent; it is not a global portal.


## Native installed-iPhone status edge

An independent empty first-body box declares a solid charcoal color for native WebKit status sampling. It is fixed at the top center boundary, full viewport width, 12 CSS px tall, and never visible to pointer hit testing. Clipping its background to empty text means it paints no app pixels. Keep it present from the initial HTML through route/overlay transitions; do not attach it to a frosted header or a portal, add clearance, or turn it into a safe-area owner. Ordinary tabs and Android do not enable it. Native top-layer dialogs remain browser-owned.

WebKit chooses a solid scroll-edge extension only when the installed shell exposes a covered top inset. App CSS cannot force that native setting, nor read whether an existing icon retained a deprecated installation-time setting. Keep `viewport-fit=cover`, the absent default status-style override, and the existing visual viewport/keyboard policy. Actual installed-iPhone validation remains separate from virtual edge-hit and screenshot assertions.

## Shared dismissible header

Use the shared sheet chrome and grip row for new dismissible sheets. The handle is foreground, decorative, 36 by 4 CSS pixels inside a centered 22 px row that cannot move with wrapped headings or extra actions. A stationary title/controls row follows it; reserve a separate right-aligned 44 px minimum close target. Long titles wrap without changing the grab alignment. Scroll only the sibling content region and apply safe-area space at existing frame boundaries; never blur the grip or foreground to hide stacking bugs.

Use the existing shared downward-pull controller for body sheets and (with that dialog's existing close callback) equivalent native deck selectors. Preserve native focus and the top layer; don't invent a secondary scrim or change card gesture thresholds. Feed browsing and card viewers keep their existing return and gesture ownership. Routine primary deck actions use the shared graphite action variant; keep consequential and destructive treatments distinct.

The native deck selector, floating notices, and the local Add Cards header controls inherit the same inactive material rule. A dismissible viewer with active controls tracks the finger with translation without scaling those controls; the enlarged artwork-only stage may still scale.


## Floating icon control

Use `ec-floating-control` for independent dismiss X, contextual Back, floating deck return, and viewer previous/next buttons. Keep the existing semantic button or anchor and route callback. Put only the existing rounded icon inside; the component owns the 44 px target, 18 px glyph, smoked circle, press scale, reduced-motion fallback and keyboard focus. It does not own positioning or gesture state. Social's existing versioned close controls share these styles through scoped compatibility selectors. Inline navigation, tab rows, filtering, and remove actions are unaffected.

The global drawer's shared background-only material uses the established dense `.94` smoke tint to maintain legible foreground on WebKit even if blur compositing differs. Profile entry paint uses the ordinary shared tonal utility role. Do not change its single native scrollport, stationary official wordmark, fixed stacking, presence or dock behavior when altering chrome. Confirm actual drawer scroll, navigation and both engines with the Settings/menu route regression.

## Permanent popup identity

The owner approved the native selection menu's quality as inspiration. EverCraft's own small action menus now use the original shared graphite-glass palette (`--ec-popup-*`), one neutral diffuse highlight, rounded compact corners, and a brief, interruption-safe scale/opacity transition (180 ms open / 140 ms close). A small popup must not use a card-relative bottom anchor when the existing menu is anchored to the dock. Native selects stay native; do not reproduce their proprietary UI or replace semantics. Existing larger sheets, search popovers and Social dialogs reuse the palette with their own established mount, scrolling, focus, geometry and swipe behavior; dense sheets retain opaque fallbacks. Use only a paint-only blur, with reduced-motion/transparency support; no live filter on the text, stacked shadows, white flashes, card movement or animated blur. The card viewer artwork, full-screen workspaces, native menu controls, dock and immersive chat view are independent and keep their approved treatments. Preserve action order, destructive semantics, keyboard focus and gesture endpoints. New app-owned popups must use the shared palette/motion instead of local menu styling.

## Permanent card-viewer top chrome contract

Card detail (Home/Discovery/Directory/New Releases and lookup flows), the deck
viewer (including Deck Edit), and fullscreen use the same safe-area-relative
X and centered grip anchors. Detail sheets reserve their card-specific viewport
frame; do not clamp that frame back to the old variable-height utility sheet.
The grip glyph retains the same position whether the learned-swipe hint is
present or not. Keep the existing detail sheet hint-free; the existing viewer
and fullscreen hint remain available until learned. Never attach the X or grip to the zooming artwork or add a
second entrance transform/fade. On detail-to-fullscreen entry, the source pair
stops painting and hit testing synchronously and the fullscreen pair is visible
at its resting geometry from the first artwork frame. On committed dismissal
only the artwork travels, outgoing chrome is absent, and the source pair
resumes ownership after the full viewer stops painting. Preserve the existing
drag/cancel, exact printing, artwork readiness, keyboard focus, and scroll
restoration. Utility sheets and unrelated navigation keep their own geometry.
The additive card-chrome unit regression and held real-frame mobile viewer
journey enforce this contract (including repeated opens and return).
