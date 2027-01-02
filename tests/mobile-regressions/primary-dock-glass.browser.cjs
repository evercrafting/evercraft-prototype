// Actual guest routes with both shared navigation rails. No live calls or user data.
// The same glyph canvas, width and radii apply to every navigation destination;
// preserve 52px hit height, route-specific palette, blur, motion and Explore anchor.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const target=require("../support/visual-targets.cjs").loadDockTargets();
const px=value=>value+"px";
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
        maxWidth:style.getPropertyValue("--ec-dock-max-width").trim(),
        pill:getComputedStyle(pill).borderTopLeftRadius,foreground:style.backdropFilter||style.webkitBackdropFilter,
        backdrop:back.backdropFilter||back.webkitBackdropFilter,tint:back.backgroundColor,events:back.pointerEvents,
        overflow:document.documentElement.scrollWidth>innerWidth,items};
    });
    const check=async label=>{
     await settle();
     const g=await geometry();
     assert(g.left>=0&&g.right<=width&&!g.overflow,label+" safe width "+JSON.stringify(g));
     assert.equal(g.maxWidth,px(target.maxWidthPx),label+" exact shared width target");
     assert(g.width>Math.min(320,width-44)&&g.width<=target.maxWidthPx+.01,label+" widened capsule");
     assert.equal(g.height,64,label+" unchanged dock height");
     assert.equal(g.outer,px(target.outerRadiusPx));assert.equal(g.pill,px(target.selectionRadiusPx));
     assert.equal(g.foreground,"none");assert.match(g.backdrop,/blur\([34]px\)/);assert.equal(g.events,"none");
     assert.equal(g.tint,"rgba(16, 18, 20, 0.74)");
     assert.deepEqual(g.items.map(i=>i.text),["Home","Decks","Explore","Forge","Cards"]);
     for(const i of g.items){assert(i.hit&&i.w>=44&&i.h===52,label+" hit "+JSON.stringify(i));near(i.gx,i.center,i.text);assert.equal(i.gw,target.glyphPx);assert.equal(i.gh,target.glyphPx);assert.equal(i.radius,px(target.selectionRadiusPx));}
     assert.equal(g.items.filter(i=>i.ink==="rgb(248, 244, 235)").length,1);
     return g;
    };
    const primaryGeometry=await check("Home");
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
     assert.equal(cg.width,target.glyphPx);assert.equal(cg.height,target.glyphPx);
     await close.tap();await dialog.waitFor({state:"detached"});
     await check("Explore return");
    }
    for(const dest of ["Cards","Forge","Decks","Home","Decks"]){await rail.getByRole("link",{name:dest,exact:true}).tap();await rail.getByRole("link",{name:dest,exact:true}).waitFor();await page.waitForFunction(n=>document.querySelector("#capin [aria-current=page]")?.textContent.trim()===n,dest);await check(dest);}
    await page.locator('a[href="#/list/dockqa"]').first().tap();
    const contextRail=page.locator("#capnav:not(.tabs) > #capin");
    await contextRail.locator(".ec-dock-indicator[data-ready='1']").waitFor({state:"attached"});
    let originalThumb;
    const checkContext=async label=>{
      await settle();
      const contextual=await contextRail.evaluate(el=>{
        const s=getComputedStyle(el),p=getComputedStyle(el.querySelector(".ec-dock-indicator")),back=getComputedStyle(el,"::before"),r=el.getBoundingClientRect();
        const items=[...el.querySelectorAll(":scope > a:not(.home)")].map(a=>{
          const b=a.getBoundingClientRect(),glyph=a.querySelector("svg"),g=glyph.getBoundingClientRect();
          return {text:a.textContent.trim(),width:b.width,height:b.height,center:b.x+b.width/2,gx:g.x+g.width/2,gw:g.width,gh:g.height,
            radius:getComputedStyle(a).borderTopLeftRadius,ink:getComputedStyle(glyph).color,
            locked:a.hasAttribute("data-deck-locked"),locks:a.querySelectorAll(".deck-dock-lock").length,selected:a.getAttribute("aria-current")==="page",hit:a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),fits:a.scrollWidth<=a.clientWidth+1};
        });
        const home=el.querySelector("a.home"),hr=home.getBoundingClientRect(),img=home.querySelector("img"),ir=img.getBoundingClientRect();
        return {outer:s.borderTopLeftRadius,pill:p.borderTopLeftRadius,tint:back.backgroundColor,width:r.width,height:r.height,left:r.left,right:r.right,
          foreground:s.backdropFilter||s.webkitBackdropFilter,backdrop:back.backdropFilter||back.webkitBackdropFilter,events:back.pointerEvents,
          overflow:document.documentElement.scrollWidth>innerWidth,items,
          thumb:{href:home.getAttribute("href"),width:hr.width,height:hr.height,gw:ir.width,gh:ir.height,src:img.getAttribute("src"),
            hit:home.contains(document.elementFromPoint(hr.x+hr.width/2,hr.y+hr.height/2))},
          inactiveInk:getComputedStyle(el).getPropertyValue("--nav-icon").trim(),
          selectedInk:getComputedStyle(el).getPropertyValue("--chrome-accent").trim()};
      });
      assert.equal(contextual.outer,primaryGeometry.outer);assert.equal(contextual.pill,primaryGeometry.pill);
      assert.equal(contextual.tint,"rgba(16, 18, 20, 0.78)","contextual palette retained");
      near(contextual.width,primaryGeometry.width,label+" matching capsule width");
      assert.equal(contextual.height,64);
      assert(contextual.left>=0&&contextual.right<=width&&!contextual.overflow,label+" safe insets");
      assert.equal(contextual.foreground,"none");assert.match(contextual.backdrop,/blur\([34]px\)/);assert.equal(contextual.events,"none");
      assert.deepEqual(contextual.items.map(i=>i.text),["Deck","Analysis","Synergy"]);
      for(const i of contextual.items){
        assert(i.width>=44&&i.height===52&&i.hit&&i.fits,label+" hit/label "+JSON.stringify(i));
        near(i.gx,i.center,i.text);assert.equal(i.gw,target.glyphPx);assert.equal(i.gh,target.glyphPx);assert.equal(i.radius,px(target.selectionRadiusPx));
        const shouldLock=i.text==="Analysis"||i.text==="Synergy";
        assert.equal(i.locked,shouldLock,label+" locked state "+i.text);
        assert.equal(i.locks,shouldLock?1:0,label+" lock badge "+i.text);
        const expected=shouldLock?"rgb(146, 146, 146)":i.selected?contextual.selectedInk:contextual.inactiveInk;
        const expectedRGB=await page.evaluate(color=>{const t=document.createElement("span");t.style.color=color;document.body.append(t);const v=getComputedStyle(t).color;t.remove();return v;},expected);
        assert.equal(i.ink,expectedRGB,label+" existing route color "+i.text);
      }
      assert.deepEqual(contextual.items.filter(i=>i.selected).map(i=>i.text),[label],"one selected destination");
      assert.equal(contextual.thumb.href,"#/decks");assert(contextual.thumb.hit&&contextual.thumb.width>=44&&contextual.thumb.height===52);
      assert.equal(contextual.thumb.gw,target.glyphPx);assert.equal(contextual.thumb.gh,Math.round(target.glyphPx*39/28));
      if(originalThumb===undefined)originalThumb=contextual.thumb.src;
      else assert.equal(contextual.thumb.src,originalThumb,"deck artwork retained");
    };
    await checkContext("Deck");
    for(const label of ["Analysis","Synergy","Deck"]){
      await contextRail.getByRole("link",{name:label,exact:true}).tap();
      await page.waitForFunction(n=>document.querySelector("#capin [aria-current=page]")?.textContent.trim()===n,label);
      await checkContext(label);
    }
    await contextRail.getByRole("link",{name:"Back to Decks",exact:true}).tap();await rail.waitFor();await check("Decks return");
    console.log(engine,width,reducedMotion,"primary dock, repeated Explore, five routes and contextual deck geometry PASS");
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
