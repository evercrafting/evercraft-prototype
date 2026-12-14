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
   const page=await ctx.newPage();await page.goto(host.base+"#/analysis/gisa");
   await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
   const panel=page.locator("#analysis-plan"), grid=panel.locator(".analysis-metrics").first();
   await grid.waitFor();
   assert.equal(await grid.locator(".analysis-metric").count(),6);
   assert.match(await grid.innerText(),/Targeted interaction/);assert.match(await grid.innerText(),/Disruption & Stax/);
   assert.match(await panel.locator("#anlands").innerText(),/\d+ lands \+ \d+ MDFCs?/);
   assert.match(await panel.locator(".analysis-opening").innerText(),/[\d.]+% chance of opening with 0–1 land options.\s+Seven cards, before mulligans./);
   const shape=await grid.evaluate(el=>{
    const styles=getComputedStyle(el),cells=[...el.children],dims=cells.map(x=>x.getBoundingClientRect());
    return {edge:styles.borderTopWidth,gap:styles.gap,colors:cells.map(x=>getComputedStyle(x).backgroundColor),horizontal:dims[1].left-dims[0].right,vertical:dims[2].top-dims[0].bottom,over:document.documentElement.scrollWidth>innerWidth};
   });
   assert.deepEqual(shape,{edge:"1px",gap:"1px",colors:Array(6).fill("rgb(28, 30, 33)"),horizontal:1,vertical:1,over:false});
   const role=grid.locator(".analysis-metric").filter({hasText:"Targeted interaction"});
   await role.locator("summary").click();assert.equal(await role.getAttribute("open"),"");
   assert(await role.locator(":scope > :not(summary)").count());
   await role.locator("summary").click();assert.equal(await role.getAttribute("open"),null);
   for(const name of ["See land cards","More composition metrics","Mana curve"]){
    const summary=panel.getByText(name,{exact:true});await summary.click();
    assert.equal(await summary.evaluate(el=>el.parentElement.open),true);await summary.click();}
   console.log(engine.name()+": completed analysis, six metrics, borders/color, odds and live disclosure PASS");
  }finally{await browser.close()}
 }}finally{await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
