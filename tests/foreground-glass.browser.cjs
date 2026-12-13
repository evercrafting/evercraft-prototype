const assert=require("node:assert/strict");
const { chromium,webkit,devices }=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd());
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",baseline=process.argv.includes("--baseline");
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],reducedMotion:"reduce",serviceWorkers:"block"});
    await useLocalLibrary(ctx,"Glass layer QA");
    await ctx.addInitScript(()=>{
      Object.defineProperty(navigator,"standalone",{value:true});
      document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sat","47px"));
    });
    await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
    const p=await ctx.newPage();p.setDefaultTimeout(22000);
    const shot=async name=>{if(process.env.EVERCRAFT_SHARPNESS_SHOTS)
      await p.screenshot({path:process.env.EVERCRAFT_SHARPNESS_SHOTS+"-"+name+".png"});};
    await p.goto(server.base+"#/home");
    const bar=p.locator("#app>.bar");
    const bell=bar.getByRole("button",{name:/Notifications/});
    await bell.waitFor();
    const layer=()=>p.evaluate(()=>{
      const app=document.getElementById("app"),css=getComputedStyle(app,"::before");
      return {content:css.content,blur:css.backdropFilter||css.webkitBackdropFilter,strip:getComputedStyle(document.querySelector(".system-status-fill")).display};
    });
    const clear=async loc=>loc.evaluate(el=>{
      const bounds=el.getBoundingClientRect();
      const top=document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
      const crisp=[];
      for(let node=el;node;node=node.parentElement)crisp.push(getComputedStyle(node).filter);
      return {top:bounds.top,width:bounds.width,height:bounds.height,crisp:crisp.every(value=>value==="none"),
        foreground:!!top&&(el.contains(top)||top.contains(el))};
    });
    assert.match((await layer()).blur,/blur\(10px\)/);
    const header=await bar.boundingBox();
    await p.locator("#app>main.screen").evaluate(el=>el.scrollTop=100);
    assert.deepEqual(await bar.boundingBox(),header);
    await shot("header");
    for(let i=0;i<3;i++){
      await bell.tap();
      const sheet=p.locator(".sheet.notification-sheet");
      const handle=sheet.locator(".grab");
      await handle.waitFor();
      const facts=await layer(),detail=await clear(handle);
      assert(detail.crisp&&detail.foreground,JSON.stringify(detail));
      if(baseline)assert.match(facts.blur,/blur\(10px\)/,"the hidden app header still owns its live filter");
      else assert.equal(facts.content,"none","covered page must not keep a live header backdrop");
      if(!i){console.log("Notification overlay",facts,detail);await shot("notifications");}
      await sheet.getByRole("button",{name:/Close/}).tap();
      await sheet.waitFor({state:"detached"});
      assert.match((await layer()).blur,/blur\(10px\)/);
    }
    await p.goto(server.base+"#/list/gisa");
    await p.locator('[data-a="adder"]').first().tap();
    const add=p.locator(".adder"),title=add.locator("#add-title"),back=add.locator(".ad-back");
    await title.waitFor();
    const facts=await layer(),detail=await clear(title);
    assert(detail.crisp&&(await clear(back)).crisp);
    if(baseline)assert.equal(facts.strip,"none","original Decklist path omits the installed status sampler");
    else assert.equal(facts.strip,"block","existing status sampler remains active under full-screen foreground");
    console.log("Add Cards",facts,detail);
    await shot("add");
    await back.tap();
    await add.waitFor({state:"detached"});
    assert.equal(await p.locator(".adder-viewport").count(),0);
    console.log(wk?"WebKit":"Chromium","header, modal stacking, Add Cards controls and reentry passed");
  }finally{await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
