const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const ios=process.argv[2]==="webkit";
const blue="rgb(173, 177, 181)",green="rgb(76, 201, 154)";
const ivory="rgb(248, 244, 235)",graphite="rgb(37, 39, 42)",charcoal="rgb(16, 16, 16)";
const lum=s=>s.match(/\d+/g).slice(0,3).map(Number).map(c=>c/255)
  .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
  .reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
(async()=>{
  assert(contrast("rgb(236, 236, 238)","rgb(31, 31, 31)")>=4.5,"silver text on graphite");
  assert(contrast("rgb(19, 19, 19)",blue)>=4.5,"dark selected label on silver");
  assert(contrast(green,"rgb(37, 51, 47)")>=4.5,"active reminder text contrast");
  assert(contrast(blue,charcoal)>=3&&contrast(blue,graphite)>=3,"enabled track is distinct from both the surface and inactive track");
  assert(contrast(ivory,graphite)>=3,"inactive thumb is distinguishable");
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await(ios?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...devices[ios?"iPhone 13":"Pixel 7"],timezoneId:"America/Chicago",serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Semantic state QA");
    await context.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    await page.clock.setFixedTime(new Date("2026-12-14T19:00:00Z"));
    await page.goto(host.base+"#/home");
    const bell=page.getByRole("button",{name:/Notifications/}).first();
    assert.equal(await bell.locator(".notify-dot").evaluate(el=>getComputedStyle(el).backgroundColor),blue);
    await bell.tap();
    const inbox=page.getByRole("dialog",{name:"Notifications"});
    await inbox.waitFor();
    assert.equal(await inbox.locator(".notify-row.unread .notify-unread-label").first().evaluate(el=>getComputedStyle(el,"::before").backgroundColor),blue);
    await inbox.getByRole("button",{name:"Close notifications"}).tap();
    await page.goto(host.base+"#/new/precons");
    const target=page.locator('.magic-screen input[data-alert]').first();
    await target.waitFor({state:"attached"});
    await target.evaluate(el=>el.click());
    await page.waitForFunction(()=>document.querySelector('.magic-screen input[data-alert]:checked'));
    assert.equal(await page.locator(".magic-screen input[data-alert]:checked").first().evaluate(el=>getComputedStyle(el.nextElementSibling).color),green);
    const notice=page.locator(".success-toast .ec-notice-icon").first();
    await notice.waitFor();
    assert.equal(await notice.evaluate(el=>getComputedStyle(el).color),green);
    const countdown=page.locator(".magic-feature-date span,.magic-screen .magic-countdown").first();
    await countdown.waitFor();
    assert.equal(await countdown.evaluate(el=>getComputedStyle(el).color),"rgb(95, 208, 138)","cinematic countdown keeps the verified existing green");
    await page.locator(".magic-reminder-manager > summary").tap();
    const enabled=page.locator(".magic-reminder-manager .ec-switch-row input[data-release-reminders-setting]");
    assert(await enabled.isChecked());
    assert.equal(await enabled.evaluate(el=>getComputedStyle(el).backgroundColor),blue);
    assert.equal(await enabled.evaluate(el=>getComputedStyle(el,"::before").backgroundColor),"rgb(19, 19, 19)");
    await page.locator(".magic-reminder-manager label.ec-switch-row > span").tap();
    assert.equal(await enabled.isChecked(),false);
    assert.equal(await enabled.evaluate(el=>getComputedStyle(el).backgroundColor),graphite);
    assert.equal(await enabled.evaluate(el=>getComputedStyle(el).transitionDuration.split(",")[0]),"0s");
    console.log((ios?"WebKit iPhone":"Chromium Pixel")+": EverCraft Silver White and green semantic roles match computed unread, enable, reminder, countdown and confirmed states; contrast and reduced motion PASS");
  }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
