const assert=require("node:assert/strict");
const {validateSheetRasterControls}=require("./support/sheet-raster-controls.cjs");
const {readDensitySnapshot,hasCommittedDensity}=require("./support/card-density-readiness.cjs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
 const servers=[];
 const name=process.argv[2]||process.env.EVERCRAFT_QA_ENGINE||"chromium",engine=name==="webkit"?webkit:chromium;
 const browser=await engine.launch(name==="webkit"?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
  for(const width of [320,390]){
   // Each width is an independent installed-app fixture. Use a distinct
   // loopback origin as well as a fresh browser context: the previous width
   // intentionally saves the one-column preference. Keep both servers alive
   // until the suite finishes so the OS cannot reuse the first port.
   const server=await serveHomeScreen(()=>process.cwd());servers.push(server);
   const context=await browser.newContext({...devices[name==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:width===320?"reduce":"no-preference"});
   try{
    await useLocalLibrary(context,"Density QA",{prefs:{cxView:"upcoming"}});
    const fixtureOrigin=new URL(server.base).origin,offlineTrace=[];
    const isCardAPI=req=>{const u=new URL(req.url());return u.hostname==="api.scryfall.com"&&u.pathname.startsWith("/cards/")};
    const rememberOffline=(event,req,detail)=>{if(isCardAPI(req)){offlineTrace.push({event,path:new URL(req.url()).pathname,method:req.method(),detail});if(offlineTrace.length>24)offlineTrace.shift()}};
    context.on("request",req=>rememberOffline("request",req));
    context.on("requestfailed",req=>rememberOffline("failed",req,req.failure()?.errorText));
    context.on("response",resp=>rememberOffline("response",resp.request(),resp.status()));
    await context.route(url=>url.origin!==fixtureOrigin,r=>{
      // Deterministic artwork transport without touching live catalog/accounts.
      const url=new URL(r.request().url());
      if(url.hostname==="cards.scryfall.io"||url.hostname==="api.scryfall.com"&&url.searchParams.get("format")==="image")
        return r.fulfill({path:require("node:path").resolve(__dirname,"../img/soul-warden-lg.webp"),contentType:"image/webp",headers:{"access-control-allow-origin":"*"}});
      // The background exact-printing/price lookup is deliberately offline
      // in this fixture. Return a deterministic API miss rather than an
      // aborted cross-origin request (WebKit can emit a timing-dependent
      // uncaught CORS error during navigation). Keep the pageerror gate.
      if(url.hostname==="api.scryfall.com"&&url.pathname.startsWith("/cards/")){
        // Explicit mock CORS contract for WebKit: avoid wildcard requested
        // headers/non-cacheable lookup responses while retaining a real 404.
        // Do not ignore any pageerror or bypass the production fetch path.
        const req=r.request();
        const requested=req.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma";
        const headers={"access-control-allow-origin":fixtureOrigin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":requested,"vary":"Origin, Access-Control-Request-Headers","cache-control":"no-store"};
        if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
        return r.fulfill({status:404,headers,contentType:"application/json",body:JSON.stringify({object:"error",status:404,code:"not_found",details:"Offline fixture"})});
      }
      return r.abort();
    });
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.log("DENSITY_OFFLINE_PAGEERROR",JSON.stringify({error:e.message,route:page.url(),recent:offlineTrace}));});
    page.setDefaultTimeout(12000);
    await page.goto(server.base+"#/cards");
    const grid=page.locator("#cres .directory-results.directory-grid").first(),trigger=page.getByRole("button",{name:"Grid view",exact:true});
    await grid.locator(".directory-card").first().waitFor();
    const compact=width<360?2:3;
    const columns=()=>grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length);
    const firstDensity=await grid.evaluate(readDensitySnapshot);
    // The data attribute is set before the asynchronous directory render
    // completes. Do not measure a stale/uncommitted grid or poll for the
    // expected answer. First enforce any already-committed actual geometry.
    if(hasCommittedDensity(firstDensity)){
     assert.equal(firstDensity.actualColumns,compact,"initial committed visible viewport "+width+" geometry "+JSON.stringify(firstDensity));
    }
    await page.waitForFunction(()=>document.readyState==="complete"&&document.querySelector("#cres")?.getAttribute("aria-busy")==="false");
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const initialDensity=await grid.evaluate(readDensitySnapshot);
    if(firstDensity.columns!==compact||firstDensity.actualColumns!==compact){
     console.log("DENSITY_INITIAL_LAYOUT_TRACE",JSON.stringify({first:firstDensity,committed:initialDensity}));
    }
    assert(hasCommittedDensity(initialDensity),"initial viewport "+width+" layout did not commit "+JSON.stringify(initialDensity));
    assert.equal(initialDensity.columns,compact,"initial independent viewport "+width+" density "+JSON.stringify(initialDensity));
    assert.equal(initialDensity.actualColumns,compact,"initial independent viewport "+width+" actual grid columns "+JSON.stringify(initialDensity));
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
    // Real bundled printing from the owner's recording: the scan has
    // white outside-corner backing, not a white printed card border.
    // Verify the actual wide mounted face, not only its computed radius.
    if(width===390){
     const sample=grid.locator('.directory-card-art img[src*="cards.scryfall.io"],.directory-card-art img[src*="api.scryfall.com"]').first();
     await sample.evaluate(async img=>{await img.decode();img.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});await new Promise(requestAnimationFrame);});
     const frame=sample.locator("xpath=..");
     const rimBefore=await frame.evaluate(el=>{const c=getComputedStyle(el);return [c.borderRadius,c.borderImageSource,c.boxShadow]});
     const rectBefore=await sample.boundingBox();
     const srcBefore=await sample.evaluate(img=>img.currentSrc);
     const corrected=await sample.screenshot({scale:"css",animations:"disabled"});
     // Reproduce the old fixed outer clipping on the SAME decoded node only.
     const previousRadius=await sample.evaluate(img=>{const r=img.style.borderRadius;img.style.borderRadius="0";return r});
     let uncorrected;
     try{uncorrected=await sample.screenshot({scale:"css",animations:"disabled"})}
     finally{await sample.evaluate((img,r)=>img.style.borderRadius=r,previousRadius)}
     const result=await page.evaluate(async ([oldPNG,newPNG])=>{
      const pixels=async data=>{
       const i=new Image();i.src="data:image/png;base64,"+data;await i.decode();
       const c=document.createElement("canvas");c.width=i.width;c.height=i.height;
       const ctx=c.getContext("2d");ctx.drawImage(i,0,0);return {width:i.width,height:i.height,data:ctx.getImageData(0,0,i.width,i.height).data};
      };
      const old=await pixels(oldPNG),now=await pixels(newPNG);
      const {width:w,height:h}=old;
      if(w!==now.width||h!==now.height)throw Error("clip changed image geometry");
      const rgb=(p,x,y)=>Array.from(p.data.subarray((y*w+x)*4,(y*w+x)*4+3));
      const bright=(p,x,y)=>Math.min(...rgb(p,x,y))>160;
      const rx=w*.046,ry=h*.034,corners=[];
      for(const right of [false,true])for(const bottom of [false,true]){
       let before=0,after=0;
       for(let x=0;x<rx;x++)for(let y=0;y<ry;y++){
        // Stay outside the physical corner curve by a full pixel to avoid
        // anti-aliasing at the boundary; the far exterior is dark matte.
        if(Math.hypot((x+.5-rx)/rx,(y+.5-ry)/ry)<1.08)continue;
        const px=right?w-1-x:x,py=bottom?h-1-y:y;
        if(bright(old,px,py))before++;
        if(bright(now,px,py))after++;
       }
       corners.push({before,after});
      }
      const points=[[Math.floor(w/2),2],[2,Math.floor(h/2)],[w-3,Math.floor(h/2)],[Math.floor(w/2),h-3],[Math.floor(w/2),Math.floor(h/2)]];
      return {corners,interiorUnchanged:points.every(([x,y])=>rgb(old,x,y).every((v,i)=>Math.abs(v-rgb(now,x,y)[i])<=2))};
     },[uncorrected.toString("base64"),corrected.toString("base64")]);
     assert(result.corners.every(c=>c.before>0&&c.after===0),JSON.stringify(result));
     assert(result.interiorUnchanged,"original card sides and face are not recolored or cropped");
     assert.deepEqual(await frame.evaluate(el=>{const c=getComputedStyle(el);return [c.borderRadius,c.borderImageSource,c.boxShadow]}),rimBefore);
     const rectAfter=await sample.boundingBox();
     assert.equal(rectAfter.width,rectBefore.width);assert.equal(rectAfter.height,rectBefore.height);
     assert.equal(await sample.evaluate(img=>img.currentSrc),srcBefore);
     console.log(name+" corner raster PASS "+JSON.stringify(result));
    }
    await grid.locator(".directory-card").first().tap();
    const viewer=page.locator(".viewer.browse-card-viewer");
    await viewer.waitFor();
    await viewer.locator('.slot:not(.side)[aria-hidden="false"] .slide').tap({force:true});
    await page.locator(".lb .lb-img").waitFor();
    await page.locator(".lb").getByRole("button",{name:"Close enlarged card"}).tap();
    await page.locator(".lb").waitFor({state:"detached"});
    await viewer.locator(".v-close").tap();
    await viewer.waitFor({state:"detached"});
    assert.equal(await columns(),1);
    await trigger.tap();await page.keyboard.press("Escape");await page.getByRole("menu").waitFor({state:"hidden"});
    await page.getByRole("button",{name:"List view",exact:true}).tap();await page.locator("#cres .directory-list").first().waitFor();
    await trigger.tap();await grid.waitFor();assert.equal(await columns(),1);
    await page.reload();await grid.waitFor();assert.equal(await columns(),1);
    await page.goto(server.base+"#/cards/commanders?view=catalog");
    await page.locator("[data-commander-tab=all]").first().click();
    await grid.locator(".directory-card").first().waitFor();
    await page.waitForFunction(()=>document.querySelector("#cres").getAttribute("aria-busy")==="false");
    assert.equal(await columns(),compact,"Commander preference starts separately");
    await pick("Two columns",2);
    assert.match(await grid.locator(".directory-card-art img").first().evaluate(img=>getComputedStyle(img).borderRadius),/4\.6%/,"Commander uses the same proportional scan clip");
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).prefs.commanderGridColumns),"2");
    await page.goto(server.base+"#/cards");await grid.waitFor();assert.equal(await columns(),1);
    // After the original density-only snapshot, pixel and persisted-route
    // assertions: opening a card scrolls it into view and can legitimately
    // append a paginated batch. Never interleave that with strict membership
    // checks intended to measure a density-only change.
    if(width===390)for(const [label,n] of [["Two columns",2],["Compact grid",3],["One column",1]]){
      await pick(label,n);
      const tile=grid.locator(".directory-card").first();
      await tile.scrollIntoViewIfNeeded();
      await tile.locator("img:not([hidden])").first().evaluate(img=>img.decode().catch(()=>{}));
      const opened=await tile.evaluate(button=>{
        button.click();
        const v=document.querySelector(".viewer.browse-card-viewer");
        const flight=document.querySelector(".decklist-shared-flight");
        return {mounted:!!v,flight:!!flight,count:document.querySelectorAll(".decklist-shared-flight").length};
      });
      assert(opened.mounted&&opened.flight&&opened.count===1,"decoded tile has one shared entrance at density "+n+": "+JSON.stringify(opened));
      await page.waitForFunction(()=>document.querySelector(".viewer.browse-card-viewer")&&!document.querySelector(".decklist-shared-flight"));
      const committed=await page.evaluate(()=>{
        const v=document.querySelector(".viewer.browse-card-viewer");
        v.querySelector(".v-close").click();
        const flight=document.querySelector(".decklist-shared-flight");
        return {inert:v.inert,pointer:getComputedStyle(v).pointerEvents,art:flight&&+getComputedStyle(flight).opacity,count:document.querySelectorAll(".decklist-shared-flight").length};
      });
      assert.deepEqual(committed,{inert:true,pointer:"none",art:1,count:1},"decoded tile has one shared return at density "+n);
      await page.locator(".viewer.browse-card-viewer").waitFor({state:"detached"});
      assert.equal(await columns(),n===3?compact:n);
    }
    // Test both New Releases galleries with the same dual-engine mobile
    // admission fixtures. Density must never rerender exact artwork/captions.
    await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
    for(const [kind,route,label,key] of [["preview","revealed","Preview","magicPreviewGridColumns"],["printing","printings","Printing","magicPrintingGridColumns"]]){
     await page.goto(server.base+"#/new/"+route);
     const galleries=page.locator(".magic-"+kind+"-results.directory-grid"),releaseGrid=galleries.first();
     const releaseTrigger=page.getByRole("button",{name:label+" grid view",exact:true});
     await releaseGrid.locator(".directory-card").first().waitFor();
     const releaseCompact=3; // Existing New Releases compact spacing is three columns even at 320px.
     const releaseColumns=()=>galleries.evaluateAll(els=>els.map(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length));
     assert.ok((await releaseColumns()).every(n=>n===releaseCompact));
     // Scroll to the first card so its lazy scan has a chance to decode.
     const scan=releaseGrid.locator(".directory-card-art img:not([hidden])").first();
     await scan.scrollIntoViewIfNeeded();
     await scan.evaluate(img=>img.decode());
     const releaseImage=await scan.elementHandle(),src=await scan.evaluate(img=>img.currentSrc);
     const before=await galleries.locator(".directory-card").evaluateAll(els=>els.map(el=>[el.dataset.cxpick,el.querySelector(".directory-card-name")?.textContent]));
     const banner=kind==="preview"?await page.locator(".magic-preview-results.directory-grid").first().elementHandle():null;
     for(const [choice,n] of [["One column",1],["Two columns",2],["Compact grid",3],["Two columns",2]]){
      await releaseTrigger.tap();
      await page.getByRole("menuitemradio",{name:choice}).tap();
      await page.waitForFunction(([key,n])=>document.querySelector(".magic-screen #cres").dataset[key]===String(n),[key,n]);
      assert.ok((await releaseColumns()).every(count=>count===(n===3?releaseCompact:n)));
      assert.ok(await releaseImage.evaluate((img,src)=>img.isConnected&&img.complete&&img.naturalWidth>0&&img.currentSrc===src,src),"New Releases keeps the same decoded scan");
      assert.deepEqual(await galleries.locator(".directory-card").evaluateAll(els=>els.map(el=>[el.dataset.cxpick,el.querySelector(".directory-card-name")?.textContent])),before);
      assert.ok(await scan.evaluate(img=>Math.abs(img.offsetWidth/img.offsetHeight-146/204)<.035));
      if(banner)assert.ok(await banner.evaluate(el=>el.isConnected));
     }
     assert.equal(await page.evaluate(key=>JSON.parse(localStorage.ec5).prefs[key],key),"2");
     await page.getByRole("button",{name:label+" list view",exact:true}).tap();
     await page.locator(".magic-"+kind+"-results.directory-list").first().waitFor();
     await releaseTrigger.tap();await releaseGrid.waitFor();
     assert.ok((await releaseColumns()).every(n=>n===2));
     await page.reload();await releaseGrid.waitFor();
     assert.ok((await releaseColumns()).every(n=>n===2));
     if(width===390){
      const tile=releaseGrid.locator(".directory-card").first();
      await tile.scrollIntoViewIfNeeded();
      await tile.locator("img:not([hidden])").first().evaluate(img=>img.decode());
      await tile.evaluate(button=>button.click());
      await page.waitForFunction(()=>document.querySelector(".viewer.browse-card-viewer")&&!document.querySelector(".decklist-shared-flight"));
      const committed=await page.evaluate(()=>{
        const v=document.querySelector(".viewer.browse-card-viewer");v.querySelector(".v-close").click();
        const flight=document.querySelector(".decklist-shared-flight");
        return {inert:v.inert,pointer:getComputedStyle(v).pointerEvents,art:flight&&+getComputedStyle(flight).opacity};
      });
      assert.deepEqual(committed,{inert:true,pointer:"none",art:1},kind+" shares artwork-only return");
      await page.locator(".viewer.browse-card-viewer").waitFor({state:"detached"});
     }
     // Leave the preview preference distinct, and verify the unaffected tab.
     if(kind==="preview"){
      await releaseTrigger.tap();await page.getByRole("menuitemradio",{name:"One column"}).tap();
      await page.getByRole("tab",{name:"Commander Precons"}).tap();
      await page.locator(".precon-release").first().waitFor();
      assert.equal(await page.locator("[data-directory-grid-density]").count(),0);
     }
    }
    assert.deepEqual(await page.evaluate(()=>{const p=JSON.parse(localStorage.ec5).prefs;return [p.cxGridColumns,p.commanderGridColumns,p.magicPreviewGridColumns,p.magicPrintingGridColumns]}),["1","2","1","2"]);
    await page.goto(server.base+"#/new/revealed");
    await page.locator(".magic-preview-results.directory-grid").first().waitFor();
    assert.equal(await page.locator(".magic-preview-results.directory-grid").first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),1);
    console.log(name+" "+width+" PASS: New Releases preview/printing densities, mounted scan and caption identity, persistence, independent preferences and unchanged product tab");
    assert.deepEqual(errors,[]);
    console.log(name+" "+width+" PASS: single/two/compact grids, decoded image identity, card proportions/order, escape, list return, reload and independent Commander density");
   }finally{await context.close()}
  }
 }finally{try{await browser.close()}finally{await Promise.all(servers.map(server=>server.close()))}}
})().catch(e=>{console.error(e);process.exitCode=1});
