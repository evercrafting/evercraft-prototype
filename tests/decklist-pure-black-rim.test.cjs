const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const css = readFileSync("styles.css", "utf8");
const directoryRim = css.match(/\.directory-card-art\{\s*box-shadow:([^;]+);\s*\}/);

test("Decklist canvas is pure black", () => {
  assert.match(css, /#listmain\{--ec-decklist-surface:#000000\}/);
  assert.match(css, /#listmain #decklist-results \.grid\{--ec-card-grid-fill:#000000\}/);
});

test("Every Decklist grid card frame, including Tokens, carries the Card Directory hairline rim and drop shadow", () => {
  const directory = css.match(/\.cards-page \.directory-results\.directory-grid>\.fitem-row>\.directory-card>\.directory-card-art\{\s*box-shadow:([^;]+);/);
  assert.ok(directory, "Card Directory hairline rim rule exists");
  assert.equal(directory[1].trim(), "0 0 0 1px rgba(255,255,255,.22),0 10px 22px rgba(0,0,0,.9),0 2px 6px rgba(0,0,0,.7)");
  const decklist = css.match(/#listmain\[data-decklist-layout=grid\] \.decklist-browse :is\(#decklist-results \.gc>\.open,\.tk-img\)\{\s*box-shadow:([^;]+);/);
  assert.ok(decklist, "Decklist card frame rim rule exists");
  assert.equal(decklist[1].trim(), directory[1].trim(), "Decklist rim matches the Card Directory rim exactly");
});
