const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try {
  const ctx=await browser.newContext({...width<1024?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(ctx,"Analysis workspace fixture");await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
  await page.goto(host.base+"#/analysis/gisa");await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
  const screen=page.locator("main.ec2-analysis");await screen.waitFor();await screen.locator("#analysis-plan .analysis-metrics").waitFor();
  const read=()=>page.evaluate(()=>{const deck=JSON.parse(localStorage.ec5).decks.gisa,run=deck.runs.filter(r=>r.manual).at(-1);return {score:run.score,bracket:run.bracket,run:JSON.stringify(run),cards:JSON.stringify(deck.cards)};});
  const before=await read();assert.equal(Number(await screen.locator("#anrating").innerText()),Number(before.score.toFixed(1)));assert.equal(Number(await screen.locator("#anbracket").innerText()),before.bracket);
  const nav=screen.getByRole("navigation",{name:"Analysis sections"}),geometry=await screen.evaluate(root=>{
    const box=e=>e.getBoundingClientRect(),perf=root.querySelector("#analysis-scores"),comp=root.querySelector("#analysis-plan"),grid=root.querySelector(".analysis-component-grid"),controls=[...root.querySelectorAll(".ec-analysis-jump")];
    return {over:root.scrollWidth>root.clientWidth+1,width:root.clientWidth,side:box(comp).left>=box(perf).right-1,columns:getComputedStyle(grid).gridTemplateColumns.split(" ").length,touch:controls.every(el=>box(el).height>=44&&box(el).width>=44),meters:grid.querySelectorAll("meter").length};
  });assert(!geometry.over&&geometry.touch&&geometry.meters>0,JSON.stringify(geometry));
  assert.equal(geometry.columns,width<360?1:2);if(width>=650)assert(geometry.side&&geometry.width>=Math.min(width,1120)-3,JSON.stringify(geometry));
  if(process.env.EVERCRAFT_ANALYSIS_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_ANALYSIS_SCREEN+"-summary.png",scale:"css"});
  const length=await page.evaluate(()=>history.length);
  for(const [label,id] of [["Performance","analysis-scores"],["Composition","analysis-plan"],["Bracket","bracket"],["History","analysis-history"]]){
   await nav.getByRole("button",{name:label,exact:true}).click();
   await page.waitForFunction(id=>document.activeElement===document.querySelector("#"+id+" h2"),id);
   assert.equal(await page.evaluate(()=>history.length),length);
  }
  await nav.getByRole("button",{name:"Performance",exact:true}).click();
  const metric=screen.locator(".analysis-component").first(),summary=metric.locator("summary");
  await summary.click();assert.equal(await metric.evaluate(el=>el.open),true);await summary.click();assert.equal(await metric.evaluate(el=>el.open),false);
  if(process.env.EVERCRAFT_ANALYSIS_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_ANALYSIS_SCREEN+"-metrics.png",scale:"css"});
  await nav.getByRole("button",{name:"Composition",exact:true}).click();await screen.getByRole("button",{name:/Card draw/}).first().click();
  const sheet=page.getByRole("dialog",{name:"Card draw",exact:true});await sheet.waitFor();await sheet.getByRole("button",{name:"Close breakdown"}).click();
  assert.deepEqual(await read(),before);assert.deepEqual(errors.filter(e=>!/api\.scryfall\.com\/cards\/(?:named|collection).*due to access control checks\.$/.test(e)),[]);
  console.log(engine,width,"PASS saved score and bracket unchanged, interactive evidence, adaptive performance and composition, section jumps without history pollution or saved deck edits");
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
