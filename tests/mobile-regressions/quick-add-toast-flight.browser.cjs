// Quick Add: actual UI geometry, one immutable source and one toast.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {rendererTransform}=require("../support/render-app-functions.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const ring=require("../fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:rendererTransform(process.cwd())});let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const mode of ["phone","reduced","desktop"]){
   const mobile=mode!=="desktop",reduce=mode==="reduced";
   const context=await browser.newContext({...mobile?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:mobile?{width:reduce?320:390,height:844}:{width:1100,height:900},serviceWorkers:"block",reducedMotion:reduce?"reduce":"no-preference"});
   try{
  await useLocalLibrary(context,"Quick add QA",{decks:{gisa:{
      id:"gisa",name:"Quick add target",kind:"custom",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:98},
      pr:{},runs:[],newAt:{},protect:[],notes:[],tests:[],status:"draft",created:1,edited:1,opened:1,target:4
  }}});
  const fixture=await commanderBrowserFixture();
  await context.route("**/*",route=>{
   const url=new URL(route.request().url()),origin=new URL(host.base).origin,payload=fixture.routes.get(url.href);
   const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept,content-type,cache-control,pragma"};
   if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
   if(url.origin===origin)return route.continue();
   if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
   if(url.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp",headers});
   if(url.hostname==="api.scryfall.com"){
    if(url.pathname==="/cards/autocomplete")return route.fulfill({json:{data:[]},headers});
    if(url.pathname==="/cards/search"&&(/sol ring/i.test(url.searchParams.get("q")||"")||(url.searchParams.get("q")||"").includes(ring.oracle_id)))
     return route.fulfill({json:{object:"list",total_cards:1,has_more:false,data:[ring]},headers});
    if(url.pathname==="/cards/"+ring.id||url.pathname==="/cards/"+ring.set+"/"+ring.collector_number)return route.fulfill({json:ring,headers});
   }
   return route.fulfill({status:404,body:"{}",contentType:"application/json",headers});
  });
  const page=await context.newPage();page.setDefaultTimeout(25000);
  const press=locator=>mobile?locator.tap():locator.click();
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
  await page.locator("#dlist [data-dmore]").first().waitFor();
  await page.evaluate(()=>location.hash="#/cards");
  await page.waitForFunction(()=>location.hash==="#/cards"&&document.querySelector("#dlist")==null&&document.querySelector("#cq"));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  if(mode==="desktop"){
    // Force the background refresh between focusing the field and inserting text.
    await page.locator("#cq").focus();
    await page.evaluate(()=>window.__renderTest(({rerender})=>rerender()));
    assert.equal(await page.evaluate(()=>{
      const el=document.querySelector("#cq");
      return !!el&&document.activeElement===el;
    }),true,
      "Card Directory refresh preserves search focus");
    await page.locator("#cq").fill("");
  }
  await page.locator("#cq").fill("Sol Ring");
  if(mode==="desktop"){
    await page.locator("#cq").evaluate(el=>{el.focus({preventScroll:true});el.setSelectionRange(2,5,"forward");});
    await page.evaluate(()=>window.__renderTest(({rerender})=>rerender()));
    assert.deepEqual(await page.evaluate(()=>{
      const el=document.querySelector("#cq");
      return {focused:!!el&&document.activeElement===el,value:el?.value,start:el?.selectionStart,end:el?.selectionEnd};
    }),{focused:true,value:"Sol Ring",start:2,end:5},"Card Directory refresh preserves query and selection");
  }
  const tile=page.locator('[data-cxpick="sol-ring"]').first();
  await tile.waitFor();await press(tile);
  const detail=page.locator(".viewer.browse-card-viewer"),quick=detail.locator(".ec-add-to-deck-icon");
  await quick.waitFor();await quick.scrollIntoViewIfNeeded();
  await detail.locator(".slot:not(.side) .slide img.hi.on").evaluate(img=>img.decode());
  const nameBox=await detail.locator(".card-panel-name").boundingBox(),button=await quick.boundingBox();
  assert(button.x>=nameBox.x+nameBox.width-1,"Add to Deck + icon belongs at top right of card panel header");
  assert(Math.abs(button.y+button.height/2-(nameBox.y+nameBox.height/2))<14,"Add to Deck + icon is vertically aligned with card name");
  await press(quick);
  const chooser=page.locator("dialog.discovery-deck-selector");await chooser.waitFor();
  const preview=chooser.locator(".discovery-add-preview");await preview.waitFor();
  await preview.evaluate(img=>img.decode());
  const head=await chooser.locator(".pk-head").boundingBox(), art=await preview.boundingBox(),close=await chooser.getByRole("button",{name:"Close deck selection"}).boundingBox(),title=await chooser.getByRole("heading",{name:"Add to Deck",exact:true}).boundingBox();
  assert(art.width>=50&&art.height>=69,"readable larger preview");
  assert(close.x>title.x+title.width-1&&close.y>=head.y&&close.y+close.height<=head.y+head.height,"close belongs in header, not another row");
  assert(title.y>=head.y&&title.y+title.height<=head.y+head.height,"centered header");
  assert.equal(await chooser.locator("footer button").count(),0);
  await chooser.evaluate(dialog=>{
   const source=document.querySelector(".viewer.browse-card-viewer .slot:not(.side) .slide img.hi.on"),preview=dialog.querySelector(".discovery-add-preview"),rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
   const initial=rect(source),previewInitial=rect(preview);
   let toast,thumb,seenGhost,landingRect;
   const records=[],events=[],frames=[];
   const native=Element.prototype.animate;
   Element.prototype.animate=function(keys,opts){
     if(this.matches(".discovery-add-flight,.ec-notice[data-discovery-add],.discovery-add-toast-thumb")){
       records.push({kind:this.className,keys:JSON.parse(JSON.stringify(keys)),options:JSON.parse(JSON.stringify(opts))});
     }
     return native.call(this,keys,opts);
   };
   const observer=new MutationObserver(()=>{
     const ghost=dialog.querySelector(".discovery-add-flight"),current=document.querySelector(".ec-notice[data-discovery-add]");
     if(current&&!toast){toast=current;thumb=current.querySelector(".discovery-add-toast-thumb");events.push({type:"toast",count:current.querySelector(".discovery-add-toast-count").textContent});}
     if(ghost&&!seenGhost){seenGhost=ghost;events.push({type:"ghost",clone:ghost!==source&&ghost!==preview});}
     if(toast&&toast.parentElement===dialog&&seenGhost&&!ghost&&!landingRect)landingRect=rect(toast);
     if(toast&&toast.parentElement===document.body&&!dialog.open){
       observer.disconnect();Element.prototype.animate=native;
       window.flightEvidence={records,events,frames,sameToast:document.querySelector(".ec-notice[data-discovery-add]")===toast,landingRect,afterRect:rect(toast),sourceSame:document.querySelector(".viewer.browse-card-viewer .slot:not(.side) .slide img.hi.on")===source,initial,previewInitial,sourceFinal:rect(source)};
     }
   });
   observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["open","data-discovery-add-pending"]});
   const frame=()=>{
     if(!dialog.open)return;
     frames.push({source:document.querySelector(".viewer.browse-card-viewer .slot:not(.side) .slide img.hi.on")===source,rect:rect(source),preview:rect(preview)});
     requestAnimationFrame(frame);
   };
   requestAnimationFrame(frame);
  });
  const destination=chooser.getByRole("button",{name:/Quick add target/});await destination.waitFor();await press(destination);
  await chooser.waitFor({state:"detached",timeout:15000});
  await page.waitForFunction(()=>!!window.flightEvidence);
  const actual=await page.evaluate(()=>window.flightEvidence);
  const toast=page.locator("body>.ec-notice[data-discovery-add]");await toast.waitFor();
  assert.equal(await toast.count(),1);
  assert.match(await toast.innerText(),/Card added/);
  assert.equal(await toast.locator(".discovery-add-toast-count").innerText(),"100 / 100");
  assert(actual.sameToast&&actual.sourceSame,"same toast and original image survive handoff");
  const closeEnough=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1.5);
  assert(closeEnough(actual.initial,actual.sourceFinal),"source image does not move");
  assert(actual.frames.every(f=>f.source&&closeEnough(f.rect,actual.initial)&&closeEnough(f.preview,actual.previewInitial)),"source and preview never translate/resize");
  const ghost=actual.records.filter(r=>r.kind==="discovery-add-flight"),reveal=actual.records.find(r=>String(r.kind).includes("ec-notice")),pulse=actual.records.find(r=>String(r.kind).includes("discovery-add-toast-thumb"));
  if(reduce){
   assert.equal(ghost.length,0,"reduced motion has no flight");
   assert.equal(pulse,undefined);
   assert(reveal.keys.every(k=>!k.transform),"reduced motion fade only");
  }else{
   assert.equal(actual.events.find(e=>e.type==="toast").count,"99 / 100","count ticks at landing");
   assert(actual.events.find(e=>e.type==="ghost")?.clone,"only ghost moves");
   assert.deepEqual(ghost.map(r=>r.options.duration),[120,420,84]);
   assert.match(ghost[0].keys[1].transform,/scale\(1\.04\) rotate\(3deg\)/);
   assert.match(ghost[1].keys.at(-1).transform,/rotate\(-6deg\)/);
   assert.equal(ghost[2].options.delay,336);
   assert.equal(reveal.options.delay,300);assert.equal(reveal.options.duration,200);
   assert(pulse&&pulse.keys.some(k=>k.transform==="scale(1.08)"),"thumbnail pulse");
   assert(actual.landingRect&&closeEnough(actual.landingRect,actual.afterRect),"same thumbnail viewport anchor across handoff");
  }
  const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
  assert.equal(saved.cards["sol-ring"],1);assert.equal(saved.pr["sol-ring"].id,ring.id);
  assert.deepEqual(errors,[]);
  console.log(engine,mode,"actual one-tap ghost+toast, stationary original, count, header alignment and reduced motion PASS");
   }finally{await context.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
