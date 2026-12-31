// Primary dock items stay mounted across primary tab switches, while the
// current item, aria-current, the Explore expanded state and the sliding
// highlight still follow the destination. Entering a deck still swaps the dock
// to the deck destinations, and returning restores the primary dock.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const desktop=process.env.EC_MOTION_WIDTH==="1280";

const dockState=page=>page.evaluate(()=>{
  const rail=document.querySelector("#dock .cap:not([hidden]) > .cap-in");
  const items=[...rail.children].filter(n=>!n.classList.contains("ec-dock-indicator"));
  return {
    kept:items.every(n=>window.__dockNodes&&window.__dockNodes.includes(n)),
    count:items.length,
    indicator:rail.querySelectorAll(":scope > .ec-dock-indicator").length,
    current:items.filter(n=>n.classList.contains("on")).map(n=>n.getAttribute("href")||n.getAttribute("data-a")),
    aria:items.filter(n=>n.getAttribute("aria-current")==="page").map(n=>n.getAttribute("href")||n.getAttribute("data-a")),
    labels:items.map(n=>n.textContent.trim()),
    hash:location.hash
  };
});

(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const profile=desktop?{viewport:{width:1280,height:800}}:devices[wk?"iPhone 13":"Pixel 7"];
    const ctx=await browser.newContext({...profile,serviceWorkers:"block",reducedMotion:"no-preference"});
    await useLocalLibrary(ctx,"Dock QA",{decks:{dockqa:{id:"dockqa",name:"Dock QA deck",kind:"built",status:"draft",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:12},pr:{},runs:[],visibility:"private"}}});
    const page=await ctx.newPage();
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await page.goto(host.base+"#/home");
    await page.locator("#dock .cap.tabs:not([hidden]) .ec-dock-indicator").waitFor({state:"attached",timeout:30000});
    await page.evaluate(()=>{window.__dockNodes=[...document.querySelector("#dock .cap.tabs > .cap-in").children].filter(n=>!n.classList.contains("ec-dock-indicator"));});
    const before=await dockState(page);
    assert.equal(before.count,5,"primary dock has five destinations");
    for(const [href,hash] of [["#/decks","#/decks"],["#/cards","#/cards"],["#/tools","#/tools"],["#/home","#/home"]]){
      await page.locator('#dock .cap.tabs a[href="'+href+'"]').click();
      await page.waitForFunction(h=>location.hash===h,hash,{timeout:10000});
      await page.waitForTimeout(400);
      const state=await dockState(page);
      assert.equal(state.kept,true,"primary dock items stay mounted when opening "+href+" "+JSON.stringify(state));
      assert.equal(state.indicator,1,"one dock highlight remains");
      assert.deepEqual(state.current,[href],"current dock item follows "+href);
      assert.deepEqual(state.aria,[href],"aria-current follows "+href);
      assert.deepEqual(state.labels,before.labels,"dock labels stay the same");
    }
    const explore=page.locator('#dock .cap.tabs button[data-a="explore"]');
    await explore.click();
    await page.waitForFunction(()=>document.querySelector('#dock .cap.tabs button[data-a="explore"]').getAttribute("aria-expanded")==="true",{},{timeout:10000});
    const opened=await page.evaluate(()=>window.__dockNodes.includes(document.querySelector('#dock .cap.tabs button[data-a="explore"]')));
    assert.equal(opened,true,"Explore button stays mounted while its panel opens");
    await page.keyboard.press("Escape");
    await page.waitForFunction(()=>document.querySelector('#dock .cap.tabs button[data-a="explore"]').getAttribute("aria-expanded")==="false",{},{timeout:10000});

    await page.goto(host.base+"#/list/dockqa");
    await page.waitForFunction(()=>document.querySelector('#dock a[href="#/analysis/dockqa"]'),{},{timeout:15000});
    const deckLabels=await page.evaluate(()=>[...document.querySelector("#dock .cap > .cap-in").children].filter(n=>!n.classList.contains("ec-dock-indicator")).map(n=>n.textContent.trim()));
    assert.ok(deckLabels.some(t=>t.includes("Analysis")),"deck dock shows deck destinations "+JSON.stringify(deckLabels));
    await page.locator('#dock a[href="#/decks"]').first().click();
    await page.waitForFunction(()=>location.hash==="#/decks"&&document.querySelector('#dock .cap.tabs a[href="#/home"]'),{},{timeout:15000});
    const back=await page.evaluate(()=>[...document.querySelector("#dock .cap.tabs > .cap-in").children].filter(n=>!n.classList.contains("ec-dock-indicator")).map(n=>n.textContent.trim()));
    assert.deepEqual(back,before.labels,"returning from a deck restores the primary dock");
    const current=await page.evaluate(()=>[...document.querySelectorAll('#dock .cap.tabs > .cap-in > .on')].map(n=>n.getAttribute("href")));
    assert.deepEqual(current,["#/decks"],"Library is current after returning from a deck");
    assert.deepEqual(errors,[],"no page errors");
    console.log("PRIMARY_DOCK_INPLACE_PASS",JSON.stringify({engine:wk?"webkit":"chromium",desktop}));
  }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
