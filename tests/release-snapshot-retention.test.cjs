const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {runInNewContext}=require("node:vm");

const source=readFileSync(join(__dirname,"../app.js"),"utf8");
function slice(a,b){
 const start=source.indexOf(a),end=source.indexOf(b,start+1);
 assert.ok(start>=0&&end>start,a);
 return source.slice(start,end);
}
const actual=[
 slice("function exactArtworkPrinting(","function upgradeArtworkPrinting("),
 slice("function validSharedReleaseFeed(","const sharedPrintingsCache="),
 slice("async function restoreSharedPrintings(","function retrySharedPrintings("),
 slice("function coversRetainedPrintings(","// Scryfall print IDs"),
 slice("async function readSharedReleases(","document.addEventListener(\"visibilitychange\""),
 slice("const releaseDayMs=86400000;","function releaseTimeline(")
].join("\n");

const DAY=86400000;
const JAN1=Date.UTC(2027,0,1,12);
const iso=ms=>new Date(ms).toISOString().slice(0,10);
const card=["Test card","10000000-0000-4000-8000-000000000001","tst","1","2027-01-01",["nonfoil"],[],"https://example.test/card","20000000-0000-4000-8000-000000000001",null,"en"];
function feed(time,{coverage=45,prints=[card],checked=time}={}){
 return {schema:1,asOf:iso(time),checkedAt:new Date(checked).toISOString(),printingCoverageDays:coverage,previews:[],prints};
}
function fixture(at=JAN1,storage={record:null,writes:0}){
 let time=at,incoming=null,paints=0,scans=0,retries=0,timerId=0;
 const timers=new Map();
 class Clock extends Date {
  constructor(...args){super(...(args.length?args:[time]))}
  static now(){return time}
 }
 const sandbox={
  Date:Clock,AbortController,Response,
  setTimeout:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,delay});return id;},clearTimeout:id=>timers.delete(id),sharedCardData:"https://example.test/",bundledReleaseUrl:"bundle",officialProductUrl:"products",
  sharedPrintingsCache:"public-fixture",releaseFeedActive:()=>true,
  sharedPrintingsRecord:async payload=>{
   if(payload===undefined)return storage.record;
   storage.writes++;
   if(storage.pauseWrite){const pending=storage.pauseWrite;storage.pauseWrite=null;await pending;}
   if(storage.failWrites){storage.failWrites--;return false;}
   storage.record=structuredClone(payload);return true;
  },
  caches:{open:async()=>({match:async()=>{if(storage.cacheReadWait)await storage.cacheReadWait;if(storage.cacheReadReject)throw Error("synthetic cache read failed");return storage.cacheRecord?new Response(JSON.stringify(storage.cacheRecord)):null;},put:async(_url,response)=>{storage.cacheWrites=(storage.cacheWrites||0)+1;if(!storage.cacheOK)throw Error("synthetic cache unavailable");storage.cacheRecord=await response.json();}})},
  fetchCurrentJson:async url=>url.endsWith("releases.json")?incoming:null,
  saveOfficialProducts:()=>false,validBundledReleases:()=>false,
  retrySharedPrintings:()=>retries++,applyReleaseFeed:()=>paints++,mergedReleaseFeed:()=>({}),
  mt:true,appendScanNames:()=>scans++,liveScanNames:()=>[]
 };
 const runtime=runInNewContext(`let sharedReleaseFeed,sharedReleaseSignature,lastReleaseCheck,lastBundledReleaseCheck,bundledReleaseFeed={error:0},sharedReleaseRestore;
 let sharedReleaseSnapshotDay,sharedReleaseSnapshotSignature,sharedReleaseSnapshotWrite;
 let sharedReleaseStale=false,sharedReleaseRetry=null,sharedReleaseRetryAttempt=0,bundledReleaseRetry=null,bundledReleaseRetryAttempt=0;
 ${actual}
 ({read:()=>readSharedReleases(false),restore:()=>restoreSharedPrintings(),current:()=>sharedReleaseFeed})`,sandbox);
 return {
  storage,
  expire:delay=>{for(const [id,timer] of timers)if(timer.delay===delay){timers.delete(id);timer.fn();}},
  async read(next,now=time){incoming=next;time=now;await runtime.read();await new Promise(setImmediate);},
  restore:runtime.restore,current:runtime.current,
  stats:()=>({paints,scans,retries})
 };
}
test("an unchanged new UTC-day refresh extends actual persisted snapshot lifetime, without rebuilding",async()=>{
 const f=fixture();
 await f.read(feed(JAN1));
 assert.equal(f.storage.record.asOf,"2027-01-01");
 const before=f.stats();
 await f.read(feed(JAN1+DAY),JAN1+DAY);
 assert.equal(f.storage.record.asOf,"2027-01-02");
 assert.equal(f.storage.writes,2);
 assert.deepEqual(f.stats(),before);
 const cold=fixture(JAN1+45*DAY,f.storage);
 await cold.restore();
 assert.equal(cold.current()?.asOf,"2027-01-02","offline restore must admit last verified day after old stamp expires");
});
test("same-day heartbeat doesn't write or render repeatedly",async()=>{
 const f=fixture();
 await f.read(feed(JAN1));
 const before=f.stats();
 await f.read(feed(JAN1,{checked:JAN1+30*60000}),JAN1+30*60000);
 assert.equal(f.storage.writes,1);assert.deepEqual(f.stats(),before);
});
test("complete coverage after a same-content partial snapshot is persisted",async()=>{
 const f=fixture();
 await f.read(feed(JAN1,{coverage:20}));
 assert.equal(f.storage.writes,0);
 const before=f.stats();
 await f.read(feed(JAN1));
 assert.equal(f.storage.writes,1);
 assert.equal(f.storage.record.printingCoverageDays,45);
 assert.deepEqual(f.stats(),before);
});
test("partial, older, invalid and missing retained print snapshots never replace a complete stored record",async()=>{
 const f=fixture();
 await f.read(feed(JAN1));
 const later=JAN1+DAY;
 await f.read(feed(later,{coverage:20}),later);
 assert.equal(f.storage.writes,1);
 assert.equal(f.storage.record.asOf,iso(JAN1));
 await f.read(feed(JAN1),later);
 await f.read({...feed(later),schema:2},later);
 await f.read(feed(later,{prints:[]}),later);
 assert.equal(f.storage.writes,1);
 assert.equal(f.storage.record.asOf,iso(JAN1));
});
test("same-day genuine content change still persists and rebuilds as before",async()=>{
 const f=fixture();
 await f.read(feed(JAN1));
 const before=f.stats();
 const extra=[...card];extra[8]="20000000-0000-4000-8000-000000000002";extra[3]="2";
 await f.read(feed(JAN1,{prints:[card,extra]}));
 assert.equal(f.storage.writes,2);
 assert.equal(f.storage.record.prints.length,2);
 assert.equal(f.stats().paints,before.paints+1);
 assert.equal(f.stats().scans,before.scans+1);
});

