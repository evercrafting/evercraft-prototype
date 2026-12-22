const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

// Decklist sections expand and collapse with an Apple-style 250ms ease height glide and
// card fade, the header chevron rotates smoothly, and Reduce Motion keeps it instant.
test("Decklist sections glide open and closed, instantly with Reduce Motion", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  assert.match(app, /function decklistSectionGlide\(t,closed,instant\)\{/, "sections use the shared glide");
  assert.match(app, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\)\{decklistSectionSettle\(t,closed\);return\}/, "Reduce Motion settles instantly");
  assert.match(app, /\{duration:250,easing:"ease"\}/, "glide lasts 250ms with ease");
  assert.match(app, /kf\(closed\?0:full,closed\?0:1,closed\?0:full\)/, "cards fade out on collapse and in on expand");
  assert.match(app, /decklistSectionGlide\(t,s,instant\),b\.closed\[e\]=s,/, "header taps glide and keep the collapsed state");
  assert.match(app, /if\(b\.closed\[section\]\)Ri\(section,true\);/, "section tab jumps open a collapsed section at once");
  assert.match(app, /decklistSectionGlide\(section,close&&!b\.q\.trim\(\)\);/, "Expand all / Collapse all glide");
  assert.match(css, /\.dsec-h svg\{[^}]*transition:transform \.25s ease\}/, "chevron rotates in 250ms ease");
  assert.match(css, /\.dsec-h\[aria-expanded="false"\] svg\{transform:rotate\(-90deg\)\}/, "chevron follows aria-expanded so it turns as the glide starts");
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\*\{animation:none!important;transition:none!important\}\}/, "Reduce Motion disables the chevron transition");
});
