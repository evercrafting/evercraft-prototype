const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");

// Keep deployed artwork untouched: deterministic failure/recovery applies only to this isolated guest journey.
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
  let browser;
  try{
    browser=await(wk?webkit.launch({executablePath:process.env.EC_WEBKIT}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
    const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
    await useLocalLibrary(context,"Deck dock cover QA");
    await context.addInitScript(()=>Object.defineProperty(navigator,"globalPrivacyControl",{value:true}));
    await context.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
    const page=await context.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(60000);
    await page.goto(host.base+"#/deck/gisa",{waitUntil:"domcontentloaded"});
    await page.locator("#listmain").waitFor();
    assert.deepEqual(await page.locator("#capin a").evaluateAll(links=>links.map(link=>link.textContent.trim()).filter(Boolean)),["Deck","Analysis","Synergy"]);
    const link=page.getByRole("link",{name:"Back to Decks",exact:true}),img=link.locator("#dockthumb"),fallback=link.locator(".dock-cover-fallback");
    await fallback.waitFor({state:"attached"});
    const geometry=()=>img.evaluate(node=>{const r=node.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height)]});
    const visibility=locator=>locator.evaluate(node=>getComputedStyle(node).visibility);
    const fail=async()=>{
      await img.evaluate(node=>{node.src="data:image/png;base64,invalid"});
      await page.waitForFunction(()=>{const node=document.querySelector("#dockthumb");return node?.complete&&!node.naturalWidth&&!node.closest("a.home").hasAttribute("data-dock-cover-ready")});
      assert.equal(await visibility(img),"hidden","never show a browser-native failure glyph");
      assert.equal(await visibility(fallback),"visible");
      assert.equal(await fallback.locator("svg").count(),1,"use the established Decks icon");
      assert.deepEqual(await geometry(),[28,39],"retain the approved dock art footprint");
      assert.match(await link.getAttribute("href"),/#\/decks$/);
    };
    await fail();
    // Synthetic PNG pixel exercises the real image load event; it is never product artwork.
    await img.evaluate(node=>{node.src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg=="});
    await page.waitForFunction(()=>document.querySelector("#dockthumb")?.closest("a.home").hasAttribute("data-dock-cover-ready"));
    assert.equal(await visibility(img),"visible");
    assert.equal(await visibility(fallback),"hidden");
    assert.deepEqual(await geometry(),[28,39]);
    await fail();
    await link.tap();
    await page.waitForURL(/#\/decks$/);
    await page.goto(host.base+"#/deck/gisa",{waitUntil:"domcontentloaded"});
    await fallback.waitFor({state:"attached"});
    await fail();
    assert.deepEqual(errors,[]);
    console.log("Deck dock cover: failed/decoded/failed, same geometry, accessible back navigation and revisit");
  }finally{if(browser)await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
