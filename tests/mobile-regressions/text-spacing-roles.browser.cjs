// Text size and spacing review (#1119 / #558): rendered role sizes on key screens.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));

const sizeOf=async(page,selector)=>page.evaluate(selector=>{
 const els=[...document.querySelectorAll(selector)].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=="hidden"});
 return els.map(e=>({t:e.textContent.trim().replace(/\s+/g," ").slice(0,40),f:getComputedStyle(e).fontSize,h:Math.round(e.getBoundingClientRect().height)}));
},selector);

function expectSize(rows,want,label){
 assert.ok(rows.length>0,label+" was not rendered");
 for(const row of rows) assert.equal(row.f,want,label+" "+JSON.stringify(row.t)+" is "+row.f+", expected "+want);
}

(async()=>{
 const root=path.resolve(__dirname,"../..");
 const host=await serveHomeScreen(()=>root);
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM||"/usr/bin/google-chrome",args:["--no-sandbox"]}));
  const profiles=[
   {name:"320",width:320,height:700},
   {name:"390",width:390,height:844},
   {name:"desktop",width:1280,height:900,desktop:true}
  ];
  const runProfile=async profile=>{

   const context=await browser.newContext({...(profile.desktop?{viewport:{width:profile.width,height:profile.height}}:{...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:profile.width,height:profile.height}}),serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(context,"Sizing QA",fixture);
   const page=await context.newPage();
   page.setDefaultTimeout(15000);
   const go=async route=>{
    await page.goto(host.base+route,{waitUntil:"domcontentloaded"});
    await page.waitForTimeout(1600);
    await page.evaluate(()=>document.fonts.ready);
   };
   const where=engine+" "+profile.name;

   await go("#/tools");
   expectSize(await sizeOf(page,".forge-analysis-decks .recent-deck-name>b"),"17px",where+" Forge deck title");
   expectSize(await sizeOf(page,".forge-analysis-decks .recent-deck-name .dt-commander-name"),"15px",where+" Forge commander");
   const credits=await sizeOf(page,".forge-analysis-decks .recent-deck-name :is(.commander-rights-credit,.commander-cover-status)");
   if(credits.length) expectSize(credits,"13px",where+" Forge art credit");

   const forgeRows=await page.locator(".forge-analysis-decks .row-deck.recent-deck").evaluateAll(rows=>rows.map(e=>{
    const s=getComputedStyle(e);
    return {borders:[s.borderTopColor,s.borderRightColor,s.borderBottomColor,s.borderLeftColor],background:s.backgroundColor,image:s.backgroundImage,shadow:s.boxShadow};
   }));
   assert.ok(forgeRows.length>0,where+" Forge deck rows were not rendered");
   for(const row of forgeRows){
    assert.deepEqual(row.borders,Array(4).fill("rgba(255, 255, 255, 0.06)"),where+" Forge deck row border "+JSON.stringify(row));
    assert.notEqual(row.background,"rgba(0, 0, 0, 0)",where+" Forge deck row has no filled surface");
    assert.equal(row.shadow,"none",where+" Forge deck row has an extra shadow or outline");
   }
   const forgeFirst=page.locator(".forge-analysis-decks .row-deck.recent-deck").first();
   await forgeFirst.focus();
   await page.keyboard.press("Tab");
   await page.keyboard.press("Shift+Tab");
   const focus=await forgeFirst.evaluate(e=>({visible:e.matches(":focus-visible"),outline:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth)}));
   assert.ok(focus.visible&&focus.outline!=="none"&&focus.width>0,where+" Forge keyboard focus is not visible "+JSON.stringify(focus));

   await go("#/cards");
   expectSize(await sizeOf(page,"[role=tablist]:has(>#directory-tab-released)>button"),"15px",where+" Card Directory tab");
   expectSize(await sizeOf(page,".directory-archive .directory-results.directory-grid .directory-card-name"),"15px",where+" Card Directory grid name");

   const alignment=await page.evaluate(()=>[...document.querySelectorAll(".directory-archive .directory-results.directory-grid .directory-card")].filter(c=>c.getBoundingClientRect().width>0).map(c=>{
    const left=selector=>{
     const el=c.querySelector(":scope>"+selector);
     if(!el)return null;
     const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
     const rects=[];
     while(walk.nextNode()){
      const n=walk.currentNode;
      if(!n.textContent.trim())continue;
      const range=document.createRange();range.selectNodeContents(n);
      for(const r of range.getClientRects())if(r.width>0&&r.height>0)rects.push(r.left);
     }
     return rects.length?Math.min(...rects):null;
    };
    return {name:left(".directory-card-name"),printing:left(".directory-print-id"),price:left(".directory-price"),text:c.querySelector(".directory-card-name")?.textContent.trim()};
   }));
   assert.ok(alignment.length>0,where+" Card Directory captions were not rendered");
   for(const row of alignment){
    assert.ok([row.name,row.printing].every(Number.isFinite),where+" Card Directory caption missing "+JSON.stringify(row));
    assert.ok(Math.abs(row.name-row.printing)<=1&&(row.price===null||Math.abs(row.name-row.price)<=1),where+" Card Directory captions are not left-aligned "+JSON.stringify(row));
   }
   expectSize(await sizeOf(page,".directory-archive .directory-results.directory-grid .directory-print-id"),"13px",where+" Card Directory printing");
   const dirPrices=await sizeOf(page,".directory-results.directory-grid .directory-price");
   if(dirPrices.length)expectSize(dirPrices,"13px",where+" Card Directory price");
   else{
    const priceSizes=await page.evaluate(()=>[...document.querySelectorAll(".directory-archive .directory-results.directory-grid .directory-price")].map(e=>getComputedStyle(e).fontSize));
    assert.ok(priceSizes.length>0&&priceSizes.every(f=>f==="13px"),where+" Card Directory price fontSize "+JSON.stringify(priceSizes));
   }

   await go("#/new");
   expectSize(await sizeOf(page,"[role=tablist].seg.magic-tabs>a"),"15px",where+" New Releases tab");
   const tabLines=await page.evaluate(()=>[...document.querySelectorAll("[role=tablist].seg.magic-tabs>a, [role=tablist].directory-tabs.directory-category-rail>button")].filter(e=>e.getBoundingClientRect().width).map(e=>{
    const range=document.createRange();range.selectNodeContents(e);
    const tops=new Set([...range.getClientRects()].filter(r=>r.width>1&&r.height>1).map(r=>Math.round(r.top)));
    return {t:e.textContent.trim(),lines:tops.size,clip:e.scrollWidth>e.clientWidth+1};
   }));
   for(const tab of tabLines){
    assert.ok(tab.lines<=1,where+" tab "+JSON.stringify(tab.t)+" wraps onto "+tab.lines+" lines");
    assert.equal(tab.clip,false,where+" tab "+JSON.stringify(tab.t)+" is clipped");
   }

   await page.locator("#magic-tab-revealed").click();
   await page.waitForTimeout(1400);
   expectSize(await sizeOf(page,".magic-screen .magic-preview-results .directory-card-name"),"15px",where+" New Releases grid name");
   if(profile.width<=649){
    const hidden=await page.evaluate(()=>{
     const els=[...document.querySelectorAll(".magic-screen .magic-preview-results .directory-card-name")];
     return els.filter(e=>{const b=e.querySelector("b")||e;return b.scrollHeight>b.clientHeight+1}).map(e=>e.textContent.trim());
    });
    const xeketh=hidden.filter(t=>/Xeketh, Revenist Faithful/.test(t));
    assert.equal(xeketh.length,0,where+" New Releases hides part of Xeketh, Revenist Faithful");
   }

   await go("#/cards/commanders");
   await page.locator('button[aria-label*="ilter"]').first().click();
   await page.waitForTimeout(800);
   expectSize(await sizeOf(page,".public-commander-filter .commander-mana-heading button"),"15px",where+" Commander Discovery filter Reset");
   const modes=await sizeOf(page,".public-commander-filter .commander-mana-mode button");
   if(modes.length) expectSize(modes,"15px",where+" Commander Discovery match mode");

   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   assert.ok(overflow<=1,where+" horizontal overflow "+overflow);
   await context.close();
   console.log("ok",where);
  };
  if(engine==="chromium"){
   const results=await Promise.allSettled(profiles.map(runProfile));
   for(const result of results)if(result.status==="rejected")throw result.reason;
  }else{
   for(const profile of profiles)await runProfile(profile);
  }
 }finally{
  if(browser)await browser.close();
  await host.close();
 }
})().catch(err=>{console.error(err);process.exit(1)});
