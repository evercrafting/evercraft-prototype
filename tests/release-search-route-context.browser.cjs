const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const fixture=structuredClone(require("../feed5.json")),original=fixture.previews.find(x=>x.card.n==="Gargantos, the Endbringer");
 for(let i=0;i<35;i++){const item=structuredClone(original);item.id="qa:release-search:"+i;item.card.n="Audit Context Card "+i;item.card.s="audit-context-card-"+i;item.card.cn=String(700+i);item.card.oid=String(i);item.card.sid="12345678-1234-4234-8234-"+String(i).padStart(12,"0");fixture.previews.push(item)}
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(fixture):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
 const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});await useLocalLibrary(ctx,"Release context QA");await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
 const page=await ctx.newPage();page.setDefaultTimeout(15000);await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
 await page.goto(host.base+"#/new/previews");const input=page.getByRole("searchbox",{name:"Search new releases"}),list=page.locator("#cres .magic-result"),pane=page.locator("#app>main.magic-screen");
 await input.fill("Audit Context Card");await list.first().waitFor();assert.equal(await list.count(),35);const result=list.nth(18).locator("a");await result.scrollIntoViewIfNeeded();await result.evaluate(link=>link.addEventListener("click",()=>{window.releaseOutgoingTop=document.querySelector("#app>main.magic-screen").scrollTop},{capture:true,once:true}));
 const before=await page.evaluate(()=>history.length),href=await result.getAttribute("href");await result.tap();await page.waitForFunction(h=>location.hash===h,href);const old=await page.evaluate(()=>window.releaseOutgoingTop);assert(old>100);await page.waitForFunction(()=>document.getElementById("cq")?.value==="");assert.equal(await page.evaluate(()=>history.length),before+1);
 await input.fill("Audit Context Card 2");await list.first().waitFor();assert.equal(await page.evaluate(()=>history.length),before+1,"typing does not add history");
 await page.goBack();await page.waitForFunction(()=>location.hash==="#/new/previews");await input.waitFor();
 console.log("Back restored release visit",JSON.stringify({query:await input.inputValue(),top:await pane.evaluate(n=>n.scrollTop),expectedTop:old,rows:await list.count()}));
 assert.equal(await input.inputValue(),"Audit Context Card","Back restores the exact prior release query");await list.first().waitFor();assert.equal(await list.count(),35);await page.waitForFunction(top=>document.querySelector("#app>main.magic-screen")?.scrollTop===top,old);await page.waitForTimeout(200);assert.equal(await pane.evaluate(n=>n.scrollTop),old);
 await page.goForward();await page.waitForFunction(h=>location.hash===h,href);assert.equal(await input.inputValue(),"Audit Context Card 2","Forward restores the distinct target visit query");console.log("PASS release search, scroll, distinct detail, Back and Forward");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
