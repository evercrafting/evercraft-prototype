const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {readFileSync}=require("node:fs");
const {gunzipSync}=require("node:zlib");
const bundled=require("../../feed5.json");
const oracle=Array.from({length:6},(_,i)=>JSON.parse(gunzipSync(readFileSync("upgrade-catalog-"+i+".bin")))).flat().find(card=>card.name==="Hazezon, Shaper of Sand");
assert(oracle?.type_line,"real Oracle metadata fixture");
const id="aaaaaaaa-1111-4111-8111-000000000001",coldId="aaaaaaaa-1111-4111-8111-000000000002",coldOracle="aaaaaaaa-2222-4111-8111-000000000002";
const coldName="Metadata QA Construct",coldType="Artifact Creature — Construct";
const feed={...bundled,prints:[[oracle.name,oracle.oracle_id,"qa","1","2026-12-10",["nonfoil"],[],null,id],[coldName,coldOracle,"qa","2","2026-12-10",["nonfoil"],[],null,coldId]]};
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(feed):name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"Viewer continuity QA");
  // A direct visit to New Releases deliberately does not fetch the entire
  // recommendation corpus. Establish the warm Oracle-cache fixture on this
  // document only; the unrelated cold card still goes through exact-print
  // network lookup, and the real detail renderer and cache index are used.
  await ctx.addInitScript(row=>{
   if(location.hash.startsWith("#/new/printings"))window.EvercraftRecommendationCatalog=[row];
  },oracle);
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url()),headers={"access-control-allow-origin":"*"};
   if(url.origin===new URL(host.base).origin)return route.continue();
   if(route.request().resourceType()==="image")return route.fulfill({path:"img/ghoulcaller-gisa-lg.webp",contentType:"image/webp",headers});
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/"+coldId){
    await new Promise(resolve=>setTimeout(resolve,150));
    return route.fulfill({json:{id:coldId,oracle_id:coldOracle,name:coldName,type_line:coldType,mana_cost:"{3}"},headers});
   }
   return route.fulfill({status:404,contentType:"application/json",body:"{}",headers});
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"?test=#/list/gisa",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:/^Sol Ring.*open card detail/i}).tap({timeout:20000});
  const viewer=page.locator(".viewer"),center=viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide');
  await viewer.waitFor();
  // Move using the visible ordinary carousel, not injected controller state.
  let index=await page.evaluate(()=>window.__ec.V.i);
  for(let i=0;i<index;i++)await page.keyboard.press("ArrowLeft");
  await page.waitForFunction(()=>window.__ec.V.i===0&&!window.__ec.V.slide&&!document.querySelector('.viewer.decklist-shared-transition')&&document.querySelector('.slot:not(.side)[aria-hidden="false"] img.hi.on')?.naturalWidth);
  const sequence=await page.evaluate(()=>window.__ec.V.list.map(card=>card.s));
  assert(sequence.length>2);
  await center.tap({force:true});
  const full=page.locator(".lb[role=dialog]");await full.waitFor();
  const settled=()=>page.waitForFunction(()=>{const v=window.__ec.LB();return v?.phase==="open"&&!v.slide&&!v.artSettle&&v.requestedIndex==null&&!v.dragging&&!v.queuedSteps?.length&&v.img?.naturalWidth});
  await settled();
  let pointer=300;
  async function swipe(step,cancel=false){
   await page.evaluate(async({step,cancel,pointer})=>{
    const v=window.__ec.LB(),stage=v.d.querySelector(".lb-stage"),x=195,y=400,dx=-step*138;
    const event=(type,offset)=>new PointerEvent(type,{pointerId:pointer,pointerType:"touch",isPrimary:true,bubbles:true,cancelable:true,clientX:x+offset,clientY:y});
    v.img.dispatchEvent(event("pointerdown",0));
    for(const offset of [dx*.35,dx*.72,dx]){stage.dispatchEvent(event("pointermove",offset));await new Promise(requestAnimationFrame);}
    stage.dispatchEvent(event(cancel?"pointercancel":"pointerup",dx));
   },{step,cancel,pointer:++pointer});
  }
  async function expectIndex(i){
   await page.waitForFunction(i=>window.__ec.LB()?.i===i,i);
   await settled();
   assert.equal(await page.evaluate(()=>window.__ec.LB().c.s),sequence[i]);
  }
  for(let cycle=0;cycle<3;cycle++){
   await swipe(-1);await expectIndex(sequence.length-1);
   await swipe(1);await expectIndex(0);
  }
  await swipe(-1,true);await expectIndex(0);
  await swipe(-1);await expectIndex(sequence.length-1);
  await page.keyboard.press("ArrowRight");await expectIndex(0);
  await full.getByRole("button",{name:"Close enlarged card"}).tap();await full.waitFor({state:"detached"});
  assert.equal(await viewer.locator('.slot:not(.side)[aria-hidden="false"]').getAttribute("data-s"),sequence[0]);
  await viewer.getByRole("button",{name:"Close and return"}).tap();await viewer.waitFor({state:"detached"});
  await page.clock.setFixedTime(new Date("2026-12-13T18:00:00Z"));
  await page.goto(host.base+"?test=#/new/printings",{waitUntil:"domcontentloaded"});
  const printings=page.locator(".magic-printing-results");await printings.locator(".directory-card").first().waitFor({timeout:30000});
  assert(await page.evaluate(oid=>window.EvercraftRecommendationCatalog?.some(row=>row.oracle_id===oid),oracle.oracle_id),"warm Oracle cache fixture is present on the direct route");
  const retained=printings.locator('[data-magic-printing-exact="'+id+'"] img');
  await retained.evaluate(img=>img.decode());
  const decoded=await retained.elementHandle();
  await page.evaluate(()=>window.__ec.refreshBrowseFeed());
  assert(await decoded.evaluate(img=>img.isConnected&&img.complete&&img.naturalWidth>0),"same-feed refresh retains the decoded exact artwork node");
  for(const [printing,type,mana] of [[id,oracle.type_line,oracle.mana_cost],[coldId,coldType,"{3}"]]){
   const tile=printings.locator('[data-magic-printing-exact="'+printing+'"]');
   await tile.scrollIntoViewIfNeeded();
   await page.evaluate(()=>{
    window.firstDetailIdentity=null;
    const observer=new MutationObserver(()=>{
     const panel=document.querySelector(".cdsheet .card-detail-panel");
     if(!panel)return;
     const line=panel.querySelector(".tl2");
     window.firstDetailIdentity={text:line?.textContent||"",mana:line?.querySelector(".mana")?.getAttribute("aria-label")||""};
     observer.disconnect();
    });
    observer.observe(document.body,{subtree:true,childList:true});
   });
   await tile.tap();
   const detail=page.locator(".cdsheet.directory-card-detail");await detail.waitFor();
   const first=await page.evaluate(()=>window.firstDetailIdentity);assert.equal(first.mana,mana||"","mana symbols exist in the first mounted detail frame");
   assert.match(first.text,new RegExp(type.replace(/[.*+?^$()|[\]\\]/g,"\\$&")),"type must exist in the first mounted detail frame");
   const initial=await detail.locator(".tl2").textContent();
   await page.waitForTimeout(750);
   assert.equal(await detail.locator(".tl2").textContent(),initial,"printing lookup never adds or displaces white identity text");
   await detail.getByRole("button",{name:"Close card detail"}).tap();await detail.waitFor({state:"detached"});
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
 }finally{await browser.close();await host.close()}
 console.log("Shared carousel wrap, canceled gesture recovery and first-paint discovery identity PASS");
})().catch(e=>{console.error(e);process.exitCode=1});
