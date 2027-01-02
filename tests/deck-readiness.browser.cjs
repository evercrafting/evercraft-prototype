const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("./support/commander-policy-browser.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||(wk?320:390));
const commander="gandalf-the-white";
const deck=(id,plains,extra={})=>({id,name:"Readiness fixture "+id,kind:"test",cmd:[commander],cards:{[commander]:1,plains,...extra},pr:{},runs:[],notes:[],created:1,edited:1});
(async()=>{
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const host=await serveHomeScreen(()=>process.cwd());
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Readiness QA",{decks:{under:deck("under",98),over:deck("over",105),singleton:deck("singleton",97,{"sol-ring":2})}});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"globalPrivacyControl",{value:true}));
  const policyFixture=await commanderBrowserFixture();
  let hold=false,held;
  await ctx.route("**/*",route=>{
   const url=new URL(route.request().url());
   const policyResponse=policyFixture.routes.get(url.href);
   if(policyResponse)return route.fulfill({body:policyResponse,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
   if(url.origin!==new URL(host.base).origin)return route.abort();
   if(hold&&url.pathname.endsWith("/evercraft-ranks.bin")){held=route;return}
   return route.continue();
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.setDefaultTimeout(55000);
  const ready=page.locator(".deck-readiness");
  const go=(area,id="gisa")=>page.goto(host.base+"#/"+area+"/"+id,{waitUntil:"domcontentloaded"});
  const state=expected=>page.locator('.deck-readiness[data-state="'+expected+'"]').waitFor();
  const assertHeader=async(area,id)=>{
   const header=page.locator("main.screen").locator("xpath=preceding-sibling::header[1]");
   assert((await header.innerText()).includes(area==="analysis"?"Analysis":"Upgrades"));
   assert((await header.innerText()).includes("Readiness fixture "+id));
   // Runtime policy readiness can refresh the shared header during boot.
   // Wait for the same unfiltered final chrome instead of sampling mid-render.
   await page.waitForFunction(()=>{const el=document.querySelector("header:has(+main.screen)");
     return !!el&&[el,...el.querySelectorAll("button,a,.bar-title")].every(node=>getComputedStyle(node).filter==="none");
   },null,{timeout:5000}).catch(async error=>{
     const filters=await header.evaluate(el=>[el,...el.querySelectorAll("button,a,.bar-title")].map(node=>[node.className,getComputedStyle(node).filter]).filter(([,filter])=>filter!=="none"));
     throw Error("Shared header remains filtered: "+JSON.stringify(filters),{cause:error});
   });
   assert.equal(await page.locator("#dock").count(),1);
  };
  for(const area of ["analysis","upgrades"]){
   await go(area,"under");await state("invalid");await assertHeader(area,"under");
   if(area==="analysis"){
    assert.equal(await ready.locator("h1").innerText(),"Analysis unlocks at 100 cards");
    assert.equal(await ready.locator(".deck-locked-count > span").first().innerText(),"1 card to go");
   }else{
    assert.match(await ready.innerText(),/99\s*\/ 100 cards/);
    assert.match(await ready.innerText(),/1 card short/);
    assert.match(await ready.innerText(),/Add 1 card/);
   }
   const add=ready.getByRole("link",{name:"Complete Deck"});
   assert.equal(await add.getAttribute("href"),"#/list/under");
   await add.click();await page.waitForURL("**/#/list/under");
   await go(area,"over");await state("invalid");
   const dimensions=await ready.locator(".deck-readiness-panel").evaluate(el=>({
    width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,
    bodyOverflow:document.documentElement.scrollWidth>innerWidth
   }));
   assert(!dimensions.bodyOverflow);assert(dimensions.width<width);
   if(area==="analysis"){
    assert.equal(await ready.locator(".deck-locked-count > span").first().innerText(),"6 cards over — remove 6");
    assert.equal(await ready.locator(".deck-readiness-lands,.analysis-live-snapshot,dl").count(),0);
   }else{
    assert.match(await ready.innerText(),/106\s*\/ 100 cards/);
    assert.match(await ready.innerText(),/6 cards over/);
    assert.match(await ready.innerText(),/Remove 6 cards/);
    assert.equal(await ready.locator(".deck-readiness-lands dd").first().innerText(),"105");
    assert.equal(await ready.locator(".deck-readiness-lands dd").count(),1);
   }
   const edit=ready.getByRole("link",{name:"Edit Decklist"});
   assert.equal(await edit.getAttribute("href"),"#/list/over");
   assert.equal(await edit.innerText(),"Edit Decklist");
   assert.equal(await ready.getByRole("button",{name:"Analyze deck",exact:true}).count(),0);
   assert(Number(await edit.evaluate(el=>el.getBoundingClientRect().height))>=44);
   if(area==="analysis"){
    assert.equal(await ready.locator("details").count(),0);
    assert.equal(await ready.locator("a,button").count(),1);
   }else{
    await ready.getByText("Commander rules & details",{exact:true}).click();
    await ready.getByText(/exactly 100 cards, including the commander/).waitFor();
   }
   assert.equal(await page.locator(".evercraft-page-notices").count(),0);
   if(process.env.EVERCRAFT_READINESS_SHOTS)await page.screenshot({path:process.env.EVERCRAFT_READINESS_SHOTS+"/"+(wk?"webkit":"chromium")+"-"+area+".png",fullPage:true});
   await go(area,"singleton");await state("invalid");
   await ready.getByText(/Sol Ring has 2 copies/).waitFor();
   assert.equal(await ready.getByRole("link",{name:"Edit Decklist"}).getAttribute("href"),"#/list/singleton");
  }
  await go("upgrades");await state("ready");
  // Existing sample decks have a legacy numeric target. Confirm a stable
  // target in the isolated saved library rather than implicitly migrating it.
  await page.evaluate(versionId=>{
   const saved=JSON.parse(localStorage.ec5);
   saved.decks.gisa.commanderBracketTarget={versionId,bracketId:"high-power"};
   localStorage.ec5=JSON.stringify(saved);
  },policyFixture.versionId);
  await page.reload({waitUntil:"domcontentloaded"});await state("ready");
  await ready.getByText(/Including 2 MDFCs/).waitFor();
  assert.equal(await page.locator("#anrating, .up-swaps").count(),0);
  hold=true;
  await ready.getByRole("button",{name:"Analyze deck",exact:true}).click();
  await page.waitForURL("**/#/analysis/gisa");await state("running");
  await go("upgrades");await state("running");
  assert.equal(await page.locator("#anrating, .up-swaps, progress[aria-valuenow]").count(),0);
  for(let n=0;n<200&&!held;n++)await new Promise(r=>setTimeout(r,20));
  assert(held,"rank request held while both readiness screens reported real progress");
  hold=false;await held.abort();held=null;
  await state("failure");await ready.getByRole("alert").getByText(/couldn’t load/).waitFor();
  assert.equal(await page.locator(".toast").count(),0);
  await ready.getByRole("button",{name:"Retry analysis",exact:true}).click();
  await page.waitForURL("**/#/analysis/gisa");await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();
  assert.equal(await page.locator("#anrating").innerText(),"78.7");
  // The fixture exercises the actual protected-ref, seal, source and exact
  // shell boot contract in this isolated browser; the old ordinal is not
  // an invariant under the new policy. Score remains exactly unchanged.
  assert.equal(await page.locator(".charred-score-track path").count(),7);
  const readRun=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.runs.at(-1));
  const run=await readRun();assert.equal(run.manual,true);
  assert.equal(run.engine.commanderPolicy?.policy?.artifactSha256,policyFixture.registrySha256,"real installed boot consumes exact simulated publication bytes");
  const policyReport=run.engine.commanderPolicy;
  assert.equal(policyReport.brackets.length,5);
  const minimum=policyReport.brackets.find(row=>row.id===policyReport.minimumNotRuledOut);
  assert.equal(await page.locator("#anbracket").innerText(),String(minimum.ordinal));
  assert.equal((await page.locator(".analysis-bracket-tile .analysis-bracket-eyebrow").innerText()).replace(/\s+/g," ").trim().toUpperCase(), "BRACKET "+minimum.ordinal);
  assert.equal(run.bracket,minimum.ordinal);
  await go("upgrades");await page.getByRole("heading",{name:"Recommended upgrades",exact:true}).waitFor();
  await go("list");
  await page.locator("#g-sol-ring button.open").click();
  await page.locator(".viewer [data-a=card-quick-open]").click();
  await page.locator(".deck-card-actions").getByRole("button",{name:"Remove from deck",exact:true}).click();
  await page.locator(".viewer").waitFor({state:"hidden"});
  await go("upgrades");await state("invalid");
  assert.match(await ready.innerText(),/99\s*\/ 100 cards/);
  assert.equal(await page.locator("#anrating, .up-swaps").count(),0);
  assert.deepEqual(await readRun(),run);
  await page.evaluate(()=>{
   const s=JSON.parse(localStorage.ec5),d=s.decks.gisa;
   const basics=Object.keys(d.cards).find(k=>/^swamp/.test(k));
   if(!basics)throw Error("Expected Gisa’s basic Swamps");
   d.cards[basics]+=7;localStorage.ec5=JSON.stringify(s);
  });
  await page.reload({waitUntil:"domcontentloaded"});await state("invalid");
  await ready.getByText("Previous analysis preserved",{exact:true}).click();
  await ready.getByText(/historical.*aren’t current analysis/i).waitFor();
  // A same-route data refresh redraws the screen. Preserve the native open
  // disclosure, including its visible historical-data qualification.
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  await ready.locator("details.deck-readiness-history[open]").waitFor();
  await ready.getByText(/historical.*aren’t current analysis/i).waitFor();
  await ready.getByText("78.7",{exact:true}).waitFor();
  assert.equal(await page.locator("#anrating, .up-swaps").count(),0);
  assert.deepEqual(await readRun(),run);
  await page.evaluate(()=>{
   const s=JSON.parse(localStorage.ec5),d=s.decks.gisa;
   const swamp=Object.keys(d.cards).find(k=>/^swamp/.test(k));
   d.cards[swamp]-=5;
   const cut=Object.keys(d.cards).find(k=>k!==swamp&&!d.cmd.includes(k)&&d.cards[k]===1);
   delete d.cards[cut];localStorage.ec5=JSON.stringify(s);
  });
  await page.reload({waitUntil:"domcontentloaded"});await state("stale");
  await ready.getByText(/Your saved deck changed/).waitFor();
  assert(await ready.getByRole("button",{name:"Analyze again",exact:true}).isEnabled());
  assert.equal(await page.locator("#anrating, .up-swaps").count(),0);
  await go("analysis");await state("stale");
  assert.deepEqual(await readRun(),run);
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+" "+width+" shared readiness: incomplete, over, singleton, valid, busy, failure/retry, exact score, available upgrades draft and persisted historical/stale state PASS");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
