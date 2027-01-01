// Unreleased card viewer: one Upcoming header row with the bell reminder, independent of optional attribution.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const fixture=structuredClone(require("../../feed5.json"));
// Frozen exact current catalog row, so the regression survives normal release-feed rotation.
const card={id:"preview:2b77b14d-7c85-4eb5-87b4-542a88957242",status:"revealed",
 set:{code:"nau",name:"Nauctis: The Sunken Realm",parent_set_code:null},
 released:"2027-02-05",rel_state:"confirmed",
 source:"https://magic.wizards.com/en/products/nauctis-the-sunken-realm/card-image-gallery",
 pv:{previewed_at:null,outlet:null,outlet_url:null,outlet_is_official:null},
 card:{n:"Goramou the Coral-Taken",s:"goramou-the-coral-taken",
 oid:"2b77b14d-7c85-4eb5-87b4-542a88957242",sid:"85960e36-fe7b-4ec2-8e97-bcb41966a3f7",
 tl:"Legendary Creature — Shark",mc:"{1}{R}{G}",mv:3,ot:"",ci:["G","R"],kw:[],gc:false,
 uri:"https://scryfall.com/card/nau/220/goramou-the-coral-taken",cn:"220",legal:"pending_release",rarity:"rare",reprint:false},
 review:false};
fixture.previews=[card,...fixture.previews.filter(row=>row.id!==card.id)];
const id=card.id,source=card.source;
const viewports=[[320,844],[375,844],[390,844],[430,932],[440,932],[844,390],[1280,900]];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(fixture):bytes});
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],
   viewport:{width:390,height:844},timezoneId:"America/Chicago",serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(context,"Release reminder alignment QA");
   await context.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
   const page=await context.newPage();page.setDefaultTimeout(15000);
   await page.clock.setFixedTime(new Date("2026-12-30T18:00:00Z"));
   const route=host.base+"#/new/previews?release="+encodeURIComponent(id);
   const row=page.locator(".viewer .card-panel-upcoming");
   const bell=row.locator(".ec-viewer-remind");
   async function open(withSource){
    await page.setViewportSize({width:390,height:844});
    card.source=withSource?source:null;
    if(withSource)await page.reload({waitUntil:"domcontentloaded"});
    else await page.goto(route,{waitUntil:"domcontentloaded"});
    const tile=page.locator("[data-release-id='"+id+"'] .frow").first();
    await tile.tap();
    await bell.waitFor();
    assert.equal(await bell.getAttribute("data-v"),id);
    assert.equal(await bell.getAttribute("aria-label"),"Remind me when released");
    assert.match(await row.innerText(),/^Upcoming · Feb\s+5,\s+2027/);
    const panelText=await page.locator(".viewer .card-detail-panel").innerText();
    assert.doesNotMatch(panelText,/Official source|Upcoming release|No price/,"old release block and source link are gone");
    assert.equal(await page.locator(".viewer #card-release-info, .viewer .directory-preview-notice").count(),0);
    assert.equal(await page.locator(".viewer [data-a='card-quick-open'], .viewer .card-panel-identity .ec-add-to-deck-icon").count(),0,"unreleased name row has no … or +");
    await page.evaluate(()=>document.fonts.ready);
   }
   async function dimensions(width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    return row.evaluate(el=>{
     const label=el.querySelector(".card-panel-upcoming-label"),button=el.querySelector("button");
     const panel=el.closest(".card-detail-panel"),name=panel.querySelector(".card-panel-name");
     const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};
     return {outer:rect(el),label:rect(label),button:rect(button),name:rect(name),panel:rect(panel),first:panel.firstElementChild.contains(el)};
    });
   }
   const baseline=[];
   await open(false);
   for(const [w,h] of viewports)baseline.push(await dimensions(w,h));
   await open(true);
   for(let i=0;i<viewports.length;i++){
    const [w,h]=viewports[i],a=baseline[i],b=await dimensions(w,h);
    const tolerance=1.5;
    const relative=g=>[g.button.x-g.outer.x,g.button.y-g.label.y,g.button.y+g.button.h/2-(g.label.y+g.label.bottom)/2,g.button.w,g.button.h,g.label.w,g.outer.y-g.name.y];
    for(const [j,v] of relative(a).entries())assert(Math.abs(v-relative(b)[j])<=tolerance,
     w+"x"+h+": optional source moved/resized the Upcoming row or reminder "+JSON.stringify({a,b}));
    for(const g of [a,b]){
     assert(g.first,w+"x"+h+": Upcoming row is the first row of the panel");
     assert(g.button.w>=43.5&&g.button.h>=43.5,"44px effective reminder target");
     assert(g.button.x>=g.outer.x-tolerance&&g.button.right<=g.outer.right+tolerance,"reminder stays within the panel");
     assert(Math.abs(g.button.y+g.button.h/2-(g.label.y+g.label.bottom)/2)<=2,"Upcoming text and bell are vertically centered");
     assert(g.label.right<=g.button.x+tolerance,"Upcoming text and bell cannot overlap");
     assert(g.outer.bottom<=g.name.y+tolerance,"Upcoming row sits above the card name");
    }
   }
   await page.setViewportSize({width:390,height:844});
   await bell.tap();
   await page.waitForFunction(()=>document.querySelector(".viewer .ec-viewer-remind")?.getAttribute("aria-pressed")==="true");
   assert.equal(await page.evaluate(id=>!!JSON.parse(localStorage.ec5).feed.alerts[id],id),true);
   await bell.tap();
   await page.waitForFunction(()=>document.querySelector(".viewer .ec-viewer-remind")?.getAttribute("aria-pressed")==="false");
   assert.equal(await page.evaluate(id=>!!JSON.parse(localStorage.ec5).feed.alerts[id],id),false);
   console.log(engine+": unreleased Upcoming header row, source-independent geometry, 7 viewports, reminder toggle/retap PASS");
  }finally{await context.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
