const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// Decklist options stays open while choosing Grid/List, Group by or Sort by; Advanced Search is removed.
test("Decklist options stays open after a choice and drops Advanced Search", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.doesNotMatch(app, /decklist-advanced/, "Advanced Search entry and action are removed");
  const layout = app.slice(app.indexOf('I["decklist-layout"]=function'), app.indexOf("function decklistArtworkInformation"));
  assert.doesNotMatch(layout, /K\(/, "Grid/List keeps the options sheet open");
  const organize = app.slice(app.indexOf("function changeDecklistOrganization"), app.indexOf('I["decklist-set-group"]'));
  assert.match(organize, /if\(!sheet\)K\(false,false\);/, "Group by / Sort by keep the open options sheet");
  assert.match(app, /function syncDecklistOptionSheet\(/, "open sheet is updated in place so the pill and checks animate");
  assert.match(css, /@keyframes decklist-option-check-in/, "chosen check animates in");
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\s*\.decklist-option-sheet \.decklist-option-rows button\{transition:none\}/, "Reduce Motion is instant");
});
