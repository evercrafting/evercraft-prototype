/* Browser-engine input + scroll diagnostic. Not physical screen scanout.
 * Guest fixtures only; no production network access or account data. */
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {fixtureNetworkLifecycle,navigateFixtureRoute}=require("./support/fixture-network-lifecycle.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const width=Number(process.env.EC_MOTION_WIDTH||390);
const displayMode=wk&&process.env.EC_QA_HEADED==="1"?"virtual-display":"headless";
const {summarize,calibrate,evaluate}=require("./support/scroll-pacing-metrics.cjs");
const {recentPrintingFeed}=require("./support/scroll-pacing-fixture.cjs");
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit:chromium).launch(wk?{headless:process.env.EC_QA_HEADED!=="1"}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-background-networking"]});
 try{
  const exactFeeds=new Set([
    "/raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/releases.json",
    "/raw.githubusercontent.com/evercrafting/evercraft-prototype/product-data/products.json",
    "/"+new URL(host.base).host+"/feed5.json?v=zeta-sale-details1"
  ]);
  function knownFeedKey(key){
    if(exactFeeds.has(key))return true;
    try{return key.startsWith("/")&&recentPrintingFeed(new URL("https:/"+key))}catch{return false}
  }
  const fixtureEvidence=new WeakMap();
  const fixtureNetworks=new WeakMap(),fixturePhases=new WeakMap();
  const observedFeeds=new Set();
  function record(evidence,request){
    const u=new URL(request.url()),key="/"+u.host+u.pathname+u.search;
    if(knownFeedKey(key)){evidence.add(key);observedFeeds.add(key);}
  }
  async function fixture(profile){
  const context=await browser.newContext({...profile,viewport:{width,height:650},serviceWorkers:"block",reducedMotion:"no-preference"});
  const evidence=new Set();fixtureEvidence.set(context,evidence);
  const network=fixtureNetworkLifecycle(context);fixtureNetworks.set(context,network);
  fixturePhases.set(context,"active");
  // WebKit may report a protocol CORS notice before its page-level request
  // event. Record the actual request at context and interception boundaries.
  context.on("request",request=>record(evidence,request));
  await useLocalLibrary(context,"Interaction scroll fixture");
  await context.route(u=>u.origin!==new URL(host.base).origin,network.wrap(r=>r.abort()));
  // The release service is intentionally unavailable in this guest fixture.
  // A deterministic HTTP response exercises the real fallback and avoids
  // WebKit reporting a synthetic route.abort() as a page exception. No
  // production network access, and every genuine pageerror still fails.
  const publisherFeeds=new Set([
    "https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/releases.json",
    "https://raw.githubusercontent.com/evercrafting/evercraft-prototype/product-data/products.json"
  ]);
  await context.route(u=>publisherFeeds.has(u.href)||recentPrintingFeed(u),network.wrap(r=>{record(evidence,r.request());return r.fulfill({
    status:r.request().method()==="OPTIONS"?204:503,
    headers:{"access-control-allow-origin":new URL(host.base).origin,"access-control-allow-credentials":"true","vary":"Origin","access-control-allow-methods":"GET, OPTIONS",
      "access-control-allow-headers":"cache-control, pragma","cache-control":"no-store","content-type":"application/json"},
    body:r.request().method()==="OPTIONS"?"":"{}"
  });}));
  await context.addInitScript(()=>{
    // Inspect only installed document touchmove listeners, without changing
    // dispatch, scrolling, input cancellation, or the runtime render clock.
    const blocking=new Set(),add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener=function(type,listener,options){
      const result=add.call(this,type,listener,options);
      if(this===document&&type==="touchmove"&&options?.passive===false&&!options.signal?.aborted){
        blocking.add(listener);options.signal?.addEventListener("abort",()=>blocking.delete(listener),{once:true});
      }
      return result;
    };
    EventTarget.prototype.removeEventListener=function(type,listener,options){
      if(this===document&&type==="touchmove")blocking.delete(listener);
      return remove.call(this,type,listener,options);
    };
    // WebKit's protocol can surface a canceled fetch as pageerror even when
    // fetch's rejection was handled. Record actual JS exceptions separately
    // so a network-protocol classification can never hide an app error.
    const runtimeErrors=[];
    window.addEventListener("error",e=>{
      if(e instanceof ErrorEvent)runtimeErrors.push(e.error?.stack||e.message);
    });
    window.addEventListener("unhandledrejection",e=>{
      runtimeErrors.push(String(e.reason?.stack||e.reason));
    });
    // Record the app's actual fetch invocation even when WebKit refuses it
    // before emitting a network request event. Do not replace the response,
    // modify arguments, catch errors, or change fetch's promise.
    const fetchAttempts=[],nativeFetch=window.fetch;
    window.fetch=function(input,...rest){
      try{
        const url=new URL(input?.url||input,location.href);
        if(url.hostname==="raw.githubusercontent.com"&&
          ["/evercrafting/evercraft-prototype/card-data/releases.json","/evercrafting/evercraft-prototype/product-data/products.json"].includes(url.pathname)||
          url.origin===location.origin&&url.pathname==="/feed5.json"||
          url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search")fetchAttempts.push(url.href);
      }catch{}
      return nativeFetch.call(this,input,...rest);
    };
    window.__scrollQA={blocking:()=>blocking.size,runtimeErrors,fetchAttempts};
  });
  return context;
  }
  // WebKit's mobile Playwright backend does not offer trusted wheel input.
  // Exercise native wheel at the same narrow geometry in desktop WebKit,
  // then switch to its actual iPhone profile for edge gesture behavior.
  let context=await fixture(devices[wk?"Desktop Safari":"Pixel 7"]);
  let p=await context.newPage(),errors=[],networkNotices=[],pendingNotices=[];
  function observe(page){
    const owner=page.context(),evidence=fixtureEvidence.get(owner);
    page.on("request",request=>record(evidence,request));
    page.on("pageerror",error=>{
      const suffix=" due to access control checks.";
      const key=error.message.endsWith(suffix)?error.message.slice(0,-suffix.length):"";
      // Evaluate only after the fixture has settled, since native request and
      // pageerror event delivery order is not a browser contract. This still
      // requires exact per-context request evidence; unknown errors fail.
      if(wk&&knownFeedKey(key))pendingNotices.push({key,evidence,message:error.message});
      else {
        errors.push(error.message);
        console.log("SCROLL_FIXTURE_PAGEERROR",JSON.stringify({error:error.message,phase:fixturePhases.get(owner),route:page.url(),network:fixtureNetworks.get(owner).snapshot()}));
      }
    });
  }
  async function assertRuntime(page){
    const result=await page.evaluate(()=>({errors:window.__scrollQA.runtimeErrors.slice(),attempts:window.__scrollQA.fetchAttempts.slice()}));
    const evidence=fixtureEvidence.get(page.context());
    for(const url of result.attempts)record(evidence,{url:()=>url});
    assert.deepEqual(result.errors,[],"no native ErrorEvent or unhandled rejection in the active app");
  }
  async function closeMeasuredWebKitContext(owner,page){
    // A document can have active artwork, price and other fixture requests
    // after the feed promises complete. Drain protocol traffic AND intercepted
    // handlers after (never during) measurement; a stuck request fails closed.
    fixturePhases.set(owner,"draining");
    await page.evaluate(async()=>{
      if(typeof Fn!=="undefined"&&Fn)await Fn;
      if(typeof releaseRefreshRequest!=="undefined"&&releaseRefreshRequest)await releaseRefreshRequest;
      if(typeof homeReleaseRequest!=="undefined"&&homeReleaseRequest)await homeReleaseRequest;
    });
    const network=fixtureNetworks.get(owner);
    await network.waitForQuiet();
    await assertRuntime(page);
    // Keep pageerror observations attached THROUGH disposal. Do not exclude
    // a Context is stopped message, teardown error or any genuine app error.
    fixturePhases.set(owner,"closing");
    await owner.close();
    fixturePhases.set(owner,"closed");
    console.log("SCROLL_FIXTURE_CONTEXT_CLOSED",JSON.stringify(network.snapshot()));
  }
  observe(p);
  let pane=p.locator("#app > main.screen");
  const top=()=>pane.evaluate(el=>el.scrollTop);
  async function startFrames(duration=600,page=p){
    await page.evaluate(ms=>{
      window.__scrollFrameSample=null;
      const timestamps=[],first=performance.now();let hidden=document.hidden;
      function next(t){hidden=hidden||document.hidden;timestamps.push(t);if(performance.now()-first>=ms)window.__scrollFrameSample={timestamps,hidden};else requestAnimationFrame(next)}
      requestAnimationFrame(next);
    },duration);
    return async()=>{
      await page.waitForFunction(()=>Array.isArray(window.__scrollFrameSample?.timestamps),{},{timeout:10000,polling:100});
      return page.evaluate(()=>window.__scrollFrameSample);
    };
  }
  const blank=await context.newPage();
  await blank.goto("about:blank");await blank.bringToFront();await blank.waitForTimeout(260);
  const blankResult=await startFrames(600,blank);
  const control=summarize(await blankResult()),nativeControls=[];
  {
    // Calibrating only a motionless blank tab can misattribute headless
    // WebKit's native wheel/compositor timing to application JavaScript.
    // This minimal nested scrollport has the same narrow viewport and no
    // app callbacks, images, catalogue, filters, fonts or transitions.
    await blank.setContent('<style>html,body{margin:0;height:100%;overflow:hidden;background:#101010}main{height:100%;overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}div{height:249px;border-bottom:1px solid #272727}</style><main>'+('<div></div>'.repeat(24))+'</main>');
    await blank.mouse.move(width/2,300);
    for(let i=0;i<2;i++){
      await blank.evaluate(()=>{document.querySelector("main").scrollTop=0});
      await blank.waitForTimeout(260);
      const probe=await startFrames(700,blank);
      await blank.mouse.wheel(0,320);
      const timing=summarize(await probe());
      const moved=await blank.evaluate(()=>document.querySelector("main").scrollTop);
      assert(moved>5,"nested native wheel control must actually move");
      nativeControls.push({...timing,moved});
      console.log("SCROLL_NATIVE_CONTROL",JSON.stringify({run:i+1,engine:wk?"webkit":"chromium",moved,...timing}));
    }
  }
  await blank.close();
  await navigateFixtureRoute(p,host.base+"#/home");
  await pane.waitFor();await p.bringToFront();
  const expectedHz=process.env.EC_MOTION_EXPECT_HZ===undefined?null:Number(process.env.EC_MOTION_EXPECT_HZ);
  const calibration=calibrate(control,nativeControls,expectedHz),{calibrated}=calibration;
  const timingResults=[];
  let staticNewSnapshot=null;
  console.log("SCROLL_CONTROL",JSON.stringify({...control,...calibration,displayMode,method:"browser rAF opportunities, not physical scanout"}));
  const routes=["#/home","#/decks","#/cards","#/new","#/tools","#/settings","#/deck/gisa","#/list/gisa"];
  let exercised=0;
  for(const route of routes){
    await navigateFixtureRoute(p,host.base+route);await pane.waitFor();
    await p.waitForTimeout(150);
    await pane.evaluate(el=>{el.scrollTop=0});
    const dim=await pane.evaluate(el=>({height:el.scrollHeight-el.clientHeight,rect:el.getBoundingClientRect().toJSON()}));
    if(dim.height<25){console.log("SCROLL_SHORT_ROUTE",route,dim.height);continue}
    assert.equal(await p.evaluate(()=>window.__scrollQA.blocking()),0,"ordinary native scroll must not wait on edge-back");
    const x=Math.round(dim.rect.left+dim.rect.width/2),y=Math.round(dim.rect.top+dim.rect.height*.5);
    await p.mouse.move(x,y);
    const probe=await startFrames(700);
    await p.mouse.wheel(0,Math.min(320,dim.height));
    // Do not add a second per-frame automation poll while measuring native wheel.
    const sample=summarize(await probe());
    const down=await top();assert(down>5,"measured native scroll must actually move");
    await p.waitForTimeout(160);
    await p.mouse.wheel(0,-Math.min(450,dim.height+80));
    await p.waitForFunction(n=>document.querySelector("#app>main.screen").scrollTop<n-3,down,{timeout:5000});
    assert.equal(await p.evaluate(()=>window.__scrollQA.blocking()),0);
    const result={route,engine:wk?"webkit":"chromium",displayMode,input:"native browser wheel",profile:wk?"narrow desktop WebKit":"Pixel 7",width,moved:down,...sample,...evaluate(sample,calibration)};
    timingResults.push(result);console.log("SCROLL_SAMPLE",JSON.stringify(result));
    if(wk&&process.env.EC_MOTION_ATTRIBUTION!=="0"&&result.rawOverBudget&&["#/home","#/decks","#/cards","#/new","#/list/gisa"].includes(route)){
      // Separately sample settled rendering and test-only paint isolation on
      // the same document. Never ship these material/visibility overrides:
      // they are attribution probes, not proposals to alter approved visuals.
      await p.waitForFunction(()=>typeof commanderArtworkStartup!=="undefined"?
        !commanderArtworkStartup&&!commanderArtworkRefresh:true,{},{timeout:4000,polling:200}).catch(()=>{});
      const paintVariants=[
        ["warm",null],
        ["backdrop-disabled","*,*::before,*::after{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}"],
        ["image-paint-disabled","main.screen img{visibility:hidden!important}"],
        ["restored",null]
      ];
      for(const [variant,css] of paintVariants){
        const style=css?await p.addStyleTag({content:css}):null;
        try{
          await pane.evaluate(el=>{el.scrollTop=0});
          await p.waitForTimeout(260);
          const state=await p.evaluate(()=>({
            artworkPending:!!(typeof commanderArtworkStartup!=="undefined"&&(commanderArtworkStartup||commanderArtworkRefresh)),
            images:document.querySelectorAll("main.screen img").length,
            incompleteImages:[...document.querySelectorAll("main.screen img")].filter(i=>!i.complete).length
          }));
          const warmDim=await pane.evaluate(el=>el.scrollHeight-el.clientHeight);
          assert(warmDim>=25,"paint diagnostic must retain scroll geometry");
          const probe=await startFrames(700);
          await p.mouse.wheel(0,Math.min(320,warmDim));
          const timings=summarize(await probe());
          const moved=await top();assert(moved>5,"paint diagnostic must actually scroll");
          console.log("SCROLL_ATTRIBUTION",JSON.stringify({route,variant,engine:"webkit",width,
            ...state,scrollRange:warmDim,moved,...timings,calibrated}));
        }finally{if(style)await style.evaluate(el=>el.remove())}
      }
      if(route==="#/new"&&displayMode==="headless"){
        const html=await p.evaluate(()=>{
          const root=document.documentElement.cloneNode(true);
          for(const el of root.querySelectorAll("script,iframe,object,embed,link[rel=modulepreload],link[rel=preload][as=script]"))el.remove();
          for(const el of root.querySelectorAll("*"))for(const attr of [...el.attributes])if(/^on/i.test(attr.name))el.removeAttribute(attr.name);
          return "<!doctype html>"+root.outerHTML;
        });
        staticNewSnapshot={html,range:await pane.evaluate(el=>el.scrollHeight-el.clientHeight)};
      }
      // Distinguish app activity at rest from rendering/scroll scheduling
      // during real input. JS-driven movement is diagnostic, never a proposed
      // replacement for native scrolling or a measure of physical touch FPS.
      if(["#/decks","#/cards","#/new","#/list/gisa"].includes(route)){
        for(const variant of ["idle","programmatic"]){
          await pane.evaluate(el=>{el.scrollTop=0});
          await p.waitForTimeout(260);
          const probe=await startFrames(700);
          if(variant==="programmatic")await pane.evaluate(el=>{
            const start=performance.now(),range=Math.min(320,el.scrollHeight-el.clientHeight);
            function advance(){
              const v=Math.min(1,(performance.now()-start)/500);
              el.scrollTop=range*v;
              if(v<1)requestAnimationFrame(advance);
            }
            requestAnimationFrame(advance);
          });
          const timings=summarize(await probe()),moved=await top();
          if(variant==="programmatic")assert(moved>5,"scripted diagnostic must advance scroll offset");
          console.log("SCROLL_MOVEMENT_ISOLATE",JSON.stringify({route,variant,engine:"webkit",width,moved,...timings,calibrated}));
        }
      }
    }
    exercised++;
  }
  // After acceptance samples: isolate the renderer without disturbing the
  // measured routes with a focus/visibility change.
  if(staticNewSnapshot){
        const staticUrl=new URL("__qa_static_motion_fixture",host.base).href;
        const handler=r=>r.fulfill({contentType:"text/html; charset=utf-8",body:staticNewSnapshot.html});
        await context.route(staticUrl,handler);
        const frozen=await context.newPage();
        try{
          await frozen.goto(staticUrl);await frozen.bringToFront();
          const still=frozen.locator("#app > main.screen");await still.waitFor();
          const dim=await still.evaluate(el=>{el.scrollTop=0;return {range:el.scrollHeight-el.clientHeight,rect:el.getBoundingClientRect().toJSON()}});
          if(dim.range>=25){
            await frozen.mouse.move(Math.round(dim.rect.left+dim.rect.width/2),Math.round(dim.rect.top+dim.rect.height*.5));
            const probe=await startFrames(700,frozen);
            await frozen.mouse.wheel(0,Math.min(320,dim.range));
            const timing=summarize(await probe()),moved=await still.evaluate(el=>el.scrollTop);
            console.log("SCROLL_STATIC_RENDER",JSON.stringify({route:"#/new",engine:"webkit",displayMode,range:dim.range,moved,...timing,comparable:Math.abs(dim.range-staticNewSnapshot.range)<=2&&moved>5,calibrated}));
          }else console.log("SCROLL_STATIC_RENDER",JSON.stringify({route:"#/new",comparable:false,range:dim.range}));
        }finally{await frozen.close();await context.unroute(staticUrl,handler);await p.bringToFront()}
  }
  assert.deepEqual(timingResults.map(row=>row.route).filter(route=>route!=="#/tools"),routes.filter(route=>route!=="#/tools"),"all seven core scroll routes must yield real movement samples");
  if(wk){
    await closeMeasuredWebKitContext(context,p);
    context=await fixture(devices["iPhone 13"]);
    p=await context.newPage();observe(p);pane=p.locator("#app > main.screen");
  }
  // The real route controller, with a meaningful predecessor, receives
  // contact events. These dispatched events verify ownership (not timing).
  await p.goto(host.base+"#/decks");await pane.waitFor();
  await p.locator('#app a[href^="#/deck/"]').first().tap();
  await p.locator(".deck-overview").waitFor();
  const edge=await p.evaluate(()=>{
    const el=document.querySelector("#app>main.screen");
    const count=()=>window.__scrollQA.blocking();
    const send=(name,x,y,active=true)=>{
      const finger={identifier:7,target:el,clientX:x,clientY:y};
      const event=new Event(name,{bubbles:true,cancelable:true});
      Object.defineProperties(event,{touches:{value:active?[finger]:[]},changedTouches:{value:[finger]}});
      el.dispatchEvent(event);return event.defaultPrevented;
    };
    send("touchstart",180,220);const center=count();send("touchmove",180,260);send("touchend",180,260,false);
    send("touchstart",32,220);const armed=count();const canceled=send("touchmove",34,265);const vertical=count();send("touchend",34,265,false);
    send("touchstart",32,220);const claimed=send("touchmove",80,222);send("touchend",130,225,false);
    return {center,armed,canceled,vertical,claimed,finished:count()};
  });
  assert.deepEqual(edge,{center:0,armed:1,canceled:false,vertical:0,claimed:true,finished:0});
  await p.waitForFunction(()=>location.hash==="#/decks");
  if(!wk){
    // Chromium device-protocol touch dispatch exercises the actual browser
    // cancellation and default scrolling path, unlike DOM-dispatched events.
    const cdp=await context.newCDPSession(p);
    async function drag(x,y,dx,dy){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y,id:1}]});
      for(let i=1;i<=6;i++){
        await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+dx*i/6,y:y+dy*i/6,id:1}]});
        await p.waitForTimeout(20);
      }
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    await navigateFixtureRoute(p,host.base+"#/home");await p.locator("#home-title").waitFor();
    await pane.evaluate(el=>{el.scrollTop=0});
    const rect=await pane.boundingBox();
    await drag(width/2,rect.y+rect.height*.75,0,-Math.min(200,rect.height*.4));
    await p.waitForFunction(()=>document.querySelector("#app>main.screen").scrollTop>5);
    assert.equal(await p.evaluate(()=>window.__scrollQA.blocking()),0);
    await p.goto(host.base+"#/decks");await p.locator(".deck-library-label").waitFor();
    await p.locator('#app a[href^="#/deck/"]').first().tap();await p.locator(".deck-overview").waitFor();
    const detail=await pane.boundingBox();
    await drag(32,detail.y+detail.height*.5,110,0);
    await p.waitForFunction(()=>location.hash==="#/decks");
    assert.equal(await p.evaluate(()=>window.__scrollQA.blocking()),0);
    await cdp.detach();
  }
  if(wk)await closeMeasuredWebKitContext(context,p);
  else await assertRuntime(p);
  for(const {key,evidence,message} of pendingNotices){
    if(evidence.has(key))networkNotices.push(message);
    else errors.push(message);
  }
  assert.deepEqual(errors,[]);
  console.log("SCROLL_FIXTURE_NETWORK_NOTICES",JSON.stringify({observedFeeds:[...observedFeeds],networkNotices}));
  console.log("SCROLL_BEHAVIOR_PASS",JSON.stringify({engine:wk?"webkit":"chromium",exercised,width,edge}));
  const missed=timingResults.filter(row=>row.verdict!=="within-budget");
  console.log("SCROLL_TIMING_RESULT",JSON.stringify({engine:wk?"webkit":"chromium",displayMode,width,measuredHz:calibration.measuredHz,expectedHz,verdict:!calibrated?"uncalibrated":missed.length?"over-budget":"within-budget",strict:process.env.EC_MOTION_STRICT==="1",tested:timingResults.length,missed:missed.map(row=>({route:row.route,verdict:row.verdict,p95:row.p95,max:row.max}))}));
  if(process.env.EC_MOTION_STRICT==="1")assert.deepEqual(missed,[],"browser frame diagnostic did not establish a calibrated pass");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
