const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const {champagneRgb:champagne}=require("../support/cinematic-visual-targets.cjs").loadTargets();
const silver="rgb(183, 183, 183)";
(async()=>{
 const site=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Palette fixture",{profile:{name:"Palette fixture"}});
    await context.route(url=>url.origin!==new URL(site.base).origin,route=>route.abort());
    const page=await context.newPage();
    const color=selector=>page.locator(selector).evaluate(el=>getComputedStyle(el).color);
    const checkTitle=async selector=>{
     await page.locator(selector).waitFor();
     const ink=await color(selector);
     assert.notEqual(ink,champagne,"the main title is not the champagne secondary role");
     assert.notEqual(ink,silver,"the main title is not the silver salutation role");
    };
    await page.goto(site.base+"#/home",{waitUntil:"domcontentloaded"});
    await checkTitle("#home-title");
    await page.waitForFunction(()=>document.querySelector("#home-greeting-name")?.textContent==="Palette fixture");
    assert.equal(await color("#home-greeting-name"),champagne);
    assert.equal(await color("#home-greeting-time"),silver);
    await page.getByRole("link",{name:"Decks",exact:true}).tap();
    await checkTitle(".deck-library-label");
    assert.equal(await color(".deck-library-display-name"),champagne);
    await page.evaluate(()=>{location.hash="#/new"});
    await checkTitle(".magic-original-art #cards-title");
    assert.equal(await color(".magic-original-art .magic-kicker"),champagne);
    await page.evaluate(()=>{location.hash="#/cards/commanders"});
    await checkTitle(".directory-hero #cards-title");
    assert((await page.locator(".directory-hero [data-illustrated-subtitle]").evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).color))).every(ink=>ink===champagne),"any future cinematic Discovery subtitle must use the shared champagne role");
    console.log(wk?"webkit":"chromium",width,"cinematic secondary caption palette and isolated main titles PASS");
   }finally{await context.close()}
  }
 }finally{await browser.close();await site.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
