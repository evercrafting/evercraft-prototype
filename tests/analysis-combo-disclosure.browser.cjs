const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,1440]){
   const c=await browser.newContext({...(width>1000?{hasTouch:true}:devices[wk?"iPhone 13":"Pixel 7"]),viewport:{width,height:800},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(c,"Combo UI fixture");
    // Keep provider fallback local. WPE treats the deliberately intercepted cross-origin
    // provider request as an access-control exception before the fixture can answer it.
    await c.addInitScript(()=>{
      const realFetch=window.fetch.bind(window);
      window.fetch=(resource,options)=>{
        const url=new URL(resource?.url||resource,location.href);
        if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/named"){
          return Promise.resolve(new Response(JSON.stringify({object:"error",details:"Not found in local test fixture"}),{
            status:404,headers:{"Content-Type":"application/json"}}));
        }
        return realFetch(resource,options);
      };
    });
    await c.route(u=>u.origin!==new URL(host.base).origin,route=>route.abort());
    const p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto(host.base+"#/analysis/gisa");
    await p.getByRole("button",{name:"Analyze deck",exact:true}).tap();
    await p.getByText("Analysis ready",{exact:true}).first().waitFor({timeout:60000});
    const read=()=>p.evaluate(()=>{
      const deck=JSON.parse(localStorage.ec5).decks.gisa,r=deck.runs.findLast(x=>x.manual);
      return {score:r.score,bracket:r.bracket,cards:deck.cards};
    });
    const prior=await read();
    const fixture=active=>p.evaluate(active=>{
      const state=JSON.parse(localStorage.ec5),run=state.decks.gisa.runs.findLast(x=>x.manual);
      run.engine.comboFlags=active?[{cards:["Sol Ring","Ghoulcaller Gisa"],detail:"Synthetic flag used only to exercise the display."}]:[];
      run.engine.comboCheckComplete=false;
      localStorage.ec5=JSON.stringify(state);
    },active);
    const score=p.locator("#anrating"),section=p.locator("#combos"),flags=section.locator(".analysis-combo-flag-details");
    await fixture(false);await p.reload();
    await section.getByText("No known combos detected",{exact:true}).waitFor();
    assert.equal(await flags.count(),0);
    assert.equal(await score.getAttribute("data-score"),String(prior.score));
    await fixture(true);await p.reload();
    await section.getByText("1 potential combo flagged",{exact:true}).waitFor();
    await section.getByText(/Coverage is partial/).waitFor();
    const control=flags.locator("summary"),reviewed=section.getByText("Reviewed combo setups",{exact:true});
    assert.equal(await flags.evaluate(e=>e.open),false);assert.equal(await reviewed.count(),1);
    assert.equal(await flags.locator(".combo-flag").isVisible(),false);
    await control.focus();await p.keyboard.press("Enter");
    await flags.getByText("Potential two-card interaction",{exact:true}).waitFor();
    assert(!await flags.getByText("Two-card win",{exact:true}).count());
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.EC_COMBO_SHOTS){
      await control.evaluate(e=>e.scrollIntoView({block:"center"}));
      await p.screenshot({path:require("node:path").join(process.env.EC_COMBO_SHOTS,(wk?"webkit":"chromium")+"-"+width+".png")});
    }
    for(const name of ["Sol Ring","Ghoulcaller Gisa"])assert(await flags.getByRole("button",{name:"Open "+name,exact:true}).isVisible());
    await flags.getByRole("button",{name:"Open Sol Ring",exact:true}).tap();
    const viewer=p.locator(".viewer");await viewer.waitFor();
    await viewer.getByRole("button",{name:"Close and return",exact:true}).tap();await viewer.waitFor({state:"detached"});
    assert(await flags.evaluate(e=>e.open));await control.tap();assert.equal(await flags.evaluate(e=>e.open),false);
    await reviewed.tap();await section.getByText("No reviewed setups matched this deck.",{exact:true}).waitFor();
    assert.equal(await score.getAttribute("data-score"),String(prior.score));
    assert.deepEqual(await read(),prior);assert.deepEqual(errors,[]);
    console.log(wk?"webkit":"chromium",width,"optional combo details, exact card viewer, unchanged score/bracket and deck PASS");
   }finally{await c.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
