const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const engine=wk?"webkit":"chromium";
// Corner-safe enlarged bitmaps must cost no data until a card is actually
// enlarged or held: scrolling, plain touches and cancelled holds prepare
// nothing. A failed preparation is retried, and the cache stays bounded and
// revokes the blob URLs it drops.
const fixture=name=>fs.readFileSync(path.join(__dirname,"..","fixtures","corner-scans",name));
const JPG={large:fixture("beb-large.jpg"),normal:fixture("beb-normal.jpg")};
const PNG=fixture("beb-png.png");

async function open(browser,host,options={}){
 const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
 await useLocalLibrary(ctx,"Corner data QA");
 const log=[];
 const state={failCornerFetch:false,failed:0};
 await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
  const req=r.request(),url=new URL(req.url());
  const cors={"access-control-allow-origin":"*"};
  if(url.hostname==="cards.scryfall.io"){
   log.push({path:url.pathname,type:req.resourceType(),at:Date.now()});
   // Only the corner-safe preparation reads artwork with fetch(); <img> loads are "image".
   if(state.failCornerFetch&&req.resourceType()==="fetch"){state.failed++;return r.abort()}
   if(url.pathname.startsWith("/png/"))return options.png===false?r.abort():r.fulfill({body:PNG,contentType:"image/png",headers:cors});
   const tier=url.pathname.startsWith("/large/")?"large":"normal";
   return r.fulfill({body:JPG[tier],contentType:"image/jpeg",headers:cors});
  }
  return r.fulfill({status:404,contentType:"application/json",body:"{}",headers:cors});
 });
 const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 return {ctx,page,log,state,errors};
}
const heavy=entries=>entries.filter(e=>e.path.startsWith("/png/")||e.path.startsWith("/large/"));
const fetched=entries=>entries.filter(e=>e.type==="fetch");

