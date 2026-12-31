const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");

async function journey(page,base,route){
  const {hash,root,flight,close,content,deck}=route;
  await page.goto(base+hash,{waitUntil:"domcontentloaded"});
  const tile=deck?page.getByRole("button",{name:/^Sol Ring.*open card detail/i}):
    page.locator('[data-release-group="directory"] [data-cxpick]').first();
  for(let attempt=0;;attempt++){
    try{await tile.waitFor({state:"visible"});await tile.scrollIntoViewIfNeeded();break;}
    catch(error){if(attempt>=2||!/not attached to the DOM/.test(error.message))throw error;await page.evaluate(()=>new Promise(requestAnimationFrame));}
  }
  await page.waitForFunction(({deck})=>{
    const tile=deck?document.querySelector("#g-sol-ring > .open"):document.querySelector('[data-release-group="directory"] [data-cxpick]');
    const img=tile?.querySelector("img");return img?.complete&&img.naturalWidth>0;
  },route);
  const before=await tile.evaluate(el=>({top:el.getBoundingClientRect().top,scroll:document.getElementById("listmain")?.scrollTop}));
  const results=[];
  for(let repeat=0;repeat<2;repeat++){
    await page.evaluate(()=>{window.holdArtFlight=true;window.heldArtFlights=[];});
    await tile.tap({force:true});
    await page.locator(flight).waitFor();
    const opened=await page.evaluate(async({root,flight,content,deck})=>{
      const detail=document.querySelector(root),art=document.querySelector(flight);
      const motion=art.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
      const foreground=detail.querySelector(content).getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined));
      if(!motion||!foreground)throw Error("Expected actual paused artwork and foreground flight");
      const duration=motion.effect.getTiming().duration,easing=motion.effect.getTiming().easing;
      const frame=foreground.effect.getKeyframes().find(k=>k.offset>0&&k.offset<1);
      if(!frame)throw Error("Expected staged foreground reveal");
      const sideNodes=deck?[...detail.querySelectorAll("#track .slot.side .slide,.v-arrow")]:[];
      const sides=sideNodes.map(el=>{
        const a=el.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
        if(!a)throw Error("Missing existing opaque carousel entrance");
        const frames=a.effect.getKeyframes();
        return {first:frames[0],last:frames.at(-1),held:frames.find(k=>Math.abs(k.offset-frame.offset)<.001),
          duration:a.effect.getTiming().duration,easing:a.effect.getTiming().easing};
      });
      const animations=window.heldArtFlights.filter(a=>a.playState==="paused");
      const samples=[];
      for(const progress of [.05,.25,.48,.85]){
        for(const a of animations)a.currentTime=duration*progress;
        await new Promise(requestAnimationFrame);
        samples.push({progress,content:Number(getComputedStyle(detail.querySelector(content)).opacity),
          sides:sideNodes.map(el=>{
            const r=el.getBoundingClientRect();
            return {x:r.x,width:r.width,opacity:Number(getComputedStyle(el).opacity)};
          })});
      }
      window.holdArtFlight=false;for(const a of animations)a.play();
      return {duration,easing,handoff:frame.offset,foregroundEase:frame.easing,sides,samples};
    },route);
    assert.equal(opened.duration,205);
    assert.equal(opened.handoff,.5);
    assert(opened.samples.slice(0,3).every(s=>s.content<.01),"details must not compete with the first artwork stage");
    if(deck){
      assert(opened.sides.length>=2,"real Decklist neighbors and arrows exercised");
      for(const side of opened.sides){
        assert(side.held,"neighbor must hold its offscreen pose at the shared foreground boundary");
        assert.equal(side.first.transform,side.held.transform);
        assert.notEqual(side.first.transform,side.last.transform);
        assert.equal(side.held.easing,opened.foregroundEase);
        assert.equal(side.duration,opened.duration);
      }
      for(const sample of opened.samples.slice(0,3)){
        for(let i=0;i<sample.sides.length;i++){
          assert(Math.abs(sample.sides[i].x-opened.samples[0].sides[i].x)<1,"no early neighbor travel");
          assert.equal(sample.sides[i].opacity,1,"opaque preview cannot ghost over the list");
        }
      }
    }
    await page.locator(flight).waitFor({state:"detached"});
    const still=await page.locator(root).evaluate((el,content)=>({
      panel:Number(getComputedStyle(el.querySelector(content)).opacity),
      actual:el.matches(".viewer")?el.querySelector(".slot:not(.side) .slide").getBoundingClientRect().width:el.querySelector("#cdimg").getBoundingClientRect().width
    }),content);
    assert(still.panel>.99&&still.actual>100,"settled detail is visible at original geometry");
    await page.evaluate(()=>{window.holdArtFlight=true;window.heldArtFlights=[];});
    await page.locator(root+" "+close).tap({force:true});
    await page.locator(flight).waitFor();
    const returned=await page.evaluate(async({root,flight,deck})=>{
      const detail=document.querySelector(root),art=document.querySelector(flight);
      const clock=art.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform));
      const duration=clock.effect.getTiming().duration,easing=clock.effect.getTiming().easing;
      const animations=window.heldArtFlights.filter(a=>a.playState==="paused");
      for(const a of animations)a.currentTime=duration*.25;
      await new Promise(requestAnimationFrame);
      const retired=detail.matches(".viewer")?[...detail.querySelectorAll(".v-top,#vinfo,.slot.side,.v-arrow")].every(el=>getComputedStyle(el).visibility==="hidden"):
        getComputedStyle(detail).visibility==="hidden"||Number(getComputedStyle(detail).opacity)===0;
      window.holdArtFlight=false;for(const a of animations)a.play();
      return {duration,easing,retired};
    },route);
    assert.equal(returned.duration,175);
    assert(returned.retired,"only the selected face may paint during committed return");
    await page.locator(root).waitFor({state:"detached"});
    await page.locator(flight).waitFor({state:"detached"});
    const after=await tile.evaluate(el=>({top:el.getBoundingClientRect().top,scroll:document.getElementById("listmain")?.scrollTop}));
    assert(Math.abs(after.top-before.top)<=1.5,"return to the same source tile, not the start of the list");
    if(deck)assert(Math.abs(after.scroll-before.scroll)<=1.5);
    results.push({open:[opened.duration,opened.easing,opened.handoff,opened.foregroundEase],close:[returned.duration,returned.easing]});
  }
  assert.deepEqual(results[0],results[1],"reopened motion retains the same profile");
  return results[0];
}

