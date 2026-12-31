// Real analyzed deck, responsive score hero and unchanged existing detail actions.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
  try{
   await useLocalLibrary(ctx,"Analysis score hero QA");
   const fixture=await commanderBrowserFixture();
   await ctx.route("**/*",route=>{
    const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
    if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
    if(url.origin===new URL(host.base).origin)return route.continue();
    return route.fulfill({status:404,contentType:"application/json",body:"{}",headers:{"access-control-allow-origin":"*"}});
   });
   const page=await ctx.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));page.setDefaultTimeout(20000);
   await page.goto(host.base+"#/analysis/gisa",{waitUntil:"domcontentloaded"});
   await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
   const main=page.locator("main.analysis-compact"),hero=main.locator(".analysis-summary");
   await main.waitFor({timeout:60000});await page.evaluate(()=>document.fonts.ready);
   const run=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.filter(r=>r.manual).at(-1));
   assert.equal(await main.locator("#anrating").getAttribute("data-score"),String(run.score));
   assert.equal(await hero.locator("[data-a=scoreinfo]").count(),0,"no redundant hero action");
   assert.equal(await hero.locator(".analysis-compact-meta").count(),1,"v5 date line stays under the ring");
   assert.match(await hero.locator(".analysis-compact-meta").innerText(),new RegExp("^"+run.count+" cards · .+"));
   assert.equal(await hero.locator(".analysis-coverage").count(),run.incomplete?1:0);
   const method=main.getByRole("button",{name:"How it’s scored",exact:true});
   assert.equal(await method.count(),1);
   assert.equal(await main.locator("[aria-label='More analysis'] [data-a=scoreinfo]").count(),1);
   assert.equal(await main.locator("[data-analysis-playtest]").count(),1);
   assert.equal(await main.locator("[data-a=analysis-history-open]").count(),1);
   for(const [width,height] of [[320,844],[375,844],[390,844],[430,932],[440,932],[844,390],[1024,900]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const g=await hero.evaluate(el=>{
     const r=s=>el.querySelector(s).getBoundingClientRect().toJSON();
     const p=el.querySelector(".analysis-compact-pill"),c=getComputedStyle(p),before=getComputedStyle(p,"::before");
     return {outer:el.getBoundingClientRect().toJSON(),head:r(".analysis-summary-head"),ring:r(".analysis-dial"),pill:r(".analysis-compact-pill"),
      score:r(".analysis-dial-number b"),bg:c.backgroundColor,shadow:c.boxShadow,border:c.borderTopWidth,radius:c.borderRadius,pseudo:before.content,
      overflowing:p.scrollWidth>p.clientWidth+1};
    });
    const min=Math.min(232,Math.max(156,width*.46));
    assert(g.ring.width>=min-1&&Math.abs(g.ring.width-g.ring.height)<=1,`larger circular ring at ${width}×${height}: ${JSON.stringify(g)}`);
    assert(g.ring.top-g.head.bottom>=12&&g.pill.top-g.ring.bottom>=12,"score header, flame and bracket have breathing room");
    assert(g.pill.left>=g.outer.left-1&&g.pill.right<=g.outer.right+1&&g.pill.height>=43.5&&!g.overflowing,"contained 44px strategy/bracket target");
    assert.equal(g.pseudo,"none","one painted control, not an inset second face");
    assert.equal(g.radius,"999px","strategy/bracket control is a fully rounded pill");
    assert.equal(await hero.locator(".analysis-compact-pill .analysis-pill-bracket > svg").count(),1,"chevron stays with the bracket when the control wraps");
    assert.equal(await hero.locator(".analysis-compact-pill svg").count(),1,"one chevron on the strategy/bracket control");
    assert.equal(g.shadow,"none");assert.equal(g.border,"0px");assert.notEqual(g.bg,"rgba(0, 0, 0, 0)");
   }
   await page.setViewportSize({width:390,height:844});
   await hero.getByRole("button",{name:"Assessed bracket details",exact:true}).tap();
   const bracket=page.getByRole("dialog",{name:"Bracket details",exact:true});await bracket.waitFor();
   await bracket.getByRole("button",{name:/^Close/}).tap();await bracket.waitFor({state:"detached"});

   const roles=main.locator(".analysis-compact-role");
   assert.equal(await roles.count(),10,"all ten roles stay inline under the mana curve");
   assert.deepEqual(await roles.locator("span").allTextContents(),["Ramp","Card draw","Targeted interaction","Board wipes","Disruption & Stax","Protection","Token makers","Recovery & resilience","Other strategy support","Ways to finish"]);
   assert.equal(await main.getByRole("button",{name:"All roles",exact:true}).count(),0,"the All roles sheet is removed");
   assert.equal(await main.locator(".analysis-compact-role-grid").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),2,"roles use two columns");

   const role=roles.filter({hasText:"Ways to finish"});
   await role.scrollIntoViewIfNeeded();
   await role.tap();
   const roleSheet=page.getByRole("dialog",{name:"Ways to finish",exact:true});
   await roleSheet.waitFor();
   assert.match(await roleSheet.locator(".composition-explainer").innerText(),/\d+ (?:example )?cards?/);
   const roleCards=roleSheet.locator(".analysis-card-gallery button[data-card]");
   await roleCards.first().waitFor();
   assert((await roleCards.count())>0,"role sheet shows the deck cards for that role");
   if(await roleCards.count()){
    const cardName=await roleCards.first().getAttribute("aria-label");
    await roleCards.first().tap();
    await page.locator(".viewer").waitFor();
    await page.keyboard.press("Escape");
    await roleSheet.waitFor();
    assert.equal(await roleSheet.locator("h3").innerText(),"Ways to finish","closing the card viewer returns to the role cards");
    assert.equal(await roleCards.first().getAttribute("aria-label"),cardName);
   }else{
    assert.match(await roleSheet.innerText(),/No (cards|examples)|incomplete|unavailable/i);
   }
   await roleSheet.getByRole("button",{name:"Close breakdown"}).tap();
   await roleSheet.waitFor({state:"detached"});

   const rows=main.locator("button.analysis-compact-score-row");
   assert.equal(await rows.count(),6,"each score breakdown row is tappable");
   assert.equal(await rows.locator(":scope > svg").count(),6,"each breakdown row has one chevron");

   assert.equal(await main.locator(".analysis-fix-first").count(),await main.locator(".analysis-compact-score-row.analysis-attention").count());
   if(await main.locator(".analysis-fix-first").count())assert.equal(await main.locator(".analysis-compact-score-row.analysis-attention .analysis-fix-first").innerText(),"Fix first");
   const details=run.engine.scoreEvidence.parts;
   for(const id of ["plan","mana"]){
    const part=details.find(row=>row.id===id);
    const label={plan:"Game plan",mana:"Mana"}[id];
    const row=rows.filter({hasText:label});
    await row.scrollIntoViewIfNeeded();
    await row.tap();
    const sheet=page.getByRole("dialog",{name:label,exact:true});
    await sheet.waitFor();
    const copy=await sheet.locator(".composition-explainer p").innerText();
    assert(copy.trim().length>0,"component sheet explains the score");
    if(part.detail)assert.equal(copy.trim(),part.detail.trim(),"explanation comes from the saved engine detail");
    const cards=await sheet.locator(".analysis-card-gallery button[data-card]").count();
    if(!cards)assert.match(await sheet.innerText(),/no saved card evidence/i);
    await sheet.getByRole("button",{name:"Close breakdown"}).tap();
    await sheet.waitFor({state:"detached"});
   }
   assert.equal(await main.locator("#anrating").getAttribute("data-score"),String(run.score));
   await method.tap();
   const info=page.getByRole("dialog",{name:"How it’s scored",exact:true});await info.waitFor();
   await info.getByRole("button",{name:/^Close/}).tap();await info.waitFor({state:"detached"});
   assert.match(page.url(),/#\/analysis\/gisa$/);
   assert.equal(await hero.locator("#anrating").getAttribute("data-score"),String(run.score));
   assert.deepEqual(errors,[]);
   console.log(engine+": score hero geometry at seven viewports, one bracket face, current score, history, Playtest and same-route methodology PASS");
  }finally{await ctx.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
