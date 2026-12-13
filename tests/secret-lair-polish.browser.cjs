const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
let origin=process.env.EVERCRAFT_TEST_URL;
const screenshots=process.env.EVERCRAFT_QA_SCREENSHOTS;
async function verify(engine,device,width){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
  try{
    const context=await browser.newContext({...devices[device],viewport:{width,height:844},
      timezoneId:"America/Chicago",reducedMotion:"reduce",serviceWorkers:"block"});
    await useLocalLibrary(context,"Secret Lair art QA");
    await context.route(url=>url.origin!==new URL(origin).origin,route=>route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(45000);
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
    await page.goto(origin+"#/new",{waitUntil:"domcontentloaded"});
    await page.getByRole("tab",{name:"Secret Lair"}).tap();
    const teaser=page.locator('[data-release-id="secret_lair:doomsdrop"]');
    const dune=page.locator('[data-release-id="secret_lair:my-arrakis-my-superdrop:balance-of-power"]');
    await teaser.waitFor();
    await dune.waitFor();
    const verifyArt=async(tile,proportion)=>{
      await tile.scrollIntoViewIfNeeded();
      const img=tile.locator(".release-drop-promo img");
      const rendered=await img.evaluate(async image=>{
        await image.decode();
        const size=image.getBoundingClientRect();
        const frame=image.parentElement.getBoundingClientRect();
        return {natural:image.naturalWidth/image.naturalHeight,rendered:size.width/size.height,frameHeight:frame.height,height:size.height};
      });
      assert.ok(Math.abs(rendered.natural-proportion)<.01);
      assert.ok(Math.abs(rendered.rendered-rendered.natural)<.02);
      assert.ok(Math.abs(rendered.frameHeight-rendered.height)<1);
      assert.equal(await tile.locator(".release-drop-attribution .release-source").count(),1);
      assert.equal(await tile.locator(".release-drop-attribution .release-source").evaluate(a=>a.hostname),"secretlair.wizards.com");
    };
    await verifyArt(teaser,767/500);
    await verifyArt(dune,1);
    const upcoming=page.getByRole("heading",{name:"Awaiting a sale date"});
    const recent=page.getByRole("heading",{name:"Recent drops"});
    await upcoming.waitFor();
    await recent.waitFor();
    assert.equal(await teaser.locator("time").count(),0);
    await teaser.getByText("Sale date to be announced",{exact:true}).waitFor();
    assert.equal(await teaser.locator("[data-magic-lair-countdown]").count(),0);
    const old=page.locator('[data-release-id="secret_lair:chaos-vault:the-zeta-set-dec-9-window"]');
    const date=old.locator(".magic-meta-date");
    assert.equal(await date.locator("time").getAttribute("datetime"),"2026-12-09");
    assert.match(await date.textContent(),/Sale date/);
    assert.equal(await old.getByRole("checkbox").count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
    if(screenshots){
      await teaser.screenshot({path:screenshots+"/"+engine.name()+"-teaser.png",animations:"disabled"});
      await dune.screenshot({path:screenshots+"/"+engine.name()+"-dune.png",animations:"disabled"});
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name()+" "+width+"px: Secret Lair source, natural ratio, date grouping, honest unknown and no horizontal overflow PASS.");
  }finally{await browser.close()}
}
(async()=>{
  const server=origin?null:await serveHomeScreen(()=>process.cwd());
  origin ||= server.base;
  try{
  if(process.env.EVERCRAFT_QA_ENGINE!=="webkit")await verify(chromium,"Pixel 7",360);
  if(process.env.EVERCRAFT_QA_ENGINE!=="chromium")await verify(webkit,"iPhone 13",390);
  }finally{await server?.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
