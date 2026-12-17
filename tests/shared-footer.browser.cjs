const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit", widths=(process.env.EVERCRAFT_QA_WIDTH||"320,390").split(",").map(Number);
(async()=>{
 const candidate=process.cwd(),prior=process.env.EVERCRAFT_LEGAL_PRIOR;
 let serving=candidate;
 const remote=process.env.EVERCRAFT_LEGAL_URL;
 const server=remote?{base:remote,close:async()=>{}}:await serveHomeScreen(()=>serving,{transform:(name,bytes)=>name==="/index.html"?stripNetworkHints(bytes.toString()):bytes});
 const denied=remote?{close:async()=>{}}:await localDenyProxy(),proxy=!remote?{...denied.proxy,bypass:"127.0.0.1,localhost"}:undefined;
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
   const main=page.locator("#app > main.screen"), panel=main.locator(":scope > .evercraft-footer-panel"), footer=panel.locator(":scope > .evercraft-footer");
   const notices=panel.locator(":scope > .evercraft-page-notices");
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
   const policyText="EverCraft is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. © Wizards of the Coast LLC.";
   const sourceText="Card data and images courtesy of Scryfall. EverCraft is not produced by or endorsed by Scryfall. Prices are subject to change.";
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
    assert.equal(await panel.count(),1);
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
        assert.equal(await policy.evaluate(el=>getComputedStyle(el).color),"rgb(173, 173, 173)");
        await policy.focus();
        assert.equal(await policy.evaluate(el=>el===document.activeElement),true);
        assert.equal(normalize(await notices.locator("p.evercraft-footer-notice").innerText()),policyText);
      }
      if(source){
       const scryfall=notices.getByRole("link",{name:"Scryfall",exact:true});
       assert.equal(await scryfall.getAttribute("href"),"https://scryfall.com");
       assert.equal(await scryfall.getAttribute("target"),"_blank");
       assert.equal(await scryfall.getAttribute("rel"),"noopener noreferrer");
       assert.equal(normalize(await notices.locator("p.evercraft-footer-source").innerText()),sourceText);
      }
      assert.equal(copy.includes("Last verified prices and estimates"),!!pricing);
      assert.equal(copy.includes("don’t sync automatically"),!!local);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await legal.focus();
    await panel.scrollIntoViewIfNeeded();
    await main.evaluate(el=>el.scrollTop=el.scrollHeight);
    const measure=await panel.evaluate(el=>{
      const footer=el.querySelector("footer"),brand=footer.querySelector("b"),link=footer.querySelector("a"),copyright=footer.querySelector("p");
      const {left,right,width,bottom}=el.getBoundingClientRect(),b=brand.getBoundingClientRect(),a=link.getBoundingClientRect(),n=copyright.getBoundingClientRect();
      const panel=getComputedStyle(el),end=getComputedStyle(footer),note=getComputedStyle(copyright),notice=el.querySelector("aside");
      const dock=document.querySelector("#dock .cap-in"),r=dock?.getBoundingClientRect(),view=window.visualViewport;
      return {border:panel.borderTopWidth,line:end.borderTopWidth,bg:panel.backgroundColor,radius:panel.borderRadius,
        pad:parseFloat(panel.paddingInlineStart),brand:b.left,left,link:a.right,right,width,text:parseFloat(getComputedStyle(brand).fontSize),
        note:parseFloat(note.fontSize),color:note.color,below:n.top>=Math.max(b.bottom,a.bottom),focus:document.activeElement===link,
        hit:a.height,overflow:el.scrollWidth>el.clientWidth,insideView:bottom<=(view?.height??innerHeight)+.5,
        dockClear:!r||!r.height||n.bottom<r.top};
    });
    assert.equal(measure.border,"1px");
    assert.equal(measure.line,notice||source||pricing||local?"1px":"0px");
    assert.equal(measure.bg,"rgb(27, 27, 27)");
    assert.equal(measure.radius,"16px");
    assert.equal(measure.pad,16);
    assert.equal(measure.color,"rgb(173, 173, 173)");
    assert.ok(measure.focus&&measure.hit>=44&&measure.note<measure.text&&measure.below&&!measure.overflow&&measure.insideView&&measure.dockClear,JSON.stringify(measure));
    assert.ok(Math.abs(measure.brand-measure.left-17)<1&&Math.abs(measure.right-measure.link-17)<1);
    assert.ok(measure.left>=15&&measure.width<=704);
    if(notice&&source){
      const ps=await groups(notices.locator("p"));
      assert.ok(ps[0].font==="14px"&&ps[0].line.startsWith("19.04")&&ps[0].color==="rgb(173, 173, 173)");
      assert.ok(Math.abs(ps[1].top-ps[0].bottom-14)<.5);
    }
   };
   await go("home");
   const coming=page.locator("#home-coming-title");
   await coming.waitFor();
   if(remote)assert.match(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),/-legal-panel1$/);
   assert.equal(await coming.locator(".home-coming-label").innerText(),"Coming Soon");
   assert.equal(await coming.locator(".magic-calendar-clock").count(),0);
   await verify({source:true});
   const candidateHome=await snapshot(notices);
   if(process.env.EVERCRAFT_LEGAL_SCREENSHOT){
     await page.evaluate(()=>document.activeElement?.blur());
     await panel.screenshot({path:process.env.EVERCRAFT_LEGAL_SCREENSHOT+(wk?"-webkit-":"-chromium-")+width+".png"});
   }
   const zoom=await page.addStyleTag({content:"html {font-size: 200%}"});
   const enlarged=await groups(notices.locator("p.evercraft-footer-notice"));
   assert.ok(enlarged.every(g=>g.font==="28px"&&g.line.startsWith("38.08")));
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
     const originalNotices=await snapshot(main.locator(":scope > .evercraft-page-notices"));
     assert.deepEqual(originalNotices.links,candidateHome.links,"app notice links equal exact baseline");
     assert.equal(candidateHome.text.replace("Wizards of the Coast Fan Content Policy","Fan Content Policy").replace("© Wizards","©Wizards").replace("is not produced","isn’t produced").replace(" Prices are subject to change.",""),originalNotices.text,"preserve the existing notice meaning and wording apart from the approved refinements");
     await page.goto(server.base+"privacy.html?legal-check=exact-baseline#artwork-credits");
     assert.deepEqual(await snapshot(page.locator("main")),candidateLegal,"all static Privacy/Legal text and links equal exact baseline");
     serving=candidate;
   }
   assert.deepEqual(errors,[]);
   await ctx.close();
   console.log((wk?"WebKit":"Chromium")+" "+width+"px: Coming Soon, reference panel geometry, exact contextual notices, scanner exclusion and Legal round trip PASS");
  }
 } finally {await browser?.close();await denied.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
