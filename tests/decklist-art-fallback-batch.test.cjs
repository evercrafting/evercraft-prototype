const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const source=readFileSync("app.js","utf8");
const start=source.indexOf("const pendingDeckArtworkFallbacks=new Map();"),end=source.indexOf("function wl(e)",start);
assert(start>=0&&end>start);
const code=source.slice(start,end);
const printing="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
function harness(){
  let next=0;
  const frames=new Map(),timers=new Map(),replacements=[],document={hidden:false};
  const context={document,exactArtworkPrinting:id=>id===printing,Qn:(parent,alt)=>replacements.push({parent,alt}),
    requestAnimationFrame(fn){frames.set(++next,fn);return next},cancelAnimationFrame(id){frames.delete(id)},
    setTimeout(fn,ms){assert.equal(ms,34);timers.set(++next,fn);return next},clearTimeout(id){timers.delete(id)}};
  const api=runInNewContext(code+"\n({queueDeckArtworkFallback,pendingDeckArtworkFallbacks})",context);
  function flush(map){const first=map.entries().next().value;assert(first);map.delete(first[0]);first[1]();}
  function image(name,{deck=true,id=printing,upgrade=false}={}){
    const parent={matches:s=>deck&&s==="#listmain .gc > .open",querySelector:()=>el};
    const attrs={src:"https://example.invalid/"+name,srcset:null};
    const el={parentElement:parent,isConnected:true,dataset:{importPrinting:id,importArtRecovered:"1",...(upgrade?{upgradePrinting:printing}:{})},
      getAttribute:key=>attrs[key],attrs,naturalWidth:0,alt:name};
    return el;
  }
  return {api,frames,timers,replacements,document,image,flush};
}
test("coalesces separate failed Decklist image callbacks into one next-frame commit with no idle work",()=>{
  const h=harness(),items=["a","b","c"].map(name=>h.image(name));
  for(const i of items)h.api.queueDeckArtworkFallback(i);
  h.api.queueDeckArtworkFallback(items[0]);
  assert.equal(h.frames.size,1);assert.equal(h.timers.size,1);assert.equal(h.replacements.length,0);
  assert.equal(h.api.pendingDeckArtworkFallbacks.size,3);
  h.flush(h.frames);
  assert.deepEqual(h.replacements.map(x=>x.alt),["a","b","c"]);
  assert.equal(h.api.pendingDeckArtworkFallbacks.size,0);assert.equal(h.timers.size,0);assert.equal(h.frames.size,0);
});
test("skips detached, repurposed, new-src and successfully decoded image nodes; timeout commits only current failures",()=>{
  const h=harness(),items=["detached","different printing","new src","new srcset","loaded","valid"].map(name=>h.image(name));
  items.forEach(i=>h.api.queueDeckArtworkFallback(i));
  items[0].isConnected=false;items[1].dataset.importPrinting="changed";items[2].attrs.src="new";
  items[3].attrs.srcset="new";items[4].naturalWidth=488;
  h.flush(h.timers);
  assert.deepEqual(h.replacements.map(x=>x.alt),["valid"]);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test("non-Decklist, Upgrades and hidden-document failure paths retain synchronous fallback",()=>{
  const h=harness();
  [h.image("outside",{deck:false}),h.image("upgrade",{upgrade:true}),h.image("no exact id",{id:"bad"})].forEach(i=>h.api.queueDeckArtworkFallback(i));
  h.document.hidden=true;h.api.queueDeckArtworkFallback(h.image("hidden"));
  assert.deepEqual(h.replacements.map(x=>x.alt),["outside","upgrade","no exact id","hidden"]);
  assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test("actual cross-engine artwork fallback regression is retained before strict timing in the existing mobile lane",()=>{
  const lane=readFileSync("tests/installed-signout-brand.browser.cjs","utf8");
  const suites=lane.match(/for\(const suite of \[([^\]]+)\]\)\{\s*const result=spawnSync/);
  assert(suites,"existing mobile suite list");
  const art=suites[1].indexOf("'decklist-art-fallback-batch.browser.cjs'");
  const strict=suites[1].indexOf("'interaction-scroll-pacing.browser.cjs'");
  assert(art>=0&&strict>art,"actual artwork parity must run before strict scroll acceptance");
});
