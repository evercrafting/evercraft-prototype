const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const id="test-next-retired";
const notes=[{out:"Old card",inn:"Pinned fixture",why:"Existing notes are yours to keep.",status:"testing",at:1,
  printing:{id:"fixture-printing",set:"2x2",cn:"421",finish:"foil"}}];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):
  chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:320,height:690},
   serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const deck={id,kind:"sample",name:"Test notes fixture",cmd:["gandalf-the-white"],
    cards:{"gandalf-the-white":1,dispatch:1,plains:98},pr:{},newAt:{},
    status:"complete",notes:[],tests:notes,runs:[],opened:1,created:1,edited:1,target:3};
   await useLocalLibrary(ctx,"Test notes QA",{decks:{[id]:deck}});
   await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
   await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   const page=await ctx.newPage();page.setDefaultTimeout(17000);
   const saved=()=>page.evaluate(id=>JSON.parse(localStorage.ec5).decks[id],id);
   await page.goto(host.base+"#/deck/"+id);
   const archived=page.locator("#tests");
   await archived.getByRole("heading",{name:"Saved test notes"}).waitFor();
   await archived.getByText("Existing notes are yours to keep.",{exact:true}).waitFor();
   assert.equal(await archived.getByRole("button").count(),0);
   const initial=await saved();
   await page.getByRole("link",{name:"Edit deck",exact:true}).tap();
   const card=page.locator("#g-dispatch .open");
   await card.focus();
   await card.press("Shift+F10");
   const sheet=page.getByRole("dialog",{name:"Dispatch",exact:true});
   await sheet.waitFor();
   assert.equal(await sheet.getByRole("button",{name:/Save to Test Next/i}).count(),0);
   assert.deepEqual((await saved()).tests,initial.tests);
   assert.deepEqual((await saved()).cards,initial.cards);
   console.log((wk?"WebKit":"Chromium")+": historical test notes preserved and the Decklist action is retired.");
  }finally{await ctx.close()}
  const upgrades=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},
    serviceWorkers:"block",reducedMotion:"reduce"});
  try{
    await useLocalLibrary(upgrades,"Upgrades retirement QA",{prefs:{noInfinite:true,budget:20}});
    await upgrades.route(u=>u.origin!==new URL(host.base).origin,route=>{
      if(route.request().url().startsWith("https://api.scryfall.com/cards/collection"))
        return route.fulfill({json:{object:"list",data:[],not_found:[],has_more:false},headers:{"access-control-allow-origin":"*"}});
      return route.abort();
    });
    const page=await upgrades.newPage();
    page.setDefaultTimeout(25000);
    const local=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
    await page.goto(host.base+"#/analysis/gisa",{waitUntil:"domcontentloaded"});
    await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
    await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:60000});
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    const prior=await local();
    await page.getByRole("button",{name:"Preview swap",exact:true}).first().tap();
    const review=page.getByRole("dialog",{name:"Preview swap",exact:true});
    await review.waitFor();
    assert.equal(await review.getByRole("button",{name:/Save to Test Next/i}).count(),0);
    assert(await review.getByRole("button",{name:"Apply to draft",exact:true}).isVisible());
    assert.deepEqual((await local()).cards,prior.cards);
    assert.deepEqual((await local()).tests,prior.tests);
    console.log((wk?"WebKit":"Chromium")+": Upgrades preview has only Apply to draft; saved cards and historical tests unchanged.");
  }finally{await upgrades.close()}
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