test("a restored current complete snapshot and alternating partial heartbeats do not duplicate storage",async()=>{
 const stored={record:feed(JAN1),writes:0};
 const f=fixture(JAN1,stored);
 await f.restore();
 await f.read(feed(JAN1));
 assert.equal(stored.writes,0);
 await f.read(feed(JAN1,{coverage:20}));
 await f.read(feed(JAN1));
 assert.equal(stored.writes,0);
 await f.read(feed(JAN1+DAY,{coverage:20}),JAN1+DAY);
 await f.read(feed(JAN1+DAY),JAN1+DAY);
 assert.equal(stored.writes,1);
 await f.read(feed(JAN1+DAY,{coverage:20}),JAN1+DAY);
 await f.read(feed(JAN1+DAY),JAN1+DAY);
 assert.equal(stored.writes,1);
});

test("a failed durable snapshot write retries on the next ordinary heartbeat without repaint",async()=>{
 const f=fixture(JAN1,{record:null,writes:0,failWrites:1});
 await f.read(feed(JAN1));
 assert.equal(f.storage.record,null);
 assert.equal(f.storage.writes,1);
 assert.equal(f.storage.cacheWrites,1);
 const before=f.stats();
 await f.read(feed(JAN1,{checked:JAN1+30*60000}),JAN1+30*60000);
 assert.equal(f.storage.writes,2);
 assert.equal(f.storage.record.asOf,iso(JAN1));
 assert.deepEqual(f.stats(),before);
 await f.read(feed(JAN1,{checked:JAN1+60*60000}),JAN1+60*60000);
 assert.equal(f.storage.writes,2);
});

