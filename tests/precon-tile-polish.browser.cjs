const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const origin=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8571/";
const shots=process.env.EVERCRAFT_QA_SCREENSHOTS;
async function verify(engine,device,width){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
  try{
    const context=await browser.newContext({...devices[device],viewport:{width,height:844},
      reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/Chicago"});
    await useLocalLibrary(context,"Precon layout QA");
    await context.route(url=>url.origin!==new URL(origin).origin,route=>route.abort());
    const page=await context.newPage();page.setDefaultTimeout(45000);
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date("2026-12-12T17:00:00Z"));
    await page.goto(origin+"#/new",{waitUntil:"domcontentloaded"});
    const feature=page.locator(".magic-feature");
    await feature.waitFor();
    assert.equal(await feature.locator(".precon-release").count(),0);
    await page.getByRole("tab",{name:"Commander Precons"}).tap();
    const blood=page.locator('[data-release-id="precon:nac:blood-in-the-water"]');
    const merfolk=page.locator('[data-release-id="precon:nac:merfolk-regiment"]');
    await blood.waitFor();
    const decoded=await blood.locator(".release-art img").evaluate(async img=>{
      await img.decode();
      const rect=img.getBoundingClientRect();
      return {url:img.currentSrc,source:[img.naturalWidth,img.naturalHeight],
        frameHeight:rect.height,fit:getComputedStyle(img).objectFit,
        gradient:getComputedStyle(img.closest(".release-art").querySelector(".precon-stage-backdrop")).backgroundImage};
    });
    assert.match(decoded.url,/precon-nac-blood-in-the-water\.webp/);
    assert.deepEqual(decoded.source,[253,360]);
    assert.ok(decoded.frameHeight>=width*.54);
    assert.equal(decoded.fit,"contain");
    // Approved Cinematic precon stage: darkened, blurred copy of the same box art behind the box.
    assert.match(decoded.gradient,/precon-nac-blood-in-the-water\.webp/);
    assert.match(await blood.locator(".precon-stage-backdrop").evaluate(el=>getComputedStyle(el).filter),/blur/);
    assert.notEqual(decoded.gradient,await merfolk.locator(".precon-stage-backdrop").evaluate(el=>getComputedStyle(el).backgroundImage));
    assert.match(await blood.textContent(),/Blood in the Water.*Feb.*55 days away.*49\.99 MSRP.*Decklist pending/);
    const details=blood.locator("details");
    assert.equal(await details.evaluate(node=>node.open),false);
    await blood.locator("summary").tap();
    assert.equal(await details.evaluate(node=>node.open),true);
    await blood.getByRole("link",{name:/Official announcement/}).waitFor();
    await blood.locator("summary").tap();
    assert.equal(await details.evaluate(node=>node.open),false);
    const confirmed=page.locator('[data-release-id="precon:trc:federation-fleet"]');
    assert.equal(await confirmed.locator("details").evaluate(node=>node.open),false);
    await confirmed.locator("summary").tap();
    await confirmed.getByRole("button",{name:"Import as new deck"}).waitFor();
    await confirmed.getByRole("button",{name:"Analyze"}).waitFor();
    await confirmed.getByRole("button",{name:"Find synergies"}).waitFor();
    await blood.locator("h3 a").tap();
    await page.waitForFunction(()=>document.activeElement?.dataset.releaseId==="precon:nac:blood-in-the-water");
    assert.equal(await details.evaluate(node=>node.open),false);
    const reminder=blood.getByRole("checkbox",{name:/Remind me/});
    await reminder.check();
    assert.equal(await reminder.isChecked(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
    if(shots)await page.screenshot({path:shots+"/"+engine.name()+"-"+width+"-precon.png",animations:"disabled"});
    await page.getByRole("tab",{name:"Secret Lair"}).tap();
    await page.locator(".release-card").first().waitFor();
    assert.equal(await page.locator(".precon-release").count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+" "+width+"px: exact undistorted art, distinct gradient, confirmed and pending decklists, explicit disclosure, deep link, reminder and unaffected Secret Lair.");
  }finally{await browser.close()}
}
(async()=>{
  if(process.env.EVERCRAFT_QA_ENGINE!=="webkit")await verify(chromium,"Pixel 7",360);
  if(process.env.EVERCRAFT_QA_ENGINE!=="chromium")await verify(webkit,"iPhone 13",390);
})().catch(error=>{console.error(error);process.exitCode=1});
