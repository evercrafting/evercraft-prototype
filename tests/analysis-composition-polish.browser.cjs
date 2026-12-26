const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 try{for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
  try{
   const ctx=await browser.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],viewport:{width:engine===chromium?390:320,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Composition QA");await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   await ctx.addInitScript(()=>{
    new MutationObserver(()=>{
     if(window.compositionOpeningLoads)return;
     const gallery=document.querySelector(".composition-gallery");
     if(gallery)window.compositionOpeningLoads=[...gallery.querySelectorAll("img")].map(img=>img.loading);
    }).observe(document,{childList:true,subtree:true});
   });
   const page=await ctx.newPage();await page.goto(host.base+"#/analysis/gisa");
   await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
   const panel=page.locator("#analysis-plan"), grid=panel.locator(".analysis-metrics").first();
   await grid.waitFor();
   assert.deepEqual(await page.locator(".analysis-bracket").evaluate(e=>{const s=getComputedStyle(e);return [s.backgroundColor,s.borderTopColor,s.borderTopLeftRadius]}),["rgb(31, 31, 31)","rgba(0, 0, 0, 0)","12px"]);
   assert.equal(await grid.locator(".analysis-metric").count(),6);
   assert.match(await grid.innerText(),/Targeted interaction/);assert.match(await grid.innerText(),/Disruption & Stax/);
   assert.match(await panel.locator("#anlands").innerText(),/\d+ effective lands/i);
   assert.match(await panel.locator(".analysis-opening").innerText(),/[\d.]+% chance of opening with 0–1 land options.\s+Seven cards, before mulligans./);
   const shape=await grid.evaluate(el=>{
    const styles=getComputedStyle(el),cells=[...el.children],dims=cells.map(x=>x.getBoundingClientRect());
    return {edge:styles.borderTopWidth,gap:styles.gap,colors:cells.map(x=>getComputedStyle(x).backgroundColor),horizontal:dims[1].left-dims[0].right,vertical:dims[2].top-dims[0].bottom,over:document.documentElement.scrollWidth>innerWidth};
   });
   assert.deepEqual(shape,{edge:"1px",gap:"1px",colors:Array(6).fill("rgb(28, 30, 33)"),horizontal:1,vertical:1,over:false});
   const role=grid.getByRole("button",{name:/Card draw/});
   await role.scrollIntoViewIfNeeded();
   const dashboard=page.locator("main.analysis-screen");
   const position=await dashboard.evaluate(el=>el.scrollTop);
   const height=await grid.evaluate(el=>el.getBoundingClientRect().height);
   await role.click();
   const sheet=page.getByRole("dialog",{name:"Card draw",exact:true});
   await sheet.waitFor();
   assert.equal(await grid.evaluate(el=>el.getBoundingClientRect().height),height);
   assert.equal(await sheet.getByRole("group",{name:"Card layout"}).count(),1);
   assert.deepEqual(await page.evaluate(()=>window.compositionOpeningLoads.slice(0,6)),Array(6).fill("eager"));
   await sheet.getByRole("button",{name:"List view"}).click();
   const first=sheet.locator("button[data-card]").nth(7);
   await first.scrollIntoViewIfNeeded();
   await first.evaluate(node=>node.addEventListener("click",()=>{
    // Measure at activation, after the browser has finished revealing the
    // actionable row, rather than before Playwright dispatches the click.
    window.compositionEntryOffset=node.closest(".sheet-scroll").scrollTop;
   },{capture:true,once:true}));
   await first.click();
   const offset=await page.evaluate(()=>window.compositionEntryOffset);
   assert(offset>0);
   await page.locator(".viewer").waitFor();
   await page.keyboard.press("Escape");
   await sheet.waitFor();
   assert.equal(await sheet.getByRole("button",{name:"List view"}).getAttribute("aria-pressed"),"true");
   assert.equal(await sheet.locator(".sheet-scroll").evaluate(n=>n.scrollTop),offset);
   await sheet.getByRole("button",{name:"Close breakdown"}).click();
   assert.equal(await dashboard.evaluate(el=>el.scrollTop),position);
   await panel.getByRole("button",{name:/effective lands/i}).click();
   await page.getByRole("dialog",{name:"Effective lands"}).getByRole("button",{name:"Close breakdown"}).click();
   await panel.getByRole("button",{name:"More composition metrics"}).click();
   const more=page.getByRole("dialog",{name:"More composition metrics"});
   await more.getByRole("button",{name:/Recovery and resilience/}).click();
   await page.getByRole("dialog",{name:"Recovery and resilience"}).getByRole("button",{name:"Close breakdown"}).click();
   const zero=grid.getByRole("button",{name:/^0 Disruption & Stax$/});
   assert.equal(await zero.count(),1,"fixture has zero disruption cards");
   {
    await zero.click();
    const empty=page.getByRole("dialog",{name:"Disruption & Stax",exact:true});
    assert.equal(await empty.locator(".analysis-card-gallery,.directory-layout").count(),0);
    await empty.getByText("No cards identified in this role.",{exact:true}).waitFor();
    if(engine===chromium){
     const grip=empty.locator(".ec-pull-row");
     const {x,y,width,height}=await grip.boundingBox();
     const cdp=await ctx.newCDPSession(page),cx=x+width/2,cy=y+height/2;
     const touch=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
     await touch("touchStart",[{x:cx,y:cy}]);
     for(let i=1;i<=9;i++) await touch("touchMove",[{x:cx,y:cy+i*8}]);
     await touch("touchEnd",[]);
     await empty.waitFor({state:"detached"});
    }else await empty.getByRole("button",{name:"Close breakdown"}).click();
   }
   const curve=panel.getByText("Mana curve",{exact:true});await curve.click();
   assert.equal(await curve.evaluate(el=>el.parentElement.open),true);
   console.log(engine.name()+": fixed tiles, metric/land/supplemental sheets, single layout toolbar, exact viewer and dashboard scroll return, compact zero state, shared dismiss PASS");
  }finally{await browser.close()}
 }}finally{await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
