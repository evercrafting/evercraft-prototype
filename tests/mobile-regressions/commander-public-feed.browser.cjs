// Public-only normal entry: isolated synthetic publications, no live reads,
// no private deck publication and no account password/credential fixtures.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd()),fixture=await commanderBrowserFixture();
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430,1024]){
   const context=await browser.newContext({...width<650?devices[wk?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:844},hasTouch:true,serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(context,"Commander public feed QA");
    const origin=new URL(server.base).origin;
    await context.route("**/*",route=>{
     const url=new URL(route.request().url());
     if(url.origin===origin)return route.continue();
     const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type"};
     if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
     const payload=fixture.routes.get(url.href);
     if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
     return route.fulfill({status:404,headers,json:{}});
    });
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(server.base+"#/cards/commanders",{waitUntil:"domcontentloaded"});
    const main=page.locator(".commander-public-page");
    await main.getByRole("heading",{name:"Commander Discovery",exact:true}).waitFor();
    const pills=main.getByRole("group",{name:"Community Decks feed"});
    assert.deepEqual(await pills.getByRole("button").allInnerTexts(),["For You","Trending","New","Saved"]);
    assert.equal(await main.locator(".commander-mana-dial, .discovery-route-nav, [data-journey], .community-explore-builds").count(),0);
    await main.getByRole("button",{name:"Advanced filters"}).tap();
    const filter=page.locator(".public-commander-filter");
    const wheel=filter.getByRole("group",{name:"Choose mana colors"});
    await wheel.getByRole("button",{name:"White",exact:true}).tap();
    await wheel.getByRole("button",{name:"Black",exact:true}).tap();
    await filter.getByRole("button",{name:"Exact identity",exact:true}).tap();
    assert.equal(await wheel.getByRole("button",{name:"White",exact:true}).getAttribute("aria-pressed"),"true");
    await wheel.getByRole("button",{name:"Colorless",exact:true}).tap();
    assert.equal(await wheel.getByRole("button",{name:"White",exact:true}).getAttribute("aria-pressed"),"false");
    await filter.getByRole("button",{name:"Reset",exact:true}).tap();
    assert.equal(await filter.getByRole("button",{name:"Contains",exact:true}).getAttribute("aria-pressed"),"true");
    await filter.getByRole("button",{name:"Apply filters",exact:true}).tap();
    await filter.waitFor({state:"detached"});
    await page.evaluate(async()=>{
     const {connectInstalledCommanderCommunity}=await import("/commander-intelligence/community-installed-host.mjs");
     const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
     const card=(n,quantity=1)=>({oracleId:id(n),printingId:id(n+100),quantity,finish:"nonfoil"});
     const deck=(n,style)=>({id:id(n),revision:1,format:"commander",title:"Fixture deck "+n,description:"",creator:{id:id(90),name:"Fixture Creator",username:"fixture_creator"},colorIdentity:["W","B"],commanders:[card(n+20)],cards:[card(99,99)],analysis:{policyVersion:"qa",bracket:3,strategyIds:[style]},publishedAt:"2026-12-01T00:00:00Z",updatedAt:"2026-12-01T00:00:00Z",viewer:{liked:false,saved:false},budget:{cents:12345,asOf:"2026-12-01"}});
     const decks=Array.from({length:12},(_,i)=>deck(i+1,["tokens","artifacts","spellslinger","new-verified-style"][i%4])),calls=[];
     const client={feed:async p=>{calls.push(p);return {items:decks.filter(d=>(p.sort!=="saved"||d.viewer.saved)&&(!p.query||d.title.toLowerCase().includes(p.query.toLowerCase())||"fixture commander".includes(p.query.toLowerCase())||d.analysis.strategyIds.includes(p.query.toLowerCase()))),next:null};},detail:async p=>decks.find(d=>d.id===(typeof p==="string"?p:p.publicationId)),react:async p=>{const d=decks.find(d=>d.id===p.publicationId);d.viewer={...d.viewer,saved:p.enabled};return {enabled:p.enabled};}};
     const host=connectInstalledCommanderCommunity({enabled:true,window,client,admission:()=>({status:"admitted",generation:"fixture"}),currentContext:()=>({state:"member",subject:id(90),generation:1}),cardName:()=>"Fixture Commander",renderArtwork:node=>{const img=document.createElement("img");img.src="img/primary-3x2/moonlit-citadel-888.webp";img.alt="";node.append(img);}});
     window.publicFixture={host,calls};
    });
    await main.getByRole("heading",{name:"Featured Deck",exact:true}).waitFor();
    await main.getByRole("heading",{name:"Community Decks",exact:true}).waitFor();
    await main.getByText("@fixture_creator",{exact:true}).first().waitFor();
    assert.equal(await main.locator(".community-stat-score").count(),0,"missing scores must never be fabricated");
    assert.equal(await main.getByText("Trending this week",{exact:true}).count(),0,"no unsupported weekly ranking label");
    const geometry=await main.locator(".community-deck-grid").evaluate(el=>({width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,cards:[...el.children].map(item=>{const r=item.getBoundingClientRect();return [r.width,r.height,r.left,r.top]})}));
    assert(!geometry.overflow&&geometry.cards.length>=2,JSON.stringify(geometry));
    assert(Math.abs(geometry.cards[0][0]-geometry.cards[1][0])<=1&&Math.abs(geometry.cards[0][1]-geometry.cards[1][1])<=1&&Math.abs(geometry.cards[0][3]-geometry.cards[1][3])<=1);
    await main.getByRole("button",{name:"Save Fixture deck 2 to Saved Decks",exact:true}).tap();
    await main.getByRole("button",{name:"Remove Fixture deck 2 from Saved Decks",exact:true}).waitFor();
    await pills.getByRole("button",{name:"Saved",exact:true}).tap();
    await main.getByRole("button",{name:"Fixture deck 2",exact:true}).waitFor();
    await page.waitForFunction(()=>window.publicFixture.calls.some(p=>p.sort==="saved"));
    assert.equal(await main.getByRole("button",{name:"Fixture deck 3",exact:true}).count(),0);
    await pills.getByRole("button",{name:"Trending",exact:true}).tap();
    await page.waitForFunction(()=>window.publicFixture.calls.some(p=>p.sort==="weekly"));
    assert(await page.evaluate(()=>window.publicFixture.calls.some(p=>p.sort==="top")),"For You has its own community ranking");
    await pills.getByRole("button",{name:"New",exact:true}).tap();
    await main.getByRole("button",{name:"Fixture deck 1",exact:true}).waitFor();
    await main.locator("#cq").fill("Fixture deck 2");
    await page.waitForFunction(()=>window.publicFixture.calls.some(p=>p.query==="Fixture deck 2"));
    await main.getByRole("button",{name:"Fixture deck 2",exact:true}).waitFor();
    const art=await main.locator(".community-deck-preview > .journey-art").first().boundingBox();
    assert(art);
    await page.touchscreen.tap(art.x+art.width/2,art.y+art.height/2);
    await main.getByRole("button",{name:"Back to builds",exact:true}).waitFor();
    await main.getByText("Decklist",{exact:true}).waitFor();
    await main.getByRole("button",{name:"Back to builds",exact:true}).tap();
    await main.locator("#cq").fill("");
    await main.getByRole("button",{name:"Fixture deck 1",exact:true}).waitFor();
    // Scroll within the existing main scrollport; sticky controls remain in view.
    await main.evaluate(el=>{el.scrollTop=el.scrollHeight});
    const pinned=await pills.boundingBox();assert(pinned&&pinned.y>=0&&pinned.y<200,JSON.stringify(pinned));
    assert.deepEqual(errors,[]);
    console.log("Commander public-feed / filter wheel / bookmark / responsive "+(wk?"WebKit":"Chromium")+" "+width+" PASS");
   }finally{await context.close();}
  }
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
