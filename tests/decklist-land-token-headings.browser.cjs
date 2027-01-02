const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen}=require("./support/local-home-screen.cjs");
let base=process.env.EVERCRAFT_TEST_URL;
const modalFixture={
  ...require("./fixtures/card-source-quality.json")[0],
  id:"66f00000-3471-4369-9d68-b264cc027461",oracle_id:"66f00000-3471-4369-9d68-b264cc027462",
  object:"card",name:"Test Tactics // Test Camp",type_line:"Instant // Land",layout:"modal_dfc",
  color_identity:["W"],legalities:{commander:"legal"},games:["paper"],digital:false,lang:"en",
  released_at:"2026-12-01",set:"tqa",collector_number:"462",finishes:["nonfoil","foil"],
  prices:{usd:"1",usd_foil:"2"},produced_mana:["W"],cmc:1,
  card_faces:[{name:"Test Tactics",type_line:"Instant",mana_cost:"{W}",oracle_text:"Gain 1 life."},
    {name:"Test Camp",type_line:"Land",oracle_text:"{T}: Add {W}."}]
};
const modalA="sejiri-shelter-sejiri-glacier";
const modalB="emeria-s-call-emeria-shattered-skyclave";
async function run(browser,device){
  const context=await browser.newContext({...devices[device],viewport:{width:320,height:780},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
    await context.route(url=>url.origin!==new URL(base).origin,route=>{
      const url=new URL(route.request().url()),headers={"access-control-allow-origin":"*"};
      if(url.hostname==="api.scryfall.com"){
        if(url.pathname==="/cards/search"){
          const query=url.searchParams.get("q")||"";
          const data=/test tactics|test camp|66f00000-3471-4369-9d68-b264cc027462/i.test(query)?[modalFixture]:[];
          return route.fulfill({json:{object:"list",total_cards:data.length,has_more:false,data},headers});
        }
        if(url.pathname.endsWith("/"+modalFixture.id)||url.pathname.endsWith("/tqa/462"))
          return route.fulfill({json:modalFixture,headers});
      }
      return route.abort();
    });
    await context.addInitScript(({modalA,modalB})=>{
      Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.getItem("ec5")){
        const common={kind:"sample",cmd:["gandalf-the-white"],pr:{},newAt:{},status:"draft",notes:[],tests:[],runs:[],opened:1,created:1,edited:1,target:3};
        const onlymodal={...common,id:"onlymodal",name:"Only spell-faced lands",cards:{"gandalf-the-white":1,[modalA]:1,[modalB]:1}};
        const regular={...common,id:"regular",name:"Regular land",cards:{"gandalf-the-white":1,plains:36}};
        localStorage.ec5=JSON.stringify({decks:{onlymodal,regular},prefs:{decklistGroup:"role"}});
      }
    },{modalA,modalB});
    const page=await context.newPage();
    const land=page.locator("#sec-Land .dsec-h");
    const token=page.locator("#sec-Tokens");
    const heading=()=>land.locator(".land-mdfc-summary");
    const count=()=>land.locator(".c").innerText();
    async function check(ordinary,modal){
      const total=ordinary+modal;
      const split="Including "+modal+" "+(modal===1?"MDFC":"MDFCs");
      const wording="· "+total+" including "+(modal===1?"MDFC":"MDFCs");
      const metrics=page.locator("#decklist-stats > div").filter({has:page.getByText("Effective lands",{exact:true})});
      await land.waitFor();
      assert.equal(await count(),modal?"("+ordinary+")":String(ordinary));
      const rail=page.locator('#jump button[data-jump="Land"]');
      assert.equal(await rail.locator("[data-cnt]").innerText(),String(total));
      assert.equal(await metrics.locator(".decklist-effective-count").innerText(),String(total));
      assert.equal(await page.locator('#jump [data-jump="role-unknown"],#sec-role-unknown').count(),0);
      if (page.url().endsWith('#/list/onlymodal') && modal > 0) {
        // Sejiri is an Instant; Emeria is a Sorcery. After removing Sejiri,
        // the remaining one-card fixture should only have the Sorcery rail.
        assert.equal(await page.locator('#jump [data-jump="Instant"]').count(),modal>=2?1:0);
        assert.equal(await page.locator('#jump [data-jump="Sorcery"]').count(),1);
      }
      assert.equal(await rail.getAttribute("aria-label"),"Land ("+ordinary+")"+(modal?" · "+total+" including "+modal+" "+(modal===1?"MDFC":"MDFCs"):""));
      if(modal){
        assert.equal(await heading().innerText(),wording);
        assert.equal(await metrics.locator(".decklist-mdfc-inline").innerText(),modal+" "+(modal===1?"MDFC":"MDFCs"));
        assert.equal(await metrics.locator(".decklist-mdfc-inline").getAttribute("aria-label"),split);
        assert.ok(await metrics.locator(".decklist-land-total").evaluate(el=>{const a=el.firstElementChild.getBoundingClientRect(),b=el.lastElementChild.getBoundingClientRect();return b.left>=a.right-1&&b.bottom<=a.bottom+1&&el.scrollWidth<=el.clientWidth+1}),"MDFC note sits to the right on the same line");
      }else{
        assert.equal(await heading().count(),0);
        assert.equal(await metrics.locator(".decklist-mdfc-inline").count(),0);
      }
      assert.ok(await rail.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.clientHeight>=44),"Land nav keeps the full count inside its touch target");
      assert.equal(await page.locator("#landnote,#sec-Land .snote,#sec-Tokens .snote").count(),0);
      await token.getByRole("heading",{name:"Tokens",exact:true}).waitFor();
      assert.equal(await token.getByText(/Tokens this deck can create|No card in this deck makes a token/).count(),0);
      assert.ok(await land.evaluate(el=>el.scrollWidth<=el.clientWidth+1),"the count must fit at 320px");
    }
    async function remove(id,deck){
      await page.locator("#g-"+id+" button.open").tap();
      const viewer=page.getByRole("dialog",{name:"Card viewer"});
      await page.locator(".viewer [data-a=card-quick-open]").click();
      await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).tap();
      await viewer.waitFor({state:"detached"});
      await page.waitForURL(new RegExp("#/list/"+deck+"$"));
    }
    await page.goto(base+"#/list/mdfc");
    await check(36,2);
    if(process.env.EVERCRAFT_STABILITY_SHOTS){await land.scrollIntoViewIfNeeded();await page.screenshot({path:require("node:path").join(process.env.EVERCRAFT_STABILITY_SHOTS,"land-"+device.replace(/ /g,"-")+".png")})}
    if(process.env.EVERCRAFT_LAND_SHORT)return;
    await remove(modalA,"mdfc");
    await check(36,1);
    await page.locator("#ubundo").tap();
    await check(36,2);
    await page.goto(base+"#/list/regular");
    await check(36,0);
    await page.goto(base+"#/list/onlymodal");
    await check(0,2);
    assert.equal(await page.locator("#sec-Land button.dsec-h").count(),0);
    assert.equal(await page.locator("#sec-Land .gc").count(),0);
    await remove(modalA,"onlymodal");
    await check(0,1);
    await remove(modalB,"onlymodal");
    await land.waitFor({state:"detached"});
    await page.locator("#ubundo").tap();
    await check(0,1);
    // Overview uses the saved list. Analysis readiness shows a pending draft but does not save it.
    await page.goto(base+"#/deck/mdfc");
    const overview=page.locator(".overview-key-stats > div").filter({has:page.getByText("Effective lands",{exact:true})});
    assert.equal(await overview.locator("dd").innerText(),"38");
    assert.equal(await overview.locator("small").innerText(),"Including 2 MDFCs");
    await page.goto(base+"#/analysis/onlymodal");
    const analysis=page.locator(".deck-readiness-lands");
    const locked=page.locator(".deck-locked");
    await locked.waitFor();
    assert.equal(await analysis.count(),0);
    assert.equal(await page.locator(".deck-readiness").getAttribute("data-state"),"draft");
    assert.match(await locked.innerText(),/Save your changes first/);
    assert.equal(await page.evaluate(modal=>JSON.parse(localStorage.ec5).decks.onlymodal.cards[modal],modalA),1);
    await page.goto(base+"#/upgrades/onlymodal");
    await analysis.waitFor();
    assert.equal((await analysis.locator("dd").allTextContents()).join("|"),"1|Including 1 MDFC");
    await page.goto(base+"#/analysis/onlymodal");
    await locked.waitFor();
    await page.reload();
    await locked.waitFor();
    assert.equal(await analysis.count(),0);
    await page.goto(base+"#/upgrades/onlymodal");
    await analysis.waitFor();
    assert.equal((await analysis.locator("dd").allTextContents()).join("|"),"2|Including 2 MDFCs");

    await page.goto(base+"#/list/onlymodal");
    await check(0,2);
    await page.getByRole("button",{name:"Decklist options",exact:true}).tap();
    await page.getByRole("button",{name:"Advanced Search",exact:true}).tap();
    const adder=page.getByRole("dialog",{name:"Add cards"});
    await adder.getByRole("searchbox").fill("Test Tactics");
    await adder.getByRole("button",{name:"Inspect "+modalFixture.name,exact:true}).tap();
    const detail=page.locator(".cdsheet");
    await detail.getByRole("heading",{name:modalFixture.name,exact:true}).waitFor();
    await detail.locator('[data-cdf="foil"]').tap();
    await detail.getByRole("button",{name:"Add to Deck",exact:true}).tap();
    assert.equal(await adder.locator("#adcount").textContent(),"4 / 100");
    // The three summaries update while the Add Cards sheet is still open.
    assert.equal(await page.locator("#decklist-stats .decklist-mdfc-inline").textContent(),"3 MDFCs");
    assert.equal(await heading().textContent(),"· 3 including MDFCs");
    assert.equal(await page.locator('[data-cnt="Land"]').textContent(),"3");
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.onlymodal.cards["test-tactics-test-camp"]),undefined);
    await detail.getByRole("button",{name:"Close card detail"}).tap();
    await adder.getByRole("button",{name:"Back to decklist"}).tap();
    await adder.waitFor({state:"detached"});
    await check(0,3);
    await page.locator("#ubundo").tap();
    await check(0,2);
    console.log(device+": 36+2, ordinary only, MDFC only, remove/Undo, clean Tokens heading and 320px fit passed");
  }finally{await context.close()}
}
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const host=base?null:await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?
    bytes.toString().replace(/<link\b[^>]*rel="(?:preconnect|dns-prefetch)"[^>]*>/g,""):bytes});
  if(host)base=host.base;
  // The per-context route denies all unrelated origins. Do not use an
  // invalid proxy port: Chromium treats that as a failed local connection.
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{for(const d of wk||process.env.EVERCRAFT_LAND_SHORT?["iPhone 13"]:["iPhone 13","Pixel 7"])await run(browser,d);}
  finally{await browser.close();await host?.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
