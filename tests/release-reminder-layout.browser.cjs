const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const gargantos=require("../feed5.json").previews.find(row=>row.card.n==="Gargantos, the Endbringer");

(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices["iPhone 13"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Release viewer QA",{feed:{alerts:{"secret_lair:doomsdrop":true}}});
   await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>{
     const url=new URL(r.request().url());
     if(url.hostname==="cards.scryfall.io"&&url.pathname.includes(gargantos.card.sid))
       return r.fulfill({path:"img/upcoming/"+gargantos.card.sid+".webp",contentType:"image/webp"});
     return r.abort();
   });
   const page=await ctx.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));page.setDefaultTimeout(12000);
   await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
   const url=server.base+"#/new/previews?release="+encodeURIComponent(gargantos.id);
   const target=page.locator("[data-release-id='"+gargantos.id+"'] .frow").first();
   await page.goto(url);
   await target.waitFor();
   assert.equal(await page.locator(".fitem-row .release-reminder").count(),0);
   assert.equal(await page.getByRole("heading",{name:"New Secret Lair Cards",exact:true}).count(),0);
   assert.ok(await page.locator(".magic-feature .release-reminder").count());
   await target.tap();
   const details=page.locator(".cdsheet");
   const toggle=details.getByRole("button",{name:"Remind Me",exact:true});
   await toggle.waitFor();
   const geometry=await toggle.evaluate(btn=>{
    const rect=btn.getBoundingClientRect();
    const price=btn.closest(".cdsheet").querySelector(".cd-price").getBoundingClientRect();
    return {height:rect.height,bottom:rect.bottom,priceTop:price.top};
   });
   assert.ok(geometry.height>=44&&geometry.bottom<=geometry.priceTop+1,JSON.stringify(geometry));
   assert.equal(await toggle.getAttribute("aria-pressed"),"false");
   if(process.env.EC_RELEASE_VIEWER_SHOTS&&width===390)await details.screenshot({path:process.env.EC_RELEASE_VIEWER_SHOTS+"/"+(wk?"webkit":"chromium")+"-card.png"});
   // Persistence failure must leave the button inactive before a successful retry.
   await page.evaluate(()=>{const save=Storage.prototype.setItem;window.restoreReminderStorage=()=>{Storage.prototype.setItem=save};Storage.prototype.setItem=function(){throw new DOMException("Test full storage","QuotaExceededError")}});
   await toggle.tap();
   assert.equal(await toggle.getAttribute("aria-pressed"),"false");

   await page.evaluate(()=>window.restoreReminderStorage());
   await toggle.tap();
   const active=details.getByRole("button",{name:"Reminder Set",exact:true});
   assert.equal(await active.getAttribute("aria-pressed"),"true");
   assert.equal(await details.locator("#card-release-info input").count(),0);
   const inspect=details.getByRole("button",{name:"View full screen",exact:true});
   assert.equal(await inspect.count(),1);
   assert.equal(await inspect.evaluate(el=>el.closest("#cdimg")!==null),true);
   await inspect.focus();await inspect.press("Enter");
   await page.locator(".lb").waitFor();
   await page.locator(".lb").getByRole("button",{name:"Close enlarged card"}).tap();
   await page.locator(".lb").waitFor({state:"detached"});
   await active.waitFor();
   await page.reload();await target.tap();await active.waitFor();
   await active.tap();await toggle.waitFor();
   await details.getByRole("button",{name:"Close card detail"}).tap();
   const manager=page.getByLabel("Release reminders",{exact:true});
   await manager.tap();
   const panel=page.locator(".magic-reminder-panel");
   await panel.getByRole("heading",{name:"Saved reminders 1"}).waitFor();
   assert.match(await panel.innerText(),/Doomsdrop/);
   assert.deepEqual(errors,[]);
   console.log((wk?"WebKit":"Chromium")+" "+width+": preview art/card layout, storage failure, full-screen keyboard, saved IDs and removal PASS");
   await ctx.close();
  }
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
