const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  const ctx=await browser.newContext({...width<1024?devices[wk?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(ctx,"Upgrade comparison QA",{prefs:{noInfinite:true,budget:20}});
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(60000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"#/analysis/gisa");await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
  await page.getByRole("link",{name:"Find Upgrades"}).waitFor();await page.getByRole("link",{name:"Find Upgrades"}).click();
  const up=page.locator("main.ec2-upgrades"),first=up.locator(".up-swaps .up-swap").first();await first.waitFor();
  const read=()=>page.evaluate(()=>{const deck=JSON.parse(localStorage.ec5).decks.gisa;const run=deck.runs.filter(r=>r.manual).at(-1);return {cards:JSON.stringify(deck.cards),run:JSON.stringify(run),score:run.score,bracket:run.bracket};});
  const before=await read(),basis=await up.locator(".up-analysis-basis").innerText();assert(basis.includes(before.score.toFixed(1))&&basis.includes(String(before.bracket)));
  const geometry=await up.evaluate(root=>{
    const grid=root.querySelector(".up-swaps"),card=grid.firstElementChild,r=e=>e.getBoundingClientRect(),pair=card.querySelector(".up-card-pair"),imgs=[...pair.querySelectorAll(".swap-side button")].map(r),impact=r(card.querySelector(".up-impact"));
    return {width:root.clientWidth,over:root.scrollWidth>root.clientWidth+1,columns:getComputedStyle(grid).gridTemplateColumns.split(" ").length,images:imgs.map(x=>[x.width,x.height]),impactBefore:impact.bottom<=r(pair).top+1,touch:[...card.querySelectorAll(".up-swap-actions button,.up-swap-evidence summary")].every(el=>r(el).height>=44)};
  });assert(!geometry.over&&geometry.impactBefore&&geometry.touch,JSON.stringify(geometry));assert.equal(geometry.columns,width<650?1:2);
  assert(geometry.images.length===2&&geometry.images.every(([w,h])=>w>=105&&Math.abs(w/h-488/680)<.035)&&Math.abs(geometry.images[0][0]-geometry.images[1][0])<=1,JSON.stringify(geometry));
  if(width>=650)assert(geometry.width>=Math.min(width,1120)-3);
  const details=first.locator(".up-swap-evidence");assert.equal(await details.evaluate(el=>el.open),false);await details.locator("summary").click();assert.equal(await details.evaluate(el=>el.open),true);assert((await details.locator(".up-swap-reasons").innerText()).includes("Why it fits"));await details.locator("summary").click();
  if(process.env.EVERCRAFT_UPGRADES_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_UPGRADES_RESPONSIVE_SCREEN+"-comparisons.png",scale:"css"});
  await first.locator("[data-a=upbatch]").click();await up.locator("#upgrade-batch").waitFor();assert.equal(await up.locator("#upgrade-batch b").innerText(),"1");
  const history=await page.evaluate(()=>history.length);
  await first.getByRole("button",{name:"Preview swap",exact:true}).click();
  const preview=page.getByRole("dialog",{name:"Preview swap",exact:true});await preview.waitFor();assert(await preview.getByText("No changes yet.",{exact:false}).count());
  await preview.getByRole("button",{name:"Close",exact:true}).click();await preview.waitFor({state:"detached"});
  assert.equal(await up.locator("#upgrade-batch b").innerText(),"1");assert.equal(await page.evaluate(()=>history.length),history);
  assert.deepEqual(await read(),before);assert.deepEqual(errors.filter(e=>!/api\.scryfall\.com\/cards\/(?:named|collection).*due to access control checks\.$/.test(e)),[]);
  console.log(wk?"webkit":"chromium",width,"PASS saved analysis basis, symmetric card comparisons, impact/evidence hierarchy, preview and selection without deck changes");
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
