const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {createHash}=require("node:crypto");
const src=readFileSync("sw.js","utf8");
const V="ec5.0.release-fixture",scope="https://example.test/evercraft/";
const pin="app.js?v=exact-release";
const integrity="sha256-"+createHash("sha256").update("current release").digest("base64");
function fixture({lost=false,canonical="current release",versioned="old release",failAsset,redirected=false}={}){
  const from=src.indexOf("async function fetchShellAsset"),to=src.indexOf("self.addEventListener('install'",from);
  assert(from>=0&&to>from,"installed candidate has an exact recovery implementation");
  const reads=[],writes=[],deleted=[];
  const ctx=runInNewContext(src.slice(from,to)+";({fetchShellAsset,installShell})",{
    self:{registration:{scope}},URL,Request,Response,V,SHELL:[pin,"unversioned.png","privacy.html"],
    SHELL_INTEGRITY:{[pin]:integrity,"privacy.html":integrity},
    pruneStoredShellsForInstall:async()=>{},pruneEvictableArtworkForInstall:async()=>{},
    caches:{open:async()=>({keys:async()=>writes.filter(([url])=>!lost||!url.includes('app.js')).map(([url])=>({url})),put:async(req,res)=>{writes.push([req.url,await res.text()])}}),delete:async name=>{deleted.push(name)}},
    fetch:async req=>{
      reads.push({url:req.url,integrity:req.integrity,cache:req.cache,redirect:req.redirect});
      const url=new URL(req.url);
      if(url.pathname.endsWith(failAsset||"not-a-real-file"))throw Error("network failed");
      const body=url.search?versioned:canonical;
      if(req.integrity&&req.integrity!=="sha256-"+createHash("sha256").update(body).digest("base64"))throw Error("SRI mismatch");
      return redirected?{ok:true,status:200,redirected:true}:new Response(body);
    }
  });
  return {ctx,reads,writes,deleted};
}
test("stale versioned edge byte mismatch recovers only the same-origin canonical exact SRI and stores at original key",async()=>{
  const f=fixture();await f.ctx.installShell();
  const reads=f.reads.filter(x=>x.url.includes("app.js"));
  assert.deepEqual(reads.map(x=>x.url),[scope+pin,scope+"app.js"]);
  for(const r of reads)assert.deepEqual([r.integrity,r.cache,r.redirect],[integrity,"reload","error"]);
  assert.deepEqual(f.writes.find(x=>x[0].includes("app.js")),[scope+pin,"current release"]);
  assert.deepEqual(f.deleted,[]);
});
test("canonical mismatch or redirected response never becomes a completed shell",async()=>{
  for(const options of [{canonical:"also stale"},{redirected:true}]){
    const f=fixture(options);
    await assert.rejects(f.ctx.installShell(),/incomplete/);
    assert.deepEqual(f.deleted,[V]);
    assert(!f.writes.some(x=>x[0].includes("app.js")));
  }
});
test("nonpinned unavailable bytes cannot use an alternate retrieval",async()=>{
  const f=fixture({failAsset:"unversioned.png"});
  await assert.rejects(f.ctx.installShell(),/incomplete/);
  assert.equal(f.reads.filter(x=>x.url.includes("unversioned.png")).length,1);
  assert.deepEqual(f.deleted,[V]);
});

test("acknowledged writes missing the application never create an active shell",async()=>{
  const {ctx,deleted}=fixture({lost:true});
  await assert.rejects(ctx.installShell(),/cache readback incomplete/);
  assert.deepEqual(deleted,[V]);
});
