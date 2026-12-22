const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// Decklist card detail opens with an Apple Photos-style shared-element transition and closes back into its spot.
test("Decklist card detail uses a shared-element transition", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /function begin\(viewer\)/, "entry transition exists");
  assert.match(app, /decklist-shared-source-hidden/, "source spot is hidden while the card is in the viewer");
  assert.match(app, /viewer\.classList\.contains\("decklist-shared-viewer"\)\)\{navigate\(\);return;\}/, "close skips the drop so the card shrinks back");
  assert.match(app, /if\(reduced\.matches\|\|!card\.animate\)/, "Reduce Motion opens instantly");
  assert.match(css, /\.decklist-shared-source-hidden\{visibility:hidden!important\}/);
  assert.match(css, /\.viewer\.decklist-shared-transition \.scrim\{[^}]*blur\(10px\)/, "Decklist behind softens");
});
