// Isolated synthetic public publications; no real account/deck writes.
const assert=require("node:assert/strict"),{chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main class="directory-archive" data-archive-mode="commanders"><div class="commander-journey journey-discovery"><section class="journey-community"></section></div></main></body></html>':bytes});
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await ctx.route("**/*",r=>new URL(r.request().url()).origin===new URL(server.base).origin?r.continue():r.abort());
    await page.goto(server.base);
    await page.evaluate(async()=>{
     const {mountCommanderCommunityView}=await import("/commander-intelligence/community-view.mjs");
     const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
     const deck=(n,title,style)=>({id:id(n),revision:1,title,format:"commander",creator:{id:id(99),name:"Fixture creator"},commanders:[{oracleId:id(n+100),printingId:id(n+200),quantity:1,finish:"nonfoil"}],colorIdentity:["W","B"],analysis:{strategyIds:[style],bracket:3},viewer:{saved:false,liked:false}});
     const decks=[deck(1,"A deliberately long community deck title","tokens"),deck(2,"Second Deck","artifacts"),deck(3,"Third Deck","new-verified-style")];
     const calls=[],root=document.querySelector(".journey-community");
     window.fixture={calls};
     window.fixture.view=mountCommanderCommunityView({enabled:true,root,client:{feed:async p=>{calls.push(p);return {items:decks,next:null}},react:async p=>{const deck=decks.find(d=>d.id===p.publicationId);deck.viewer={...deck.viewer,saved:p.enabled};return {enabled:p.enabled}}},
       admission:()=>({status:"admitted",generation:"qa"}),currentContext:()=>({state:"member",subject:id(99),generation:1}),cardName:()=>"Fixture Commander",strategyLabel:id=>id[0].toUpperCase()+id.slice(1),renderArtwork:node=>{const image=document.createElement("img");image.src="/img/primary-3x2/moonlit-citadel-888.webp";image.alt="";node.append(image)}});
     await window.fixture.view.update({});
    });
    const shelf=page.locator(".journey-community");
    await shelf.getByRole("heading",{name:"Featured Deck",exact:true}).waitFor();
    assert.equal(await shelf.getByRole("heading",{name:"Community Decks",exact:true}).count(),1);
    assert.equal(await shelf.getByRole("heading",{name:"Browse by Style",exact:true}).count(),1);
    assert.equal(await shelf.getByRole("button",{name:"New-verified-style",exact:true}).count(),1);
    await shelf.getByRole("button",{name:"Second Deck",exact:true}).evaluate(button=>{window.fixture.art=button.closest("article").querySelector("img")});
    const geometry=await shelf.evaluate(el=>({overflow:document.documentElement.scrollWidth>innerWidth+1,rows:[...el.querySelectorAll(".community-deck-grid>article")].map(e=>({x:e.getBoundingClientRect().x,w:e.getBoundingClientRect().width,y:e.getBoundingClientRect().y})),targets:[...el.querySelectorAll("button")].map(e=>e.getBoundingClientRect().height)}));
    assert(!geometry.overflow,JSON.stringify(geometry));assert.equal(geometry.rows.length,2);assert(Math.abs(geometry.rows[0].w-geometry.rows[1].w)<=1&&Math.abs(geometry.rows[0].y-geometry.rows[1].y)<=1);assert(geometry.targets.every(h=>h>=44),JSON.stringify(geometry));
    await shelf.getByRole("button",{name:"Trending",exact:true}).tap();await page.waitForFunction(()=>window.fixture.calls.some(p=>p.sort==="top"));
    await shelf.getByRole("button",{name:"New",exact:true}).tap();await page.waitForFunction(()=>window.fixture.calls.at(-1).sort==="newest");
    assert.equal(await shelf.getByRole("button",{name:"Second Deck",exact:true}).evaluate(button=>button.closest("article").querySelector("img")===window.fixture.art),true,"reused exact artwork across feed sort changes");
    await shelf.getByRole("button",{name:"Save Second Deck to Saved Decks",exact:true}).tap();
    await shelf.getByRole("button",{name:"Remove Second Deck from Saved Decks",exact:true}).waitFor();
    assert.equal(await shelf.getByRole("button",{name:"Second Deck",exact:true}).evaluate(button=>button.closest("article").querySelector("img")===window.fixture.art),true,"saving does not reset the art");
    await shelf.getByRole("button",{name:"Saved",exact:true}).tap();
    await shelf.getByRole("button",{name:"Second Deck",exact:true}).waitFor();
    assert.equal(await shelf.getByRole("button",{name:"Third Deck",exact:true}).count(),0);
    await shelf.getByRole("button",{name:"Explore builds",exact:true}).tap();
    await shelf.getByRole("button",{name:"Back to commanders",exact:true}).waitFor();
    await page.evaluate(()=>window.fixture.view.selectFeed("saved"));
    await shelf.getByRole("button",{name:"Second Deck",exact:true}).waitFor();
    assert.deepEqual(errors,[]);
   }finally{await ctx.close();}
  }
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
