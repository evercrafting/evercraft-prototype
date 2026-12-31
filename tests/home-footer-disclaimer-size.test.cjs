const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const css = readFileSync("styles.css", "utf8");
const js = readFileSync("app.js", "utf8");
// Typography standard (Dec 28, 2026): sizes come from --ec-type-* tokens; readable text is never below 13px.
const tokens = Object.fromEntries([...css.matchAll(/(--ec-type-[a-z0-9-]+)\s*:\s*([\d.]+)px/g)].map(m => [m[1], parseFloat(m[2])]));
const rem = value => {
  const t = /^var\((--ec-type-[a-z0-9-]+)\)$/.exec(value.trim());
  if (t) { assert.ok(tokens[t[1]] != null, "unknown type token " + t[1]); return tokens[t[1]]; }
  const m = /^([\d.]+)rem$/.exec(value.trim());
  assert.ok(m, "expected a rem length or type token, got " + value);
  return parseFloat(m[1]) * 16;
};

test("Home legal disclaimer uses a compact legal-footer size (13-15px), smaller than body copy", () => {
  const rule = css.match(/(?:^|\n)\.evercraft-page-notices\{([^}]*)\}/)?.[1];
  assert.ok(rule, "missing .evercraft-page-notices rule");
  const size = rule.match(/(?:^|;)font-size:([^;]+)/)?.[1];
  const line = rule.match(/(?:^|;)line-height:([^;]+)/)?.[1];
  assert.ok(size, "disclaimer notices must set their own font-size");
  const px = rem(size);
  assert.ok(px >= 13 && px <= 15, "disclaimer font-size " + px + "px outside 13-15px (typography standard minimum 13px)");
  assert.ok(px < tokens["--ec-type-body"], "disclaimer must be smaller than body copy");
  assert.ok(line && (line.trim() === "var(--ec-leading-x1-45)" || (parseFloat(line) >= 1.4 && parseFloat(line) <= 1.5)), "balanced line-height, got " + line);
  // The brand row and copyright keep their own sizes; the panel base size is unchanged.
  assert.match(css, /\.screen > \.evercraft-footer-panel\{[^}]*font-size:var\(--ec-type-body\);line-height:var\(--ec-leading-x1-36\);/);
  assert.match(css, /\.evercraft-footer-line b\{[^}]*font-size:var\(--ec-type-body\)/);
  assert.match(css, /\.evercraft-footer \.evercraft-footer-copyright\{[^}]*font-size:var\(--ec-type-caption\)/);
  assert.match(css, /body\{[^}]*font-size:var\(--ec-type-body\)/);
});

test("Home legal disclaimer copy and links are unchanged", () => {
  const footer = js.slice(js.indexOf("function appendEverCraftFooter("), js.indexOf("// A redraw may preserve"));
  assert.match(footer, /if\(route!=="home"\)return;/);
  assert.match(footer, /<p class="evercraft-footer-notice">/);
  assert.match(footer, /Wizards of the Coast <a href="https:\/\/company\.wizards\.com\/en\/legal\/fancontentpolicy">Fan Content Policy<\/a>/);
  assert.match(footer, /<p class="evercraft-footer-source">/);
  assert.match(footer, /Prices are subject to change/);
  assert.match(footer, /<b>EverCraft™<\/b>[\s\S]*Legal &amp; Credits/);
});

test("Every link or button inside the Home legal disclaimer inherits the disclaimer font-size and line-height", () => {
  // The Scryfall credit is <a class="link">, and the global .link rule sets font-size:14.5px.
  assert.match(js, /courtesy of <a class="link" href="https:\/\/scryfall\.com"/);
  const rule = css.match(/\.evercraft-page-notices :is\(a,button\)\{([^}]*)\}/)?.[1];
  assert.ok(rule, "missing .evercraft-page-notices :is(a,button) rule");
  assert.match(rule, /(?:^|;)font-size:inherit(?:;|$)/);
  assert.match(rule, /(?:^|;)line-height:inherit(?:;|$)/);
  // The override must come after the global .link rule so it wins on equal cascade order.
  assert.ok(css.indexOf(".evercraft-page-notices :is(a,button){") > css.search(/(?:^|[\s,}])\.link\{/), "override must follow .link");
});
