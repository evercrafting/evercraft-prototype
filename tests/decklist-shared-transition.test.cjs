const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

test("Decklist detail uses one unclipped, short artwork flight", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  const motion=app.slice(app.indexOf("/* Decklist card detail: a single unclipped"),app.indexOf("/* Unified segmented sub-navigation"));
  assert.match(motion, /function begin\(viewer\)/);
  assert.match(motion, /decklist-shared-source-hidden/);
  assert.match(app, /viewer\.classList\.contains\("decklist-shared-viewer"\)\)\{navigate\(\);return;\}/);
  assert.match(motion, /reduced\.matches\|\|!card\.animate/);
  assert.match(motion, /viewer\.append\(art\)/, "bitmap is outside the clipped carousel");
  assert.match(motion, /OPEN_MS=240,CLOSE_MS=210/);
  assert.match(motion, /rectOf\(previous\?\.art\|\|card\)/, "interruptions reverse from the currently painted rect");
  assert.match(motion, /state!==s\|\|s\.motion!==motion/, "stale completion cannot retire a newer animation");
  assert.match(motion, /if\(state&&state\.viewer===document\.querySelector\("\.viewer"\)\)restore\(\);\s*return baseRd/, "restore source before native focus restoration");
  assert.match(css, /\.decklist-shared-source-hidden\{visibility:hidden!important\}/);
  assert.match(css, /\.viewer > \.decklist-shared-flight\{[^}]*position:fixed[^}]*pointer-events:none/);
  assert.doesNotMatch(css, /\.viewer\.decklist-shared-transition \.scrim\{[^}]*backdrop-filter/);
  assert.match(motion,/bridge\(card,art\);\s*flight\(/,"opaque destination is mounted before flight");
  assert.match(motion,/slot\.hi\.decode\(\)/,"decode the actual destination image");
  assert.match(motion,/motion\.handoffFrame=requestAnimationFrame\(\(\)=>\{\s*motion\.handoffFrame=requestAnimationFrame/);
  assert.match(app,/if\(e\.key!==s\)e\.decklistArtworkBridge\?\.release\(\)/,"recycled slot releases exact-face fallback");
  assert.match(css,/\.decklist-artwork-bridged:not\(\[data-decklist-artwork-ready\]\) > \.hi\{\s*visibility:hidden!important/);
  assert.match(css,/\.viewer\.decklist-shared-viewer \.slot \.slide:not\(\.decklist-shared-art-hidden\)\{transition-property:transform\}/,"handoff cannot trigger carousel opacity transition");
  assert.match(css,/\.viewer\.decklist-shared-viewer \.card-detail-panel::before\{\s*background:var\(--ec-glass-sheen\),rgb\(var\(--ec-glass-rgb\)\)/);
});
