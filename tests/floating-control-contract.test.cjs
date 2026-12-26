const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const test=require("node:test");
const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const code=read("app.js");
const tags=source=>[...source.matchAll(/<button\b[^>]{0,500}aria-label="(?:Close(?: [^"]*)?|Dismiss feedback prompt)"[^>]{0,100}>/g)].map(m=>m[0]);
const missing=source=>tags(source).filter(tag=>!tag.includes("explore-exit")&&!tag.includes("ec-floating-control"));
test("icon-only app dismiss controls consume the shared floating control",()=>{
  assert(tags(code).length>=25);
  assert.deepEqual(missing(code),[]);
  assert.equal(missing('<button class="ib" aria-label="Close sample">').length,1);
  for(const hook of ["v-arrow l","v-arrow r","decklist-return","ad-back","ec-notice-close"]){
    assert(code.split("\n").some(line=>line.includes(hook)&&line.includes("ec-floating-control")),hook);
  }
  assert.match(code,/class="ib ec-floating-control" data-ec-context-back/);
  assert.match(code,/class="ec-floating-control ib" data-a="closesheet" aria-label="Close notifications"/);
  assert.doesNotMatch(code,/notify-hide/);
});
test("versioned Social glyphs still use the shared compatibility rules",()=>{
  const css=read("styles.css");
  for(const hook of ["Close attachment","Close emoji picker","Cancel reply",".social-exit"]){
    assert(css.split("\n").some(line=>line.includes(hook)&&line.includes(".ec-floating-control")),hook);
  }
  assert.match(read("AGENTS.md"),/Floating dismiss and directional controls[\s\S]*44 × 44 CSS px/);
});
