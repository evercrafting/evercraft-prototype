const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const {webcrypto,createHash}=require("node:crypto"),{TextDecoder}=require("node:util");
const app=fs.readFileSync("app.js","utf8");
const block=app.slice(app.indexOf("const commanderArtworkPublished="),app.indexOf("function exactDeckCardPreview("));
const digest=bytes=>createHash("sha256").update(bytes).digest("base64");
const publisher="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json";
const registry=Buffer.from('{"registry":"testing"}'),bundle=Buffer.from('{"bundle":"testing"}');
const rr={local:"https://example.test/data/rights",authority:"https://example.test/authority/rights",digest:digest(registry)};
const br={local:"https://example.test/data/catalog",authority:"https://example.test/authority/catalog",digest:digest(bundle)};
const request={kind:"bootstrap",registry:rr,bundle:br};
function runtime(mode="worker"){
 let src="",terminated=0,revoked=0;const calls=[],transfers=[];
 const fetchFor=thread=>async(url,opts)=>{
   calls.push({thread,url,credentials:opts.credentials,redirect:opts.redirect,mode:opts.mode});
   const local=url.includes("/data/");
   if(mode==="authority"&&local)throw TypeError("retained worker rejected local pin");
   const bytes=url.includes("rights")?registry:bundle;
   const corrupt=mode==="corrupt";
   const body=corrupt?Buffer.from("corrupt"):bytes;
   const response=new Response(body,{status:200,headers:{"Content-Length":String(body.length)}});
   Object.defineProperty(response,"url",{value:mode==="redirect"&&url===publisher?"https://bad.test/fake":url});
   return response;
 };
 class FakeBlob{constructor(parts){src=parts.join("")}}
 class FakeWorker{
   constructor(){if(mode==="unavailable")throw Error("disabled")}
   postMessage(data){
     const self={postMessage:(message,transfer=[])=>{
       transfers.push(Array.from(transfer,buffer=>buffer.byteLength));
       const copy=structuredClone(message,{transfer});
       queueMicrotask(()=>this.onmessage({data:copy}));
     }};
     vm.runInNewContext(src,{self,fetch:fetchFor("worker"),crypto:webcrypto,TextDecoder,AbortController,setTimeout,clearTimeout,btoa});
     self.onmessage({data:structuredClone(data)});
   }
   terminate(){terminated++}
 }
 const ctx=vm.createContext({fetch:fetchFor("page"),crypto:webcrypto,TextDecoder,AbortController,setTimeout,clearTimeout,btoa,Worker:FakeWorker,Blob:FakeBlob,URL:{createObjectURL:()=>"blob:qa",revokeObjectURL:()=>{revoked++}}});
 const api=vm.runInContext(block+"\n({read:readCommanderArtworkPackageOffThread})",ctx);
 return {api,calls,transfers,stats:()=>({terminated,revoked})};
}
test("digest-pinned package arrives from reader worker in two transferable buffers",async()=>{
 const {api,calls,transfers,stats}=runtime();
 const result=await api.read(request);
 assert.equal(Buffer.from(result.registry).toString(),registry.toString());
 assert.equal(Buffer.from(result.bundle).toString(),bundle.toString());
 assert.deepEqual(calls.map(c=>[c.thread,c.url,c.credentials,c.redirect]),[["worker",rr.local,"same-origin","error"],["worker",br.local,"same-origin","error"]]);
 assert.deepEqual(transfers,[[registry.length,bundle.length]]);
 assert.deepEqual(stats(),{terminated:1,revoked:1});
});
test("retained worker rejection uses exact immutable authorities and still verifies bytes",async()=>{
 const {api,calls}=runtime("authority");const result=await api.read(request);
 assert.equal(Buffer.from(result.registry).toString(),registry.toString());
 assert.equal(Buffer.from(result.bundle).toString(),bundle.toString());
 assert.deepEqual(calls.map(c=>c.url),[rr.local,rr.authority,br.local,br.authority]);
 for(const call of calls.filter(c=>c.url.includes("/authority/")))assert.equal(call.credentials,"omit");
});
test("corrupt local and authority data fails closed without repeating page fetches",async()=>{
 const {api,calls}=runtime("corrupt");await assert.rejects(api.read(request),/integrity mismatch/);
 assert.deepEqual(calls.map(c=>[c.thread,c.url]),[["worker",rr.local],["worker",rr.authority]]);
});
test("worker unavailable uses exact original bounded page fallback",async()=>{
 const {api,calls,stats}=runtime("unavailable");const result=await api.read(request);
 assert.equal(Buffer.from(result.bundle).toString(),bundle.toString());
 assert.deepEqual(calls.map(c=>c.thread),["page","page"]);assert.deepEqual(stats(),{terminated:0,revoked:1});
});
test("publisher uses the exact existing cross-origin URL and transfers bytes; a redirect fails closed",async()=>{
 const {api,calls,transfers}=runtime();const result=await api.read({kind:"publisher"});
 assert.equal(Buffer.from(result.publisher).toString(),bundle.toString());
 assert.deepEqual(calls.map(c=>[c.url,c.credentials,c.redirect,c.mode]),[[publisher,"omit","error","cors"]]);
 assert.deepEqual(transfers,[[bundle.length]]);
 const bad=runtime("redirect");await assert.rejects(bad.api.read({kind:"publisher"}),/Unexpected commander artwork catalog origin/);
 assert.equal(bad.calls.length,1);
});
