const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const css = readFileSync("styles.css", "utf8");
const app = readFileSync("app.js", "utf8");

test("Decklist grid uses identical row/column gaps and uniform 146/204 frames with zero outer badge lanes", () => {
  assert.match(css, /--ec-card-grid-ratio:146 \/ 204;/);
  assert.match(css, /--ec-card-grid-gap:clamp\(8px,2\.25vw,10px\);/);
  assert.match(css, /--ec-card-grid-gutter:clamp\(8px,2\.2vw,10px\);/);
  assert.match(css, /#listmain\[data-decklist-layout=grid\] #decklist-results \.grid\{\s*column-gap:var\(--ec-card-grid-gap\);row-gap:var\(--ec-card-grid-gap\);/);
  assert.doesNotMatch(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.grid[^}]*padding-block-start:19px/,
    "No outer top badge padding lane may push Decklist rows apart"
  );
  assert.match(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.gc\{[^}]*padding-block-start:0;/
  );
});

test("Decklist NEW badge overlays bottom-left corner with dark green-accent pill", () => {
  assert.match(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.grid \.gc>\.newtag\{[^}]*inset:auto auto 10px 6px;[^}]*color:#4ade80;/
  );
});

test("Foil sparkles are hidden on Decklist grid and rendered in Card Viewer Change printing row", () => {
  assert.match(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.gc>\.deck-card-indicators :is\(\.grid-finish,\.ec-card-print-sparkle\)\{\s*display:none!important;\s*\}/
  );
  assert.match(app, /function viewerFinishSparkle\(finish\)/);
  assert.match(app, /card-panel-finish">'\+finishSparkle\+o\(finish\)/);
});
