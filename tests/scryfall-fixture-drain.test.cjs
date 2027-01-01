const assert=require("node:assert/strict");
const {test}=require("node:test");
const vm=require("node:vm");
const {scryfallFixtureDrain,installScryfallFetchObserver}=require("./support/scryfall-fixture-drain.cjs");

function browser(original,fixtureOrigin){
  const window={fetch:original};
  const context=vm.createContext({window,location:{href:"https://fixture.test/"},URL});
  vm.runInContext("("+installScryfallFetchObserver.toString()+")("+JSON.stringify(fixtureOrigin)+")",context);
  return window;
}
function fixture(events=[]){
  let t=0,activity=0;
  const active=new Map();
  const start=id=>{active.set(id,{method:"GET",path:"/cards/search"});activity++};
  const finish=id=>{active.delete(id);activity++};
  const page={addInitScript:async()=>{},evaluate:async()=>({activity,active:[...active.values()]})};
  const tracker=scryfallFixtureDrain({now:()=>t,pause:async ms=>{
    t+=ms;
    for(const [at,fn] of events)if(at===t)await fn();
  }});
  return {page,tracker,start,finish,now:()=>t};
}
test("actual browser fetch observer tracks lifetime and returns successful response unchanged",async()=>{
  let finish;
  const response={ok:true};
  const w=browser(()=>new Promise(resolve=>{finish=resolve}));
  const result=w.fetch("https://api.scryfall.com/cards/search?q=token");
  assert.equal(w.__ecScryfallFixtureFetch.active.size,1);
  finish(response);
  assert.equal(await result,response);
  assert.equal(w.__ecScryfallFixtureFetch.active.size,0);
  assert.equal(w.__ecScryfallFixtureFetch.activity,2);
});
test("browser observer propagates rejection rather than masking a page error",async()=>{
  const error=new Error("CORS error");
  const w=browser(()=>Promise.reject(error));
  await assert.rejects(w.fetch("https://api.scryfall.com/cards/collection"),e=>e===error);
  assert.equal(w.__ecScryfallFixtureFetch.active.size,0);
});
test("other origins receive exactly the original fetch promise",async()=>{
  const promise=Promise.resolve({ok:true});
  const w=browser(()=>promise);
  assert.equal(w.fetch("https://fixture.test/card.json"),promise);
  assert.equal(w.__ecScryfallFixtureFetch.activity,0);
});
test("a delayed paced fetch resets the full quiet window",async()=>{
  let f;
  f=fixture([[100,()=>f.finish("a")],[600,()=>f.start("b")],[700,()=>f.finish("b")]]);
  await f.tracker.attach(f.page);f.start("a");
  await f.tracker.drain("reload");
  assert.equal(f.now(),1950);
});
test("intercepted handler is tracked until fulfillment resolves",async()=>{
  let finish;
  const f=fixture([[100,()=>finish()]]);
  await f.tracker.attach(f.page);
  const response=f.tracker.fulfill({},()=>new Promise(resolve=>{finish=resolve}));
  await f.tracker.drain("reload");await response;
  assert.equal(f.now(),1350);
});
test("an unresolved fetch fails loudly with method and path",async()=>{
  const f=fixture();
  await f.tracker.attach(f.page);f.start("a");
  await assert.rejects(f.tracker.drain("before reload",{timeoutMs:150}),/before reload.*1 active fetches.*GET.*\/cards\/search/);
});
test("an unresolved intercepted handler fails loudly",async()=>{
  const f=fixture();
  await f.tracker.attach(f.page);
  let finish;
  const response=f.tracker.fulfill({},()=>new Promise(resolve=>{finish=resolve}));
  await assert.rejects(f.tracker.drain("context close",{timeoutMs:150}),/1 route handlers/);
  finish();await response;
});
test("route failure propagates and is not turned into success",async()=>{
  const {tracker}=fixture();
  await assert.rejects(tracker.fulfill({},async()=>{throw new Error("route failure")}),/route failure/);
});
test("missing page or missing injected observer fails closed",async()=>{
  const f=fixture();
  await assert.rejects(f.tracker.drain("reload"),/missing Scryfall fixture page/);
  f.page.evaluate=async()=>null;
  await f.tracker.attach(f.page);
  await assert.rejects(f.tracker.drain("reload"),/observer missing/);
});
test("viewer transport maps only Scryfall to loopback and preserves method, options and failure",async()=>{
  const calls=[],error=new Error("native fetch rejection");
  const original=(...args)=>{calls.push(args);return Promise.reject(error)};
  const w=browser(original,"http://127.0.0.1:42001");
  const options={method:"POST",headers:{"content-type":"application/json"},body:"{}",signal:new AbortController().signal};
  await assert.rejects(w.fetch("https://api.scryfall.com/cards/collection?q=a%20b",options),e=>e===error);
  assert.equal(calls[0][0],"http://127.0.0.1:42001/cards/collection?q=a%20b");
  assert.equal(calls[0][1],options);
  assert.equal(w.__ecScryfallFixtureFetch.active.size,0);
  await assert.rejects(w.fetch(new URL("https://api.scryfall.com/cards/search?q=a")),e=>e===error);
  assert.equal(calls[1][0],"http://127.0.0.1:42001/cards/search?q=a");
  assert.throws(()=>w.fetch({url:"https://api.scryfall.com/cards/search"}),/Unsupported Scryfall fixture request input/);
  await assert.rejects(w.fetch("https://cards.scryfall.io/image.jpg"),e=>e===error);
  assert.equal(calls[2][0],"https://cards.scryfall.io/image.jpg");
});
test("real HTTP response activity also resets the quiet interval",async()=>{
  let time=0,activity=1,active=1;
  const page={addInitScript:async()=>{},evaluate:async()=>({activity:0,active:[]})};
  const tracker=scryfallFixtureDrain({now:()=>time,externalSnapshot:()=>({activity,active}),pause:async ms=>{
    time+=ms;
    if(time===100){activity++;active=0}
    if(time===600){activity++;active=1}
    if(time===700){activity++;active=0}
  }});
  await tracker.attach(page);await tracker.drain("reload");
  assert.equal(time,1950);
});

test("viewer drain includes all cross-origin fetch and response-body activity",async()=>{
  let t=0,pending=1,activity=1;
  const page={addInitScript:async()=>{},evaluate:async(_fn,enabled)=>{
    assert.equal(enabled,true);return {activity:0,active:[],external:{pending,activity}};
  }};
  const tracker=scryfallFixtureDrain({observeExternal:true,now:()=>t,pause:async ms=>{
    t+=ms;if(t===100){pending=0;activity++}if(t===600){pending=1;activity++}if(t===700){pending=0;activity++}
  }});
  await tracker.attach(page);await tracker.drain("reload");assert.equal(t,1950);
  pending=1;activity++;
  await assert.rejects(tracker.drain("reload",{timeoutMs:150}),/1 external fetch\/body reads/);
  page.evaluate=async()=>({activity:0,active:[],external:null});
  await assert.rejects(tracker.drain("reload"),/external fetch\/body observer missing/);
});
