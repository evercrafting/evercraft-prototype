// Real installed Library sort menu + explicit card ellipsis tap, using only
// isolated guest fixtures. No live account or remote provider writes.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const printing=(id,set,cn,usd)=>({id,set,cn,usd,finish:"nonfoil"});
const base={kind:"custom",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:98,"sol-ring":1},status:"complete",newAt:{},tests:[],runs:[],notes:[],target:3};
const make=(id,name,opened,price)=>({...base,id,name,opened,created:opened,edited:opened,pr:{
 "ghoulcaller-gisa":printing("27d0aea0-a793-48ab-9954-01d8c1255841","c14","24",1.70),
 swamp:printing("7ad2116a-1b40-4ebc-a817-709a5e82b6a4","mdd","296",14),
 "sol-ring":price===112?printing("1abcafa9-0f27-482f-95a9-24520f0106b8","fic","359",price):
  printing("5100970e-f6bf-4cda-9c23-b8f29691db38","cmm","396",price)
}});
// Seed all four of the application’s built-in IDs so its real local-library
// bootstrap cannot append unpinned demo decks. Each is a fully pinned custom
// deck with no automatic sample analysis or synthetic mutation of the app.
const decks={gisa:make("gisa","Zulu QA",30,112),gandalf:make("gandalf","Alpha QA",10,5),mdfc:make("mdfc","Middle QA",20,5),kaalia:make("kaalia","Omega QA",5,5)};
const pins=["gisa","gandalf","mdfc","kaalia"];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const [width,motion] of [[390,"no-preference"],[320,"reduce"]]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:motion});
   try{
    await useLocalLibrary(context,"Library sort QA",{decks,pins});
    await context.route("**/*",route=>{
     const origin=new URL(host.base).origin,url=new URL(route.request().url());
     if(url.origin===origin)return route.continue();
     if(url.hostname==="cards.scryfall.io")return route.fulfill({path:process.cwd()+"/img/ghoulcaller-gisa-art.webp",contentType:"image/webp"});
     return route.fulfill({status:route.request().method()==="OPTIONS"?204:503,
      headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS",
       "access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"},
      contentType:"application/json",body:route.request().method()==="OPTIONS"?undefined:"{}"});
    });
    const page=await context.newPage();page.setDefaultTimeout(20000);
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(host.base+"#/decks");
    const sort=page.locator("#dsort-trigger"),covers=page.locator("#dlist>.library-cover");
    await sort.waitFor();assert.equal(await covers.count(),4);
    const order=()=>covers.evaluateAll(nodes=>nodes.map(n=>n.id));
    const unchanged=await page.evaluate(()=>JSON.stringify({decks:JSON.parse(localStorage.ec5).decks,pins:JSON.parse(localStorage.ec5).pins}));
    assert.deepEqual(await order(),["dt-gisa","dt-mdfc","dt-gandalf","dt-kaalia"]);
    await page.evaluate(()=>{
     const mounted=()=>[...document.querySelectorAll("#dlist>.library-cover")];
     window.sortFirstFrame=null;
     // Snapshot the actual mounted nodes at the exact selection event, before
     // the route handler commits. Startup artwork readiness may independently
     // refresh a cover before a user opens the picker; that is not a sort.
     document.addEventListener("change",event=>{
      if(event.target.id!=="dsort")return;
      window.sortCovers=mounted();
      window.sortArtwork=window.sortCovers.map(n=>n.querySelector(".deck-tile-art"));
      window.sortImages=window.sortArtwork.map(n=>n?.querySelector("img")||null);
      window.sortFirstFrame=null;
     },true);
     document.addEventListener("change",event=>{
      if(event.target.id!=="dsort")return;
      const nodes=mounted();
      const same=nodes.length===window.sortCovers.length&&nodes.every(n=>window.sortCovers.includes(n));
      window.sortFirstFrame={order:nodes.map(n=>n.id),same,
        sameArt:same&&nodes.every(n=>n.querySelector(".deck-tile-art")===window.sortArtwork[window.sortCovers.indexOf(n)]),
        sameImages:same&&nodes.every(n=>n.querySelector(".deck-tile-art img")===window.sortImages[window.sortCovers.indexOf(n)]),
        moving:nodes.some(n=>n.getAnimations().some(a=>a.effect.getKeyframes().some(f=>typeof f.transform==="string"&&f.transform.includes("translate3d"))))};
     });
    });
    async function choose(name,expected,checkMotion=false){
     await sort.tap();
     const row=page.getByRole("menuitemradio",{name,exact:true});
     await row.waitFor();
     // Finish only the popup entrance so physical option hit testing is exact.
     await row.evaluate(el=>{for(const a of el.closest("[role=menu]").getAnimations())a.finish()});
     await row.tap();
     const state=await page.evaluate(()=>window.sortFirstFrame);
     assert.deepEqual(state.order,expected,"DOM order commits in the selecting tap, not after motion");
     assert.equal(state.same,true,name+" retains the actual deck cover nodes");
     assert.equal(state.sameArt,true,name+" retains each artwork layer");
     assert.equal(state.sameImages,true,name+" retains each image node");
     assert(await page.evaluate(()=>[...document.querySelectorAll("#dlist>.library-cover")].every(n=>window.sortCovers.includes(n))),"no delayed cover replacement after selection");
     if(checkMotion)assert.equal(state.moving,motion==="no-preference","position movement respects reduce motion");
     assert.deepEqual(await order(),expected);
    }
    await choose("Name",["dt-gandalf","dt-mdfc","dt-kaalia","dt-gisa"],true);
    await choose("Last opened",["dt-gisa","dt-mdfc","dt-gandalf","dt-kaalia"],true);
    // Change the actual displayed mode, not the sort/animation implementation.
    await page.getByRole("button",{name:"List view",exact:true}).tap();
    await choose("Name",["dt-gandalf","dt-mdfc","dt-kaalia","dt-gisa"],true);
    await choose("Last opened",["dt-gisa","dt-mdfc","dt-gandalf","dt-kaalia"],true);
    // Equal/unavailable brackets sort deterministically even when all decks
    // are pinned; verified/current/historical numeric ordering is checked
    // independently by library-sort-values.test.cjs.
    await choose("Bracket",["dt-kaalia","dt-gandalf","dt-mdfc","dt-gisa"]);
    await choose("Price",["dt-gisa","dt-kaalia","dt-gandalf","dt-mdfc"]);
    assert.equal(await page.evaluate(()=>JSON.stringify({decks:JSON.parse(localStorage.ec5).decks,pins:JSON.parse(localStorage.ec5).pins})),unchanged);
    const search=page.getByRole("searchbox",{name:"Search decks"});
    await search.fill("Alpha");assert.deepEqual(await order(),["dt-gandalf"]);await search.fill("");
    await page.goto(host.base+"#/list/gisa");
    const dot=page.getByRole("button",{name:"Card actions for Sol Ring",exact:true}).first();
    await dot.scrollIntoViewIfNeeded();
    await dot.evaluate(el=>{
     window.dotPress=null;
     el.addEventListener("click",()=>{
      window.dotPress={owns:el.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback"),
       child:[...el.querySelectorAll("*")].some(n=>n.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")),
       card:el.closest(".gc")?.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")||false};
     },{capture:true});
    });
    for(let i=0;i<2;i++){
     await dot.tap();
     const menu=page.locator(".deck-card-menu");await menu.waitFor();
     const press=await page.evaluate(()=>window.dotPress);
     assert.equal(press.owns,motion==="no-preference");assert(!press.child&&!press.card,"whole dots control only");
     await page.keyboard.press("Escape");
     await menu.waitFor({state:"detached"});
     await page.waitForFunction(()=>![...document.querySelectorAll(".ec-card-quick-trigger")].some(e=>e.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")));
    }
    assert.deepEqual(errors,[]);
    console.log(engine,width,motion,"pinned menu order commits on selection, retained artwork, accessible animation, search, repeated card-dot press PASS");
   }finally{await context.unrouteAll({behavior:"wait"});await context.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
