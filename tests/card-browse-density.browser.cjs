const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const name=process.argv[2]||process.env.EVERCRAFT_QA_ENGINE||"chromium",engine=name==="webkit"?webkit:chromium;
 const browser=await engine.launch(name==="webkit"?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
  for(const width of [320,390]){
   const context=await browser.newContext({...devices[name==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:width===320?"reduce":"no-preference"});
   try{
    await useLocalLibrary(context,"Density QA",{prefs:{cxView:"upcoming"}});
    await context.route(url=>url.origin!==new URL(server.base).origin,r=>{
      // Deterministic artwork transport without touching live catalog/accounts.
      const url=new URL(r.request().url());
      if(url.hostname==="cards.scryfall.io"||url.hostname==="api.scryfall.com"&&url.searchParams.get("format")==="image")
        return r.fulfill({path:require("node:path").resolve(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp",headers:{"access-control-allow-origin":"*"}});
      return r.abort();
    });
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(12000);
    await page.goto(server.base+"#/cards");
    const grid=page.locator("#cres .directory-results.directory-grid").first(),trigger=page.getByRole("button",{name:"Grid view",exact:true});
    await grid.locator(".directory-card").first().waitFor();
    const compact=width<360?2:3;
    const columns=()=>grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
    assert.equal(await columns(),compact);
    const pick=async(label,n)=>{
     await trigger.tap();
     await page.getByRole("menuitemradio",{name:label}).tap();
     await page.waitForFunction(value=>document.querySelector("#cres").dataset.directoryGridColumns===value,String(n));
     assert.equal(await columns(),n===3?compact:n);
    };
    const first=grid.locator(".directory-card-art img").first();await first.evaluate(img=>img.decode());
    const image=await first.elementHandle();
    const initial=await image.evaluate(img=>({src:img.currentSrc,w:img.getBoundingClientRect().width,h:img.getBoundingClientRect().height}));
    const order=await grid.locator(".directory-card").evaluateAll(rows=>rows.map(r=>r.dataset.directoryExact));
    for(const [label,n] of [["One column",1],["Two columns",2],["Compact grid",3],["One column",1]]){
     await pick(label,n);
     assert.ok(await image.evaluate((img,src)=>img.isConnected&&img.complete&&img.naturalWidth>0&&img.currentSrc===src,initial.src),"same decoded image node");
     assert.deepEqual(await grid.locator(".directory-card").evaluateAll(rows=>rows.map(r=>r.dataset.directoryExact)),order);
     const art=await first.boundingBox();
     assert.ok(Math.abs(art.width/art.height-146/204)<.035,"card has full frame");
     if(n===1)assert.ok(art.width>width*.83,"large card fills phone width");
     if(n===2)assert.ok(art.width>width*.40,"two cards fill phone width");
    }
    await grid.locator(".directory-card").first().tap();
    await page.locator(".cdsheet").waitFor();
    await page.locator(".cdsheet").getByRole("button",{name:"View full screen"}).tap();
    await page.locator(".lb .lb-img").waitFor();
    await page.locator(".lb").getByRole("button",{name:"Close enlarged card"}).tap();
    await page.locator(".lb").waitFor({state:"detached"});
    await page.locator(".cdsheet").getByRole("button",{name:"Close card detail"}).tap();
    await page.locator(".cdsheet").waitFor({state:"detached"});
    assert.equal(await columns(),1);
    await trigger.tap();await page.keyboard.press("Escape");await page.getByRole("menu").waitFor({state:"hidden"});
    await page.getByRole("button",{name:"List view",exact:true}).tap();await page.locator("#cres .directory-list").first().waitFor();
    await trigger.tap();await grid.waitFor();assert.equal(await columns(),1);
    await page.reload();await grid.waitFor();assert.equal(await columns(),1);
    await page.goto(server.base+"#/cards/commanders");
    await page.locator("[data-commander-tab=all]").first().click();
    await grid.locator(".directory-card").first().waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres").getAttribute("aria-busy")==="false");
    assert.equal(await columns(),compact,"Commander preference starts separately");
    await pick("Two columns",2);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).prefs.commanderGridColumns),"2");
    await page.goto(server.base+"#/cards");await grid.waitFor();assert.equal(await columns(),1);
    assert.deepEqual(errors,[]);
    console.log(name+" "+width+" PASS: single/two/compact grids, decoded image identity, card proportions/order, escape, list return, reload and independent Commander density");
   }finally{await context.close()}
  }
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
