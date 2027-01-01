// Owner-reported quick add and delayed pointer halo. Disposable local library.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const ring=require("../fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser,context;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"no-preference"});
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
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
  await page.locator("#dlist [data-dmore]").first().waitFor();
  const target="gisa";
  await page.evaluate(()=>location.hash="#/cards");
  await page.locator("#cq").fill("Sol Ring");
  const tile=page.locator('[data-cxpick="sol-ring"]').first();
  await tile.waitFor();await tile.tap();
  const detail=page.locator(".viewer.browse-card-viewer"),quick=detail.locator(".ec-add-to-deck-icon");
  await quick.waitFor({state:"visible"});await quick.scrollIntoViewIfNeeded();
  assert.equal(await quick.getAttribute("aria-label"),"Add to deck");
  assert.equal(await detail.locator("[data-a=cdtargets]:visible").count(),1);
  assert.equal(await quick.evaluate(el=>el.querySelector("svg")!==null),true);
  const title=await detail.locator(".card-panel-name").boundingBox();
  const chooser=page.locator("dialog.discovery-deck-selector");
  const before=await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks));
  await quick.tap();await chooser.waitFor();
  assert.equal(await chooser.locator("footer button").count(),0,"no second confirmation");
  await chooser.getByRole("button",{name:"Close deck selection"}).tap();
  await chooser.waitFor({state:"detached"});
  assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks)),before);
  assert.deepEqual(await detail.locator(".card-panel-name").boundingBox(),title);
  // Delayed pointer-restored focus must not paint an outline. Sample after
  // the owner-reported 3-second delay, then verify intentional keyboard focus.
  const outlines=await quick.evaluate(async el=>{
    const states=[];
    for(const ms of [0,1000,2100,1000]){
      if(ms)await new Promise(resolve=>setTimeout(resolve,ms));
      const style=getComputedStyle(el);
      states.push({outline:style.outlineStyle,width:style.outlineWidth,pointer:document.documentElement.hasAttribute("data-ec-input-pointer")});
    }
    return states;
  });
  assert(outlines.every(x=>x.pointer&&x.outline==="none"),JSON.stringify(outlines));
  await page.keyboard.press("Tab");
  await quick.focus();
  assert.equal(await quick.evaluate(el=>document.documentElement.hasAttribute("data-ec-input-pointer")),false);
  assert.equal(await quick.evaluate(el=>getComputedStyle(el).outlineStyle),"solid","keyboard navigation retains focus outline");
  await detail.locator(".slot:not(.side) .slide img.hi.on").evaluate(img=>img.decode());
  await quick.tap();await chooser.waitFor();
  const preview=chooser.locator(".discovery-add-preview");
  await preview.waitFor();
  await preview.evaluate(img=>img.decode());
  await chooser.evaluate(dialog=>{
    window.ecAddFlightSeen=false;
    new MutationObserver(()=>{if(dialog.querySelector(".discovery-add-flight"))window.ecAddFlightSeen=true;}).observe(dialog,{childList:true});
  });
  const destination=chooser.getByRole("button",{name:/Quick add target/});
  await destination.waitFor();
  assert.equal(await destination.isEnabled(),true,await destination.innerText());
  await destination.tap();
  await chooser.waitFor({state:"detached",timeout:15000});
  assert.equal(await page.evaluate(()=>window.ecAddFlightSeen),true,"completed card uses the exact visible preview in its destination flight");
  const saved=await page.evaluate(id=>JSON.parse(localStorage.ec5).decks[id],target);
  assert.equal(saved.cards["sol-ring"],1,"one destination tap commits exactly one card");
  assert.equal(saved.pr["sol-ring"].id,ring.id,"selected printing preserved");
  await quick.tap();await chooser.waitFor();
  assert.equal(await chooser.getByRole("button",{name:/Quick add target/}).isEnabled(),false,"singleton duplicate blocked");
  await chooser.getByRole("button",{name:"Close deck selection"}).tap();
  await chooser.waitFor({state:"detached"});
  assert.deepEqual(errors,[]);
  console.log(engine,"Single-tap exact save, duplicate guard, cancel, Silver White and delayed pointer/keyboard focus PASS");
 }finally{await context?.close();await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
