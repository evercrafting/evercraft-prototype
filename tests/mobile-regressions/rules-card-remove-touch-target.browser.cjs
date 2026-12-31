// Existing ordinary Tools question flow: real card chips, usable lower-edge taps.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const sol=require("../fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
assert(sol);
// Same isolated synthetic response as forge-integrated-interactions.browser.cjs.
const counter={...sol,id:"84bb21e3-261f-4d28-9941-ab0d21f9e407",oracle_id:"84bb21e3-261f-4d28-9941-ab0d21f9e408",name:"Counterspell",type_line:"Instant",oracle_text:"Counter target spell.",mana_cost:"{U}{U}",collector_number:"99999"};
const cards=[sol,counter];
const longName="Ojer Taq, Deepest Foundation // Temple of Civilization";
const longSlug="ojer-taq-deepest-foundation-temple-of-civilization";
const viewports=[[320,844],[375,844],[390,844],[430,932],[440,932],[844,390],[1280,900]];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Rules card touch target QA");
   await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
    const u=new URL(route.request().url()),headers={"access-control-allow-origin":"*"};
    if(u.hostname!=="api.scryfall.com")return route.abort();
    if(u.pathname==="/cards/named"){
     const card=cards.find(c=>u.searchParams.get("exact")?.toLowerCase()===c.name.toLowerCase());
     return card?route.fulfill({json:card,headers}):route.abort();
    }
    if(u.pathname.endsWith("/rulings"))return route.fulfill({json:{data:[]},headers});
    const card=cards.find(c=>u.pathname==="/cards/"+c.id||u.pathname==="/cards/"+c.set+"/"+c.collector_number);
    if(card)return route.fulfill({json:card,headers});
    if(u.pathname==="/cards/search")return route.fulfill({json:{data:cards.filter(c=>u.searchParams.get("q")?.startsWith(c.name+" "))},headers});
    return route.abort();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(15000);const errors=[];page.on("pageerror",error=>errors.push(error.message));
   await page.goto(host.base+"#/utilities");
   await page.getByRole("link",{name:"Rules & Interactions",exact:true}).tap();
   await page.getByRole("heading",{name:"Rules & Interactions",exact:true}).waitFor();
   const question=page.locator("#rqq");
   const typed="I cast Sol Ring and my opponent casts Counterspell in response. What resolves first?";
   await question.fill(typed);
   await page.getByRole("button",{name:"Ask",exact:true}).tap();
   const remove=name=>page.getByRole("button",{name:"Remove "+name,exact:true});
   await remove("Sol Ring").waitFor();await remove("Counterspell").waitFor();
   await page.evaluate(()=>document.fonts.ready);
   const chips=page.locator(".forge-interactions .rchip");
   async function geometry(width,height,expected){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const g=await chips.evaluateAll(nodes=>{
     const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};
     return nodes.map(node=>({chip:rect(node),row:rect(node.parentElement),name:rect(node.querySelector(".rchip-n")),button:rect(node.querySelector(".rchip-x")),
       label:node.querySelector("button").getAttribute("aria-label"),text:node.querySelector(".rchip-n").textContent,
       clipped:node.scrollWidth>node.clientWidth+1}));
    });
    assert.equal(g.length,expected);
    for(const a of g){
     assert(a.button.w>=43.5&&a.button.h>=43.5,`${width}×${height}: actual 44px remove target ${JSON.stringify(a)}`);
     assert(a.button.x>=a.chip.x-1&&a.button.right<=a.chip.right+1&&a.button.y>=a.chip.y-1&&a.button.bottom<=a.chip.bottom+1,"button contained by chip");
     assert(a.name.right<=a.button.x+1,"card name cannot cover the Remove action");
     assert(a.chip.x>=a.row.x-1&&a.chip.right<=a.row.right+1&&!a.clipped,"card chip stays within the available row");
     assert.equal(a.label,"Remove "+a.text,"complete name remains available");
     assert(Math.abs(a.chip.h-g[0].chip.h)<=1,"same-role chip heights remain equal");
    }
   }
   for(const [w,h] of viewports)await geometry(w,h,2);
   await page.setViewportSize({width:320,height:844});
   const edgeTap=async locator=>{
    await locator.scrollIntoViewIfNeeded();const box=await locator.boundingBox();assert(box);
    const x=box.x+box.width/2,y=box.y+box.height-3;
    assert.equal(await locator.evaluate((el,{x,y})=>el===document.elementFromPoint(x,y)||el.contains(document.elementFromPoint(x,y)),{x,y}),true,"lower edge really belongs to the button");
    await page.touchscreen.tap(x,y);
   };
   await edgeTap(remove("Counterspell"));await remove("Counterspell").waitFor({state:"detached"});
   assert.equal(await chips.count(),1);assert.equal(await question.inputValue(),typed);
   await edgeTap(remove("Sol Ring"));await remove("Sol Ring").waitFor({state:"detached"});assert.equal(await chips.count(),0);
   // Existing exact deep link uses a real bundled long two-face card.
   // Enter from Tools without reloading: the Rules screen reads the card query
   // when it opens. Changing only that query while already on Rules does not
   // rerender it; no current in-app control produces this card-specific route.
   // Direct cold opens and entries from another screen both attach the card.
   await page.setViewportSize({width:390,height:844});
   await page.locator(".bar").getByRole("link",{name:"Tools",exact:true}).tap();
   await page.getByRole("link",{name:"Rules & Interactions",exact:true}).waitFor();
   await page.evaluate(slug=>{location.hash="#/tools/ask?card="+encodeURIComponent(slug)},longSlug);
   await remove(longName).waitFor();
   const draft="Preserve my question when removing the attached card.";
   await question.fill(draft);
   for(const [w,h] of [[320,844],[390,844],[440,932],[844,390]])await geometry(w,h,1);
   await page.setViewportSize({width:320,height:844});await edgeTap(remove(longName));await remove(longName).waitFor({state:"detached"});
   assert.equal(await chips.count(),0);assert.equal(await question.inputValue(),draft);assert.deepEqual(errors,[]);
   console.log(engine+": real selected-card chips, 44px lower edge taps, mixed viewport geometry and unchanged question PASS");
  }finally{await ctx.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
