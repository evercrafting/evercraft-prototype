const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8959/";
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices["iPhone 13"],serviceWorkers:"block"});
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true,snapshot:()=>({state:"signed-out"})};
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
    });
    await context.route("**/*",route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
    const page=await context.newPage(); page.on("pageerror",e=>console.error(e.message));page.setDefaultTimeout(8000);
    await page.goto(new URL("#/home",base).href);
    const menu=page.getByRole("dialog",{name:"Menu"});
    const open=async()=>{await page.getByRole("button",{name:"Open menu"}).tap();await menu.waitFor()};
    await open();
    const first=menu.locator(".dr-nav > a, .dr-nav > button").first();
    const link=menu.getByRole("link",{name:"New in Magic",exact:true});
    assert.equal(await link.count(),1);
    assert.equal((await first.textContent()).trim(),"New in Magic");
    assert.equal(await first.getAttribute("href"),"#/new");
    await menu.getByRole("button",{name:"New Deck",exact:true}).waitFor();
    await menu.getByRole("button",{name:"Import Deck",exact:true}).waitFor();
    await menu.getByRole("link",{name:"Settings",exact:true}).waitFor();
    await link.tap();
    await page.waitForURL(url=>/^#\/new(?:\/|$)/.test(url.hash));
    await menu.waitFor({state:"hidden"});
    await page.goto(new URL("#/home",base).href);
    await open();
    assert.equal((await first.textContent()).trim(),"New in Magic");
    console.log("Phone-width menu: New in Magic first, one link, navigation closes menu, other shortcuts intact.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
