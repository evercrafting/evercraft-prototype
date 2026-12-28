const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// List/grid view switchers (Library beside "Decks", Card Directory and the other card
// layout switchers, Decklist options Grid/List) use the premium sliding segmented-control
// pill, and the Decklist section tabs slide one underline between sections.
test("list/grid view switchers share the sliding segmented pill", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /const RAIL="[^"]*\.library-layout-switch,\.directory-layout,\.decklist-option-view"/, "segmented slider also drives the view switchers");
  assert.match(css, /:root:root :is\(\.library-layout-switch,\.directory-layout,\.decklist-option-view\)>\.ec-seg-indicator\{[^}]*transition:transform 220ms/, "view switcher pill glides");
  assert.match(css, /:root:root :is\(\.library-layout-switch,\.directory-layout,\.decklist-option-view\)>\.ec-seg-indicator\{[^}]*background:var\(--ec-segment-fill,#2a2a2a\)/, "view switcher pill uses the scoped brand fill with the original neutral Deck Edit fallback");
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\s*:root:root :is\(\.library-layout-switch,\.directory-layout,\.decklist-option-view\)>button\{transition:none\}\s*:root:root :is\(\.library-layout-switch,\.directory-layout,\.decklist-option-view\)>\.ec-seg-indicator\{transition:none\}/, "Reduce Motion switches view switchers instantly");
});

test("Decklist section tabs slide one underline and scroll smoothly", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /line\.className="ec-jump-indicator"/, "section tabs create the sliding underline");
  assert.match(css, /#listmain \.jump>\.ec-jump-indicator\{[^}]*transition:transform 250ms ease,width 250ms ease/, "underline slides and adjusts width in 250ms ease");
  assert.match(css, /#listmain \.jump:has\(>\.ec-jump-indicator\[data-ready="1"\]\)>button\.on::after\{display:none\}/, "per-tab underline is replaced only once the sliding underline is ready");
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{#listmain \.jump>\.ec-jump-indicator\{transition:none\}\}/, "Reduce Motion moves the underline instantly");
  assert.match(app, /function decklistScrollBehavior\(\)\{\s*return matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\?"instant":"smooth";/, "tapping a section scrolls smoothly, instantly with Reduce Motion");
});
