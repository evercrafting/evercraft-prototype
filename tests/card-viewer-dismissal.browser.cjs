const assert=require("node:assert/strict");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {assertNativeTouchCallout}=require("./support/native-touch-callout.cjs");
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd()),wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const device of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
      await useLocalLibrary(context,"Dismissal QA");
      await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
        return new URL(route.request().url()).hostname==="cards.scryfall.io"
          ?route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"}):route.abort();
      });
      const page=await context.newPage(),errors=[];page.setDefaultTimeout(17000);
      page.on("pageerror",error=>errors.push(error.message));
      const cdp=wk?null:await context.newCDPSession(page);
      const part=page.locator(".viewer");
      async function pull(target,{dx=0,dy=0,stop="touchEnd",pause=0,sample,lightbox=false}){
        const rect=await target.boundingBox(),x=Math.round(rect.x+rect.width*.52),y=Math.round(rect.y+Math.min(45,rect.height*.55));
        const moves=7;
        async function fire(type,px,py){
          if(cdp){
            await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:/End|Cancel/.test(type)?[]:[{x:px,y:py,id:1}]});
            return;
          }
          await target.evaluate((node,{type,px,py,lightbox})=>{
            if(lightbox){
              const name={touchStart:"pointerdown",touchMove:"pointermove",touchEnd:"pointerup",touchCancel:"pointercancel"}[type];
              node.dispatchEvent(new PointerEvent(name,{pointerId:1,pointerType:"touch",isPrimary:true,
                clientX:px,clientY:py,bubbles:true,cancelable:true}));
            }else{
              const name=type.toLowerCase(),point={clientX:px,clientY:py,identifier:1};
              const event=new Event(name,{bubbles:true,cancelable:true});
              Object.defineProperties(event,{touches:{value:/end|cancel/.test(name)?[]:[point]},changedTouches:{value:[point]}});
              node.dispatchEvent(event);
            }
          },{type,px,py,lightbox});
        }
        await fire("touchStart",x,y);
        for(let i=1;i<=moves;i++)await fire("touchMove",x+dx*i/moves,y+dy*i/moves);
        if(sample){
          await page.evaluate(()=>new Promise(requestAnimationFrame));
          await sample();
        }
        if(pause)await page.waitForTimeout(pause);
        await fire(stop,x+dx,y+dy);
      }
      const picture=part.locator(".slot:not(.side) .slide").first();
      const grip=part.locator(".card-viewer-grip");
      const close=()=>part.getByRole("button",{name:"Close and return"});
      const visual=()=>part.evaluate(viewer=>{
        const panel=viewer.querySelector(".v-content"),scrim=viewer.querySelector(".scrim");
        const matrix=new DOMMatrixReadOnly(getComputedStyle(panel).transform==="none"?undefined:getComputedStyle(panel).transform);
        return {y:matrix.m42,scale:matrix.m11,shade:+getComputedStyle(scrim).opacity};
      });
      const restored=()=>page.waitForFunction(()=>document.querySelector(".viewer .v-content")&&
        getComputedStyle(document.querySelector(".viewer .v-content")).transform==="none");
      const browse=page.getByRole("button",{name:/^Sol Ring.*open card detail/i});
      await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
      // Initial catalog/policy reconciliation can replace this DOM node.
      // Re-resolve only a detached setup locator, before exercising any action.
      for(let attempt=0;;attempt++){
        try{await browse.waitFor({state:"visible"});await browse.scrollIntoViewIfNeeded();break;}
        catch(error){if(attempt>=2||!/not attached to the DOM/.test(error.message))throw error;
          await page.evaluate(()=>new Promise(requestAnimationFrame));}
      }
      const scroll=()=>page.locator("#listmain").evaluate(el=>el.scrollTop);
      const starting=await scroll();
      await assertNativeTouchCallout(page.locator("#g-sol-ring > .open img.cardimg"),true,"in-app decklist card hold",{mouseNative:false});

      await page.locator("#listmain").evaluate(el=>window.originalList=el);
      // Exercise the real Decklist entry and an immediate interrupted X close.
      // Record the compositor geometry synchronously, rather than making the
      // assertions depend on a screenshot or CI wall-clock frame timing.
      // Initial image recovery can change src while WebKit is decoding.
      // Wait for the actual ready tile (the production flight's prerequisite)
      // and its stable identity instead of forcing a decode on an obsolete URL.
      await page.waitForFunction(()=>{
        const img=document.querySelector("#g-sol-ring > .open img.cardimg");
        if(!img?.complete||!img.naturalWidth){window.qaReadyTile=null;return false;}
        const last=window.qaReadyTile;
        if(last?.img===img&&last.src===img.currentSrc)last.frames++;
        else window.qaReadyTile={img,src:img.currentSrc,frames:0};
        return window.qaReadyTile.frames>=3;
      });
      await page.evaluate(()=>{
        const native=Element.prototype.animate;
        window.decklistFlights=[];
        const box=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
        Element.prototype.animate=function(frames,options){
          const animation=native.call(this,frames,options);
          if(!this.matches(".decklist-shared-flight"))return animation;
          animation.pause();animation.currentTime=0;
          const viewer=this.parentElement,card=viewer.querySelector(".slot:not(.side) .slide");
          window.decklistFlights.push({start:box(this),parent:viewer.matches("body > .viewer"),
            duration:options.duration,cardOpacity:getComputedStyle(card).opacity,
            filter:getComputedStyle(viewer.querySelector(".scrim")).backdropFilter||getComputedStyle(viewer.querySelector(".scrim")).webkitBackdropFilter||"none"});
          if(window.decklistFlights.length===1){
            queueMicrotask(()=>{
              animation.currentTime=60;
              window.decklistReversal=box(this);
              viewer.querySelector(".v-close").click();
            });
          }else{
            queueMicrotask(()=>animation.finish());
            Element.prototype.animate=native;
          }
          return animation;
        };
      });
      await browse.tap();
      await page.waitForFunction(()=>window.decklistFlights.length===2&&!document.querySelector(".viewer"));
      await page.waitForFunction(()=>!location.hash.includes("/c/"));
      const motion=await page.evaluate(()=>({flights:window.decklistFlights,before:window.decklistReversal,hidden:document.querySelectorAll(".decklist-shared-source-hidden").length}));
      assert.deepEqual(motion.flights.map(f=>f.duration),[205,175]);
      for(const flight of motion.flights){
        assert(flight.parent,"artwork flight must be outside carousel and transformed panel");
        assert.equal(flight.cardOpacity,"0","only the flying bitmap can paint");
        assert.match(flight.filter,/blur\(22px\)/,"stable backdrop filter through the artwork flight");
      }
      for(let i=0;i<4;i++)assert(Math.abs(motion.before[i]-motion.flights[1].start[i])<1.5,JSON.stringify(motion));
      assert.equal(motion.hidden,0,"interrupted dismissal restores every grid source");
      assert.equal(await scroll(),starting);
      // Freeze the real opening/closing flights in their middle frame. Paint
      // bright synthetic JPEG-corner markers on the transient canvas only:
      // the clipped pixels must be identical in two actual screenshots.
      await page.evaluate(()=>{
        const native=Element.prototype.animate;
        window.qaEdgeFlights=[];
        const nativeTimeout=window.setTimeout;
        window.setTimeout=function(callback,ms,...rest){
          return nativeTimeout.call(this,callback,(ms===250||ms===220)?5000:ms,...rest);
        };
        Element.prototype.animate=function(frames,options){
          const a=native.call(this,frames,options);
          if(this.matches(".decklist-shared-flight")){
            a.pause();a.currentTime=options.duration/2;
            window.qaEdgeFlights.push(a);
          }else if(this.closest(".decklist-shared-transition")){
            a.pause();a.currentTime=options.duration/2;
          }
          return a;
        };
        window.restoreEdgeAnimate=()=>{Element.prototype.animate=native;window.setTimeout=nativeTimeout;};
      });
      async function checkEdges(direction){
        await page.waitForFunction(()=>document.querySelector(".decklist-shared-flight"));
        const flight=part.locator(".decklist-shared-flight");
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        const paint=await flight.evaluate(el=>{
          const v=el.parentElement,face=v.querySelector(".slot:not(.side) .slide");
          const a=getComputedStyle(el),b=getComputedStyle(face);
          return {clip:a.clipPath,radius:a.borderRadius,faceClip:b.clipPath,faceRadius:b.borderRadius,
            shadow:a.boxShadow,lowShadow:getComputedStyle(face.querySelector(".lo")).boxShadow,
            panelShadow:getComputedStyle(v.querySelector("#vinfo")).boxShadow,
            side:[...v.querySelectorAll("#track .slot.side")].map(slot=>{
              const slide=slot.querySelector(".slide"),motion=slide.getAnimations().find(x=>x.effect.getKeyframes().some(k=>k.transform?.includes("translate3d")));
              return {slotOpacity:getComputedStyle(slot).opacity,opacity:getComputedStyle(slide).opacity,visibility:getComputedStyle(slot).visibility,
                moving:!!motion,frames:motion?.effect.getKeyframes().map(k=>k.transform)};
            })};
        });
        assert.equal(paint.clip,"none","do not clip the external rim; the rounded overflow clips the raster");
        assert.equal(paint.clip,paint.faceClip,"flight and actual artwork have identical corner clips");
        assert.equal(paint.radius,paint.faceRadius);
        assert.match(paint.shadow,/rgba\(255,\s*255,\s*255,\s*0\.22\)/);assert.equal(paint.lowShadow,"none");assert.equal(paint.panelShadow,"none");
        assert(paint.side.length>=1,"real carousel neighbors are exercised");
        for(const side of paint.side){
          assert.equal(side.slotOpacity,"1","side preview never ghosts over the grid");
          assert.equal(side.opacity,"1","side card remains opaque");
          if(direction==="open"){assert.equal(side.visibility,"visible");assert(side.moving&&side.frames[0]!==side.frames.at(-1),"opening preview slides instead of fading");}
          else{assert.equal(side.visibility,"hidden","all neighbors retire before the return paints");assert(!side.moving,"only selected artwork travels on committed close");}
        }
        const bounds=await flight.boundingBox();
        async function shot(color){
          await flight.evaluate((el,color)=>{
            const ctx=el.getContext("2d"),w=Math.ceil(el.width*.009),h=Math.ceil(el.height*.0065);
            ctx.fillStyle=color;
            // Positive control: prove the frozen compositor really repaints.
            ctx.fillRect(el.width*.48,el.height*.48,el.width*.04,el.height*.04);
            for(const x of [0,el.width-w])for(const y of [0,el.height-h])ctx.fillRect(x,y,w,h);
          },color);
          await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
          return PNG.sync.read(await page.screenshot({scale:"css"}));
        }
        const a=await shot("#ff00ff"),b=await shot("#00ff00");
        let difference=0,samples=0;
        for(const cx of [bounds.x,bounds.x+bounds.width])for(const cy of [bounds.y,bounds.y+bounds.height]){
          for(let y=Math.max(0,Math.floor(cy)-4);y<Math.min(a.height,Math.ceil(cy)+4);y++)
            for(let x=Math.max(0,Math.floor(cx)-4);x<Math.min(a.width,Math.ceil(cx)+4);x++){
              const i=(y*a.width+x)*4;
              difference+=Math.abs(a.data[i]-b.data[i])+Math.abs(a.data[i+1]-b.data[i+1])+Math.abs(a.data[i+2]-b.data[i+2]);
              samples++;
            }
        }
        const center=(Math.round(bounds.y+bounds.height*.5)*a.width+Math.round(bounds.x+bounds.width*.5))*4;
        const centerDelta=Math.abs(a.data[center]-b.data[center])+Math.abs(a.data[center+1]-b.data[center+1])+Math.abs(a.data[center+2]-b.data[center+2]);
        console.log(device,direction,"corner marker raster delta",difference,"samples",samples,"positive control",centerDelta,JSON.stringify(paint));
        assert(centerDelta>500,"frozen compositor must visibly repaint the unmasked center marker");
        assert(samples>=32&&difference<20,"colored raw corners must never appear in the moving artwork");
        await page.evaluate(()=>{
          for(const a of document.querySelector(".viewer").getAnimations({subtree:true}))if(a.playState==="paused")a.finish();
        });
      }
      await browse.tap();await checkEdges("open");
      await page.waitForFunction(()=>!document.querySelector(".decklist-shared-flight"));
      await close().tap();await checkEdges("close");
      await page.waitForFunction(()=>!document.querySelector(".viewer"));
      await page.evaluate(()=>window.restoreEdgeAnimate());
      await page.waitForFunction(()=>!location.hash.includes("/c/"));
      // Reproduce the handset's actual failure mode: the destination img is
      // allowed to load but its *own* decode is deliberately held past flight.
      // Do not confuse the preloader's successful request with a painted face.
      await page.evaluate(()=>{
        const decode=HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode=function(){
          const decoded=decode.call(this);
          if(!this.matches(".decklist-artwork-bridged > .hi"))return decoded;
          return decoded.then(()=>new Promise(resolve=>{
            (window.heldDecklistDecodes??=[]).push(resolve);
          }));
        };
        window.releaseDecklistDecodes=()=>{
          HTMLImageElement.prototype.decode=decode;
          for(const resolve of window.heldDecklistDecodes||[])resolve();
        };
      });
      await browse.tap(); await part.waitFor();
      await page.waitForFunction(()=>!document.querySelector(".decklist-shared-flight")&&window.heldDecklistDecodes?.length);
      const continuity=await picture.evaluate(slide=>{
        const bridge=slide.querySelector(".decklist-artwork-bridge"),hi=slide.querySelector(".hi");
        const panel=slide.closest(".viewer").querySelector(".card-detail-panel");
        return {opaque:getComputedStyle(slide).opacity,bridge:!!bridge&&getComputedStyle(bridge).visibility==="visible",
          high:getComputedStyle(hi).visibility,blank:!bridge?.width,
          panelPaint:getComputedStyle(panel,"::before").backgroundColor,panelOpacity:getComputedStyle(panel).opacity,
          panelFilter:getComputedStyle(panel,"::before").backdropFilter};
      });
      assert.equal(continuity.opaque,"1");
      assert(continuity.bridge&&!continuity.blank,JSON.stringify(continuity));
      assert.equal(continuity.high,"hidden","uncommitted high-resolution frame cannot obscure the retained face");
      assert.equal(continuity.panelOpacity,"1");
      assert.match(continuity.panelFilter,/blur\(12px\)/,"completed flight restores glass even while the independent high-res decode remains pending");
      assert.match(continuity.panelPaint,/^rgba\([^)]*,\s*0\.68\)$/,"the settled details plane is translucent, not a solid matte");
      const fallback=PNG.sync.read(await picture.screenshot({scale:"css"}));
      await page.evaluate(()=>window.releaseDecklistDecodes());
      await page.waitForFunction(()=>document.querySelector(".slot:not(.side) .slide")?.dataset.decklistArtworkReady==="1");
      const sharp=PNG.sync.read(await picture.screenshot({scale:"css"}));
      assert.equal(fallback.width,sharp.width);assert.equal(fallback.height,sharp.height);
      let sum=0,squared=0,diff=0,count=0;
      // Compare actual raster art, clear of corners/borders and neighboring controls.
      for(let y=Math.floor(fallback.height*.18);y<fallback.height*.80;y+=3)
        for(let x=Math.floor(fallback.width*.20);x<fallback.width*.80;x+=3){
          const i=(y*fallback.width+x)*4;
          const lum=(fallback.data[i]+fallback.data[i+1]+fallback.data[i+2])/3;
          sum+=lum;squared+=lum*lum;
          diff+=(Math.abs(fallback.data[i]-sharp.data[i])+Math.abs(fallback.data[i+1]-sharp.data[i+1])+Math.abs(fallback.data[i+2]-sharp.data[i+2]))/3;
          count++;
        }
      const deviation=Math.sqrt(squared/count-(sum/count)**2),meanDifference=diff/count;
      console.log(device,"painted artwork continuity after delayed high-res decode",JSON.stringify({deviation,meanDifference}));
      assert(deviation>14,"flight must hand off to a visibly textured card, not a blank matte");
      assert(meanDifference<35,"handoff must retain the same artwork, not a blank or wrong face");
      assert(await part.getByText("Swipe down to close").isVisible());
      const target=await close().boundingBox();assert.equal(target.width,44);assert.equal(target.height,44);
      const size=await close().locator("svg").boundingBox();assert(size.width<20);
      const expectBaselineScale=process.env.EVERCRAFT_PULL_BASELINE_SCALE==="1";
      async function closePixels(phase){
        const raw=await close().locator("svg").screenshot({scale:"device"});
        if(process.env.EVERCRAFT_VIEWER_CLOSE_SHOTS){
          const dest=path.join(process.env.EVERCRAFT_VIEWER_CLOSE_SHOTS,(wk?"webkit":"chromium")+"-"+device.replaceAll(" ","-")+"-"+phase+".png");
          fs.writeFileSync(dest,raw);
        }
        const {data,width,height}=PNG.sync.read(raw),core=new Set();
        for(let y=0;y<height;y++)for(let x=0;x<width;x++){
          const i=(y*width+x)*4;
          // Isolate the glyph rather than sampling nearly-grey reflected artwork.
          if(Math.min(data[i],data[i+1],data[i+2])>195)core.add(y*256+x);
        }
        return {width,height,bright:core.size,core};
      }
      const still=await closePixels("rest");
      const zero=await visual();
      assert.equal(zero.y,0);
      const frames=page.evaluate(()=>new Promise(resolve=>{
        const ticks=[];
        function tick(t){ticks.push(t);if(ticks.length<28)requestAnimationFrame(tick);
          else resolve(ticks.slice(1).map((time,index)=>time-ticks[index]));}
        requestAnimationFrame(tick);
      }));
      await pull(grip,{dy:77,stop:"touchCancel",sample:async()=>{
        const at=await visual();
        assert(at.y>=65&&at.y<=82&&at.shade<.9&&(expectBaselineScale?at.scale<1:at.scale===1),JSON.stringify(at));
        const chrome=await part.locator(".v-top").evaluate(el=>+getComputedStyle(el).opacity);
        assert(expectBaselineScale?chrome>.35&&chrome<.95:chrome<=.15,"Decklist chrome clears as the background reveals under the pull: "+chrome);
        await part.locator(".v-top").evaluate(el=>{el.dataset.qaOpacity=el.style.opacity;el.style.opacity="1";});
        const held=await closePixels("held");
        await part.locator(".v-top").evaluate(el=>{el.style.opacity=el.dataset.qaOpacity||"";delete el.dataset.qaOpacity;});
        const coreMatch=Math.max(...[-256,0,256].flatMap(y=>[-1,0,1].map(x=>
          [...held.core].filter(pixel=>still.core.has(pixel+x+y)).length)))/Math.max(still.bright,held.bright,1);
        console.log(device,"rendered close glyph rest/held",JSON.stringify({
          still:[still.width,still.height,still.bright],held:[held.width,held.height,held.bright],scale:at.scale,coreMatch}));
        if(expectBaselineScale)assert(held.width<still.width||held.height<still.height);
        else{
          assert(Math.abs(still.width-held.width)<=1&&Math.abs(still.height-held.height)<=1,"finger tracking never resizes active close glyph");
          assert(still.bright>40&&coreMatch>.9,"close glyph core pixels must stay aligned and sharp while pulled");
        }
      }});
      await restored();
      const timings=await frames;
      const sorted=timings.slice().sort((a,b)=>a-b);
      console.log(device, "gesture frame interval median",sorted[Math.floor(sorted.length/2)].toFixed(1),"ms");
      assert(sorted[Math.floor(sorted.length/2)]<55,JSON.stringify(timings));
      await pull(grip,{dy:25,pause:105});await restored();
      assert(await part.getByText("Swipe down to close").isVisible(),"failed gestures do not hide the hint");
      if(!wk){
        const initial=await part.locator("#vname").innerText();
        await pull(picture,{dx:-112,dy:12});
        await page.waitForFunction(name=>document.querySelector("#vname")?.textContent!==name,initial);
      }
      await part.locator(".v-body").evaluate(el=>el.scrollTop=150);
      assert((await part.locator(".v-body").evaluate(el=>el.scrollTop))>2);
      await part.locator(".v-body").evaluate(el=>el.scrollTop=0);
      // Hold history after the transition to expose a one-frame reappearance.
      await page.evaluate(()=>{
        const back=history.back.bind(history);
        history.back=()=>{window.releaseViewerHistory=()=>{history.back=back;back();};};
      });
      await pull(grip,{dy:153});
      await page.waitForFunction(()=>window.releaseViewerHistory);
      assert.equal(await part.count(),0,"the outgoing portal must be detached while history still waits");
      await page.evaluate(()=>dispatchEvent(new HashChangeEvent("hashchange")));
      assert.equal(await part.count(),0,"a late routing refresh cannot resurrect the retired viewer");
      await page.evaluate(()=>window.releaseViewerHistory());

      await part.waitFor({state:"detached"});
      assert.equal(await scroll(),starting);
      assert(await page.locator("#listmain").evaluate(el=>el===window.originalList));
      await browse.tap();await part.waitFor();
      assert.equal(await part.getByText("Swipe down to close").count(),0);
      await page.emulateMedia({reducedMotion:"reduce"});
      await pull(grip,{dy:60,stop:"touchCancel",sample:async()=>assert.equal((await visual()).y,0)});
      await part.waitFor();
      await page.emulateMedia({reducedMotion:"no-preference"});
      await picture.tap();
      const lightbox=page.locator(".lb"),image=lightbox.locator(".lb-img").first();
      await image.waitFor();
      await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector(".lb-bg")).opacity)>.99);
      // Full-size actual card images retain the native OS image menu; the
      // regular decklist holds and overlay controls continue to own theirs.
      await assertNativeTouchCallout(image,false,"enlarged exact card image",{checkSelection:false});
      await assertNativeTouchCallout(lightbox.getByRole("button",{name:"Close enlarged card"}),true,"enlarged card close control");
      assert.equal(await image.evaluate(el=>el.draggable),false,"existing swipe/drag ownership unchanged");

      await pull(image,{dy:65,stop:"touchCancel",lightbox:true,sample:async()=>{
        const opacity=await lightbox.locator(".lb-bg").evaluate(el=>+getComputedStyle(el).opacity);
        assert(opacity<.9,opacity);
      }});
      await page.waitForFunction(()=>getComputedStyle(document.querySelector(".lb-stage")).transform==="none");
      if(cdp){
        const b=await image.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
        const input=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
        await input("touchStart",[{x:x-25,y,id:1}]);
        await input("touchStart",[{x:x-25,y,id:1},{x:x+25,y,id:2}]);
        await input("touchMove",[{x:x-63,y,id:1},{x:x+63,y,id:2}]);
        await input("touchEnd",[]);
        assert(Number(await lightbox.getAttribute("data-zoom"))>1.3);
        await pull(image,{dy:133,lightbox:true});
        await lightbox.waitFor();
        await lightbox.getByRole("button",{name:"Close enlarged card"}).tap();
      }else await pull(image,{dy:145,lightbox:true});
      await lightbox.waitFor({state:"detached"});
      await part.waitFor();
      await page.evaluate(()=>{
        const back=history.back.bind(history);
        history.back=()=>{window.releaseButtonHistory=()=>{history.back=back;back();};};
      });
      await close().tap();
      await page.waitForFunction(()=>window.releaseButtonHistory);
      assert.equal(await part.count(),0,"the close button must also fully detach before history");
      await page.evaluate(()=>window.releaseButtonHistory());
      await part.waitFor({state:"detached"});
      assert.equal(await scroll(),starting);
      assert(await page.locator("#listmain").evaluate(el=>el===window.originalList));
      assert.deepEqual(errors,[]);
      console.log(device,"PASS: finger tracking, cancel, horizontal swipe, reduced motion, pinch and exact position");
      await context.close();
    }
  }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});


