const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const ring=require("../fixtures/viewer-printings.json").find(row=>row.name==="Sol Ring"&&row.set==="fic");
const alternate={...ring,id:"5100970e-f6bf-4cda-9c23-b8f29691db38",set:"cmm",set_name:"Commander Masters",collector_number:"396",finishes:["nonfoil","foil"],prices:{usd:"5.00",usd_foil:"10.00"}};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const width of [390,320]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(ctx,"Printing recovery QA");
    let mode="unavailable",searches=0;
    await ctx.route("**/*",route=>{
     const url=new URL(route.request().url()),origin=new URL(host.base).origin;
     if(url.origin===origin)return route.continue();
     if(url.hostname==="cards.scryfall.io")return route.fulfill({path:process.cwd()+"/img/sol-ring-lg.webp",contentType:"image/webp"});
     const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"};
     const fail=()=>route.fulfill({status:route.request().method()==="OPTIONS"?204:503,headers,contentType:"application/json",body:"{}"});
     if(url.hostname!=="api.scryfall.com"||url.pathname!=="/cards/search"||!url.searchParams.get("q")?.includes(ring.oracle_id))return fail();
     searches++;
     if(mode==="unavailable")return fail();
     if(mode==="partial"){
      if(url.searchParams.get("page")==="2")return fail();
      const next=new URL(url);next.searchParams.set("page","2");
      return route.fulfill({json:{object:"list",data:[ring],has_more:true,next_page:next.href},headers});
     }
     return route.fulfill({json:{object:"list",data:[ring,alternate],has_more:false},headers});
    });
    const p=await ctx.newPage();p.setDefaultTimeout(20000);
    const errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.goto(host.base+"#/list/gisa");
    const card=p.getByRole("button",{name:/^Sol Ring.*open card detail/i});
    await card.tap();
    const viewer=p.getByRole("dialog",{name:"Card viewer"});
    await viewer.getByRole("button",{name:/Change printing/i}).tap();
    const picker=p.getByRole("dialog",{name:"Choose a printing"}),status=picker.locator("#pkstatus"),grid=picker.locator("#pkgrid"),retry=picker.getByRole("button",{name:"Retry printings"});
    await retry.waitFor();assert.equal(await grid.count(),1,"cold failure keeps the mounted grid");
    assert(await picker.locator("#pkprev").getByText("Current printing",{exact:true}).count()>0,"current exact printing remains visible");
    assert.equal(await picker.locator("#pkuse").isDisabled(),true,"no invented edition is selectable");
    const saved=await p.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.gisa.pr||{}));
    mode="partial";await retry.tap();
    await grid.locator('[data-pid="'+ring.id+'"]').waitFor();
    await status.getByText(/Showing available printings/).waitFor();
    assert.equal(await grid.locator("button[data-pid]").count(),1,"valid first page remains usable after second-page failure");
    assert.equal(await p.evaluate(async oracle=>{const cache=await caches.open("ec5-printing-metadata-v1");return !!await cache.match(new URL("printing-cache/"+oracle,location.href))},ring.oracle_id),false,"partial response must not overwrite complete cache");
    const requests=searches;mode="healthy";
    await p.evaluate(()=>window.dispatchEvent(new Event("online")));
    await grid.locator('[data-pid="'+alternate.id+'"]').waitFor();
    await status.waitFor({state:"hidden"});
    assert(searches>requests,"reconnect fetches without closing the picker");
    assert.equal(await p.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.gisa.pr||{})),saved,"recovery never silently changes the saved printing");
    await grid.locator('[data-pid="'+alternate.id+'"]').tap();
    await picker.locator('[data-fin="foil"]').tap();
    await picker.getByRole("button",{name:"Use this printing"}).tap();
    await picker.waitFor({state:"detached"});
    // Applying the printing is the explicit save action. The normal local
    // Deck Edit path auto-saves here, before closing the viewer. Require that
    // receipt rather than trying to tap a no-longer-present manual Save bar.
    await p.waitForFunction(id=>JSON.parse(localStorage.ec5).decks.gisa.pr["sol-ring"]?.id===id,alternate.id);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.pr["sol-ring"].finish),"foil");
    await viewer.getByRole("button",{name:"Close and return"}).tap();await viewer.waitFor({state:"hidden"});
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.pr["sol-ring"].id),alternate.id,"closing the viewer preserves the saved printing");
    assert.deepEqual(errors,[]);
    console.log(engine,width,"cold failure, partial verified rows, real Retry, reconnect, exact selected printing and no automatic write PASS");
   }finally{await ctx.unrouteAll({behavior:"wait"});await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
