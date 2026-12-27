"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {createHash}=require("node:crypto");
const pw=process.env.EVERCRAFT_PLAYWRIGHT||"playwright";
const {chromium,webkit,devices}=require(pw);
const {PNG}=require("node:module").createRequire(require.resolve(pw))("playwright-core/lib/utilsBundle");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE==="webkit"?"webkit":"chromium";
const spec=[
 ["qa-diregraf-colossus","Diregraf Colossus","aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"],
 ["qa-disciple-of-bolas","Disciple of Bolas","bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2"],
 ["qa-headless-rider","Headless Rider","cccccccc-cccc-4ccc-8ccc-ccccccccccc3"],
 ["qa-lord-of-the-accursed","Lord of the Accursed","dddddddd-dddd-4ddd-8ddd-ddddddddddd4"]
];
const url=(id,q="normal")=>"https://cards.scryfall.io/"+q+"/front/"+id[0]+"/"+id[1]+"/"+id+".jpg";
const printings=Object.fromEntries(spec.map(([s,n,id],i)=>[s,{id,set:"qa",cn:String(i+1),finish:"foil",normal:url(id),large:url(id,"large")}]));
const cards=Object.fromEntries(spec.map(([s])=>[s,1]));
const cardDB=Object.fromEntries(spec.map(([s,n,id],i)=>[s,{s,n,sid:id,mv:3,mc:"{2}{B}",tl:"Creature — Zombie",sec:"Creature",ci:["B"],legal:"legal",usd:1,set:"QA",setName:"Synthetic test",cn:String(i+1),fin:["nonfoil","foil"],remote:{normal:url(id),large:url(id,"large")},ot:""}]));
const deck={id:"art-fixture",name:"Synthetic art batching fixture",kind:"import",cmd:["ghoulcaller-gisa"],cards:{...cards,"ghoulcaller-gisa":1,swamp:95},status:"complete",visibility:"private",audiences:{friends:false,pods:[],discover:false},pr:printings,runs:[],newAt:{},created:1,edited:1,opened:1};
// Explicit synthetic printing fixture, not substituted production artwork.
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#1c2a52"/></svg>';
const original=fs.readFileSync("app.js"),old=original.toString();
const marker="if(!url){queueDeckArtworkFallback(e);return}";
assert.equal(old.split(marker).length,2);
const legacy=Buffer.from(old.replace(marker,"if(!url){Qn(e.parentElement,e.alt);return}"));
const digest=b=>createHash("sha256").update(b).digest("hex");
(async()=>{
 const live=await serveHomeScreen(()=>process.cwd()),baseline=await serveHomeScreen(()=>process.cwd(),{transform(name,bytes){
   if(name==="/app.js")return legacy;
   if(name==="/index.html"){
     const html=bytes.toString(),pin=digest(original);
     assert.equal(html.split(pin).length,2,"exact baseline script integrity pin");
     return html.replace(pin,digest(legacy));
   }
   return bytes;
 }});
 let browser;
 try{
  browser=await (engine==="webkit"?webkit:chromium).launch(engine==="webkit"?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  for(const layout of ["grid","list"]){
   const outputs=[];
   for(const [candidate,host] of [[false,baseline],[true,live]]){
    const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"QA",{decks:{[deck.id]:deck},pins:[],profile:{name:"QA"},cardDB,prefs:{target:3,decklistLayout:layout}});
    // Hold only the candidate's flush and backup callback. Real image requests,
    // exact retry logic, actual DOM replacements and layout remain in the app.
    // This controlled test proves batching semantics, NOT performance timing.
    if(candidate)await context.addInitScript(()=>{
      const raf=window.requestAnimationFrame.bind(window),timer=window.setTimeout.bind(window);
      let held=true,callback=null,frameCount=0,deadlineCount=0;
      window.requestAnimationFrame=function(fn){
        if(held&&fn?.name==="flushDeckArtworkFallbacks"){frameCount++;callback=fn;return -1001}
        return raf(fn);
      };
      window.setTimeout=function(fn,ms,...args){
        if(held&&fn?.name==="flushDeckArtworkFallbacks"){deadlineCount++;return -1002}
        return timer(fn,ms,...args);
      };
      window.__ecBatchFixture={counts:()=>({frameCount,deadlineCount}),release(){held=false;const fn=callback;callback=null;if(fn)raf(fn)}};
    });
    let restored=false;
    const missing=new Set(spec.slice(0,3).map(x=>x[2])),attempts=new Map();
    await context.route("**/*",r=>{
      const u=new URL(r.request().url());
      if(u.origin===new URL(host.base).origin)return r.continue();
      if(u.hostname==="cards.scryfall.io"){
        const id=u.pathname.split("/").at(-1)?.split(".")[0];
        if(missing.has(id)){
          attempts.set(id,(attempts.get(id)||0)+1);
          if(!restored)return r.fulfill({status:503,headers:{"cache-control":"no-store"},body:"artwork outage fixture"});
        }
        return r.fulfill({contentType:"image/svg+xml",headers:{"cache-control":"no-store","access-control-allow-origin":"*"},body:svg});
      }
      return r.abort();
    });
    const page=await context.newPage();page.setDefaultTimeout(20000);
    try{
      await page.goto(host.base+"#/list/art-fixture");
      await page.locator("#g-"+spec[0][0]+">.open").scrollIntoViewIfNeeded();
      assert.equal(await page.locator("#listmain").getAttribute("data-decklist-layout"),layout);
      const names=spec.slice(0,3).map(x=>x[0]);
      if(candidate){
        await page.waitForFunction(names=>names.every(s=>document.querySelector("#g-"+s+" img")?.dataset.importArtRecovered==="1"),names);
        assert.deepEqual(await page.evaluate(()=>window.__ecBatchFixture.counts()),{frameCount:1,deadlineCount:1});
        for(const s of names)assert.equal(await page.locator("#g-"+s+" .img-fallback").count(),0);
        await page.evaluate(()=>window.__ecBatchFixture.release());
      }
      for(const [s,n,id] of spec.slice(0,3)){
        const tile=page.locator("#g-"+s+" .img-fallback");
        await tile.waitFor();
        assert.equal(await tile.getAttribute("aria-label"),n+", image unavailable");
        assert.equal(await tile.getAttribute("data-retry-deck-artwork"),"1");
        assert(attempts.get(id)>=2,"actual exact-printing retries attempted");
      }
      await page.waitForFunction(id=>document.querySelector('#g-qa-lord-of-the-accursed img')?.naturalWidth>0&&document.querySelector('#g-qa-lord-of-the-accursed img').currentSrc.includes(id),spec[3][2]);
      await page.evaluate(()=>document.fonts.ready);
      // The failure state is identical only if captured at the same viewport
      // position. Avoid locator auto-scroll choosing a different fractional
      // position in the two independently loaded documents.
      await page.evaluate(s=>{
        const pane=document.getElementById("listmain"),tile=document.querySelector("#g-"+s+" .img-fallback");
        const target=Math.round(pane.scrollTop+tile.getBoundingClientRect().top-200);
        pane.scrollTo({top:target,behavior:"instant"});
      },names[0]);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const evidence=await page.evaluate(names=>names.map(s=>{
        const el=document.querySelector("#g-"+s+" .img-fallback"),r=el.getBoundingClientRect(),c=getComputedStyle(el);
        return {html:el.outerHTML,width:r.width,height:r.height,background:c.backgroundColor,radius:c.borderRadius,printing:el.deckArtworkRetry.id,parentLabel:el.parentElement.getAttribute("aria-label")};
      }),names);
      // Compare actual raster of an unchanged fixed placeholder between the
      // candidate and legacy synchronous path in the same engine/layout.
      const raster=await page.locator("#g-"+names[0]+" .img-fallback").screenshot({animations:"disabled",scale:"device"});
      const placement=await page.evaluate(s=>{
        const rect=document.querySelector("#g-"+s+" .img-fallback").getBoundingClientRect();
        return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,scrollTop:document.getElementById("listmain").scrollTop,dpr:devicePixelRatio};
      },names[0]);
      assert.deepEqual(await page.evaluate(()=>{const d=JSON.parse(localStorage.ec5).decks["art-fixture"];return {cards:d.cards,pr:d.pr}}),{cards:deck.cards,pr:printings});
      restored=true;
      for(const [s,n,id] of spec.slice(0,3)){
        const tile=page.locator("#g-"+s+">.open");
        await tile.scrollIntoViewIfNeeded();
        await page.evaluate(()=>window.dispatchEvent(new Event("online")));
        await page.waitForFunction(([s,id])=>{const im=document.querySelector("#g-"+s+" img");return im?.naturalWidth>0&&im.currentSrc.includes(id)},[s,id]);
        assert.equal(await tile.locator(".img-fallback").count(),0);
      }
      assert.deepEqual(await page.evaluate(()=>{const d=JSON.parse(localStorage.ec5).decks["art-fixture"];return {cards:d.cards,pr:d.pr}}),{cards:deck.cards,pr:printings});
      outputs.push({evidence,raster,placement});
    }finally{await context.close()}
   }
   assert.deepEqual(outputs[0].evidence,outputs[1].evidence,"exact fallback DOM, dimensions, printing and accessible labels");
   assert.deepEqual(outputs[0].placement,outputs[1].placement,"matched exact viewport placement for raster comparison");
   // PNG encoding/metadata is not visual content. Compare EVERY decoded
   // physical pixel byte, with zero tolerance and useful failure evidence.
   const a=PNG.sync.read(outputs[0].raster),b=PNG.sync.read(outputs[1].raster);
   assert.deepEqual([a.width,a.height],[b.width,b.height],"same screenshot raster dimensions");
   let changed=0,maxDelta=0,minX=a.width,minY=a.height,maxX=-1,maxY=-1;
   for(let i=0;i<a.data.length;i+=4){
     let delta=0;for(let c=0;c<4;c++)delta=Math.max(delta,Math.abs(a.data[i+c]-b.data[i+c]));
     if(!delta)continue;
     changed++;maxDelta=Math.max(maxDelta,delta);const x=(i/4)%a.width,y=Math.floor(i/4/a.width);
     minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
   }
   console.log("EC_DECKLIST_ART_RASTER",JSON.stringify({engine,layout,identicalPNG:outputs[0].raster.equals(outputs[1].raster),width:a.width,height:a.height,changedPixels:changed,maxDelta,bounds:changed?{minX,minY,maxX,maxY}:null,placement:outputs[0].placement}));
   assert.equal(changed,0,"fixed fallback decoded pixels must match legacy rendering exactly");
   console.log("EC_DECKLIST_ART_BATCH_PASS",JSON.stringify({engine,layout,oldReplacements:3,newReplacements:3,scheduledFrames:1,rasterIdentical:true,exactReconnect:true,acceptanceTiming:false}));
  }
 }finally{await browser?.close();await live.close();await baseline.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
