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
   const deck=page.locator("#listmain");await deck.waitFor();
   async function measureDeck(){
    const data=await deck.evaluate(el=>{
     const title=el.querySelector(".decklist-title").getBoundingClientRect(),
       stats=el.querySelector("#decklist-stats").getBoundingClientRect(),
       search=el.querySelector(".decklist-quick-add>.trow").getBoundingClientRect(),
       tabs=el.querySelector(".decklist-category-tools").getBoundingClientRect();
     const hidden=el.querySelector(".decklist-art-information");
     return {ordered:title.bottom<=stats.top+1&&stats.bottom<=search.top+1&&search.bottom<=tabs.top+1,
       contained:el.scrollWidth<=el.clientWidth+1,compact:hidden.hidden&&hidden.getClientRects().length===0&&
       !el.querySelector(".deck-workspace-meta,.deck-workspace-actions,.deck-workspace-legality")};
    });
    assert(Object.values(data).every(Boolean),JSON.stringify(data));
   }
   for(const width of [320,390]){await page.setViewportSize({width,height:844});await measureDeck();}
   await page.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();
   await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
   await page.locator("#analysis-completion").getByText("Analysis ready").waitFor({timeout:45000});
   const analysis=page.locator("main.analysis-compact");await analysis.waitFor();
   for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    const data=await analysis.evaluate(el=>{
     const rects=[...el.querySelectorAll(":scope > .sec")].map(n=>n.getBoundingClientRect());
     return {gaps:rects.slice(1).map((r,i)=>r.top-rects[i].bottom),
       aligned:rects.every(r=>Math.abs(r.left-rects[0].left)<=1&&Math.abs(r.right-rects[0].right)<=1),
       contained:el.scrollWidth<=el.clientWidth+1};
    });
    assert(data.aligned&&data.contained&&data.gaps.every(gap=>gap>=8),JSON.stringify(data));
   }
   console.log(engine+" Overview panel gaps, alignment, current dot and footer PASS");
  }finally{await context.unrouteAll({behavior:"wait"});await context.close()}
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
