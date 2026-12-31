const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const fixture=require("./fixtures/card-directory-live-releases.json");
const future=fixture.previews.find(row=>row.released==="2027-04-09");
assert(future,"real future preview fixture");
function source(begin,end){
  const start=app.indexOf(begin),stop=app.indexOf(end,start);
  assert(start>=0&&stop>start,"production function "+begin);
  return app.slice(start,stop);
}
const helpers=[
  source("function exactArtworkPrinting(","function upgradeArtworkPrinting("),
  source("const releaseDayMs=","function releaseTimeline("),
  source("function validSharedReleaseFeed(","const sharedPrintingsCache="),
  source("async function restoreSharedPrintings(","function retrySharedPrintings("),
  source("function coversRetainedPrintings(","// Scryfall print IDs are authoritative."),
  source("async function readSharedReleases(","document.addEventListener(\"visibilitychange\"")
].join("\n");
function snapshot(asOf,checkedAt=asOf+"T18:00:00Z"){
  return {schema:1,asOf,checkedAt,printingCoverageDays:45,previews:[structuredClone(future)],prints:[]};
}
function harness(now,stored=null){
  let next=null,clock=Date.parse(now),persisted=stored;
  const calls={writes:[],renders:[],retries:0,art:0};
  class Clock extends Date{
    constructor(...args){super(...(args.length?args:[clock]));}
    static now(){return clock}
  }
  const ctx={Date:Clock,AbortController,setTimeout,clearTimeout,
    sharedReleaseFeed:null,sharedReleaseSignature:null,sharedReleaseStale:false,
    sharedReleaseRetryAttempt:0,sharedReleaseRetry:null,sharedReleaseRestore:Promise.resolve(),
    sharedCardData:"qa/",officialProductUrl:"qa/products",bundledReleaseUrl:"qa/bundled",
    bundledReleaseFeed:{generated:"old"},lastReleaseCheck:0,lastBundledReleaseCheck:0,
    mt:{},appendScanNames(){calls.art++},liveScanNames:()=>[],
    saveOfficialProducts:()=>false,validBundledReleases:()=>false,
    mergedReleaseFeed:()=>ctx.sharedReleaseFeed,applyReleaseFeed:feed=>calls.renders.push(feed),
    fetchCurrentJson:async url=>url==="qa/releases.json"?next:null,
    retrySharedPrintings(){calls.retries++},
    sharedPrintingsRecord:async payload=>{
      if(payload===undefined)return persisted;
      persisted=structuredClone(payload);calls.writes.push(persisted);return true;
    },
    caches:{open(){throw Error("In-memory storage stub must not use fallback")}}};
  vm.createContext(ctx);vm.runInContext(helpers,ctx);
  return {ctx,calls,stored:()=>persisted,
    async refresh(feed,time=feed.checkedAt){clock=Date.parse(time);next=feed;await ctx.readSharedReleases(false)},
    async restore(){await ctx.restoreSharedPrintings()}};
}
test("same-day verified heartbeat updates memory without a second cache write, artwork work or rerender",async()=>{
  const h=harness("2026-12-30T18:00:00Z");
  await h.refresh(snapshot("2026-12-30"));
  const latest=snapshot("2026-12-30","2026-12-30T18:30:00Z");
  await h.refresh(latest);
  assert.equal(h.ctx.sharedReleaseFeed.checkedAt,latest.checkedAt);
  assert.equal(h.calls.writes.length,1);
  assert.equal(h.calls.renders.length,1);
  assert.equal(h.calls.art,1);
  assert.equal(h.calls.retries,0);
});
test("identical verified release content on a later UTC day advances the persisted receipt without UI or artwork churn",async()=>{
  const h=harness("2026-12-30T18:00:00Z");
  await h.refresh(snapshot("2026-12-30"));
  const latest=snapshot("2026-12-31");
  await h.refresh(latest);
  assert.equal(h.ctx.sharedReleaseFeed.asOf,latest.asOf);
  assert.equal(h.stored().asOf,latest.asOf,"cached verification day must not remain stale");
  assert.equal(h.calls.writes.length,2);
  assert.equal(h.calls.renders.length,1);
  assert.equal(h.calls.art,1);
  assert.equal(h.calls.retries,0);
});
test("a long quiet preview period cannot expire a still-current snapshot on the next offline cold launch",async()=>{
  const h=harness("2026-11-15T18:00:00Z");
  await h.refresh(snapshot("2026-11-15"));
  // Simulate 46 days of successful daily observations of the same future card.
  for(let day=1;day<=46;day++){
    const date=new Date(Date.UTC(2026,10,15+day)).toISOString().slice(0,10);
    await h.refresh(snapshot(date));
  }
  assert.equal(h.calls.renders.length,1);
  assert.equal(h.calls.art,1);
  const cold=harness("2026-12-31T19:00:00Z",h.stored());
  await cold.restore();
  assert.equal(cold.ctx.sharedReleaseFeed?.asOf,"2026-12-31");
  assert.equal(cold.ctx.sharedReleaseFeed?.previews[0].card.sid,future.card.sid);
  assert.equal(cold.ctx.sharedReleaseStale,true,"offline restore remains explicitly stale");
  assert.equal(cold.calls.renders.length,1);
});
test("older or invalid incoming observations cannot overwrite the retained cache",async()=>{
  const h=harness("2026-12-31T18:00:00Z");
  const current=snapshot("2026-12-31");
  await h.refresh(current);
  await h.refresh(snapshot("2026-12-30"),"2026-12-31T18:30:00Z");
  await h.refresh({...snapshot("2027-01-01"),schema:99});
  assert.equal(h.stored().asOf,"2026-12-31");
  assert.equal(h.ctx.sharedReleaseFeed.asOf,"2026-12-31");
  assert.equal(h.calls.writes.length,1);
  assert.equal(h.calls.retries,2);
});
test("an actual same-day content change still stores and renders the new exact card",async()=>{
  const h=harness("2026-12-31T18:00:00Z");
  await h.refresh(snapshot("2026-12-31"));
  const updated=snapshot("2026-12-31","2026-12-31T18:30:00Z");
  const second=fixture.previews.find(row=>row.released==="2027-04-09"&&row.card.sid!==future.card.sid);
  assert(second);
  updated.previews.push(structuredClone(second));
  await h.refresh(updated);
  assert.equal(h.stored().previews[1].card.sid,second.card.sid);
  assert.equal(h.calls.writes.length,2);
  assert.equal(h.calls.renders.length,2);
  assert.equal(h.calls.art,2);
});
test("a newer day cannot discard an exact retained printing or bypass coverage admission",async()=>{
  const h=harness("2026-12-30T18:00:00Z");
  const original=snapshot("2026-12-30");
  const row=structuredClone(fixture.prints[0]);
  row[4]="2026-12-30";
  original.prints.push(row);
  await h.refresh(original);
  await h.refresh(snapshot("2026-12-31"));
  assert.equal(h.ctx.sharedReleaseFeed.asOf,"2026-12-30");
  assert.equal(h.stored().prints[0][8],row[8]);
  assert.equal(h.calls.writes.length,1);
  assert.equal(h.calls.retries,1);
});
