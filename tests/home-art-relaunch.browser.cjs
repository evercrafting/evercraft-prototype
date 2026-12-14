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
          duration:options.duration,first:frames[0]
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
    await waitHome(page);
    await page.getByRole("heading",{name:"Readiness fixture",exact:true}).waitFor();
    assert.equal(await revealCount(page),0,"No entrance runs before the visible asset barrier");
    const first=await stableBoxes(page);
    assert(first[0][1]<30&&first[2][1]<200,"Auth/recovery status must not shove the mounted app down");
    assert.equal(await page.locator("#home-greeting-name").evaluate(e=>e.textContent),"Launch Fixture");
    assert.equal(await page.locator("img.primary-artwork-image").evaluate(e=>e.naturalWidth),0);
    assert.equal(await page.locator("#evercraft-launch-check").evaluate(e=>getComputedStyle(e).position),"fixed");
    if(mode==="interrupted"){
      const cards=page.getByRole("link",{name:"Cards",exact:true});
      await cards.tap();
      await page.locator(".directory-hero h1").waitFor();
      for(const gate of Object.values(gates))gate.release();
      await page.waitForFunction(()=>window.qaMotion.some(e=>e.route==="#/cards"));
      assert.equal(await page.evaluate(()=>window.qaMotion.some(e=>e.id==="home-title")),false);
      console.log(engine.name(),width,"rapid cold navigation remains interactive, abandoned Home does not animate");
      return;
    }
    if(mode==="hidden")await page.evaluate(()=>{window.qaLifecycleHidden=true;document.dispatchEvent(new Event("visibilitychange"))});
    const later=page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    gates.font.release(); gates.hero.release();
    await later;
    assert.equal(await revealCount(page),0,"Home waits for the still-pending visible local cover");
    gates.cover.release();
    await page.locator(".home-resume-tile .bg").evaluate(img=>img.decode());
    if(mode==="missing"){
      await page.waitForFunction(()=>document.querySelector("img.primary-artwork-image").complete);
      assert.equal(await revealCount(page),0,"No decorative reveal over failed artwork");
      assert.equal(await page.getByRole("link",{name:"Decks",exact:true}).isEnabled(),true);
      assert.deepEqual(await stableBoxes(page),first,"Failed artwork still reserves the normal 3:2 region and cover");
      console.log(engine.name(),width,"failed picture falls back without geometry change or blocked input");
      return;
    }
    await page.locator("img.primary-artwork-image").evaluate(img=>img.decode());
    if(mode==="hidden"){
      assert.equal(await revealCount(page),0,"A hidden page must not consume the initial entrance");
      await page.evaluate(()=>{window.qaLifecycleHidden=false;document.dispatchEvent(new Event("visibilitychange"))});
    }
    await waitCount(page,2);
    const motion=await page.evaluate(()=>window.qaMotion);
    assert(motion.every(e=>e.art>0&&e.cover>0&&e.font&&!e.hidden&&e.top<innerHeightFixture&&e.authPaint==="none"),
      JSON.stringify(motion));
    assert.equal(motion.find(e=>e.id==="home-title").first.transform,"translateY(5px)");
    assert.equal(motion.find(e=>e.id==="greet").duration,380);
    assert.deepEqual(await stableBoxes(page),first,"Hero, top bar, dock and deck tile are stationary through readiness");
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
    await waitCount(page,2);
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
    await waitCount(page,2);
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
        for(const [width,mode] of [[320,"cold"],[390,"cold"],[430,"hidden"],[390,"interrupted"],[390,"missing"]])
          await geometryCase(browser,engine,host.base,width,mode);
        await installedCase(browser,engine);
      }finally{await browser.close()}
    }
  }finally{await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
