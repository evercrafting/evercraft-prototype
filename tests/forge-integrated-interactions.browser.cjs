const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const sol=require("./fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
// Synthetic counterspell response; identity is unique within this disposable fixture.
const counter={...sol,id:"84bb21e3-261f-4d28-9941-ab0d21f9e407",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e408",name:"Counterspell",type_line:"Instant",oracle_text:"Counter target spell.",mana_cost:"{U}{U}",collector_number:"99999"};
const cards=[sol,counter];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
 for(const width of [320,390]){
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:760},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   const stack={items:[],log:[],ap:"You",players:["You","Opponent 1","Opponent 2","Opponent 3"],pend:null};
   await useLocalLibrary(ctx,"Forge interaction fixture",{stack});
   let failOracle=false;
   await ctx.route(u=>u.origin!==new URL(host.base).origin,route=>{
    const u=new URL(route.request().url());
    if(u.hostname!=="api.scryfall.com")return route.abort();
    if(u.pathname==="/cards/named"){
      const card=cards.find(c=>u.searchParams.get("exact")?.toLowerCase()===c.name.toLowerCase());
      return card?route.fulfill({json:card}):route.abort();
    }
    if(u.pathname.endsWith("/rulings"))return route.fulfill({json:{data:[]}});
    const card=cards.find(c=>u.pathname==="/cards/"+c.id||u.pathname==="/cards/"+c.set+"/"+c.collector_number);
    if(card&&!failOracle)return route.fulfill({json:card});
    if(u.pathname==="/cards/search")return route.fulfill({json:{data:cards.filter(c=>u.searchParams.get("q")?.startsWith(c.name+" "))}});
    return route.abort();
   });
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
   await p.goto(host.base+"#/tools");
   assert.equal(await p.getByRole("navigation",{name:"Forge utilities"}).getByRole("link").count(),2);
   await p.getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   await p.getByRole("heading",{name:"Rules & Interactions",exact:true}).waitFor();
   await p.getByRole("button",{name:"Scan Card",exact:true}).waitFor();
   assert.equal(await p.locator("#rqq").count(),1);assert.equal(await p.locator("#rq").count(),1);assert.equal(await p.locator("#rup").count(),1);
   const original=await p.evaluate(()=>JSON.parse(localStorage.ec5).stack);
   const ask=async q=>{await p.locator("#rqq").fill(q);await p.locator("#raskb").click()};
   const q="I cast Sol Ring and my opponent casts Counterspell in response. What resolves first?";
   await ask(q);
   await p.getByText("Counterspell is on top",{exact:true}).waitFor();
   assert.deepEqual(await p.locator(".forge-stack-steps strong").allTextContents(),["Counterspell","Sol Ring"]);
   assert.match(await p.locator(".forge-auto-stack").innerText(),/only if it remains on the stack/);
   await p.getByText("Official rules",{exact:true}).click();
   assert.equal(await p.locator(".forge-auto-stack summary").filter({hasText:"CR 405.5"}).count(),1);
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).stack),original);
   await p.locator("#rqq").fill("CR 405.5");
   assert.equal(await p.locator(".forge-auto-stack").count(),0);
   await p.locator("#raskb").click();
   await p.getByText("Official rule 405.5",{exact:true}).waitFor();
   await p.getByRole("link",{name:"Record the stack manually",exact:true}).click();
   await p.locator(".tool-workspace-stack").waitFor();
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).stack),original);
   assert.equal(await p.locator("#rq").count(),1);
   await p.locator(".bar").getByRole("link",{name:"Rules & Interactions",exact:true}).click();
   assert.equal(await p.locator("#rqq").inputValue(),"CR 405.5");
   failOracle=true;await ask(q);
   await p.getByText("Interaction not resolved",{exact:true}).waitFor();
   assert.equal(await p.locator(".forge-auto-stack").count(),0);
   assert.equal(await p.locator("main").evaluate(el=>el.scrollWidth-el.clientWidth),0);
   assert.deepEqual(errors,[]);
   console.log(wk?"WebKit":"Chromium",width,"unified entry, automatic response order, official citations, unknown Oracle fallback, retained stack and question PASS");
  }finally{await ctx.close()}
 }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
