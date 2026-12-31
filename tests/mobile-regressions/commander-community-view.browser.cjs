// Isolated dark community component proof. This is not backend admission or
// a live guest/member journey. No external calls and no actual user data.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen}=require("../support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main class="directory-archive" data-archive-mode="commanders"><div class="commander-journey journey-discovery"><section class="journey-community"></section></div></main></body></html>':bytes});
 let browser;
 try{
 browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 for(const width of [320,390,430]){
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const page=await context.newPage(),errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   await context.route("**/*",route=>new URL(route.request().url()).origin===new URL(server.base).origin?route.continue():route.abort());
   await page.goto(server.base);
   await page.evaluate(async()=>{
    const {mountCommanderCommunityView}=await import("/commander-intelligence/community-view.mjs");
    const id=n=>"88888888-8888-4888-8888-"+String(n).padStart(12,"0");
    const card=(n,quantity=1)=>({oracleId:id(n),printingId:id(n+100),quantity,finish:"nonfoil"});
    const deck=(n,title,colors,commanders,cards)=>({id:id(n),revision:1,format:"commander",title,creator:{id:id(99),name:"QA fixture"},colorIdentity:colors,commanders,cards,analysis:{policyVersion:"qa",bracket:3,strategyIds:["tokens"]}});
    const a=deck(11,"Build Alpha",["W","B"],[card(1),card(2)],[card(30,98)]),
      b=deck(12,"Build Bravo",["W","B"],[card(2),card(1)],[card(30,97),card(31)]),
      c=deck(13,"Other build",["W","U","B"],[card(3)],[card(40,99)]);
    let admission=null,scope={state:"guest",generation:1,subject:null};
    let quoteReady=false;
    const quoteCalls=[],calls=[],events=new EventTarget(),root=document.querySelector(".journey-community");
    window.fixture={calls,quoteCalls,priceReady:()=>{quoteReady=true;events.dispatchEvent(new Event("evercraft:commander-public-price-changed"));},admit:()=>{admission="qa"},withdraw:()=>{admission=null;window.fixture.view.invalidate()},accountChange:()=>{scope={state:"guest",generation:2,subject:null};events.dispatchEvent(new Event("evercraft:account-changed"));}};
    window.fixture.view=mountCommanderCommunityView({enabled:true,root,
      client:{feed:async p=>{calls.push(p);return {items:[a,b,c],next:null}},detail:async key=>[a,b,c].find(d=>d.id===key)},
      admission:()=>admission?{status:"admitted",generation:admission}:null,currentContext:()=>scope,accountEvents:events,
      cardName:(_,oracleId)=>"Fixture "+oracleId.slice(-3),
      renderArtwork:(root,prints)=>{root.dataset.exactPrinting=prints.map(p=>p.printingId).join(":")},
      strategyLabel:id=>id==="tokens"?"Tokens":null,priceEvents:events,
      readQuote:(ref,{refresh})=>{quoteCalls.push({ref,refresh});return !quoteReady&&ref.oracleId===id(31)?{...ref,status:"pending"}:{...ref,status:"current",currency:"USD",cents:ref.oracleId===id(31)?200:100};}});
   });
   const shelf=page.locator(".journey-community");
   await shelf.getByText("Public deck discovery is unavailable. Unpublished decks stay private.").waitFor();
   assert.equal(await page.evaluate(()=>window.fixture.calls.length),0);
   await page.evaluate(async()=>{window.fixture.admit();await window.fixture.view.update({identity:"WB",mode:"exact"})});
   assert.equal(await shelf.getByRole("button",{name:"Explore builds"}).count(),1);
   assert.equal(await shelf.locator("input,select").count(),0);
   await shelf.getByRole("button",{name:"Explore builds"}).tap();
   await shelf.getByText("Build Alpha",{exact:true}).waitFor();
   await shelf.getByText("Build Bravo",{exact:true}).waitFor();
   assert.equal(await shelf.getByText("Other build",{exact:true}).count(),0);
   const choices=shelf.getByRole("button",{name:"Compare this build"});
   await choices.first().tap();await choices.first().tap();
   await shelf.getByRole("button",{name:"Compare selected builds"}).tap();
   await shelf.getByRole("heading",{name:"Compare builds"}).waitFor();
   await shelf.getByText("97 shared mainboard cards · 1 additional in first · 1 additional in second",{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>window.fixture.quoteCalls.length),0);
   await shelf.getByRole("button",{name:"Check deck value"}).tap();
   await shelf.getByText("Build Alpha: $100.00",{exact:true}).waitFor();
   await shelf.getByText("Build Bravo: Checking exact prices…",{exact:true}).waitFor();
   await page.evaluate(()=>window.fixture.priceReady());
   await shelf.getByText("Build Bravo: $101.00",{exact:true}).waitFor();
   await shelf.getByText("$1.00 difference in market value",{exact:true}).waitFor();
   const geometry=await shelf.evaluate(el=>({overflow:document.documentElement.scrollWidth>innerWidth+1,buttons:[...el.querySelectorAll("button")].map(b=>b.getBoundingClientRect().height)}));
   assert(!geometry.overflow&&geometry.buttons.every(h=>h>=44),JSON.stringify(geometry));
   await page.evaluate(()=>window.fixture.withdraw());
   await shelf.getByText("Public deck discovery is unavailable. Unpublished decks stay private.").waitFor();
   assert.equal(await shelf.getByText("Build Alpha",{exact:true}).count(),0);
   assert.equal(await shelf.getByText("Build Alpha: $100.00",{exact:true}).count(),0);
   await page.evaluate(()=>window.fixture.priceReady());
   assert.equal(await shelf.getByText("$1.00 difference in market value",{exact:true}).count(),0);
   assert.deepEqual(errors,[]);
   console.log((wk?"webkit":"chromium")+" "+width+" dark community shelf PASS");
  }finally{await context.close();}
 }
 }finally{await browser?.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
