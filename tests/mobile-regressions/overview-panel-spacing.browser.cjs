const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";

(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
 const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(context,"Overview spacing QA");
   await context.route("**/*",route=>{
    const origin=new URL(server.base).origin,url=new URL(route.request().url());
    if(url.origin===origin)return route.continue();
    if(url.hostname==="cards.scryfall.io")return route.fulfill({path:process.cwd()+"/img/ghoulcaller-gisa-"+(url.pathname.includes("art_crop")?"art":"lg")+".webp",contentType:"image/webp"});
    return route.fulfill({status:route.request().method()==="OPTIONS"?204:404,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"},contentType:"application/json",body:route.request().method()==="OPTIONS"?undefined:"{}"});
   });
   const page=await context.newPage();page.setDefaultTimeout(25000);
   await page.goto(server.base+"#/deck/gisa",{waitUntil:"domcontentloaded"});
   const overview=page.locator(".deck-overview");
   await overview.locator(".overview-snapshot").waitFor();
   async function measure(assessed){
    await page.waitForFunction(assessed=>!!document.querySelector(".deck-overview .overview-ratings")===assessed,assessed);
    const data=await overview.evaluate(el=>{
     const rect=selector=>el.querySelector(selector)?.getBoundingClientRect();
     const preceding=rect(".overview-ratings")||rect(".overview-actions"),snapshot=rect(".overview-snapshot"),curve=rect(".overview-curve-card"),roles=rect(".overview-role-disclosure"),footer=rect("#anbox");
     const gap=(a,b)=>b.top-a.bottom, aligned=(a,b)=>Math.abs(a.left-b.left)<=1&&Math.abs(a.right-b.right)<=1;
     const dot=el.querySelector("#anbox .astl.current");
     return {target:parseFloat(getComputedStyle(el).getPropertyValue("--overview-panel-gap")),gaps:[gap(preceding,snapshot),gap(snapshot,curve),...(roles?[gap(curve,roles)]:[])],aligned:aligned(preceding,snapshot)&&aligned(snapshot,curve)&&(!roles||aligned(curve,roles)),footer:footer.top>=(roles||curve).bottom,contained:el.scrollWidth<=el.clientWidth+1,blue:dot?getComputedStyle(dot,"::before").backgroundColor:null};
    });
    assert.equal(data.target,9);
    assert(data.gaps.every(gap=>Math.abs(gap-data.target)<=1),"all independently bordered panel gaps must match: "+JSON.stringify(data));
    assert(data.aligned&&data.footer&&data.contained,JSON.stringify(data));
    if(assessed)assert.equal(data.blue,"rgb(173, 177, 181)");
   }
   for(const width of [320,390]){await page.setViewportSize({width,height:844});await measure(false);}
   await overview.getByRole("button",{name:"Analyze deck",exact:true}).tap();
   await page.locator("#analysis-completion").getByText("Analysis ready").waitFor({timeout:45000});
   await page.goto(server.base+"#/deck/gisa",{waitUntil:"domcontentloaded"});
   await overview.locator("#ovrating").waitFor();
   for(const width of [320,390]){await page.setViewportSize({width,height:844});await measure(true);}
   console.log(engine+" Overview panel gaps, alignment, current dot and footer PASS");
  }finally{await context.unrouteAll({behavior:"wait"});await context.close()}
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
