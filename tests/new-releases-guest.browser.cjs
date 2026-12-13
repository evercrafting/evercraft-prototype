const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
    await ctx.route(url=>url.origin!==new URL(server.base).origin,route=>route.abort());
    const page=await ctx.newPage();page.setDefaultTimeout(30000);
    await page.goto(server.base+"#/new/previews",{waitUntil:"domcontentloaded"});
    await page.getByRole("button",{name:"Continue as guest"}).tap();
    if(!page.url().includes("#/new")){
      await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
      await page.getByRole("button",{name:"Open menu"}).tap({force:true});
      await page.getByRole("dialog",{name:"Menu"}).getByRole("link",{name:"New Releases",exact:true}).tap({force:true});
    }
    await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
    await page.getByRole("tab",{name:"Commander Precons"}).tap();
    await page.locator("[data-release-id='precon:nac:blood-in-the-water']").waitFor();
    await page.getByRole("tab",{name:"Secret Lair"}).tap();
    await page.locator("[data-release-id='secret_lair:doomsdrop']").waitFor();
    await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    await page.locator('#capnav a[href="#/cards"]').tap();
    await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
    await page.getByRole("button",{name:"Open menu"}).tap({force:true});
    await page.getByRole("dialog",{name:"Menu"}).getByRole("link",{name:"New Releases",exact:true}).tap({force:true});
    const origin=new URL(server.base).origin;
    await page.getByRole("link",{name:"Legal & artwork credits"}).tap();
    await page.waitForURL(origin+"/privacy.html#artwork-credits");
    assert.match(await page.locator("#artwork-credits").locator("..").innerText(),/unofficial Fan Content/);
    assert.match(await page.locator("#artwork-credits").locator("..").innerText(),/not affiliated with or sponsored/);
    console.log((wk?"WebKit":"Chromium")+": clean guest session browses New Releases and Card Directory; legal disclosure linked and public.");
  }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
