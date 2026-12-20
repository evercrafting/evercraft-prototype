const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");

const source=readFileSync("sw.js","utf8");
const start=source.indexOf("async function cachedLaunch");
const end=source.indexOf("self.addEventListener('fetch'",start);
assert(start>=0&&end>start);
const candidate="ec5.0.release-candidate";
const scope="https://example.test/evercraft/";
const exact='<!doctype html><meta name="evercraft-shell-version" content="'+candidate+'"><body>candidate</body>';
const stale='<!doctype html><meta name="evercraft-shell-version" content="ec5.0.release-old"><body>old</body>';

function fixture({cached=stale,network=exact}={}){
  const writes=[];
  const cache={
    match:async()=>cached==null?null:new Response(cached),
    put:async(key,response)=>writes.push([key,await response.text()]),
  };
  let options;
  const context=runInNewContext(source.slice(start,end)+";({exactLaunchShell,repairLaunchShell,fastLaunch})",{
    V:candidate,
    SHELL_INTEGRITY:{"index.html":"sha256-fixture"},
    caches:{open:async()=>cache},
    fetch:async(request,init)=>{options=init;return network==null?null:new Response(network)},
    Response,AbortController,setTimeout,clearTimeout,Symbol,Promise,
  });
  return {context,writes,options:()=>options};
}

test("active worker repairs a mismatched cached index from exact integrity-pinned network bytes",async()=>{
  const state=fixture();
  const response=await state.context.fastLaunch(new Request(scope));
  assert.equal(await response.text(),exact);
  assert.equal(state.options().cache,"no-cache");
  assert.equal(state.options().integrity,"sha256-fixture");
  assert.deepEqual(state.writes,[["index.html",exact],["./",exact]]);
});

test("active worker keeps a valid exact cached index on the fast path",async()=>{
  const state=fixture({cached:exact});
  const response=await state.context.fastLaunch(new Request(scope));
  assert.equal(await response.text(),exact);
  assert.deepEqual(state.writes,[]);
});

test("network mismatch cannot overwrite the saved shell and retains explicit last-good fallback",async()=>{
  const state=fixture({network:stale});
  const response=await state.context.fastLaunch(new Request(scope));
  const body=await response.text();
  assert.match(body,/Live site unavailable\. Showing the saved version\./);
  assert.match(body,/ec5\.0\.release-old/);
  assert.deepEqual(state.writes,[]);
});
