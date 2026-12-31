// Reproduces the actual phone screenshot: the mana dial must own a full
// grid row, and the genuine Commander catalog remains discoverable even
// before the first community deck is published.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:760},hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Discovery layout QA");
    const origin=new URL(server.base).origin;
    await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.fulfill({status:404,json:{}}));
    const page=await context.newPage();
    await page.goto(server.base+"#/cards/commanders",{waitUntil:"domcontentloaded"});
    const main=page.locator(".commander-public-page");
    await main.getByRole("heading",{name:"Commander Discovery",exact:true}).waitFor();
    assert.equal(await main.getByRole("button",{name:"Publish complete decks",exact:true}).count(),0,"guests cannot publish local or seeded data");
    await page.evaluate(async()=>{
     const {connectInstalledCommanderCommunity}=await import("/commander-intelligence/community-installed-host.mjs");
     window.layoutCommunityHost=connectInstalledCommanderCommunity({enabled:true,window,client:{feed:async()=>({items:[],next:null})},
       admission:()=>({status:"admitted",generation:"fixture"}),currentContext:()=>({state:"guest",subject:null,generation:1})});
    });
    await main.getByText("No public decks have been published yet.",{exact:true}).waitFor();
    assert.equal(await main.locator(".community-deck-preview").count(),0,"never fabricate public cards");
    const catalog=main.getByRole("link",{name:/Explore commander cards/});
    assert.equal(await catalog.getAttribute("href"),"#/cards/commanders?view=catalog");
    const tile=main.locator(".community-style-atlas").first();
    await tile.waitFor({state:"visible"});
    const source=await tile.evaluate(el=>({size:getComputedStyle(el).backgroundSize,box:el.getBoundingClientRect().toJSON(),image:getComputedStyle(el).backgroundImage}));
    assert(source.box.width>75&&source.box.height>48&&source.size==="auto 1300%"&&source.image.includes("discovery-strategy-atlas"),JSON.stringify(source));
    await main.getByRole("button",{name:"Advanced filters"}).tap();
    const form=page.locator(".public-commander-filter");
    await form.waitFor({state:"visible"});
    const g=await form.evaluate(el=>{
     const rect=node=>node.getBoundingClientRect().toJSON();
     const label=name=>rect(el.querySelector('select[name="'+name+'"]').closest("label"));
     return {form:rect(el),dial:rect(el.querySelector(".commander-mana-dial")),
      wheel:rect(el.querySelector(".commander-mana-wheel")),mode:rect(el.querySelector(".commander-mana-mode")),
      bracket:label("bracket"),price:label("budget"),style:label("strategy"),
      pips:[...el.querySelectorAll("[data-dial-color]")].map(rect),actions:rect(el.querySelector(".directory-filter-actions"))};
    });
    assert(g.dial.width>=g.form.width-36&&g.dial.width>g.bracket.width*1.8,JSON.stringify(g));
    assert(g.wheel.width>=225&&g.mode.width>=225,JSON.stringify(g));
    assert(g.bracket.top>=g.dial.bottom+7&&Math.abs(g.bracket.top-g.price.top)<2,JSON.stringify(g));
    assert(g.style.top>=Math.max(g.bracket.bottom,g.price.bottom)+7&&Math.abs(g.style.width-g.dial.width)<2,JSON.stringify(g));
    assert(g.actions.top>=g.style.bottom+7,JSON.stringify(g));
    for(const [i,a] of g.pips.entries())for(const b of g.pips.slice(i+1)){
      assert(a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1,"mana targets overlap "+JSON.stringify([a,b]));
    }
    await form.getByRole("button",{name:"White",exact:true}).tap();
    await form.getByRole("button",{name:"Exact identity",exact:true}).tap();
    await form.getByRole("button",{name:"Apply filters",exact:true}).tap();
    await form.waitFor({state:"detached"});
    await catalog.tap();
    await page.waitForURL("**/#/cards/commanders?view=catalog");
    await page.locator("main.directory-page:not(.commander-public-page)").waitFor({state:"visible"});
    console.log("Commander full-width filter & real empty-state catalog "+(wk?"WebKit":"Chromium")+" "+width+" PASS");
   }finally{await context.close();}
  }
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
