const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const from=app.indexOf("function Xr(){"),to=app.indexOf("}function xa(){",from);
assert(from>=0&&to>from);
function fixture(source){
  const requests=[],refreshes=[],applied=[],restores=[];
  const ctx={Fn:null,bundledReleaseUrl:"feed5.json?v=fixture",AbortSignal,Date,
    fetchCurrentJson:(url)=>{requests.push(url);return source()},
    fetch(){throw Error("Release initialization must not request an unused artwork map")},
    validBundledReleases:feed=>feed?.schema===1,
    localStorage:{getItem:()=>null},officialProductKey:"fixture",
    saveOfficialProducts:()=>{},restoreSharedPrintings:()=>{restores.push(1);return Promise.resolve(null)},
    mergedReleaseFeed:()=>ctx.bundledReleaseFeed,applyReleaseFeed:feed=>applied.push(feed),
    refreshSharedReleases:(...args)=>refreshes.push(args),bundledReleaseFeed:null,lastBundledReleaseCheck:0};
  vm.createContext(ctx);vm.runInContext(app.slice(from,to+1),ctx);
  return {ctx,requests,refreshes,applied,restores};
}
test("release initialization performs one shared catalog request and reuses its exact promise",async()=>{
  let finish;
  const f=fixture(()=>new Promise(resolve=>{finish=resolve}));
  const feed={schema:1,previews:[],prints:[]};
  const first=f.ctx.Xr();
  assert.equal(f.ctx.Xr(),first);
  assert.deepEqual(f.requests,["feed5.json?v=fixture"]);
  assert.equal(f.applied.length,0);
  finish(feed);
  assert.equal(await first,feed);
  assert.equal(f.applied[0],feed);
  assert.deepEqual(f.refreshes,[[false,false]]);
  assert.deepEqual(f.restores,[1]);
  assert(f.ctx.lastBundledReleaseCheck>0);
});
test("failed bundled catalog still restores the verified shared snapshot and immediately requests recovery",async()=>{
  const f=fixture(()=>Promise.reject(new Error("offline")));
  const feed=await f.ctx.Xr();
  assert.equal(feed.error,1);
  assert.deepEqual(f.requests,["feed5.json?v=fixture"]);
  assert.deepEqual(f.restores,[1]);
  assert.equal(f.applied[0],feed);
  assert.deepEqual(f.refreshes,[[true,true]]);
  assert.equal(f.ctx.lastBundledReleaseCheck,0);
});
test("retired map has no consumer; exact printing and preview artwork still use existing catalog identity",()=>{
  assert(!/\bprintingArt\b/.test(app));
  assert(!app.includes('fetch("printing-art.json?v=1"'));
  assert(app.includes('remote:r.sid?{small:mn(r.sid,"small"),normal:mn(r.sid,"normal"),large:mn(r.sid,"large"),art:mn(r.sid,"art_crop")}'));
  assert(app.includes("warmCardFeedArt()"));
});
