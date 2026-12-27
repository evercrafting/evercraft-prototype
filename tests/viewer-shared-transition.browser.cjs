const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {assertNativeTouchCallout}=require("./support/native-touch-callout.cjs");
(async()=>{
 const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await(web?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{for(const device of web?["iPhone 13"]:["iPhone 13","Pixel 7"]){
  const c=await browser.newContext({...devices[device],serviceWorkers:"block"});
  await useLocalLibrary(c,"Viewer QA");
  await c.addInitScript(()=>{
   const animate=Element.prototype.animate;
   Element.prototype.animate=function(...args){
    const motion=animate.apply(this,args);
    if(window.holdSharedTransition&&(this.closest(".lb.is-shared-moving")||this.matches(".viewer.lb-source-fading .v-content"))){
      motion.pause();
      motion.currentTime=0;
    }
    return motion;
   };
  });
  await c.route(u=>u.origin!==new URL(server.base).origin,route=>{
   const url=new URL(route.request().url());
   return url.hostname==="cards.scryfall.io"?route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"}):route.abort();
  });
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(22000);p.on("pageerror",e=>errors.push(e.message));
  await p.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
  const list=p.locator("#listmain");
  const tile=p.getByRole("button",{name:/^Sol Ring.*open card detail/i});
  for(let attempt=0;;attempt++){
    try{await tile.waitFor({state:"visible"});await tile.scrollIntoViewIfNeeded();break;}
    catch(error){if(attempt>=3||!/not attached to the DOM/.test(error.message))throw error;await p.evaluate(()=>new Promise(requestAnimationFrame));}
  }
  const listBefore=await list.evaluate(el=>{window.listNode=el;return el.scrollTop;});
  await tile.tap({force:true});
  const viewer=p.locator(".viewer"),center=p.locator(".viewer .slot:not(.side) .slide").first();
  const lb=p.locator(".lb"),art=lb.locator(".lb-img:not([aria-hidden])"),close=lb.getByRole("button",{name:"Close enlarged card"});
  const source=await center.boundingBox();
  await p.evaluate(()=>{window.maxViewerCount=0;window.maxArts=0;new MutationObserver(()=>{
    window.maxViewerCount=Math.max(window.maxViewerCount,document.querySelectorAll(".lb").length);
    window.maxArts=Math.max(window.maxArts,document.querySelectorAll(".lb-stage img").length);
  }).observe(document.body,{subtree:true,childList:true});});
  async function open(){
    await center.tap({force:true});
    await art.waitFor();
  }
  const shape=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
  const settled=()=>p.waitForFunction(()=>document.querySelector(".lb.in:not(.is-shared-moving) .lb-img"));
  async function snapshotAt(ms){
   return await lb.evaluate(async(el,ms)=>{
    const children=[el,...el.querySelectorAll("*"),document.querySelector(".viewer .v-content")].filter(Boolean);
    const animations=children.flatMap(node=>node.getAnimations());
    assertNeverEmpty();
    function assertNeverEmpty(){if(!animations.length)throw new Error("Shared animation not active");}
    for(const animation of animations){animation.pause();animation.currentTime=ms;}
    await new Promise(requestAnimationFrame);
    const img=el.querySelector(".lb-img:not([aria-hidden])"),r=img.getBoundingClientRect();
    return {x:r.x,y:r.y,width:r.width,height:r.height,under:Number(getComputedStyle(document.querySelector(".viewer .v-content")).opacity),
      shade:Number(getComputedStyle(el.querySelector(".lb-bg")).opacity),regularScrim:Number(getComputedStyle(document.querySelector(".viewer .scrim")).opacity),shown:el.querySelectorAll(".lb-img").length,photo:img.currentSrc,
      control:Number(getComputedStyle(el.querySelector(".lb-x")).opacity),
      controlStart:Number(el.querySelector(".lb-x").getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined))?.effect.getKeyframes()[0].opacity)};
   },ms);
  }
  await p.evaluate(()=>window.holdSharedTransition=true);
  await open();
  await lb.evaluate(el=>{window.anchorCard=el.querySelector(".lb-img");});
  // Sample the real, held WAAPI transition at digital 120 Hz timestamps.
  // This verifies geometry, bitmap identity and matte continuity at 8.33 ms
  // steps, independently of the CI display's real refresh cadence.
  const digital120=[];
  for(let i=1;i<=10;i++)digital120.push(await snapshotAt(i*1000/120));
  for(let i=0;i<digital120.length;i++){
    const frame=digital120[i];
    assert(Number.isFinite(frame.width)&&frame.width>0&&frame.shown===1,"one valid visible bitmap on every simulated 120 Hz frame");
    assert(frame.under>=0&&frame.under<=1&&frame.shade>=0&&frame.shade<=1);
    assert.equal(frame.regularScrim,1);
    assert.equal(frame.photo,digital120[0].photo);
    if(i)assert(frame.width>=digital120[i-1].width-.75,"no reverse geometry during entry");
  }
  console.log("SIMULATED_120HZ_VIEWER",JSON.stringify({device,intervalMs:1000/120,samples:digital120.length,scanoutVerified:false}));
  const halfway=await snapshotAt(55);
  assert(halfway.width>source.width+8,JSON.stringify({halfway,source}));
  assert(halfway.under>0&&halfway.under<1&&halfway.shade>0&&halfway.shade<1);
  assert.equal(halfway.shown,1);
  assert.equal(halfway.regularScrim,1,"the underlying deck matte remains in force as the viewer controls crossfade");
  assert.equal(await center.evaluate(el=>getComputedStyle(el).visibility),"hidden");
  if(process.env.EVERCRAFT_SHARED_SCREEN)await p.screenshot({path:process.env.EVERCRAFT_SHARED_SCREEN+device.replace(/ /g,"-")+"-expand.png"});
  await close.evaluate(el=>el.click());
  const returning=await snapshotAt(15);
  assert(returning.width<=halfway.width+1&&returning.width>=source.width-2);
  assert.equal(returning.photo,halfway.photo);
  assert.equal(returning.controlStart,0,"even interrupted entrance retires close control immediately");
  assert.equal(returning.control,0);
  await p.evaluate(()=>window.holdSharedTransition=false);
  await art.evaluate(el=>el.click());
  await settled();
  assert(await art.evaluate(el=>el===window.anchorCard));
  assert.equal(await art.evaluate(img=>img.currentSrc),halfway.photo);
  // This actual full-card route is exercised by the required mobile release
  // runner. Native image context defaults must remain available, and ordinary
  // overlay controls must retain their native-callout suppression.
  await assertNativeTouchCallout(art,false,"settled full card native image actions",{checkSelection:false});
  await assertNativeTouchCallout(close,true,"full card close control");
  assert.equal(await art.evaluate(img=>img.draggable),false,"preserve the existing swipe/drag owner");
  if(process.env.EVERCRAFT_SHARED_SCREEN)await p.screenshot({path:process.env.EVERCRAFT_SHARED_SCREEN+device.replace(/ /g,"-")+"-full.png"});
  await close.evaluate(el=>el.click());
  await lb.waitFor({state:"detached"});
  assert.equal(await center.evaluate(el=>getComputedStyle(el).visibility),"visible");
  assert.equal(await viewer.evaluate(el=>getComputedStyle(el).opacity),"1");
  // One held real fullscreen return with the opacity layers sampled on
  // the artwork's clock. Preserve the preceding rapid reversal and ordinary
  // unheld return checks unchanged.
  await open();await settled();
  await p.evaluate(()=>window.holdSharedTransition=true);
  await close.evaluate(el=>el.click());
  const layerClock=await lb.evaluate(el=>{
    const art=el.querySelector(".lb-img").getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
    const nodes=[el.querySelector(".lb-bg"),document.querySelector(".viewer .v-content"),el.querySelector(".lb-x")];
    const layers=nodes.map(node=>node.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined)));
    const duration=art.effect.getTiming().duration;
    const samples=[0,.08,.12,.25,.42,.75,.95].map(progress=>{
      for(const animation of [art,...layers]){animation.pause();animation.currentTime=duration*progress;}
      return nodes.map(node=>Number(getComputedStyle(node).opacity));
    });
    const result={duration,durations:layers.map(a=>a.effect.getTiming().duration),samples};
    window.holdSharedTransition=false;
    for(const animation of [art,...layers])animation.finish();
    return result;
  });
  assert.deepEqual(layerClock.durations,Array(3).fill(layerClock.duration));
  for(const [matte,detail,control] of layerClock.samples)
    assert(matte>=0&&matte<=1&&detail>=0&&detail<=1&&Math.abs(matte+detail-1)<.02&&control<.005,JSON.stringify(layerClock));
  assert(layerClock.samples.some(([matte,detail])=>matte>.995&&detail<.005));
  assert(layerClock.samples.some(([matte,detail])=>matte<.95&&detail>.05));
  await lb.waitFor({state:"detached"});
  assert.equal(await center.evaluate(el=>getComputedStyle(el).visibility),"visible");
  async function rapid(loops){
   for(let n=0;n<loops;n++){
    await open();
    if(n%3===0)await p.evaluate(()=>history.back());
    else await close.evaluate(el=>el.click());
    await lb.waitFor({state:"detached"});
    assert.equal(await p.locator(".lb-shared-source-hidden").count(),0);
   }
  }
  await rapid(web?7:12);
  await open();await settled();
  const before=await lb.getAttribute("aria-label");
  await lb.press("ArrowRight");
  await p.waitForFunction(before=>document.querySelector(".lb").getAttribute("aria-label")!==before,before);
  const second=await art.getAttribute("alt");
  const secondLabel=await lb.getAttribute("aria-label");
  await lb.press("ArrowRight");
  await p.waitForFunction(before=>document.querySelector(".lb").getAttribute("aria-label")!==before,secondLabel);
  const selected=await art.getAttribute("alt");
  assert.equal(await p.locator("#vname").innerText(),"Sol Ring","Fullscreen arrows must not move the covered regular viewer");
  await p.evaluate(()=>{
    // Exercise both popstate and hashchange for a single fullscreen history
    // exit; even when both fire, the old route must not reopen the first card.
    history.replaceState(history.state,"",location.pathname+location.search+location.hash+"?fullscreen-fixture=1");
    history.back();
  });
  await lb.waitFor({state:"detached"});
  assert.equal(await p.locator("#vname").innerText(),selected);
  await open();await settled();
  // Touch navigation independently from keyboard ownership. Use native touch
  // dispatch in Chromium; virtual WebKit exposes DOM touch pointers here.
  const box=await art.boundingBox(),x=Math.round(box.x+box.width*.35),y=Math.round(box.y+box.height*.5);
  if(web){
    await lb.evaluate(async(el,{x,y})=>{
      const fire=(type,clientX)=>el.dispatchEvent(new PointerEvent(type,{
        pointerType:"touch",pointerId:4,isPrimary:true,bubbles:true,cancelable:true,clientX,clientY:y
      }));
      fire("pointerdown",x);
      for(const dx of [25,65,105]){
        fire("pointermove",x+dx);
        await new Promise(requestAnimationFrame);
      }
      fire("pointerup",x+110);
    },{x,y});
  }else{
    const cdp=await c.newCDPSession(p);
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y,id:4}]});
    for(const dx of [25,65,105]){
      await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+dx,y,id:4}]});
      await p.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await cdp.detach();
  }
  await p.waitForFunction(name=>document.querySelector(".lb-img:not([aria-hidden])")?.alt===name,second);
  await close.evaluate(el=>el.click());
  await lb.waitFor({state:"detached"});
  assert.equal(await p.locator("#vname").innerText(),second);
  assert.equal(await list.evaluate(el=>el===window.listNode&&el.scrollTop===window.listNode.scrollTop),true);
  assert.equal(await list.evaluate(el=>el.scrollTop),listBefore);
  await p.emulateMedia({reducedMotion:"reduce"});
  await open();await settled();
  assert.equal(await lb.evaluate(el=>el.querySelector(".lb-img").getAnimations().length),0);
  await close.evaluate(el=>el.click());await lb.waitFor({state:"detached"});
  assert.equal(await p.evaluate(()=>Boolean(history.state?.lb)),false,"fullscreen history must be acknowledged before detachment");
  // A normal Back after minimizing still dismisses the regular card. An
  // unrelated navigation must not be swallowed by the fullscreen receipt.
  await p.evaluate(()=>history.back());
  await viewer.waitFor({state:"detached"});
  await p.waitForURL(/#\/list\/gisa$/);
  assert.equal(await list.evaluate(el=>el.scrollTop),listBefore);
  await p.evaluate(()=>location.hash="#/cards");
  await p.locator("#cards-title").waitFor();
  await p.evaluate(()=>history.back());
  await p.waitForURL(/#\/list\/gisa$/);
  const max=await p.evaluate(()=>[window.maxViewerCount,window.maxArts]);
  assert.equal(max[0],1);
  assert(max[1]<=2,JSON.stringify(max));
  assert.deepEqual(errors,[]);
  console.log(device,"PASS: shared art and matte frames, interrupted reverse, rapid open/back/close, no duplicate dialogs, exact card/scroll, reduced motion");
  await c.close();
 }}finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});

