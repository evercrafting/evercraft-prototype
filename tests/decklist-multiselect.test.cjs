const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// Decklist multi-select: selected cards show a check circle (the old inset outline was
// hidden under the card art), and the "N selected" / Remove / Done row is one aligned toolbar.
test("Decklist multi-select shows a check circle and an aligned selection bar", () => {
  const css = readFileSync("styles.css", "utf8");
  assert.match(css, /#decklist-results \.gc\.decklist-selected::after\{[^}]*border-radius:50%[^}]*animation:decklist-select-check-in/, "selected cards get an animated check circle");
  assert.match(css, /#decklist-results \.gc\.decklist-selected::before\{[^}]*box-shadow:inset 0 0 0 2px var\(--chrome-accent\)/, "selected cards get a ring drawn above the art");
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\s*#decklist-results \.gc\.decklist-selected::after\{animation:none\}/, "Reduce Motion is instant");
  assert.match(css, /#listmain \.decklist-selection-bar>span\{\s*flex:1;display:flex;align-items:center;align-self:stretch;line-height:(?:1|var\(--ec-leading-x1\));/, "the selected count is centered on the buttons' level");
  const app = readFileSync("app.js", "utf8");
  assert.match(app, /id="decklist-selection" hidden><span role="status">0 selected<\/span>/, "selection bar markup is unchanged");
});
