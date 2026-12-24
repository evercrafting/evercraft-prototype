const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {assertNativeTouchCallout}=require("./support/native-touch-callout.cjs");
const web=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await (web?webkit.launch({executablePath:process.env.WEBKIT_BIN}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  const ctx=await browser.newContext({...devices[web?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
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
  await assertNativeTouchCallout(feature.locator('figcaption a[target="_blank"]').first(),false,"external artist/source link");
  await image.tap();await expectExpansion();
  await home();await title.focus();await page.keyboard.press("Enter");await expectExpansion();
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
