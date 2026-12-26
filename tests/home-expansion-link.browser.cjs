const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {assertNativeTouchCallout,assertSharedTapFeedback,assertSharedTapRestored}=require("./support/native-touch-callout.cjs");
const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await (web?webkit.launch({executablePath:process.env.WEBKIT_BIN}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  // The first scenario verifies ordinary motion-enabled press feedback. Set
  // its preference before the document/controller is created; WebKit media
  // query change delivery after emulation is asynchronous. The later keyboard
  // route still explicitly exercises reduced motion.
  const ctx=await browser.newContext({...devices[web?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(ctx,"Expansion link QA");
  await ctx.route(u=>u.origin!==new URL(server.base).origin,r=>r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(13000);
  await page.clock.setFixedTime(new Date("2026-12-15T19:00:00Z"));
  const href="#/new/previews?release=expansion%3Anau";
  const feature=page.locator('.home-coming [data-release-id="expansion:nau"]');
  const home=async()=>{await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});await feature.waitFor();};
  const expectExpansion=async()=>{
   await page.waitForURL(u=>u.hash===href);
   await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
   const item=page.locator('.magic-expansion-feature[data-release-id="expansion:nau"]');
   await item.getByRole("heading",{name:/Nauctis/}).waitFor();
  };
  await home();
  const image=feature.locator("a.home-expansion-art-link img");
  const title=feature.getByRole("link",{name:/^Nauctis/});
  await image.waitFor();
  assert.equal(await image.locator("..").getAttribute("href"),href);
  assert.equal(await title.getAttribute("href"),href);
  assert(await feature.locator('figcaption a[target="_blank"]').count());
  await assertNativeTouchCallout(image,true,"coming-soon artwork");
  await assertNativeTouchCallout(title,true,"coming-soon title");
  // Exercise feedback on a presented artwork face, not a skipped/offscreen
  // subtree, with the initial motion-enabled preference still in effect.
  await image.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches&&
    !document.querySelector(".home-expansion-art-link")?.closest("[inert]"));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await assertSharedTapFeedback(feature.locator(".home-expansion-art-link"),".home-coming-banner",{children:[".magic-expansion-hero",".magic-feature-copy"]});
  await assertSharedTapFeedback(title,".home-coming-banner",{children:[".magic-expansion-hero",".magic-feature-copy"]});
  await assertNativeTouchCallout(feature.locator('figcaption a[target="_blank"]').first(),false,"external artist/source link");
  // The approved copy and reminder overlap the lower banner. Tap an
  // objectively exposed image pixel rather than the title at its center.
  // No force, synthetic click, or pointer-event bypass is permitted.
  await image.scrollIntoViewIfNeeded();
  const artPoint=await image.evaluate(el=>{
    const box=el.getBoundingClientRect();
    for(const fy of [.15,.25,.35,.45,.65,.8])for(const fx of [.5,.25,.75]){
      const x=Math.round(box.left+box.width*fx),y=Math.round(box.top+box.height*fy);
      if(document.elementFromPoint(x,y)===el)return {x,y};
    }
    return null;
  });
  assert(artPoint,"release art must expose a real touchscreen hit target");
  await page.touchscreen.tap(artPoint.x,artPoint.y);await expectExpansion();
  await page.goBack();await feature.waitFor();
  await assertSharedTapRestored(feature);
  await page.emulateMedia({reducedMotion:"reduce"});
  await title.focus();await page.keyboard.press("Enter");await expectExpansion();
  await home();
  const remind=feature.getByRole("checkbox");
  await remind.check();assert(await remind.isChecked());
  await page.waitForFunction(()=>!!JSON.parse(localStorage.ec5).feed?.alerts?.["expansion:nau"]);
  assert.equal(new URL(page.url()).hash,"#/home");
  await remind.uncheck();
  assert.equal(new URL(page.url()).hash,"#/home");
  await page.waitForFunction(()=>!JSON.parse(localStorage.ec5).feed?.alerts?.["expansion:nau"]);
  await ctx.close();
  console.log("PASS",web?"iPhone WebKit":"Pixel Chromium","art/title exact expansion, separate unchanged reminder, art credit retained");
 }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
