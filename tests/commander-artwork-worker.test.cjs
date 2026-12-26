const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const {TextDecoder}=require("node:util");
const app=fs.readFileSync("app.js","utf8");
const block=app.slice(app.indexOf("const commanderArtworkPublished="),app.indexOf("function exactDeckCardPreview("));
const rights=fs.readFileSync("data/commander-artwork-rights.json"),catalog=fs.readFileSync("data/commander-artwork.json");
function runtime(mode){
 let source="",terminated=0,revoked=0,posted=0,dropped=false;const requests=[],writes=[];
 class FakeBlob{constructor(parts){source=parts.join("")}}
 class FakeWorker{
  constructor(){if(mode==="unavailable")throw Error("worker disabled")}
  postMessage(data){
   if(data.kind==="pull"){assert(this.thread,"pull before request");assert.equal(this.pending,0,"only request next after consuming the current chunk");queueMicrotask(()=>this.thread.onmessage({data}));return}
   posted++;requests.push({kind:data.kind,bootstrap:!!data.bootstrap,decodedRegistry:Object.hasOwn(data,"registry"),decodedPrevious:Object.hasOwn(data,"previous")});
   this.pending=0;
   const self={qaStore:(raw,slot)=>{writes.push({raw,slot});return mode==="persist"},postMessage:result=>{
    if(mode==="truncated"&&result.rows&&!dropped){dropped=true;result={...result,rows:[]}}
    assert.equal(this.pending++,0,"only one worker result in flight");queueMicrotask(()=>{this.pending--;this.onmessage({data:structuredClone(result)})})
   }};
   // Run the actual generated worker source with its own built-ins, just as
   // a dedicated worker does. Real browser coverage verifies the transport.
   vm.runInNewContext(source,{self,TextDecoder});
   this.thread=self;
   self.onmessage({data:structuredClone(data)});
  }
  terminate(){terminated++}
 }
 const sharedPrintingsRecord=function sharedPrintingsRecord(payload,slot){return Promise.resolve(self.qaStore(payload,slot));};
 const ctx=vm.createContext({TextDecoder,setTimeout,clearTimeout,Worker:FakeWorker,Blob:FakeBlob,URL:{createObjectURL:()=>"blob:qa",revokeObjectURL:()=>{revoked++}},...(mode==="persist"||mode==="storage-blocked"?{sharedPrintingsRecord,sharedPrintingsCache:"ec5-shared-printings-v1"}:{})});
 const api=vm.runInContext(block+"\n({sync:validateCommanderArtworkBootstrapBytes,worker:validateCommanderArtworkBootstrapOffThread,refresh:validateCommanderArtworkRefreshOffThread})",ctx);
 return {api,requests,writes,stats:()=>({terminated,revoked,posted})};
}
function compare(a,b){
 assert(a.bundle&&b.bundle&&a.registry&&b.registry);
 for(const field of ["assets","printings","unavailable","providerFallbacks"]){
   assert.equal(require("node:crypto").createHash("sha256").update(JSON.stringify([...a.bundle[field]])).digest("hex"),require("node:crypto").createHash("sha256").update(JSON.stringify([...b.bundle[field]])).digest("hex"),field);
 }
 for(const [key,value] of a.bundle.assets){assert.equal(value,a.registry.assets.get(key));assert(Object.isFrozen(value))}
 for(const value of a.bundle.providerFallbacks.values())assert(Object.isFrozen(value));
}
test("worker uses the same exact artwork validators and preserves immutable asset identity",async()=>{
 const {api,stats}=runtime("worker"),expected=api.sync(rights,catalog),actual=await api.worker(rights,catalog);
 // Cross-realm map entries have distinct prototypes; compare their exact values.
 assert.deepEqual(JSON.parse(JSON.stringify([...actual.bundle.printings])),JSON.parse(JSON.stringify([...expected.bundle.printings])));
 compare(actual,structuredClone(expected));assert.deepEqual(stats(),{terminated:1,revoked:1,posted:1});
});
test("unavailable worker preserves the synchronous exact-validation fallback",async()=>{
 const {api,stats}=runtime("unavailable");const actual=await api.worker(rights,catalog),expected=api.sync(rights,catalog);
 compare(actual,expected);assert.deepEqual(stats(),{terminated:0,revoked:1,posted:0});
});
test("invalid package remains rejected by the worker",async()=>{
 const {api,stats}=runtime("worker");const actual=await api.worker(Buffer.from("{}"),catalog);
 assert.equal(actual.registry,null);assert.equal(actual.bundle,null);assert.deepEqual(stats(),{terminated:1,revoked:1,posted:1});
});

