const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const gargantos=require("../feed5.json").previews.find(row=>row.card.n==="Gargantos, the Endbringer");

(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices["iPhone 13"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Release viewer QA",{feed:{alerts:{"secret_lair:doomsdrop":true}}});
   await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>{
     const url=new URL(r.request().url());
     if(url.hostname==="api.scryfall.com"){
       const c=gargantos.card;
       const mock={object:"card",id:c.sid,oracle_id:c.oid,name:c.n,type_line:c.tl,oracle_text:c.ot,mana_cost:c.mc,cmc:c.mv,
         color_identity:c.ci,lang:"en",games:["paper"],finishes:["nonfoil"],set:gargantos.set.code,set_name:gargantos.set.name,
         collector_number:c.cn,released_at:gargantos.released,legalities:{commander:"not_legal"},prices:{usd:"12.34"},
         image_uris:{normal:"https://cards.scryfall.io/normal/front/6/0/"+c.sid+".jpg"},scryfall_uri:c.uri};
       if(url.pathname==="/cards/"+c.sid||url.pathname==="/cards/"+mock.set+"/"+mock.collector_number)return r.fulfill({json:mock});
       if(url.pathname==="/cards/search"&&url.searchParams.get("q")?.includes(c.oid))return r.fulfill({json:{object:"list",data:[mock],has_more:false}});
       if(url.pathname==="/cards/collection"&&r.request().postData()?.includes(c.sid))return r.fulfill({json:{object:"list",data:[mock],not_found:[]}});
     }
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
   await details.locator("#cdprice",{hasText:"$12.34"}).waitFor();
   const geometry=await toggle.evaluate(btn=>{
    const rect=btn.getBoundingClientRect();
    const price=btn.closest(".cdsheet").querySelector(".cd-price").getBoundingClientRect();
    const date=btn.parentElement.querySelector("div");
    const info=btn.closest("#card-release-info");
    const dateBox=date.getBoundingClientRect();
    return {height:rect.height,width:rect.width,bottom:rect.bottom,priceTop:price.top,
      dateLeft:dateBox.left,dateRight:dateBox.right,dateTop:dateBox.top,dateBottom:dateBox.bottom,
      buttonLeft:rect.left,buttonTop:rect.top,dateText:date.textContent,
      dateAndButtonShareRow:rect.top<dateBox.bottom&&rect.bottom>dateBox.top,
      beforePrice:!!(info.compareDocumentPosition(btn.closest(".cdsheet").querySelector(".cd-price"))&Node.DOCUMENT_POSITION_FOLLOWING)};
   });
   assert.ok(geometry.height>=44&&geometry.width>=44&&geometry.bottom<=geometry.priceTop+1&&geometry.beforePrice,JSON.stringify(geometry));
   assert.ok(geometry.dateAndButtonShareRow&&geometry.dateRight<=geometry.buttonLeft+1,JSON.stringify(geometry));
   assert.match(geometry.dateText,/Upcoming release/);
   const exactPrint=await details.locator("#cdset").textContent();
   assert.match(exactPrint,new RegExp("^"+gargantos.set.code.toUpperCase()+" #"+gargantos.card.cn+"(?:$| · )"));
   const exactPrice=await details.locator("#cdprice").textContent();
   assert.equal(await toggle.getAttribute("aria-pressed"),"false");
   if(process.env.EC_RELEASE_VIEWER_SHOTS&&width===390)await details.screenshot({path:process.env.EC_RELEASE_VIEWER_SHOTS+"/"+(wk?"webkit":"chromium")+"-card.png"});
   // Persistence failure must leave the button inactive before a successful retry.
   await page.evaluate(()=>{const save=Storage.prototype.setItem;window.restoreReminderStorage=()=>{Storage.prototype.setItem=save};Storage.prototype.setItem=function(){throw new DOMException("Test full storage","QuotaExceededError")}});
   await toggle.tap();
   assert.equal(await toggle.getAttribute("aria-pressed"),"false");

   await page.evaluate(()=>window.restoreReminderStorage());
   await toggle.focus();
   await toggle.press("Enter");
   const active=details.getByRole("button",{name:"Reminder Set",exact:true});
   assert.equal(await active.getAttribute("aria-pressed"),"true");
   assert.equal(await active.evaluate(el=>document.activeElement===el),true);
   const toast=page.locator(".toast.ec-notice",{hasText:"Release reminder saved"});
   await toast.waitFor();
   const clear=await toast.evaluate(el=>{
     const t=el.getBoundingClientRect(),close=document.querySelector(".cdsheet [aria-label='Close card detail']");
     const b=close.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
     return {inside:t.top>=0&&t.bottom<=visualViewport.height,hit:close.contains(hit)};
   });
   assert.deepEqual(clear,{inside:true,hit:true},"A modal toast must not clip or block its close action");
   assert.equal((await details.locator("#cdset").textContent()).split(" · ")[0],exactPrint.split(" · ")[0]);
   assert.equal(await details.locator("#cdprice").textContent(),exactPrice);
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
