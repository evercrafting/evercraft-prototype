// Real installed route, disposable guest data, and a loopback-only provider fixture.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const wk=engine==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const width of [320,390]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"no-preference"});
   try{
    await useLocalLibrary(ctx,"Glass menu QA");
    const seen=[];
    await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
     const u=new URL(route.request().url());
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"){
      seen.push(u.searchParams.get("order"));
      return route.fulfill({json:{object:"list",total_cards:0,has_more:false,data:[]},headers:{"access-control-allow-origin":"*"}});
     }
     return route.abort();
    });
    const p=await ctx.newPage();p.setDefaultTimeout(15000);
    const errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto(host.base+"#/decks");
    const menu=p.locator(".ec-instant-picker-menu");
    const shield=p.locator(".ec-instant-picker-shield:not([hidden])");
    const paint=()=>menu.evaluate(el=>{
     const s=getComputedStyle(el);
     return [s.backgroundImage,s.backgroundColor,s.backdropFilter||s.webkitBackdropFilter,s.borderRadius,s.getPropertyValue("--ec-picker-enter"),s.getPropertyValue("--ec-picker-exit")];
    });
    const settled=()=>menu.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
    await p.locator("#dsort-trigger").tap();await menu.waitFor();await settled();
    const reference=await paint();
    await p.keyboard.press("Escape");await menu.waitFor({state:"detached"});
    await p.goto(host.base+"#/cards");
    await p.locator("#cq").fill("Sol Ring");
    const trigger=p.locator("#directory-result-sort-trigger");
    await trigger.waitFor();
    const tap=async()=>{const r=await trigger.boundingBox();assert(r);await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)};
    for(let i=0;i<4;i++){
     await tap();assert.equal(await trigger.getAttribute("aria-expanded"),"true");
     assert.equal(await shield.count(),1);
     await p.keyboard.press("Escape");assert.equal(await trigger.getAttribute("aria-expanded"),"false");
     assert.equal(await shield.count(),0);
    }
    await tap();await settled();
    assert.deepEqual(await paint(),reference,"Directory uses identical library glass and animation tokens");
    const bounds=await menu.boundingBox();assert(bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y>=0&&bounds.y+bounds.height<=845);
    const sorted=p.waitForResponse(response=>{const u=new URL(response.url());return u.hostname==="api.scryfall.com"&&u.searchParams.get("order")==="released"});
    await p.getByRole("menuitemradio",{name:"Newest",exact:true}).tap();
    await sorted;
    await p.waitForFunction(()=>document.querySelector("#directory-result-sort")?.value==="newest");
    await p.waitForFunction(()=>document.querySelector("#directory-result-sort-trigger")?.getAttribute("aria-expanded")==="false");
    assert(seen.includes("released"),"existing provider sort change executed");
    await p.emulateMedia({reducedMotion:"reduce"});await menu.waitFor({state:"detached"});
    await tap();await menu.waitFor();await p.keyboard.press("Escape");await menu.waitFor({state:"detached"});
    assert.equal(await shield.count(),0);
    assert(await trigger.evaluate(el=>el===document.activeElement));
    await tap();await p.evaluate(()=>location.hash="#/home");await menu.waitFor({state:"detached"});
    assert.equal(await shield.count(),0);assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
  console.log(engine+": directory glass menu reference, rapid reopen, option/provider change, focus and route cleanup PASS");
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
