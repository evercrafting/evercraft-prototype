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
 const denied=remote?{close:async()=>{}}:await localDenyProxy(),proxy=!remote?{...denied.proxy,bypass:"127.0.0.1,localhost"}:(process.env.EVERCRAFT_LEGAL_PROXY?{server:process.env.EVERCRAFT_LEGAL_PROXY}:undefined);
 let browser;
 try {
  browser=await(wk?webkit.launch({executablePath:process.env.WEBKIT_BIN,proxy}):
    chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,proxy,args:["--no-sandbox","--disable-background-networking"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
  for(const width of widths){
   const ctx=await browser.newContext({...(width<1000?devices[wk?"iPhone 13":"Pixel 7"]:{}),viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(ctx,"Legal footer QA",{decks:{legalfooterqa:{id:"legalfooterqa",name:"Footer QA deck",cmd:["gandalf-the-white"],cards:{"sol-ring":1,plains:4},pr:{},runs:[],status:"draft",newAt:{},visibility:"private"}}});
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
   const policyText="EverCraft is unofficial Fan Content permitted under the Wizards of the Coast Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. © Wizards of the Coast LLC.";
   const sourceText="Card data and images courtesy of Scryfall. EverCraft is not produced by or endorsed by Scryfall. Prices are subject to change.";
   const snapshot=loc=>loc.evaluate(e=>({
     text:e.innerText.replace(/\s+/g," ").trim(),
     links:[...e.querySelectorAll("a")].map(a=>[a.textContent.trim(),a.getAttribute("href"),a.getAttribute("target"),a.getAttribute("rel")])
   }));
   const verifyHome=async()=>{
    assert.equal(await panel.count(),1);
    assert.equal(await footer.count(),1);
    const legal=footer.getByRole("link",{name:"Legal & Credits",exact:true});
    assert.equal(await legal.getAttribute("href"),"./privacy.html#artwork-credits");
    assert.equal(await footer.getByRole("link").count(),1);
    assert.equal(await footer.locator("b").innerText(),"EverCraft™");
    assert.equal(await footer.locator(".evercraft-footer-copyright").innerText(),"© 2026 EverCraft");
    assert.doesNotMatch(await footer.innerText(),/The Art of Deckbuilding|Wizards|Scryfall|All rights reserved/);
    assert.equal(await notices.count(),1);
    const policy=notices.getByRole("link",{name:"Fan Content Policy",exact:true});
    assert.equal(await policy.getAttribute("href"),"https://company.wizards.com/en/legal/fancontentpolicy");
    assert.equal(await policy.evaluate(el=>getComputedStyle(el).color),"rgb(173, 173, 173)");
    assert.equal(normalize(await notices.locator("p.evercraft-footer-notice").innerText()),policyText);
    const scryfall=notices.getByRole("link",{name:"Scryfall",exact:true});
    assert.equal(await scryfall.getAttribute("href"),"https://scryfall.com");
    assert.equal(await scryfall.getAttribute("target"),"_blank");
    assert.equal(await scryfall.getAttribute("rel"),"noopener noreferrer");
    assert.equal(normalize(await notices.locator("p.evercraft-footer-source").innerText()),sourceText);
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
    assert.equal(measure.border,"0px");
    assert.equal(measure.line,"1px");
    assert.equal(measure.bg,"rgba(0, 0, 0, 0)");
    assert.equal(measure.radius,"0px");
    assert.equal(measure.pad,0);
    assert.equal(measure.color,"rgb(173, 173, 173)");
    assert.ok(measure.focus&&measure.hit>=44&&measure.note<measure.text&&measure.below&&!measure.overflow&&measure.insideView&&measure.dockClear,JSON.stringify(measure));
    assert.ok(Math.abs(measure.brand-measure.left)<1&&Math.abs(measure.right-measure.link)<1);
    assert.ok(measure.left>=15&&measure.width<=704);
    {
      const ps=await groups(notices.locator("p"));
      assert.ok(ps[0].font==="11.5px"&&ps[0].line.startsWith("16.67")&&ps[0].color==="rgb(173, 173, 173)");
      assert.ok(Math.abs(ps[1].top-ps[0].bottom-10)<.5);
    }
   };
   await go("home");
   const coming=page.locator("#home-coming-title");
   await coming.waitFor();
   if(remote)assert.match(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),/-home-legal1$/);
   assert.equal(await coming.locator(".home-coming-label").innerText(),"Coming Soon");
   assert.equal(await coming.locator(".magic-calendar-clock").count(),0);
   await verifyHome();
   const candidateHome=await snapshot(notices);
   if(process.env.EVERCRAFT_LEGAL_SCREENSHOT){
     await page.evaluate(()=>document.activeElement?.blur());
     await panel.screenshot({path:process.env.EVERCRAFT_LEGAL_SCREENSHOT+(wk?"-webkit-":"-chromium-")+width+".png"});
   }
   const zoom=await page.addStyleTag({content:"html {font-size: 200%}"});
   const enlarged=await groups(notices.locator("p.evercraft-footer-notice"));
   assert.ok(enlarged.every(g=>g.font==="23px"&&g.line.startsWith("33.35")));
   assert.equal(await notices.evaluate(el=>el.scrollWidth),await notices.evaluate(el=>el.clientWidth));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await zoom.evaluate(el=>el.remove());
   const empty=async(label,scope=main)=>{
     assert.equal(await scope.locator(".evercraft-footer-panel,.evercraft-footer,.evercraft-page-notices").count(),0,label);
     assert.doesNotMatch(await scope.innerText(),/unofficial Fan Content permitted under/);
   };
   await main.getByText("Illustrated by MAKORON",{exact:false}).first().waitFor();
   const dock=page.locator("#capnav");
   await dock.getByRole("link",{name:"Decks",exact:true}).click();
   await page.waitForURL("**/#/decks");await empty("Decks");
   await dock.getByRole("button",{name:"Explore",exact:true}).click();
   const explore=page.getByRole("dialog",{name:"Explore",exact:true});
   await explore.waitFor();await empty("Explore",explore);await empty("Decks behind Explore");
   await explore.getByRole("link",{name:/New Releases/}).click();
   await page.waitForURL("**/#/new");await empty("New Releases");
   await dock.getByRole("link",{name:"Forge",exact:true}).click();
   await page.waitForURL("**/#/tools");await empty("Forge");
   await dock.getByRole("link",{name:"Cards",exact:true}).click();
   await page.waitForURL("**/#/cards");await empty("Cards");
   await dock.getByRole("link",{name:"Home",exact:true}).click();
   await page.waitForURL("**/#/home");await verifyHome();
   for(const path of ["new/previews","new/sl","cards/commanders","tools/ask","tools/stack","guide/score","guide/brackets","profile","profile/edit","paste","settings","help",
      "deck/legalfooterqa","list/legalfooterqa","analysis/legalfooterqa","upgrades/legalfooterqa"]){
     await go(path);await empty(path);
   }
   await go("tools/scan");await page.locator("#scango").waitFor();await empty("Scanner");
   assert.equal(await page.locator(".scanner-source").getByRole("link",{name:"Scryfall",exact:true}).count(),1);
   await go("list/legalfooterqa");
   await page.locator("#g-sol-ring button.open").first().click();
   const viewer=page.locator(".viewer");
   await viewer.waitFor();await empty("card viewer",viewer);
   await viewer.locator(".card-panel-attribution").waitFor();
   assert.match(await viewer.locator(".card-panel-attribution").innerText(),/Illustrated by|Art by/);
   await go("settings");await empty("Settings");
   assert.equal(await main.getByRole("link",{name:"Privacy policy",exact:true}).getAttribute("href"),"privacy.html");
   assert.equal(await main.getByRole("link",{name:"Terms of Use",exact:true}).getAttribute("href"),"https://evercraft.evercraft-app.workers.dev/terms");
   await go("cards");
   await page.locator('.bar [data-a="drawer"]').click();
   const drawer=page.getByRole("dialog",{name:"Menu",exact:true});
   await drawer.waitFor();
   const menuLink=drawer.getByRole("link",{name:"Legal & Credits",exact:true});
   assert.equal(await menuLink.getAttribute("href"),"./privacy.html#artwork-credits");
   await menuLink.click();
   await page.waitForURL("**/privacy.html#artwork-credits");
   await page.getByRole("heading",{name:"Legal & Credits",exact:true}).waitFor();
   const staticLegal=page.locator("main");
   const candidateLegal=await snapshot(staticLegal);
   assert.match(candidateLegal.text,/Global Privacy Control/);
   assert.match(candidateLegal.text,/Not approved\/endorsed by Wizards/);
   assert.match(candidateLegal.text,/original software, branding, and other owned content/);
   await page.getByRole("link",{name:"Back to Settings",exact:true}).click();
   await page.waitForURL("**/#/settings");await empty("Settings on return");
   if(prior){
     serving=prior;
     await go("home","?legal-check=exact-baseline");
     assert.deepEqual(await snapshot(notices),candidateHome,"approved Home formatting and credit links unchanged");
     await page.goto(server.base+"privacy.html?legal-check=exact-baseline#artwork-credits");
     assert.deepEqual(await snapshot(page.locator("main")),candidateLegal,"exact dedicated legal copy and links unchanged");
     serving=candidate;
   }
   assert.deepEqual(errors,[]);
   await ctx.close();
   console.log((wk?"WebKit":"Chromium")+" "+width+"px: Coming Soon, Home-only layout, all five tabs, artist credits and main-menu Legal round trip PASS");
  }
 } finally {await browser?.close();await denied.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
