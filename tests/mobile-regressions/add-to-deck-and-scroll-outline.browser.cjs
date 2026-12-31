// Add to Deck stays successful after repeated sheet open/close, and the
// focusable card-detail scroller never paints the ivory focus ring that
// flashed as a white border when the sheet dismissed.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const ring=require("../fixtures/viewer-printings.json").find(card=>card.name==="Sol Ring");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));

async function openLibrary(browser,host,width){
  const device=engine==="webkit"?devices["iPhone 13"]:devices["Pixel 7"];
  const context=await browser.newContext({...device,viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"no-preference"});
  await useLocalLibrary(context,"Add outline QA",{decks:{gisa:{
    id:"gisa",name:"Quick add target",kind:"custom",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:3},
    pr:{},runs:[],newAt:{},protect:[],notes:[],tests:[],status:"draft",created:1,edited:1,opened:1,target:4
  }}});
  const fixture=await commanderBrowserFixture();
  await context.route("**/*",route=>{
    const url=new URL(route.request().url()),origin=new URL(host.base).origin,payload=fixture.routes.get(url.href);
    const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":route.request().headers()["access-control-request-headers"]||"accept,content-type"};
    if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers});
    if(url.origin===origin)return route.continue();
    if(route.request().method()==="OPTIONS")return route.fulfill({status:204,headers});
    if(url.hostname==="cards.scryfall.io")return route.fulfill({path:"img/sol-ring-lg.webp",contentType:"image/webp",headers});
    if(url.hostname==="api.scryfall.com"){
      if(url.pathname==="/cards/autocomplete")return route.fulfill({json:{data:[]},headers});
      if(url.pathname==="/cards/search"&&(/sol ring/i.test(url.searchParams.get("q")||"")||(url.searchParams.get("q")||"").includes(ring.oracle_id)))
        return route.fulfill({json:{object:"list",total_cards:1,has_more:false,data:[ring]},headers});
      if(url.pathname==="/cards/"+ring.id||url.pathname==="/cards/"+ring.set+"/"+ring.collector_number)return route.fulfill({json:ring,headers});
    }
    return route.fulfill({status:404,body:"{}",contentType:"application/json",headers});
  });
  const page=await context.newPage();
  await context.addInitScript(()=>{
    window.__qaFocusFrames=[];
    const check=()=>{
      const e=document.activeElement;
      if(e&&e.matches("[tabindex],dialog,.sheet-scroll,.card-panel-extras")&&
         !e.matches("input,textarea,select,[contenteditable]")&&
         document.documentElement.hasAttribute("data-ec-input-pointer")){
        const cs=getComputedStyle(e);
        if(!["none","hidden"].includes(cs.outlineStyle)&&parseFloat(cs.outlineWidth)>0){
          const name=String(e.id||e.className||e.tagName);
          if(!window.__qaFocusFrames.includes(name))window.__qaFocusFrames.push(name);
        }
      }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
  page.setDefaultTimeout(25000);
  return {context,page};
}

async function openDetail(page,host){
  await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
  await page.locator("#cq").fill("Sol Ring");
  const tile=page.locator('[data-cxpick="sol-ring"]').first();
  await tile.waitFor();
  await tile.tap();
  const detail=page.locator(".viewer.browse-card-viewer");
  const quick=detail.locator(".ec-add-to-deck-icon");
  await quick.waitFor({state:"visible"});
  return {detail,quick};
}

async function assertNoScrollRing(page){
  const ringState=await page.evaluate(()=>{
    const scroll=document.querySelector(".viewer.browse-card-viewer .v-body");
    if(!scroll)return {missing:true};
    const previous=document.activeElement;
    scroll.focus({preventScroll:true,focusVisible:true});
    const active=document.activeElement===scroll;
    const style=getComputedStyle(scroll).outlineStyle;
    const fixture=document.createElement("div");
    for(const [tag,cls,tab] of [
      ["div","sheet-scroll","0"],["div","card-panel-extras","0"],
      ["section","", "0"],["main","","-1"],["h2","","-1"],
      ["dialog","","-1"],["div","social-region","0"]
    ]){
      const e=document.createElement(tag);e.className=cls;e.setAttribute("tabindex",tab);if(tag==="dialog")e.setAttribute("open","");
      fixture.append(e);
    }
    scroll.append(fixture);
    let social=document.getElementById("staging-friends");
    let temporarySocial=null;
    if(!social){
      social=temporarySocial=document.createElement("div");
      social.id="staging-friends";
      fixture.append(social);
    }
    const socialRegion=document.createElement("section");
    socialRegion.id="qa-social-region";
    socialRegion.tabIndex=0;
    social.append(socialRegion);
    const required=new Set([...fixture.querySelectorAll("[tabindex]"),socialRegion]);
    const samples=new Set([scroll,...document.querySelectorAll("[tabindex],dialog")]);
    const rings=[];
    for(const e of samples){
      if(e.matches("input,textarea,select,[contenteditable]"))continue;
      e.focus({preventScroll:true,focusVisible:true});
      if(document.activeElement!==e){
        if(required.has(e))rings.push("could not focus "+String(e.id||e.className||e.tagName));
        continue;
      }
      const cs=getComputedStyle(e);
      if(!["none","hidden"].includes(cs.outlineStyle)&&parseFloat(cs.outlineWidth)>0)
        rings.push(String(e.id||e.className||e.tagName));
    }
    fixture.remove();
    socialRegion?.remove();
    if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    else scroll.blur();
    return {missing:false,active,style,rings};
  });
  assert.equal(ringState.missing,false);
  assert.equal(ringState.active,true);
  assert.equal(ringState.style,"none","sheet-scroll focus ring must not paint");
  assert.deepEqual(ringState.rings,[],"pointer interaction must not paint rings on sheets or focusable regions");
  assert.deepEqual(await page.evaluate(()=>window.__qaFocusFrames||[]),[],"no container focus ring should appear during interaction");
}

async function assertKeyboardFocus(page){
  await page.keyboard.press("Tab");
  const state=await page.evaluate(()=>{
    const scroll=document.querySelector(".viewer.browse-card-viewer .v-body");
    scroll.focus({preventScroll:true,focusVisible:true});
    const scrollStyle=getComputedStyle(scroll).outlineStyle;
    const control=document.querySelector(".viewer.browse-card-viewer .ec-add-to-deck-icon");
    control.focus({preventScroll:true,focusVisible:true});
    return {pointer:document.documentElement.hasAttribute("data-ec-input-pointer"),scrollStyle,controlStyle:getComputedStyle(control).outlineStyle};
  });
  assert.equal(state.pointer,false);
  assert.notEqual(state.scrollStyle,"none","keyboard navigation keeps the scroll region focus indicator");
  assert.notEqual(state.controlStyle,"none","keyboard navigation keeps control focus indicators");
}

(async()=>{
  const host=await serveHomeScreen(()=>process.cwd());
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const width=Number(process.env.EVERCRAFT_QA_WIDTH||375);
    const {context,page}=await openLibrary(browser,host,width);
    const {quick}=await openDetail(page,host);
    await assertNoScrollRing(page);
    const chooser=page.locator("dialog.discovery-deck-selector");
    for(let i=0;i<2;i++){
      await quick.tap();
      await chooser.waitFor();
      await chooser.getByRole("button",{name:"Close deck selection"}).tap();
      await chooser.waitFor({state:"detached"});
      await assertNoScrollRing(page);
    }
    await quick.tap();
    await chooser.waitFor();
    await chooser.locator("[data-deck-row]").first().tap();
    await page.waitForTimeout(1800);
    const cards=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
    assert.equal(cards["sol-ring"],1,"card should be added after repeated sheet open/close");
    await assertNoScrollRing(page);
    await assertKeyboardFocus(page);
    await context.close();

    const failed=await openLibrary(browser,host,width);
    await failed.page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
    await failed.page.locator("#cq").fill("Sol Ring");
    const tile=failed.page.locator('[data-cxpick="sol-ring"]').first();
    await tile.waitFor();
    await tile.tap();
    const quickFail=failed.page.locator(".viewer.browse-card-viewer .ec-add-to-deck-icon");
    await quickFail.waitFor({state:"visible"});
    await failed.page.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==="ec5")throw new DOMException("quota","QuotaExceededError");return set.call(this,key,value);};});
    await quickFail.tap();
    const chooserFail=failed.page.locator("dialog.discovery-deck-selector");
    await chooserFail.waitFor();
    await chooserFail.locator("[data-deck-row]").first().tap();
    await failed.page.waitForTimeout(1200);
    const status=await chooserFail.locator("footer p").innerText().catch(()=>"");
    const after=await failed.page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards["sol-ring"]||0);
    assert.equal(after,0,"failed add must not change the deck");
    assert.match(status,/out of storage/);
    const outline=await failed.page.evaluate(()=>{
      const scroll=document.querySelector(".viewer.browse-card-viewer .v-body");
      scroll.focus({focusVisible:true});
      return getComputedStyle(scroll).outlineStyle;
    });
    assert.equal(outline,"none");
    await failed.context.close();
    console.log(engine,width,"add and outline checks passed");
  }finally{
    await browser.close();
    await host.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
