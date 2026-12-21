const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {createHash,webcrypto}=require("node:crypto");

const source=readFileSync("sw.js","utf8");
const start=source.indexOf("async function cachedLaunch");
const end=source.indexOf("self.addEventListener('fetch'",start);
assert(start>=0&&end>start);
const candidate="ec5.0.release-candidate";
const scope="https://example.test/evercraft/";
const exact='<!doctype html><meta name="evercraft-shell-version" content="'+candidate+'"><body>candidate</body>';
const stale='<!doctype html><meta name="evercraft-shell-version" content="ec5.0.release-old"><body>old</body>';
// Same release marker as the candidate, but different bytes: must never be repaired in.
const tampered=exact.replace("<body>candidate</body>","<body>tampered</body>");
const newer='<!doctype html><meta name="evercraft-shell-version" content="ec5.0.release-newer"><body>newer release</body>';
const pin=body=>"sha256-"+createHash("sha256").update(body).digest("base64");

function fixture({cached=stale,network=exact,status=200}={}){
  const writes=[];
  const cache={
    match:async()=>cached==null?null:new Response(cached),
    put:async(key,response)=>writes.push([key,await response.text()]),
  };
  let options;
  const context=runInNewContext(source.slice(start,end)+";({exactLaunchShell,repairLaunchShell,fastLaunch})",{
    V:candidate,
    SHELL_INTEGRITY:{"index.html":pin(exact)},
    caches:{open:async()=>cache},
    fetch:async(request,init)=>{
      options=init;
      if(network==null)throw new TypeError("network error");
      return new Response(network,{status});
    },
    Response,AbortController,setTimeout,clearTimeout,Symbol,Promise,
    crypto:webcrypto,btoa,
  });
  return {context,writes,options:()=>options};
}

test("active worker repairs a mismatched cached index from exact integrity-pinned network bytes",async()=>{
  const state=fixture();
  const response=await state.context.fastLaunch(new Request(scope));
  assert.equal(await response.text(),exact);
  assert.equal(state.options().cache,"no-cache");
  assert.deepEqual(state.writes,[["index.html",exact],["./",exact]]);
});

test("active worker keeps a valid exact cached index on the fast path",async()=>{
  const state=fixture({cached:exact});
  const response=await state.context.fastLaunch(new Request(scope));
  assert.equal(await response.text(),exact);
  assert.deepEqual(state.writes,[]);
});

test("network mismatch cannot overwrite the saved shell, and a reachable live site shows no unavailable notice",async()=>{
  const state=fixture({network:stale});
  const response=await state.context.fastLaunch(new Request(scope));
  const body=await response.text();
  assert.doesNotMatch(body,/Live site unavailable\. Showing the saved version\./);
  assert.match(body,/ec5\.0\.release-old/);
  assert.deepEqual(state.writes,[]);
});

test("a newer live release answering HTTP 200 is not reported as unavailable to a mismatched saved shell",async()=>{
  const state=fixture({network:newer});
  const body=await (await state.context.fastLaunch(new Request(scope))).text();
  assert.doesNotMatch(body,/Live site unavailable/);
  assert.match(body,/ec5\.0\.release-old/);
  assert.deepEqual(state.writes,[]);
});

test("bytes carrying this release marker but not its integrity pin are never repaired in",async()=>{
  const state=fixture({network:tampered});
  const body=await (await state.context.fastLaunch(new Request(scope))).text();
  assert.doesNotMatch(body,/tampered/);
  assert.match(body,/ec5\.0\.release-old/);
  assert.deepEqual(state.writes,[]);
});

test("a mismatched saved shell still reports a genuine outage",async()=>{
  for(const options of [{network:null},{network:"Temporarily unavailable",status:503}]){
    const state=fixture(options);
    const body=await (await state.context.fastLaunch(new Request(scope))).text();
    assert.match(body,/Live site unavailable\. Showing the saved version\./);
    assert.deepEqual(state.writes,[]);
  }
});

test("an exact saved shell reports a genuine outage but not a newer live release",async()=>{
  for(const options of [{network:null},{network:"Temporarily unavailable",status:503}]){
    const state=fixture({cached:exact,...options});
    const body=await (await state.context.fastLaunch(new Request(scope))).text();
    assert.match(body,/Live site unavailable\. Showing the saved version\./);
  }
  const newerState=fixture({cached:exact,network:newer});
  const body=await (await newerState.context.fastLaunch(new Request(scope))).text();
  assert.doesNotMatch(body,/Live site unavailable/);
  assert.match(body,/ec5\.0\.release-candidate/);
  assert.deepEqual(newerState.writes,[]);
});
