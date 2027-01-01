// Quick Add: actual long-deck-name receipt geometry, responsive and accessible.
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
  // Each viewport gets a fresh, real add. Never resize an already-expiring toast.
  for(const [mode,width] of [["reduced",320],["reduced",355],["reduced",375],["phone",390],["phone",430],["phone",440]]){
   const mobile=mode!=="desktop",reduce=mode==="reduced";
   const context=await browser.newContext({...mobile?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:mobile?{width,height:844}:{width:1100,height:900},serviceWorkers:"block",reducedMotion:reduce?"reduce":"no-preference"});
   try{
  await useLocalLibrary(context,"Quick add QA",{decks:{gisa:{
      id:"gisa",name:"Gandalf: MDFC Land Test — a much longer deck name",kind:"custom",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:98},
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
  // Capture actual geometry in the page immediately after the existing flight
  // rehomes the same settled toast into body and the chooser closes. This
  // observes the normal lifetime (including hit testing) without a clock
  // override, CSS override, late viewport resize or client polling race.
  await page.evaluate(()=>{
   const snapshot=()=>{
    const nodes=document.querySelectorAll("body>.ec-notice[data-discovery-add]");
    const n=nodes[0];
    if(!n||n.inert||n.hasAttribute("data-discovery-add-pending")||document.querySelector("dialog.discovery-deck-selector[open]"))return;
    const bounds=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom,r:r.right}};
    const q=s=>n.querySelector(s),title=q(".ec-notice-title"),name=q(".discovery-add-toast-name"),
      count=q(".discovery-add-toast-count"),thumb=q(".discovery-add-toast-thumb"),
      actions=q(".ec-notice-actions"),undo=actions.querySelector("button"),open=actions.querySelector("a");
    const lines=e=>{const r=document.createRange();r.selectNodeContents(e);return new Set([...r.getClientRects()].map(x=>Math.round(x.y))).size};
    const hit=e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    window.quickAddReceiptGeometry={outer:bounds(n),title:bounds(title),name:bounds(name),count:bounds(count),thumb:bounds(thumb),
      undo:bounds(undo),open:bounds(open),nameText:name.textContent,countText:count.textContent,toastCount:nodes.length,
      openLines:lines(open),nameLines:lines(name),undoHit:hit(undo),openHit:hit(open),opacity:Number(getComputedStyle(n).opacity)};
    observer.disconnect();
   };
   const observer=new MutationObserver(snapshot);
   observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["inert","open","data-discovery-add-pending"]});
  });
  const destination=chooser.getByRole("button",{name:"Gandalf: MDFC Land Test — a much longer deck name",exact:true});
  await destination.waitFor();await press(destination);
  await chooser.waitFor({state:"detached",timeout:15000});
  await page.waitForFunction(()=>!!window.quickAddReceiptGeometry);
  const g=await page.evaluate(()=>window.quickAddReceiptGeometry),msg=JSON.stringify({width,g});
  assert.equal(g.toastCount,1,msg);
  assert.equal(g.countText,"100 / 100",msg);
  assert(g.opacity>0,msg);
   assert(g.outer.x>=10&&g.outer.r<=width-10,msg);
   assert(g.title.r<=g.count.x+1&&Math.abs(g.title.y-g.count.y)<8,msg);
   assert(g.name.y>=g.title.b-1&&g.name.x>=g.title.x-1&&g.name.r<=g.outer.r,msg);
   assert(g.nameText==="Gandalf: MDFC Land Test — a much longer deck name",msg);
   assert(g.nameLines===1&&g.openLines===1,msg);
   assert(Math.abs(g.undo.y-g.open.y)<2&&g.undo.r<=g.open.x+1,msg);
   assert(g.undo.y>=g.name.b-1&&g.undo.w>=44&&g.undo.h>=44&&g.open.w>=44&&g.open.h>=44,msg);
   assert(g.undoHit&&g.openHit&&g.open.r<=g.outer.r&&g.open.b<=g.outer.b,msg);
  assert.deepEqual(errors,[]);
  console.log(engine,mode,width,"actual long-name toast: stable text rails, one-line actions, 44px targets PASS");
   }finally{await context.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
