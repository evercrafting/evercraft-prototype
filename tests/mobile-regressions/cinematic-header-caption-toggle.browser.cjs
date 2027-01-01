// The former caption toggle is retired: real mounted headings and artwork
// stay static, with no selection, callout, drag or hidden-title state. Preserve
// independent controls, semantic headings, route, scroll and artwork identity.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=engine==="webkit"?await webkit.launch():await chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM});
  const viewportCases=[[320,568,"reduce"],[390,844,"no-preference"],[430,932,"no-preference"]];
  async function runViewport([width,height,reducedMotion]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height},deviceScaleFactor:1,reducedMotion,serviceWorkers:"block"});
   try{
    await useLocalLibrary(context,"Header QA");
    await context.route(url=>url.origin!==new URL(server.base).origin,r=>r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",status:404,details:"Unavailable in isolated fixture"}}));
    const page=await context.newPage(),errors=[];page.on("pageerror",error=>errors.push(error.message));page.setDefaultTimeout(15000);
    await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
    const primary=page.locator("main.primary-five>.ec-cinematic-header");
    async function go(hash,heading){
     if(new URL(page.url()).hash!==hash)await page.evaluate(hash=>{location.hash=hash},hash);
     await primary.getByRole("heading",{name:heading,exact:true}).waitFor();
     await primary.locator("img").evaluate(async image=>{await image.decode();assertImage();function assertImage(){if(!image.naturalWidth)throw new Error("missing decoded artwork")}});
    }
    const captionSelector=".primary-banner-caption,#explore-title";
    const state=header=>header.evaluate((node,selector)=>{
     const image=node.querySelector("img"),caption=node.querySelector(selector);
     const r=element=>{const b=element.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
     return {image:r(image),source:image.currentSrc||image.src,position:getComputedStyle(image).objectPosition,artOpacity:getComputedStyle(image).opacity,
      header:r(node),caption:r(caption),captionOpacity:Number(getComputedStyle(caption).opacity),history:history.length,hash:location.hash,scroll:[scrollY,node.closest("main.screen,.explore-field")?.scrollTop??0],viewport:[innerWidth,innerHeight]};
    },captionSelector);
    async function assertStatic(header,full=true){
     const caption=header.locator(captionSelector),heading=header.getByRole("heading");
     const image=header.locator("img").first();
     await caption.waitFor();await header.scrollIntoViewIfNeeded();
     await page.waitForFunction(el=>el.isConnected&&Number(getComputedStyle(el).opacity)===1&&
       !el.closest("[data-primary-entry-pending]")&&!el.querySelector("[data-primary-entry-pending]")&&
       !el.getAnimations({subtree:true}).some(a=>a.playState==="running"),await caption.elementHandle());
     assert.equal(await header.locator("[data-cinematic-toggle],[data-cinematic-text-hidden]").count(),0);
     assert.equal(await header.getAttribute("data-cinematic-text-hidden"),null);
     assert.equal(await header.getByRole("button",{name:"Hide header text"}).count(),0);
     assert.equal(await heading.count(),1,"title remains semantic");
     const art=await image.elementHandle();
     assert.equal(await image.getAttribute("draggable"),"false");
     for(const target of [heading,image]){
      const flags=await target.evaluate(el=>{const css=getComputedStyle(el);return {
       selectable:css.userSelect||css.webkitUserSelect,calloutSupported:CSS.supports("-webkit-touch-callout","none"),callout:css.getPropertyValue("-webkit-touch-callout"),
       blocked:["contextmenu","selectstart","dragstart"].map(type=>{const e=new Event(type,{bubbles:true,cancelable:true});el.dispatchEvent(e);return e.defaultPrevented})
      }});
      assert.equal(flags.selectable,"none","decorative heading and artwork cannot be selected");
      if(flags.calloutSupported)assert.equal(flags.callout,"none","iOS callout CSS suppresses native menu");
      assert.deepEqual(flags.blocked,[true,true,true]);
     }
     // Safari's native selectstart may originate on a Text node. Ensure the
     // actual event route is cancelled and does not throw in Explore.
     assert.equal(await heading.evaluate(el=>{
      const text=document.createTreeWalker(el,NodeFilter.SHOW_TEXT).nextNode();
      const event=new Event("selectstart",{bubbles:true,cancelable:true});
      text.dispatchEvent(event);return event.defaultPrevented;
     }),true,"Text-node-originated selection is blocked");
     const original=await state(header);assert.equal(original.captionOpacity,1);
     const rect=await header.boundingBox(),x=Math.round(rect.x+rect.width/2),y=Math.round(rect.y+rect.height/3);
     const h=await heading.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);const r=range.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}}),tx=Math.round(h.x+h.width/2),ty=Math.round(h.y+h.height/2);
     await page.touchscreen.tap(x,y);await page.touchscreen.tap(tx,ty);
     assert.deepEqual(await state(header),original,"tapping artwork or title changes nothing");
     assert(await art.evaluate(el=>el.isConnected&&el.naturalWidth>0),"art node remains mounted and decoded");
     if(full){
      await page.mouse.move(tx,ty);await page.mouse.down();await page.waitForTimeout(650);await page.mouse.up();
      await page.mouse.dblclick(tx,ty);
      assert.equal(await page.evaluate(()=>getSelection()?.toString()||""),"","no title selection on hold/double-click");
      await page.mouse.move(tx-12,ty);await page.mouse.down();await page.mouse.move(tx+12,ty,{steps:4});await page.mouse.up();
      assert.equal(await page.evaluate(()=>getSelection()?.toString()||""),"","drag cannot highlight text");
      await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(650);await page.mouse.move(x+18,y+12,{steps:4});await page.mouse.up();
      assert.deepEqual(await state(header),original,"hold and drag leave the art and title stationary");
      assert(await art.evaluate(el=>el.isConnected&&el.naturalWidth>0));
     }
    }
    await go("#/home","Home");await assertStatic(primary);
    await go("#/decks",/Library$/);await assertStatic(primary,false);
    await go("#/cards","Sanctuary");await assertStatic(primary);
    await page.locator("#cq").fill("Sol Ring");
    await page.waitForFunction(()=>document.querySelector("#cq")?.value==="Sol Ring");
    assert.notEqual(await page.locator("#cq").evaluate(el=>getComputedStyle(el).userSelect),"none","search remains editable/selectable");
    assert.equal(await page.locator("#cq").evaluate(el=>{el.setSelectionRange(0,el.value.length);return el.selectionEnd-el.selectionStart}),8);
    assert.equal(await primary.locator(captionSelector).evaluate(el=>Number(getComputedStyle(el).opacity)),1,"search refresh keeps the title visible");
    await page.getByRole("button",{name:"Advanced filters"}).tap();
    await page.getByRole("dialog",{name:"Advanced filters"}).waitFor();await page.keyboard.press("Escape");
    await go("#/tools","Forge");await assertStatic(primary);
    await go("#/cards","Sanctuary");await assertStatic(primary,false);
    await go("#/cards/commanders","Commander Discovery");await assertStatic(primary,false);
    await go("#/new","New Releases");await assertStatic(primary,false);
    const reminder=page.getByLabel("Release reminders",{exact:true}).first();await reminder.tap();
    await page.getByLabel("Magic release reminders",{exact:true}).waitFor();
    assert.equal(await primary.locator(captionSelector).evaluate(el=>Number(getComputedStyle(el).opacity)),1);
    await reminder.tap();
    await page.locator("#capnav").getByRole("button",{name:"Explore",exact:true}).tap();
    const explore=page.getByRole("dialog",{name:"Explore",exact:true});await explore.waitFor();
    const header=explore.locator(".explore-header");await header.locator("img").evaluate(i=>i.decode());
    await assertStatic(header);
    assert.equal(await explore.getByRole("link",{name:"New Releases",exact:true}).count(),1);
    assert.equal(await explore.getByRole("link",{name:"Grimoire",exact:true}).count(),1);
    await explore.getByRole("button",{name:"Close Explore"}).tap();
    await explore.waitFor({state:"detached"});
    await page.locator("#capnav").getByRole("button",{name:"Explore",exact:true}).tap();
    await explore.waitFor();await assertStatic(header,false);
    await explore.getByRole("link",{name:"Commander Discovery",exact:true}).tap();
    await page.waitForURL("**/#/cards/commanders");
    assert.deepEqual(errors,[]);
    console.log(engine,width,reducedMotion,"static cinematic headers, no selection/lift, stationary artwork, accessible controls and Explore PASS");
   }finally{await context.close()}
  }
  if(engine==="chromium"){
   // Each viewport has its own browser context and runs the complete set of checks.
   const results=await Promise.allSettled(viewportCases.map(runViewport));
   const failures=results.filter(result=>result.status==="rejected").map(result=>result.reason);
   if(failures.length===1)throw failures[0];
   if(failures.length>1)throw new AggregateError(failures,"Static header viewports failed");
  }else{
   for(const viewport of viewportCases)await runViewport(viewport);
  }
 }finally{await browser?.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
