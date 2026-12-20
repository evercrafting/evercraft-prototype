const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  const ctx=await browser.newContext({...width<1024?devices[wk?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(ctx,"Deck Overview visual QA");
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(60000);
  await page.goto(host.base+"#/deck/gisa");const screen=page.locator("main.deck-overview");await screen.getByRole("link",{name:"Edit deck",exact:true}).waitFor();
  assert.equal(await screen.locator(".overview-ratings").count(),0);assert.match(await screen.locator(".overview-key-stats").innerText(),/\d+ lands \+ \d+ MDFCs?/);
  const title=screen.locator(".decklist-title-text");await title.click();await page.getByRole("textbox",{name:"Deck name"}).fill("The Endless Horde: Long Commander Deck Title");await page.getByRole("textbox",{name:"Deck name"}).press("Enter");await page.waitForFunction(()=>document.querySelector(".decklist-title-text")?.textContent==="The Endless Horde: Long Commander Deck Title");
  const read=()=>page.evaluate(()=>{const d=JSON.parse(localStorage.ec5).decks.gisa;return {cards:JSON.stringify(d.cards),run:d.runs?.filter(r=>r.manual).at(-1),name:d.name};});
  const original=await read();await screen.getByRole("button",{name:"Analyze deck",exact:true}).click();
  await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();const analyzed=await read();assert.equal(analyzed.cards,original.cards);
  await page.goto(host.base+"#/deck/gisa");await screen.locator("#ovrating").waitFor();assert.equal(Number(await screen.locator("#ovrating").innerText()),Number(analyzed.run.score.toFixed(1)));
  const geometry=await screen.evaluate(root=>{
   const box=e=>e.getBoundingClientRect(),head=box(root.querySelector(".lay-head")),lower=box(root.querySelector(".overview-lower")),name=box(root.querySelector(".decklist-title")),actions=[...root.querySelectorAll(".overview-actions .btn")].map(box),stats=[...root.querySelectorAll(".overview-key-stats>div")].map(box);
   return {width:root.clientWidth,over:root.scrollWidth>root.clientWidth+1,fallback:!!root.querySelector(".lay-art[data-overview-full-card]"),side:lower.left>=head.right-1,name:name.width,action:actions.every(x=>x.height>=44),stats:stats.every(x=>x.width>60),roles:root.querySelectorAll(".overview-role-metric").length};
  });assert(!geometry.over&&geometry.action&&geometry.stats&&geometry.roles===6,JSON.stringify(geometry));if(width>=650){assert(geometry.width>=Math.min(width,1120)-3);if(!geometry.fallback)assert(geometry.side,JSON.stringify(geometry));}
  if(process.env.EVERCRAFT_OVERVIEW_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_OVERVIEW_SCREEN+"-overview.png",scale:"css"});
  const draw=screen.locator(".overview-role-metric").filter({hasText:"Card flow"});await draw.locator("summary").click();assert.equal(Number(await draw.locator("summary b").innerText()),analyzed.run.engine.roleCounts.draw);await draw.locator("button[data-card]").first().waitFor({state:"visible"});assert(await draw.locator("button[data-card]").count()>0);await draw.locator("summary").click();
  await screen.getByRole("button",{name:"Mana curve",exact:true}).click();assert.equal(await screen.getByRole("button",{name:"Mana curve",exact:true}).getAttribute("aria-expanded"),"false");
  assert.deepEqual(await read(),analyzed);
  assert.deepEqual(errors.filter(e=>!/api\.scryfall\.com\/cards\/(?:named|collection).*due to access control checks\.$/.test(e)),[]);
  console.log(wk?"webkit":"chromium",width,"PASS original overview manual analysis gating, saved score, role evidence, curve toggles and responsive workspace");
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
