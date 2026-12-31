const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");

// Run through the mandatory append-only mobile lane on both existing engines. Sample the real held artwork flight, not an
// animation timing guess or a screenshot taken only after settlement.
async function assertCardChromeHandoff(page,base){
  await page.emulateMedia({reducedMotion:"no-preference"});
  const routes=[
    {name:"Deck Edit",hash:"#/list/gisa",root:".viewer",tile:"button.open",art:".viewer .slot:not(.side) .slide",close:".v-close"},
    {name:"Card Directory",hash:"#/cards",root:".viewer.browse-card-viewer",tile:'[data-release-group="directory"] [data-cxpick]',art:'.viewer.browse-card-viewer #track .slot:nth-child(3) .slide',close:".v-close"},
    {name:"Commander Discovery",hash:"#/cards/commanders?view=catalog",root:".viewer.browse-card-viewer",tile:'[data-a="commander-discover-detail"]',art:'.viewer.browse-card-viewer #track .slot:nth-child(3) .slide',close:".v-close"},
    {name:"New Releases",hash:"#/new/revealed",root:".viewer.browse-card-viewer",tile:'[data-release-group="previews"] [data-cxpick]',art:'.viewer.browse-card-viewer #track .slot:nth-child(3) .slide',close:".v-close"}
  ];
  const errors=[];
  const onError=error=>errors.push(error.message);
  // This journey uses the packaged catalog, not the external price service.
  // Mirror the existing density journey's deterministic offline API miss and
  // explicit CORS preflight so WebKit does not raise a spurious error when a
  // background price request from one route overlaps the next navigation.
  // Keep the unfiltered pageerror assertion and all real card/artwork gestures.
  const fixtureOrigin=new URL(base).origin;
  const offlineCardAPI=url=>url.hostname==="api.scryfall.com"&&url.pathname.startsWith("/cards/")&&url.searchParams.get("format")!=="image";
  const offlineCardResponse=route=>{
    const req=route.request();
    const requested=req.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma";
    const headers={"access-control-allow-origin":fixtureOrigin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":requested,"vary":"Origin, Access-Control-Request-Headers","cache-control":"no-store"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    return route.fulfill({status:404,headers,contentType:"application/json",body:JSON.stringify({object:"error",status:404,code:"not_found",details:"Offline fixture"})});
  };
  await page.route(offlineCardAPI,offlineCardResponse);
  page.on("pageerror",onError);
  const sameRect=(a,b,label)=>{
    for(const edge of ["x","y","width","height"])assert(Math.abs(a[edge]-b[edge])<=1.1,label+" "+edge+": "+JSON.stringify({a,b}));
  };
  try{
    for(const route of routes){
      await page.goto(base+route.hash,{waitUntil:"domcontentloaded"});
      const tile=route.name==="Deck Edit"?page.getByRole("button",{name:/^Sol Ring.*open card detail/i}):page.locator(route.tile).first();
      // Resolve only an obsolete setup tile, not a failed card-opening gesture.
      for(let attempt=0;;attempt++){
        try{await tile.waitFor({state:"visible"});await tile.scrollIntoViewIfNeeded();break;}
        catch(error){if(attempt>=2||!/not attached to the DOM/.test(error.message))throw error;await page.evaluate(()=>new Promise(requestAnimationFrame));}
      }
      await tile.tap({force:true});
      await page.waitForFunction(({root,close})=>{
        const detail=document.querySelector(root),button=detail?.querySelector(close),art=detail?.querySelector(root.startsWith(".viewer")?"#track .slot:nth-child(3) .slide img.hi.on":"#cdimg img");
        return button&&art?.naturalWidth&&!detail.matches(".decklist-shared-transition,.discovery-shared-transition")&&
          !detail.getAnimations().length&&getComputedStyle(button).visibility==="visible";
      },route);
      await page.evaluate(()=>{
        const original=Element.prototype.animate;
        window.chromeHeld=true;
        Element.prototype.animate=function(...args){
          const animation=original.apply(this,args);
          if(window.chromeHeld&&(this.closest(".lb.is-shared-moving")||this.matches(".viewer.lb-source-fading .v-content"))){
            animation.pause();animation.currentTime=0;
          }
          return animation;
        };
      });
      const source=page.locator(route.root);
      const art=page.locator(route.art).first();
      for(let repeat=0;repeat<2;repeat++){
        await art.scrollIntoViewIfNeeded();
        const detail=await source.evaluate((root,close)=>{
          const shape=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
          return {close:shape(root.querySelector(close)),grip:shape(root.querySelector(".card-viewer-grip"))};
        },route.close);
        await page.evaluate(()=>window.chromeHeld=true);
        await art.tap({force:true});
        const lb=page.locator(".lb");
        await lb.waitFor();
        const samples=await lb.evaluate(async(el,route)=>{
          const source=document.querySelector(route.root),close=el.querySelector(".lb-x"),grip=el.querySelector(".card-viewer-grip");
          const animations=[el,...el.querySelectorAll("*"),source?.querySelector(".v-content")].filter(Boolean).flatMap(n=>n.getAnimations());
          const artwork=el.querySelector(".lb-img").getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
          if(!artwork)throw Error("Expected a held real card artwork flight");
          const duration=artwork.effect.getTiming().duration;
          function pose(node){
            const r=node.getBoundingClientRect(),style=getComputedStyle(node);
            return {x:r.x,y:r.y,width:r.width,height:r.height,opacity:Number(style.opacity),visibility:style.visibility,
              hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest(".lb-x,.card-viewer-grip")===node,
              animations:node.getAnimations().length};
          }
          const output=[];
          for(const progress of [0,.10,.25,.50,.75,.95]){
            for(const a of animations){a.pause();a.currentTime=duration*progress;}
            await new Promise(requestAnimationFrame);
            output.push({progress,close:pose(close),grip:pose(grip),
              sourceClose:pose(source.querySelector(route.close)).visibility,
              sourceGrip:pose(source.querySelector(".card-viewer-grip")).visibility});
          }
          window.chromeHeld=false;
          for(const animation of animations)animation.play();
          return output;
        },route);
        for(const frame of samples){
          const label=route.name+" repeat "+repeat+" frame "+frame.progress;
          sameRect(frame.close,detail.close,label+" X");
          sameRect(frame.grip,detail.grip,label+" grip");
          for(const control of [frame.close,frame.grip]){
            assert.equal(control.opacity,1,label+" no blink");
            assert.equal(control.visibility,"visible",label);
            assert.equal(control.animations,0,label+" no competing top-control animation");
            assert(control.hit,label+" foreground owns the hit target");
          }
          assert.equal(frame.sourceClose,"hidden",label+" only one X may paint");
          assert.equal(frame.sourceGrip,"hidden",label+" only one grip may paint");
        }
        await page.waitForFunction(()=>document.querySelector(".lb.in:not(.is-shared-moving) .lb-img"));
        await lb.getByRole("button",{name:"Close enlarged card"}).tap();
        await lb.waitFor({state:"detached"});
        const restored=await source.evaluate((root,close)=>{
          const shape=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,visibility:getComputedStyle(el).visibility};};
          return {close:shape(root.querySelector(close)),grip:shape(root.querySelector(".card-viewer-grip")),covered:root.classList.contains("card-chrome-covered")};
        },route.close);
        assert(!restored.covered&&restored.close.visibility==="visible"&&restored.grip.visibility==="visible",route.name+" restore the original chrome owner");
        sameRect(restored.close,detail.close,route.name+" returned X");
        sameRect(restored.grip,detail.grip,route.name+" returned grip");
      }
      console.log(route.name+": stable close/grip geometry, full opacity, single visible owner and functional return across repeated held real opens");
    }
    assert.deepEqual(errors,[]);
  }finally{
    page.off("pageerror",onError);
    await page.unroute(offlineCardAPI,offlineCardResponse);
  }
}


(async()=>{
  const engine=process.env.EVERCRAFT_QA_ENGINE;
  assert(["webkit","chromium"].includes(engine),"Mandatory mobile engine required");
  const server=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
    for(const device of engine==="webkit"?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
      try{
        await useLocalLibrary(context,"Viewer QA");
        await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
          const url=new URL(route.request().url());
          return url.hostname==="cards.scryfall.io"?route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"}):route.abort();
        });
        const page=await context.newPage();
        page.setDefaultTimeout(22000);
        await assertCardChromeHandoff(page,server.base);
        console.log(device+": all repeated chrome handoffs passed");
      }finally{await context.close()}
    }
  }finally{await browser?.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
