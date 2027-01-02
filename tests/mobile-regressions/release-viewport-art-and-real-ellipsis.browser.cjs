// Reproduce the owner's Home -> Explore -> New Releases and natural
// Commander ellipsis tap. Never seek an animation's currentTime.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const future=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
const feed={generated:new Date().toISOString(),as_of:future(0),previews:[],prints:[],fitsG:[],printsG:[],sl:[],sets:[],
 precons:[
  {id:"precon:nac:qa",title:"Nauctis Commander QA",deck:"QA",set:{code:"nac",parent_set_code:"nau",name:"Nauctis: The Sunken Realm Commander"},released:future(45),source:"https://magic.wizards.com/en/news/feature/collecting-nauctis-the-sunken-realm"},
  {id:"precon:mdc:qa",title:"Marvel Commander QA",deck:"QA",set:{code:"mdc",parent_set_code:"mdd",name:"Marvel: Darkhold Destiny Commander"},released:future(90),source:"https://magic.wizards.com/en/products/marvel/marvel-darkhold-destiny"}
 ]};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const [width,motion] of [[390,"no-preference"],[320,"reduce"]]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:motion});
   let releaseRail,railRequested,hold=true;
   const requestSeen=new Promise(resolve=>railRequested=resolve);
   const held=new Promise(resolve=>releaseRail=resolve);
   try{
    await useLocalLibrary(ctx,"Visible release artwork and real ellipsis QA");
    await ctx.route("**/*",async route=>{
     const url=new URL(route.request().url()),origin=new URL(host.base).origin;
     if(url.origin===origin){
      if(url.pathname.endsWith("/feed5.json"))return route.fulfill({json:feed});
      if(url.pathname.endsWith("/img/releases/mdd-darkhold.webp")&&hold){
       railRequested();await held;
      }
      return route.continue();
     }
     if(route.request().resourceType()==="image")return route.fulfill({path:"img/ghoulcaller-gisa-lg.webp",contentType:"image/webp",headers:{"access-control-allow-origin":"*"}});
     return route.fulfill({status:route.request().method()==="OPTIONS"?204:503,contentType:"application/json",
      headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept,content-type,cache-control,pragma"},
      body:route.request().method()==="OPTIONS"?undefined:"{}"});
    });
    const page=await ctx.newPage();page.setDefaultTimeout(25000);
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
    await page.locator("main.home-page").waitFor();
    // Observe the real first mount, not the eventually loaded result.
    await page.evaluate(()=>{
     window.releaseFirst=null;window.releaseFirstNode=null;
     window.releasePaintObserver=new MutationObserver(()=>{
      const img=document.querySelector(".magic-screen .magic-expansion-card img");
      if(!img)return;
      window.releaseFirst={ready:img.complete&&img.naturalWidth>0,source:img.getAttribute("src")};
      window.releaseFirstNode=img;window.releasePaintObserver.disconnect();
     });
     window.releasePaintObserver.observe(document.body,{childList:true,subtree:true});
     location.hash="#/new/previews";
    });
    await Promise.race([requestSeen,new Promise((_,reject)=>setTimeout(()=>reject(Error("Expected explicit near-viewport artwork preparation")),8000))]);
    await page.waitForTimeout(160);
    assert.equal(await page.evaluate(()=>window.releaseFirst),null,"do not publish a blank rail while its actual source is pending");
    hold=false;releaseRail();
    const rail=page.locator(".magic-screen .magic-expansion-card img").first();
    await rail.waitFor({state:"attached"});
    await page.waitForFunction(()=>window.releaseFirst!==null);
    assert.deepEqual(await page.evaluate(()=>window.releaseFirst),{ready:true,source:"img/releases/mdd-darkhold.webp"},"first published rail frame already owns decoded exact art");
    await page.evaluate(()=>location.hash="#/home");
    await page.locator("main.home-page").waitFor();
    await page.evaluate(()=>location.hash="#/new/previews");
    await rail.waitFor({state:"attached"});
    assert.equal(await rail.evaluate(img=>img===window.releaseFirstNode&&img.complete&&img.naturalWidth>0),true,"warm return reuses the exact raster, not another decoder");
    await page.evaluate(()=>location.hash="#/list/gisa");
    const dot=page.locator('#decklist-results button[data-quick-from="decklist"]').first();
    await dot.waitFor({state:"visible"});
    // Capture real presented geometry on consecutive animation frames after
    // an ordinary device tap. No manipulation of animation clocks/styles.
    for(let repeat=0;repeat<2;repeat++){
     await dot.evaluate(button=>{
      const svg=button.querySelector("svg");
      window.realDotSample=null;
      const start=button.getBoundingClientRect(),base=svg.getBoundingClientRect();
      button.addEventListener("pointerdown",()=>{
       const samples=[],at=performance.now();
       const sample=now=>{
        const b=button.getBoundingClientRect(),g=svg.getBoundingClientRect();
        samples.push({time:now-at,ratio:g.width/base.width,width:b.width,startWidth:start.width,menu:!!document.querySelector(".deck-card-menu")});
        const active=document.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback"&&(a.playState==="running"||a.pending));
        if(now-at<1500)requestAnimationFrame(sample);
        else window.realDotSample=samples;
       };
       requestAnimationFrame(sample);
      },{once:true});
     });
     await dot.tap();
     const menu=page.locator(".deck-card-menu");await menu.waitFor({state:"visible"});
     assert.match(await menu.innerText(),/Change commander/,"reproduce the first Commander control in the owner's recording");
     await page.waitForFunction(()=>window.realDotSample!==null);
     const samples=await page.evaluate(()=>window.realDotSample);
     if(samples.length<3){
      const visibility=await page.evaluate(()=>document.visibilityState);
      console.error("Insufficient presented frames",{engine,width,motion,repeat,visibility,samples,loadAverage:require("node:os").loadavg()});
     }
     assert(samples.length>=3);
     assert(samples.every(x=>Math.abs(x.width-x.startWidth)<.25),"button geometry must not move");
     const duringMenu=samples.filter(x=>x.menu);
     if(motion==="no-preference"){
      assert(duringMenu.filter(x=>x.ratio<=.92&&x.ratio>=.78).length>=2,"actual menu-open frames must visibly compress the ellipsis");
      assert(Math.abs(samples.at(-1).ratio-1)<.02,"glyph rebounds to resting scale");
     }else assert(samples.every(x=>Math.abs(x.ratio-1)<.02),"respect reduced motion");
     await page.keyboard.press("Escape");await menu.waitFor({state:"detached"});
    }
    assert.deepEqual(errors,[]);
    console.log(engine,width,motion,"visible release artwork first frame and natural commander ellipsis PASS");
   }finally{hold=false;releaseRail();await ctx.unrouteAll({behavior:"wait"});await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
