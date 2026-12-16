const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", widths=(process.env.EVERCRAFT_QA_WIDTH||"320,390").split(",").map(Number);
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString()):bytes});
 const denied=await localDenyProxy(),proxy={...denied.proxy,bypass:"127.0.0.1,localhost"};
 let browser;
 try {
  browser=await(wk?webkit.launch({executablePath:process.env.WEBKIT_BIN,proxy}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,proxy,args:["--no-sandbox","--disable-background-networking"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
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
   const notices=main.locator(":scope > .evercraft-page-notices");
   const go=async hash=>{await page.goto(server.base+"#/"+hash,{waitUntil:"domcontentloaded"});await main.waitFor()};
   const verify=async ({source,pricing,local,notice=true})=>{
    assert.equal(await footer.count(),1);
    const legal=footer.getByRole("link",{name:"Legal & Credits",exact:true});
    assert.equal(await legal.getAttribute("href"),"./privacy.html#artwork-credits");
    assert.equal(await footer.getByRole("link").count(),1);
    assert.equal(await footer.locator("b").innerText(),"EverCraft™");
    assert.equal(await footer.locator(".evercraft-footer-copyright").innerText(),"© 2026 EverCraft");
    assert.doesNotMatch(await footer.innerText(),/The Art of Deckbuilding|Wizards|Scryfall|All rights reserved/);
    assert.equal(await notices.count(),notice||source||pricing||local?1:0);
    if(await notices.count()){
      const copy=await notices.innerText();
      assert.equal(await notices.getByRole("link",{name:"Scryfall",exact:true}).count(),source?1:0);
      assert.equal(await notices.getByRole("link",{name:"Fan Content Policy",exact:true}).count(),notice?1:0);
      if(notice)assert.equal(await notices.locator(".evercraft-footer-notice").innerText(),
       "EverCraft is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.");
      assert.equal(copy.includes("Last verified prices and estimates"),!!pricing);
      assert.equal(copy.includes("don’t sync automatically"),!!local);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await legal.focus();
    const measure=await footer.evaluate(el=>{
      const brand=el.querySelector("b"),link=el.querySelector("a"),copyright=el.querySelector(".evercraft-footer-copyright");
      const f=el.getBoundingClientRect(),left=brand.getBoundingClientRect(),right=link.getBoundingClientRect(),note=copyright.getBoundingClientRect();
      const fcss=getComputedStyle(el),ncss=getComputedStyle(copyright);
      return {border:fcss.borderTopWidth,line:fcss.borderTopColor,pad:fcss.paddingBottom,brand:left.left,shop:f.left,link:right.right,end:f.right,
       anchor:right.height,bsize:parseFloat(getComputedStyle(brand).fontSize),size:parseFloat(ncss.fontSize),color:ncss.color,below:note.y>=right.bottom,
       focus:document.activeElement===link,inset:f.left,width:f.width};
    });
    assert.equal(measure.border,"1px");
    assert.equal(measure.line,"rgb(51, 61, 71)");
    assert.equal(measure.pad,"16px");
    assert.ok(measure.focus&&measure.anchor>=44&&measure.size<measure.bsize&&measure.below);
    assert.ok(Math.abs(measure.brand-measure.shop)<1&&Math.abs(measure.link-measure.end)<1);
    assert.ok(measure.inset>=15&&measure.width<=704);
    assert.equal(measure.color,"rgb(157, 169, 181)");
   };
   await go("home");
   const coming=page.locator("#home-coming-title");
   await coming.waitFor();
   assert.equal(await coming.locator(".home-coming-label").innerText(),"Coming Soon");
   assert.equal(await coming.locator(".magic-calendar-clock").count(),0);
   await verify({source:true});
   await go("new/previews");
   await verify({source:true});
   assert.match(await notices.innerText(),/Product imagery belongs to its respective rights holders/);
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
   await go("guide/score");
   await verify({});
   await go("profile");await verify({notice:false});
   await go("profile/edit");assert.equal(await footer.count(),0);
   await go("paste");await verify({notice:false,local:true});
   await go("settings");await verify({notice:false});
   assert.equal(await main.getByRole("link",{name:"Privacy policy",exact:true}).getAttribute("href"),"privacy.html");
   assert.equal(await main.getByRole("link",{name:"Terms of Use",exact:true}).getAttribute("href"),"https://evercraft.evercraft-app.workers.dev/terms");
   await footer.getByRole("link",{name:"Legal & Credits",exact:true}).click();
   await page.waitForURL("**/privacy.html#artwork-credits");
   await page.getByRole("heading",{name:"Legal & Credits",exact:true}).waitFor();
   assert.match(await page.locator("main").innerText(),/Global Privacy Control/);
   assert.match(await page.locator("#artwork-credits + p").innerText(),/Not approved\/endorsed by Wizards/);
   assert.match(await page.getByRole("region",{name:"Legal & Credits"}).innerText(),/original software, branding, and other owned content/);
   assert.equal(await page.getByRole("link",{name:"EverCraft Terms of Use"}).getAttribute("href"),"https://evercraft.evercraft-app.workers.dev/terms");
   assert.equal(await page.getByRole("link",{name:"privacy information"}).getAttribute("href"),"https://evercraft.evercraft-app.workers.dev/privacy");
   await page.getByRole("link",{name:"Back to Settings",exact:true}).click();
   await page.waitForURL("**/#/settings");
   assert.deepEqual(errors,[]);
   await ctx.close();
   console.log((wk?"WebKit":"Chromium")+" "+width+"px: Coming Soon, minimal footer geometry, exact contextual notices, scanner exclusion and Legal round trip PASS");
  }
 } finally {await browser?.close();await denied.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
