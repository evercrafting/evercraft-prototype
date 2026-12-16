const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", widths=(process.env.EVERCRAFT_QA_WIDTH||"320,390").split(",").map(Number);
(async()=>{
 const candidate=process.cwd(),prior=process.env.EVERCRAFT_LEGAL_PRIOR;
 let serving=candidate;
 const server=await serveHomeScreen(()=>serving,{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString()):bytes});
 const denied=await localDenyProxy(),proxy={...denied.proxy,bypass:"127.0.0.1,localhost"};
 let browser;
 try {
  browser=await(wk?webkit.launch({executablePath:process.env.WEBKIT_BIN,proxy}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,proxy,args:["--no-sandbox","--disable-background-networking"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
  for(const width of widths){
   const ctx=await browser.newContext({...(width<1000?devices[wk?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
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
   const go=async (hash,prefix="")=>{await page.goto(server.base+prefix+"#/"+hash,{waitUntil:"domcontentloaded"});await main.waitFor()};
   const normalize=text=>text.replace(/\s+/g," ").trim();
   const groups=loc=>loc.evaluateAll(nodes=>nodes.map(el=>{
     const s=getComputedStyle(el), r=el.getBoundingClientRect();
     return {text:el.textContent.trim(),font:s.fontSize,line:s.lineHeight,align:s.textAlign,color:s.color,top:r.y,bottom:r.bottom,width:r.width};
   }));
   function typography(check,expected){
     assert.deepEqual(check.map(group=>group.text),expected);
     assert.ok(check.every(g=>g.font==="13px"&&g.line==="19.5px"&&g.align==="left"&&g.color==="rgb(157, 169, 181)"&&g.width>0),JSON.stringify(check));
     for(let i=1;i<check.length;i++)assert.ok(check[i].top-check[i-1].bottom>=7.9&&check[i].top-check[i-1].bottom<=12.1);
   }
   const wizard=[
     "EverCraft is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.",
     "Portions of the materials used are property of Wizards of the Coast.",
     "©Wizards of the Coast LLC."
   ];
   const snapshot=loc=>loc.evaluate(e=>({
     text:e.innerText.replace(/\s+/g," ").trim(),
     links:[...e.querySelectorAll("a")].map(a=>[a.textContent.trim(),a.getAttribute("href"),a.getAttribute("target"),a.getAttribute("rel")])
   }));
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
      if(notice){
        const policy=notices.getByRole("link",{name:"Fan Content Policy",exact:true});
        assert.equal(await policy.getAttribute("href"),"https://company.wizards.com/en/legal/fancontentpolicy");
        assert.equal(await policy.evaluate(el=>getComputedStyle(el).color),"rgb(243, 239, 231)");
        await policy.focus();
        assert.equal(await policy.evaluate(el=>el===document.activeElement),true);
        assert.equal(normalize(await notices.locator(".evercraft-footer-notice").innerText()),wizard.join(" "));
        typography(await groups(notices.locator(".evercraft-footer-notice > p")),wizard);
      }
      if(source){
       const scryfall=notices.getByRole("link",{name:"Scryfall",exact:true});
       assert.equal(await scryfall.getAttribute("href"),"https://scryfall.com");
       assert.equal(await scryfall.getAttribute("target"),"_blank");
       assert.equal(await scryfall.getAttribute("rel"),"noopener noreferrer");
       typography(await groups(notices.locator(".evercraft-footer-source > p")),[
        "Card data and images courtesy of Scryfall.","EverCraft isn’t produced by or endorsed by Scryfall."
       ]);
      }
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
   const candidateHome=await snapshot(notices);
   const zoom=await page.addStyleTag({content:"html {font-size: 200%}"});
   const enlarged=await groups(notices.locator(".evercraft-footer-notice > p"));
   assert.ok(enlarged.every(g=>g.font==="26px"&&g.line==="39px"));
   assert.equal(await notices.evaluate(el=>el.scrollWidth),await notices.evaluate(el=>el.clientWidth));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await zoom.evaluate(el=>el.remove());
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
   await go("tools/ask");await verify({});
   await go("tools/stack");await verify({});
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
   const staticLegal=page.locator("main");
   const candidateLegal=await snapshot(staticLegal);
   typography(await groups(staticLegal.locator(".legal-disclaimer").first().locator(":scope > span")),wizard);
   typography(await groups(staticLegal.locator(".legal-disclaimer").last().locator(":scope > span")),[
    "Card data and images are supplied via Scryfall.","EverCraft is not produced by or endorsed by Scryfall."
   ]);
   assert.match(await page.getByRole("region",{name:"Legal & Credits"}).innerText(),/original software, branding, and other owned content/);
   assert.equal(await page.getByRole("link",{name:"EverCraft Terms of Use"}).getAttribute("href"),"https://evercraft.evercraft-app.workers.dev/terms");
   assert.equal(await page.getByRole("link",{name:"privacy information"}).getAttribute("href"),"https://evercraft.evercraft-app.workers.dev/privacy");
   await page.getByRole("link",{name:"Back to Settings",exact:true}).click();
   await page.waitForURL("**/#/settings");
   if(prior){
     serving=prior;
     await go("home","?legal-check=exact-baseline");
     assert.deepEqual(await snapshot(notices),candidateHome,"all app notice text and link attributes equal exact baseline");
     await page.goto(server.base+"privacy.html?legal-check=exact-baseline#artwork-credits");
     assert.deepEqual(await snapshot(page.locator("main")),candidateLegal,"all static Privacy/Legal text and links equal exact baseline");
     serving=candidate;
   }
   assert.deepEqual(errors,[]);
   await ctx.close();
   console.log((wk?"WebKit":"Chromium")+" "+width+"px: Coming Soon, minimal footer geometry, exact contextual notices, scanner exclusion and Legal round trip PASS");
  }
 } finally {await browser?.close();await denied.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
