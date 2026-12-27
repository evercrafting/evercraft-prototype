const test=require("node:test"),assert=require("node:assert/strict");
const {readFileSync}=require("node:fs"),{createHash}=require("node:crypto");
const {runInNewContext}=require("node:vm");
const html=readFileSync("index.html","utf8"),start=html.indexOf("ec5ClassicScripts.forEach(function (source)");
assert(start>=0);
const loader=html.slice(start,html.indexOf("</script>",start));
const bytes=readFileSync("app.js"),digest=createHash("sha256").update(bytes).digest("hex");
const integrity="sha256-"+createHash("sha256").update(bytes).digest("base64");
const prefix="app.js?v=5.0.release-";
function mount(source){
  const scripts=[];
  const run=()=>runInNewContext(loader,{ec5ClassicScripts:[source],
    document:{createElement:()=>({dataset:{}}),body:{appendChild:s=>scripts.push(s)}},
    btoa:s=>Buffer.from(s,"binary").toString("base64"),URL,location:{href:"https://example.invalid/"}});
  return {scripts,run};
}
test("the actual bootstrap loads normal and generated merge pins with exact SRI",()=>{
  for(const suffix of ["","-sectionglide","-integrated1","-future-release.v2"]){
    const source=prefix+digest+"-diagnostics1"+suffix,f=mount(source);f.run();
    assert.equal(f.scripts.length,1);assert.equal(f.scripts[0].src,source);
    assert.equal(f.scripts[0].integrity,integrity);assert.equal(f.scripts[0].async,false);
    f.scripts[0].onerror();
    assert.equal(f.scripts.length,2);assert.equal(f.scripts[1].src,"app.js");
    assert.equal(f.scripts[1].integrity,integrity);
    assert.equal(f.scripts[1].dataset.evercraftAppPin,source.split("?v=")[1]);
  }
});
test("malformed, truncated or extra query pins fail closed",()=>{
  for(const pin of [prefix+digest.slice(1)+"-diagnostics1",prefix+digest+"-diagnostics2",
    prefix+digest+"-diagnostics1-integrated1&other=1"]){
    const f=mount(pin);assert.throws(f.run,/Invalid EverCraft app integrity pin/);
    assert.equal(f.scripts.length,0);
  }
});
test("scroll regression fixture derives the active current pin rather than retaining a historical suffix",()=>{
  const fixture=readFileSync("tests/scroll-indicator-work.browser.cjs","utf8");
  assert.doesNotMatch(fixture,/diagnostics1-sectionglide/);
  assert.match(fixture,/expected\.replace\(digest\(original\),digest\(instrumented\)\)/);
});
