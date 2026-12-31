// Real mounted header interaction: hide only the title, never the artwork or
// its controls, without changing route/history/scroll or accessibility.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=engine==="webkit"?await webkit.launch():await chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM});
  for(const [width,height,reducedMotion] of [[320,568,"reduce"],[390,844,"no-preference"],[430,932,"no-preference"]]){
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
    const state=header=>header.evaluate(node=>{
     const image=node.querySelector("img"),caption=node.querySelector(".primary-banner-caption,.explore-cinematic-caption");
     const r=element=>{const b=element.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
     return {image:r(image),source:image.currentSrc||image.src,position:getComputedStyle(image).objectPosition,artOpacity:getComputedStyle(image).opacity,
      header:r(node),caption:r(caption),captionOpacity:Number(getComputedStyle(caption).opacity),history:history.length,hash:location.hash,scroll:[scrollY,node.closest("main.screen,.explore-field")?.scrollTop??0],viewport:[innerWidth,innerHeight]};
    });
    async function assertToggle(header,full=true){
     const toggle=header.getByRole("button",{name:"Hide header text",exact:true});
     const caption=header.locator(".primary-banner-caption,.explore-cinematic-caption");
     await toggle.waitFor();await toggle.scrollIntoViewIfNeeded();assert.equal(await toggle.getAttribute("aria-pressed"),"false");
     const art=await header.locator("img").elementHandle();
     const original=await state(header);
     const expected=({...original,captionOpacity:0});
     const point={x:Math.round(original.header[2]/2),y:Math.round(original.header[3]/3)};
     await toggle.tap({position:point});
     assert.equal(await toggle.getAttribute("aria-pressed"),"true");
     if(reducedMotion==="reduce")assert.equal(await caption.evaluate(e=>Number(getComputedStyle(e).opacity)),0);
     await page.waitForFunction(el=>Number(getComputedStyle(el).opacity)===0,await caption.elementHandle());
     assert.deepEqual(await state(header),expected);
     assert(await art.evaluate(el=>el.isConnected&&el.naturalWidth>0),"art node remains mounted and decoded");
     assert.equal(await header.getByRole("heading").count(),1,"hidden text remains semantic");
     await toggle.tap({position:point});
     await page.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1,await caption.elementHandle());
     assert.deepEqual(await state(header),original);
     if(full){
      await toggle.tap({position:point});await toggle.tap({position:point});await toggle.tap({position:point});
      await page.waitForFunction(el=>Number(getComputedStyle(el).opacity)===0,await caption.elementHandle());
      await toggle.focus();await page.keyboard.press("Space");
      await page.waitForFunction(el=>Number(getComputedStyle(el).opacity)===1,await caption.elementHandle());
      assert.equal(await toggle.getAttribute("aria-pressed"),"false");
      const rect=await toggle.boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/3;
      await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(560);await page.mouse.up();
      assert.equal(await toggle.getAttribute("aria-pressed"),"false","hold is not a tap");
      await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+28,y+22,{steps:4});await page.mouse.up();
      assert.equal(await toggle.getAttribute("aria-pressed"),"false","drag is not a tap");
      assert.equal(await toggle.evaluate(el=>{const e=new Event("contextmenu",{cancelable:true,bubbles:true});el.dispatchEvent(e);return e.defaultPrevented}),true);
     }
    }
    await go("#/home","Home");await assertToggle(primary);
    await go("#/decks",/Library$/);
    await assertToggle(primary,false);
    await go("#/cards","Sanctuary");await assertToggle(primary);
    const cardsToggle=primary.getByRole("button",{name:"Hide header text"});
    await cardsToggle.tap({position:{x:100,y:70}});
    await page.locator("#cq").fill("Sol Ring");
    await page.waitForFunction(()=>document.querySelector("#cq")?.value==="Sol Ring");
    assert.equal(await cardsToggle.getAttribute("aria-pressed"),"true","ordinary search refresh preserves the view");
    await page.getByRole("button",{name:"Advanced filters"}).tap();
    await page.getByRole("dialog",{name:"Advanced filters"}).waitFor();await page.keyboard.press("Escape");
    await go("#/tools","Forge");await assertToggle(primary);
    await go("#/cards","Sanctuary");assert.equal(await cardsToggle.getAttribute("aria-pressed"),"false","reentry restores title");
    await go("#/cards/commanders","Commander Discovery");await assertToggle(primary,false);
    await go("#/new","New Releases");await assertToggle(primary,false);
    const reminder=page.getByLabel("Release reminders",{exact:true}).first();await reminder.tap();
    await page.getByLabel("Magic release reminders",{exact:true}).waitFor();
    assert.equal(await primary.getByRole("button",{name:"Hide header text"}).getAttribute("aria-pressed"),"false");
    await reminder.tap();
    await page.locator("#capnav").getByRole("button",{name:"Explore",exact:true}).tap();
    const explore=page.getByRole("dialog",{name:"Explore",exact:true});await explore.waitFor();
    const header=explore.locator(".explore-header");await header.locator("img").evaluate(i=>i.decode());
    await assertToggle(header);
    assert.equal(await explore.getByRole("link",{name:"New Releases",exact:true}).count(),1);
    const toggle=header.getByRole("button",{name:"Hide header text"});
    await toggle.tap({position:{x:60,y:45}});
    await explore.getByRole("button",{name:"Close Explore"}).tap();
    await explore.waitFor({state:"detached"});
    await page.locator("#capnav").getByRole("button",{name:"Explore",exact:true}).tap();
    await explore.waitFor();assert.equal(await toggle.getAttribute("aria-pressed"),"false");
    await explore.getByRole("link",{name:"Commander Discovery",exact:true}).tap();
    await page.waitForURL("**/#/cards/commanders");
    assert.deepEqual(errors,[]);
    console.log(engine,width,reducedMotion,"cinematic header caption, stationary artwork, accessible controls, reentry and Explore PASS");
   }finally{await context.close()}
  }
 }finally{await browser?.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
