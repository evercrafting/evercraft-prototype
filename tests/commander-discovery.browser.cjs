const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const now=Date.parse("2026-12-13T17:00:00Z");
const make=(name,type,legal,oracle,id,oracle_text="")=>({name,id,oracle_id:oracle,type_line:type,oracle_text,color_identity:["W"],cmc:4,
  legalities:{commander:legal},set:"clb",collector_number:"1",released_at:"2025-01-01",finishes:["nonfoil"],prices:{usd:"2.00"},lang:"en",rarity:"rare",
  scryfall_uri:"https://scryfall.com/card/clb/1/"+name.toLowerCase().replace(/[^a-z]+/g,"-")});
const draws=[
  make("Fixture Relickeeper","Legendary Creature — Human Scout","legal","77777777-7777-4777-8777-777777777771","77777777-7777-4777-8777-777777777772","Whenever you sacrifice a creature, add {W}. Flying."),
  make("Test Scout","Legendary Creature — Human Scout","legal","11111111-1111-4111-8111-111111111111","11111111-1111-4111-8111-111111111112","Whenever this creature attacks, draw a card."),
  make("Test Scout Alternate","Legendary Creature — Human Scout","legal","11111111-1111-4111-8111-111111111111","11111111-1111-4111-8111-111111111113"),
  make("Test Background","Legendary Enchantment — Background","legal","22222222-2222-4222-8222-222222222221","22222222-2222-4222-8222-222222222222"),
  make("Test Banned","Legendary Creature — Human Scout","banned","33333333-3333-4333-8333-333333333331","33333333-3333-4333-8333-333333333332"),
  make("Test Monument","Legendary Artifact","legal","44444444-4444-4444-8444-444444444441","44444444-4444-4444-8444-444444444442")
];
async function verify(base,engine,width){
  const b=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{executablePath:process.env.EVERCRAFT_QA_WEBKIT});
  try{
    const ctx=await b.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"Commander QA",{decks:{testdeck:{id:"testdeck",kind:"built",visibility:"private",status:"draft",name:"Known commander fixture",
      cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:7},pr:{},runs:[],newAt:{},opened:now-1000},
      kaalia:{id:"kaalia",kind:"sample",visibility:"private",name:"Modified Kaalia starter",cmd:["kaalia-of-the-vast"],
      cards:{plains:9},pr:{},runs:[],newAt:{},status:"draft"}
    }});
    const origin=new URL(base).origin;
    let queries=[];
    await ctx.route(url=>url.origin!==origin,r=>{
      const u=new URL(r.request().url());
      if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"){
        const query=u.searchParams.get("q")||"";
        queries.push(query);
        if(query.startsWith("Page ")){
          const page=Number(u.searchParams.get("page")||1);
          const count=page===1?28:20;
          const data=Array.from({length:count},(_,i)=>{
            const n=String((page-1)*28+i+1).padStart(12,"0");
            return make("Page Candidate "+n.slice(-2),"Legendary Creature — Human","legal",
              "55555555-5555-4555-8555-"+n,"66666666-6666-4666-8666-"+n);
          });
          return r.fulfill({json:{data,has_more:page===1}});
        }
        return r.fulfill({json:{data:draws,has_more:false}});
      }
      return r.abort();
    });
    const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date(now));
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    const home=page.locator(".home-discover");
    assert.equal(await home.locator("li").count(),3);
    assert.equal(await home.getByRole("button",{name:/Build a deck with/}).count(),0);
    const homeKeys=await home.locator("[data-key]").evaluateAll(nodes=>nodes.map(node=>node.dataset.key));
    assert.equal(homeKeys.length,3);
    assert.ok(!homeKeys.includes("e71c8c39-3fbb-4a42-9cf6-b3224f5a56fc"),"Modified legacy Kaalia is not a Home recommendation");
    const first=home.locator("[data-key]").first();
    await first.tap();
    await page.locator(".cdsheet").getByRole("button",{name:/Build a deck with/}).waitFor();
    await page.locator(".cdsheet").getByRole("button",{name:"Close card detail",exact:true}).tap();
    await page.locator(".cdsheet").waitFor({state:"detached"});
    assert.equal(queries.some(query=>query.includes("is:commander")),false,"Cold Home renders its verified shelf without a commander-catalog request");
    assert.deepEqual(await home.locator("[data-key]").evaluateAll(nodes=>nodes.map(node=>node.dataset.key)),homeKeys,"Opening and closing a card leaves the warm Home shelf stable");
    const homeArts=await home.locator("img").evaluateAll(async images=>{
      for(const img of images){img.loading="eager";await img.decode()}
      return images.map(i=>i.naturalWidth);
    });
    assert.ok(homeArts.every(w=>w>=240));
    const coldStart=performance.now();
    await home.getByRole("link",{name:"Explore Commanders",exact:false}).tap();
    await page.waitForURL(url=>url.hash==="#/cards/commanders?view=for-you");
    assert.equal(await page.getByRole("button",{name:"Popular",exact:true}).count(),0);
    assert.equal(await page.getByRole("button",{name:"Trending",exact:true}).count(),0);
    await page.getByRole("button",{name:"Focused",exact:true}).waitFor();
    const search=page.getByRole("searchbox",{name:"Find a commander"});
    await search.waitFor();
    await page.locator(".commander-cards [data-key]").first().waitFor();
    const coldMs=Math.round(performance.now()-coldStart);
    const same=await page.locator(".commander-cards [data-key]").evaluateAll(nodes=>nodes.slice(0,3).map(node=>node.dataset.key));
    assert.deepEqual(same,homeKeys,"Unfiltered For You uses Home's exact lead through catalog hydration");
    assert.equal(await page.locator(".commander-cards").getByText("Kaalia of the Vast",{exact:true}).count(),0);
    const hide=page.locator(".commander-cards [data-key]").first();
    const hiddenKey=await hide.getAttribute("data-key");
    await hide.tap();
    const feedback=page.locator(".cdsheet");
    await feedback.getByRole("button",{name:"Hide from discovery",exact:true}).tap();
    await feedback.getByRole("button",{name:"Show in discovery again",exact:true}).waitFor();
    assert.equal(await page.locator('.commander-cards [data-key="'+hiddenKey+'"]').count(),0);
    await feedback.getByRole("button",{name:"Show in discovery again",exact:true}).tap();
    await feedback.getByRole("button",{name:"Hide from discovery",exact:true}).waitFor();
    await feedback.getByRole("button",{name:"Close card detail",exact:true}).tap();
    await feedback.waitFor({state:"detached"});
    assert.equal(await page.locator('.commander-cards [data-key="'+hiddenKey+'"]').count(),1);

    await page.getByRole("button",{name:"Focused",exact:true}).tap();
    await page.locator(".commander-results").getByRole("heading",{name:"Focused mechanics",exact:true}).waitFor();
    await page.locator(".commander-cards").getByText("Fixture Relickeeper",{exact:true}).waitFor();
    assert.equal(await page.locator(".commander-cards").getByText("Kaalia of the Vast",{exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.getByRole("button",{name:"Build-around",exact:true}).tap();
    await search.fill("Kaalia of the Vast");
    const kaalia=page.locator('.commander-cards [data-key="e71c8c39-3fbb-4a42-9cf6-b3224f5a56fc"] img');
    await kaalia.waitFor();
    const kaaliaArt=await kaalia.evaluate(async img=>{await img.decode();return [new URL(img.currentSrc).pathname,img.naturalWidth]});
    assert.deepEqual(kaaliaArt,["/img/kaalia-of-the-vast.webp",488],"exact MH3 #290 offline source, not same-name substitute");
    await kaalia.tap();
    await feedback.getByText(/Puts a creature from hand directly into combat: Whenever Kaalia(?: of the Vast)? attacks an opponent/).waitFor();
    assert.match(await feedback.textContent(),/Angel, Demon, or Dragon creature card from your hand/);
    await feedback.getByRole("button",{name:"Close card detail",exact:true}).tap();
    await feedback.waitFor({state:"detached"});
    if(process.env.EVERCRAFT_COMMANDER_SHOTS)await page.screenshot({path:process.env.EVERCRAFT_COMMANDER_SHOTS+"/"+engine.name()+"-"+width+"-for-you.png"});
    await page.getByRole("button",{name:"All",exact:true}).tap();
    await search.fill("Test");
    const tile=page.locator(".commander-cards").getByText("Test Scout",{exact:true});
    await tile.waitFor();
    assert.ok(queries.some(q=>q.includes("is:commander")&&q.includes("f:commander")));
    assert.equal(await page.getByText("Test Scout Alternate",{exact:true}).count(),0);
    assert.equal(await page.getByText("Test Banned",{exact:true}).count(),0);
    assert.equal(await page.getByText("Test Monument",{exact:true}).count(),0);
    await page.getByRole("button",{name:"List view",exact:true}).tap();
    await page.locator(".commander-cards.directory-list").waitFor();
    const pickEligibility=async value=>{
      await page.getByRole("button",{name:/Advanced filters/}).tap();
      const advanced=page.locator(".directory-filter-sheet");
      if(!await advanced.locator("details").evaluate(el=>el.open))await advanced.getByText("More filters",{exact:true}).click();
      await advanced.getByLabel("Commander eligibility",{exact:true}).selectOption(value);
      await advanced.getByRole("button",{name:"Apply filters",exact:true}).tap();
      await page.getByRole("button",{name:"Advanced filters, 1 active",exact:true}).waitFor();
    };
    await pickEligibility("Pair only");
    const bg=page.locator(".commander-cards").getByText("Test Background",{exact:true});
    await bg.tap().catch(async error=>{
      console.error("pair-only diagnostics",await search.inputValue(),queries.slice(-4),await page.locator(".commander-results").innerText());throw error;
    });
    const sheet=page.locator(".cdsheet");
    await sheet.getByText("Test Background",{exact:true}).first().waitFor();
    assert.equal(await sheet.getByRole("button",{name:/Build a deck with/}).count(),0);
    assert.match(await sheet.textContent(),/Choose a Background/);
    await sheet.getByRole("button",{name:"Close card detail"}).tap();
    await pickEligibility("Solo / optional pair");
    await tile.tap();
    const build=sheet.getByRole("button",{name:"Build a deck with Test Scout",exact:true});
    await build.waitFor();
    const savedBefore=await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).sort());
    await build.tap();
    await page.getByRole("heading",{name:"Build from scratch"}).waitFor();
    const scratch=page.locator(".scratch-builder");
    assert.equal(await scratch.locator(".ec-pull-row").count(),1,"The approved swipe-enabled deck builder retains one grip");
    assert.equal(await scratch.locator(".ec-pull-row").getAttribute("aria-hidden"),"true");
    assert(await scratch.locator(".scratch-head").evaluate(header=>{
      const title=header.querySelector("h3,h2").getBoundingClientRect(), close=header.querySelector("button").getBoundingClientRect();
      return close.left>title.left&&close.bottom>title.top&&close.top<title.bottom;
    }),"Scratch title and close stay aligned below the shared grip");
    assert.equal(await page.locator(".scratch-builder .ndc b").innerText(),"Test Scout");
    assert.deepEqual(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).sort()),savedBefore);
    await page.locator(".scratch-builder").getByRole("button",{name:"Close",exact:true}).tap();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if(process.env.EVERCRAFT_COMMANDER_SHOTS)await page.screenshot({path:process.env.EVERCRAFT_COMMANDER_SHOTS+"/"+engine.name()+"-"+width+".png"});
    await page.getByRole("navigation",{name:"Discovery mode"}).getByRole("link",{name:"Cards",exact:true}).tap();
    await page.getByRole("searchbox",{name:"Find your next card"}).waitFor();
    assert.equal(await page.locator('.discovery-route-nav, .directory-discovery-modes, a[href="#/cards/commanders"]').count(),0,"Card Directory omits Commander Discovery");
    await page.evaluate(()=>{location.hash="#/cards/commanders?view=catalog"});
    await search.waitFor();
    // A discovery mode switch is ephemeral; restore meaningful routes in the route-visits suite.
    await search.fill("Test");
    await search.fill("Ghoulcaller Gisa");
    await page.locator(".commander-cards").getByText("Ghoulcaller Gisa",{exact:true}).waitFor();
    await page.locator(".commander-cards").getByText("Ghoulcaller Gisa",{exact:true}).tap();
    await sheet.getByText(/Converts sacrificed power into tokens:/).waitFor();
    assert.match(await sheet.textContent(),/Sacrifice another creature: Create X/);
    assert.match(await sheet.textContent(),/sacrificed creature['’]s power/);
    await sheet.getByRole("button",{name:"Close card detail",exact:true}).tap();
    await sheet.waitFor({state:"detached"});
    await search.fill("Page");
    const rows=page.locator(".commander-cards li");
    await page.waitForFunction(()=>document.querySelectorAll(".commander-cards li").length===24);
    assert.equal(await rows.count(),24);
    const more=page.getByRole("button",{name:"Load more commanders",exact:true});
    const tapMore=async()=>{
      await more.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await more.focus(); await more.press("Enter");
    };
    await tapMore();
    await page.waitForFunction(()=>document.querySelectorAll(".commander-cards li").length===28).catch(async error=>{
      console.error("pagination diagnostics",await rows.count(),queries.slice(-4),await page.locator(".commander-end").allTextContents());throw error;
    });
    await more.focus();
    await more.press("Enter");
    await page.waitForFunction(()=>document.querySelectorAll(".commander-cards li").length===48).catch(async error=>{
      console.error("next-page diagnostics",await rows.count(),queries.slice(-4),await page.locator(".commander-end").allTextContents());throw error;
    });
    assert.equal(await more.count(),0);
    await search.clear();
    assert.equal(await page.getByLabel("Commander eligibility",{exact:true}).count(),0,"advanced filters must not be a permanent row");
    await page.waitForFunction(()=>{
      const bar=document.querySelector(".commander-toolbar"),heading=document.querySelector(".archive-result-heading");
      const tabs=bar?.querySelector(".commander-tabs")?.getBoundingClientRect(),view=heading?.querySelector("[data-commander-layout]")?.getBoundingClientRect(),label=heading?.querySelector("h2")?.getBoundingClientRect();
      return tabs&&view&&label&&view.top>=tabs.bottom-1&&view.height>=44&&view.left>=label.right-1&&view.right<=innerWidth+1;
    });
    await pickEligibility("Preview");
    await page.getByRole("button",{name:"New",exact:true}).tap();
    const preview=page.locator(".commander-cards").filter({hasText:"Hela, Mistress of Darkness"}).first();
    await preview.waitFor();
    await preview.tap();
    await sheet.waitFor();
    assert.match(await sheet.textContent(),/Preview/);
    assert.equal(await sheet.getByRole("button",{name:/Build a deck with/}).count(),0);
    await sheet.getByRole("button",{name:"Close card detail",exact:true}).tap();
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    const warmStart=performance.now();
    await home.getByRole("link",{name:"Explore Commanders",exact:false}).tap();
    await page.locator(".commander-cards [data-key]").first().waitFor();
    assert.equal(await page.getByRole("button",{name:"Advanced filters, 1 active",exact:true}).count(),0,"Home discovery clears a stale Preview-only commander filter");
    const warmMs=Math.round(performance.now()-warmStart);
    console.log(engine.name(),width,"Home→first rendered Commander tile:",coldMs+"ms cold / "+warmMs+"ms warm on local controlled fixture");
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,"commander mode, exact home art and used exclusion, Oracle dedupe, verified eligibility, search/filter, detail/create without autosave and back PASS");
  }finally{await b.close()}
}
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
  try{for(const [engine,width] of [[chromium,320],[chromium,390],[chromium,430],[webkit,320],[webkit,390],[webkit,430]]){
    if(process.env.EVERCRAFT_QA_ENGINE&&engine.name()!==process.env.EVERCRAFT_QA_ENGINE)continue;
    if(process.env.EVERCRAFT_QA_WIDTH&&width!==Number(process.env.EVERCRAFT_QA_WIDTH))continue;
    await verify(server.base,engine,width);
  }}finally{await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
