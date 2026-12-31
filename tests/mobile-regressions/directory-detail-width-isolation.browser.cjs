const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
// Six WebKit contexts of the card-detail entry journey each grow past 1 GB.
// Running those widths together crashed the renderer on #/list/gisa.
// Each registry case must cover its widths one at a time, and every width
// must still be covered exactly once.
const files=[
  "directory-detail-entry-points.browser.cjs",
  "directory-detail-entry-points-375-390.browser.cjs",
  "directory-detail-entry-points-430-440.browser.cjs",
];
const covered=[];
for(const file of files){
  const source=fs.readFileSync(path.join(__dirname,file),"utf8");
  assert.equal(source.includes("Promise.allSettled(widths"),false,file+" must not run widths concurrently");
  assert.match(source,/for\(const width of widths\)/,file+" must run widths one at a time");
  const match=source.match(/:\[([0-9,]+)\]\)/);
  assert.ok(match,file+" default widths missing");
  covered.push(...match[1].split(",").map(Number));
}
assert.deepEqual(covered,[320,360,375,390,430,440],"every card-detail width stays covered once");
console.log("Directory detail widths stay isolated and complete PASS");
