const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");

const registry=join(__dirname,"mobile-regressions");
const parts=[
  ["unified-card-viewer-and-grid-tiles.browser.cjs","journey"],
  ["unified-card-viewer-fold-layout.browser.cjs","fold"],
  ["unified-card-viewer-followups.browser.cjs","followups"],
];
test("all three independently registered viewer sections invoke exactly one distinct part",()=>{
  const seen=[];
  for(const [filename,part] of parts){
    const source=readFileSync(join(registry,filename),"utf8");
    vm.runInNewContext(source,{require:name=>{
      assert.equal(name,"../support/unified-card-viewer-cases.cjs");
      return value=>{seen.push(value);assert.equal(value,part);return Promise.resolve()};
    },console,process:{exitCode:0}});
  }
  assert.deepEqual(seen,parts.map(([,part])=>part));
});
test("shared viewer source retains the complete section boundaries and refuses unknown parts",()=>{
  const source=readFileSync(join(__dirname,"support/unified-card-viewer-cases.cjs"),"utf8");
  for(const [,part] of parts)assert.equal(source.split('if(part==="'+part+'"){').length,2);
  assert.match(source,/assert\(\["journey","fold","followups"\]\.includes\(part\)/);
  assert.match(source,/if\(part==="journey"\)\{[\s\S]*?Smart Swap \+ Undo[\s\S]*?if\(part==="fold"\)\{[\s\S]*?Synergy viewer journey[\s\S]*?if\(part==="followups"\)\{[\s\S]*?Plain prices/);
  assert.match(source,/if\(failures.length\)throw new AggregateError/);
});
