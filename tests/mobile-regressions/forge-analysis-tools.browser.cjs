// Both entry points must mount the same per-deck workspace; Tools owns the original utilities.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=engine==="webkit"?await webkit.launch():await chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM});
  for(const [width,height] of [[320,568],[375,812],[430,932],[844,390]]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    const fixture={id:"forgeQA",name:"Forge analysis QA",cmd:["gandalf-the-white"],cards:{"plains":7,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}};
    await useLocalLibrary(ctx,"Forge QA",{decks:{forgeQA:fixture}});
    await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",status:404,details:"Unavailable in isolated fixture"}}));
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(20000);
    await page.goto(host.base+"#/tools",{waitUntil:"domcontentloaded"});
    const hero=page.locator("main.forge-analysis-hub .primary-five-banner img");
    await hero.evaluate(async image=>{await image.decode();if(!image.naturalWidth)throw Error("Forge art did not decode");});
    assert.match(await hero.getAttribute("src"),/dwarven-citadel-888\.webp$/);
    assert.equal(await page.locator("main.forge-analysis-hub .tools-tile").count(),0);
    const chooser=page.getByRole("navigation",{name:"Choose a deck to analyze"});
    const row=chooser.getByRole("link",{name:"Analyze Forge analysis QA",exact:true});await row.waitFor();
    const geometry=await row.evaluate(e=>{let r=e.getBoundingClientRect(),art=document.querySelector("main.forge-analysis-hub .primary-five-banner").getBoundingClientRect();return {width:r.width,height:r.height,below:r.top>=art.bottom-1,within:r.left>=0&&r.right<=innerWidth+1}});
    assert(geometry.width>=44&&geometry.height>=44&&geometry.below&&geometry.within,JSON.stringify(geometry));
    const roster=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.forgeQA.cards);
    await row.tap();await page.waitForURL("**/#/analysis/forgeQA");
    const actual=page.locator("main.analysis-screen");await actual.waitFor();assert.equal(await actual.count(),1);
    assert.deepEqual(await page.locator("#capin a:not(.home)").allTextContents(),["Deck","Analysis","Synergy"]);
    await page.locator(".bar").getByRole("link",{name:"Forge",exact:true}).tap();await chooser.waitFor();
    await row.tap();await actual.waitFor();
    await page.locator("#capin").getByRole("link",{name:"Deck",exact:true}).tap();await page.locator("#listmain").waitFor();
    await page.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();await actual.waitFor();
    assert.equal(new URL(page.url()).hash,"#/analysis/forgeQA");
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.forgeQA.cards),roster);
    await page.goto(host.base+"#/tools");await chooser.waitFor();
    await page.locator("#capin").getByRole("button",{name:"Explore",exact:true}).tap();
    const explore=page.getByRole("dialog",{name:"Explore",exact:true});
    const tools=explore.getByRole("link",{name:"Tools",exact:true});
    await tools.locator("img").evaluate(async image=>{await image.decode();if(image.naturalWidth!==320)throw Error("Tools icon did not decode");});
    await tools.tap();await page.waitForURL("**/#/utilities");
    const utility=page.getByRole("navigation",{name:"Tools utilities"});await utility.waitFor();
    assert.deepEqual(await utility.getByRole("link").evaluateAll(links=>links.map(a=>a.getAttribute("href"))),["#/tools/ask","#/tools/scan"]);
    await utility.getByRole("link",{name:"Rules & Interactions"}).tap();await page.locator("#rqq").fill("Unsent rules question");
    await page.locator(".bar").getByRole("link",{name:"Tools",exact:true}).tap();await utility.waitFor();
    await utility.getByRole("link",{name:"Rules & Interactions"}).tap();assert.equal(await page.locator("#rqq").inputValue(),"Unsent rules question");
    await page.locator(".bar").getByRole("link",{name:"Tools",exact:true}).tap();
    await utility.getByRole("link",{name:"Card Price Scanner"}).tap();await page.locator("#scango").waitFor();
    await page.locator(".bar").getByRole("link",{name:"Tools",exact:true}).tap();await utility.waitFor();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.forgeQA.cards),roster);assert.deepEqual(errors,[]);
    console.log(engine,width,height,"Forge Analysis/Deck shortcut, exact artwork, Tools icon and utility continuity PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
