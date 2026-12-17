const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");

test("approved legal panel keeps disclosure, routing and brand together without mutating the separate legal page",()=>{
  const js=readFileSync("app.js","utf8");
  const footer=js.slice(js.indexOf("function appendEverCraftFooter("),js.indexOf("// A redraw may preserve"));
  assert.match(footer,/if\(!screen\|\|!footerRoutes\.has\(route\)\|\|screen\.querySelector\(":scope > \.evercraft-footer-panel"\)\)return/);
  assert.match(footer,/footerNoticeRoutes\.has\(route\).*\?/);
  assert.match(footer,/footerArtRoutes\.has\(route\).*\?/);
  assert.match(footer,/Wizards of the Coast <a href="https:\/\/company\.wizards\.com\/en\/legal\/fancontentpolicy">Fan Content Policy<\/a>/);
  assert.match(footer,/Prices are subject to change/);
  assert.match(footer,/evercraft-footer-panel[\s\S]*<aside class="evercraft-page-notices"[\s\S]*<footer class="evercraft-footer"/);
  assert.match(footer,/<b>EverCraft™<\/b>[\s\S]*privacy\.html#artwork-credits">Legal &amp; Credits[\s\S]*© 2026 EverCraft/);
  const css=readFileSync("styles.css","utf8");
  assert.match(css,/\.screen > \.evercraft-footer-panel\s*\{[^}]*border:1px solid #343434;border-radius:16px;background:#1b1b1b/);
  assert.match(css,/\.evercraft-page-notices \+ \.evercraft-footer\s*\{[^}]*border-top:1px solid #3a3a3a/);
});
