const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const css = readFileSync("styles.css", "utf8");

test("Decklist grid uses balanced tightened gutters and uniform 146/204 frames", () => {
  assert.match(css, /--ec-card-grid-ratio:146 \/ 204;/);
  assert.match(css, /--ec-card-grid-gap:clamp\(8px,2\.25vw,10px\);/);
  assert.match(css, /--ec-card-grid-gutter:clamp\(8px,2\.2vw,10px\);/);
  assert.match(css, /#listmain\[data-decklist-layout=grid\] \.decklist-browse :is\(\.grid,\.tk-grid\)/);
});

test("Decklist top badge lane is scoped per 3-card row, never the entire section", () => {
  assert.doesNotMatch(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.grid:has\(>\.gc>:is\(\.newtag,\.qb,\.flag\)\)>\.gc\{padding-block-start:19px\}/,
    "Top badge padding must not apply to every row in the section"
  );
  assert.match(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.grid>\.gc:nth-child\(3n\+1\):is\(:has\(>:is\(\.newtag,\.qb,\.flag\)\)/
  );
  assert.match(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.grid>\.gc:nth-child\(3n\+1\):is\(:has\(>\.flag\)/
  );
});

test("Empty Decklist card indicator tracks collapse so rows stay tightly spaced", () => {
  assert.doesNotMatch(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.gc\{[^}]*grid-template-rows:auto 18px;/,
    "Empty indicator row must not unconditionally reserve 18px on every card"
  );
  assert.match(
    css,
    /#listmain\[data-decklist-layout=grid\] #decklist-results \.gc>\.deck-card-indicators:not\(:has\(>:not\(\[hidden\]\)\)\)\{\s*display:none;\s*\}/
  );
});
