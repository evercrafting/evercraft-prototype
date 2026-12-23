const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const server=await serveHomeScreen(()=>path.resolve(__dirname,".."));
  let browser;
  try{
    browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
    const device=wk?"iPhone 13":"Pixel 7",context=await browser.newContext({...devices[device],serviceWorkers:"block"});
    await useLocalLibrary(context,"Decklist zoom reveal QA");
    await context.route(url=>url.origin!==new URL(server.base).origin,route=>new URL(route.request().url()).hostname==="cards.scryfall.io"?
      route.fulfill({path:path.resolve(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"}):route.abort());
    const page=await context.newPage(),errors=[];
    page.setDefaultTimeout(20000);page.on("pageerror",e=>errors.push(e.message));
    await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
    const tile=page.locator("#g-sol-ring > .open"),viewer=page.locator(".viewer"),lb=page.locator(".lb");
    for(let attempt=0;;attempt++){
      try{await tile.waitFor();await tile.scrollIntoViewIfNeeded();break;}
      catch(error){if(attempt>=3||!/not attached to the DOM/.test(error.message))throw error;}
    }
    await page.waitForFunction(()=>document.querySelector("#g-sol-ring .cardimg")?.naturalWidth);
    // Observe the real two-frame decoded-art handoff, including the exact
    // moment the settled slide becomes visible while the flying canvas exists.
    await page.evaluate(()=>{
      window.rimHandoff=[];
      window.openScrimTiming=null;window.openSideDirections=[];
      const observer=new MutationObserver(()=>{
        const v=document.querySelector(".viewer"),flight=v?.querySelector(".decklist-shared-flight"),card=v?.querySelector(".slot:not(.side) .slide");
        if(!flight||!card)return;
        const shade=v.querySelector(".scrim").getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined));
        if(shade)window.openScrimTiming=shade.effect.getTiming().duration;
        if(!window.openSideDirections.length){
          window.openSideDirections=[...v.querySelectorAll(".slot.side")].map(slot=>{
            const motion=slot.querySelector(".slide").getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform?.includes("translate3d")));
            const start=motion?.effect.getKeyframes()[0]?.transform;
            return [Math.sign(new DOMMatrixReadOnly(getComputedStyle(slot).transform).m41),Math.sign(parseFloat(start?.match(/translate3d\(([-.\d]+)/)?.[1]))];
          });
        }
        if(!card.classList.contains("decklist-shared-art-hidden"))
          window.rimHandoff.push({landed:getComputedStyle(card).boxShadow,moving:getComputedStyle(flight).boxShadow});
      });
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});
      window.stopRimObserver=()=>observer.disconnect();
    });
    await tile.tap();await viewer.waitFor();
    await page.waitForFunction(()=>!document.querySelector(".decklist-shared-flight"));
    const handoff=await page.evaluate(()=>{window.stopRimObserver();return {samples:window.rimHandoff,shade:window.openScrimTiming,side:window.openSideDirections};});
    assert.equal(handoff.shade,95,"the full-screen deck blur settles before the card lands");
    assert(handoff.samples.length>0,"sample actual overlapping bitmap and destination");
    assert(handoff.side.length>=2&&handoff.side.every(([direction,travel])=>direction===travel),"even offscreen neighbors enter from their own edge: "+JSON.stringify(handoff.side));
    for(const sample of handoff.samples){
      assert.equal(sample.landed,"none","the destination cannot paint a second outline during handoff");
      assert.match(sample.moving,/rgba\(255,\s*255,\s*255,\s*0\.22\)/,"the moving card still owns its approved outline");
    }
    const center=viewer.locator(".slot:not(.side) .slide").first();
    assert.match(await center.evaluate(el=>getComputedStyle(el).boxShadow),/rgba\(255,\s*255,\s*255,\s*0\.22\)/,"settled card has the original rim");
    const counter=viewer.locator(".v-count"),rect=await counter.boundingBox();
    assert(rect?.width>12&&rect.height>8);
    await page.evaluate(()=>{window.originalDecklist=document.querySelector("#listmain");window.originalViewer=document.querySelector(".viewer");});
    async function shot(){return PNG.sync.read(await page.screenshot({scale:"css"}));}
    function delta(a,b,box){
      let sum=0,n=0;
      for(let y=Math.ceil(box.y+2);y<Math.floor(box.y+box.height-2);y++)
        for(let x=Math.ceil(box.x+2);x<Math.floor(box.x+box.width-2);x++){
          if(x<0||y<0||x>=a.width||y>=a.height||x>=b.width||y>=b.height)continue;
          for(let c=0;c<3;c++){sum+=Math.abs(a.data[4*(y*a.width+x)+c]-b.data[4*(y*b.width+x)+c]);n++;}
        }
      assert(n>60);return sum/n;
    }
    const before=await shot();
    const panelRect=await viewer.locator("#vname").boundingBox();
    const detailGlass=await viewer.locator(".card-detail-panel").evaluate(el=>getComputedStyle(el,"::before").backdropFilter);
    assert.match(detailGlass,/blur\(12px\)/);
    async function assertRestored(label){
      // Wait for the history callback and another paint, not merely removal
      // of the fullscreen node. The old callback could hide the content again.
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const restored=await viewer.evaluate(v=>({
        opacity:+getComputedStyle(v.querySelector(".v-content")).opacity,
        inert:v.inert,center:getComputedStyle(v.querySelector(".slot:not(.side) .slide")).visibility,
        hidden:v.querySelectorAll(".lb-shared-source-hidden").length,
        history:!!history.state?.lb
      }));
      assert.deepEqual(restored,{opacity:1,inert:false,center:"visible",hidden:0,history:false},label);
      const after=await shot(),pixels=delta(before,after,rect),title=delta(before,after,panelRect);
      assert(pixels<8,label+" counter must remain painted after history completion: "+pixels);
      assert(title<8,label+" detail title must remain painted after history completion: "+title);
      assert.equal(await viewer.locator(".card-detail-panel").evaluate(el=>getComputedStyle(el,"::before").backdropFilter),detailGlass);
      console.log(device,label,"restored counter/title delta",pixels.toFixed(2),title.toFixed(2));
    }
    const open=async()=>{await center.tap({force:true});await lb.waitFor();await page.waitForFunction(()=>document.querySelector(".lb.in:not(.is-shared-moving)"));
      assert.equal(await viewer.locator(".card-detail-panel").evaluate(el=>getComputedStyle(el,"::before").backdropFilter),detailGlass,"nested fullscreen does not force the source glass into a different raster mode");};
    const state=()=>page.evaluate(()=>{
      const light=document.querySelector(".lb"),bg=light.querySelector(".lb-bg"),under=document.querySelector(".viewer .v-content");
      return {shade:+getComputedStyle(bg).opacity,under:+getComputedStyle(under).opacity,root:getComputedStyle(light).backgroundColor,
        zoom:light.dataset.zoom,stage:getComputedStyle(light.querySelector(".lb-stage")).transform,viewer:document.querySelector(".viewer")===window.originalViewer};
    });
    async function send(kind,offset,grip=false){
      await page.evaluate(({kind,offset,grip})=>{
        const light=document.querySelector(".lb"),node=light.querySelector(grip?".card-viewer-grip":".lb-img");
        if(kind==="pointerdown"){const b=node.getBoundingClientRect();window.zoomPull={x:b.left+b.width/2,y:b.top+b.height/2};}
        node.dispatchEvent(new PointerEvent(kind,{bubbles:true,cancelable:true,pointerType:"touch",pointerId:13,isPrimary:true,
          clientX:window.zoomPull.x,clientY:window.zoomPull.y+offset}));
      },{kind,offset,grip});
      if(kind==="pointermove")await page.evaluate(()=>new Promise(requestAnimationFrame));
    }
    await open();
    assert.equal((await state()).root,"rgba(0, 0, 0, 0)");
    assert.equal((await state()).shade,1);assert.equal((await state()).under,0);
    await send("pointerdown",0);await send("pointermove",38);
    const mid=await state();assert(mid.shade>.4&&mid.shade<.6&&mid.under>.4&&mid.under<.6,JSON.stringify(mid));
    await send("pointercancel",38);
    await page.waitForFunction(()=>+getComputedStyle(document.querySelector(".lb-bg")).opacity>.99&&getComputedStyle(document.querySelector(".lb-stage")).transform==="none");
    assert.equal((await state()).under,0);
    await send("pointerdown",0);await send("pointermove",76);
    const reveal=await state();assert.equal(reveal.shade,0);assert.equal(reveal.under,1);assert(reveal.viewer);
    const held=await shot(),pixels=delta(before,held,rect);
    assert(pixels<8,"regular viewer counter must already have its normal painted pixels while the finger is held: "+pixels);
    console.log(device,"held swipe counter raster delta",pixels.toFixed(2));
    await send("pointermove",145);await send("pointerup",145);
    await lb.waitFor({state:"detached"});await page.waitForFunction(()=>!history.state?.lb);
    await assertRestored("fullscreen return");
    assert.equal(await viewer.evaluate(el=>el===window.originalViewer),true);
    // X close also clears the entire matte before the same decoded bitmap lands.
    await open();
    const close=await page.evaluate(()=>{
      const l=document.querySelector(".lb"),img=l.querySelector(".lb-img"),bg=l.querySelector(".lb-bg"),under=document.querySelector(".viewer .v-content");
      l.querySelector(".lb-x").click();
      const art=img.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform!==undefined));
      const fade=bg.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined));
      const surface=under.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined));
      const duration=[art,fade,surface].map(a=>a?.effect.getTiming().duration);
      for(const a of [art,fade,surface]){a.pause();a.currentTime=110;}
      const result={duration,shade:+getComputedStyle(bg).opacity,under:+getComputedStyle(under).opacity,root:getComputedStyle(l).backgroundColor,art:img.isConnected};
      for(const a of [fade,surface,art])a.finish();
      return result;
    });
    assert.deepEqual(close.duration.map(Math.round),[175,95,95]);assert.equal(close.shade,0);assert.equal(close.under,1);assert(close.art);
    assert.equal(close.root,"rgba(0, 0, 0, 0)");
    await lb.waitFor({state:"detached"});await page.waitForFunction(()=>!history.state?.lb);
    await assertRestored("fullscreen return");
    // Pinch/zoom keeps the solid matte while panning. Its grab handle always
    // admits a direct downward return, without sacrificing image panning.
    await open();
    await page.evaluate(()=>{
      const l=document.querySelector(".lb"),i=l.querySelector(".lb-img"),b=i.getBoundingClientRect();
      const x=b.left+b.width/2,y=b.top+b.height/2;
      l.dispatchEvent(new WheelEvent("wheel",{bubbles:true,cancelable:true,clientX:x,clientY:y,deltaY:-420}));
    });
    assert(+await lb.getAttribute("data-zoom")>1.4);
    assert.equal((await state()).shade,1);
    await send("pointerdown",0,true);await send("pointermove",76,true);
    assert.equal((await state()).shade,0);assert.equal((await state()).under,1);
    await send("pointermove",145,true);await send("pointerup",145,true);
    await lb.waitFor({state:"detached"});await page.waitForFunction(()=>!history.state?.lb);
    await assertRestored("fullscreen return");
    assert.equal(await viewer.evaluate(el=>el===window.originalViewer),true);
    // Native history Back must also keep one swipe / one detail return.
    await open();
    await page.evaluate(()=>history.back());
    await lb.waitFor({state:"detached"});await page.waitForFunction(()=>!history.state?.lb);
    await assertRestored("native Back return");
    // A deliberately held Decklist pull exposes a sharp deck with zero
    // ghost title, price, arrows or next/previous cards over the grid.
    async function regularTouch(type,offset){
      await page.evaluate(({type,offset})=>{
        const node=document.querySelector(".viewer .card-viewer-grip");
        if(type==="touchstart"){const b=node.getBoundingClientRect();window.regularStart={x:b.left+b.width/2,y:b.top+b.height/2};}
        const point={identifier:57,clientX:window.regularStart.x,clientY:window.regularStart.y+offset};
        const event=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperties(event,{touches:{value:/end|cancel/.test(type)?[]:[point]},changedTouches:{value:[point]}});
        node.dispatchEvent(event);
      },{type,offset});
      if(type==="touchmove")await page.evaluate(()=>new Promise(requestAnimationFrame));
    }
    await regularTouch("touchstart",0);await regularTouch("touchmove",76);
    const pulled=await viewer.evaluate(v=>({
      shade:+getComputedStyle(v.querySelector(".scrim")).opacity,
      detail:+getComputedStyle(v.querySelector("#vinfo")).opacity,
      sides:[...v.querySelectorAll(".slot.side .slide,.v-arrow")].every(e=>{const r=e.getBoundingClientRect();return r.right<=1||r.left>=innerWidth-1;})
    }));
    assert.deepEqual(pulled,{shade:0,detail:0,sides:true},"a fully revealed deck has no ghost previews or detail chrome");
    await regularTouch("touchcancel",76);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector(".viewer .v-content")).transform==="none");
    await assertRestored("cancelled regular pull");
    // Decklist closes with the same early backdrop/chrome clock.
    const regular=await page.evaluate(()=>{
      const v=document.querySelector(".viewer"),bg=v.querySelector(".scrim"),panel=v.querySelector("#vinfo"),filter=getComputedStyle(bg).backdropFilter;
      v.querySelector(".v-close").click();
      const flight=v.querySelector(".decklist-shared-flight");
      const a=flight?.getAnimations()[0],b=bg.getAnimations()[0],c=panel.getAnimations()[0],duration=[a,b,c].map(x=>x?.effect.getTiming().duration);
      const sides=[...v.querySelectorAll(".slot.side .slide,.v-arrow")];
      const sideAnimations=sides.map(el=>el.getAnimations().find(x=>x.effect.getKeyframes().some(k=>k.transform!==undefined)));
      for(const x of [a,b,c,...sideAnimations]){x.pause();x.currentTime=110;}
      const clear=sides.every(el=>{const r=el.getBoundingClientRect();return r.right<=1||r.left>=innerWidth-1;});
      const result={duration,shade:+getComputedStyle(bg).opacity,panel:+getComputedStyle(panel).opacity,filter,afterFilter:getComputedStyle(bg).backdropFilter,clear,sideTimes:sideAnimations.map(x=>x.effect.getTiming().duration)};
      for(const x of [b,c,...sideAnimations,a])x.finish();
      return result;
    });
    assert.deepEqual(regular.duration,[175,95,95]);assert.equal(regular.shade,0);assert.equal(regular.panel,0);
    assert(regular.clear,"no floating previews after the scrim has cleared");assert(regular.sideTimes.every(ms=>ms===95));
    assert.equal(regular.filter,regular.afterFilter);assert.match(regular.filter,/blur\(22px\)/);
    await viewer.waitFor({state:"detached"});await page.waitForFunction(()=>!location.hash.includes("/c/"));
    assert.equal(await page.locator("#listmain").evaluate(el=>el===window.originalDecklist),true);
    assert.equal(await page.locator(".lb-shared-source-hidden,.decklist-shared-source-hidden").count(),0);
    assert.deepEqual(errors,[]);console.log(device,"PASS: actual returned counter pixel delta",pixels.toFixed(2),"cancel, swipe, X, zoomed grip, equal Decklist timings and exact source");await context.close();
  }finally{await browser?.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
