const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const script=readFileSync("sw.js","utf8");
const series="https://cards.scryfall.io/art/front/1/8/18092f68-b96e-4084-9eba-b240d2195d81.webp";
function harness({response=()=>new Response("verified-image",{headers:{"content-type":"image/webp"}}),wait=()=>Promise.resolve()}={}){
 const a=script.indexOf("var CARD_ART="),b=script.indexOf("async function installShell",a);
 assert(a>=0&&b>a);
 const stores=new Map(),requests=[];
 function open(name){
  if(!stores.has(name))stores.set(name,new Map());const entries=stores.get(name);
  return {match:async src=>entries.get(src)?.clone(),put:async (src,bytes)=>entries.set(src,bytes.clone()),
    keys:async()=>[...entries.keys()].map(url=>({url})),delete:async src=>entries.delete(typeof src==="string"?src:src.url)};
 }
 const handlers=runInNewContext(script.slice(a,b)+";({sharedCardArtworkJob,warmLaunchArtwork,decorationRetrySource,cardArtwork})",{
  V:"precached-shell",ART:"site-art",self:{registration:{scope:"https://example.test/"}},URL,Response,AbortSignal,Date,
  caches:{open:async key=>open(key)},
  canCachePublicResponse:r=>r.ok&&!r.redirected&&!/no-store|private/.test(r.headers.get("cache-control")||""),
  fetch:async (source,init)=>{requests.push({source,init});await wait();return response()},
 });
 return {handlers,stores,requests,open};
}
test("the displayed exact artwork and background warming share one eligible request",async()=>{
 let finish;const wait=new Promise(resolve=>{finish=resolve});
 const {handlers,requests,stores}=harness({wait:()=>wait});
 const job=handlers.sharedCardArtworkJob(series,null,false);
 const warm=handlers.warmLaunchArtwork([series,series]);
 assert.equal(handlers.sharedCardArtworkJob(series,null,false),job);
 finish();await Promise.all([warm,job.finished]);
 assert.equal(requests.length,1);
 assert.equal(requests[0].init.credentials,"omit");
 assert(stores.get("ec5-card-art-v1").has(series));
 assert(stores.get("ec5-launch-art-v1").has(series));
 await handlers.sharedCardArtworkJob(series,null,false).finished;
 assert.equal(requests.length,1,"cached art survives reuse");
});
test("only the exact public art-only retry revalidates; it refreshes one canonical cached asset",async()=>{
 const {handlers,requests,stores,open}=harness();
 const canonical=handlers.decorationRetrySource(new URL(series+"?ec_art_retry=1"));
 assert.equal(canonical,series);
 assert.equal(handlers.decorationRetrySource(new URL(series+"?ec_art_retry=2")),series);
 for(const source of [series,series+"?ec_art_retry=3",series+"?ec_art_retry=2&extra=1",series+"?ec_art_retry=1&extra=1",series.replace("/art/","/normal/")+"?ec_art_retry=1",
   series.replace("cards.scryfall.io","example.test")+"?ec_art_retry=1",
   series.replace("/front/","/back/")+"?ec_art_retry=1"])assert.equal(handlers.decorationRetrySource(new URL(source)),null);
 const older=new Response("old",{headers:{"content-type":"image/webp"}});
 await open("ec5-launch-art-v1").put(series,older);
 const job=handlers.sharedCardArtworkJob(series,null,true);
 await job.finished;
 assert.equal(requests[0].init.cache,"reload");
 assert.equal(await stores.get("ec5-launch-art-v1").get(series).text(),"verified-image");
 assert.deepEqual([...stores.get("ec5-card-art-v1").keys()],[series]);
 await handlers.sharedCardArtworkJob(series,null,true).finished;
 assert.equal(requests.length,1,"immediate second retry reuses the last verified refresh");
});
test("a missing art-only retry cannot replace the previous usable cache or spread to a different printing",async()=>{
 const {handlers,stores,open}=harness({response:()=>new Response("Failure",{status:503})});
 await open("ec5-launch-art-v1").put(series,new Response("last-good",{headers:{"content-type":"image/webp"}}));
 const job=handlers.sharedCardArtworkJob(series,null,true);
 await job.finished;
 assert.equal((await job.result).response.status,503);
 assert.equal(await stores.get("ec5-launch-art-v1").get(series).text(),"last-good");
 assert(!stores.get("ec5-card-art-v1").has(series));
});
