const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", widths=(process.env.EVERCRAFT_QA_WIDTH||"320,390").split(",").map(Number);
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try {
  for(const width of widths){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Legal footer QA");
   const origin=new URL(server.base).origin;
   await ctx.route(u=>u.origin!==origin,r=>{
     if(new URL(r.request().url()).hostname==="api.scryfall.com")
       return r.fulfill({status:404,headers:{"access-control-allow-origin":"*"},json:{object:"error",status:404,details:"Local fixture: no additional printing"}});
     return r.abort();
   });
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   page.setDefaultTimeout(12000);
   await page.clock.setFixedTime(new Date("2026-12-14T17:00:00Z"));
   const main=page.locator("#app > main.screen"), footer=main.locator(":scope > .evercraft-footer");
   const go=async hash=>{await page.goto(server.base+"#/"+hash,{waitUntil:"domcontentloaded"});await main.waitFor()};
   const verify=async ({source,pricing,local})=>{
    assert.equal(await footer.count(),1);
    const copy=await footer.innerText();
    const legal=footer.getByRole("link",{name:"Legal & Credits",exact:true});
    assert.equal(await legal.getAttribute("href"),"./privacy.html#artwork-credits");
    assert.equal(await footer.getByRole("link",{name:"Scryfall",exact:true}).count(),source?1:0);
    assert.equal(await footer.getByRole("link",{name:"Fan Content Policy",exact:true}).count(),1);
    assert.match(copy,/Not approved\/endorsed by Wizards\..*©Wizards of the Coast LLC\./s);
    assert.equal(copy.includes("Last verified prices and estimates"),!!pricing);
    assert.equal(copy.includes("don’t sync automatically"),!!local);
    assert.doesNotMatch(copy,/EverCraft[™®]|©\s*2026\s*EverCraft|About this preview/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await legal.focus();
    assert.ok(await legal.evaluate(el=>el===document.activeElement&&el.getBoundingClientRect().height>=44));
   };
   await go("home");
   const coming=page.locator("#home-coming-title");
   await coming.waitFor();
   assert.equal(await coming.locator(".home-coming-label").innerText(),"Coming Soon");
   assert.equal(await coming.locator(".magic-calendar-clock").count(),0);
   await verify({source:true});
   await go("new/previews");
   await verify({source:true});
   assert.equal(await page.getByLabel("Release reminders",{exact:true}).locator(".magic-calendar-clock").count(),1);
   await go("cards");
   await verify({source:true,pricing:true});
   assert.equal(await page.locator("[data-directory-currency]").innerText(),"USD");
   await go("decks");
   await verify({source:true,local:true});
   await go("tools");
   await verify({});
   await go("tools/scan");await page.locator("#scango").waitFor();
   assert.equal(await footer.count(),0);
   assert.equal(await page.locator(".scanner-source").getByRole("link",{name:"Scryfall",exact:true}).count(),1);
   await go("settings");
   await verify({});
   await footer.getByRole("link",{name:"Legal & Credits",exact:true}).click();
   await page.waitForURL("**/privacy.html#artwork-credits");
   await page.getByRole("heading",{name:"Legal & Credits",exact:true}).waitFor();
   assert.match(await page.locator("main").innerText(),/Global Privacy Control/);
   assert.match(await page.locator("#artwork-credits + p").innerText(),/Not approved\/endorsed by Wizards/);
   await page.getByRole("link",{name:"Back to Settings",exact:true}).click();
   await page.waitForURL("**/#/settings");
   assert.deepEqual(errors,[]);
   await ctx.close();
   console.log((wk?"WebKit":"Chromium")+" "+width+"px: Coming Soon, single contextual footer, scanner exclusion, credits and Settings round trip PASS");
  }
 } finally {await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
