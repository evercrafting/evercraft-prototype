// Exercise the real analyzed-deck Synergy combo sheet, not injected disclosure markup.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Reviewed combo disclosure QA");
   // Same isolated provider fallback as analysis-combo-disclosure.browser.cjs.
   await ctx.addInitScript(()=>{
    const realFetch=window.fetch.bind(window);
    window.fetch=(resource,options)=>{
     const u=new URL(resource?.url||resource,location.href);
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/named")return Promise.resolve(new Response(JSON.stringify({object:"error",details:"Not found in local test fixture"}),{status:404,headers:{"Content-Type":"application/json"}}));
     return realFetch(resource,options);
    };
   });
   await ctx.route(u=>u.origin!==new URL(host.base).origin,route=>route.abort());
   const page=await ctx.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));page.setDefaultTimeout(20000);
   await page.goto(host.base+"#/analysis/gisa");
   await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
   await page.getByText("Analysis ready",{exact:true}).first().waitFor({timeout:60000});
   await page.locator("#capin").getByRole("link",{name:"Synergy",exact:true}).tap();
   const trigger=page.locator("[data-a=analysis-deck-combos]");await trigger.tap();
   const sheet=page.locator(".analysis-deck-combo-sheet");await sheet.waitFor();
   const results=sheet.locator(".synergy-combo-results [data-combo-id]");
   const summaries=results.locator(".combo-steps > summary");
   await summaries.nth(1).waitFor({timeout:30000});
   const readSaved=()=>page.evaluate(()=>{const {cards,runs}=JSON.parse(localStorage.ec5).decks.gisa;return {cards,runs}});
   const saved=await readSaved();
   await page.evaluate(()=>document.fonts.ready);
   for(const [width,height] of [[320,844],[375,844],[390,844],[430,932],[440,932],[844,390],[1280,900]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const g=await summaries.evaluateAll(els=>els.map(el=>{
     const a=el.getBoundingClientRect(),b=el.parentElement.getBoundingClientRect(),style=getComputedStyle(el);
     return {w:a.width,h:a.height,left:a.left,right:a.right,rowLeft:b.left,rowRight:b.right,open:el.parentElement.open,display:style.display,clipped:el.scrollWidth>el.clientWidth+1};
    }));
    assert(g.length>=2);
    for(const a of g){
     assert(a.h>=43.5&&a.w>=43.5,JSON.stringify({width,height,a}));
     assert(Math.abs(a.left-a.rowLeft)<=1&&Math.abs(a.right-a.rowRight)<=1,"whole row can be tapped");
     assert(Math.abs(a.h-g[0].h)<=1,"same-role disclosures stay aligned");
     assert(!a.clipped&&!a.open&&a.display!=="none");
    }
   }
   await page.setViewportSize({width:320,height:844});
   const first=summaries.first(),second=summaries.nth(1);
   const opened=locator=>locator.evaluate(el=>el.parentElement.open);
   const edgeTap=async locator=>{
    await locator.scrollIntoViewIfNeeded();const b=await locator.boundingBox();assert(b);
    const x=b.x+b.width-4,y=b.y+b.height-4;
    assert(await locator.evaluate((el,{x,y})=>el===document.elementFromPoint(x,y)||el.contains(document.elementFromPoint(x,y)),{x,y}),"tap reaches far edge of native summary");
    await page.touchscreen.tap(x,y);
   };
   await edgeTap(first);assert(await opened(first));assert.equal(await opened(second),false);
   assert(await results.first().locator(".combo-steps[open] li").count()>1);
   await edgeTap(first);assert.equal(await opened(first),false);
   await edgeTap(second);assert(await opened(second));assert.equal(await opened(first),false);
   await second.focus();await page.keyboard.press("Enter");assert.equal(await opened(second),false);
   await page.keyboard.press("Space");assert(await opened(second));
   assert(await second.evaluate(el=>el===document.activeElement),"keyboard focus stays on disclosure");
   await sheet.getByRole("button",{name:"Close",exact:true}).tap();await sheet.waitFor({state:"detached"});
   assert(await trigger.evaluate(el=>el===document.activeElement));
   assert.deepEqual(await readSaved(),saved,"reviewing combo steps does not mutate saved deck or analysis");
   assert.deepEqual(errors,[]);
   console.log(engine+": full-width reviewed combo disclosure, independent expansion and keyboard/touch PASS");
  }finally{await ctx.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
