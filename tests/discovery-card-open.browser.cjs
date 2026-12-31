const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const server=await serveHomeScreen(()=>path.resolve(__dirname,".."));
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const device of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
      await useLocalLibrary(context,"Discovery open QA");
      await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
        return new URL(route.request().url()).hostname==="cards.scryfall.io"
          ?route.fulfill({path:path.resolve(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"}):route.continue();
      });
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(15000);
      page.on("pageerror",error=>errors.push(error.message));
      for(const surface of [
        {name:"Home",hash:"#/home",tile:".home-commander-grid [data-a='commander-discover-detail']"},
        {name:"Discover",hash:"#/cards/commanders?view=catalog",tile:"[data-a='commander-discover-detail']"},
        {name:"Recently Released",hash:"#/cards",tile:'[data-release-group="directory"] button'},
        {name:"Directory",hash:"#/cards",tile:"[data-cxpick]"},
        ...["grid","list"].map(layout=>({name:"Upcoming Cards "+layout,hash:"#/cards",tile:'[data-release-group="directory"] [data-cxpick]',tab:"#directory-tab-upcoming",layout:'[data-a="cxlayout"][data-v="'+layout+'"]'})),
        ...["grid","list"].map(layout=>({name:"Recently Revealed "+layout,hash:"#/new/previews",tile:'[data-release-group="previews"] [data-cxpick]',layout:'[data-a="magic-preview-layout"][data-v="'+layout+'"]'})),
        ...["grid","list"].map(layout=>({name:"Directory New Printings "+layout,hash:"#/cards",tile:'[data-release-group="directory"] [data-cxpick]',tab:"#directory-tab-printings",layout:'[data-a="cxlayout"][data-v="'+layout+'"]'})),
        ...["grid","list"].map(layout=>({name:"Explore New Printings "+layout,hash:"#/new/printings",tile:'[data-release-group="printings"] [data-cxpick]',layout:'[data-a="magic-printing-layout"][data-v="'+layout+'"]'}))
      ]){
      await page.goto(server.base+surface.hash,{waitUntil:"domcontentloaded"});
      if(surface.tab)await page.locator(surface.tab).tap();
      if(surface.layout){const control=page.locator(surface.layout);if(await control.getAttribute("aria-pressed")!=="true")await control.tap();}
      await page.waitForFunction(sel=>document.querySelector(sel+" img")?.naturalWidth,surface.tile);
      const tile=page.locator(surface.tile).first();
      for(let attempt=0;;attempt++){
        try{await tile.scrollIntoViewIfNeeded();break;}
        catch(error){if(attempt>=3||!/not attached to the DOM/.test(error.message))throw error;
          await page.waitForFunction(sel=>document.querySelector(sel+" img")?.naturalWidth,surface.tile);}
      }
      await page.waitForFunction(sel=>{
        const img=document.querySelector(sel+" img");
        const box=img?.getBoundingClientRect();
        return !!(img?.naturalWidth&&box&&box.width>2&&box.height>2);
      },surface.tile);
      await page.evaluate(()=>{
        window.openMarks=[];window.declaredStart=null;window.inputAt=null;window.flightAt=null;window.tappedSource=null;
        const native=Element.prototype.animate;
        window.restoreDiscoveryAnimate=()=>{Element.prototype.animate=native;};
        Element.prototype.animate=function(frames,options){
          if(this.classList.contains("discovery-shared-flight")&&!window.declaredStart){
            window.flightAt=performance.now();
            const m=new DOMMatrixReadOnly(frames[0].transform);
            window.declaredStart={x:parseFloat(this.style.left)+m.m41,y:parseFloat(this.style.top)+m.m42,
              width:parseFloat(this.style.width)*m.m11,height:parseFloat(this.style.height)*m.m22};
          }
          return native.call(this,frames,options);
        };
        const snap=()=>{
          const sheet=document.querySelector(".cdsheet");
          if(!sheet)return;
          const flight=document.querySelector(".discovery-shared-flight");
          const card=sheet.querySelector("#cdimg");
          const bg=sheet.previousElementSibling;
          const r=flight?.getBoundingClientRect(),dest=card.getBoundingClientRect();
          const target=flight&&{x:parseFloat(flight.style.left),y:parseFloat(flight.style.top),w:parseFloat(flight.style.width),h:parseFloat(flight.style.height)};
          window.openMarks.push({
            time:performance.now(),panelOpacity:Number(getComputedStyle(sheet).opacity),target,dest:{x:dest.x,y:dest.y,w:dest.width,h:dest.height},
            visible:!!r&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth,
            anim:getComputedStyle(sheet).animationName,
            flight:!!flight,
            rim:flight&&getComputedStyle(flight).boxShadow,
            headerRetained:!window.beforeHeader||window.beforeHeader.isConnected,
            headerPaint:document.querySelector("#app > .bar")&&getComputedStyle(document.querySelector("#app > .bar")).backgroundColor,
            width:flight?flight.getBoundingClientRect().width:card.getBoundingClientRect().width,
            bg:getComputedStyle(bg).backgroundColor,
            blur:getComputedStyle(bg).backdropFilter||getComputedStyle(bg).webkitBackdropFilter||"none",
            type:!!sheet.querySelector(".tl2")?.textContent,
            title:!!sheet.querySelector(".card-panel-name")?.textContent,
            cart:!!sheet.querySelector("#cdtcg:not([hidden])"),
            prints:sheet.querySelectorAll("#cdstrip [data-cdp]").length
          });
        };
        document.addEventListener("click",event=>{
          window.inputAt=performance.now();
          // Playwright/WebKit may scroll a partially visible button just
          // before dispatching the actual tap. Sample the physical source at
          // event capture, not the earlier automation bounding box.
          const image=event.target.closest("[data-cxpick],[data-a='commander-discover-detail']")?.querySelector("img");
          const r=image?.getBoundingClientRect();
          if(r)window.tappedSource={x:r.x,y:r.y,width:r.width,height:r.height};
          window.beforeHeader=document.querySelector(".primary-header-frost");
          const header=document.querySelector("#app > .bar");
          window.beforeHeaderPaint=header&&getComputedStyle(header).backgroundColor;
          const start=performance.now();
          const tick=()=>{snap();if(performance.now()-start<800)requestAnimationFrame(tick);};
          requestAnimationFrame(tick);
        },{capture:true,once:true});
      });
      await tile.tap();
      await page.locator(".cdsheet").waitFor();
      await page.waitForFunction(()=>!document.querySelector(".discovery-shared-flight"));
      const {marks,declaredStart,tappedSource,inputToFlight}=await page.evaluate(()=>{
        window.restoreDiscoveryAnimate();
        return {marks:window.openMarks,declaredStart:window.declaredStart,tappedSource:window.tappedSource,inputToFlight:window.flightAt-window.inputAt};
      });
      const flying=marks.filter(row=>row.flight);
      const gaps=flying.slice(1).map((row,i)=>row.time-flying[i].time).sort((a,b)=>a-b);
      console.log("CARD_MOTION_SAMPLE",JSON.stringify({device,engine:wk?"webkit":"chromium",surface:surface.name,
        inputToFlight:Math.round(inputToFlight*10)/10,frames:flying.length,
        medianMs:gaps.length?gaps[Math.floor(gaps.length/2)]:null,p95Ms:gaps.length?gaps[Math.min(gaps.length-1,Math.floor(gaps.length*.95))]:null,
        gapsOver25:gaps.filter(x=>x>25).length}));
      assert(Number.isFinite(inputToFlight)&&inputToFlight>=0,"Open is handled in the tap task");
      assert(flying.length,device+" "+surface.name+" grow flight missing");
      // The first virtual rAF may occur after movement has begun (especially
      // WebKit under load). Assert the actual WAAPI start rather than timing
      // the scheduling of the observer; retain real frame and landing checks.
      assert(declaredStart&&tappedSource,device+" "+surface.name+" initial keyframe/source missing");
      for(const axis of ["x","y","width","height"])
        assert(Math.abs(declaredStart[axis]-tappedSource[axis])<8,JSON.stringify({surface:surface.name,axis,declaredStart,tappedSource}));
      for(const frame of flying){
        assert(frame.width>=Math.min(tappedSource.width,frame.dest.w)-3&&frame.width<=Math.max(tappedSource.width,frame.dest.w)+3,JSON.stringify(frame));
      }
      assert(marks.every(row=>row.anim==="none"),surface.name+" detail must not slide up as a sheet");
      assert(flying.every(row=>/rgba\(255,\s*255,\s*255,\s*0\.22\)/.test(row.rim)),"the thin rim remains attached to the flying card");
      assert(flying.every(row=>row.headerRetained),"header material must not be detached during the card motion");
      assert(flying.every(row=>row.visible),"Flight vanished outside the viewport: "+surface.name);
      for(const axis of ["x","y","w","h"]){
        assert(Math.abs(flying[0].target[axis]-flying[0].dest[axis])<2,JSON.stringify({surface:surface.name,axis,flight:flying[0]}));
      }
      const landed=marks.at(-1);
      // Uncatalogued new printings can have no Oracle type until the exact API
      // request succeeds; never invent a type on the initial frame.
      assert(landed.title&&landed.cart&&landed.prints>=1,JSON.stringify(landed));
      if(!surface.name.includes("New Printings"))assert(landed.type,JSON.stringify(landed));
      assert.match(landed.bg,/rgba\(0,\s*0,\s*0,\s*0\.8\)/);
      const settledBlur=await page.locator(".sheet-bg").evaluate(el=>getComputedStyle(el).backdropFilter||getComputedStyle(el).webkitBackdropFilter);
      assert.match(settledBlur,/blur\(22px\)/);
      const rim=await page.locator("#cdimg").evaluate(el=>getComputedStyle(el).boxShadow);
      assert.match(rim,/rgba\(255,\s*255,\s*255,\s*0\.22\)/);
      const clip=await page.evaluate(async()=>{
        const sheet=document.querySelector(".cdsheet");
        const scroll=sheet.querySelector(".sheet-scroll");
        const card=sheet.querySelector("#cdimg");
        scroll.scrollTop=scroll.scrollHeight;
        await new Promise(requestAnimationFrame);
        const sr=scroll.getBoundingClientRect(),cr=card.getBoundingClientRect();
        return {visible:Math.min(cr.bottom,sr.bottom)-Math.max(cr.top,sr.top),hidden:card.classList.contains("cd-card-clipped-away")};
      });
      assert(clip.visible<=0||clip.visible>=56||clip.hidden,JSON.stringify(clip));
      await page.getByRole("button",{name:"Close card detail"}).tap();
      await page.locator(".cdsheet").waitFor({state:"detached"});
      // Interrupt entrance without waiting for its scheduled completion.
      await tile.tap();
      await page.locator(".cdsheet").waitFor();
      const interruption=await page.evaluate(()=>{
        const sheet=document.querySelector(".cdsheet"),fly=document.querySelector(".discovery-shared-flight");
        if(!fly)return null;
        const r=fly.getBoundingClientRect();
        sheet.querySelector(".cdx").click();
        const returning=document.querySelector(".discovery-shared-flight"),next=returning?.getBoundingClientRect();
        return {reversed:!!returning,delta:next&&Math.max(Math.abs(next.x-r.x),Math.abs(next.y-r.y),Math.abs(next.width-r.width))};
      });
      if(interruption){assert(interruption.reversed,"Entrance canvas must reverse without falling back to a sheet slide");assert(interruption.delta<16,JSON.stringify(interruption));}
      else await page.getByRole("button",{name:"Close card detail"}).tap();
      await page.locator(".cdsheet").waitFor({state:"detached"});
      assert.equal(await page.locator(".discovery-shared-flight,.decklist-shared-source-hidden,.discovery-source-hidden,.discovery-artwork-bridge").count(),0);
      // Sample frame callbacks without forcing layout/reading computed styles
      // each frame. This complements the geometry-heavy assertions above.
      const idleCadence=await page.evaluate(()=>new Promise(resolve=>{
        const samples=[];let frame;
        const finish=()=>{cancelAnimationFrame(frame);const gaps=samples.slice(1).map((t,i)=>t-samples[i]);resolve({frames:samples.length,maxGap:gaps.length?Math.max(...gaps):null});};
        const timer=setTimeout(finish,300);
        const sample=t=>{samples.push(t);if(samples.length===7){clearTimeout(timer);finish();}else frame=requestAnimationFrame(sample);};
        frame=requestAnimationFrame(sample);
      }));
      await page.evaluate(()=>{
        window.lightMotionFrames=[];
        document.addEventListener("click",()=>{
          const start=performance.now();
          const tick=t=>{
            window.lightMotionFrames.push({t,active:!!document.querySelector(".discovery-shared-flight")});
            if(performance.now()-start<500)requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },{capture:true,once:true});
      });
      await tile.tap();
      await page.waitForTimeout(550);
      const light=await page.evaluate(()=>window.lightMotionFrames);
      const motionGaps=light.slice(1).map((row,i)=>light[i].active?row.t-light[i].t:null).filter(x=>x!==null);
      console.log("CARD_MOTION_LIGHT_SAMPLE",JSON.stringify({device,engine:wk?"webkit":"chromium",surface:surface.name,idle:idleCadence,active:light.filter(row=>row.active).length,
        frames:light.length,maxGap:motionGaps.length?Math.max(...motionGaps):null,over25:motionGaps.filter(x=>x>25).length}));
      // A second click has to be admitted immediately during the exit, using
      // the actual hit-tested card, not a synthetic click through inert glass.
      await page.locator(".cdsheet").waitFor();
      await page.waitForFunction(()=>!document.querySelector(".discovery-shared-flight"));
      const rapid=await page.evaluate(sel=>{
        const old=document.querySelector(".cdsheet"),source=document.querySelector(sel);
        const image=source.querySelector("img"),r=image.getBoundingClientRect();
        const x=r.left+r.width/2,y=r.top+r.height/2;
        old.querySelector(".cdx").click();
        const departing=document.querySelector(".discovery-shared-flight");
        const hit=document.elementFromPoint(x,y)?.closest(sel);
        const ready=!!hit&&!hit.closest("[inert]");
        const ancestorOpacity=Number(getComputedStyle(old).opacity);
        const sourceHidden=image.classList.contains("discovery-source-hidden");
        if(ready)hit.click();
        const next=document.querySelector(".cdsheet");
        return {ready,departing:!!departing,reopened:!!next&&next!==old,sourceHidden,ancestorOpacity};
      },surface.tile);
      assert(rapid.ready&&rapid.departing&&rapid.reopened&&rapid.sourceHidden,JSON.stringify(rapid));
      await page.waitForFunction(()=>!document.querySelector(".discovery-shared-flight"));
      // The real mounted sheet, matte and artwork must use the same close
      // clock regardless of route or density. Read actual WAAPI paint at the
      // same time (not 75% of each independently sized animation).
      const layerClock=await page.evaluate(()=>{
        const sheet=document.querySelector(".cdsheet"),bg=sheet.previousElementSibling;
        sheet.querySelector(".cdx").click();
        const flight=document.querySelector(".discovery-shared-flight");
        const art=flight?.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
        if(!art)return null;
        const nodes=[bg,sheet,...sheet.querySelectorAll(":scope > .sheet-chrome,:scope > .sheet-scroll")];
        const layers=nodes.map(node=>node.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined)));
        const duration=art.effect.getTiming().duration;
        const samples=[0,.08,.12,.25,.42,.75,.95].map(progress=>{
          for(const animation of [art,...layers]){animation.pause();animation.currentTime=duration*progress;}
          return [...nodes.map(node=>Number(getComputedStyle(node).opacity)),Number(getComputedStyle(flight).opacity),document.querySelectorAll(".discovery-shared-flight").length];
        });
        for(const animation of [art,...layers])animation.finish();
        return {duration,durations:layers.map(a=>a.effect.getTiming().duration),samples};
      });
      assert(layerClock,"decoded return must have one artwork flight");
      assert.deepEqual(layerClock.durations,Array(4).fill(layerClock.duration));
      for(const [shade,surface,chrome,details,art,count] of layerClock.samples)
        assert(art===1&&count===1&&Math.max(surface,chrome,details)<.005,JSON.stringify(layerClock));
      await page.locator(".cdsheet").waitFor({state:"detached"});
      assert.equal(await page.locator(".discovery-shared-flight,.discovery-source-hidden,.discovery-artwork-bridge").count(),0);
      if(surface.name==="Directory New Printings list"){
        await tile.tap();
        await page.waitForFunction(()=>!document.querySelector(".discovery-shared-flight"));
        const pull=await page.evaluate(sel=>{
          const sheet=document.querySelector(".cdsheet"),handle=sheet.querySelector(".grab"),card=sheet.querySelector("#cdimg");
          const origin=handle.getBoundingClientRect(),x=origin.left+origin.width/2,y=origin.top+origin.height/2;
          const send=(kind,offset)=>{
            const point={identifier:41,clientX:x,clientY:y+offset};
            const event=new Event(kind,{bubbles:true,cancelable:true});
            Object.defineProperty(event,"touches",{value:kind==="touchend"?[]:[point]});
            Object.defineProperty(event,"changedTouches",{value:[point]});
            handle.dispatchEvent(event);
          };
          const restPanel=sheet.getBoundingClientRect().top,rest=card.getBoundingClientRect();
          send("touchstart",0);send("touchmove",76);
          const held=document.querySelector(".discovery-shared-flight"),before=held?.getBoundingClientRect(),beforePanel=sheet.getBoundingClientRect().top;
          const interactiveHidden=Number(getComputedStyle(sheet).opacity)===0;
          send("touchend",76);
          const art=document.querySelector(".discovery-shared-flight"),flight=art?.getBoundingClientRect();
          const afterPanel=sheet.getBoundingClientRect().top;
          const target=document.querySelector(sel+" img").getBoundingClientRect();
          const clock=art?.getAnimations().find(a=>a.effect.getKeyframes().some(f=>f.transform));
          const end=clock?.effect.getKeyframes().at(-1);
          const m=end&&new DOMMatrixReadOnly(end.transform),frame=art?.style;
          const terminal=m&&{x:parseFloat(frame.left)+m.m41,y:parseFloat(frame.top)+m.m42,w:parseFloat(frame.width)*m.m11,h:parseFloat(frame.height)*m.m22};
          return {dragged:sheet.dataset.dismissing==="true",hidden:getComputedStyle(sheet).visibility==="hidden",interactiveHidden,
            sameArt:!!held&&held===art,panelDelta:Math.max(Math.abs(afterPanel-beforePanel),Math.abs(beforePanel-restPanel)),
            travel:before&&before.y-rest.y,
            startDelta:flight&&before&&Math.max(Math.abs(flight.x-before.x),Math.abs(flight.y-before.y),Math.abs(flight.width-before.width)),
            endDelta:terminal&&Math.max(Math.abs(terminal.x-target.x),Math.abs(terminal.y-target.y),Math.abs(terminal.w-target.width))};
        },surface.tile);
        assert(pull.dragged&&pull.hidden&&pull.interactiveHidden&&pull.sameArt&&pull.travel>70&&pull.panelDelta<2&&pull.startDelta<16&&pull.endDelta<2,JSON.stringify(pull));
        await page.locator(".cdsheet").waitFor({state:"detached"});
      }
      await page.emulateMedia({reducedMotion:"reduce"});
      await tile.tap();
      await page.locator(".cdsheet").waitFor();
      assert.equal(await page.locator(".discovery-shared-flight").count(),0);
      await page.getByRole("button",{name:"Close card detail"}).tap();
      await page.locator(".cdsheet").waitFor({state:"detached"});
      await page.emulateMedia({reducedMotion:"no-preference"});
      console.log(device,"PASS:",surface.name,"card grows from its grid spot with details, rim, blur and clean scroll");
      }
      assert.deepEqual(errors,[]);
      await context.close();
    }
  }finally{
    await browser.close();
    await server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
