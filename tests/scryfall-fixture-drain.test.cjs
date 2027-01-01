const assert=require("node:assert/strict");
const {test}=require("node:test");
const {EventEmitter}=require("node:events");
const {scryfallFixtureDrain}=require("./support/scryfall-fixture-drain.cjs");

function fixture(events=[]){
  let t=0;
  const page=new EventEmitter();
  const tracker=scryfallFixtureDrain({now:()=>t,pause:async ms=>{
    t+=ms;
    for(const [at,fn] of events)if(at===t)await fn(page);
  }});
  tracker.attach(page);
  return {page,tracker,now:()=>t};
}
const req=host=>({url:()=>`https://${host}/cards/collection`});
test("a delayed paced request resets the whole quiet window",async()=>{
  const a=req("api.scryfall.com"),b=req("api.scryfall.com");
  const {tracker,now,page}=fixture([
    [100,p=>p.emit("requestfinished",a)],
    [600,p=>p.emit("request",b)],
    [700,p=>p.emit("requestfinished",b)],
  ]);
  page.emit("request",a);
  await tracker.drain("reload");
  assert.equal(now(),1950);
});
test("an intercepted handler is tracked until fulfillment resolves",async()=>{
  let finish;
  const events=[[100,()=>finish()]];
  const {tracker,now}=fixture(events);
  const response=tracker.fulfill({},()=>new Promise(resolve=>{finish=resolve}));
  await tracker.drain("reload");
  await response;
  assert.equal(now(),1350);
});
test("an unresolved browser request fails loudly rather than allowing reload",async()=>{
  const {tracker,page}=fixture();
  page.emit("request",req("api.scryfall.com"));
  await assert.rejects(tracker.drain("before reload",{timeoutMs:150}),/before reload.*1 pending browser requests/);
});
test("an unresolved intercepted handler fails loudly even without a browser event",async()=>{
  const {tracker}=fixture();
  let finish;
  const response=tracker.fulfill({},()=>new Promise(resolve=>{finish=resolve}));
  await assert.rejects(tracker.drain("context close",{timeoutMs:150}),/1 route handlers/);
  finish();await response;
});
test("route failure propagates and is not turned into success",async()=>{
  const {tracker}=fixture();
  await assert.rejects(tracker.fulfill({},async()=>{throw new Error("route failure")}),/route failure/);
});
test("requestfailed settles tracking, but not until a full quiet window",async()=>{
  const a=req("api.scryfall.com");
  const {tracker,now,page}=fixture([[200,p=>p.emit("requestfailed",a)]]);
  page.emit("request",a);
  await tracker.drain("before reload");
  assert.equal(now(),1450);
});
test("non-Scryfall traffic does not block this fixture-specific drain",async()=>{
  const {tracker,now,page}=fixture();
  page.emit("request",req("example.test"));
  await tracker.drain("before reload");
  assert.equal(now(),1250);
});
