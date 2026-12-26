// Decklist multi-select: selected cards show a visible check circle, the selection bar's
// count and Remove/Done buttons share one vertical center, batch Remove keeps its
// confirmation, and Done leaves select mode.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"/workspace/qa-live-verification/node_modules/playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const reduced of [false,true]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:reduced?"reduce":"no-preference"});
   await useLocalLibrary(ctx,"Decklist multi-select QA");
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
   await page.goto(host.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
   const main=page.locator("#listmain");
   const trigger=main.getByRole("button",{name:"Decklist options",exact:true});
   await trigger.waitFor({timeout:30000});
   const dialog=page.getByRole("dialog",{name:"Decklist options"});
   await trigger.tap();await dialog.getByRole("button",{name:"Select cards",exact:true}).tap();
   const bar=main.locator("#decklist-selection");
   await bar.waitFor();
   const cards=main.locator("#decklist-results .gc>.open");
   await cards.nth(1).tap();await cards.nth(2).tap();
   await bar.getByText("2 selected").waitFor();
   await page.waitForTimeout(400);
   const marks=await page.evaluate(()=>[...document.querySelectorAll("#decklist-results .gc")].map(g=>{
     const a=getComputedStyle(g,"::after"),b=getComputedStyle(g,"::before");
     return {selected:g.classList.contains("decklist-selected"),after:a.content,anim:a.animationName,before:b.content,shadow:b.boxShadow};
   }));
   const sel=marks.filter(m=>m.selected),un=marks.filter(m=>!m.selected);
   assert.equal(sel.length,2,"two cards are selected");
   for(const m of sel){
     assert.equal(m.after,'""',"selected card draws the check circle");
     assert.equal(m.before,'""',"selected card draws the ring above the art");
     assert.equal(m.anim,reduced?"none":"decklist-select-check-in",reduced?"Reduce Motion: check is instant":"check scales in");
   }
   for(const m of un)assert.equal(m.after,"none","unselected cards have no check");
   const align=await page.evaluate(()=>{
     const bar=document.getElementById("decklist-selection"),span=bar.querySelector("span"),btns=[...bar.querySelectorAll("button")];
     const cy=e=>{const r=e.getBoundingClientRect();return (r.top+r.bottom)/2;};
     return {span:cy(span),remove:cy(btns[0]),done:cy(btns[1]),barH:bar.getBoundingClientRect().height,btnH:btns.map(b=>b.getBoundingClientRect().height)};
   });
   assert.ok(Math.abs(align.span-align.remove)<1&&Math.abs(align.span-align.done)<1,"count and buttons share one vertical center "+JSON.stringify(align));
   assert.ok(align.btnH.every(h=>h>=44),"Remove and Done keep 44px touch targets");
   // Batch Remove asks for confirmation; Cancel keeps the cards.
   const ids=await page.evaluate(()=>[...document.querySelectorAll("#decklist-results .decklist-selected>.open")].map(b=>b.dataset.card));
   await bar.locator("[data-a=decklist-batch-confirm]").tap();
   await page.getByRole("heading",{name:/Remove \d+ selected cards?\?/}).waitFor();
   await page.getByRole("button",{name:"Cancel",exact:true}).tap();
   for(const id of ids)assert.equal(await main.locator("#g-"+id).count(),1,"Cancel keeps "+id);
   // Done leaves select mode and clears the marks.
   await bar.getByRole("button",{name:"Done",exact:true}).tap();
   await bar.waitFor({state:"hidden"});
   assert.equal(await main.locator("#decklist-results .decklist-selected").count(),0,"Done clears selection");
   assert.equal(await main.evaluate(e=>e.classList.contains("selecting-cards")),false,"Done leaves select mode");
   assert.deepEqual(errors,[],"no page errors");
   await ctx.close();
  }
  console.log("decklist multi-select ok",wk?"webkit":"chromium");
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
