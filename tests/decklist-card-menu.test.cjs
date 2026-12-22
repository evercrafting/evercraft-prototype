const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {test}=require("node:test");

// Decklist card three-dot actions open a compact anchored context menu (not a bottom sheet),
// placed beside the button and kept on screen, scaling in and out, instant with Reduce Motion.
test("Decklist card actions use the anchored context menu",()=>{
  const app=readFileSync("app.js","utf8");
  const css=readFileSync("styles.css","utf8");
  assert.match(app,/surface==="decklist"\?cardQuickActionMenu\(ctx,actions,riskyAction\):cardQuickActionSheet\(ctx,actions,riskyAction\)/,"only Decklist uses the anchored menu");
  assert.match(app,/function placeDecklistCardMenu\(menu,trigger\)\{/);
  assert.match(app,/else if\(a\.top-gap-h>=minY\)\{top=a\.top-gap-h;below=false\}/,"flips above when there is no room below");
  assert.match(app,/left=Math\.max\(minX,Math\.min\(left,maxX-w\)\)/,"shifts horizontally to stay on screen");
  assert.match(app,/menu\.style\.transformOrigin=/,"scales from the tapped button");
  assert.match(app,/if\(menu\.animate&&!matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\)/,"Reduce Motion opens instantly");
  assert.match(app,/if\(sheet\.classList\.contains\("deck-card-menu"\)\)\{[\s\S]*?scale\(\.55\)/,"matching scale-out on close");
  assert.match(app,/\.deck-card-actions:not\(\.deck-card-menu\)/,"commander sheets still open from the menu");
  assert.match(css,/\.sheet-bg\.deck-card-menu-scrim\{background:rgb\(6 7 9 \/ 34%\)/,"slight dim behind the menu");
  assert.match(css,/\.sheet\.deck-card-actions\.deck-card-menu\{[\s\S]*?border-radius:16px/);
});
