const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",width=+process.env.EVERCRAFT_QA_WIDTH||390;
const white="rgb(243, 239, 231)",green="rgb(76, 201, 154)";
const tonal="rgb(31, 31, 31)",active="rgb(44, 44, 44)",clear="rgba(0, 0, 0, 0)",focus=["solid","2px","rgb(142, 194, 230)"];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd()),browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"]}));
 try{
 const ctx=await browser.newContext({...devices[width>=768?(wk?"Desktop Safari":"Desktop Chrome"):(wk?"iPhone 13":"Pixel 7")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
 try{
  await useLocalLibrary(ctx,"Release controls isolated fixture");
  await ctx.route("**/*",r=>{
    const req=r.request(),u=new URL(req.url()),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    if(req.method()==="GET"&&u.origin===new URL(host.base).origin)return r.continue();
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")return r.fulfill({status:200,contentType:"application/json",headers:cors,path:path.join(process.cwd(),"data/commander-artwork.json")});
    if(req.method()==="GET"&&["https://api.scryfall.com/cards/ths/223/en","https://api.scryfall.com/cards/tdc/319/en"].includes(req.url()))return r.continue();
    if(req.method()==="POST"&&u.origin==="https://api.scryfall.com"&&u.pathname==="/cards/collection"){const v=req.postDataJSON();return r.fulfill({json:{object:"list",data:[],not_found:v?.identifiers||[]},headers:cors})}
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
  });
  const p=await ctx.newPage();p.setDefaultTimeout(18000);const errors=[];p.on("pageerror",e=>errors.push(e.message));
  const shot=async name=>{const out=process.env.EC_RELEASE_SHOTS;if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,width+"-"+name+".png"),scale:"css",animations:"disabled"})}};
  const measure=async l=>l.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {bg:s.backgroundColor,border:s.borderTopColor,bottom:s.borderBottomColor,radius:s.borderRadius,w:r.width,h:r.height,x:r.x,y:r.y,outline:[s.outlineStyle,s.outlineWidth,s.outlineColor],overflow:e.scrollWidth>e.clientWidth+1,color:s.color,shadow:s.boxShadow}});
  const identity=async l=>l.evaluate(e=>({src:e.getAttribute("src"),w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}));
  const patch=async()=>process.env.EC_RELEASE_PREVIEW_CSS?await p.addStyleTag({path:process.env.EC_RELEASE_PREVIEW_CSS}):null;
  const sameSize=(before,after,name)=>{for(const k of ["w","h"])assert(Math.abs(before[k]-after[k])<=1,name+" stable "+k+" "+JSON.stringify({before,after}))};
  const keyFocus=async (l,display=l)=>{await l.focus();await p.keyboard.press("Shift+Tab");await p.keyboard.press("Tab");assert(await l.evaluate(e=>e===document.activeElement&&e.matches(":focus-visible")),"keyboard focus acquired");assert.deepEqual((await measure(display)).outline,focus);await l.blur()};
  await p.goto(host.base+"#/new/printings");
  const screen=p.locator("main.magic-screen"),printing=screen.locator(".magic-printings"),fit=printing.getByRole("button",{name:"Fits my decks",exact:true}),layout=printing.locator(".directory-layout"),list=printing.getByRole("button",{name:"Printing list view"}),grid=printing.getByRole("button",{name:"Printing grid view"});
  await fit.waitFor();await fit.scrollIntoViewIfNeeded();await p.mouse.move(1,1);await p.evaluate(()=>document.fonts.ready);
  const heading=printing.locator(".magic-preview-heading");const prior={heading:await measure(heading),fit:await measure(fit),layout:await measure(layout),list:await measure(list),grid:await measure(grid)};
  const card=printing.locator(".magic-printing-results li").first();await card.waitFor();
  const cardBefore=await measure(card);
  await shot("new-printings-before");const printingPatch=await patch();await shot("new-printings-after");
  const after={heading:await measure(heading),fit:await measure(fit),layout:await measure(layout),list:await measure(list),grid:await measure(grid)};
  assert.equal(after.fit.bg,tonal);assert.equal(after.fit.border,clear);assert.equal(after.fit.radius,"12px");assert(after.fit.h>=44&&!after.fit.overflow);
  assert.equal(after.layout.bg,tonal);assert.equal(after.layout.radius,"12px");sameSize(prior.heading,after.heading,"release heading does not gain a row");sameSize(prior.layout,after.layout,"release view control");for(const l of [list,grid]){const m=await measure(l);assert(m.w>=44&&m.h>=44);assert.equal(m.bg,await l.getAttribute("aria-pressed")==="true"?active:clear)}
  sameSize(cardBefore,await measure(card),"existing card geometry");
  assert(!(await measure(screen)).overflow,"release surface does not overflow");
  await keyFocus(fit);await fit.click();await fit.waitFor();
  assert.equal(await fit.getAttribute("aria-pressed"),"true");assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).prefs.printingsFits),true);
  await shot("new-printings-selected");const selected=await measure(fit);assert.equal(selected.bg,active);assert(!selected.overflow,"checked filter text and icon fit");sameSize(after.fit,selected,"filter stable selected dimensions");
  const selectedLayout=await measure(layout);sameSize(after.layout,selectedLayout,"selector stable after filter");sameSize(after.heading,await measure(heading),"heading stable after filter");
  await fit.click();assert.equal(await fit.getAttribute("aria-pressed"),"false");
  await list.click();assert.equal(await list.getAttribute("aria-pressed"),"true");assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).prefs.cxLayout),"list");
  await grid.click();assert.equal(await grid.getAttribute("aria-pressed"),"true");assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).prefs.cxLayout),"grid");
  console.log("New Printings",JSON.stringify({prior,after,selected}));
  if(printingPatch)await printingPatch.evaluate(n=>n.remove());
  await p.goto(host.base+"#/new/precons");
  const precon=p.locator(".precon-release").filter({has:p.getByRole("heading",{name:"Blood in the Water",exact:true})});
  await precon.waitFor();const reminder=precon.locator("input[data-alert]"),face=precon.locator(".magic-bell-face"),details=precon.locator(".release-details>summary"),actions=precon.locator(".release-product-actions"),art=precon.locator(".release-art img");
  await reminder.waitFor();await reminder.scrollIntoViewIfNeeded();await art.evaluate(e=>e.decode());await p.mouse.move(1,1);
  const beforeProduct={art:await identity(art),face:await measure(face),actions:await measure(actions),details:await measure(details),card:await measure(precon)};
  await shot("release-product-before");const preconPatch=await patch();await shot("release-product-after");
  const afterProduct={art:await identity(art),face:await measure(face),actions:await measure(actions),details:await measure(details),card:await measure(precon)};
  assert.deepEqual(afterProduct.art,beforeProduct.art,"approved exact product image/size retained");
  sameSize(beforeProduct.card,afterProduct.card,"product dimensions");sameSize(beforeProduct.face,afterProduct.face,"reminder geometry");
  // An unchecked reminder is neutral; only the checked state may be green.
  assert.equal(afterProduct.face.bg,tonal);assert.equal(afterProduct.face.border,clear);assert.equal(afterProduct.face.color,white);assert((await reminder.boundingBox()).height>=44);
  assert.equal(afterProduct.actions.border,clear);
  await keyFocus(reminder,face);await reminder.check();
  assert(await reminder.isChecked());assert.match(await face.innerText(),/Reminder set/);
  const id=await reminder.getAttribute("data-alert");assert.equal(await p.evaluate(id=>!!JSON.parse(localStorage.ec5).feed.alerts[id],id),true);
  const checked=await measure(face);assert.notEqual(checked.bg,tonal,"semantic saved state retained");assert.equal(checked.color,green,"semantic saved ink retained");
  sameSize(afterProduct.face,checked,"reminder selected dimensions");await details.click();assert(await details.evaluate(n=>n.parentNode.open));await details.click();assert(!(await details.evaluate(n=>n.parentNode.open)));
  const manager=p.locator(".magic-reminder-manager>summary"),panel=p.locator(".magic-reminder-panel");
  await manager.scrollIntoViewIfNeeded();await manager.click();await panel.waitFor();
  const row=panel.locator("li").filter({hasText:"Blood in the Water"});await row.waitFor();assert.equal((await measure(row)).bottom,clear);
  await shot("release-reminder-panel");await manager.click();
  await reminder.uncheck();assert(!(await reminder.isChecked()));await p.mouse.move(1,1);assert.match(await face.innerText(),/Remind me/);assert.equal((await measure(face)).color,white);assert.equal((await measure(face)).bg,tonal);assert.equal(await p.evaluate(id=>!!JSON.parse(localStorage.ec5).feed.alerts[id],id),false);
  console.log("New Release product",JSON.stringify({beforeProduct,afterProduct,checked}));
  if(preconPatch)await preconPatch.evaluate(n=>n.remove());
  await p.goto(host.base+"#/home");const home=p.locator(".home-coming.magic-screen .magic-feature"),homeFace=home.locator(".release-product-actions .magic-bell-face"),homeInput=home.locator(".release-product-actions input[data-alert]"),homeArt=home.locator("img").first();await homeFace.waitFor();await homeFace.scrollIntoViewIfNeeded();await homeArt.evaluate(n=>n.decode());await p.mouse.move(1,1);
  const homeBefore={card:await measure(home),face:await measure(homeFace),art:await identity(homeArt)};await shot("home-reminder-before");await patch();await shot("home-reminder-after");const homeAfter={card:await measure(home),face:await measure(homeFace),art:await identity(homeArt)};
  sameSize(homeBefore.card,homeAfter.card,"Home existing feature geometry");sameSize(homeBefore.face,homeAfter.face,"Home reminder geometry");assert.deepEqual(homeBefore.art,homeAfter.art,"Home exact artwork retained");assert.equal(homeAfter.face.bg,tonal);assert.equal(homeAfter.face.border,clear);assert(homeAfter.face.h>=44&&!homeAfter.face.overflow);assert.equal(homeAfter.face.color,white);
  await homeInput.check();assert(await homeInput.isChecked());assert.notEqual((await measure(homeFace)).bg,tonal,"Home semantic checked state");assert.equal((await measure(homeFace)).color,green);await homeInput.uncheck();assert(!(await homeInput.isChecked()));assert.equal((await measure(homeFace)).color,white);
  console.log("Home release reminder",JSON.stringify({homeBefore,homeAfter}));
  for(const [route,selector] of [["#/new/previews",".magic-expansion-cinematic"],["#/new/sl",".lair-release"]]){
    await p.goto(host.base+route);
    const input=p.locator(selector+" input[data-alert]").first(),face=input.locator("xpath=following-sibling::span[1]");
    await input.waitFor();await input.scrollIntoViewIfNeeded();await p.mouse.move(1,1);
    assert.equal((await measure(face)).color,white,route+" inactive");
    await input.check();assert.equal((await measure(face)).color,green,route+" saved");
    await input.uncheck();assert.equal((await measure(face)).color,white,route+" removed");
  }
  assert.deepEqual(errors,[]);console.log((wk?"WebKit":"Chromium")+" PASS "+width);
 }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
