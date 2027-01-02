const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const layoutTargets=require("../support/responsive-layout-targets.cjs").loadTargets();
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";

// Additive style-parity coverage. The existing protected Home responsive
// journey independently checks title geometry, full attribution, long co-artist
// wrapping, artwork bounds, time badge separation, and navigation.
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));}
 catch(error){await host.close();throw error;}
 try{
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  await useLocalLibrary(context,"Home artist caption style fixture");
  await context.addInitScript(()=>{
   const original=window.fetch.bind(window);
   window.fetch=(input,options)=>{
    const url=new URL(input instanceof Request?input.url:String(input),location.href);
    if(/^https?:$/.test(url.protocol)&&url.origin!==location.origin)return Promise.resolve(new Response("{}",{status:503,headers:{"content-type":"application/json"}}));
    return original(input,options);
   };
  });
  await context.route(url=>url.origin!==new URL(host.base).origin,r=>{
   if(r.request().resourceType()==="image"&&r.request().url().includes("cards.scryfall.io/"))return r.fulfill({status:200,contentType:"image/webp",path:path.join(process.cwd(),"img/ghoulcaller-gisa-art.webp")});
   return r.fulfill({status:503,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:"{}"});
  });
  const page=await context.newPage();page.setDefaultTimeout(18000);
  const errors=[];page.on("pageerror",error=>errors.push(error.message));
  await page.goto(host.base+"#/list/gisa");
  await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
  await page.evaluate(()=>{
   const state=JSON.parse(localStorage.ec5),template=state.decks.gisa;
   for(let i=0;i<5;i++){
    const id="home-caption-"+i;
    state.decks[id]={...template,id,kind:"personal",name:"Artist fixture "+i,opened:Date.now()+i,created:i+1,runs:[]};
   }
   state.pins=["home-caption-4"];localStorage.ec5=JSON.stringify(state);
  });
  await page.goto(host.base+"?home-caption-style#/home");
  const screen=page.locator("main.home-page");
  await screen.locator("#dt-home-caption-4 .dt-cr .commander-rights-credit").waitFor();
  await screen.locator("#recent-home-caption-3 [data-home-recent-credit] .commander-rights-credit").waitFor();
  await page.evaluate(()=>document.fonts.ready);
  for(const width of [320,390,430]){
   await page.setViewportSize({width,height:844});
   const result=await screen.evaluate(async root=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const describe=e=>{
     const c=getComputedStyle(e);
     return {font:c.fontSize,color:c.color,weight:c.fontWeight,background:c.backgroundColor,padding:c.padding,radius:c.borderRadius,shadow:c.textShadow,text:e.textContent};
    };
    const hero=root.querySelector("#dt-home-caption-4 .dt-cr .commander-rights-credit");
    const recent=[...root.querySelectorAll('.recent-deck[id^="recent-home-caption-"] [data-home-recent-credit] .commander-rights-credit')].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0);
    return {hero:hero?describe(hero):null,recent:recent.map(describe)};
   });
   assert(result.hero&&result.recent.length===4,"all four actual fixture credits and the featured artist credit must be visible: "+JSON.stringify(result));
   for(const credit of result.recent){
    assert.equal(credit.font,layoutTargets.homeRecentCreditFontPx+"px");
    assert.equal(credit.weight,"400");
    assert.equal(credit.background,"rgba(0, 0, 0, 0)");
    assert.equal(credit.padding,"0px");
    assert.equal(credit.radius,"0px");
    const offsets=credit.shadow.split(/,(?![^(]*\))/).map(s=>(s.match(/-?\d*\.?\d+px/g)||[]).map(parseFloat));
    assert.equal(offsets.length,4,"four crisp outline edges, no diffuse shadow");
    assert.deepEqual(offsets.map(x=>x.join(',')).sort(),[[-.75,0,0],[.75,0,0],[0,-.75,0],[0,.75,0]].map(x=>x.join(',')).sort());
    assert.deepEqual({font:credit.font,color:credit.color,weight:credit.weight},{font:result.hero.font,color:result.hero.color,weight:result.hero.weight});
    assert.match(credit.text,/^Art by /);
   }
   // Exercise the very light and dark artwork backgrounds from the owner's
   // report using the actual production caption selectors, with a full long
   // co-artist label. This is a temporary visual probe, never stored deck data.
   const probe=await screen.evaluate(root=>{
    const cover=document.createElement("div");
    cover.className="recent-deck-cover";
    cover.style.cssText="position:fixed;left:10px;top:100px;width:"+Math.floor((innerWidth-40)/2)+"px;height:115px;z-index:5000";
    const art=document.createElement("span");art.className="recent-deck-art";art.style.cssText="position:absolute;inset:0;height:100%;aspect-ratio:auto";
    const caption=document.createElement("span");caption.setAttribute("data-home-recent-credit","");
    const text=document.createElement("span");text.className="commander-rights-credit";text.textContent="Art by Alexander Konstantinov & Genevieve de la Fontaine";caption.append(text);cover.append(art,caption);root.append(cover);
    try{return ["#fff","#101010"].map(background=>{
     art.style.background=background;const c=getComputedStyle(text),f=cover.getBoundingClientRect(),r=text.getBoundingClientRect();
     return {background,font:c.fontSize,weight:c.fontWeight,color:c.color,fill:c.backgroundColor,shadow:c.textShadow,overflow:c.overflowWrap,within:r.left>=f.left&&r.right<=f.right&&r.top>=f.top&&r.bottom<=f.bottom,text:text.textContent};
    });}finally{cover.remove();}
   });
   for(const item of probe){
    assert(item.within,"full long co-artist text must remain inside bright and dark cover");
    assert.equal(item.text,"Art by Alexander Konstantinov & Genevieve de la Fontaine");
    assert.equal(item.font,result.hero.font);assert.equal(item.color,result.hero.color);assert.equal(item.weight,result.hero.weight);
    assert.equal(item.fill,"rgba(0, 0, 0, 0)");assert.equal(item.overflow,"anywhere");
    assert.equal(item.shadow,result.recent[0].shadow,"same crisp outline on all artwork brightness");
   }
   console.log(engine,width,"PASS Recent Decks use the featured artist caption without capsules, crisp outline and long names on light/dark art");
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
