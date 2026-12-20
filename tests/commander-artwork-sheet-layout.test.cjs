const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");

const css=readFileSync("styles.css","utf8");
const app=readFileSync("app.js","utf8");

test("cover-choice-image has its own positioned box so cover-art-sheet preview cannot cover caption or Full attribution",()=>{
  const match=css.match(/\.cover-choice-image\{([^}]+)\}/);
  assert(match,"Expected standalone .cover-choice-image rule in styles.css");
  const decl=match[1];
  assert.match(decl,/position\s*:\s*relative/);
  assert.match(decl,/display\s*:\s*block/);
  assert.match(decl,/width\s*:\s*96px/);
  assert.match(decl,/height\s*:\s*70px/);
  assert.match(decl,/overflow\s*:\s*hidden/);
});

test("cover-art-sheet renders preview image, caption, and Full attribution disclosure",()=>{
  const sheetBlock=app.slice(
    app.indexOf('<h3>Commander artwork</h3>'),
    app.indexOf('"picker cover-art-sheet"')+30,
  );
  assert.match(sheetBlock,/class="cover-choice-image"/);
  assert.match(sheetBlock,/commanderCoverCaption\(/);
  assert.match(sheetBlock,/commanderArtworkDetails\(/);
  assert.match(app,/<details class="commander-artwork-attribution"><summary>Full attribution<\/summary>/);
});
