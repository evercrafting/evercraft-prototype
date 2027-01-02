"use strict";
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";

(async()=>{
 const host=process.env.EVERCRAFT_TEST_URL?null:await serveHomeScreen(()=>process.cwd());
 const base=process.env.EVERCRAFT_TEST_URL||host.base;
 const origin=new URL(base).origin;
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const desktop of [false,true]){
   const ctx=await browser.newContext({...(desktop?{viewport:{width:1280,height:900}}:
     {...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:320,height:844}}),serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(ctx,"Playtest disclosure QA");
    // This geometry/state test requires no live Scryfall request. Use the
    // normal local library and deterministic read-only cross-origin fixtures.
    await ctx.route(url=>url.origin!==origin,async route=>{
      const req=route.request(),url=new URL(req.url());
      const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS",
        "access-control-allow-headers":req.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma","cache-control":"no-store"};
      if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
      if(url.hostname==="api.scryfall.com")return route.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify({object:"list",data:[],has_more:false,not_found:[]})});
      if(url.hostname==="cards.scryfall.io")return route.fulfill({headers,path:"img/sol-ring.webp",contentType:"image/webp"});
      return route.fulfill({status:404,headers,body:"{}"});
    });
    const page=await ctx.newPage();page.setDefaultTimeout(12000);
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    const act=(locator,opts={})=>desktop?locator.click(opts):locator.tap(opts);
    const details=page.locator("#ptodds"),summary=details.locator(":scope > summary");
    const savedCards=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.cards);
    const isOpen=()=>details.evaluate(node=>node.open);
    async function toggleAtLowerEdge(){
      await summary.evaluate(node=>node.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
      const bounds=await summary.evaluate(node=>{
        const r=node.getBoundingClientRect(),parent=node.parentElement.getBoundingClientRect();
        const hit=document.elementFromPoint(r.left+12,r.bottom-2);
        return {width:r.width,height:r.height,min:parseFloat(getComputedStyle(node).minHeight),
          fits:r.left>=parent.left&&r.right<=parent.right,hit:!!hit&&node.contains(hit)};
      });
      assert(bounds.height>=44&&bounds.min>=44,"44px native disclosure floor: "+JSON.stringify(bounds));
      assert(bounds.width>=44&&bounds.fits&&bounds.hit,"summary lower edge is a real contained target");
      const before=await isOpen();
      await act(summary,{position:{x:12,y:bounds.height-2}});
      await page.waitForFunction(before=>document.querySelector("#ptodds").open!==before,before);
    }

    // Use the contextual Analysis menu, not an isolated HTML fixture.
    await page.goto(base+"#/analysis/gandalf");
    await page.locator("main.analysis-screen .deck-locked").waitFor();
    await act(page.getByRole("button",{name:"Open menu",exact:true}));
    await act(page.locator(".drawer [data-analysis-playtest]"));
    await page.getByRole("heading",{name:"Opening hand",exact:true}).waitFor();
    const saved=await savedCards();
    await summary.waitFor();
    assert.equal(await isOpen(),false);
    assert.equal(await summary.locator(".pt-odds-next").count(),0,"no next-card estimate before drawing");
    await toggleAtLowerEdge();
    const toggle=page.getByRole("switch",{name:"Count land-face MDFCs as land options"});
    await toggle.waitFor();
    await details.evaluate(node=>{window.qaPlaytestOddsMount=node});
    const wasChecked=await toggle.isChecked();
    await act(toggle);
    assert.equal(await toggle.isChecked(),!wasChecked);
    assert.equal(await isOpen(),true);
    assert.equal(await details.evaluate(node=>node===window.qaPlaytestOddsMount),true,"native details root was retired by odds refresh");
    assert.equal(await toggle.evaluate(node=>node===document.activeElement),true,"switch focus survives the refresh");
    assert.equal(await page.getByRole("rowheader",{name:"3+ land options by turn 3"}).isVisible(),true);
    await toggleAtLowerEdge();
    assert.equal(await isOpen(),false);
    await act(page.getByRole("button",{name:"Draw seven",exact:true}));
    await page.waitForFunction(()=>document.querySelectorAll('.pt-c[data-z="h"]').length===7&&!document.querySelector(".pt-dealing"));
    assert.equal(await isOpen(),false,"MDFC switch followed by collapse must not reopen when drawing a hand");
    assert.match(await summary.locator(".pt-odds-next").innerText(),/\d+(?:\.\d+)?% next land/);
    const sizes=desktop?[[1280,900]]:[[320,844],[375,844],[430,932],[844,390]];
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});
      await toggleAtLowerEdge();
      assert.equal(await page.getByRole("rowheader",{name:"3+ land options by turn 3"}).isVisible(),true);
      await toggleAtLowerEdge();
      assert.equal(await isOpen(),false);
    }
    // Keep native keyboard interaction as well as the actual touch target.
    await summary.focus();await summary.press("Enter");
    await page.waitForFunction(()=>document.querySelector("#ptodds").open);
    await summary.press("Enter");await page.waitForFunction(()=>!document.querySelector("#ptodds").open);
    assert.deepEqual(await savedCards(),saved,"Playtest choices never mutate the saved deck");
    assert.deepEqual(errors,[]);
    console.log(engine+" "+(desktop?"desktop":"320/375/430 + landscape")+": native Mana draw odds target, focus/state retention, actual Analysis entry and hand redraw PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await host?.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
