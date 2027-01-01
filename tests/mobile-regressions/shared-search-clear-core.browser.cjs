const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const saved=require("../fixtures/mme221-library-state.json");
const bundled=require("../../feed5.json");
const releaseFixture=require("../fixtures/card-directory-live-releases.json");
const feed={...bundled,previews:releaseFixture.previews.map(row=>({...row,card:{...row.card,s:"qa-"+row.card.oid}}))};
const staleCard={...require("../fixtures/viewer-printings.json")[0],
 id:"11111111-1111-4111-8111-111111111111",oracle_id:"22222222-2222-4222-8222-222222222222",
 name:"Slow Search Test",set:"fin",collector_number:"1000",lang:"en",games:["paper"],legalities:{commander:"legal"}};

(async()=>{
 const engine=process.env.EVERCRAFT_QA_ENGINE;
 assert(["chromium","webkit"].includes(engine));
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(feed):bytes});
 let browser,releaseResponse,started,finished;
 const requestStarted=new Promise(resolve=>started=resolve),responseDone=new Promise(resolve=>finished=resolve);
 const delayed=new Promise(resolve=>releaseResponse=resolve);
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Search clear QA",{...saved,prefs:{...saved.prefs,cxView:"released",cxFits:false}});
  const headers={"access-control-allow-origin":"*"};
  await ctx.route(url=>url.origin!==new URL(host.base).origin,async r=>{
   const url=new URL(r.request().url());
   if(url.hostname==="cards.scryfall.io")return r.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp",headers});
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"&&["slow","search","test"].every(word=>(url.searchParams.get("q")||"").toLowerCase().includes(word))){
    started();await delayed;
    try{await r.fulfill({json:{object:"list",data:[staleCard],has_more:false,total_cards:1},headers})}catch{}finally{finished()}
    return;
   }
   if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search")return r.fulfill({json:{object:"list",data:[],has_more:false},headers});
   return r.abort();
  });
  const page=await ctx.newPage();page.setDefaultTimeout(20000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date("2026-12-21T18:00:00Z"));
  const controls=selector=>{
   const input=page.locator(selector),wrapper=page.locator(".ec-search-clear-host,.library-search").filter({has:input});
   return {input,wrapper,clear:wrapper.getByRole("button",{name:"Clear search",exact:true})};
  };
  const geometry=c=>c.wrapper.evaluate(e=>{
   const r=n=>{const b=n.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom}};
   const i=e.querySelector("input"),b=e.querySelector(".ec-search-clear"),s=getComputedStyle(i);
   return {host:r(e),input:r(i),clear:r(b),rightPadding:parseFloat(s.paddingRight),display:getComputedStyle(b).display,
    overflow:document.documentElement.scrollWidth>innerWidth};
  });
  async function exercise(c,query,verify){
   await c.input.waitFor();
   assert.equal(await c.clear.isVisible(),false,"empty search has no visible clear button");
   await c.input.tap();
   const before=await geometry(c);
   await c.input.fill(query);
   await c.clear.waitFor();
   const typed=await geometry(c);
   for(const metric of ["x","y","w","h"])assert(Math.abs(typed.host[metric]-before.host[metric])<=1,"search host cannot move: "+metric);
   assert(typed.clear.w>=44&&typed.clear.h>=44,"clear touch target");
   assert(typed.clear.x>=typed.host.x-1&&typed.clear.right<=typed.host.right+1,"clear stays inside field");
   assert(typed.input.right-typed.clear.x<=typed.rightPadding+1,"search text cannot overlap clear");
   assert(!typed.overflow,"no horizontal overflow");
   await c.clear.tap();
   assert.equal(await c.input.inputValue(),"");
   assert.equal(await c.input.evaluate(e=>e===document.activeElement),true,"tap preserves input focus");
   assert.equal(await c.clear.isVisible(),false);
   if(verify)await verify();
   await c.input.fill("Another query");
   await c.clear.waitFor();await c.clear.focus();await page.keyboard.press("Enter");
   assert.equal(await c.input.inputValue(),"");
   assert.equal(await c.input.evaluate(e=>e===document.activeElement),true,"keyboard clear returns to input");
  }
  await page.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
  const library=controls("#dq");
  await library.input.waitFor();
  const initial=await page.locator("#library-results-count").textContent();
  const sorted=await page.locator("#dsort").inputValue();
  for(const width of [320,375,390,430,1280]){
   await page.setViewportSize({width,height:844});
   await exercise(library,"zzzz not a deck",async()=>{
    assert.equal(await page.locator("#library-results-count").textContent(),initial);
    assert.equal(await page.locator("#dsort").inputValue(),sorted,"sort selection survives clear");
   });
  }
  await page.setViewportSize({width:390,height:844});
  await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
  const directory=controls("#cq");
  await directory.input.waitFor();
  await page.locator(".directory-heading").first().waitFor();
  const heading=await page.locator(".directory-heading").first().textContent();
  const fit=await page.locator('[data-a="cxfits"]').getAttribute("aria-pressed");
  await directory.input.tap();await directory.input.fill("Slow Search Test");
  let deadline;
  try{await Promise.race([requestStarted,new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error("slow catalog request was not issued")),8000)})])}
  finally{clearTimeout(deadline)}
  await directory.clear.tap();
  assert.equal(await directory.input.inputValue(),"");
  assert.equal(await directory.input.evaluate(e=>e===document.activeElement),true);
  assert.equal(await page.locator(".directory-heading").first().textContent(),heading);
  releaseResponse();await responseDone;
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.locator(".directory-heading").first().textContent(),heading,"late response cannot restore old search");
  assert.equal(await page.locator('[data-a="cxfits"]').getAttribute("aria-pressed"),fit);
  await page.goto(host.base+"#/new/previews",{waitUntil:"domcontentloaded"});
  const releases=controls("#cq");
  await releases.input.waitFor();
  const hash=new URL(page.url()).hash;
  await exercise(releases,"zzzz nonexistent",async()=>assert.equal(new URL(page.url()).hash,hash));
  assert.deepEqual(errors,[],"no page errors");
  await ctx.close();
  console.log(engine+" search clear: narrow and desktop library, filters, slow directory request, release route, focus and keyboard");
 }finally{releaseResponse?.();await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
