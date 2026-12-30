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
    const score=p.locator("#anrating");
    const opener=p.locator("#capin").getByRole("link",{name:"Synergy",exact:true});
    const trigger=p.locator("[data-a=analysis-deck-combos]");
    const sheet=p.locator(".analysis-deck-combo-sheet");
    const flags=sheet.locator(".analysis-detail-group").filter({hasText:"Potential interactions flagged by analysis"});
    const open=async()=>{
      await opener.tap();await trigger.waitFor();await trigger.tap();await sheet.waitFor();
      await sheet.getByText("Partial coverage. No match is not proof that the deck has no combos.",{exact:true}).waitFor();
      await sheet.getByText(/Reviewed setups in your deck/).waitFor();
    };
    const close=async()=>{await sheet.getByRole("button",{name:"Close",exact:true}).tap();await sheet.waitFor({state:"detached"});assert(await trigger.evaluate(el=>el===document.activeElement))};
    const analysis=async()=>{await p.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();await score.waitFor();assert.equal(await score.getAttribute("data-score"),String(prior.score))};
    await fixture(false);await p.reload();await score.waitFor();
    assert.equal(await p.locator("main.analysis-screen [data-a=analysis-deck-combos]").count(),0);
    await open();assert.equal(await flags.count(),0);await close();await analysis();
    await fixture(true);await p.reload();await score.waitFor();
    await open();
    await flags.getByText("Sol Ring + Ghoulcaller Gisa",{exact:true}).waitFor();
    await flags.getByText(/Synthetic flag used only to exercise the display/).waitFor();
    assert.equal(await flags.getByText("Two-card win",{exact:true}).count(),0,"potential flags aren't established wins");
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.EC_COMBO_SHOTS){
      await flags.scrollIntoViewIfNeeded();
      await p.screenshot({path:require("node:path").join(process.env.EC_COMBO_SHOTS,(wk?"webkit":"chromium")+"-"+width+".png")});
    }
    // Potential flags should preserve their exact read-only card inspection,
    // not be reduced to inert names. This is a required product contract.
    for(const name of ["Sol Ring","Ghoulcaller Gisa"]){
      const card=flags.getByRole("button",{name:"Open "+name,exact:true});
      await card.waitFor();await card.tap();
      const viewer=p.locator(".synergy-account-sheet");
      await viewer.waitFor();
      assert.equal(await viewer.locator(".card-panel-name").innerText(),name);
      assert.equal(await viewer.locator("[data-inc],[data-dec],[data-a=remove],[data-print]").count(),0,"flag inspection is read-only");
      await viewer.getByRole("button",{name:"Close",exact:true}).tap();await viewer.waitFor({state:"detached"});
      assert(await card.evaluate(el=>el===document.activeElement));
    }
    const query=sheet.getByRole("searchbox",{name:"Search deck combos"});
    await query.fill("not a real combo fixture");
    await sheet.getByText("No combos match your search.",{exact:true}).waitFor();
    assert.equal(await sheet.locator(".synergy-combo-results [data-combo-id]").count(),0);
    assert.equal(await flags.count(),1,"searching reviewed setups cannot change potential flags");
    await query.fill("");
    await sheet.getByText(/Reviewed setups in your deck/).waitFor();
    await close();await analysis();assert.deepEqual(await read(),prior);assert.deepEqual(errors,[]);
    console.log(wk?"webkit":"chromium",width,"optional combo details, exact card viewer, unchanged score/bracket and deck PASS");
   }finally{await c.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
