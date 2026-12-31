// Exact virtual launch through the real shell. Asset responses are controlled
// on loopback; never fetch owner data, card feeds or a remote artwork provider.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const cover="img/ghoulcaller-gisa-art.webp?qa=launch-cover";
const deck={id:"launch",name:"Readiness fixture",kind:"personal",cmd:["ghoulcaller-gisa"],
  cards:{"ghoulcaller-gisa":1,swamp:10},cover:{art:cover},pr:{},newAt:{},notes:[],runs:[],
  visibility:"private",status:"draft",opened:1765000000000};
const freshGate=()=>{let release;const promise=new Promise(resolve=>release=resolve);return {promise,release}};
const fonts=pathname=>/InterVariable(?:-latin)?\.woff2$/.test(pathname);
const hero=pathname=>/primary-3x2\/mountain-kingdom-(888|1290|1674)\.webp$/.test(pathname);
const stripWarm=(name,bytes)=>name!=="/index.html"?bytes:Buffer.from(bytes.toString().replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi,""));
const opts=(engine,width)=>({...devices[engine===chromium?"Pixel 7":"iPhone 13"],viewport:{width,height:844},screen:{width,height:844},deviceScaleFactor:1});
async function instrument(context){
  await useLocalLibrary(context,"Launch Fixture",{decks:{launch:deck},profile:{name:"Launch Fixture"}});
  await context.addInitScript(()=>{
    Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
    sessionStorage.setItem("evercraft:home-greeting:v2", JSON.stringify("morning:0"));
    localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
    window.qaMotion=[];window.qaShifts=[];window.qaLifecycleHidden=false;
    const hidden=Object.getOwnPropertyDescriptor(Document.prototype,"hidden").get;
    Object.defineProperty(document,"hidden",{configurable:true,get(){return window.qaLifecycleHidden||hidden.call(this)}});
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,options){
      if(this.closest(".primary-five-banner")){
        const image=this.closest(".primary-five-banner").querySelector("img");
        const launch=document.getElementById("evercraft-launch-check");
        const item={
          route:location.hash,id:this.id||this.className,start:performance.now(),
          font:document.fonts.check('680 32px Inter'),art:image.naturalWidth,
          cover:document.querySelector(".home-resume-tile .bg")?.naturalWidth||0,
          hidden:document.hidden,top:this.getBoundingClientRect().top,
          authPaint:launch&&getComputedStyle(launch).display,
          duration:options.duration,easing:options.easing,first:frames[0],frames,
          before:getComputedStyle(this).opacity,
          matrix:getComputedStyle(this).transform
        };
        window.qaMotion.push(item);
      }
      return animate.call(this,frames,options);
    };
    if(PerformanceObserver.supportedEntryTypes?.includes("layout-shift"))
      new PerformanceObserver(list=>window.qaShifts.push(...list.getEntries().filter(e=>!e.hadRecentInput).map(e=>e.value)))
        .observe({type:"layout-shift",buffered:true});
  });
}
const revealCount=page=>page.evaluate(()=>window.qaMotion.length);
const waitHome=page=>page.locator("#home-title").waitFor();
const waitCount=(page,count)=>page.waitForFunction(count=>window.qaMotion.length===count,count);
const stableBoxes=page=>page.evaluate(()=>[".bar","#capnav",".home-original-art",".home-resume-tile"].map(selector=>{
  const r=document.querySelector(selector).getBoundingClientRect();
  return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100);
}));
async function geometryCase(browser,engine,base,width,mode){
  const context=await browser.newContext({...opts(engine,width),serviceWorkers:"block"});
  await instrument(context);
  const gates={hero:freshGate(),font:freshGate(),cover:freshGate()},requested=new Set();
  let allow=false;
  await context.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==new URL(base).origin)return route.abort();
    const kind=hero(url.pathname)?"hero":fonts(url.pathname)?"font":url.searchParams.get("qa")==="launch-cover"?"cover":null;
    if(kind&&!allow){
      requested.add(kind);
      await gates[kind].promise;
      if(mode==="missing"&&kind==="hero")return route.fulfill({status:404,body:"Unavailable"});
    }
    await route.continue();
  });
  const page=await context.newPage(),errors=[];page.on("pageerror",err=>errors.push(err.message));
  try{
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    // Verify a cold admission waits for the finite first-frame artwork only;
    // then release synthetic assets before checking the actual visible shell.
    if(mode!=="stalled"){
      for(const gate of Object.values(gates))gate.release();
    }
    await waitHome(page);
    await page.getByRole("heading",{name:"Readiness fixture",exact:true}).waitFor();
    // The previous barrier was the actual regression: the title moved independently of the welcome. Require one welcome cue and no moving title.
    await waitCount(page,1);
    const motion=await page.evaluate(()=>window.qaMotion);
    assert.equal(await page.locator("#home-title").evaluate(e=>getComputedStyle(e).opacity),"1");
    const animated=motion.find(e=>e.id==="greet");
    assert.equal(animated.duration,1500);
    assert.equal(animated.easing,"cubic-bezier(.32,0,.32,1)");
    assert.deepEqual(animated.frames,[
      {opacity:0,transform:"translate(-8px,-4px)"},
      {opacity:.55,transform:"translate(-1px,-3px)",offset:.57},
      {opacity:1,transform:"translate(0,0)"}
    ]);
    assert(motion.every(e=>!e.hidden&&e.authPaint==="none"),"only the visible destination consumes the cue");
    assert.equal(await page.locator("[data-primary-entry-pending]").count(),0,"no stranded asset-dependent first pose");
    const first=await stableBoxes(page);
    assert(first[0][1]<30&&first[2][1]<200,"Auth/recovery status must not shove the mounted app down");
    assert.equal(await page.locator("#home-greeting-name").evaluate(e=>e.textContent),"","A local deck fixture is not a signed-in account");
    if(mode!=="missing"&&mode!=="stalled")assert(await page.locator("img.primary-artwork-image").evaluate(e=>e.naturalWidth>0));
    assert.equal(await page.locator("#evercraft-launch-check").evaluate(e=>getComputedStyle(e).position),"fixed");
    if(mode==="interrupted"){
      await page.getByRole("link",{name:"Cards",exact:true}).tap();
      await page.locator(".directory-hero h1").waitFor();
      assert.equal(await page.evaluate(()=>window.qaMotion.filter(e=>e.route==="#/cards").length),0);
      for(const gate of Object.values(gates))gate.release();
      assert.equal(await page.evaluate(()=>window.qaMotion.filter(e=>e.id==="greet").length),1,
        "abandoned Home cannot replay once delayed artwork arrives");
      return;
    }
    if(mode==="hidden")await page.evaluate(()=>{window.qaLifecycleHidden=true;document.dispatchEvent(new Event("visibilitychange"))});
    // Sample the actual compositor cue at exact progression points while
    // the images are still held; no second dip or geometry movement.
    if(mode!=="hidden"&&mode!=="stalled"){
      const samples=await page.locator("#greet").evaluate(async node=>{
        const animation=node.getAnimations().find(a=>a.id==="evercraft-text-reveal");
        if(!animation)return [];
        animation.pause();
        const samples=[];
        for(const ms of [0,375,855,1125,1499]){
          animation.currentTime=ms;
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
          const style=getComputedStyle(node),transform=new DOMMatrixReadOnly(style.transform);
          const art=node.closest(".primary-five-banner").querySelector("img").getBoundingClientRect();
          samples.push({opacity:+style.opacity,x:transform.e,y:transform.f,scale:[transform.a,transform.d],art:[art.x,art.y,art.width,art.height]});
        }
        animation.play();return samples;
      });
      assert.equal(samples.length,5,"greeting must be actively animating after first visible frame");
      assert.equal(samples[0].opacity,0);assert.deepEqual([samples[0].x,samples[0].y],[-8,-4]);
      assert(samples.every((f,i)=>!i||f.opacity>=samples[i-1].opacity));
      assert(samples.every(f=>f.scale[0]===1&&f.scale[1]===1&&JSON.stringify(f.art)===JSON.stringify(samples[0].art)));
      assert(samples.at(-1).opacity>.99);
    }
    if(mode==="stalled"){
      await page.waitForFunction(()=>[...document.querySelectorAll("#home-title,#greet")].every(e=>getComputedStyle(e).opacity==="1"));
      assert.equal(await revealCount(page),1,"a stalled asset never cancels or restarts an approved cue");
    }
    for(const gate of Object.values(gates))gate.release();
    if(mode==="missing"||mode==="stalled"){
      await page.waitForFunction(()=>document.querySelector("img.primary-artwork-image").complete);
      assert.equal(await page.getByRole("link",{name:"Decks",exact:true}).isEnabled(),true);
    }else await page.locator("img.primary-artwork-image").evaluate(img=>img.decode());
    await page.locator(".home-resume-tile .bg").evaluate(img=>img.decode());
    if(mode==="hidden")await page.evaluate(()=>{window.qaLifecycleHidden=false;document.dispatchEvent(new Event("visibilitychange"))});
    assert.equal(await revealCount(page),1,"asset completion and visible resume never replay the cue");
    assert.deepEqual(await stableBoxes(page),first,"hero, top bar, dock and deck tile are stationary through asset readiness");
    const shift=await page.evaluate(()=>window.qaShifts.reduce((total,value)=>total+value,0));
    assert(shift<.04,"Unexpected first-use layout shift "+shift);
    const entryCount=await revealCount(page);
    await page.evaluate(()=>{window.qaLifecycleHidden=true;document.dispatchEvent(new Event("visibilitychange"));window.qaLifecycleHidden=false;document.dispatchEvent(new Event("visibilitychange"))});
    assert.equal(await revealCount(page),entryCount,"Warm visibility return never replays greeting");
    assert(!(await page.evaluate(()=>document.querySelector("#home-title").getAnimations().length)));
    if(requested.size!==3)throw Error("Missing synthetic gate "+[...requested]);
    assert.deepEqual(errors,[]);
    if(process.env.EVERCRAFT_LAUNCH_SHOTS)await page.screenshot({path:`${process.env.EVERCRAFT_LAUNCH_SHOTS}-${engine.name()}-${width}.png`});
    console.log(engine.name(),width,mode,"motion start (ms)",motion[0].start.toFixed(0),"unprompted layout shift",shift);
  }finally{
    allow=true;
    for(const gate of Object.values(gates))gate.release();
    await context.close();
  }
}
const innerHeightFixture=844;
async function installedCase(browser,engine){
  let offline=false;
  const site=await serveHomeScreen(()=>process.cwd(),{connection:()=>offline?"offline":undefined});
  const base=site.base;
  const context=await browser.newContext(opts(engine,390));
  try{
    await instrument(context);
    // CDP interception can bypass the worker for Chromium's first navigation
    // in a new tab. This browser has resolver-isolated external network instead.
    if(engine!==chromium)await context.route(url=>url.origin!==new URL(base).origin,r=>r.abort());
    let page=await context.newPage();
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    await waitHome(page);
    await waitCount(page,1);
    const url=new URL(cover,base).href;
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==="activated");
    const ready=await page.evaluate(async url=>{
      const shell=document.querySelector('meta[name="evercraft-shell-version"]').content;
      const until=performance.now()+30000;
      while(performance.now()<until){
        if(navigator.serviceWorker.controller?.state==="activated"&&
          await (await caches.open("ec5-launch-art-v1")).match(url)&&
          await (await caches.open(shell)).match("index.html"))return true;
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      return false;
    },url);
    assert(ready,"Installed worker must control the actual shell and cache the exact cover before offline reopen");
    await page.evaluate(async()=>{
      await caches.delete("ec5-tile-art-v1");
      await caches.delete("ec5-card-art-v1");
    });
    await page.close();
    // A new page in the same installed storage profile models closing the UI
    // document and reopening, not a claim about a physical process kill.
    offline=true;
    page=await context.newPage();
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    await waitHome(page);
    await waitCount(page,1);
    const actual=await page.locator(".home-resume-tile .bg").evaluate(img=>img.currentSrc);
    assert.equal(actual,url);
    assert.equal(await page.evaluate(()=>window.qaMotion[0].authPaint),"none");
    console.log(engine.name(),"new offline installed document drew exact cached cover and animated only once when visibly ready");
  }finally{await context.close();await site.close()}
}
(async()=>{
  const host=await serveHomeScreen(()=>process.cwd(),{transform:stripWarm});
  try{
    for(const engine of [chromium,webkit]){
      if(process.env.ENGINE&&process.env.ENGINE!==engine.name())continue;
      const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]}:{});
      try{
        for(const [width,mode] of [[320,"cold"],[390,"cold"],[430,"hidden"],[390,"interrupted"],[390,"missing"],[390,"stalled"]])
          await geometryCase(browser,engine,host.base,width,mode);
        await installedCase(browser,engine);
      }finally{await browser.close()}
    }
  }finally{await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
