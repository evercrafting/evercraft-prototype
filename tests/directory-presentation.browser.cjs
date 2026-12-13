
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT);
const engine=process.env.EVERCRAFT_QA_ENGINE||process.argv[2]||"chromium", pw=engine==="webkit"?webkit:chromium;
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:18577/";
(async()=>{
 const browser=await pw.launch(engine==="webkit"?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try{
 const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
 await context.addInitScript(()=>{
   window.__EC5_LOCAL_DECK_MODE=true;
   localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
   if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"},prefs:{cxView:"upcoming"}});
 });
 await context.route(url=>url.origin!==new URL(base).origin,r=>r.abort());
 const page=await context.newPage(), errors=[];
 page.on("pageerror",err=>errors.push(err.message));
 page.setDefaultTimeout(45000);
 await page.clock.setFixedTime(new Date("2026-12-13T12:00:00Z"));
 await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
 await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
 await page.locator('a[href="#/cards"]').first().tap();
 if(engine==="webkit")await page.evaluate(()=>{
   document.documentElement.classList.add("ios-home-screen");
   document.documentElement.style.setProperty("--sat","47px");
 });
 const title=page.getByRole("heading",{name:"Card Directory",exact:true});
 await title.waitFor();
 await page.waitForFunction(()=>document.querySelector(".directory-hero img")?.naturalWidth>0);
 const layout=await page.evaluate(()=>{
   const bounds=selector=>document.querySelector(selector).getBoundingClientRect();
   const art=bounds(".directory-hero img"),bar=bounds("#app>.bar"),head=bounds("#cards-title");
   return {art:art.height,visibleWithHeader:art.bottom-bar.bottom,titleBelowHeader:head.top-bar.bottom,fill:getComputedStyle(document.querySelector(".directory-hero img")).objectFit};
 });
 if(engine==="webkit"){assert(layout.visibleWithHeader>=98,JSON.stringify(layout));assert(layout.titleBelowHeader>50&&layout.titleBelowHeader<125,JSON.stringify(layout));}
 assert.equal(layout.fill,"cover");
 const first=page.locator(".directory-card").filter({hasText:"Gargantos, the Endbringer"}).first();
 await first.waitFor();
 assert.equal(await first.locator("xpath=..").locator(".directory-enlarge").count(),0);
 const namebox=first.locator(".directory-card-name");
 assert.equal(await namebox.evaluate(n=>getComputedStyle(n).webkitLineClamp),"2");
 assert((await namebox.boundingBox()).height>=26);
 assert((await page.locator(".directory-footer").innerText()).includes("don’t sync automatically"));
 await page.screenshot({path:"/tmp/ec-directory-present-"+engine+".png"});
 await first.tap();
 const sheet=page.locator("body>.directory-card-detail");
 await sheet.waitFor();
 assert.match(await sheet.locator(".directory-preview-notice").innerText(),/Not released yet/);
 assert.match(await sheet.locator("#cdleg").innerText(),/Apr.*2027/);
 assert.equal((await sheet.textContent()).match(/Apr\s+9,?\s*2027/g)?.length,1);
 await sheet.getByRole("heading",{name:"Printings",exact:true}).waitFor();
 assert.equal(await sheet.getByRole("button",{name:/Save to Test Next|Add to Deck/}).count(),0);
 await sheet.getByRole("checkbox",{name:/Remind me at release: Gargantos/}).waitFor();
 await sheet.getByRole("link",{name:"View on Scryfall",exact:true}).waitFor();
 await sheet.getByRole("link",{name:"Official source",exact:true}).waitFor();
 const enlarge=sheet.getByRole("button",{name:"View full screen",exact:true});
 assert((await enlarge.boundingBox()).height>=44);
 await enlarge.tap();
 const lightbox=page.getByRole("dialog",{name:"Enlarged card: Gargantos, the Endbringer"});
 await lightbox.locator(".lb-img").waitFor();
 const image=await lightbox.locator(".lb-img").getAttribute("src");
 const exact=await first.locator("img").getAttribute("data-release-sid");
 assert.ok(exact&&image.includes(exact),image);
 await lightbox.getByRole("button",{name:"Close enlarged card"}).tap();
 await lightbox.waitFor({state:"detached"});
 await sheet.waitFor();
 assert.equal(await enlarge.evaluate(el=>el===document.activeElement),true);
 await page.screenshot({path:"/tmp/ec-directory-present-detail-"+engine+".png"});
 assert.deepEqual(errors,[]);
 console.log(engine,JSON.stringify(layout),"safe-area art, two-line title, unobstructed card and 44px accessible overlay zoom, local footer, exact card preview and official/link actions PASS");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

