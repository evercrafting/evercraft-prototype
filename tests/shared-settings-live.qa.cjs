const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",width=+process.env.EVERCRAFT_QA_WIDTH||390;
const preview=process.env.EC_SETTINGS_PREVIEW_CSS,tonal="rgb(41, 42, 44)",active="rgb(56, 57, 59)",clear="rgba(0, 0, 0, 0)";
(async()=>{
 const live=process.env.EVERCRAFT_TEST_URL;assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(live));assert(!preview,"Never inject preview CSS on live");const host={base:live,close:async()=>{}},browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
  const ctx=await browser.newContext({...devices[width>=768?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(ctx,"Settings and menu visual fixture");
   await ctx.route("**/*",r=>{
    const req=r.request(),u=new URL(req.url()),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    if(req.method()==="GET"&&u.origin===new URL(host.base).origin)return r.continue();
    if(req.method()==="GET"&&["https://api.scryfall.com/cards/ths/223/en","https://api.scryfall.com/cards/tdc/319/en"].includes(req.url()))return r.continue();
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")return r.fulfill({status:200,contentType:"application/json",headers:cors,path:path.join(process.cwd(),"data/commander-artwork.json")});
    if(req.method()==="POST"&&u.origin==="https://api.scryfall.com"&&u.pathname==="/cards/collection"){const v=req.postDataJSON();assert(Array.isArray(v?.identifiers)&&v.identifiers.length<=75&&Object.keys(v).length===1,"synthetic card lookup only");return r.fulfill({json:{object:"list",data:[],not_found:v.identifiers},headers:cors})}
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
   });
   const page=await ctx.newPage();page.setDefaultTimeout(18000);const errors=[];page.on("pageerror",e=>errors.push(e.message));
   const out=process.env.EC_SETTINGS_SHOTS;
   const shot=async n=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,width+"-"+n+".png"),scale:"css",animations:"disabled"})}};
   const inspect=async l=>l.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {bg:s.backgroundColor,fg:s.color,border:s.borderTopColor,bottom:s.borderBottomColor,radius:s.borderTopLeftRadius,shadow:s.boxShadow,w:r.width,h:r.height,x:r.x,y:r.y,outline:[s.outlineStyle,s.outlineWidth,s.outlineColor],font:s.fontSize}});
   const inspectList=async list=>Promise.all((await list.all()).map(inspect));
   async function compare(name,locators,verify){
    const baseline=await Promise.all(locators.map(inspectList));await shot(name+"-before");
    const patch=preview?await page.addStyleTag({path:preview}):null;
    try{
     const after=await Promise.all(locators.map(inspectList));for(let i=0;i<after.length;i++){assert.equal(after[i].length,baseline[i].length);for(let j=0;j<after[i].length;j++){for(const k of ["w","h","x","y"])assert(Math.abs(after[i][j][k]-baseline[i][j][k])<=1,name+" unchanged geometry "+k);assert.equal(after[i][j].font,baseline[i][j].font)}}
     await shot(name+"-after");await verify();console.log(name,JSON.stringify({baseline,after}));
    }finally{if(patch)await patch.evaluate(n=>n.remove()).catch(()=>{})}
   }
   const publisherResponse=page.waitForResponse(response=>response.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json",{timeout:40000});
   await page.goto(host.base+"#/decks");await page.locator("main.decks-screen #dlist .library-cover").first().waitFor();const publisher=await publisherResponse;assert.equal(publisher.status(),200);assert.equal(await publisher.finished(),null);
   await page.goto(host.base+"#/home");const open=page.getByRole("button",{name:"Open menu",exact:true});await open.click();
   const drawer=page.getByRole("dialog",{name:"Menu"}),profile=drawer.locator(".dr-acct"),scroll=drawer.locator(".dr-scroll");await drawer.waitFor();await page.mouse.move(1,1);
   const mat=()=>drawer.evaluate(el=>{const s=getComputedStyle(el,"::before");return {bg:s.backgroundColor,filter:s.backdropFilter||s.webkitBackdropFilter,opacity:getComputedStyle(el).getPropertyValue("--ec-glass-opacity").trim(),foreground:getComputedStyle(el).color}});
   const beforeMat=await mat();
   await compare("global-menu",[drawer,profile,scroll,drawer.locator(".dr-nav a,.dr-nav button")],async()=>{
    const afterMat=await mat();assert.equal(afterMat.opacity,".94");assert.equal(afterMat.bg,"rgba(16, 18, 20, 0.94)");assert.equal((await inspect(profile)).bg,tonal);assert.equal((await inspect(profile)).border,clear);assert.equal((await inspect(profile)).radius,"12px");
    assert.equal(await drawer.locator(".dr-top .w").count(),1,"official branding retained");
    await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight});const settings=drawer.getByRole("link",{name:"Settings",exact:true});await settings.waitFor();await shot("global-menu-lower-after");
    console.log("drawer shared material",JSON.stringify({beforeMat,afterMat}));await settings.click();await drawer.waitFor({state:"detached"});assert.equal(new URL(page.url()).hash,"#/settings");
   });
   const settings=page.locator(".settings-hub"),entry=settings.locator(".settings-profile-entry"),rows=settings.locator(".settings-row");
   await entry.waitFor();
   await compare("settings-hub",[entry,rows],async()=>{
    const p=await inspect(entry);assert.equal(p.bg,tonal);assert.equal(p.border,clear);assert.equal(p.radius,"12px");assert(p.h>=44);
    for(const row of await rows.all())assert((await inspect(row)).h>=44);for(const row of await settings.locator(".settings-row+.settings-row,.ec-switch-row,.settings-account-value+.settings-row").all())assert.equal((await inspect(row)).border,clear,"ordinary decorative row rules are hidden");
    await entry.focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");assert(await entry.evaluate(n=>n.matches(":focus-visible")));assert.deepEqual((await inspect(entry)).outline,["solid","2px","rgb(142, 194, 230)"]);await entry.blur();
   });
   await page.getByRole("link",{name:/Deck analysis & recommendations/}).click();
   const track=page.locator(".settings-budget-options"),segments=track.locator("span"),radio=track.getByRole("radio"),switchRow=page.getByRole("switch",{name:"Exclude infinite combos"});await track.waitFor();
   const priorSwitch=await inspect(switchRow);
   await compare("settings-budget",[track,segments,switchRow],async()=>{
    let p=await inspect(track);assert.equal(p.bg,tonal);assert.equal(p.border,clear);assert.equal(p.radius,"12px");
    assert.deepEqual(await inspect(switchRow),priorSwitch,"existing semantic switch untouched");assert.equal((await inspect(page.locator(".ec-switch-row").filter({has:switchRow}))).border,clear,"obsolete divider removed independently");
    for(const r of await radio.all()){let n=r.locator("xpath=following-sibling::span"),m=await inspect(n);assert(m.h>=44&&m.w>0);assert.equal(m.shadow,"none");assert.equal(m.bg,await r.isChecked()?active:clear)}
    await radio.nth(1).check();assert.equal(await radio.nth(1).isChecked(),true);assert.equal(await page.evaluate(()=>String(JSON.parse(localStorage.ec5).prefs.budget)),"20");
    await radio.nth(1).focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");assert(await radio.nth(1).evaluate(n=>n===document.activeElement&&n.matches(":focus-visible")));assert.deepEqual((await inspect(segments.nth(1))).outline,["solid","2px","rgb(142, 194, 230)"]);await page.keyboard.press("ArrowRight");assert.equal(await radio.nth(2).isChecked(),true);assert.equal(await page.evaluate(()=>String(JSON.parse(localStorage.ec5).prefs.budget)),"50");
    assert(await radio.nth(2).evaluate(n=>n===document.activeElement),"arrow moved native keyboard focus");assert.deepEqual((await inspect(segments.nth(2))).outline,["solid","2px","rgb(142, 194, 230)"]);await radio.nth(2).blur();assert.equal((await inspect(segments.nth(2))).outline[0],"none","selected but never permanently outlined");
   });
   await page.reload();assert(await page.locator(".settings-budget-options").getByRole("radio",{name:"$50",exact:true}).isChecked(),"native preference persists after reloading");
   assert.deepEqual(errors,[]);console.log((wk?"WebKit":"Chromium")+" PASS "+width);
  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