test("a successful existing Cache Storage fallback is retained without repeated writes",async()=>{
 const f=fixture(JAN1,{record:null,writes:0,failWrites:1,cacheOK:true});
 await f.read(feed(JAN1));
 assert.equal(f.storage.cacheRecord.asOf,iso(JAN1));
 await f.read(feed(JAN1,{checked:JAN1+30*60000}),JAN1+30*60000);
 assert.equal(f.storage.writes,1);assert.equal(f.storage.cacheWrites,1);
 const cold=fixture(JAN1,f.storage);await cold.restore();assert.equal(cold.current()?.asOf,iso(JAN1));
});
test("an identical refresh cannot duplicate an in-flight durable write",async()=>{
 let finish;const pauseWrite=new Promise(resolve=>finish=resolve);
 const f=fixture(JAN1,{record:null,writes:0,pauseWrite});
 await f.read(feed(JAN1));
 assert.equal(f.storage.record,null);
 await f.read(feed(JAN1,{checked:JAN1+30*60000}),JAN1+30*60000);
 assert.equal(f.storage.writes,1);
 finish();await new Promise(setImmediate);
 assert.equal(f.storage.record?.asOf,iso(JAN1));
 await f.read(feed(JAN1,{checked:JAN1+60*60000}),JAN1+60*60000);
 assert.equal(f.storage.writes,1);
});

test("cold restore prefers a newer complete fallback over an older IndexedDB snapshot",async()=>{
 const stored={record:feed(JAN1),cacheRecord:feed(JAN1+DAY),writes:0};
 const f=fixture(JAN1+DAY,stored);await f.restore();
 assert.equal(f.current()?.asOf,iso(JAN1+DAY));
 await f.read(feed(JAN1+DAY),JAN1+DAY);
 assert.equal(stored.writes,0,"restored current fallback needs no heartbeat rewrite");
});
test("an invalid or expired primary record cannot mask a complete valid fallback",async()=>{
 for(const record of [feed(JAN1,{coverage:20}),{...feed(JAN1),schema:2},feed(JAN1)]){
  const at=JAN1+45*DAY;
  const f=fixture(at,{record,cacheRecord:feed(JAN1+DAY),writes:0});await f.restore();
  assert.equal(f.current()?.asOf,iso(JAN1+DAY));
 }
});
test("newer fallback cannot discard still-retained printing coverage",async()=>{
 const extra=[...card];extra[8]="20000000-0000-4000-8000-000000000002";extra[3]="2";
 const record=feed(JAN1,{prints:[card,extra]});
 const f=fixture(JAN1+DAY,{record,cacheRecord:feed(JAN1+DAY),writes:0});await f.restore();
 assert.equal(f.current()?.asOf,iso(JAN1));assert.equal(f.current()?.prints.length,2);
});
test("same-day fallback needs newer verified check time, not arbitrary precedence",async()=>{
 const older=feed(JAN1),newer=feed(JAN1,{checked:JAN1+30*60000});
 const f=fixture(JAN1+60*60000,{record:older,cacheRecord:newer,writes:0});await f.restore();
 assert.equal(f.current()?.checkedAt,newer.checkedAt);
 const g=fixture(JAN1+60*60000,{record:newer,cacheRecord:older,writes:0});await g.restore();
 assert.equal(g.current()?.checkedAt,newer.checkedAt);
});

test("a hanging or rejected fallback cannot block a valid primary or repaint later",async()=>{
 let finish;const cacheReadWait=new Promise(resolve=>finish=resolve);
 const record=feed(JAN1),cacheRecord=feed(JAN1+DAY);
 const f=fixture(JAN1+DAY,{record,cacheRecord,writes:0,cacheReadWait});
 const restoring=f.restore();f.expire(1000);await restoring;
 assert.equal(f.current()?.asOf,iso(JAN1));assert.equal(f.stats().paints,1);
 finish();await new Promise(setImmediate);
 assert.equal(f.current()?.asOf,iso(JAN1));assert.equal(f.stats().paints,1);
 const g=fixture(JAN1+DAY,{record,cacheRecord,writes:0,cacheReadReject:true});
 await g.restore();assert.equal(g.current()?.asOf,iso(JAN1));
});
test("implausible future check time cannot displace a valid same-day snapshot",async()=>{
 const record=feed(JAN1);
 const f=fixture(JAN1,{record,cacheRecord:feed(JAN1,{checked:JAN1+2*60000}),writes:0});
 await f.restore();assert.equal(f.current()?.checkedAt,record.checkedAt);
});
