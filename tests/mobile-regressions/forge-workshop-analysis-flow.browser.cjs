const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));

(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=engine==="webkit"?await webkit.launch():await chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM});
    const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
    try{
      const decks={
        overDeck:{id:"overDeck",name:"Shining Force QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"plains":100,"sol-ring":1,"arcane-signet":1},pr:{},runs:[],status:"draft",opened:30,edited:Date.now(),newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}},
        readyDeck:{id:"readyDeck",name:"Ready Hundred QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"plains":98,"sol-ring":1},pr:{},runs:[],status:"complete",opened:20,edited:Date.now(),newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}
      };
      await useLocalLibrary(ctx,"Forge Workshop QA",{decks});
      await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",status:404,details:"Isolated fixture"}}));
      const page=await ctx.newPage(),errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.setDefaultTimeout(25000);

      await page.goto(host.base+"#/tools",{waitUntil:"domcontentloaded"});
      await page.locator("main.forge-analysis-hub .forge-hero-card").waitFor();

      // Verify Tesla blue (#80b3e4 => rgb(128, 179, 228)) on Forge Needs attention dot and notification bell dot
      const dotColors=await page.evaluate(()=>{
        const forgeDot=document.querySelector(".forge-status-dot");
        const notifyProbe=document.createElement("span");
        notifyProbe.className="notify-dot";
        document.body.appendChild(notifyProbe);
        const colors={
          forge:forgeDot?getComputedStyle(forgeDot).backgroundColor:null,
          notify:getComputedStyle(notifyProbe).backgroundColor
        };
        notifyProbe.remove();
        return colors;
      });
      assert.equal(dotColors.forge,"rgb(128, 179, 228)",JSON.stringify(dotColors));
      assert.equal(dotColors.notify,"rgb(128, 179, 228)",JSON.stringify(dotColors));

      // Verify NO orange button on Forge and NO horizontal overflow
      assert.equal(await page.locator("main.forge-analysis-hub .ec-action--primary, main.forge-analysis-hub .cta-pill").count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);

      // Tapping the Needs attention card opens the Deck Editor (#/list/overDeck)
      const heroCard=page.locator('main.forge-analysis-hub a.forge-hero-card[data-forge-needs-attention="overDeck"]');
      await heroCard.tap();
      await page.waitForURL("**/#/list/overDeck");
      await page.locator("#listmain").waitFor();

      // Return to Forge, test segmented filter & search, then tap unready deck row -> Analysis
      await page.goto(host.base+"#/tools",{waitUntil:"domcontentloaded"});
      await page.locator("main.forge-analysis-hub .forge-tabs").waitFor();
      await page.locator('main.forge-analysis-hub .forge-tabs button[data-v="ready"]').tap();
      assert.equal(await page.locator('main.forge-analysis-hub a[data-forge-bucket="ready"][href="#/analysis/readyDeck"]').count(),1);
      assert.equal(await page.locator('main.forge-analysis-hub a[data-forge-bucket="needs-work"]').count(),0);

      await page.locator('main.forge-analysis-hub .forge-tabs button[data-v="all"]').tap();
      await page.locator('main.forge-analysis-hub a[data-forge-analysis-deck][href="#/analysis/overDeck"]').tap();
      await page.waitForURL("**/#/analysis/overDeck");

      // Unready decks show one clean locked screen in both Analysis and Synergy.
      const analysis=page.locator("main.analysis-screen .deck-locked");
      for(const area of ["analysis","synergy"]){
        if(area==="synergy")await page.goto(host.base+"#/synergy/overDeck",{waitUntil:"domcontentloaded"});
        const locked=page.locator('.deck-locked[data-readiness-view="'+area+'"]');
        await locked.waitFor();
        assert.equal(await locked.locator("h1").innerText(),(area==="analysis"?"Analysis":"Synergy")+" unlocks at 100 cards");
        assert.equal(await locked.locator(".deck-locked-count > span").first().innerText(),"3 cards over — remove 3");
        assert.equal(await locked.locator("a,button").count(),1);
        assert.equal(await locked.getByRole("link",{name:"Edit Decklist"}).getAttribute("href"),"#/list/overDeck");
        assert.equal(await page.locator("main.analysis-screen :is(.analysis-live-snapshot,.analysis-live-synergy,.analysis-compact-curve,dl)").count(),0);
        assert.doesNotMatch(await page.locator("main.analysis-screen").innerText(),/Deck snapshot|Mana curve|Discover your deck synergies/);
        assert.deepEqual(await page.locator("#capin a:not(.home)").allTextContents(),["Deck","Analysis","Synergy"]);
      }

      assert.deepEqual(errors,[]);
      console.log(engine,"Forge workshop, Needs attention -> Deck Editor, Tesla blue dots, and locked unready Analysis and Synergy PASS");
    }finally{await ctx.close();}
  }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
