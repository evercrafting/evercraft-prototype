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

test("Game Changer badge is the refined 18px gold pill matching NEW", () => {
  const pill = rule(grid + " \\.gc>\\.deck-card-indicators \\.ec-card-grid-gc");
  for (const decl of ["height:18px", "border-radius:999px", "border:1px solid rgba(205,185,140,.45)",
    "background:rgba(15,15,15,.86)", "color:#e6d3a3", "font-size:var(--ec-type-subhead)", "font-weight:var(--ec-weight-750)"]) {
    assert.ok(pill.includes(decl), "pill declares " + decl);
  }
});

test("Game Changer badge markup and list view behavior are unchanged", () => {
  assert.match(app, /<span class="ec-card-grid-gc" title="Game Changer"><span aria-hidden="true">GC<\/span><span class="vh">Game Changer<\/span><\/span>/);
  assert.match(css, /#listmain\[data-decklist-layout=list\] \.gc>\.deck-card-indicators\{display:none\}/);
});
