const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 try{for(const engine of (process.env.EC_REFERENCE_WEBKIT_ONLY==="1"?[webkit]:[chromium,webkit])){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{executablePath:process.env.EC_WEBKIT});
  try{
   const ctx=await browser.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],viewport:{width:engine===chromium?390:320,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Resources QA");await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(host.base+"#/analysis/gisa");
   await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
   await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor();
   const evidence=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.findLast(x=>x.manual).engine.scoreEvidence);
   await page.goto(host.base+"#/guide/score");
   await page.getByRole("heading",{name:"How EverCraft Score Works"}).waitFor();
   const weights=await page.locator(".reference-score-list li").evaluateAll(rows=>rows.map(x=>[x.dataset.scorePart,Number(x.querySelector("b").textContent)]));
   assert.deepEqual(weights,evidence.parts.map(x=>[x.id,x.max]));
   assert.equal(weights.reduce((total,x)=>total+x[1],0),100);
   assert.match(await page.locator(".reference-total").innerText(),/100 possible points/);
   assert.match(await page.locator(".reference-version").innerText(),new RegExp(evidence.version));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.goto(host.base+"#/guide/brackets");
   await page.getByRole("heading",{name:"Commander Brackets Guide"}).waitFor();
   const rows=page.locator(".reference-bracket");
   assert.deepEqual(await rows.locator("summary strong").allTextContents(),["Exhibition","Battlecruiser","Clash","High-Power","Unlimited"]);
   assert.deepEqual(await rows.locator(".reference-badge").allTextContents(),["1","2","3","4","5"]);
   for(const row of await rows.all()){
    const summary=row.locator("summary"),body=row.locator("p");
    assert.equal(await body.isVisible(),false);
    await summary.click();assert.equal(await body.isVisible(),true);
    await summary.focus();await page.keyboard.press("Enter");assert.equal(await body.isVisible(),false);
   }
   const links=await page.locator(".reference-sources a").evaluateAll(rows=>rows.map(x=>new URL(x.href).hostname));
   assert.deepEqual(links,Array(2).fill("magic.wizards.com"));
   assert.match(await rows.nth(2).locator("p").textContent(),/at most three Game Changers and none from Permanent Fast Mana/);
   assert.match(await rows.nth(3).locator("p").textContent(),/at most six Game Changers, including up to three Permanent Fast Mana/);
   assert.match(await page.locator(".reference-note").first().textContent(),/analyzer still uses the earlier bracket policy/);
   assert.match(await page.locator(".reference-sources a").first().getAttribute("href"),/december-14-2026$/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   console.log(engine.name()+": all five expanding bracket rows and six reference weights matched real analysis "+evidence.version);
  }finally{await browser.close()}
 }}finally{await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