(async()=>{
  const engine=process.env.EVERCRAFT_QA_ENGINE;
  assert(["webkit","chromium"].includes(engine),"Mandatory mobile engine required");
  const server=await serveHomeScreen(()=>process.cwd());
  let browser;
  try{
    browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
    for(const device of engine==="webkit"?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"no-preference"});
      try{
        await useLocalLibrary(context,"Card motion parity QA");
        await context.addInitScript(()=>{
          const native=Element.prototype.animate;
          Element.prototype.animate=function(...args){
            const a=native.apply(this,args);
            if(window.holdArtFlight&&(this.matches(".decklist-shared-flight,.discovery-shared-flight,.sheet.cdsheet.discovery-shared-transition,.sheet-bg.discovery-motion-scrim")||
              this.closest(".viewer.decklist-shared-transition,.sheet.cdsheet.discovery-shared-transition"))){
              a.pause();a.currentTime=0;window.heldArtFlights.push(a);
            }
            return a;
          };
        });
        const origin=new URL(server.base).origin;
        await context.route(url=>url.origin!==origin,route=>{
          const url=new URL(route.request().url()),req=route.request();
          if(url.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
          if(url.hostname==="api.scryfall.com"&&url.pathname.startsWith("/cards/")&&url.searchParams.get("format")!=="image"){
            const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS",
              "access-control-allow-headers":req.headers()["access-control-request-headers"]||"accept, content-type, cache-control, pragma","cache-control":"no-store"};
            return req.method()==="OPTIONS"?route.fulfill({status:204,headers}):
              route.fulfill({status:404,headers,contentType:"application/json",body:JSON.stringify({object:"error",status:404,code:"not_found",details:"Offline fixture"})});
          }
          return route.abort();
        });
        const page=await context.newPage(),errors=[];
        page.setDefaultTimeout(22000);page.on("pageerror",e=>errors.push(e.message));
        const directory=await journey(page,server.base,{hash:"#/cards",root:".viewer.browse-card-viewer",flight:".decklist-shared-flight",close:".v-close",content:"#vinfo",deck:false});
        const deck=await journey(page,server.base,{hash:"#/list/gisa",root:".viewer",flight:".decklist-shared-flight",close:".v-close",content:"#vinfo",deck:true});
        assert.deepEqual(deck,directory,"Card Directory is the profile for Deck Edit");
        assert.deepEqual(errors,[]);
        console.log(device+": shared geometry curve, staged foreground, opaque neighbors, single-face close and source return on repeated actual journeys");
      }finally{await context.close()}
    }
  }finally{await browser?.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
