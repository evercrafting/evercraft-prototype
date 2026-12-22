const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {test}=require("node:test");

test("Decklist card actions use the existing shared bottom sheet, not a card-relative popover",()=>{
  const app=readFileSync("app.js","utf8");
  const css=readFileSync("styles.css","utf8");
  assert.match(app,/const sheet=cardQuickActionSheet\(ctx,actions,riskyAction\)/);
  assert.doesNotMatch(app,/placeDecklistCardMenu|cardQuickActionMenu|deck-card-menu/);
  assert.doesNotMatch(css,/deck-card-menu/);
  assert.match(app,/"deck-card-actions",\{returnFocus:trigger,motion:"notifications",fromCardActions:!!review\}/);
  assert.match(css,/\.sheet\.deck-card-actions\[data-sheet-motion="notifications"\]\{\s*inset:auto 0 0;max-inline-size:min\(100%,var\(--appw,480px\)\);margin-inline:auto;/);
  assert.match(css,/max-block-size:min\(92dvh,calc\(100dvh - var\(--sat,0px\) - 8px\)\)/);
  assert.match(app,/\.sheet:is\(\.deck-card-actions,\.exact-printing-picker\[data-card-commander-picker\]\)/);
});
