const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    await useLocalLibrary(ctx,"Glass forms QA");
    await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
     const url=new URL(route.request().url());
     if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search")return route.fulfill({json:{object:"list",data:[],total_cards:0,has_more:false},headers:{"access-control-allow-origin":"*"}});
     return route.abort();
    });
    const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    const menu=p.locator(".ec-instant-picker-menu"),shield=p.locator(".ec-instant-picker-shield:not([hidden])");
    const paint=()=>menu.evaluate(el=>{const s=getComputedStyle(el);return [s.backgroundImage,s.backgroundColor,s.backdropFilter||s.webkitBackdropFilter,s.borderRadius,s.getPropertyValue("--ec-picker-enter"),s.getPropertyValue("--ec-picker-exit")]});
    await p.goto(host.base+"#/decks");await p.locator("#dsort-trigger").tap();const reference=await paint();await p.keyboard.press("Escape");await menu.waitFor({state:"detached"});
    await p.goto(host.base+"#/cards");await p.getByRole("button",{name:/Advanced filters/}).tap();
    const form=p.locator(".directory-filter-form"),field=form.locator("select[name=type]");
    await field.tap();await menu.waitFor();assert.deepEqual(await paint(),reference);
    const hit=await menu.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
    assert(hit,"menu is above the actual filter sheet");
    await menu.getByRole("menuitemradio",{name:"Creature",exact:true}).tap();
    assert.equal(await field.inputValue(),"creature");assert.equal(await shield.count(),0);
    assert.equal(await form.evaluate(f=>new FormData(f).get("type")),"creature");
    await field.tap();await menu.waitFor();assert.equal(await menu.getByRole("menuitemradio",{name:"Creature",exact:true}).getAttribute("aria-checked"),"true");
    await p.keyboard.press("Escape");await menu.waitFor({state:"detached"});assert(await form.isVisible());assert(await field.evaluate(el=>el===document.activeElement));
    await field.press("ArrowDown");await menu.waitFor();await p.keyboard.press("Escape");await menu.waitFor({state:"detached"});
    await form.getByRole("button",{name:"Reset filters"}).tap();assert.equal(await field.inputValue(),"");
    await p.keyboard.press("Escape");await form.waitFor({state:"hidden"});
    await p.goto(host.base+"#/help");
    const category=p.locator("#feedback-category");await category.waitFor();await category.tap();await menu.waitFor();assert.deepEqual(await paint(),reference);
    await menu.getByRole("menuitemradio",{name:"Feature idea",exact:true}).tap();assert.equal(await category.inputValue(),"idea");
    await category.tap();await menu.waitFor();await p.evaluate(()=>location.hash="#/home");await menu.waitFor({state:"detached"});assert.equal(await shield.count(),0);
    // Isolated real Social attachment component in the installed shell.
    // No messaging broker, credentials, network writes, or uploaded bytes.
    await p.evaluate(async()=>{
      const {mountDmMediaPicker}=await import("./installed-social/installed-ui/dm-media-picker.mjs");
      const dialog=document.createElement("dialog");dialog.id="glass-attachment-fixture";
      const form=document.createElement("form");dialog.append(form);document.body.append(dialog);
      mountDmMediaPicker(form,{allow:true});dialog.showModal();
    });
    const attachment=p.getByRole("button",{name:"Add photo or GIF"});
    await attachment.tap();await menu.waitFor();assert.deepEqual(await paint(),reference);
    assert(await menu.evaluate(el=>el.closest("dialog")?.id==="glass-attachment-fixture"));
    const chooser=p.waitForEvent("filechooser");await menu.getByRole("menuitem",{name:"Take photo"}).tap();await (await chooser).setFiles([]);
    assert.equal(await p.locator("#glass-attachment-fixture input[type=file]").getAttribute("capture"),"environment");
    await menu.waitFor({state:"detached"});await attachment.tap();await menu.waitFor();
    const file=p.waitForEvent("filechooser");await menu.getByRole("menuitem",{name:"Choose photo or file"}).tap();await (await file).setFiles([]);
    assert.equal(await p.locator("#glass-attachment-fixture input[type=file]").getAttribute("capture"),null);
    await p.evaluate(()=>document.querySelector("#glass-attachment-fixture").close());await menu.waitFor({state:"detached"});
    assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
  console.log(engine+": remaining glass choices, real sheets, form semantics, keyboard and route cleanup PASS");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
