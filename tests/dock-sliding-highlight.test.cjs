const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// The bottom dock (Home, Decks, Explore, Forge, Cards) slides its existing selected
// highlight between primary and deck destinations like the unified sliding segmented tabs, in about
// 250ms with ease, and switches instantly when Reduce Motion is on.
test("bottom dock has a sliding selected highlight", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /const RAIL="#dock \.cap:not\(\[hidden\]\) > \.cap-in"/, "one shared slider targets both visible navigation docks");
  assert.match(app, /a:not\(\.home\),button/, "commander thumbnail is not a tab");
  assert.match(app, /nextContext!==context/, "reset geometry on a primary/deck or deck identity change");
  assert.match(app, /if\(!child.classList.contains\("ec-dock-indicator"\)\)child.remove\(\)/, "retain the same indicator across navigation redraws");
  assert.match(app, /progress>=1\|\|reduce\(\)\)\{settle\(pill,g\);return;\}/, "bounded frame motion settles and stops");
  assert.match(app, /deadline=setTimeout\(\(\)=>\{if\(generation===epoch&&pill.isConnected\)settle\(pill,g\);\},250\)/, "render starvation cannot leave the highlight behind");
  assert.match(app, /\(performance\.now\(\)-start\)\/250/, "250ms motion duration");
  assert.match(app, /pill\.className="ec-dock-indicator"/, "dock slider creates the highlight pill");
  assert.match(app, /prefers-reduced-motion: reduce/, "dock slider checks Reduce Motion");
  assert.match(css, /#dock \.cap>\.cap-in>\.ec-dock-indicator\{[^}]*transition:transform 250ms ease/, "highlight slides in 250ms ease");
  assert.match(css, /#dock \.cap>\.cap-in>\.ec-dock-indicator\{[^}]*background:rgba\(var\(--chrome-accent-rgb\),\.16\)/, "highlight keeps the existing selected fill");
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\s*#dock \.cap>\.cap-in>\.ec-dock-indicator\{transition:none\}/, "Reduce Motion switches instantly");
});
