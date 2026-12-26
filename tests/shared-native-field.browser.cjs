const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
  const width=+process.env.EVERCRAFT_QA_WIDTH||390;
  const ctx=await browser.newContext({...devices[width>=768?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Shared control visual audit");
   await ctx.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.origin===new URL(host.base).origin)return route.continue();
    if(u.href==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")return route.fulfill({path:path.join(process.cwd(),"data/commander-artwork.json"),contentType:"application/json",headers:{"access-control-allow-origin":"*"}});
    return route.abort();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(18000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
   const results=[];
   const shot=async name=>{const root=process.env.EC_FORM_AUDIT_SHOTS;if(root){fs.mkdirSync(root,{recursive:true});await page.screenshot({path:path.join(root,width+"-"+name+".png"),animations:"disabled",scale:"css"})}};
   const capture=async(name,locator)=>{
    await locator.waitFor({state:"visible"});
    await locator.scrollIntoViewIfNeeded();
    const metrics=await locator.evaluate(el=>{
     const s=getComputedStyle(el),r=el.getBoundingClientRect();
     return {tag:el.tagName,id:el.id,classes:el.className,background:s.backgroundColor,border:s.borderTopColor,appearance:s.appearance,chevron:s.backgroundImage,paddingEnd:s.paddingInlineEnd,stroke:s.borderTopWidth,radius:s.borderTopLeftRadius,font:s.fontSize,height:Math.round(r.height),width:Math.round(r.width),foreground:s.color,padding:s.paddingInlineStart,fill:s.getPropertyValue("--ec-tonal-control").trim()};
    });
    assert(metrics.width>0&&metrics.height>0,name);
    await locator.focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");assert(await locator.evaluate(el=>document.activeElement===el),"native tab focus returns to "+name);const focus=await locator.evaluate(el=>{const s=getComputedStyle(el);return {visible:el.matches(":focus-visible"),outline:s.outlineStyle,outlineWidth:s.outlineWidth,outlineColor:s.outlineColor,border:s.borderTopColor}});
    {assert.equal(metrics.background,"rgb(31, 31, 31)",name+" shared graphite field");assert.equal(metrics.border,"rgba(0, 0, 0, 0)",name+" neutral transparent stroke");assert.equal(metrics.radius,"12px",name+" shared radius");assert(metrics.height>=44&&Number.parseFloat(metrics.font)>=16,name+" touch and type geometry");assert.equal(focus.visible,true,name+" keyboard-visible focus");assert.equal(focus.outline,"solid",name+" focus outline");assert.equal(focus.outlineWidth,"2px");assert.equal(focus.outlineColor,"rgb(142, 194, 230)");if(metrics.tag==="SELECT"){assert.equal(metrics.appearance,"none");assert.notEqual(metrics.chevron,"none");assert(Number.parseFloat(metrics.paddingEnd)>=24);if(name==="feedback-category")assert.equal(metrics.height,48,name+" consistent WebKit/Chromium height")}}await locator.blur();results.push({name,...metrics,focus});await shot(name);
   };
   const nav=async hash=>page.goto(host.base+hash);
   await nav("#/decks");
   const menu=()=>page.getByRole("button",{name:"New Deck",exact:true});
   const choose=async n=>{await menu().click();await page.getByRole("button",{name:new RegExp("^"+n)}).click()};
   await choose("Build from scratch");const scratch=page.getByRole("dialog",{name:"Build from scratch"});
   await capture("scratch-deck-name",scratch.locator("#ndname"));await scratch.locator("#ndname").fill("Visual fixture");assert.equal(await scratch.locator("#ndname").inputValue(),"Visual fixture");
   await scratch.getByRole("button",{name:"Close",exact:true}).click();await scratch.waitFor({state:"detached"});
   await choose("Import Deck");const im=page.locator(".sheet.import-route-sheet");
   await capture("import-deck-list",im.locator("#ptext"));await im.locator("#ptext").fill("1 Sol Ring");assert.equal(await im.locator("#ptext").inputValue(),"1 Sol Ring");await im.getByRole("button",{name:"Close Import Deck"}).click();await im.waitFor({state:"detached"});
   await nav("#/help");await capture("feedback-category",page.locator("#feedback-category"));await capture("feedback-notes",page.locator("#fb"));await page.locator("#feedback-category").selectOption("idea");assert.equal(await page.locator("#feedback-category").inputValue(),"idea");await page.locator("#fb").fill("Visual fixture only");assert.equal(await page.locator("#fb").inputValue(),"Visual fixture only");
   await nav("#/tools");await page.getByRole("link",{name:/Ask a Rules Question/}).click();
   await capture("rules-question",page.locator("#rqq"));await page.getByText("Check a game situation",{exact:true}).click();
   await page.getByText("Which trigger resolves first?",{exact:true}).click();
   await capture("rules-trigger-select",page.locator("#ri-seat-a"));await page.locator("#ri-seat-a").selectOption("2");assert.equal(await page.locator("#ri-seat-a").inputValue(),"2");
   await page.getByText("Will it pass the target check?",{exact:true}).click();
   await capture("rules-target-number",page.locator("#ri-target-total"));await page.locator("#ri-target-total").fill("2");assert.equal(await page.locator("#ri-target-total").inputValue(),"2");
   assert.deepEqual(errors,[]);console.log(JSON.stringify({engine:wk?"webkit":"chromium",width,results},null,2));
  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
