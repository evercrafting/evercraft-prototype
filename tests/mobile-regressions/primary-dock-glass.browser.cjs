// Actual guest routes with the shared primary rail. No live calls or user data.
// The enlarged glyph canvas does not change the existing 52px hit height,
// context palette, blur budget, selected motion, or Explore anchor.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const deck={id:"dockqa",name:"Dock QA",kind:"built",status:"draft",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:12},pr:{},runs:[],visibility:"private"};
const near=(a,b,label)=>assert(Math.abs(a-b)<1,label+": "+a+" vs "+b);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const [width,height,reducedMotion] of [[320,660,"no-preference"],[390,844,"reduce"],[430,932,"no-preference"]]){
   const ctx=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height},deviceScaleFactor:1,reducedMotion,serviceWorkers:"block"});
   try{
    await useLocalLibrary(ctx,"Dock QA",{decks:{dockqa:deck}});
    await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
    const page=await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
    const rail=page.locator("#capnav.tabs > #capin");
    const indicator=rail.locator(".ec-dock-indicator[data-ready='1']");
    await indicator.waitFor({state:"attached"});
    const settle=async()=>{await page.waitForFunction(()=>{const rail=document.querySelector("#capin"),a=rail?.querySelector(":scope > :is(a,button).on"),p=rail?.querySelector(".ec-dock-indicator[data-ready='1']");if(!a||!p)return false;const r=a.getBoundingClientRect(),s=p.getBoundingClientRect();return Math.abs(r.x-s.x)<.5&&Math.abs(r.width-s.width)<.5&&Math.abs(r.y-s.y)<.5;});};
    const geometry=()=>rail.evaluate(el=>{
     const rect=el.getBoundingClientRect(),style=getComputedStyle(el),back=getComputedStyle(el,"::before"),pill=el.querySelector(".ec-dock-indicator");
     const items=[...el.querySelectorAll(":scope > :is(a,button)")].map(a=>{
      const b=a.getBoundingClientRect(),glyph=a.querySelector(".ec-icon"),g=glyph.getBoundingClientRect(),s=getComputedStyle(glyph);
      return {text:a.textContent.trim(),w:b.width,h:b.height,center:b.x+b.width/2,gx:g.x+g.width/2,gw:g.width,gh:g.height,
       ink:s.color,radius:getComputedStyle(a).borderTopLeftRadius,hit:a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
     });
     return {width:rect.width,height:rect.height,left:rect.left,right:rect.right,outer:style.borderTopLeftRadius,
        pill:getComputedStyle(pill).borderTopLeftRadius,foreground:style.backdropFilter||style.webkitBackdropFilter,
        backdrop:back.backdropFilter||back.webkitBackdropFilter,tint:back.backgroundColor,events:back.pointerEvents,
        overflow:document.documentElement.scrollWidth>innerWidth,items};
    });
    const check=async label=>{
     await settle();
     const g=await geometry();
     assert(g.left>=0&&g.right<=width&&!g.overflow,label+" safe width "+JSON.stringify(g));
     assert(g.width>Math.min(320,width-44)&&g.width<=344.01,label+" widened capsule");
     assert.equal(g.height,64,label+" unchanged dock height");
     assert.equal(g.outer,"32px");assert.equal(g.pill,"24px");
     assert.equal(g.foreground,"none");assert.match(g.backdrop,/blur\([34]px\)/);assert.equal(g.events,"none");
     assert.equal(g.tint,"rgba(16, 18, 20, 0.74)");
     assert.deepEqual(g.items.map(i=>i.text),["Home","Decks","Explore","Forge","Cards"]);
     for(const i of g.items){assert(i.hit&&i.w>=44&&i.h===52,label+" hit "+JSON.stringify(i));near(i.gx,i.center,i.text);assert.equal(i.gw,28);assert.equal(i.gh,28);assert.equal(i.radius,"24px");}
     assert.equal(g.items.filter(i=>i.ink==="rgb(248, 244, 235)").length,1);
     return g;
    };
    await check("Home");
    if(process.env.EC_DOCK_SHOTS)await page.screenshot({path:process.env.EC_DOCK_SHOTS+"/"+engine+"-"+width+".png",animations:"disabled"});
    const explore=rail.getByRole("button",{name:"Explore"});
    for(let i=0;i<2;i++){
     const opener=await explore.boundingBox(),glyph=await explore.locator(".explore-glyph").boundingBox();
     await explore.tap();
     const dialog=page.getByRole("dialog",{name:"Explore",exact:true}),close=dialog.getByRole("button",{name:"Close Explore"});
     await close.waitFor();
     const b=await close.boundingBox(),cg=await close.locator(".explore-glyph").boundingBox();
     near(b.x+b.width/2,opener.x+opener.width/2,"Explore close center");near(b.y+b.height/2,opener.y+opener.height/2,"Explore close center y");
     near(cg.y+cg.height/2,glyph.y+glyph.height/2,"no glyph vertical jump");
     assert.equal(cg.width,28);assert.equal(cg.height,28);
     await close.tap();await dialog.waitFor({state:"detached"});
     await check("Explore return");
    }
    for(const dest of ["Cards","Forge","Decks","Home","Decks"]){await rail.getByRole("link",{name:dest,exact:true}).tap();await rail.getByRole("link",{name:dest,exact:true}).waitFor();await page.waitForFunction(n=>document.querySelector("#capin [aria-current=page]")?.textContent.trim()===n,dest);await check(dest);}
    await page.locator('a[href="#/deck/dockqa"]').first().tap();
    const contextRail=page.locator("#capnav:not(.tabs) > #capin");
    await contextRail.locator(".ec-dock-indicator[data-ready='1']").waitFor({state:"attached"});
    await settle();
    const contextual=await contextRail.evaluate(el=>{
      const s=getComputedStyle(el),p=getComputedStyle(el.querySelector(".ec-dock-indicator")),back=getComputedStyle(el,"::before");
      return {outer:s.borderTopLeftRadius,pill:p.borderTopLeftRadius,tint:back.backgroundColor,
       contextualIcons:[...el.querySelectorAll("a:not(.home) svg")].map(e=>e.getBoundingClientRect().width),
       labels:[...el.querySelectorAll("a:not(.home)")].map(e=>e.textContent.trim()),thumb:el.querySelector("a.home").getAttribute("href")};
    });
    assert.deepEqual(contextual,{outer:"22px",pill:"17px",tint:"rgba(16, 18, 20, 0.78)",contextualIcons:[21,21,21,21],labels:["Overview","Decklist","Analysis","Synergy"],thumb:"#/decks"});
    await contextRail.getByRole("link",{name:"Decklist",exact:true}).tap();await settle();
    assert.equal(await contextRail.locator("a[aria-current=page]").textContent(),"Decklist");
    await contextRail.getByRole("link",{name:"Back to Decks",exact:true}).tap();await rail.waitFor();await check("Decks return");
    console.log(engine,width,reducedMotion,"primary dock, repeated Explore, five routes and contextual deck geometry PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
