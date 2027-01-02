const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const css = readFileSync("styles.css", "utf8");
const app = readFileSync("app.js", "utf8");
const grid = "#listmain\\[data-decklist-layout=grid\\] #decklist-results";
const rule = selector => {
  const match = css.match(new RegExp(selector + "\\{([^}]*)\\}"));
  assert.ok(match, "rule exists: " + selector);
  return match[1];
};

test("Decklist grid Game Changer badge sits bottom-left in NEW's exact spot", () => {
  const gc = rule(grid + " \\.gc>\\.deck-card-indicators:has\\(>\\.ec-card-grid-gc\\)");
  const nw = rule(grid + " \\.grid \\.gc>\\.newtag");
  assert.match(gc, /position:absolute/);
  assert.match(gc, /inset:auto auto 10px 6px;/, "GC uses NEW's bottom-left inset");
  assert.match(nw, /inset:auto auto 10px 6px;/, "NEW stays fixed at bottom-left");
  assert.doesNotMatch(css, /\.gc:has\(>\.flag\)>\.deck-card-indicators:has\(>\.ec-card-grid-gc\)/, "old top-left flag offset is gone");
  assert.doesNotMatch(gc, /inset:6px auto auto 6px/, "GC no longer sits over the card name at top-left");
});

test("Game Changer + NEW: GC stacks directly above NEW without moving NEW", () => {
  const stacked = rule(grid + " \\.gc:has\\(>\\.newtag\\)>\\.deck-card-indicators:has\\(>\\.ec-card-grid-gc\\)");
  // NEW: bottom 10px, height 18px, plus a 4px gap => GC bottom 32px.
  assert.match(stacked, /bottom:32px;/);
  assert.doesNotMatch(stacked, /(^|;)\s*(top|left|inset):/, "stacking only lifts GC");
  const nw = rule(grid + " \\.grid \\.gc>\\.newtag");
  assert.match(nw, /height:18px;/);
  assert.doesNotMatch(css, /\.gc:has\([^)]*ec-card-grid-gc[^)]*\)>\.newtag/, "no rule moves NEW because of the GC badge");
});

test("Decklist grid Game Changer badge is the one-line card-viewer-style Game Changer pill", () => {
  const sel = ":root body #app " + grid + " \\.gc>\\.deck-card-indicators \\.ec-card-grid-gc";
  const finalPill = [...css.matchAll(new RegExp(sel + "\\{([^}]*)\\}", "g"))].map(m => m[1]).filter(body => body.includes("background:")).at(-1);
  for (const decl of ["height:18px", "border-radius:9px", "border:0", "white-space:nowrap",
    "background:linear-gradient(rgba(244,91,36,.16),rgba(244,91,36,.16)),#101010", "color:#ff9a6c",
    "font-family:var(--font)", "font-size:var(--ec-type-deck-gc-badge)", "font-weight:var(--ec-weight-600)"]) {
    assert.ok(finalPill.includes(decl), "visible decklist pill declares " + decl);
  }
  assert.doesNotMatch(finalPill, /#f45b24|white-space:normal/, "no solid orange fill and no two-line wrap");
  assert.match(css, /--ec-type-deck-gc-badge:9\.5px;/, "approved 9.5px badge token");
  // The card viewer pill keeps its own style.
  assert.match(css, /\.viewer \.card-panel-market > \.gcword\{[^}]*background:rgba\(244,91,36,\.16\);color:#ff9a6c/);
  assert.doesNotMatch(finalPill, /#e6d3a3|#cdb98c/, "no beige/gold badge colors");
  assert.match(css, /@media \(min-width:768px\)\{\s*:root body #app #listmain\[data-decklist-layout=grid\] #decklist-results \.gc>\.deck-card-indicators:has\(>\.ec-card-grid-gc\)\{\s*inset:auto auto 15px 8px;/, "desktop pill sits inside the bottom-left corner, level with the dots");
  assert.match(css, /#listmain\[data-decklist-layout=grid\] #decklist-results \.ec-card-grid-gc > \.ec-gc-full\{display:inline\}/, "decklist grid shows the full Game Changer words");
  assert.match(css, /#listmain\[data-decklist-layout=grid\] #decklist-results \.ec-card-grid-gc > \.ec-gc-abbr\{display:none\}/, "decklist grid hides the GC abbreviation");
  assert.match(css, /\.ec-card-grid-gc > \.ec-gc-full\{display:none\}/, "other grids keep the compact GC");
});

test("Game Changer badge markup and list view behavior are unchanged", () => {
  assert.equal(app.split('<span class="ec-card-grid-gc" title="Game Changer"><span class="ec-gc-abbr" aria-hidden="true">GC</span><span class="ec-gc-full" aria-hidden="true">Game Changer</span><span class="vh">Game Changer</span></span>').length - 1, 2, "initial render and policy refresh use the same badge markup");
  assert.match(app, /<span class="vh">Game Changer<\/span><\/span>/, "accessible Game Changer label kept");
  assert.match(css, /#listmain\[data-decklist-layout=list\] \.gc>\.deck-card-indicators\{display:none\}/);
});
