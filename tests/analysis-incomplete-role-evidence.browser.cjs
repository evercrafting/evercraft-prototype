const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(engine==="webkit"?webkit.launch({executablePath:process.env.WEBKIT_BIN}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage"]}));
  try{
    const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:engine==="webkit"?390:320,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Composition evidence QA");
    if(engine==="webkit")await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
    await context.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(35000);
    await page.goto(server.base+"#/analysis/gisa");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    const panel=page.locator("#analysis-plan");
    await panel.locator(".analysis-metrics").first().waitFor();
    const full=await page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      const deck=state.decks.gisa;
      const run=deck.runs.filter(r=>r.manual).at(-1);
      return {draw:run.engine.roleCounts.draw,names:run.engine.roleCardNames.draw,score:run.score,bracket:run.bracket};
    });
    assert(full.draw>1&&full.names.length>1);
    async function replaceNames(empty){
      await page.evaluate(({empty,names})=>{
        const state=JSON.parse(localStorage.ec5);
        const run=state.decks.gisa.runs.filter(r=>r.manual).at(-1);
        const unavailable="Unavailable older card evidence fixture";
        run.engine.roleCardNames.draw=empty?[unavailable]:[...names.slice(0,1),unavailable];
        localStorage.ec5=JSON.stringify(state);
      },{empty,names:full.names});
      await page.reload({waitUntil:"domcontentloaded"});
      await panel.locator(".analysis-metrics").first().waitFor();
    }
    const saved=()=>page.evaluate(()=>{
      // Visiting Deck Overview legitimately records opened-at independently of evidence.
      const {opened,...deck}=JSON.parse(localStorage.ec5).decks.gisa;
      return deck;
    });
    const role=panel.getByRole("button",{name:/Card draw/});
    const sheet=page.getByRole("dialog",{name:"Card draw",exact:true});
    const complete=await saved();
    await role.tap();
    await sheet.waitFor();
    assert.equal(await sheet.getByText(/Saved card evidence is incomplete/).count(),0);
    await sheet.getByRole("button",{name:"Close breakdown"}).tap();
    assert.deepEqual(await saved(),complete);
    for(const empty of [false,true]){
      await replaceNames(empty);
      const before=await saved();
      const visibleScore=await page.locator("#analysis-score-title").innerText();
      const visibleBracket=await page.locator("#anbracket").innerText();
      await role.tap();
      await sheet.waitFor();
      assert.match(await sheet.innerText(),new RegExp(full.draw+" cards"));
      assert.equal(await sheet.locator(".analysis-card-gallery button").count(),empty?0:1);
      assert.match(await sheet.innerText(),/Saved card evidence is incomplete.*Reanalyze/i);
      assert.doesNotMatch(await sheet.innerText(),/No cards identified in this role/);
      assert.doesNotMatch(await sheet.innerText(),/Unavailable older card evidence fixture/);
      if(process.env.EVERCRAFT_ROLE_EVIDENCE_SHOTS)await sheet.screenshot({path:
        process.env.EVERCRAFT_ROLE_EVIDENCE_SHOTS+"/"+engine+"-"+(empty?"unavailable":"partial")+".png"});
      await sheet.getByRole("button",{name:"Close breakdown"}).tap();
      assert.deepEqual(await saved(),before);
      assert.equal(await page.locator("#analysis-score-title").innerText(),visibleScore);
      assert.equal(await page.locator("#anbracket").innerText(),visibleBracket);
      const view=page.locator("#analysis-roles");
      await view.locator(":scope > summary").tap();
      const resource=view.locator(".analysis-role-group").filter({hasText:"Resources"});
      await resource.locator(":scope > summary").tap();
      const draw=resource.locator("details.analysis-role").filter({hasText:/Card draw/i});
      await draw.locator(":scope > summary").tap();
      await draw.getByText(/Saved card evidence is incomplete/).waitFor();
      if(!empty)await draw.locator(".analysis-card-gallery button").first().waitFor();
      assert.equal(await draw.locator(".analysis-card-gallery button").count(),empty?0:1);
      await page.goto(server.base+"#/deck/gisa");
      await page.getByRole("button",{name:"View cards",exact:true}).tap();
      const roleSheet=page.getByRole("dialog",{name:"Card roles"});
      const overview=roleSheet.locator(".overview-role-evidence").filter({hasText:"Card flow"});
      await overview.locator(":scope > summary").tap();
      await overview.getByText(/Saved card evidence is incomplete/).waitFor();
      if(!empty)await overview.locator(".analysis-card-gallery button").first().waitFor();
      assert.equal(await overview.locator(".analysis-card-gallery button").count(),empty?0:1);
      assert.deepEqual(await saved(),before);
      await roleSheet.getByRole("button",{name:"Close",exact:true}).tap();
      await roleSheet.waitFor({state:"detached"});
      await page.goto(server.base+"#/analysis/gisa");
    }
    assert.deepEqual(errors,[]);
    console.log(engine+": existing Analysis → Card draw distinguishes partial and unavailable saved card identities while preserving totals and the exact deck");
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
