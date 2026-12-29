// Owner-reported Overview, Library popup, ellipsis, Synergy detail and
// browse quick-add journeys. Disposable local library; no real deck writes.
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
  await useLocalLibrary(context,"Header and card detail QA");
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
  const sort=page.locator("#dsort-trigger");
  await sort.waitFor();
  await page.waitForFunction(()=>!!document.querySelector("#app>.primary-header-frost"));
  await page.evaluate(()=>{
   window.headerLayer=document.querySelector("#app>.primary-header-frost");
   window.headerBase=getComputedStyle(document.querySelector("#app>.bar")).backgroundColor;
  });
  for(let i=0;i<2;i++){
   await sort.tap();
   const menu=page.locator(".ec-instant-picker-menu.is-open");
   await menu.waitFor({state:"visible"});
   assert.equal(await page.evaluate(()=>document.querySelector("#app>.primary-header-frost")===window.headerLayer&&getComputedStyle(document.querySelector("#app>.bar")).backgroundColor===window.headerBase),true,"sort popup must not retire the glass header or darken the top");
   await page.keyboard.press("Escape");
   await menu.waitFor({state:"hidden"});
  }
  const dot=page.locator("#dlist [data-dmore]").first();
  await dot.scrollIntoViewIfNeeded();
  await dot.evaluate(button=>{
   window.dotResult=null;
   const glyph=button.querySelector("[data-ec-ellipsis]");
   // Record every inline press scale the glyph receives, even when a busy
   // device presents no animation frame while the short press is visible.
   window.dotPressed=false;
   new MutationObserver(records=>{for(const m of records){const v=parseFloat((/(?:^|;)\s*scale:\s*([\d.]+)/.exec(m.oldValue||"")||[])[1]||"");const n=parseFloat(glyph.style.scale||"");if((v>0&&v<.96)||(n>0&&n<.96))window.dotPressed=true;}}).observe(glyph,{attributes:true,attributeFilter:["style"],attributeOldValue:true});
   const base=button.getBoundingClientRect();
   button.addEventListener("pointerdown",()=>{
    const frames=[],start=performance.now();
    const frame=now=>{
     const r=button.getBoundingClientRect();
     frames.push({scale:Number(getComputedStyle(glyph).scale)||1,delta:Math.abs(r.width-base.width)+Math.abs(r.height-base.height)});
     const active=document.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback"&&(a.playState==="running"||a.pending));
     if(now-start<1500)requestAnimationFrame(frame);else window.dotResult=frames;
    };
    // Document capture starts the real press animation before this bubbles.
    // Include that presented state because WebKit can coalesce the first frame.
    const initial=button.getBoundingClientRect();
    frames.push({scale:Number(getComputedStyle(glyph).scale)||1,delta:Math.abs(initial.width-base.width)+Math.abs(initial.height-base.height)});
    requestAnimationFrame(frame);
   },{once:true});
  });
  await dot.tap();
  await page.locator(".dmore").waitFor();
  await page.waitForFunction(()=>Array.isArray(window.dotResult));
  const frames=await page.evaluate(()=>window.dotResult);
  assert(frames.some(row=>row.scale<.96&&row.scale>.75)||await page.evaluate(()=>window.dotPressed===true),"Library ellipse uses actual glyph press motion");
  assert(frames.every(row=>row.delta<.5),"Library button does not resize");
  await page.locator(".sheet:has(.dmore) [data-a=closesheet]").tap();
  await page.locator(".dmore").waitFor({state:"detached"});
  await page.evaluate(()=>location.hash="#/analysis/gisa");
  await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
  await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:60000});
  const count=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run=>run.manual).at(-1)?.engine?.commanderPolicy?.membership?.count);
  await page.evaluate(()=>location.hash="#/deck/gisa");
  const overview=page.locator("main.deck-overview");
  await overview.waitFor();
  if(Number.isInteger(count))assert.equal(await overview.locator(".gcchip b").innerText(),String(count),"Overview uses authoritative policy count");
  const poses=await overview.evaluate(async el=>{
   const header=document.querySelector("#app>.bar"),back=header.querySelector("[data-ec-context-back]"),rows=[];
   for(const scroll of [0,70,220,380,100,0,280,0]){
    el.scrollTop=scroll;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const style=getComputedStyle(header);
    const h=header.getBoundingClientRect(),b=back.getBoundingClientRect();
    rows.push({top:el.scrollTop,paint:style.backgroundColor,width:h.width,height:h.height,bw:b.width,bh:b.height,
     sameCenter:Math.abs((h.left+h.right)-(b.left+b.right))<1&&Math.abs((h.top+h.bottom)-(b.top+b.bottom))<1,
     backdrop:style.backdropFilter||style.webkitBackdropFilter,uncovered:!header.contains(document.elementFromPoint(Math.min(innerWidth-10,h.right+20),h.top+h.height/2))});
   }return rows;
  });
  assert(poses.some(row=>row.top>60),"exercise the actual scrolled Overview state");
  assert(poses.every(row=>row.width<=44&&row.height<=44&&row.bw>=44&&row.bh>=44&&row.sameCenter&&row.uncovered&&row.backdrop==="none"&&row.paint===poses[0].paint),
    "only the compact Back control has stable paint; no full-width opaque strip at any scroll threshold: "+JSON.stringify(poses));
  await page.locator("#capin").getByRole("link",{name:"Synergy",exact:true}).tap();
  const tiles=page.locator(".synergy-results [data-synergy-name]");
  await tiles.first().waitFor({timeout:60000});
  await tiles.first().tap();
  const viewer=page.getByRole("dialog",{name:"Card viewer"});
  await viewer.waitFor();
  await viewer.getByText("Why It Fits",{exact:true}).waitFor();
  const evidence=await viewer.evaluate(v=>{
   const market=v.querySelector(".card-panel-market"),why=v.querySelector(".card-panel-role .why"),rule=v.querySelector(".synergy-evidence-rule"),
      source=v.querySelector(".card-panel-attribution"),extra=v.querySelector(".card-panel-extras");
   return {gap:why.getBoundingClientRect().top-market.getBoundingClientRect().bottom,
    printing:getComputedStyle(v.querySelector(".card-panel-printing")).display,
    actions:getComputedStyle(v.querySelector(".card-panel-actions")).display,
    title:getComputedStyle(rule.querySelector("b")).color,body:getComputedStyle(rule.querySelector("p")).color,
    after:!!(extra.compareDocumentPosition(source)&Node.DOCUMENT_POSITION_FOLLOWING)};
  });
  assert(evidence.gap>=-1&&evidence.gap<36,"Why It Fits begins immediately after actual facts: "+JSON.stringify(evidence));
  assert.equal(evidence.printing,"none");assert.equal(evidence.actions,"none");
  assert.notEqual(evidence.title,evidence.body);assert(evidence.after);
  await page.goBack();
  await viewer.waitFor({state:"detached"});
  await page.evaluate(()=>location.hash="#/cards");
  await page.locator("#cq").fill("Sol Ring");
  const ringTile=page.locator('[data-cxpick="sol-ring"]').first();
  await ringTile.waitFor();await ringTile.tap();
  const detail=page.locator(".cdsheet");
  await detail.waitFor();
  const quick=detail.locator(".browse-card-quick-add");
  await quick.waitFor({state:"visible"});await quick.scrollIntoViewIfNeeded();
  assert.equal(await detail.locator(".directory-card-strategy,[data-a=askcard]").count(),0);
  assert.equal(await detail.locator("#cd-scryfall").innerText(),"View on Scryfall");
  const title=detail.locator(".card-panel-name");
  const before=await title.boundingBox();
  const beforeSave=await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks));
  await quick.tap();
  const chooser=page.locator("dialog.discovery-deck-selector");
  await chooser.waitFor({state:"visible"});
  await chooser.getByRole("heading",{name:"Add to Deck",exact:true}).waitFor();
  assert(await chooser.locator("[data-deck-row]").count()>0);
  assert.deepEqual(await title.boundingBox(),before,"quick add does not expand or move the card title");
  await chooser.getByRole("button",{name:"Close deck selection"}).tap();
  await chooser.waitFor({state:"detached"});
  assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks)),beforeSave,"opening and cancelling a quick-add cannot alter a deck");
  assert.deepEqual(errors,[]);
  console.log(engine,"Library header continuity, real ellipsis, Overview count/scroll, Synergy density and public quick-add PASS");
 }finally{await context?.close();await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
