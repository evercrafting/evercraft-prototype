const assert=require("node:assert/strict");
const {test}=require("node:test");
const vm=require("node:vm");
const {installViewerReleaseClock}=require("./support/viewer-release-clock.cjs");
const initial=Date.parse("2026-12-31T18:00:00Z");
function clock(){
  let t=1000;
  const fetch=()=>{};
  const setTimeout=()=>{};
  const window={Date,performance:{now:()=>t},fetch,setTimeout};
  vm.runInNewContext("("+installViewerReleaseClock.toString()+")("+initial+")",{window,Proxy,Reflect});
  return {window,advance:ms=>{t+=ms},fetch,setTimeout};
}
test("isolated QA wall clock advances with real monotonic elapsed time and leaves fetch/timers alone",()=>{
  const c=clock(),w=c.window;
  assert.equal(w.Date.now(),initial);
  c.advance(503);
  assert.equal(w.Date.now(),initial+503);
  assert.equal(new w.Date().getTime(),initial+503);
  assert.equal(w.Date(),new Date(initial+503).toString());
  assert.equal(new w.Date("2026-01-01").getTime(),Date.parse("2026-01-01"));
  assert.equal(w.Date.parse("2026-01-01"),Date.parse("2026-01-01"));
  assert.equal(w.Date.UTC(2027,0,1),Date.UTC(2027,0,1));
  assert(new w.Date() instanceof Date);
  class Extended extends w.Date {}
  assert(new Extended() instanceof Extended);
  assert.equal(new Extended().getTime(),initial+503);
  assert.equal(w.fetch,c.fetch);
  assert.equal(w.setTimeout,c.setTimeout);
});
test("release-day forward jump preserves elapsed-time progression and refuses backwards clock jumps",()=>{
  const c=clock(),w=c.window,release=Date.parse("2027-02-05T18:00:00Z");
  c.advance(900);
  assert.equal(w.__ecViewerReleaseClock.advanceTo(release),release);
  c.advance(500);
  assert.equal(w.Date.now(),release+500);
  assert.throws(()=>w.__ecViewerReleaseClock.advanceTo(initial),/only advance/);
  assert.throws(()=>w.__ecViewerReleaseClock.advanceTo(NaN),/only advance/);
  assert.equal(w.Date.now(),release+500);
});
test("a fresh document gets its own pre-release clock, never a previous document's offset",()=>{
  const c=clock();
  c.window.__ecViewerReleaseClock.advanceTo(Date.parse("2027-02-05T18:00:00Z"));
  const fresh=clock();
  assert.equal(fresh.window.Date.now(),initial);
  fresh.advance(500);
  assert.equal(fresh.window.Date.now(),initial+500);
});
