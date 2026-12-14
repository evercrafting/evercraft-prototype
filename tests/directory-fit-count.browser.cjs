const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const widths=wk?[320,390]:[360,412];
  for(const width of widths){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Fit count QA",{prefs:{cxView:"released"}});
   await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
   await ctx.route("**/feed5.json?*",async route=>{
    const upstream=await route.fetch(),feed=await upstream.json();
    feed.previews=feed.previews.filter(item=>["spot-felis-catus","peace-in-our-time"].includes(item.card.s));
    await route.fulfill({json:feed});
   });
   try{
    const page=await ctx.newPage();
    await page.clock.setFixedTime(new Date("2026-12-03T18:00:00Z"));
    await page.goto(host.base+"#/cards");
    const fit=page.locator('[data-a="cxfits"]');
    await fit.waitFor();
    assert.equal(await fit.locator(".directory-match-count").count(),0);
    await fit.tap();
    await page.getByText(/Analyze a saved deck first/).waitFor();
    await page.evaluate(()=>{
     const state=JSON.parse(localStorage.ec5);
     state.decks.gandalf.kind="personal";
     localStorage.ec5=JSON.stringify(state);
    });
    await page.goto(host.base+"#/analysis/gandalf");
    await page.reload();
    await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
    await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor();
    await page.goto(host.base+"#/cards");
    await page.getByRole("button",{name:"Fits my decks, 1 matching card",exact:true}).waitFor();
    assert.equal(await fit.locator(".directory-match-count").textContent(),"(1)");
    for(let toggle=0;toggle<2;toggle++){
     const count=await fit.locator(".directory-match-count").evaluate(el=>{
      const b=el.getBoundingClientRect(),d=document.querySelector(".directory-deck-button").getBoundingClientRect();
      return [getComputedStyle(el).backgroundColor,b.right<=innerWidth,
        b.right<d.left||b.bottom<d.top||d.bottom<b.top];
     });
     assert.deepEqual(count,["rgba(0, 0, 0, 0)",true,true]);
     const previous=await fit.getAttribute("aria-pressed"); await fit.tap();
     await page.waitForFunction(p=>document.querySelector('[data-a="cxfits"]')?.getAttribute("aria-pressed")!==p,previous);
    }
    const deck=page.getByRole("button",{name:"Choose analyzed decks, 1 selected",exact:true});
    await deck.tap();
    await page.getByRole("status").filter({hasText:"1 of 1 analyzed decks selected"}).waitFor();
    await page.getByRole("button",{name:"Close",exact:true}).tap();
    await page.getByRole("button",{name:"Fits my decks, 1 matching card",exact:true}).waitFor();
    if(process.env.EVERCRAFT_QA_SHOTS)await page.locator(".directory-tools").screenshot({path:process.env.EVERCRAFT_QA_SHOTS+"/fit-"+(wk?"webkit":"chromium")+"-"+width+".png"});
    console.log((wk?"iPhone WebKit":"Android Chromium")+" "+width+"px: match count is unboxed and distinct from deck selection; toggle and selector PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
