const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const from=app.indexOf('var homeReleaseKey="ec5-home-releases-v1"');
const to=app.indexOf('document.addEventListener("visibilitychange",function(){',from);
assert(from>=0&&to>from);
function setup({feed=null,stale=false,cache={checkedAt:1,cards:[{oid:"retained-public-card"}]}}={}){
  const calls={shared:[],read:0};
  const ctx={sharedReleaseFeed:feed,sharedReleaseStale:stale,M:{base:"home"},document:{hidden:false},G:{error:0},la:()=>true,
    localStorage:{getItem(key){assert.equal(key,"ec5-home-releases-v1");calls.read++;return JSON.stringify(cache)},
      setItem(){throw Error("Must not rewrite public fallback or device state")}},
    Ee(){throw Error("Do not launch a duplicate Scryfall request")},
    refreshSharedReleases(...args){calls.shared.push(args);return "existing-inflight-or-throttled-request"}};
  vm.createContext(ctx);vm.runInContext(app.slice(from,to),ctx);
  return {ctx,calls};
}
test("Home relies on the existing shared release request and skips the independent provider search",()=>{
  const {ctx,calls}=setup({feed:{asOf:"2026-12-25"},stale:false});
  assert.equal(ctx.refreshHomeReleases(),"existing-inflight-or-throttled-request");
  assert.deepEqual(calls.shared,[[false]]);
  assert.equal(ctx.getHomeReleaseCache().cards.length,0);assert.equal(calls.read,0);
  ctx.document.hidden=true;ctx.refreshHomeReleases();ctx.document.hidden=false;
  ctx.M.base="cards";ctx.refreshHomeReleases();ctx.M.base="home";
  ctx.G.error=1;ctx.refreshHomeReleases();
  assert.equal(calls.shared.length,1);
  assert(!app.includes("game:paper f:commander is:firstprint date>="),"Removed direct per-device home lookup must not return");
});
test("temporary feed failure retains the existing local public release fallback without rewriting it",()=>{
  const {ctx,calls}=setup();
  assert.equal(ctx.getHomeReleaseCache().cards[0].oid,"retained-public-card");
  ctx.refreshHomeReleases();assert.equal(calls.shared.length,1);
  assert.equal(ctx.getHomeReleaseCache().cards.length,1);assert.equal(calls.read,1);
  ctx.sharedReleaseFeed={asOf:"2026-12-25"};ctx.sharedReleaseStale=false;
  assert.equal(ctx.getHomeReleaseCache().cards.length,0);
  ctx.sharedReleaseStale=true;
  assert.equal(ctx.getHomeReleaseCache().cards[0].oid,"retained-public-card");
  assert.equal(calls.read,1);
});
