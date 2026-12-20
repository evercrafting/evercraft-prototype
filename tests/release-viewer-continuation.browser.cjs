const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const fixture=structuredClone(require("../feed5.json"));
 const from=fixture.previews.find(item=>item.card.n==="Gargantos, the Endbringer");
 // Same real metadata shape with uniquely keyed local fixture cards, across the existing groups.
 for(let i=0;i<55;i++){
   const next=structuredClone(from);
   next.id="qa:preview:"+i; next.card.n="Synthetic QA Card "+i; next.card.cn=String(500+i); next.card.s="synthetic-qa-preview-"+i; next.card.oid=String(i);
   next.card.sid="12345678-1234-4234-8234-"+i.toString().padStart(12,"0");
   fixture.previews.push(next);
 }
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(fixture):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
   const ctx=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Progressive release QA");
   await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.stack||e.message));page.setDefaultTimeout(12000);
   await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
   await page.goto(server.base+"#/new/previews");
   const link=page.getByRole("link",{name:"See all revealed cards"});
   await link.tap();
   const screen=page.locator(".magic-screen");
   const tiles=screen.locator("[data-magic-preview-exact]");
   // The prior preview route initially has 8 rows while the expanded route
   // is being mounted. Wait for its complete initial window, then assert it.
   await page.waitForFunction(()=>document.querySelectorAll(".magic-screen [data-magic-preview-exact]").length===18);
   assert.equal(await tiles.count(),18);
   const first=await tiles.first().elementHandle();
   const main=await screen.elementHandle();
   for(const nextCount of [36,54]){
     await main.evaluate(el=>{el.scrollTop=el.scrollHeight-el.clientHeight-60;});
     await page.waitForTimeout(40);
     if(wk){
       // Mobile WebKit does not support Playwright mouse.wheel. Supply correctly
       // shaped touch events from the screen interior and model the native scroll.
       await main.evaluate(el=>{
         // WebKit's mobile simulator does not expose a constructible Touch.
         // This isolated fixture supplies the fields a real TouchEvent provides.
         const touch=y=>({identifier:1,target:el,clientX:175,clientY:y});
         const dispatch=(type,touches,changed)=>{
           const event=new Event(type,{bubbles:true,cancelable:true});
           Object.defineProperties(event,{touches:{value:touches},targetTouches:{value:touches},changedTouches:{value:changed}});
           el.dispatchEvent(event);
         };
         const start=touch(550),end=touch(490);
         dispatch("touchstart",[start],[start]);
         dispatch("touchmove",[end],[end]);
         el.scrollTop+=55;
         dispatch("touchend",[],[end]);
       });
     }else{
       await page.mouse.move(175,550);
       await page.mouse.wheel(0,120);
     }
     await page.waitForFunction(total=>document.querySelectorAll("[data-magic-preview-exact]").length===total,nextCount);
     assert.equal(await first.evaluate(el=>el===document.querySelector("[data-magic-preview-exact]")),true);
     const ids=await tiles.evaluateAll(rows=>rows.map(row=>row.dataset.magicPreviewExact));
     assert.equal(ids.length,new Set(ids).size);
   }
   await screen.getByRole("button",{name:"Preview list view"}).tap();
   assert.ok(await screen.locator(".magic-preview-results.directory-list").count());
   assert.ok(await screen.locator("#cres [data-browse-tail]").count());
   assert.deepEqual(errors,[]);
   console.log((wk?"WebKit":"Chromium")+" 18→36→54 unique appended previews, original DOM retained, List persistence PASS");
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
