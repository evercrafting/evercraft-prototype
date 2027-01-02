const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:320,height:700},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Analysis target spacing QA");
  const fixture=await commanderBrowserFixture();
  await ctx.route("**/*",route=>{
   const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
   if(url.origin===new URL(host.base).origin)return route.continue();
   if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
   return route.fulfill({status:404,contentType:"application/json",body:"{}",headers:{"access-control-allow-origin":"*"}});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  await page.goto(host.base+"#/analysis/gisa",{waitUntil:"domcontentloaded"});
  await page.locator(".deck-locked").waitFor();
  // Bracket settings remain available after analysis in Bracket details.
  await page.locator(".deck-locked").getByRole("button",{name:"Analyze deck",exact:true}).click();
  await page.locator("main.analysis-screen.analysis-compact [data-a='analysisbracket']").click({timeout:60000});
  const panel=page.locator(".analysis-detail-sheet [data-commander-target-panel]");
  const select=panel.locator("select[data-commander-target]");
  const confirm=panel.getByRole("button",{name:"Confirm target",exact:true});
  await select.waitFor();await confirm.waitFor();
  for(const [width,height] of [[320,700],[375,812],[430,932],[844,390],[1280,800]]){
   await page.setViewportSize({width,height});
   const geometry=await panel.evaluate(el=>{
    const s=el.querySelector("select[data-commander-target]");
    const b=[...el.querySelectorAll("button")].find(x=>x.textContent.trim()==="Confirm target");
    const a=s.getBoundingClientRect(),c=b.getBoundingClientRect();
    return {gap:c.top-a.bottom,selectHeight:a.height,buttonHeight:c.height,selectRight:a.right,buttonRight:c.right,selectLeft:a.left,buttonLeft:c.left,viewport:innerWidth,font:getComputedStyle(b).fontSize};
   });
   assert(geometry.gap>=7.5&&geometry.gap<=12,`${width}: bracket selection and confirmation have distinct faces ${JSON.stringify(geometry)}`);
   assert(geometry.selectHeight>=44&&geometry.buttonHeight>=44,`${width}: both targets stay at least 44px`);
   assert(geometry.selectLeft>=-1&&geometry.buttonLeft>=-1&&Math.max(geometry.selectRight,geometry.buttonRight)<=geometry.viewport+1,`${width}: no horizontal clipping`);
   assert.equal(geometry.font,"17px");
  }
  console.log(`${wk?"WebKit":"Chromium"} Analysis target spacing five widths PASS`);
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
