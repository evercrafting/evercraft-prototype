const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
const print=require("./fixtures/viewer-printings.json")[0];
const slug="phyrexian-altar";
const registry={[slug]:{s:slug,n:print.name,tl:print.type_line,mc:print.mana_cost,mv:print.cmc,ci:print.color_identity,legal:"legal",oid:print.oracle_id,sid:print.id,fin:print.finishes,set:print.set,cn:print.collector_number,artist:print.artist,uri:print.scryfall_uri,remote:print.image_uris}};
const printing={id:print.id,set:print.set,cn:print.collector_number,set_name:print.set_name,finish:"foil",
  normal:print.image_uris.normal,large:print.image_uris.large,usd:60.90,prices:print.prices,
  tcg:print.tcgplayer_id,artist:print.artist,uri:print.scryfall_uri};
const fixture={id:"gandalf",name:"Card panel QA",kind:"sample",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,
  "phyrexian-altar":1,"sol-ring":1,"arcane-signet":1,plains:96},pr:{"phyrexian-altar":printing},runs:[],notes:[],newAt:{}};
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const server=await serveHomeScreen(()=>path.resolve(__dirname,".."));
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try {
  for(const device of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
   const base=new URL(server.base);
   const context=await browser.newContext({...devices[device],viewport:{width:320,height:720},serviceWorkers:"block"});
   await useLocalLibrary(context,"Card panel QA",{decks:{gandalf:fixture},cardDB:registry});
   const art=path.resolve(__dirname,"../img/sol-ring.webp");
   await context.route(url=>url.origin!==base.origin,route=>{
     const url=new URL(route.request().url());
     if(url.hostname==="cards.scryfall.io"&&url.pathname.includes(print.id))return route.fulfill({path:art,contentType:"image/webp"});
     if(url.hostname==="api.scryfall.com"&&(url.pathname.includes(print.id)||url.searchParams.get("q")?.includes("oracleid:"+print.oracle_id)))
       return route.fulfill({json:url.pathname.includes(print.id)?print:{object:"list",data:[print],has_more:false}});
     return route.abort();
   });
   const page=await context.newPage(),errors=[]; page.setDefaultTimeout(9000);
   page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base.href+"#/list/gandalf");
   await page.locator("#g-phyrexian-altar button.open").tap();
   const viewer=page.getByRole("dialog",{name:"Card viewer"});
   const panel=viewer.locator(".card-detail-panel");
   await panel.getByRole("heading",{name:"Phyrexian Altar",exact:true}).waitFor();
   assert.match(await panel.locator("#vprint").innerText(),/Foil/);
   assert.match(await panel.locator("#vtcg").getAttribute("href"),new RegExp(print.tcgplayer_id+".*Printing=Foil"));
   assert.match(await panel.locator("#vprice").innerText(),/\$60\.90/);
   const thumb=panel.locator(".card-panel-mini img");
   assert.equal(await thumb.getAttribute("src"),print.image_uris.normal);
   await thumb.evaluate(img=>img.decode());
   const top=()=>panel.evaluate(el=>el.getBoundingClientRect().top+el.closest(".v-body").scrollTop);
   // The shared-element flight deliberately pauses backdrop sampling. Wait for
   // the existing lifecycle to finish before asserting the settled material.
   await page.waitForFunction(()=>!document.querySelector(".viewer.decklist-shared-transition,.decklist-shared-flight"));
   const start=await top();
   const surface=await panel.evaluate(el=>{
     const css=getComputedStyle(el);
     const material=getComputedStyle(el,"::before");
     return {background:material.backgroundImage,blur:material.backdropFilter||material.webkitBackdropFilter||"none",
       paint:material.backgroundColor,foregroundBlur:css.backdropFilter||css.webkitBackdropFilter||"none",animation:css.animationName};
   });
   assert.match(surface.background,/linear-gradient/);
   assert.match(surface.blur,/^blur\([0-9.]+px\) saturate\([0-9.]+\)$/);
   assert.match(surface.paint,/^rgba\(16,\s*18,\s*20,\s*0\.68\)$/,"shared viewer must remain translucent even without the optional screenshot flag");
   assert.equal(surface.foregroundBlur,"none");
   assert.match(await viewer.locator(".scrim").evaluate(el=>getComputedStyle(el).backdropFilter||getComputedStyle(el).webkitBackdropFilter||"none"),/blur\(/,"settled Decklist viewer scrim uses the approved dark blur");
   assert.equal(surface.animation,"none");
   const mini=await thumb.boundingBox();
   assert(mini.width>=34&&mini.height>=48,JSON.stringify(mini));
   const legality=await panel.locator(".cmdleg.legal").evaluate(el=>({
     color:getComputedStyle(el).color,check:getComputedStyle(el,"::before").borderRightColor}));
   assert.deepEqual(legality,{color:"rgb(217, 234, 223)",check:"rgb(131, 183, 156)"});
   const compact=await panel.locator(".card-panel-market").evaluate(el=>getComputedStyle(el).paddingBlockStart);
   assert.equal(compact,"5px");
   // The approved compact viewer moved destructive actions into the card menu.
   const more=panel.getByRole("button",{name:"Card actions for Phyrexian Altar"});
   assert((await more.boundingBox()).height>=44,"card actions remain a generous touch target");
   assert.equal(await panel.getByRole("button",{name:/Remove from deck/}).count(),0,"destructive action stays out of the main card facts");
   const box=await panel.boundingBox();
   assert(box.x>=10&&box.x+box.width<321);
   await panel.evaluate(el=>window.viewerPanel=el);
   if(process.env.EVERCRAFT_PANEL_SCREENSHOT&&!wk)await panel.screenshot({path:process.env.EVERCRAFT_PANEL_SCREENSHOT});
   if(process.env.EVERCRAFT_GLASS_VISUAL_DIR){
     const fog=await panel.evaluate(el=>parseFloat(getComputedStyle(el,"::before").backgroundColor.split(",").at(-1)));
     assert(fog>=.65&&fog<=.75,JSON.stringify(fog));
     const crisp=await panel.locator("#vname").evaluate(el=>({opacity:getComputedStyle(el).opacity,filter:getComputedStyle(el).filter}));
     assert.deepEqual(crisp,{opacity:"1",filter:"none"});
     await page.evaluate(()=>{
       const test=document.createElement("div");test.id="glass-color-probe";
       test.style.cssText="position:fixed;inset:0;background:#da6b30;z-index:59;pointer-events:none";
       document.body.append(test);
     });
     await panel.screenshot({path:process.env.EVERCRAFT_GLASS_VISUAL_DIR+"/"+device+"-warm.png"});
     await page.evaluate(()=>document.getElementById("glass-color-probe").style.background="#247ac9");
     await panel.screenshot({path:process.env.EVERCRAFT_GLASS_VISUAL_DIR+"/"+device+"-cool.png"});
     await page.evaluate(()=>document.getElementById("glass-color-probe").remove());
   }
   const next=viewer.getByRole("button",{name:"Next card"});
   const prev=viewer.getByRole("button",{name:"Previous card"});
   for(let i=0;i<3;i++){
     await next.press("Enter");
     assert.notEqual(await panel.locator("#vname").innerText(),"Phyrexian Altar");
     assert(await panel.evaluate(el=>el===window.viewerPanel));
     assert(Math.abs(await top()-start)<=1,"panel layout must remain anchored below the carousel");
     await prev.press("Enter");
     assert.equal(await panel.locator("#vname").innerText(),"Phyrexian Altar");
     assert.equal(await thumb.getAttribute("src"),print.image_uris.normal);
     await thumb.evaluate(img=>img.decode());
   }
   await panel.getByRole("button",{name:/Change printing/}).tap();
   const picker=page.locator(".sheet").filter({has:page.locator("#pkprev")});
   await picker.waitFor();
   await picker.locator("#pkgrid [data-pid='"+print.id+"']").waitFor();
   const fit=await picker.locator("#pkprev .fin button").evaluateAll(buttons=>buttons.every(button=>{
     const quote=button.querySelector("b");
     const outer=button.getBoundingClientRect(),inner=quote?.getBoundingClientRect();
     return inner&&inner.top>=outer.top&&inner.bottom<=outer.bottom&&inner.right<=outer.right;
   }));
   assert(fit,"finish price remains inside its tap target at 320px");
   const sheetSurface=await picker.evaluate(el=>{
     const css=getComputedStyle(el,"::before");
     return [css.backgroundImage,css.backdropFilter||css.webkitBackdropFilter||"none",css.backgroundColor];
   });
   assert.match(sheetSurface[0],/linear-gradient/);
   assert.match(sheetSurface[1],/^blur\([0-9.]+px\) saturate\([0-9.]+\)$/);
   assert.match(sheetSurface[2],/^rgba\([^)]*,\s*0\.78\)$/,"exact printing uses the denser shared glass rather than an opaque sheet");
   // The sheet can still be midway through its existing scaled entry in fast Chromium.
   await picker.evaluate(el=>Promise.all(el.getAnimations().filter(a=>a.playState==="running").map(a=>a.finished.catch(()=>{}))));
   const pickerClose=picker.getByRole("button",{name:"Close",exact:true});
   const closeSize=await pickerClose.boundingBox();
   assert(closeSize.height>=44&&closeSize.width>=44,JSON.stringify(closeSize));
   if(process.env.EVERCRAFT_PICKER_SCREENSHOT&&!wk)await picker.screenshot({path:process.env.EVERCRAFT_PICKER_SCREENSHOT});
   await page.locator(".sheet").getByRole("button",{name:"Close",exact:true}).tap();
   await more.tap();
   const actions=page.locator(".deck-card-actions");
   await actions.waitFor();
   const remove=actions.getByRole("button",{name:"Remove from deck",exact:true});
   assert((await remove.boundingBox()).height>=44);
   await remove.tap();
   await viewer.waitFor({state:"detached"});
   await page.locator("#g-phyrexian-altar").waitFor({state:"detached"});
   await page.locator(".ec-notice").getByRole("button",{name:"Undo",exact:true}).tap();
   await page.locator("#g-phyrexian-altar").waitFor({state:"visible"});
   assert.deepEqual(errors,[]);
   console.log(device,"PASS: exact thumbnail, foil quote and purchase link, stable swipe panel, printings, removal and Undo");
   await context.close();
  }
 }finally{await browser.close();await server.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
