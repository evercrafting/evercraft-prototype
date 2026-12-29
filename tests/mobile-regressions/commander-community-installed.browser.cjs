// Ordinary mounted Commander route, with isolated public catalog and the
// actual #787 transport connected to a synthetic capability. No real account,
// provider or publication is accessed. This does not establish live admission.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
const row=(n,name,color)=>({name,id:id(n+100),oracle_id:id(n),type_line:"Legendary Creature — Human",oracle_text:"Partner\nWhenever you attack, draw a card.",color_identity:[color],cmc:3,mana_cost:"{3}",legalities:{commander:"legal"},set:"qa",collector_number:String(n),released_at:"2024-01-01",finishes:["nonfoil"],prices:{usd:"0.25"},lang:"en",rarity:"rare",games:["paper"],layout:"normal",power:"2",toughness:"2"});
const cards=[row(1,"Fixture White","W"),row(2,"Fixture Black","B")];
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
 let browser;
 try{
 browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const fixture=await commanderBrowserFixture();
 for(const width of [320,390,430]){
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(context,"Community synthetic fixture");const origin=new URL(server.base).origin,queries=[],errors=[];
   await context.route("**/*",route=>{
    const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
    const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"};
    if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
    const payload=fixture.routes.get(u.href);if(payload)return route.fulfill({body:payload,contentType:u.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
    if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/search"){queries.push(u.searchParams.get("q"));return route.fulfill({headers,json:{data:cards,has_more:false}});}
    if(u.hostname==="api.scryfall.com"&&u.pathname.startsWith("/cards/")){const card=cards.find(c=>u.pathname==="/cards/"+c.id);if(card)return route.fulfill({headers,json:card});}
    return route.fulfill({headers,status:404,json:{}});
   });
   const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
   await page.goto(server.base+"#/cards/commanders?view=catalog",{waitUntil:"domcontentloaded"});
   await page.waitForFunction(()=>document.querySelector("#cres")?.getAttribute("aria-busy")==="false"&&document.querySelector("[data-commander-community-slot]")?.communitySelection);
   await page.evaluate(async()=>{
    const {createCommunityDeckClient}=await import("/installed-social/community-decks-client.mjs"),{connectInstalledCommanderCommunity}=await import("/commander-intelligence/community-installed-host.mjs");
    const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
    const card=(n,quantity=1)=>({oracleId:id(n),printingId:id(n+100),quantity,finish:"nonfoil"});
    const deck=(n,title,identity,commanders,cards)=>({id:id(n),revision:1,format:"commander",title,description:"",creator:{id:id(90),name:"Synthetic QA"},colorIdentity:identity,commanders,cards,analysis:{policyVersion:"qa",bracket:3,strategyIds:["tokens"]},publishedAt:"2026-12-01T00:00:00Z",updatedAt:"2026-12-01T00:00:00Z"});
    const a=deck(11,"Build Alpha",["W","B"],[card(1),card(2)],[card(30,98)]),
      b=deck(12,"Build Bravo",["W","B"],[card(2),card(1)],[card(30,97),card(31)]),
      c=deck(13,"Build Extra",["W","U","B"],[card(1),card(3)],[card(40,98)]);
    let generation="fixture",scope={state:"guest",generation:1,subject:null};
    const currentContext=()=>scope,calls=[];
    const client=createCommunityDeckClient({enabled:true,brokerURL:"https://qa-broker.invalid",appOrigin:"https://qa-pages.invalid",currentContext,transport:async(url,opt)=>{
      const request=JSON.parse(opt.body);calls.push(request);return new Response(JSON.stringify({data:request.action==="communityDecks.feed"?{items:[a,b,c],next:null}:[a,b,c].find(d=>d.id===request.publicationId)}),{status:200});
    }});
    const host=connectInstalledCommanderCommunity({enabled:true,window,client,admission:()=>generation?{status:"admitted",generation}:null,currentContext,
      cardName:(_,oid)=>"Fixture "+oid.slice(-3),strategyLabel:()=> "Tokens",renderArtwork:(node,prints)=>{node.dataset.prints=prints.map(p=>p.printingId).join(":")}});
    window.communityFixture={host,calls,original:document.querySelector("[data-commander-community-slot]"),withdraw:()=>{generation=null;host.invalidate();}};
   });
   const dial=page.locator(".commander-mana-dial"),shelf=page.locator("[data-commander-community-slot]");
   await shelf.getByRole("button",{name:"Explore builds"}).first().waitFor();
   await dial.getByRole("button",{name:"White",exact:true}).tap();await dial.getByRole("button",{name:"Black",exact:true}).tap();await dial.getByRole("button",{name:"Exact identity",exact:true}).tap();
   await page.waitForFunction(()=>document.querySelector("[data-commander-community-slot]")?.querySelectorAll('[data-community-action^="commander:"]').length===1);
   await page.locator("#cq").fill("draw a card");
   await page.waitForFunction(()=>window.communityFixture.calls.some(p=>p.action==="communityDecks.feed"&&p.colors?.join("")==="WB"));
   await shelf.getByRole("button",{name:"Explore builds"}).waitFor();
   assert(queries.some(q=>q.includes('o:"draw a card"')&&!q.includes("id=wb")&&!q.includes("id>=wb")));
   await shelf.getByRole("button",{name:"Explore builds"}).tap();
   await shelf.getByText("Build Alpha",{exact:true}).waitFor();
   assert.equal(await shelf.getByText("Build Extra",{exact:true}).count(),0);
   const choice=shelf.getByRole("button",{name:"Compare this build"});
   await choice.first().tap();await choice.first().tap();await shelf.getByRole("button",{name:"Compare selected builds"}).tap();
   await shelf.getByRole("heading",{name:"Compare builds"}).waitFor();
   await page.evaluate(()=>document.querySelector("#cres").dispatchEvent(new Event("commander-preferences-change")));
   assert.equal(await page.evaluate(()=>window.communityFixture.original===document.querySelector("[data-commander-community-slot]")),true);
   await shelf.getByRole("heading",{name:"Compare builds"}).waitFor();
   await page.evaluate(()=>window.communityFixture.withdraw());
   assert.equal(await shelf.getByText("Build Alpha",{exact:true}).count(),0);
   await page.goto(server.base+"#/cards");await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
   assert.equal(await shelf.count(),0);assert.deepEqual(errors,[]);
   console.log((wk?"webkit":"chromium")+" "+width+" ordinary Commander stable community route PASS");
  }finally{await context.close();}
 }
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
