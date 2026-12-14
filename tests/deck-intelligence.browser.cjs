const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Deck intelligence QA");
  await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>{
   const u=new URL(r.request().url());
   if(u.hostname==="api.scryfall.com")return r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},
     json:{object:"error",status:404,details:"Not in the isolated QA fixture"}});
   return r.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(25000);
  const roles=page.locator(".viewer .card-panel-role");
  const stats=deck=>page.evaluate(id=>JSON.parse(localStorage.ec5).decks[id].runs.filter(run=>run.manual).at(-1),deck);
  const view=async(id,card)=>{
   await page.goto(host.base+"#/list/"+id);
   await page.locator('#decklist-results button[data-card="'+card+'"]').first().tap();
   await page.locator(".viewer").waitFor();
  };
  const close=async()=>{await page.keyboard.press("Escape");await page.locator(".viewer").waitFor({state:"detached"});};
  await view("gisa","ghoulcaller-gisa");
  assert.equal(await roles.isVisible(),false,"no strategic copy before analysis");
  await close();
  await page.goto(host.base+"#/analysis/gisa");
  await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
  await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();
  assert.equal(Number((await stats("gisa")).score.toFixed(1)),78.7);
  await page.evaluate(()=>{
    const state=JSON.parse(localStorage.ec5),d=state.decks.gisa;
    state.cardDB??={};
    const s="ayara-first-of-locthwain";
    state.cardDB[s]={s,n:"Ayara, First of Locthwain",tl:"Legendary Creature — Elf Noble",mc:"{B}{B}{B}",mv:3,
      ci:["B"],ot:"Whenever Ayara, First of Locthwain or another black creature you control enters, each opponent loses 1 life and you gain 1 life.\n{T}, Sacrifice another black creature: Draw a card.",
      kw:[],legal:"legal",layout:"normal",fin:["nonfoil"]};
    d.cards[s]=1;d.cards.swamp--;
    localStorage.setItem("ec5",JSON.stringify(state));
  });
  await page.reload();
  for(const [deck,card,op,score] of [["gisa","ghoulcaller-gisa",/every black Zombie Gisa makes/,null],["gandalf","gandalf-the-white",/end step to cast Sol Ring/,86.4],["kaalia","ancient-gold-dragon",/tapped and attacking/,79.1]]){
   await page.goto(host.base+"#/analysis/"+deck);
   await page.getByRole("button",{name:/^Analyze deck$|Analyze again|Reanalyze/i}).first().tap();
   await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();
   const run=await stats(deck);assert.ok(run.evidence?.inDeck?.items?.[card],"expected stored evidence for "+deck);
   assert.equal(run.evidence.inDeck.inputs,run.inputsKey);
   if(score!==null)assert.equal(Number(run.score.toFixed(1)),score);
   await view(deck,card);await roles.getByRole("heading",{name:"In This Deck"}).waitFor();
   assert.match(await roles.innerText(),op);
   await close();
  }
  await page.evaluate(()=>{
   const state=JSON.parse(localStorage.ec5);const d=state.decks.gisa;
   delete d.cards["ayara-first-of-locthwain"];d.cards.swamp++;
   localStorage.setItem("ec5",JSON.stringify(state));
  });
  await page.reload();
  await view("gisa","ghoulcaller-gisa");assert.equal(await roles.isVisible(),false,"Do not present stale saved conclusions");
  assert.ok((await stats("gisa")).evidence.inDeck.items["ghoulcaller-gisa"].with.includes("ayara-first-of-locthwain"),"Retain historical analysis");
  await close();
  await page.goto(host.base+"#/analysis/gisa");
  await page.getByRole("button",{name:/Analyze again|Reanalyze/i}).first().tap();
  await page.locator("#analysis-completion").getByText("Analysis ready").waitFor();
  const next=await stats("gisa");assert.notEqual(next.evidence.inDeck.inputs,"");
  await view("gisa","ghoulcaller-gisa");await roles.getByRole("heading",{name:"In This Deck"}).waitFor();
  assert.doesNotMatch(await roles.innerText(),/Ayara/);
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+": actual current deck intelligence, Gisa/Gandalf/Kaalia scored unchanged, stale hides, reanalysis changes supported interactions");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
