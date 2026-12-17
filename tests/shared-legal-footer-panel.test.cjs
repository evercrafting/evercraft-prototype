const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");

test("approved legal panel keeps disclosure, routing and brand together without mutating the separate legal page",()=>{
  const js=readFileSync("app.js","utf8");
  const footer=js.slice(js.indexOf("function appendEverCraftFooter("),js.indexOf("// A redraw may preserve"));
  assert.match(footer,/^function appendEverCraftFooter\(root,route\)\{\s*if\(route!=="home"\)return;/);
  assert.match(footer,/screen\.querySelector\(":scope > \.evercraft-footer-panel"\)/);
  assert.match(js,/const homeLegalCreditsHref="\.\/privacy\.html#artwork-credits"/);
  assert.match(js,/\[homeLegalCreditsHref,"Legal & Credits",m\.book\]/);
  assert.match(footer,/Wizards of the Coast <a href="https:\/\/company\.wizards\.com\/en\/legal\/fancontentpolicy">Fan Content Policy<\/a>/);
  assert.match(footer,/Prices are subject to change/);
  assert.match(footer,/evercraft-footer-panel[\s\S]*<aside class="evercraft-page-notices"[\s\S]*<footer class="evercraft-footer"/);
  assert.match(footer,/<b>EverCraft™<\/b>[\s\S]*homeLegalCreditsHref[\s\S]*">Legal &amp; Credits[\s\S]*© 2026 EverCraft/);
  const css=readFileSync("styles.css","utf8");
  const wrapper=css.match(/\.screen > \.evercraft-footer-panel\s*\{([^}]+)\}/)?.[1];
  assert.ok(wrapper);
  assert.doesNotMatch(wrapper,/(?:background|border|border-radius)\s*:/);
  assert.match(css,/\.evercraft-page-notices \+ \.evercraft-footer\s*\{[^}]*border-top:1px solid #3a3a3a/);
});
