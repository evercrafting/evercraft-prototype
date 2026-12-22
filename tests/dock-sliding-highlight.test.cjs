const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// The bottom dock (Home, Decks, Explore, Forge, Cards) slides its existing selected
// highlight between destinations like the unified sliding segmented tabs, in about
// 250ms with ease, and switches instantly when Reduce Motion is on.
test("bottom dock has a sliding selected highlight", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /const RAIL="#dock \.cap\.tabs > \.cap-in"/, "dock slider targets the five-destination dock only");
  assert.match(app, /pill\.className="ec-dock-indicator"/, "dock slider creates the highlight pill");
  assert.match(app, /prefers-reduced-motion: reduce/, "dock slider checks Reduce Motion");
  assert.match(css, /#dock \.cap\.tabs>\.cap-in>\.ec-dock-indicator\{[^}]*transition:transform 250ms ease/, "highlight slides in 250ms ease");
  assert.match(css, /#dock \.cap\.tabs>\.cap-in>\.ec-dock-indicator\{[^}]*background:rgba\(var\(--chrome-accent-rgb\),\.16\)/, "highlight keeps the existing selected fill");
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\s*#dock \.cap\.tabs>\.cap-in>\.ec-dock-indicator\{transition:none\}/, "Reduce Motion switches instantly");
});
