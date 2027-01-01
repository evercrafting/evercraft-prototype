const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {scryfallFixtureDrain}=require("../support/scryfall-fixture-drain.cjs");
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
  // Seed the isolated fixture library before its first document opens.
  // The default Gisa sample otherwise starts unrelated paced token requests
  // which can outlive a reload and overwrite the exact-art fixture cache.
  const now=Date.now(),cards={"ghoulcaller-gisa":1},cardDB={};
  const commanderToken={id:"fixture-zombie",n:"Zombie",tl:"Token Creature — Zombie",pt:"2/2",colors:["B"],ot:"",normal:new URL("fixture-token-zombie.svg",base).href};
  const cache={b:{"0dd894cb-1968-471c-af08-ea7ec5ce8428":[{id:commanderToken.id,n:commanderToken.n,tl:commanderToken.tl}]},i:{"fixture-zombie":commanderToken}};
  for(const f of fixtures){
   cards[f.slug]=1;
   cardDB[f.slug]={n:f.name,s:f.slug,oid:f.oid,tl:"Enchantment",mc:"{1}{B}",mv:2,ci:["B"],ot:f.oracle,legal:"legal"};
   cache.i[f.token.id]={...f.token,normal:new URL(f.token.id+".svg",base).href.replace("/fixture-","/fixture-token-")};
   cache.b[f.oid]=[{id:f.token.id,n:f.token.n,tl:f.token.tl}];
  }
  const gisa={id:"gisa",name:"Ghoulcaller Gisa: The Endless Horde",kind:"sample",
   cmd:["ghoulcaller-gisa"],cmdName:"Ghoulcaller Gisa",mc:"{B}",ci:["B"],cards,pr:{},
   cover:null,runs:[],plan:null,status:"complete",newAt:{},opened:now,created:now,edited:now,
   notes:[],tests:[],target:4,tag:"Zombie tokens and sacrifice",art:"img/ghoulcaller-gisa-art.webp",protect:[]};
  await useLocalLibrary(ctx,"Token identity QA",{decks:{gisa},cardDB});
  await ctx.addInitScript(cache=>localStorage.setItem("ec5tok",JSON.stringify(cache)),cache);
  const origin=new URL(base).origin;
  const image='<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" rx="24" fill="#435a66"/></svg>';
  await ctx.route(url=>url.origin===origin&&url.pathname.startsWith("/fixture-token-"),r=>r.fulfill({body:image,contentType:"image/svg+xml"}));
  const scryfall=scryfallFixtureDrain();
  await ctx.route(url=>url.origin!==origin,route=>{
   const req=route.request(),url=new URL(req.url());
   const publicScryfall=url.hostname==="api.scryfall.com";
   const headers={"access-control-allow-origin":publicScryfall?"*":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma","access-control-max-age":"0","cache-control":"no-store"};
   if(publicScryfall)return scryfall.fulfill(route,r=>req.method()==="OPTIONS"
    ?r.fulfill({status:204,headers})
    :r.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify({object:"list",data:[],has_more:false})}));
   if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
   return route.fulfill({status:404,headers,body:"{}"});
  });
  const page=await ctx.newPage();page.setDefaultTimeout(15000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await scryfall.attach(page);
  await page.goto(base+"?test=#/list/gisa");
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
  await scryfall.drain("Token identity final checks");
  assert.deepEqual(errors,[]);
  console.log((wk?"WebKit":"Chromium")+": Decklist Contract suffix and Spirit type normalization, real distinct rules, exact art, saved cards unchanged PASS");
 }finally{await browser.close();await host?.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
