const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const source=fs.readFileSync(require.resolve("../sw.js"),"utf8");
const scope="https://fixture.invalid/evercraft/";
const url=scope+"feed5.json?v=zeta-sale-details1";
const doom={id:"secret_lair:doomsdrop",title:"Doomsdrop",source:"https://secretlair.wizards.com/us/#doomsdrop",start:null,status:"announced"};
const dune={id:"secret_lair:fixture:dune",title:"Dune",source:"https://secretlair.wizards.com/us/myarrakismysuperdrop",start:"2026-11-30"};
const generated=(day,sl)=>({generated:"2026-12-"+day+"T18:00:00Z",precons:[],previews:[],prints:[],sl});
const json=body=>new Response(JSON.stringify(body),{headers:{"Content-Type":"application/json"}});
function flight(initial){
 let cached=initial, alarm, network, result, keep;
 const handlers=new Map();
 const store={match:async request=>cached&&request.url===url?json(cached):null,
   put:async(request,response)=>{if(request.url===url)cached=await response.json();}};
 vm.runInNewContext(source,{
   self:{registration:{scope},addEventListener:(name,fn)=>handlers.set(name,fn)},
   URL,Response,Headers,location:new URL(scope),caches:{open:async()=>store},
   fetch:()=>new Promise((resolve,reject)=>{network={resolve,reject}}),
   setTimeout:(fn,ms)=>{alarm=fn;return ms},clearTimeout:()=>{alarm=null}
 });
 return {
   async use(requestUrl=url){
    handlers.get("fetch")({request:{method:"GET",url:requestUrl,mode:"cors",destination:"",headers:new Headers()},
      respondWith:p=>{result=p;},waitUntil:p=>{keep=p;}});
    await new Promise(resolve=>setImmediate(resolve));
   },
   get response(){assert(result);return result;},get persisted(){assert(keep);return keep;},get saved(){return cached;},
   fire(){assert(alarm);alarm();},serve(body,headers){network.resolve(headers?new Response(JSON.stringify(body),{headers}):json(body))},fail(){network.reject(Error("offline"))}
 };
}
test("installed catalog responds before the app timeout even when live fetch stalls",async()=>{
 const f=flight(generated("12",[doom,dune]));await f.use();f.fire();
 assert.deepEqual((await (await f.response).json()).sl,[doom,dune]);
 f.serve(generated("13",[dune]));await f.persisted;
 assert.deepEqual(f.saved.sl,[dune,doom],"a newer partial response must not poison the installed snapshot");
});
test("stale or malformed live response cannot overwrite a current installed catalog",async()=>{
 for(const body of [generated("09",[dune]),{error:1},generated("13",[null]),generated("13",[dune,dune]),generated("13",[{...doom,source:"https://malicious.invalid/drop"}])]){
   const f=flight(generated("12",[doom]));await f.use();f.serve(body);
   assert.deepEqual((await (await f.response).json()).sl,[doom]);
   await f.persisted;assert.deepEqual(f.saved.sl,[doom]);
 }
});
test("explicit publisher cancellation wins over cached pending status",async()=>{
 const f=flight(generated("12",[doom]));await f.use();
 const cancellation={...doom,status:"cancelled"};
 f.serve(generated("13",[cancellation,dune]));
 assert.deepEqual((await (await f.response).json()).sl,[cancellation,dune]);
 await f.persisted;assert.deepEqual(f.saved.sl,[cancellation,dune]);
});
test("network 503-equivalent rejection uses the saved catalog",async()=>{
 const f=flight(generated("12",[doom]));await f.use();f.fail();
 assert.deepEqual((await (await f.response).json()).sl,[doom]);
});

test("a no-store response keeps its response metadata and is not cached or merged",async()=>{
 const original=generated("12",[doom,dune]),f=flight(original);await f.use();
 f.serve(generated("13",[dune]),{"content-type":"application/json","cache-control":"no-store","x-fixture":"preserved"});
 const response=await f.response;
 assert.equal(response.headers.get("cache-control"),"no-store");
 assert.equal(response.headers.get("x-fixture"),"preserved");
 assert.deepEqual((await response.json()).sl,[dune]);
 await f.persisted;assert.deepEqual(f.saved,original);
});

test("a nested path or different variant is not the installed release catalog",async()=>{
 for(const requestUrl of [scope+"different/feed5.json?v=zeta-sale-details1",scope+"feed5.json?other=1"]){
   const f=flight(generated("12",[doom]));await f.use(requestUrl);
   assert.throws(()=>f.fire());
   f.serve({unrelated:true});
   assert.deepEqual(await (await f.response).json(),{unrelated:true});
   await f.persisted;assert.deepEqual(f.saved.sl,[doom]);
 }
});
