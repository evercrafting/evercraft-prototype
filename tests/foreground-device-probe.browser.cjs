const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const html=(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes;
const retina=3;
const ready=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
function stripeNoise(png,box){
 const [x0,x1,y0,y1]=box.map(value=>Math.round(value*retina));const rows=[];
 for(let y=y0;y<y1;y++){
  const values=[];for(let x=x0;x<x1;x++)values.push(png.data[(y*png.width+x)*4+1]);
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  rows.push(values.reduce((acc,v)=>acc+(v-mean)**2,0)/values.length);
 }
 return Math.sqrt(rows.reduce((a,b)=>a+b,0)/rows.length);
}
function distance(a,b,box){
 const [x0,x1,y0,y1]=box.map(value=>Math.round(value*retina));let sum=0,count=0;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const index=(y*a.width+x)*4;
  for(let channel=0;channel<3;channel++){sum+=Math.abs(a.data[index+channel]-b.data[index+channel]);count++}
 }
 return sum/count;
}
async function run(host,engine){
 const ch=engine===chromium,doWorker=ch&&process.env.EVERCRAFT_PROBE_NATIVE==="1";
 const browser=await engine.launch(ch?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]}:{});
 const browserOpts={...devices["iPhone 13"],viewport:{width:390,height:844},deviceScaleFactor:retina,reducedMotion:"reduce",serviceWorkers:doWorker?"allow":"block"};
 try{
  const normal=await browser.newContext({...browserOpts,serviceWorkers:"block"});await useLocalLibrary(normal,"Normal guest QA");
  await normal.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
  const defaultPage=await normal.newPage();await defaultPage.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
  const defaultBrand=defaultPage.locator(".brand");
  await defaultBrand.waitFor();
  for(let tap=0;tap<6;tap++)await defaultBrand.tap();
  assert.equal(await defaultPage.locator(".ec-fg-panel,[data-ec-fg-mode],.ec-fg-paint-plane").count(),0,"Browser mode has no visible/default diagnostic");
  await normal.close();

  const ctx=await browser.newContext(browserOpts);await useLocalLibrary(ctx,"Foreground Probe QA");
  await ctx.addInitScript(()=>{Object.defineProperty(navigator,"standalone",{value:true});document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sat","24px"))});
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(25000);const errors=[];page.on("pageerror",error=>errors.push(error.message));
  const href=host.base+"#/home";
  await page.goto(href,{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
  if(doWorker){
    await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error("Actual service-worker readiness timed out")),22000))]));
    await page.reload({waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    console.log("Chromium actual candidate worker controls the standalone fixture.");
  }
  await page.locator(".primary-five-banner img").evaluate(im=>im.decode());
  const app=page.locator("#app"),main=app.locator(":scope > main"),brand=page.locator(".brand"),panel=page.locator(".ec-fg-panel");
  assert.equal(await panel.count(),0);
  const storage=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
  await main.evaluate(el=>{el.scrollTop=180});
  await page.waitForFunction(()=>document.querySelector("#app>.bar").classList.contains("scrolled"));
  const openNotice=async()=>{
    await page.locator(".notify-bell").tap();
    await page.locator(".notification-sheet").waitFor();
    await page.evaluate(ready);
  };
  const closeNotice=async()=>{
    await page.locator('.notification-sheet button[data-a="closesheet"]').tap();
    await page.locator(".notification-sheet").waitFor({state:"detached"});
  };
  await openNotice();
  const noticeHeading=await page.locator(".notification-sheet .notify-header h3").boundingBox();
  const noticeBase=PNG.sync.read(await page.screenshot({scale:"device"}));
  await closeNotice();
  await page.evaluate(()=>{
    const stripe=document.createElement("div");
    stripe.id="probe-fixture-stripes";
    stripe.style.cssText="position:fixed;inset:0 0 auto;height:180px;background:repeating-linear-gradient(90deg,#101010 0px 3px,#e4eef6 3px 6px);pointer-events:none";
    document.querySelector("#app>main").append(stripe);
    window.savedPlane=document.querySelector(".primary-header-frost");
  });
  const geometry=()=>page.evaluate(()=>{
    const rect=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
    const material=document.querySelector(".primary-header-frost"),bar=document.querySelector("#app>.bar");
    const style=getComputedStyle(material);
    const link=document.querySelector('link[rel="stylesheet"][href^="styles.css?"]');
    return {glass:rect(material),box:rect(bar),controls:[...bar.querySelectorAll(".bar-row,.brand .i,.brand .w,.ib,.notify-bell,.avbtn")].map(rect),
      same:material===window.savedPlane,parent:material.parentElement.className,filter:style.backdropFilter,tint:style.backgroundColor,image:style.backgroundImage,
      pointer:style.pointerEvents,css:!!link.sheet,mark:document.documentElement.dataset.ecFgMode||null};
  });
  const def=await geometry();assert.equal(def.mark,null);assert.equal(def.pointer,"none");assert(def.css);
  const defaultFrame=PNG.sync.read(await page.screenshot({scale:"device"}));
  const diagnosticStorage=()=>page.evaluate(async()=>{
    const read=store=>Object.fromEntries(Object.keys(store).sort().map(key=>[key,store.getItem(key)]));
    return {persistent:read(localStorage),session:read(sessionStorage),cacheNames:(await caches.keys()).sort()};
  });
  const initialStorage=await diagnosticStorage();
  const tapSix=async()=>{for(let tap=0;tap<6;tap++)await brand.tap();await panel.waitFor()};
  await tapSix();
  await page.waitForFunction(()=>document.querySelector("[data-ec-fg-build]")?.textContent.includes("foreground-probe1"));
  await panel.getByText("Build and rendering details",{exact:true}).first().click();
  const report=await panel.locator("textarea").inputValue();
  assert.match(report,/Standalone: true/);assert.match(report,/DPR: 3/);assert.match(report,/Loaded styles.css: 5\.0\..*foreground-probe1; computed marker: foreground-probe1/);
  assert.match(report,/Executing app\.js: 5\.0\..*foreground-probe1 \(foreground-probe1\)/);
  assert.match(report,doWorker?/Worker consistency: matches HTML/:/Worker consistency: uncontrolled/);
  assert(!report.includes("Foreground Probe QA"),"No account label in report");
  await panel.getByText("Build and rendering details",{exact:true}).first().click();
  const samples={},shots={};
  const mode=async value=>{
    await panel.locator('[data-ec-fg-choice="'+value+'"]').click();
    await page.evaluate(ready);
    samples[value]=await geometry();
    const screenshot=await page.screenshot({scale:"device"});
    shots[value]=PNG.sync.read(screenshot);
    if(process.env.EVERCRAFT_PROBE_SHOTS)fs.writeFileSync(path.join(process.env.EVERCRAFT_PROBE_SHOTS,engine.name()+"-"+value+".png"),screenshot);
  };
  await mode("A");await mode("B");await mode("C");await mode("D");
  for(const [letter,actual] of Object.entries(samples)){
    assert.deepEqual(actual.glass,def.glass,letter+" material rectangle");
    assert.deepEqual(actual.box,def.box,letter+" header rectangle");
    assert.deepEqual(actual.controls,def.controls,letter+" foreground geometry");
    assert.equal(actual.tint,def.tint,letter+" tint");assert.equal(actual.image,def.image,letter+" sheen");assert(actual.same,letter+" same material node");
    assert.equal(actual.pointer,"none",letter+" inert material");
  }
  assert.equal(samples.A.filter,def.filter);assert.equal(samples.B.filter,"none");assert.equal(samples.C.filter,def.filter);assert.equal(samples.D.filter,def.filter);
  assert.equal(samples.C.parent,"ec-fg-paint-plane");assert.notEqual(samples.A.parent,"ec-fg-paint-plane");
  const roi=[192,272,34,48];
  assert(distance(defaultFrame,shots.A,roi)<.15,"Default and A have the same underlying background paint");
  assert.deepEqual(await diagnosticStorage(),initialStorage,"Changing A/B/C/D must not write local/session storage or create/clear caches");
  const noise=Object.fromEntries(Object.entries(shots).map(([key,shot])=>[key,stripeNoise(shot,roi)]));
  console.log(engine.name(),"DPR3 actual backdrop pattern variation (A/B/C/D)",noise);
  if(ch){
    assert(noise.B>7&&noise.A<noise.B*.60&&noise.C<noise.B*.60,JSON.stringify(noise));
    assert(distance(shots.A,shots.C,roi)<1,"Retained C backdrop is materially equivalent to A in Chromium");
  }else {
    assert(noise.C<=noise.B+2&&noise.A<=noise.B+2);
    console.log("WPE may not rasterize blur; report only actual sample and computed parity.");
  }

  // Deliberately synthetic neutral vs actual placement transforms for D isolation.
  await page.addStyleTag({content:'.bar-row {transform:translateZ(0);will-change:transform;backface-visibility:hidden}.bar .brand .w{transform:translateX(1px)}'});
  const original=await geometry();
  await mode("D");
  assert.deepEqual(samples.D.controls,original.controls,"D never moves a foreground atom");
  assert.equal(await page.locator(".bar-row").getAttribute("data-ec-fg-transform"),"");
  assert.equal(await page.locator(".bar-row").getAttribute("data-ec-fg-will-change"),"");
  assert.equal(await page.locator(".bar-row").getAttribute("data-ec-fg-backface"),"");
  assert.equal(await page.locator(".bar .brand .w").getAttribute("data-ec-fg-transform"),null);
  assert.match(await panel.locator("[data-ec-fg-status]").textContent(),/placement transform kept/);
  await mode("A");assert.equal(await page.locator("[data-ec-fg-transform],[data-ec-fg-will-change],[data-ec-fg-backface]").count(),0);
  await mode("C");
  await panel.getByRole("button",{name:"Hide controls"}).click();
  await panel.waitFor({state:"hidden"});
  assert.equal(await page.locator("html").getAttribute("data-ec-fg-mode"),"C");
  await openNotice();
  assert.equal(await page.locator(".ec-fg-paint-plane,.primary-header-frost").count(),0,"C respects the existing overlay boundary");
  assert.deepEqual(await page.locator(".notification-sheet .notify-header h3").boundingBox(),noticeHeading);
  const noticeProbe=PNG.sync.read(await page.screenshot({scale:"device"}));
  const {x,y,width,height}=noticeHeading;
  assert(distance(noticeBase,noticeProbe,[x,x+width,y,y+height])<=1,"The hidden comparison panel must not soften or move notification text");
  await closeNotice();
  await page.locator(".ec-fg-paint-plane .primary-header-frost").waitFor();
  await tapSix();
  assert.equal(await panel.getByRole("button",{name:/C · Independent material plane/}).getAttribute("aria-pressed"),"true");
  await panel.getByRole("button",{name:"Exit comparison"}).click();
  assert.equal(await panel.count(),0);
  assert.equal(await page.locator("html").getAttribute("data-ec-fg-mode"),null);
  await page.locator("#app>.primary-header-frost").waitFor();
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks),storage);
  assert.deepEqual(errors,[]);
  console.log(engine.name(),"production Home entry, standalone-only hidden opt-in, guide/report, geometry parity, independent plane, reversible modes and unchanged saved decks PASS");
 }finally{await browser.close()}
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),process.env.EVERCRAFT_PROBE_NATIVE==="1"?{}:{transform:html});
 try{for(const engine of [chromium,webkit])if(!process.env.EVERCRAFT_QA_ENGINE||process.env.EVERCRAFT_QA_ENGINE===engine.name())await run(host,engine)}
 finally{await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
