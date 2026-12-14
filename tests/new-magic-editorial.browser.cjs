const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
let base=process.env.EVERCRAFT_TEST_URL;
const screenshot=process.env.EVERCRAFT_QA_SCREENSHOTS;
async function checkActionRow(card){
  const row=card.locator(".release-product-actions");
  const button=row.getByRole("checkbox");
  const summary=row.locator("summary");
  const check=async()=>{
    const rect=await row.boundingBox(), b=await button.boundingBox();
    const pill=await row.locator(".magic-bell-face").boundingBox();
    assert.ok(Math.abs(b.width-pill.width)<=1&&pill.height>=44,"same visible pill and tap target dimensions");
    assert.ok(b.width>=44&&b.height>=44,"accessible reminder target");
    assert.ok(Math.abs(rect.x+rect.width-b.x-b.width)<=2,"reminder at right gutter");
    if(await summary.count()){
      const d=await summary.boundingBox();
      assert.ok(d.x<=rect.x+2&&d.x+d.width<=b.x-7,"Details on the left with clearance");
      assert.ok(Math.abs(d.y-b.y)<=3,"Details and reminder share a row");
    }
  };
  await check();
  if(await summary.count()){
    const wasOpen=await summary.evaluate(el=>el.parentElement.open);
    await summary.tap();
    assert.equal(await summary.evaluate(el=>el.parentElement.open),!wasOpen);
    await check();
    await summary.tap();
    assert.equal(await summary.evaluate(el=>el.parentElement.open),wasOpen);
  }
}
async function compare(engine,device,width){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
  try{
    const context=await browser.newContext({...devices[device],viewport:{width,height:844},
      timezoneId:"America/Chicago",serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Magic QA");
    await context.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
    const page=await context.newPage();page.setDefaultTimeout(30000);
    const errors=[];
    page.on("pageerror",error=>{errors.push(error.message);console.error(error.message)});
    await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded",timeout:60000});
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    await page.locator("#capnav").getByRole("button",{name:"Explore",exact:true}).tap();
    await page.getByRole("dialog",{name:"Explore",exact:true}).getByRole("link",{name:"New Releases",exact:true}).tap();
    await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
    assert.equal(await page.getByText("WHAT’S NEXT",{exact:true}).innerText(),"WHAT’S NEXT");
    assert.equal(await page.getByRole("searchbox",{name:"Search new releases"}).getAttribute("placeholder"),"Search new releases");
    assert.equal(await page.locator(".magic-screen").getByRole("link",{name:"Legal & artwork credits"}).getAttribute("href"),"./privacy.html#artwork-credits");
    const hero=page.locator(".magic-feature");
    await hero.waitFor();
    assert.match(await hero.textContent(),/Nauctis: The Sunken Realm.*See all 4 Commander precons.*Feb.*54 days away/);
    await hero.locator("img").evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    const poster=hero.locator(".magic-expansion-hero");
    assert.match(await poster.locator("img").getAttribute("src"),/nau-salinae/);
    assert.match(await poster.textContent(),/MAKORON/);
    assert.equal(await hero.locator(".release-art img").count(),0,"an individual product is not expansion artwork");
    await hero.getByRole("link",{name:"See all 4 Commander precons"}).tap();
    await page.locator(".precon-release").first().waitFor();
    assert.equal(await page.locator(".precon-release").count(),4);
    assert.deepEqual((await page.locator(".precon-release h3").allTextContents()).sort(),
      ["Blood in the Water","Merfolk Regiment","Seal the Deal","Terrors of the Abyss"]);
    const firstPrecon=page.locator(".precon-release").first();
    assert.match(await firstPrecon.textContent(),/\$49\.99 MSRP/);
    assert.doesNotMatch(await firstPrecon.textContent(),/NaN|undefined/);
    await checkActionRow(firstPrecon);
    await page.goBack();
    await hero.waitFor();
    assert.equal(await poster.locator("img").evaluate(img=>getComputedStyle(img).objectFit),"contain");
    assert.equal(await page.locator(".cards-surface").evaluate(el=>getComputedStyle(el,"::before").filter),"none");
    const documentFits=()=>page.evaluate(()=>document.documentElement.scrollWidth===innerWidth);
    assert.equal(await documentFits(),true);
    const capture=async name=>{if(screenshot)await page.screenshot({path:screenshot+"/"+engine.name()+"-"+width+"-"+name+".png"})};
    await capture("previews");
    const reminder=hero.getByRole("checkbox",{name:/Remind me at release/});
    await checkActionRow(hero);
    await reminder.tap();
    assert.equal(await reminder.isChecked(),true);
    const manage=page.getByLabel("Release reminders",{exact:true});
    await manage.tap();
    await page.getByRole("heading",{name:"Saved reminders 1"}).waitFor();
    const pause=page.getByRole("switch",{name:"Magic release reminders"});
    await pause.uncheck();
    await capture("saved");
    await manage.focus();
    await page.keyboard.press("Escape");
    assert.equal(await manage.evaluate(el=>el.parentNode.open),false);
    await page.reload({waitUntil:"domcontentloaded"});
    await manage.tap();
    assert.equal(await pause.isChecked(),false);
    await page.getByRole("heading",{name:"Saved reminders 1"}).waitFor();
    await page.locator("[data-magic-saved]").getByRole("link",{name:/Nauctis: The Sunken Realm/}).tap();
    const item=page.locator('.magic-feature[data-release-id="expansion:nau"]');
    await item.waitFor();
    await page.waitForFunction(()=>document.activeElement.dataset.releaseId==="expansion:nau");
    assert.equal(await item.getByRole("checkbox").isChecked(),true);
    await item.locator("img").evaluate(img=>img.decode());
    await checkActionRow(item);
    await capture("precons");
    await page.getByLabel("Release reminders",{exact:true}).tap();
    await page.getByRole("button",{name:"Remove reminder for Nauctis: The Sunken Realm"}).tap();
    assert.equal(await item.getByRole("checkbox").isChecked(),false);
    await page.reload({waitUntil:"domcontentloaded"});
    await item.waitFor();
    assert.equal(await item.getByRole("checkbox").isChecked(),false);
    await page.getByRole("tab",{name:"Commander Precons"}).tap();
    await page.clock.setFixedTime(new Date("2026-12-12T17:00:00Z"));
    await page.reload({waitUntil:"domcontentloaded"});
    const confirmed=page.getByRole("img",{name:"Color identity: Blue, Red, White"}).first();
    await confirmed.waitFor({state:"attached"});
    assert.equal(await confirmed.locator("use").count(),3);
    await page.getByRole("tab",{name:"Secret Lair"}).tap();
    await page.locator(".magic-lair-state .release-card").first().waitFor();
    const lairReminder=page.locator(".lair-release .release-product-actions.has-reminder").first();
    await lairReminder.waitFor();
    const lair=lairReminder.locator("..");
    await checkActionRow(lair);
    await lairReminder.getByRole("checkbox").tap();
    assert.match(await lairReminder.innerText(),/Reminder set/);
    await checkActionRow(lair);
    await page.reload({waitUntil:"domcontentloaded"});
    assert.equal(await lairReminder.getByRole("checkbox").isChecked(),true);
    await capture("lair");
    assert.equal(await documentFits(),true);
    const search=page.getByRole("searchbox",{name:"Search new releases"});
    await search.fill("merfolk regiment");
    const result=page.locator(".magic-result").getByRole("link",{name:/Merfolk Regiment/}).first();
    await result.waitFor();
    assert.ok((await result.boundingBox()).width>180);
    await search.fill("zqtxy nonexistent");
    await page.getByRole("button",{name:"Clear search"}).tap();
    assert.equal(await search.inputValue(),"");
    assert.deepEqual(errors,[]);
    console.log(engine.name()+" "+width+"px: verified Home Explore entry, crisp header/art, calendar countdown, search, product groups, reminder setting/save/reopen/deep link.");
  }finally{await browser.close()}
}
(async()=>{
  const server=base?null:await serveHomeScreen(()=>process.cwd());
  base ||= server.base;
  try{
  for(const width of [320,390,430]){
    if(process.env.EVERCRAFT_QA_ENGINE!=="chromium")await compare(webkit,"iPhone 13",width);
    if(process.env.EVERCRAFT_QA_ENGINE!=="webkit")await compare(chromium,"Pixel 7",width);
  }
  }finally{await server?.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
