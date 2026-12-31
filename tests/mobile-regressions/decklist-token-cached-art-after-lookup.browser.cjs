const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
// Purely synthetic producer and artwork fixtures, shaped like the two
// observed Oracle/catalog discrepancies. Preserve genuine distinct tokens.
const fixtures=[
 {slug:"fixture-contract-source",name:"Fixture Contract maker",oid:"fixture-contract-source",oracle:"Create a colorless Aura enchantment token named Contract attached to target creature an opponent controls.",token:{id:"fixture-contract",n:"Contract",tl:"Token Enchantment — Aura",pt:"",colors:[],ot:"Enchant creature"}},
 {slug:"fixture-spirit-source",name:"Fixture Spirit maker",oid:"fixture-spirit-source",oracle:'Create a white and black Spirit enchantment creature token. It has "This token’s power and toughness are each equal to the number of experience counters you have."',token:{id:"fixture-spirit",n:"Spirit",tl:"Token Enchantment Creature — Spirit",pt:"*/*",colors:["W","B"],ot:"This creature's power and toughness are each equal to the number of experience counters you have."}},
 {slug:"fixture-distinct-source",name:"Fixture distinct Spirit maker",oid:"fixture-distinct-source",oracle:'Create a */* white and black Spirit enchantment creature token with "This creature\'s power and toughness are each equal to the number of cards in your hand."',token:{id:"fixture-distinct",n:"Spirit",tl:"Token Enchantment Creature — Spirit",pt:"*/*",colors:["W","B"],ot:"This creature's power and toughness are each equal to the number of cards in your hand."}}
];
(async()=>{
 const host=process.env.EVERCRAFT_TEST_URL?null:await serveHomeScreen(()=>process.cwd());
 const base=process.env.EVERCRAFT_TEST_URL||host.base;
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try {
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Token identity QA");
  const origin=new URL(base).origin;
  const image='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" rx="24" fill="#435a66"/></svg>';
  await ctx.route(url=>url.origin===origin&&url.pathname.startsWith("/fixture-token-"),r=>r.fulfill({body:image,contentType:"image/svg+xml"}));
  await ctx.route(url=>url.origin!==origin,route=>{
   const req=route.request(),url=new URL(req.url());
   const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma","cache-control":"no-store"};
   if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
   if(url.hostname==="api.scryfall.com")return route.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify({object:"list",data:[],has_more:false})});
   return route.fulfill({status:404,headers,body:"{}"});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(15000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
  // Track Scryfall lookups from the first navigation so a reload cannot land
  // while one is still in flight. WebKit reports that torn-down cross-origin
  // fetch as a page error ("... due to access control checks.").
  const scryfallPending=new Set();
  page.on("request",req=>{if(req.url().startsWith("https://api.scryfall.com/"))scryfallPending.add(req)});
  page.on("requestfinished",req=>scryfallPending.delete(req));
  page.on("requestfailed",req=>scryfallPending.delete(req));
  async function settleScryfall(){
   const start=Date.now();
   let quietSince=Date.now();
   while(Date.now()-start<10000){
    if(scryfallPending.size)quietSince=Date.now();
    else if(Date.now()-quietSince>=1200)return;
    await page.waitForTimeout(50);
   }
   throw new Error("Scryfall lookups did not settle before reload");
  }
  // Seed the fixture deck and exact token art at the start of the reloaded
  // document, before app.js reads ec5tok. A background lookup can still be
  // waiting on the Scryfall pacing timer after the quiet window, then Po()
  // writes the empty mock cache over a same-document reseed.
  await page.addInitScript(({fixtures,base,seedKey})=>{
   try{
    if(sessionStorage.getItem(seedKey)!=="1")return;
    const state=JSON.parse(localStorage.ec5),deck=state.decks.gisa;
    deck.cards={"ghoulcaller-gisa":1};deck.pr={};deck.runs=[];
    const commanderToken={id:"fixture-zombie",n:"Zombie",tl:"Token Creature — Zombie",pt:"2/2",colors:["B"],ot:"",normal:new URL("fixture-token-zombie.svg",base).href};
    const cache={b:{"0dd894cb-1968-471c-af08-ea7ec5ce8428":[{id:commanderToken.id,n:commanderToken.n,tl:commanderToken.tl}]},i:{"fixture-zombie":commanderToken}};
    for(const f of fixtures){
     deck.cards[f.slug]=1;
     state.cardDB[f.slug]={n:f.name,s:f.slug,oid:f.oid,tl:"Enchantment",mc:"{1}{B}",mv:2,ci:["B"],ot:f.oracle,legal:"legal"};
     cache.i[f.token.id]={...f.token,normal:new URL(f.token.id+".svg",base).href.replace("/fixture-","/fixture-token-")};
     cache.b[f.oid]=[{id:f.token.id,n:f.token.n,tl:f.token.tl}];
    }
    localStorage.ec5=JSON.stringify(state);
    localStorage.ec5tok=JSON.stringify(cache);
   }catch{}
  },{fixtures,base,seedKey:"ec-token-fixture-seed"});
  await page.addInitScript(()=>{const st=window.setTimeout;window.setTimeout=function(fn,d,...a){if(d>=400&&d<=600)d=1900;return st.call(this,fn,d,...a)}});
  await page.goto(base+"?test=#/list/gisa");
  await page.locator("#sec-Tokens").waitFor({state:"attached"});
  await page.evaluate(({fixtures,base})=>{
   const state=JSON.parse(localStorage.ec5),deck=state.decks.gisa;
   deck.cards={"ghoulcaller-gisa":1};deck.pr={};deck.runs=[];
   // Hydrate the unchanged commander too. An unrelated unresolved Zombie
   // artwork search may replace the entire token section during a scroll.
   const commanderToken={id:"fixture-zombie",n:"Zombie",tl:"Token Creature — Zombie",pt:"2/2",colors:["B"],ot:"",normal:new URL("fixture-token-zombie.svg",base).href};
   const cache={b:{"0dd894cb-1968-471c-af08-ea7ec5ce8428":[{id:commanderToken.id,n:commanderToken.n,tl:commanderToken.tl}]},i:{"fixture-zombie":commanderToken}};
   for(const f of fixtures){
    deck.cards[f.slug]=1;
    state.cardDB[f.slug]={n:f.name,s:f.slug,oid:f.oid,tl:"Enchantment",mc:"{1}{B}",mv:2,ci:["B"],ot:f.oracle,legal:"legal"};
    cache.i[f.token.id]={...f.token,normal:new URL(f.token.id+".svg",base).href.replace("/fixture-","/fixture-token-")};
    cache.b[f.oid]=[{id:f.token.id,n:f.token.n,tl:f.token.tl}];
   }
   localStorage.ec5=JSON.stringify(state);localStorage.ec5tok=JSON.stringify(cache);
  },{fixtures,base});
  // Let the first document finish its background token lookups before the
  // fixture reload. Those lookups can also rewrite ec5tok with the empty mock
  // response, so restore the fixture cache after they settle and reload at once.
  await settleScryfall();
  await page.evaluate(({fixtures,base})=>{
   const state=JSON.parse(localStorage.ec5),deck=state.decks.gisa;
   deck.cards={"ghoulcaller-gisa":1};deck.pr={};deck.runs=[];
   // Hydrate the unchanged commander too. An unrelated unresolved Zombie
   // artwork search may replace the entire token section during a scroll.
   const commanderToken={id:"fixture-zombie",n:"Zombie",tl:"Token Creature — Zombie",pt:"2/2",colors:["B"],ot:"",normal:new URL("fixture-token-zombie.svg",base).href};
   const cache={b:{"0dd894cb-1968-471c-af08-ea7ec5ce8428":[{id:commanderToken.id,n:commanderToken.n,tl:commanderToken.tl}]},i:{"fixture-zombie":commanderToken}};
   for(const f of fixtures){
    deck.cards[f.slug]=1;
    state.cardDB[f.slug]={n:f.name,s:f.slug,oid:f.oid,tl:"Enchantment",mc:"{1}{B}",mv:2,ci:["B"],ot:f.oracle,legal:"legal"};
    cache.i[f.token.id]={...f.token,normal:new URL(f.token.id+".svg",base).href.replace("/fixture-","/fixture-token-")};
    cache.b[f.oid]=[{id:f.token.id,n:f.token.n,tl:f.token.tl}];
   }
   localStorage.ec5=JSON.stringify(state);localStorage.ec5tok=JSON.stringify(cache);
  },{fixtures,base});
  await page.evaluate(()=>sessionStorage.setItem("ec-token-fixture-seed","1"));
  // Let a lookup that was only waiting on the pacing timer finish and persist.
  await page.waitForTimeout(2500);
  await page.reload();
  const tokens=page.locator("#sec-Tokens");await tokens.waitFor({state:"attached"});
  const contracts=tokens.locator(".tk[data-token-name^=Contract]"),spirits=tokens.locator('.tk[data-token-name="Spirit"]');
  await contracts.first().waitFor({state:"attached"});
  assert.equal(await contracts.count(),1,"attachment phrase never creates a phantom Contract token");
  assert.equal(await contracts.first().getAttribute("data-token-name"),"Contract");
  assert.equal(await spirits.count(),2,"type-order aliases collapse; a genuinely different ability is retained");
  assert.equal(await tokens.locator('.tk[data-token-name^=Contract] .tk-ph,.tk[data-token-name="Spirit"] .tk-ph').count(),0,"exact cached art must win over text placeholders");
  // Requery the actual section on each attempt rather than holding a stale
  // handle if a normal background refresh replaces it. Require all three
  // current, connected exact artwork nodes to decode before reading sources.
  await page.evaluate(()=>document.querySelector("#sec-Tokens").scrollIntoView({block:"start",behavior:"instant"}));
  const result=await page.waitForFunction(async()=>{
   const section=document.querySelector("#sec-Tokens");
   const images=[...section?.querySelectorAll('.tk[data-token-name^=Contract] img,.tk[data-token-name="Spirit"] img')||[]];
   if(images.length!==3)return false;
   await Promise.all(images.map(img=>img.decode().catch(()=>{})));
   if(section!==document.querySelector("#sec-Tokens")||images.some(img=>!img.isConnected||!img.complete||!img.naturalWidth))return false;
   return images.map(img=>img.getAttribute("src"));
  });
  const art=await result.jsonValue();
  assert.equal(await contracts.count(),1,"Contract remains unique after artwork decode");
  assert.equal(await spirits.count(),2,"distinct Spirit rules remain separate after artwork decode");
  assert.equal(await tokens.locator('.tk[data-token-name^=Contract] .tk-ph,.tk[data-token-name="Spirit"] .tk-ph').count(),0);
  assert.equal(new Set(art).size,3,"each genuine exact token keeps its original picture");
  assert(art.some(src=>src.endsWith("fixture-token-contract.svg")));
  assert(art.some(src=>src.endsWith("fixture-token-spirit.svg")));
  assert(art.some(src=>src.endsWith("fixture-token-distinct.svg")));
  const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
  assert.deepEqual(saved,{"ghoulcaller-gisa":1,"fixture-contract-source":1,"fixture-spirit-source":1,"fixture-distinct-source":1});
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+": Decklist exact cached token art survives a delayed Scryfall lookup PASS");
 }finally{await browser.close();await host?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
