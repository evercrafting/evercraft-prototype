// Real Library, card and inbox routes; isolated message-action component.
// No credentials, remote provider, storage writes outside the guest fixture.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const deck={id:"glass",kind:"sample",name:"Glass QA",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,"sol-ring":1,plains:98},pr:{},status:"complete",newAt:{},tests:[],runs:[],notes:[],opened:1,created:1,edited:1,target:3};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const reducedMotion of ["reduce","no-preference"]){
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion});
   try{
    await useLocalLibrary(context,"Glass QA",{decks:{glass:deck}});
    await context.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
    const p=await context.newPage();p.setDefaultTimeout(15000);
    const settle=async locator=>locator.evaluate(async el=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      await Promise.allSettled(el.getAnimations().map(a=>a.finished));
    });
    const paint=(locator,pseudo=false)=>locator.evaluate((el,pseudo)=>{
      const root=getComputedStyle(el),material=pseudo?getComputedStyle(el,"::before"):root;
      return {tint:material.backgroundColor,sheen:material.backgroundImage,blur:material.backdropFilter||material.webkitBackdropFilter,
        radius:root.borderTopLeftRadius,entry:root.getPropertyValue("--ec-popup-enter").trim(),exit:root.getPropertyValue("--ec-popup-exit").trim()};
    },pseudo);
    await p.goto(host.base+"#/decks");
    await p.locator("#dsort-trigger").tap();
    const picker=p.locator(".ec-instant-picker-menu");await picker.waitFor();await settle(picker);
    const reference=await paint(picker);
    assert.equal(reference.radius,"28px");assert.equal(reference.entry,"220ms");assert.equal(reference.exit,"180ms");
    await p.keyboard.press("Escape");await picker.waitFor({state:"detached"});
    await p.goto(host.base+"#/list/glass");
    const opener=p.getByRole("button",{name:"Card actions for Sol Ring",exact:true}).first();
    await opener.scrollIntoViewIfNeeded();await opener.tap();
    const card=p.locator(".deck-card-menu");await card.waitFor();await settle(card);
    const cardPaint=await paint(card,true);
    // The shell may suspend backdrop blur on a device-specific budget, but
    // its tint and geometry must still equal the reference at rest.
    assert([reference.blur,"none"].includes(cardPaint.blur));
    const {blur:cardBlur,...cardRest}=cardPaint,{blur:referenceBlur,...referenceRest}=reference;
    assert.deepEqual(cardRest,referenceRest);
    await p.keyboard.press("Escape");await card.waitFor({state:"detached"});
    assert(await opener.evaluate(el=>el===document.activeElement));
    await p.goto(host.base+"#/home");
    await p.getByRole("button",{name:/^Notifications/}).first().tap();
    const sheet=p.getByRole("dialog",{name:"Notifications"});await sheet.waitFor();await settle(sheet);
    const trigger=sheet.getByRole("button",{name:"Notification options"});
    const inbox=sheet.locator("#inbox-options");
    for(let i=0;i<2;i++){
     await trigger.tap();await inbox.waitFor();await settle(inbox);
     assert.deepEqual(await paint(inbox),reference);
     await p.keyboard.press("Escape");
     assert.equal(await trigger.getAttribute("aria-expanded"),"false");
     assert(await inbox.evaluate(el=>el.inert));assert(await trigger.evaluate(el=>el===document.activeElement));
    }
    await sheet.getByRole("button",{name:"Close notifications"}).tap();await sheet.waitFor({state:"detached"});
    // Use the actual mounted Social message-position controller and real
    // loaded CSS, without an authenticated conversation or synthetic send.
    await p.evaluate(async()=>{
      const {placeActions}=await import("./installed-social/installed-ui/action-shade.mjs");
      const host=document.createElement("section");host.id="staging-friends";
      host.style.cssText="position:fixed;inset:0;z-index:10000;background:#333";
      const scroll=document.createElement("div");scroll.style.cssText="position:absolute;inset:100px 0 100px;overflow:auto";
      const source=document.createElement("button");source.textContent="Fixture message";source.style.cssText="position:absolute;top:120px;right:20px;width:140px;height:44px";
      const dialog=document.createElement("dialog");dialog.className="chat-sheet chat-actions";dialog.setAttribute("aria-label","Fixture message actions");
      const reply=document.createElement("button");reply.textContent="Reply";reply.onclick=()=>dialog.close();dialog.append(reply);
      scroll.append(source);host.append(scroll,dialog);document.body.append(host);
      const actor=placeActions(dialog,scroll);source.onclick=()=>actor.show(source);
      const details=document.createElement("details");details.className="social-wallpaper-settings";details.style.cssText="position:absolute;top:4px;right:10px";
      const summary=document.createElement("summary");summary.textContent="Fixture background";
      const panel=document.createElement("section");panel.className="social-wallpaper-menu";panel.textContent="Background options";details.append(summary,panel);host.append(details);
    });
    const source=p.getByRole("button",{name:"Fixture message"}),chat=p.getByRole("dialog",{name:"Fixture message actions"});
    await source.tap();await chat.waitFor();await settle(chat);
    assert.deepEqual(await paint(chat,true),reference);
    assert.match(await chat.evaluate(el=>el.style.getPropertyValue("--ec-popup-anchor-transform")),/translate3d\(.+\) scale\(/);
    await chat.getByRole("button",{name:"Reply"}).tap();await chat.waitFor({state:"hidden"});
    const background=p.locator("#staging-friends .social-wallpaper-settings");
    await background.locator("summary").tap();
    const panel=background.locator(".social-wallpaper-menu");await panel.waitFor();await settle(panel);
    assert.deepEqual(await paint(panel),reference);
    await background.locator("summary").tap();assert.equal(await background.getAttribute("open"),null);
   }finally{await context.close()}
  }
  console.log(engine+": Library, Decklist, notification and isolated Social contextual glass parity PASS");
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
