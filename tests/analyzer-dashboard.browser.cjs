const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
const baseline=process.env.EVERCRAFT_ANALYZER_BASELINE==="1";
const deckId=process.env.EVERCRAFT_ANALYZER_DECK||"gisa";
(async()=>{
 const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const host=await serveHomeScreen(()=>process.env.EVERCRAFT_SOURCE_ROOT||process.cwd());
 try{
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Dashboard QA");
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"globalPrivacyControl",{value:true}));
  const {execFile}=require("node:child_process");
  const remoteArt=new Map();
  await ctx.route(url=>url.origin!==new URL(host.base).origin,async route=>{
    const url=new URL(route.request().url());
    if(url.protocol==="https:"&&url.hostname==="cards.scryfall.io"&&
       /^\/(?:small|normal|large)\/(?:front|back)\/[a-f0-9]\/[a-f0-9]\/[a-f0-9-]+\.jpg$/.test(url.pathname)){
      const key=url.origin+url.pathname;
      if(!remoteArt.has(key)&&remoteArt.size<90)remoteArt.set(key,new Promise(resolve=>
        execFile("curl",["-fsS","--max-time","7","--max-filesize","800000",key],{encoding:"buffer",maxBuffer:850000},
          (error,body)=>resolve(error?null:body))));
      const bytes=await remoteArt.get(key);
      if(bytes?.length)return route.fulfill({body:bytes,contentType:"image/jpeg",headers:{"access-control-allow-origin":"*"}});
    }
    return route.abort();
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(45000);
  await page.goto(host.base+"#/analysis/"+deckId,{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
  await page.locator("#analysis-completion").getByText("Analysis ready").waitFor().catch(async error=>{
    console.error((await page.locator("body").innerText()).slice(0,700),errors,page.url());
    throw error;
  });
  const run=await page.evaluate(id=>JSON.parse(localStorage.ec5).decks[id].runs.filter(r=>r.manual).at(-1),deckId);
  assert.equal(Number(await page.locator("#anrating").innerText()),Number(run.score.toFixed(1)));
  assert.equal(Number(await page.locator("#anbracket").innerText()),run.bracket);
  assert.equal(await page.locator(".charred-score-track path").count(),7);
  assert.equal(await page.locator(".analysis-fire").count(),0);
  await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).waitFor();
  const invitation=page.getByRole("button",{name:"Dismiss feedback prompt"});
  if(await invitation.count())await invitation.click();
  if(process.env.EVERCRAFT_ANALYZER_SHOTS){
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:path.join(process.env.EVERCRAFT_ANALYZER_SHOTS,engine+"-"+width+"-"+(baseline?"baseline":"hero")+".png")});
  }
  console.log(JSON.stringify({score:run.score,bracket:run.bracket,scoreEvidence:run.engine.scoreEvidence,roleCounts:run.engine.roleCounts,roleCardNames:run.engine.roleCardNames,comboCoverage:run.engine.comboCheckComplete,comboFlags:run.engine.comboFlags,bracketReasons:run.engine.bracketReasons}));
  if(baseline||deckId!=="gisa")return;
  assert.match(await page.locator(".analysis-hero-plan").innerText(),/Deck strategy.*Aristocrats/is);
  assert(await page.locator(".analysis-summary .analysis-upgrades .ec-action--primary").isVisible());
  assert.equal(await page.locator(".analysis-component").count(),run.engine.scoreEvidence.parts.length);
  const parts=run.engine.scoreEvidence.parts;
  for(const [i,part] of parts.entries()){
   const panel=page.locator(".analysis-component").nth(i);
   assert.equal(await panel.locator("meter").getAttribute("value"),String(part.points));
   await panel.locator("summary").click();
   await panel.getByText(part.detail,{exact:true}).waitFor();
   await panel.locator("summary").click();
  }
  const synergy=page.locator("#analysis-synergies");
  await synergy.locator(".analysis-synergy-pair").first().scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll("#analysis-synergies img.cardimg"))
    .some(image=>image.complete&&image.naturalWidth>0)).catch(async error=>{
      console.error(await synergy.locator(".analysis-synergy-pair").first().evaluate(el=>el.innerHTML.slice(0,1600)),
        "remote asset responses",await Promise.all([...remoteArt].map(async ([url,bytes])=>[url,(await bytes)?.length||0])));
      throw error;
    });
  assert.match(await synergy.innerText(),/Conditional pairing/i);
  if(Object.hasOwn(run.list,"ayara-first-of-locthwain")){
   await synergy.getByText("Direct synergy",{exact:true}).waitFor();
   assert.match(await synergy.innerText(),/Each black Zombie Gisa creates/);
  }
  const proof=page.locator(".analysis-component").filter({hasText:"Card flow"});
  await proof.locator("summary").click();
  const draw=proof.locator("button[data-card]").first();
  await draw.locator("img").waitFor();
  const browse=proof.locator(".analysis-artwork-group").first();
  await browse.getByRole("button",{name:"List view"}).click();
  assert.equal(await browse.getByRole("button",{name:"List view"}).getAttribute("aria-pressed"),"true");
  assert(await browse.locator(".directory-list").count());
  await browse.getByRole("button",{name:"Grid view"}).click();
  await draw.scrollIntoViewIfNeeded();
  const priorWindowScroll=await page.evaluate(()=>window.scrollY);
  await draw.click();await page.locator(".viewer").waitFor();
  await page.keyboard.press("Escape");await page.locator(".viewer").waitFor({state:"hidden"});
  await page.waitForFunction(scroll=>Math.abs(window.scrollY-scroll)<=1,priorWindowScroll);
  const metrics=page.locator(".analysis-metrics");
  for(const [label,key] of [["Ramp","ramp"],["Card draw","draw"],["Targeted interaction","removal"],["Board wipes","wipe"]]){
   const tile=metrics.locator(".analysis-metric").filter({has:page.getByText(label,{exact:true})});
   assert.equal(Number(await tile.locator("b").innerText()),run.engine.roleCounts[key]);
   await tile.click();
   const sheet=page.getByRole("dialog",{name:label,exact:true});
   const buttons=sheet.locator("button[data-card]");
   await buttons.first().waitFor();
   for(const name of run.engine.roleCardNames[key])
     assert.equal(await buttons.getByText(name,{exact:true}).count(),1);
   await sheet.getByRole("button",{name:"Close breakdown"}).click();
  }
  await metrics.getByText("Card draw",{exact:true}).click();
  const drawSheet=page.getByRole("dialog",{name:"Card draw",exact:true});
  await drawSheet.getByText(/Identified repeatable draw/).waitFor();
  await drawSheet.getByText(/^Other card flow ·/).waitFor();
  assert.match(await drawSheet.getByText("Black Market Connections",{exact:true}).evaluate(label=>label.closest(".analysis-artwork-group").previousElementSibling.textContent),/^Identified repeatable draw ·/);
  await drawSheet.getByRole("button",{name:"Close breakdown"}).click();
  await page.locator(".analysis-curve > summary").click();
  assert.equal(await page.locator(".analysis-curve-bars div").count(),8);
  await page.getByRole("button",{name:/effective lands.*lands \+/i}).click();
  const landSheet=page.getByRole("dialog",{name:"Effective lands"});
  await landSheet.locator("button[data-card]").first().waitFor();
  await landSheet.getByRole("button",{name:"Close breakdown"}).click();
  assert.match(await page.locator("#anlands").innerText(),/lands \+ \d+ MDFC/);
  assert.equal(await page.getByRole("navigation",{name:"Analysis sections"}).count(),0);
  assert.equal(await page.locator("#analyzer-beta").count(),0);
  const sections=await page.locator(".analysis-screen > section > h2").allTextContents();
  const ordered=["Deck Insights","Deck Performance","Deck Composition","Key Synergies","Bracket & Combo Checks","Analysis History"];
  assert.deepEqual(sections.filter(value=>ordered.includes(value)),ordered);
  await page.locator("#analysis-plan>h2").scrollIntoViewIfNeeded();
  assert(await page.locator("#analysis-plan>h2").evaluate(heading=>{
    const main=heading.closest("main"),bar=main.previousElementSibling;
    return !bar?.matches(".bar")||heading.getBoundingClientRect().top>=bar.getBoundingClientRect().bottom-1;
  }));
  await synergy.scrollIntoViewIfNeeded();
  assert(await synergy.locator(".analysis-card-gallery img").first().evaluate(el=>el.getBoundingClientRect().width>=43));
  await page.getByRole("button",{name:/Assessed bracket/}).click();
  await page.getByText("Why this bracket?",{exact:true}).click();
  assert.match(await page.locator("#bracket").innerText(),/separate assessment/);
  assert.match(await page.locator("#combos").innerText(),/Coverage is partial/);
  assert.match(await page.locator("#combos").innerText(),/not proof/);
  const gameChangers=page.locator("#bracket [data-ctx='analysis-game-changers']");
  assert.equal(await gameChangers.count(),2,"real Gisa fixture contains two Game Changers");
  assert.match(await page.locator("#bracket").innerText(),/2 Game Changers/);
  await page.getByRole("button",{name:"How it’s scored",exact:true}).click();
  await page.locator(".score-proof-sheet").getByText("Component evidence").click();
  await page.locator(".score-proof-sheet .score-proof-list").first().waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:"Give analysis feedback",exact:true}).click();
  await page.locator(".analysis-feedback-sheet").getByText(/deck name and card list are not included/).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".analysis-screen").evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  if(process.env.EVERCRAFT_ANALYZER_SHOTS){
   await page.locator("#analysis-scores").scrollIntoViewIfNeeded();
   await page.screenshot({path:path.join(process.env.EVERCRAFT_ANALYZER_SHOTS,engine+"-"+width+"-breakdown.png")});
   await page.locator("#analysis-plan>h2").scrollIntoViewIfNeeded();
   await page.screenshot({path:path.join(process.env.EVERCRAFT_ANALYZER_SHOTS,engine+"-"+width+"-snapshot.png")});
  }
  // Create a same-model synthetic prior result solely to exercise the history
  // renderer. The current result above is always the real analyzed fixture.
  await page.evaluate(id=>{
    const state=JSON.parse(localStorage.ec5),deck=state.decks[id];
    const current=deck.runs.findLast(item=>item.manual);
    deck.runs.splice(deck.runs.indexOf(current),0,{...current,at:current.at-3600000,score:current.score-1});
    localStorage.ec5=JSON.stringify(state);
  },deckId);
  await page.reload();
  await page.locator("#anrating").waitFor();
  await page.getByText("+1.0 points vs. prior analysis",{exact:true}).waitFor();
  assert.equal(Number(await page.locator("#anrating").innerText()),Number(run.score.toFixed(1)));
  await page.evaluate(id=>{
    const state=JSON.parse(localStorage.ec5),deck=state.decks[id];
    delete deck.runs.findLast(item=>item.manual).engine.roleCardNames;
    localStorage.ec5=JSON.stringify(state);
  },deckId);
  await page.reload();
  const legacyTile=page.locator(".analysis-metric").filter({has:page.getByText("Card draw",{exact:true})});
  assert.equal(Number(await legacyTile.locator("b").innerText()),run.engine.roleCounts.draw);
  await legacyTile.click();
  await page.getByRole("dialog",{name:"Card draw",exact:true}).getByText(/earlier run saved the count/).waitFor();
  assert.deepEqual(errors,[]);
  console.log(engine,width,"score/bracket exact, ring preserved, six disclosures, cards/overlay, snapshot, separate bracket, partial combo, feedback privacy, same score after reload");
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
