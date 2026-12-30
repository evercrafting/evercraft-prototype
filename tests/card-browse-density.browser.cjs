const assert=require("node:assert/strict");
const {validateSheetRasterControls}=require("./support/sheet-raster-controls.cjs");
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
    const initialDensity=await grid.evaluate(el=>({
     columns:getComputedStyle(el).gridTemplateColumns.split(" ").length,
     saved:JSON.parse(localStorage.ec5).prefs?.cxGridColumns??null,
     rendered:document.querySelector("#cres")?.dataset.directoryGridColumns??null
    }));
    assert.equal(initialDensity.columns,compact,"initial independent viewport "+width+" density "+JSON.stringify(initialDensity));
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
    async function sheetOcclusion(){
      const sheet=page.locator(".cdsheet");
      const sheetNode=await sheet.elementHandle(),artNode=await page.locator(".discovery-shared-flight").elementHandle();
      const getPose=()=>page.evaluate(({sheet,art})=>{
        const bg=sheet.previousElementSibling;
        if(document.querySelector(".cdsheet")!==sheet||document.querySelector(".discovery-shared-flight")!==art||
           !sheet.isConnected||!art.isConnected||!bg)throw Error("raster pose lost its original sheet/artwork node");
        const box=node=>{const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
        const pose=node=>{const c=getComputedStyle(node);return {box:box(node),opacity:c.opacity,visibility:c.visibility,transform:c.transform}};
        const c=getComputedStyle(sheet);
        const covers=[...document.querySelectorAll("#app>.bar[data-shell-chrome=primary],#app>.primary-header-frost,#app>.ec-fg-paint-plane>.primary-header-frost")]
          .filter(node=>getComputedStyle(node).display!=="none").map(box).filter(r=>r[2]>0&&r[3]>0);
        const header=covers.length?{left:Math.floor(Math.min(...covers.map(r=>r[0]))),
          top:Math.floor(Math.min(...covers.map(r=>r[1]))),
          right:Math.ceil(Math.max(...covers.map(r=>r[0]+r[2]))),
          bottom:Math.ceil(Math.max(...covers.map(r=>r[1]+r[3])))}:null;
        return {sheet:pose(sheet),art:pose(art),scrim:pose(bg),header,
          // The actual card rim extends past its rect. Keep a conservative
          // guard around the known 22px blur, never admit drift inside it.
          protectedTop:Math.floor(Math.min(sheet.getBoundingClientRect().top,art.getBoundingClientRect().top-32)),
          sheetPaintContained:c.boxShadow==="none"&&["hidden","clip"].includes(c.overflowX)&&["hidden","clip"].includes(c.overflowY),
          scroll:sheet.querySelector(".sheet-scroll")?.scrollTop,flightCount:document.querySelectorAll(".discovery-shared-flight").length};
      },{sheet:sheetNode,art:artNode});
      const nextPaint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await nextPaint();
      const intended=await getPose();
      // The held gesture/WAAPI pose is already established and must not move.
      // Resolve the actual paint sources before the first (cold) exposure:
      // decoded visible images, fonts and pending animation readiness. This
      // is not a warm-up screenshot or a tolerance for cold pixels; retain
      // all five captures and every original full-viewport/exact control.
      const readiness=await page.evaluate(async ()=>{
        const animations=document.getAnimations();
        const pendingAtStart=animations.filter(a=>a.pending).length;
        const images=[...document.images].filter(i=>{
          const r=i.getBoundingClientRect(),c=getComputedStyle(i);
          return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&c.visibility==="visible";
        });
        const incompleteAtStart=images.filter(i=>!i.complete||!i.naturalWidth).length;
        const fontsAtStart=document.fonts.status;
        await Promise.all([...animations.map(a=>a.ready),...images.map(i=>i.decode()),document.fonts.ready]);
        return {pendingAtStart,incompleteAtStart,fontsAtStart,pendingAfter:animations.filter(a=>a.pending).length,images:images.length,decoded:images.every(i=>i.complete&&i.naturalWidth>0),fontsAfter:document.fonts.status};
      });
      assert.equal(readiness.pendingAfter,0,"Web Animations hold is ready");
      assert(readiness.decoded&&readiness.fontsAfter==="loaded","paint sources are decoded");
      await nextPaint();
      assert.deepEqual(await getPose(),intended,"independent readiness must preserve the exact held pose");
      console.log("CARD_SHEET_PAINT_READINESS",JSON.stringify(readiness));
      assert.equal(+intended.sheet.opacity,0,"at the first sampled pose the sheet must already paint zero");
      assert.equal(intended.sheet.visibility,"hidden");
      assert.equal(intended.flightCount,1);
      async function shot(){
        assert.deepEqual(await getPose(),intended,"actual held sheet/art/matte pose changed before raster capture");
        const image=await page.screenshot({scale:"css"});
        assert.deepEqual(await getPose(),intended,"actual held sheet/art/matte pose changed during raster capture");
        return image;
      }
      const cold=await shot();
      await nextPaint();
      const reference=await shot();
      await nextPaint();
      const repeat=await shot();
      const prior=await sheet.evaluate(node=>[node.style.getPropertyValue("clip-path"),node.style.getPropertyPriority("clip-path")]);
      let noSheet;
      try{
        await sheet.evaluate(node=>node.style.setProperty("clip-path","inset(100%)","important"));
        await nextPaint();noSheet=await shot();
      }finally{
        await sheet.evaluate((node,[value,priority])=>value?node.style.setProperty("clip-path",value,priority):node.style.removeProperty("clip-path"),prior);
      }
      await nextPaint();
      const restored=await shot();
      const raster=await page.evaluate(async ([a,b,c,d,e])=>{
        const pixels=async data=>{
          const img=new Image();img.src="data:image/png;base64,"+data;await img.decode();
          const canvas=document.createElement("canvas");canvas.width=img.width;canvas.height=img.height;
          const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);
          return {w:img.width,h:img.height,p:ctx.getImageData(0,0,img.width,img.height).data};
        };
        const cold=await pixels(a),before=await pixels(b),after=await pixels(c),repeat=await pixels(d),restored=await pixels(e);
        const compare=(before,after)=>{
          if(before.w!==after.w||before.h!==after.h)throw Error("different raster geometry");
          let count=0,sum=0,changed=0,minX=before.w,minY=before.h,maxX=-1,maxY=-1;
          let exactChanged=0,exMinX=before.w,exMinY=before.h,exMaxX=-1,exMaxY=-1;
          for(let i=0;i<before.p.length;i+=4){
            const d=Math.max(Math.abs(before.p[i]-after.p[i]),Math.abs(before.p[i+1]-after.p[i+1]),Math.abs(before.p[i+2]-after.p[i+2]));
            const x=(i/4)%before.w,y=Math.floor(i/4/before.w);
            count++;sum+=d;
            if(d>3){changed++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
            if(d>0||before.p[i+3]!==after.p[i+3]){exactChanged++;exMinX=Math.min(exMinX,x);exMinY=Math.min(exMinY,y);exMaxX=Math.max(exMaxX,x);exMaxY=Math.max(exMaxY,y);}
          }
          return {count,mean:sum/count,changed:changed/count,changedBounds:[minX,minY,maxX,maxY],exactChanged,exactBounds:[exMinX,exMinY,exMaxX,exMaxY]};
        };
        return {...compare(before,after),cold:compare(cold,before),unmodifiedRepeat:compare(before,repeat),restoredRepeat:compare(before,restored)};
      },[cold,reference,noSheet,repeat,restored].map(image=>image.toString("base64")));
      const calibration={cold:raster.cold,unmodifiedRepeat:raster.unmodifiedRepeat,restoredRepeat:raster.restoredRepeat,
        header:intended.header,protectedTop:intended.protectedTop,sheetPaintContained:intended.sheetPaintContained};
      const headerOnlyColdDrift=validateSheetRasterControls(calibration);
      console.log("CARD_SHEET_RASTER_CONTROL",JSON.stringify({engine:name,headerOnlyColdDrift,...calibration}));
      // Still compare the entire viewport of the actual held pose; keep the
      // existing thresholds at both interactive offsets and committed times.
      return {...raster,headerOnlyColdDrift};
    }
    if(width===390)for(const [label,n] of [["Two columns",2],["Compact grid",3],["One column",1]]){
      await pick(label,n);
      const tile=grid.locator(".directory-card").first();
      await tile.scrollIntoViewIfNeeded();
      const phase=await tile.evaluate(button=>{
       button.click();
       const sheet=document.querySelector(".cdsheet"),bg=sheet?.previousElementSibling,flight=document.querySelector(".discovery-shared-flight");
       const motion=flight?.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
       if(!motion)return null;
       const nodes=[bg,sheet,...sheet.querySelectorAll(":scope > .sheet-chrome,:scope > .sheet-scroll")];
       const layers=nodes.map(node=>node.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined)));
       const duration=motion.effect.getTiming().duration;
       const samples=[.12,.30,.42,.55,.75,.95].map(progress=>{
        for(const a of [motion,...layers]){a.pause();a.currentTime=duration*progress;}
        return [...nodes.map(node=>Number(getComputedStyle(node).opacity)),Number(getComputedStyle(flight).opacity)];
       });
       for(const a of [motion,...layers])a.finish();
       return {duration,durations:layers.map(a=>a.effect.getTiming().duration),samples};
      });
      assert(phase,"decoded tile has one shared entrance at density "+n);
      assert.deepEqual(phase.durations,Array(4).fill(phase.duration));
      for(const [shade,surface,chrome,details,face] of phase.samples)
       assert(face===1&&(Math.max(chrome,details)<.005||Math.min(shade,surface)>.995),JSON.stringify(phase));
      assert(phase.samples.some(([shade,surface,chrome,details])=>shade<.95&&surface<.95&&chrome<.005&&details<.005));
      assert(phase.samples.some(([shade,surface,chrome,details])=>shade>.995&&surface>.995&&chrome>.05&&details>.05));
      await page.waitForFunction(()=>!document.querySelector(".discovery-shared-flight"));
      if(n===3){
        // A real event sequence on the existing grip: a short canceled pull
        // must restore the same surface and controls, not accidentally commit.
        await page.evaluate(()=>{
          const grip=document.querySelector(".cdsheet .grab"),r=grip.getBoundingClientRect();
          window.sendCardDensityPull=(type,dy)=>{
            const touch={identifier:41,clientX:r.x+r.width/2,clientY:r.y+r.height/2+dy};
            const event=new Event(type,{bubbles:true,cancelable:true});
            Object.defineProperty(event,"touches",{value:type==="touchend"||type==="touchcancel"?[]:[touch]});
            Object.defineProperty(event,"changedTouches",{value:[touch]});
            grip.dispatchEvent(event);
          };
          window.qaPullRest=document.querySelector(".cdsheet").getBoundingClientRect().top;
          window.qaPullCard=document.querySelector("#cdimg").getBoundingClientRect().top;
          window.sendCardDensityPull("touchstart",0);window.sendCardDensityPull("touchmove",9);
          window.qaHeldArtwork=document.querySelector(".discovery-shared-flight");
        });
        for(const offset of [9,38]){
          if(offset!==9)await page.evaluate(offset=>window.sendCardDensityPull("touchmove",offset),offset);
          await page.waitForFunction(offset=>{
            const sheet=document.querySelector(".cdsheet"),art=document.querySelector(".discovery-shared-flight");
            return art&&art.getBoundingClientRect().top>=window.qaPullCard+offset-2&&
              +getComputedStyle(sheet).opacity===0&&getComputedStyle(sheet).visibility==="hidden"&&getComputedStyle(sheet).willChange==="opacity";
          },offset);
          const pullPose=await page.evaluate(()=>{
            const sheet=document.querySelector(".cdsheet"),art=document.querySelector(".discovery-shared-flight");
            return {same:art===window.qaHeldArtwork,delta:Math.abs(sheet.getBoundingClientRect().top-window.qaPullRest),
              count:document.querySelectorAll(".discovery-shared-flight").length,opacity:+getComputedStyle(sheet).opacity};
          });
          assert(pullPose.same&&pullPose.delta<2&&pullPose.count===1&&pullPose.opacity===0,JSON.stringify(pullPose));
          const raster=await sheetOcclusion();
          assert(raster.count>1000&&raster.mean<.5&&raster.changed<.01,"interactive sheet must be absent: "+JSON.stringify({engine:name,offset,...raster}));
          console.log("CARD_INTERACTIVE_SHEET_OCCLUSION",JSON.stringify({engine:name,offset,...raster}));
        }
        await page.evaluate(()=>window.sendCardDensityPull("touchcancel",38));
        const restored=()=>page.waitForFunction(()=>{
          const sheet=document.querySelector(".cdsheet");
          return sheet&&!sheet.dataset.dismissing&&!sheet.classList.contains("discovery-artwork-pull")&&!document.querySelector(".discovery-shared-flight")&&+getComputedStyle(sheet).opacity>.99&&(getComputedStyle(sheet).transform==="none"||Math.abs(new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42)<.5)&&getComputedStyle(sheet).visibility==="visible"&&+getComputedStyle(sheet.previousElementSibling).opacity>.99;
        });
        await restored();
        // A real Chromium touch sequence must keep delivering moves and
        // cancellation to the mounted gesture target despite hidden paint.
        // The synthetic event tests above also cover WebKit's same controller.
        if(name==="chromium"){
          const cdp=await context.newCDPSession(page);
          const grip=await page.locator(".cdsheet .grab").boundingBox();
          const x=Math.round(grip.x+grip.width/2),y=Math.round(grip.y+grip.height/2);
          const send=(type,dy)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchCancel"?[]:[{x,y:y+dy,id:1}]});
          await send("touchStart",0);await send("touchMove",12);await send("touchMove",30);
          await page.waitForFunction(()=>document.querySelector(".cdsheet")?.classList.contains("discovery-artwork-pull")&&document.querySelector(".discovery-shared-flight"));
          const firstMove=await page.locator(".discovery-shared-flight").boundingBox();
          await send("touchMove",48);
          await page.waitForFunction(top=>document.querySelector(".discovery-shared-flight")?.getBoundingClientRect().top>top+10,firstMove.y);
          await send("touchCancel",48);await restored();await cdp.detach();
        }
      }
      const exit=await page.evaluate(({hold,pull})=>{
        const sheet=document.querySelector(".cdsheet"),bg=sheet.previousElementSibling;
        if(pull){window.sendCardDensityPull("touchstart",0);window.sendCardDensityPull("touchmove",76);window.sendCardDensityPull("touchend",76);}
        else sheet.querySelector(".cdx").click();
        const flight=document.querySelector(".discovery-shared-flight");
        const motion=flight?.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
        if(!motion)return null;
        const nodes=[bg,sheet,...sheet.querySelectorAll(":scope > .sheet-chrome,:scope > .sheet-scroll")];
        const layers=nodes.map(node=>node.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined)));
        const duration=motion.effect.getTiming().duration;
        const committed={hidden:getComputedStyle(sheet).visibility==="hidden",inert:sheet.inert,pointer:getComputedStyle(sheet).pointerEvents,art:Number(getComputedStyle(flight).opacity)};
        const samples=[0,.08,.12,.25,.42,.55,.75,.95].map(progress=>{
          for(const a of [motion,...layers]){a.pause();a.currentTime=duration*progress;}
          return [...nodes.map(node=>Number(getComputedStyle(node).opacity)),Number(getComputedStyle(flight).opacity),document.querySelectorAll(".discovery-shared-flight").length];
        });
        if(hold){
          window.holdDensityCardFlight=progress=>{for(const a of [motion,...layers])a.currentTime=duration*progress;};
          window.finishDensityCardFlight=()=>{for(const a of [motion,...layers])a.finish();};
        }else for(const a of [motion,...layers])a.finish();
        return {duration,durations:layers.map(a=>a.effect.getTiming().duration),samples,committed};
      },{hold:n!==1,pull:n===3});
      assert(exit,"decoded tile has one shared return at density "+n);
      assert.deepEqual(exit.durations,Array(4).fill(exit.duration));
      assert.deepEqual(exit.committed,{hidden:true,inert:true,pointer:"none",art:1});
      for(const [shade,surface,chrome,details,face,count] of exit.samples)
        assert(face===1&&count===1&&Math.max(surface,chrome,details)<.005,JSON.stringify(exit));
      if(n!==3){
        assert(exit.samples[0][0]>.995,"tap return starts from captured full matte");
        assert(exit.samples.some(([shade])=>shade>.05&&shade<.95),"stationary matte actually fades");
      }
      if(n!==1){
        // Compare actual composed pixels immediately after committed tap/pull
        // and halfway through flight. Independently clip the ENTIRE sheet
        // to an empty paint region (including curved edge and pseudo-elements).
        // Keep the original box and compositor/backdrop topology: display:none
        // itself invalidates unrelated backdrop/scrollport rasters.
        for(const progress of [.08,.55]){
          await page.evaluate(progress=>window.holdDensityCardFlight(progress),progress);
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          const raster=await sheetOcclusion();
          assert(raster.count>1000&&raster.mean<.5&&raster.changed<.01,"entire outgoing sheet must be absent: "+JSON.stringify({engine:name,density:n,progress,...raster}));
          console.log("CARD_COMMITTED_SHEET_OCCLUSION",JSON.stringify({engine:name,progress,...raster}));
        }
        await page.evaluate(()=>window.finishDensityCardFlight());
      }
      await page.locator(".cdsheet").waitFor({state:"detached"});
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
      await page.waitForFunction(()=>document.querySelector(".cdsheet")&&!document.querySelector(".discovery-shared-flight"));
      const committed=await page.evaluate(()=>{
        const sheet=document.querySelector(".cdsheet");sheet.querySelector(".cdx").click();
        const flight=document.querySelector(".discovery-shared-flight");
        return {hidden:getComputedStyle(sheet).visibility==="hidden",inert:sheet.inert,art:flight&&+getComputedStyle(flight).opacity};
      });
      assert.deepEqual(committed,{hidden:true,inert:true,art:1},kind+" shares artwork-only return");
      await page.locator(".cdsheet").waitFor({state:"detached"});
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
