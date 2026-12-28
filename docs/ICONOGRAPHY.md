# EverCraft application icons

Use the existing `m` registry in the Pages shell, not copied SVG strings or a new icon package. This is for interface glyphs, not launcher assets, EverCraft marks, card art, mana, provider logos, or protected Social status colors.

| Meaning | Registry key |
| --- | --- |
| Home / Decks / Explore / Forge / Cards | `home` / `decks` / `compass` / `forge` / `cards` |
| New Releases / Social / Collections | `spark` / `people` / `collection` |
| New Deck / Import Deck / Share EverCraft | `newd` / `imp` / `share` |
| Rules / Commander Brackets / EverCraft Score | `book` / `brackets` / `gauge` |
| Analysis / Upgrades | `bars` / `chart` |
| Settings / Help & Feedback / Notifications | `gear` / `help` / `bell` |
| Search / Filters / Scanner | `search` / `filters` / `scan` |
| Grid / List / Purchase / Sign Out | `grid` / `list` / `tcg` / `out` |

Decks depicts two portrait backs with a centered motif; Cards depicts a single face with a picture and text lines. Keep Layers for literal layers, including Stack and printing actions, and use the scanning frame for scanning instead of replacing standalone capture/photo actions. Collections uses the library glyph when the existing private feature is adopted; an icon must not expose it or introduce a route.

Forge uses the approved asymmetric anvil on its 64-unit canvas at stroke 4.5. The Settings wrench is unchanged.

Use the 24-unit round-outline canvas (1.85-unit nominal stroke), 24 CSS px in primary navigation and 18–20 px for compact secondary actions. These are glyph sizes, not hit areas; interactive chrome needs a minimum 44×44 CSS px target. Unsupported action/state must not be communicated by a glyph alone. Decorative SVG is hidden from accessibility and nonfocusable; the labeled enclosing link or button owns focus and selection state.

Use existing ivory and silver-gray navigation tokens, the shared glacier-blue information and emerald success tokens, and the existing destructive red. Keep the floating dock geometry and smoked-glass material; apply no glyph translation or scaling on press. Default glyph feedback is 180 ms; honor reduced motion and forced colors. Preserve existing feature-specific animation and Magic semantics. Reuse this mapping for separately owned surfaces without altering their release boundaries.

Browser regression: `node tests/premium-iconography.browser.cjs` and `ENGINE=webkit node tests/premium-iconography.browser.cjs`. Tests exercise actual Home navigation, Explore, Directory, scanner entry, drawer and Settings, and assert glyph geometry, representative semantic shapes and touch sizes. The shell pins the exact app and CSS; verify the same-profile installed update and rollback before Pages release.

Home, Commander Brackets Guide, and the Score Guide use the exact Lucide paths for [Castle](https://lucide.dev/icons/castle), [Chart No Axes Column Increasing](https://lucide.dev/icons/chart-no-axes-column-increasing), and [Gauge](https://lucide.dev/icons/gauge), respectively, in the existing shared canvas and colors. Their ISC notice is included in the bundle; no external icon library is fetched at runtime.

Explore destination tiles use the compact three-across standard (54–62 CSS px, about 60 px at 390 px viewport width; 52 px on short landscape screens). Labels and outline glyphs use the flat EverCraft Silver White highlight `#ECECEE` for legibility; retain the matte charcoal tile, approved paths, cinematic artwork and press motion. Center incomplete rows and keep the last row scrollable above Close. New destinations use these same dimensions and the shared label/ink treatment, not a new tile size or accent.
