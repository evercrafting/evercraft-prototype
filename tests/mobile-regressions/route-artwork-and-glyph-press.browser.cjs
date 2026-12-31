// Normal guest routes and physical touch tap, with local fixture data only.
// A newly built route must mount its previously decoded exact image, not
// merely start the same network URL again.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const [width,motion] of [[390,"no-preference"],[320,"reduce"]]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:motion});
   try{
    await useLocalLibrary(ctx,"Route artwork continuity QA");
    await ctx.route("**/*",route=>{
     const url=new URL(route.request().url()),origin=new URL(host.base).origin;
     if(url.origin===origin)return route.continue();
     if(route.request().resourceType()==="image")return route.fulfill({path:"img/ghoulcaller-gisa-lg.webp",contentType:"image/webp",headers:{"access-control-allow-origin":"*"}});
     return route.fulfill({status:route.request().method()==="OPTIONS"?204:503,contentType:"application/json",
      headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma"},
      body:route.request().method()==="OPTIONS"?undefined:"{}"});
    });
    const page=await ctx.newPage();page.setDefaultTimeout(25000);
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(host.base+"#/list/gisa");
    const art=page.locator("#decklist-results img.cardimg[data-im][src]").first();
    await art.waitFor({state:"visible"});
    await art.evaluate(img=>img.decode());
    for(let cycle=0;cycle<2;cycle++){
     await art.evaluate(img=>{
      window.previousExactArtwork=img;window.firstReturnArtwork=null;
      window.previousExactSource=img.getAttribute("src");
      window.routeArtworkObserver?.disconnect();
     });
     await page.evaluate(()=>location.hash="#/home");
     await page.waitForFunction(()=>!document.querySelector("#listmain")&&location.hash==="#/home");
     assert.equal(await page.evaluate(()=>window.previousExactArtwork.isConnected),false);
     await page.evaluate(()=>{
      const observer=new MutationObserver(()=>{
       const image=document.querySelector("#decklist-results img.cardimg[data-im][src]");
       if(!image)return;
       window.firstReturnArtwork={same:image===window.previousExactArtwork,
        exact:image.getAttribute("src")===window.previousExactSource,
        ready:image.complete&&image.naturalWidth>0};
       observer.disconnect();
      });
      window.routeArtworkObserver=observer;observer.observe(document.body,{childList:true,subtree:true});
      location.hash="#/list/gisa";
     });
     await page.waitForFunction(()=>window.firstReturnArtwork!==null);
     assert.deepEqual(await page.evaluate(()=>window.firstReturnArtwork),{same:true,exact:true,ready:true},"first mounted frame retains exact decoded card on return");
    }
    const dot=page.getByRole("button",{name:"Card actions for Sol Ring",exact:true}).first();
    await dot.scrollIntoViewIfNeeded();
    // This samples the actual rendered intermediate keyframe of the ordinary
    // touch-owned animation. It does not change the menu or runtime control.
    await dot.evaluate(button=>{
     const svg=button.querySelector("svg");window.glyphFeedback=null;
     button.addEventListener("pointerdown",()=>{
      const a=button.getAnimations().find(a=>a.id==="evercraft-shared-tap-feedback");
      const outer=button.getBoundingClientRect(),inner=svg.getBoundingClientRect();
      if(a)a.currentTime=80;
      const pressedOuter=button.getBoundingClientRect(),pressed=svg.getBoundingClientRect();
      window.glyphFeedback={animated:!!a,outer:pressedOuter.width,previousOuter:outer.width,
       glyph:pressed.width,nominal:parseFloat(getComputedStyle(svg).inlineSize),initial:inner.width,
       actualScale:parseFloat(getComputedStyle(svg).scale)||1};
     });
    });
    for(let i=0;i<2;i++){
     await dot.tap();
     const menu=page.locator(".deck-card-menu");await menu.waitFor();
     const got=await page.evaluate(()=>window.glyphFeedback);
     assert.equal(got.animated,motion==="no-preference");
     assert(Math.abs(got.outer-got.previousOuter)<.25,"the button and hit target stay stationary");
     if(motion==="no-preference"){
      assert(got.actualScale>.80&&got.actualScale<.96,"the rendered ellipsis itself visibly compresses");
      assert(got.glyph<got.nominal*.96);
     }else assert(Math.abs(got.actualScale-1)<.01);
     await page.keyboard.press("Escape");await menu.waitFor({state:"detached"});
     await page.waitForFunction(()=>{const b=[...document.querySelectorAll('button[data-quick-from="decklist"]')];
      return b.every(e=>!e.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")&&
       Math.abs((parseFloat(getComputedStyle(e.querySelector("svg")).scale)||1)-1)<.01);
     });
    }
    assert.deepEqual(errors,[]);
    console.log(engine,width,motion,"exact artwork first-frame return and glyph-only tap PASS");
   }finally{await ctx.unrouteAll({behavior:"wait"});await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
