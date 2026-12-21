const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {runInNewContext}=require("node:vm");
const {createHash}=require("node:crypto");
const worker=fs.readFileSync("sw.js","utf8");
const html=fs.readFileSync("index.html","utf8");
const scope="https://example.test/evercraft/";
const candidate="ec5.0.release-candidate";
const exact="exact candidate app";
const pin="app.js?v=5.0.release-"+createHash("sha256").update(exact).digest("hex")+"-diagnostics1";
const integrity="sha256-"+createHash("sha256").update(exact).digest("base64");
const start=worker.indexOf("function exactAppShellPin"),end=worker.indexOf("self.addEventListener('install'",start);
assert(start>=0&&end>start);
function fixture({pinned=exact,canonical=exact}={}){
  const requests=[],writes=[],deletes=[],prior=new Map([["app.js", "last good"]]);
  const ctx=runInNewContext(worker.slice(start,end)+";({fetchExactShellApp,installShell})",{
    V:candidate,SHELL:["index.html",pin,"data/commander-artwork.json"],SHELL_INTEGRITY:{[pin]:integrity},
    pruneStoredShellsForInstall:async()=>{},pruneEvictableArtworkForInstall:async()=>{},
    self:{registration:{scope}},URL,
    Request:class {constructor(url,init){this.url=new URL(url,scope).href;Object.assign(this,init)}},
    Response,fetch:async request=>{
      requests.push(request);
      const bytes=request.url===scope+pin?pinned:canonical;
      assert.equal(request.integrity,integrity);
      assert.equal(request.redirect,"error");
      assert.equal(request.credentials,"same-origin");
      assert.equal(request.cache,"reload");
      if(bytes===null)return new Response(null,{status:503});
      if("sha256-"+createHash("sha256").update(bytes).digest("base64")!==request.integrity)
        throw new TypeError("SRI rejects bytes");
      return new Response(bytes);
    },
    caches:{open:async k=>{assert.equal(k,candidate);return {
      addAll:async rows=>writes.push(...rows.map(r=>r.url)),
      put:async (key,response)=>writes.push([key,await response.text()]),
    }},delete:async k=>deletes.push(k)}
  });return {ctx,requests,writes,deletes,prior};
}
test("exact app pin installs without an extra canonical fetch",async()=>{
  const f=fixture();await f.ctx.installShell();
  assert.deepEqual(f.requests.map(r=>r.url),[scope+pin]);
  assert.deepEqual(f.writes,[scope+"index.html",scope+"data/commander-artwork.json",[pin,exact]]);
  assert.deepEqual(f.deletes,[]);
});
test("stale pinned edge recovers exact canonical bytes into only the exact pin",async()=>{
  const f=fixture({pinned:"stale preceding release"});await f.ctx.installShell();
  assert.deepEqual(f.requests.map(r=>r.url),[scope+pin,scope+"app.js"]);
  assert.deepEqual(f.writes,[scope+"index.html",scope+"data/commander-artwork.json",[pin,exact]]);
  assert.deepEqual(f.deletes,[]);
});
test("wrong canonical and pinned app discard incomplete candidate and preserve last good",async()=>{
  const f=fixture({pinned:"stale",canonical:"also stale"});
  await assert.rejects(f.ctx.installShell(),/SRI rejects/);
  assert.deepEqual(f.deletes,[candidate]);assert.equal(f.prior.get("app.js"),"last good");
  assert(!f.writes.some(Array.isArray));
});
test("unknown app query does not authorize canonical lookup",async()=>{
  const f=fixture();
  await assert.rejects(f.ctx.fetchExactShellApp(pin+"-different"),/Missing exact shell app integrity/);
  assert.equal(f.requests.length,0);
});
test("fresh shell app fallback retains the exact integrity and diagnostic pin",()=>{
  const s=html.slice(html.indexOf("function ec5ExactAppIntegrity"),html.indexOf("</script>",html.indexOf("function ec5ExactAppIntegrity")));
  const loader=html.slice(html.indexOf("ec5ClassicScripts.forEach(function (source)"),html.indexOf("</script>",html.indexOf("ec5ClassicScripts.forEach(function (source)")));
  const append=[];
  runInNewContext(s+"\n"+loader,{ec5ClassicScripts:["dependency.js",pin],URL,
    btoa:s=>Buffer.from(s,"binary").toString("base64"),
    document:{baseURI:scope,createElement:()=>({dataset:{},addEventListener(name,fn){this[name]=fn}}),body:{appendChild:node=>append.push(node)}}});
  assert.equal(append.length,2);assert.equal(append[1].integrity,integrity);
  append[1].error();assert.equal(append.length,3);
  assert.equal(append[2].src,"app.js");assert.equal(append[2].integrity,integrity);
  assert.equal(append[2].dataset.evercraftAppPin,pin.split("?v=")[1]);assert.equal(append[2].error,undefined);
  assert.equal(append[2].async,false);
});
