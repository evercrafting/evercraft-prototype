const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const source=fs.readFileSync("app.js","utf8");
test("Deck Overview omits optional notes sections without deleting or migrating saved notes",()=>{
  const start=source.indexOf("function td(){");
  const end=source.indexOf("function overviewRatings(",start);
  assert(start>=0&&end>start);
  const overview=source.slice(start,end);
  assert.doesNotMatch(overview,/overview-details|\bcd\(\)|\bid\(\)/);
  assert.match(overview,/overviewQuickView\(/);
  assert.match(overview,/overviewActions\(/);
  assert.match(source,/Array\.isArray\(E\.notes\)/);
  assert.match(source,/const notes=E\.tests\|\|\[\]/);
  assert.match(source,/base=>\(\{\.\.\.base,ptnotes:/);
});
