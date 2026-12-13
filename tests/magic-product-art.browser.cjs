const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],reducedMotion:"reduce",timezoneId:"America/Chicago",serviceWorkers:"block"});
    await useLocalLibrary(ctx,"Publication QA");
    const origin=new URL(server.base).origin, page=await ctx.newPage();
    const errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(28000);
    await ctx.route(url=>url.origin!==origin,r=>r.abort());
    await page.clock.setFixedTime(new Date("2026-12-13T18:00:00Z"));
    await page.goto(server.base+"#/new/previews",{waitUntil:"domcontentloaded"});
    const figure=page.locator(".magic-expansion-hero");
    assert.match(await figure.innerText(),/MAKORON/);
    await figure.locator("img").evaluate(el=>el.decode());
    assert.match(await figure.locator("img").getAttribute("src"),/nau-salinae/);
    assert.equal(await page.locator(".magic-feature-art img").evaluate(async img=>{await img.decode();return img.naturalWidth>0}),true);
    const feature=page.locator(".magic-feature");
    const bell=feature.getByRole("checkbox",{name:/Remind me at release:/});
    await bell.check();
    assert.match(await feature.locator(".release-reminder small").innerText(),/^Reminder set$/);
    await page.getByRole("tab",{name:"Commander Precons"}).tap();
    const precon=page.locator("[data-release-id='precon:nac:blood-in-the-water']");
    await precon.waitFor();assert.equal(await precon.locator("details[open]").count(),0);
    await precon.locator("img").evaluate(el=>el.decode());
    assert.match(await precon.locator("img").getAttribute("src"),/precon-nac-blood-in-the-water/);
    assert.equal(await page.locator(".magic-expansion-hero").count(),0);
    const preconLayout=await precon.evaluate(el=>{
      const box=el.querySelector(".release-art"), image=box.querySelector("img");
      const details=el.querySelector("details"), summary=details.querySelector("summary");
      const action=el.querySelector(".release-reminder");
      const bounds=node=>node.getBoundingClientRect();
      const art=bounds(box), button=bounds(action), disclosure=bounds(summary);
      return {height:art.height,width:innerWidth,fit:getComputedStyle(image).objectFit,
        oversized:el.scrollWidth>el.clientWidth,detailsRight:disclosure.right,buttonLeft:button.left,
        disclosureTop:disclosure.top,buttonTop:button.top,targetHeight:button.height};
    });
    const oldHeight=Math.max(165,Math.min(263,.55*preconLayout.width));
    assert.ok(preconLayout.height>=oldHeight*1.10&&preconLayout.height<=oldHeight*1.15,JSON.stringify(preconLayout));
    assert.equal(preconLayout.fit,"contain");
    assert.equal(preconLayout.oversized,false);
    assert.ok(preconLayout.detailsRight<=preconLayout.buttonLeft&&Math.abs(preconLayout.buttonTop-preconLayout.disclosureTop)<=1);
    assert.ok(preconLayout.targetHeight>=44);
    const preconBell=precon.getByRole("checkbox",{name:/Remind me at release:/});
    await preconBell.check();
    assert.match(await precon.locator(".release-reminder small").innerText(),/^Reminder set$/);
    await precon.locator("details summary").tap();
    await precon.getByRole("link",{name:/Official (announcement|decklist)/}).waitFor();
    if(process.env.EVERCRAFT_PRODUCT_SHOTS){
      await fs.mkdir(process.env.EVERCRAFT_PRODUCT_SHOTS,{recursive:true});
      await precon.locator("details summary").tap();
      await precon.screenshot({path:process.env.EVERCRAFT_PRODUCT_SHOTS+"/"+(wk?"webkit":"chromium")+"-precon.png"});
    }
    await page.getByRole("tab",{name:"Secret Lair"}).tap();
    const dooms=page.locator("[data-release-id='secret_lair:doomsdrop']");
    await dooms.locator("img").evaluate(el=>el.decode());
    assert.match(await dooms.locator("img").getAttribute("src"),/doomsdrop-teaser/);
    assert.match(await dooms.innerText(),/See the official page for sale details/);
    await dooms.getByRole("link",{name:/Official drop teaser/}).waitFor();
    const pending=dooms.getByRole("checkbox",{name:/Remind me at release:/});await pending.check();
    assert.match(await dooms.locator(".release-reminder small").innerText(),/^Reminder set$/);
    assert.equal(await pending.getAttribute("data-alert-pending"),"");
    const drop=page.locator("[data-release-id='secret_lair:my-arrakis-my-superdrop:balance-of-power']");
    await drop.locator("img").scrollIntoViewIfNeeded();
    await drop.locator("img").evaluate(el=>el.decode());
    assert.match(await drop.locator("img").getAttribute("src"),/secret-lair-dune-balance-of-power/);
    assert.match(await drop.getByRole("link",{name:/Official drop artwork/}).getAttribute("href"),/1255781/);
    const width=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
    assert.equal(width[0],width[1]);assert.deepEqual(errors,[]);
    if(process.env.EVERCRAFT_PRODUCT_SHOTS){
      await fs.mkdir(process.env.EVERCRAFT_PRODUCT_SHOTS,{recursive:true});
      await page.screenshot({path:process.env.EVERCRAFT_PRODUCT_SHOTS+"/"+(wk?"webkit":"chromium")+"-cards.png"});
    }
    console.log((wk?"WebKit":"Chromium")+": attributed feature, exact box, restrained listing, drop-specific artwork, teaser and unchanged reminder semantics PASS");
  }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
