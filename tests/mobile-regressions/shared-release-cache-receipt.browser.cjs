const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const template=require("../fixtures/card-directory-live-releases.json").previews.find(row=>row.released==="2027-04-09");
assert(template,"real future preview");
const sid=template.card.sid;
const bundle={generated:"2026-11-15T12:00:00Z",previews:[],prints:[],precons:[],sl:[],fitsG:[],printsG:[],sets:[]};
const snapshot=asOf=>({schema:1,asOf,checkedAt:asOf+"T18:00:00Z",printingCoverageDays:45,
  previews:[template],prints:[],previewPrints:[]});

(async()=>{
 const engine=process.env.EVERCRAFT_QA_ENGINE;
 assert(["chromium","webkit"].includes(engine));
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(bundle):bytes});
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},
    serviceWorkers:"block",reducedMotion:"reduce",timezoneId:"America/Chicago"});
  await useLocalLibrary(ctx,"Release cache receipt QA",{prefs:{cxView:"upcoming",cxFits:false}});
  let day="2026-11-15",offline=false,reads=0;
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
   const url=r.request().url();
   if(url.endsWith("/card-data/releases.json")){
    reads++;
    return offline?r.abort():r.fulfill({json:snapshot(day),headers:{"access-control-allow-origin":"*"}});
   }
   if(new URL(url).hostname==="cards.scryfall.io")return r.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp"});
   return r.abort();
  });
  const errors=[];
  async function launch(asOf){
   const p=await ctx.newPage();
   p.on("pageerror",e=>errors.push(e.message));
   await p.clock.setFixedTime(new Date(asOf+"T18:00:00Z"));
   await p.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
   const tile=p.locator('[data-directory-exact="'+sid+'"]');
   await tile.waitFor({state:"visible"});
   assert.equal(await tile.count(),1,"the exact future printing stays visible");
   assert.equal(await p.locator("#directory-tab-upcoming").getAttribute("aria-selected"),"true");
   return p;
  }
  async function saved(p,asOf){
   await p.waitForFunction(async({asOf,sid})=>new Promise(resolve=>{
    const open=indexedDB.open("ec5-shared-printings-v1",1);
    open.onupgradeneeded=()=>{open.transaction.abort();resolve(false)};
    open.onerror=()=>resolve(false);
    open.onsuccess=()=>{
     const db=open.result;
     try{
      const tx=db.transaction("snapshots","readonly"),get=tx.objectStore("snapshots").get("latest");
      get.onsuccess=()=>{const value=get.result;resolve(value?.asOf===asOf&&value.previews?.[0]?.card.sid===sid)};
      get.onerror=()=>resolve(false);
      tx.oncomplete=()=>db.close();
      tx.onabort=()=>{db.close();resolve(false)};
     }catch{db.close();resolve(false)}
    };
   }),{asOf,sid},{timeout:20000});
  }
  const first=await launch(day);
  await saved(first,day);
  await first.close();
  // 44 days later the previous snapshot is still admissible. All actual card
  // bytes are identical; only the publisher receipt advances.
  day="2026-12-29";
  const second=await launch(day);
  await saved(second,day);
  await second.close();
  // At 46 days the initial receipt would have expired. A cold offline open
  // must keep the later admitted copy, with no dependency on the publisher.
  offline=true;
  const cold=await launch("2026-12-31");
  await saved(cold,day);
  assert(reads>=2,"both online observations reached the ordinary app reader");
  assert.deepEqual(errors,[],"no page errors");
  await ctx.close();
  console.log(engine+" exact release cache receipt survives offline cold launch");
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