test("remote refresh worker preserves validated monotonic bindings, raw persistence data, and cached validation",async()=>{
 const {api,stats}=runtime("worker"),prior=api.sync(rights,catalog);
 const remote=JSON.parse(catalog);remote.source.kind="scryfall-default-cards";
 const asset=Object.values(remote.assets)[0],day=Math.floor(Date.now()/86400000);
 remote.framing={schema:1,algorithm:"c".repeat(64),rows:{[asset.url]:[asset.sha256,626,457,day,{x:.7,y:.3,w:.45,h:.5,z:1}],"https://invalid.example/other.jpg":[asset.sha256,626,457,day,true]}};
 const good=await api.refresh(Buffer.from(JSON.stringify(remote)),prior.registry,prior.bundle,true);
 assert(good.verified);assert.equal(JSON.stringify(good.raw),JSON.stringify(remote));
 assert.equal(good.verified.frames.size,1);
 assert.equal(good.verified.frames.get(asset.url).frame.x,.7);
 for(const [key,asset] of good.verified.assets)assert.equal(asset,prior.registry.assets.get(key));
 const held=Object.keys(remote.printings)[0];delete remote.printings[held];
 const bad=await api.refresh(Buffer.from(JSON.stringify(remote)),prior.registry,prior.bundle,true);
 assert.equal(bad.verified,null);assert.equal(bad.raw,null);assert.equal(stats().terminated,2);
});

test("incomplete worker stream cannot publish partial artwork maps",async()=>{
 const {api,stats}=runtime("truncated"),expected=api.sync(rights,catalog);
 const actual=await api.worker(rights,catalog);compare(actual,expected);
 assert.deepEqual(stats(),{terminated:1,revoked:1,posted:1});
});

test("first refresh validates the original pinned prior bytes without cloning decoded maps; different prior remains monotonic",async()=>{
 const {api,requests}=runtime("worker"),prior=api.sync(rights,catalog);
 const bootstrap={registry:rights,bundle:catalog,prior:prior.bundle};
 const remote=JSON.parse(catalog);remote.source.kind="scryfall-default-cards";
 const bytes=Buffer.from(JSON.stringify(remote));
 const good=await api.refresh(bytes,prior.registry,prior.bundle,true,bootstrap);
 assert(good.verified);assert.equal(JSON.stringify(good.raw),JSON.stringify(remote));
 assert.deepEqual(requests[0],{kind:"refresh",bootstrap:true,decodedRegistry:false,decodedPrevious:false});
 const normal=await api.refresh(bytes,prior.registry,prior.bundle,true);
 compare({registry:prior.registry,bundle:good.verified},{registry:prior.registry,bundle:normal.verified});
 const different={...prior.bundle,printings:new Map(prior.bundle.printings)};
 different.printings.set("00000000-0000-0000-0000-000000000000","must-not-drop");
 const declined=await api.refresh(bytes,prior.registry,different,true,bootstrap);
 assert.equal(declined.verified,null);
 assert.deepEqual(requests[2],{kind:"refresh",bootstrap:false,decodedRegistry:true,decodedPrevious:true});
 const disabled=runtime("unavailable").api;
 const recovered=await disabled.refresh(bytes,prior.registry,prior.bundle,true,bootstrap);
 compare({registry:prior.registry,bundle:recovered.verified},{registry:prior.registry,bundle:normal.verified});
});


test("only validated public catalog is persisted in worker; blocked storage retains exact raw fallback",async()=>{
 const remote=JSON.parse(catalog);remote.source.kind="scryfall-default-cards";const bytes=Buffer.from(JSON.stringify(remote));
 for(const mode of ["persist","storage-blocked"]){const {api,writes}=runtime(mode),prior=api.sync(rights,catalog),bootstrap={registry:rights,bundle:catalog,prior:prior.bundle};
  const result=await api.refresh(bytes,prior.registry,prior.bundle,true,bootstrap,true);
  assert(result.verified);assert.equal(writes.length,1);assert.equal(writes[0].slot,"ec5-commander-artwork-v1");assert.equal(JSON.stringify(writes[0].raw),JSON.stringify(remote));
  if(mode==="persist"){assert.equal(result.raw,null);assert.equal(result.persistence.saved,true)}else{assert.equal(JSON.stringify(result.raw),JSON.stringify(remote));assert.equal(result.persistence,undefined)}
  const invalid=structuredClone(remote);delete invalid.printings[Object.keys(invalid.printings)[0]];
  const rejected=await api.refresh(Buffer.from(JSON.stringify(invalid)),prior.registry,prior.bundle,true,bootstrap,true);assert.equal(rejected.verified,null);assert.equal(writes.length,1,"invalid reply must not reach public storage");
 }
});
