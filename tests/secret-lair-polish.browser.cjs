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
    await useLocalLibrary(context,"Secret Lair art QA",{feed:{alerts:{},admin:["https://magic.wizards.com/en/news/fixture"]}});
    if(device==="iPhone 13")await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
    await context.route(url=>url.origin!==new URL(origin).origin,route=>route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(45000);
    const errors=[];page.on("pageerror",e=>{errors.push(e.message);if(process.env.EVERCRAFT_QA_DEBUG)console.log(e.stack);});
    await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
    await page.goto(origin+"#/new",{waitUntil:"domcontentloaded"});

    await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
    const masthead=await page.locator(".magic-original-art img").evaluate(async image=>{
      await image.decode();
      const bar=document.querySelector("#app>.bar"), art=image.getBoundingClientRect();
      return {ratio:art.width/art.height,gap:art.top-bar.getBoundingClientRect().bottom,fit:getComputedStyle(image).objectFit};
    });
    assert(Math.abs(masthead.ratio-1.5)<.002&&Math.abs(masthead.gap)<=1,JSON.stringify(masthead));
    assert.equal(masthead.fit,"contain");
    assert.equal(await page.locator(".magic-screen #adminurl").count(),0);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).feed.admin.length),1);
    await page.locator(".magic-feature").waitFor();
    assert.equal(await page.locator(".magic-lower-feed .flist:empty").count(),0);
    if(screenshots)await page.screenshot({path:screenshots+"/"+engine.name()+"-"+width+"-header.png",animations:"disabled"});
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
        const source=image.closest("article").querySelector(".release-drop-attribution .release-source");
        return {natural:image.naturalWidth/image.naturalHeight,rendered:size.width/size.height,
          frameHeight:frame.height,height:size.height,width:size.width,frameWidth:frame.width,
          sourceGap:source.getBoundingClientRect().top-size.bottom};
      });
      assert.ok(Math.abs(rendered.natural-proportion)<.01);
      assert.ok(Math.abs(rendered.rendered-rendered.natural)<.02);
      assert.ok(Math.abs(rendered.frameHeight-rendered.height)<1);
      assert.ok(rendered.width/rendered.frameWidth>.95,JSON.stringify(rendered));
      assert.ok(rendered.sourceGap<8,JSON.stringify(rendered));
      assert.equal(await tile.locator(".release-source").count(),1);
      assert.equal(await tile.locator(".release-drop-attribution .release-source").count(),1);
      assert.equal(await tile.locator(".release-drop-attribution .release-source").evaluate(a=>a.hostname),"secretlair.wizards.com");
    };
    await verifyArt(teaser,767/500);
    await verifyArt(dune,1);
    const upcoming=page.getByRole("heading",{name:"Drop announcements"});
    const recent=page.getByRole("heading",{name:"Recent drops"});
    await upcoming.waitFor();
    await recent.waitFor();
    assert.equal(await teaser.locator("time").count(),0);
    await teaser.getByText("See the official page for sale details",{exact:true}).waitFor();
    assert.equal(await teaser.locator("[data-magic-lair-countdown]").count(),0);
    const bell=await teaser.locator(".release-reminder").evaluate(el=>{
      const box=el.getBoundingClientRect(), tile=el.closest("article").getBoundingClientRect();
      return {left:box.left-tile.left,right:tile.right-box.right,height:box.height};
    });
    assert.ok(bell.right<16&&bell.left>bell.right&&bell.height>=44,JSON.stringify(bell));
    const old=page.locator('[data-release-id="secret_lair:chaos-vault:the-zeta-set-dec-9-window"]');
    const date=old.locator(".magic-meta-date");
    assert.equal(await date.locator("time").getAttribute("datetime"),"2026-12-09");
    assert.match(await date.textContent(),/Sale date/);
    assert.equal(await old.getByRole("checkbox").count(),0);
    assert.equal(await old.getByRole("link",{name:/Official drop page/}).count(),1);
    const source=teaser.locator(".release-drop-attribution .release-source");
    const href=await source.getAttribute("href");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
    if(screenshots){
      await teaser.screenshot({path:screenshots+"/"+engine.name()+"-"+width+"-teaser.png",animations:"disabled"});
      await dune.screenshot({path:screenshots+"/"+engine.name()+"-"+width+"-dune.png",animations:"disabled"});
    }
    await teaser.locator(".release-art img").evaluate(image=>image.dispatchEvent(new Event("error")));
    await source.filter({hasText:/Official source/}).waitFor();
    assert.equal(await source.getAttribute("href"),href);
    assert.deepEqual(errors,[]);
    console.log(engine.name()+" "+width+"px: Secret Lair source, natural ratio, date grouping, honest unknown and no horizontal overflow PASS.");
  }finally{await browser.close()}
}
(async()=>{
  const server=origin?null:await serveHomeScreen(()=>process.cwd());
  origin ||= server.base;
  try{
  if(process.env.EVERCRAFT_QA_ENGINE!=="webkit")await verify(chromium,"Pixel 7",360);
  if(process.env.EVERCRAFT_QA_ENGINE!=="chromium"){
    const widths=process.env.EVERCRAFT_QA_WIDTH?[+process.env.EVERCRAFT_QA_WIDTH]:[390,320];
    for(const width of widths)await verify(webkit,"iPhone 13",width);
  }
  }finally{await server?.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