async function touchScroll(page,selector){
 const box=await page.locator(selector).first().boundingBox().catch(()=>null);
 const x=box?Math.round(box.x+box.width/2):195,y=box?Math.round(Math.min(box.y+box.height/2,600)):500;
 const end=Date.now()+5000;
 while(Date.now()<end){
  await page.mouse.move(x,y);
  await page.evaluate(()=>{const el=[...document.querySelectorAll("*")].find(n=>n.scrollHeight>n.clientHeight+200&&/(auto|scroll)/.test(getComputedStyle(n).overflowY));if(el)el.scrollTop+=600;else window.scrollBy(0,600)});
  await page.waitForTimeout(250);
 }
}

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const results={};
 try{
  // 1. Scrolling the Card Directory, with touches on cards, downloads no PNG
  //    and triggers no corner-safe fetch.
  {
   const {ctx,page,log,errors}=await open(browser,host);
   await page.goto(host.base+"?test=#/list/gisa",{waitUntil:"domcontentloaded"});
   await page.getByRole("button",{name:/open card detail/i}).first().waitFor({timeout:20000});
   await page.waitForTimeout(1200);
   const before=log.length;
   const card=page.locator(".gc img").first();
   if(await card.count()){
    const b=await card.boundingBox();
    if(b){await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height/2+40);await page.mouse.up();}
   }
   await touchScroll(page,".gc");
   await page.waitForTimeout(800);
   const during=log.slice(before);
   results.directoryScroll={requests:during.length,png:during.filter(e=>e.path.startsWith("/png/")).length,cornerFetches:fetched(during).length};
   // Main itself loads some large/<img> PNG art while the deck scrolls, so the
   // corner preparation is identified by its fetch() reads (image loads are
   // "image"), and PNG/large image loads must not exceed main's own.
   const heavyFetches=heavy(during).filter(e=>e.type==="fetch");
   results.directoryScroll.heavyFetches=heavyFetches.length;
   assert.equal(heavyFetches.length,0,"scrolling or touching cards must not fetch PNG or large artwork: "+JSON.stringify(heavyFetches));
   assert.equal(results.directoryScroll.cornerFetches,0,"scrolling or touching cards must not fetch artwork for corner preparation: "+JSON.stringify(during));
   assert(during.filter(e=>e.path.startsWith("/png/")).length<=1,"scrolling must not add PNG downloads beyond main's own: "+JSON.stringify(during));
   assert.deepEqual(errors,[]);
   await ctx.close();
  }

  // 2. Opening card detail (sheet mount and image loads) prepares nothing;
  //    enlarging prepares only the shown card.
  {
   const {ctx,page,log,errors}=await open(browser,host,{png:false});
   await page.goto(host.base+"?test=#/list/gisa");
   const opener=page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).first();
   await opener.waitFor({timeout:20000});await page.waitForTimeout(500);
   await opener.tap();
   const viewer=page.locator(".viewer");await viewer.waitFor();
   await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition")&&document.querySelector('.viewer .slot:not(.side)[aria-hidden="false"] img.hi.on')?.naturalWidth,{},{timeout:20000});
   await page.waitForTimeout(1500);
   const detailFetches=fetched(log);
   results.detail={cornerFetches:detailFetches.length};
   assert.equal(detailFetches.length,0,"opening card detail must not fetch artwork for corner preparation: "+JSON.stringify(detailFetches));
   const before=log.length;
   await viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide').first().tap();
   await page.locator(".lb[role=dialog]").waitFor();
   await page.waitForFunction(()=>document.querySelector(".lb .lb-img")?.dataset.ecCornerSafe==="safe",{},{timeout:10000});
   const after=fetched(log.slice(before));
   const ids=new Set(after.map(e=>e.path.split("/").pop()));
   results.enlarge={cornerFetches:after.length,cards:ids.size,paths:after.map(e=>e.path.slice(0,12))};
   assert(after.length>=1,"enlarging prepares the shown card");
   assert.equal(ids.size,1,"only the one enlarged card is prepared: "+JSON.stringify(after));
   assert.deepEqual(errors,[]);
   await ctx.close();
  }

  // 3. A failed preparation is retried on the next hold of the enlarged card.
  {
   const {ctx,page,state,errors}=await open(browser,host,{png:false});
   state.failCornerFetch=true;
   await page.goto(host.base+"?test=#/list/gisa");
   const opener=page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).first();
   await opener.waitFor({timeout:20000});await page.waitForTimeout(500);
   await opener.tap();
   const viewer=page.locator(".viewer");await viewer.waitFor();
   await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition")&&document.querySelector('.viewer .slot:not(.side)[aria-hidden="false"] img.hi.on')?.naturalWidth,{},{timeout:20000});
   await page.waitForTimeout(500);
   await viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide').first().tap();
   await page.locator(".lb[role=dialog]").waitFor();
   await page.waitForFunction(()=>document.querySelector(".lb .lb-img")?.dataset.ecCornerSafe==="failed",{},{timeout:10000});
   assert(state.failed>=1,"the first corner preparation failed");
   state.failCornerFetch=false;
   const card=page.locator(".lb .lb-img:not([aria-hidden])").first();
   const touch=type=>card.evaluate((img,type)=>{
    const r=img.getBoundingClientRect();
    img.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:"touch",pointerId:51,isPrimary:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2,buttons:type==="pointerdown"?1:0}));
   },type);
   await touch("pointerdown");await page.waitForTimeout(700);await touch("pointercancel");
   await page.waitForTimeout(400);
   // The OS lift keeps the shown bitmap frozen; a fresh short touch ends it.
   await touch("pointerdown");await touch("pointerup");
   await page.waitForFunction(()=>(document.querySelector(".lb .lb-img")?.getAttribute("src")||"").startsWith("blob:"),{},{timeout:10000});
   results.retry={failedFetches:state.failed,safeAfterHold:true};
   assert.deepEqual(errors,[]);
   await ctx.close();
  }

  // 4. The cache is bounded; dropped blob URLs are revoked.
  {
   const {ctx,page,errors}=await open(browser,host,{png:false});
   await page.addInitScript(()=>{
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    window.__cornerBlobs={live:new Set(),peak:0,created:0};
    URL.createObjectURL=blob=>{const url=create(blob);if(blob&&blob.type==="image/png"){window.__cornerBlobs.live.add(url);window.__cornerBlobs.created++;window.__cornerBlobs.peak=Math.max(window.__cornerBlobs.peak,window.__cornerBlobs.live.size)}return url};
    URL.revokeObjectURL=url=>{window.__cornerBlobs.live.delete(url);return revoke(url)};
   });
   await page.goto(host.base+"?test=#/list/gisa");
   const names=await page.getByRole("button",{name:/open card detail/i}).evaluateAll(bs=>bs.map(b=>b.getAttribute("aria-label")));
   let opened=0;
   for(const name of [...new Set(names)].slice(0,9)){
    const opener=page.getByRole("button",{name,exact:true}).first();
    if(!await opener.count())continue;
    await opener.scrollIntoViewIfNeeded();await opener.tap();
    const viewer=page.locator(".viewer");await viewer.waitFor();
    await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition")&&document.querySelector('.viewer .slot:not(.side)[aria-hidden="false"] img.hi.on')?.naturalWidth,{},{timeout:20000});
    await page.waitForTimeout(300);
    await viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide').first().tap();
    await page.locator(".lb[role=dialog]").waitFor();
    await page.waitForFunction(()=>["safe","original"].includes(document.querySelector(".lb .lb-img")?.dataset.ecCornerSafe),{},{timeout:10000}).catch(()=>{});
    await page.waitForTimeout(300);
    opened++;
    await page.getByRole("button",{name:"Close enlarged card"}).tap();
    await page.locator(".lb[role=dialog]").waitFor({state:"detached",timeout:10000});
    const closeDetail=page.locator('.viewer [aria-label="Close card detail"], .viewer .vx').first();
    if(await closeDetail.count())await closeDetail.tap().catch(()=>{});
    await viewer.waitFor({state:"detached",timeout:10000}).catch(()=>page.goBack());
    await page.waitForTimeout(300);
   }
   const blobs=await page.evaluate(()=>({live:window.__cornerBlobs.live.size,peak:window.__cornerBlobs.peak,created:window.__cornerBlobs.created}));
   results.cache={opened,...blobs};
   assert(opened>=7,"opened enough different cards to overflow the cache: "+opened);
   assert(blobs.created>6,"corner-safe bitmaps were created: "+JSON.stringify(blobs));
   assert(blobs.live<=7,"corner-safe cache stays bounded, live blob URLs: "+JSON.stringify(blobs));
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log("PASS",engine,"corner-safe data, retry and cache",JSON.stringify(results));
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
