// Back navigation must look smaller without shrinking its real touch area.
// Actual retail routes plus an isolated compatibility exercise of the
// artwork-overlay and versioned Social CSS; signed-in Social is separate QA.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const saved=require("../fixtures/mme221-library-state.json");
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(["chromium","webkit"].includes(engine));
const backSelector="#app .bar-row>a[data-ec-context-back]";
const near=(a,b,message)=>assert(Math.abs(a-b)<=1.5,message+" "+a+" vs "+b);

async function measure(back,overlay=false){
 await back.waitFor();
 const m=await back.evaluate(el=>{
  const rect=n=>n.getBoundingClientRect().toJSON(),r=rect(el),svg=el.querySelector(":scope>svg"),g=svg&&rect(svg),
    s=getComputedStyle(el),p=getComputedStyle(el,"::before");
  const hits=[[r.left+3,r.top+3],[r.right-3,r.top+3],[r.left+3,r.bottom-3],[r.right-3,r.bottom-3],[r.x+r.width/2,r.y+r.height/2]]
    .map(([x,y])=>el.contains(document.elementFromPoint(x,y)));
  const row=el.closest(".bar-row,.ad-top,.social-header-inner"),title=row?.querySelector(".bar-title,.ad-t,.social-heading");
  return {r,g,hits,bg:s.backgroundColor,shadow:s.boxShadow,outline:s.outlineStyle,
    border:s.borderTopWidth,radius:s.borderRadius,contrast:p.backgroundColor,pointer:p.pointerEvents,content:p.content,
    inset:[p.top,p.right,p.bottom,p.left],position:p.position,ink:s.color,
    title:title&&rect(title),overflow:document.documentElement.scrollWidth>innerWidth};
 });
 assert(m.r.width>=44&&m.r.height>=44,"minimum target");
 near(m.r.width,44,"compact fixed width");near(m.r.height,44,"compact fixed height");
 near(m.g.width,18,"shared chevron width");near(m.g.height,18,"shared chevron height");
 near(m.g.x+m.g.width/2,m.r.x+m.r.width/2,"horizontal center");
 near(m.g.y+m.g.height/2,m.r.y+m.r.height/2,"vertical center");
 assert(m.hits.every(Boolean),"whole 44px target is hit-testable, not merely the glyph: "+JSON.stringify({r:m.r,hits:m.hits,radius:m.radius}));
 assert.equal(m.radius,"0px","invisible target must not clip corners");
 assert.equal(m.bg,"rgba(0, 0, 0, 0)","no intrusive painted 44px disk");
 assert.equal(m.shadow,"none");assert.equal(m.border,"0px");
 assert(!m.overflow,"no horizontal overflow");
 if(m.title){assert(m.title.left>=m.r.right-1,"title does not overlap Back");}
 if(overlay){
  assert.equal(m.position,"absolute");assert.equal(m.pointer,"none");
  assert.deepEqual(m.inset,["7px","7px","7px","7px"]);
  assert.notEqual(m.contrast,"rgba(0, 0, 0, 0)","contrast only inside 30px halo");
 }else assert(m.content==="none"||m.content==="normal","no disk on dark chrome");
 return m;
}
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const mobile=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  const desktop=await browser.newContext({viewport:{width:1280,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  for(const ctx of [mobile,desktop]){
   // QA-only copies of the fixture add enough rows to exercise a genuine
   // retained scroll position; no external accounts or writes.
   const decks=structuredClone(saved.decks);
   for(let i=0;i<10;i++){const id="back-fixture-"+i;decks[id]={...structuredClone(decks.gisa),id,name:"Back QA deck "+i,opened:saved.decks.gisa.opened+1000+i,edited:saved.decks.gisa.edited+1000+i,created:saved.decks.gisa.created+1000+i};}
   await useLocalLibrary(ctx,"Back QA",{...saved,decks});
   await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
   await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
  }
  const errors=[];
  const real=async(ctx,sizes)=>{
   const page=await ctx.newPage();page.setDefaultTimeout(20000);page.on("pageerror",e=>errors.push(e.message));
   // Locator.tap/click may silently scroll a fully visible tile again before
   // delivering input. Sample the real geometry and use raw device input
   // instead; this keeps the original exact scroll and edge-hit assertions.
   const tap=async(locator,position)=>{
    const box=await locator.boundingBox();assert(box,"visible input target");
    // In landscape a tall deck tile can intersect the fixed dock or header.
    // Select a genuinely visible point within the link; never synthesize a
    // DOM click or silently move the scroll position. Explicit Back edge
    // coordinates are unchanged and must still hit exactly as requested.
    const point=await locator.evaluate((el,{box,position})=>{
     const hit=(x,y)=>el.contains(document.elementFromPoint(x,y));
     const center={x:box.x+box.width/2,y:box.y+box.height/2};
     if(position){const p={x:box.x+position.x,y:box.y+position.y};return hit(p.x,p.y)?p:null;}
     if(hit(center.x,center.y))return center;
     const left=Math.max(1,box.x+4),right=Math.min(innerWidth-1,box.x+box.width-4);
     const top=Math.max(1,box.y+4),bottom=Math.min(innerHeight-1,box.y+box.height-4);
     const points=[];
     for(let y=top;y<=bottom;y+=8)for(let x=left;x<=right;x+=8)if(hit(x,y))points.push({x,y});
     points.sort((a,b)=>Math.hypot(a.x-center.x,a.y-center.y)-Math.hypot(b.x-center.x,b.y-center.y));
     return points[0]??null;
    },{box,position});
    assert(point,"real input point must hit intended target: "+JSON.stringify({box,position,viewport:page.viewportSize()}));
    if(ctx===mobile)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);
   };
   const back=page.locator(backSelector);
   const library=page.locator("main.decks-screen");
   for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    if(new URL(page.url()).hash!=="#/decks")await page.goto(server.base+"#/decks",{waitUntil:"domcontentloaded"});
    await library.waitFor();
    const link=library.locator('a[href="#/list/gisa"]').first();
    // A retained library entry must be reached through its real link.
    // Center the target once and let its actual position settle before
    // measuring. Neither raw tap nor mouse click runs locator auto-scroll.
    // Desktop native focus can scroll a tapped anchor into view between
    // pointerdown and click. Establish the focus before measuring; the
    // click capture records the actual departure with the same 2px contract.
    if(ctx===desktop)await link.evaluate(el=>el.focus({preventScroll:true}));
    await link.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
    // After a viewport change, the previous Back restoration or a late library
    // render can move the deck after the first two frames. Establish the
    // departure position only once the target remains stably in view.
    // Input and the 2px departure/restoration contracts below are unchanged.
    await page.evaluate(async()=>{
     const start=performance.now();
     let previous="",stable=0,frames=0;
     while(performance.now()-start<10000){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      frames++;
      const lib=document.querySelector("main.decks-screen"),el=lib?.querySelector('a[href="#/list/gisa"]');
      if(el){
       const r=el.getBoundingClientRect(),center=r.top+r.height/2;
       if(center<0||center>innerHeight){
        el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
        stable=0;previous="";continue;
       }
       const now=[el.isConnected,lib.scrollTop,lib.scrollHeight,Math.round(r.top*10),Math.round(r.height)].join(":");
       stable=now===previous?stable+1:0;previous=now;
       if(stable>=12&&frames>=12)return;
      }else{stable=0;previous="";}
     }
     throw Error("Library deck did not settle into view before departure");
    });
    const before=await library.evaluate(e=>e.scrollTop);
    if(ctx===desktop)await page.evaluate(()=>{
     // Diagnostics only: sample the real route/main/offset and delegate
     // the native setter unchanged. No test-side scroll correction.
     const trace=[],ids=new WeakMap();let seq=0,last="";
     const record=(event,requested)=>{
      const main=document.querySelector("#app > main.screen");
      if(main&&!ids.has(main))ids.set(main,++seq);
      const row={event,hash:location.hash,main:main&&ids.get(main),top:main?.scrollTop,max:main?main.scrollHeight-main.clientHeight:null,overlay:!!document.querySelector(".sheet,.viewer,.adder,.drawer,dialog[open]"),requested};
      const key=JSON.stringify({...row,event:""});
      if(key!==last||requested!==undefined){trace.push(row);last=key;if(trace.length>100)trace.shift();}
     };
     const desc=Object.getOwnPropertyDescriptor(Element.prototype,"scrollTop");
     if(desc?.set&&desc.configurable)Object.defineProperty(Element.prototype,"scrollTop",{...desc,set(value){desc.set.call(this,value);if(this.matches?.("#app > main.screen"))record("set scrollTop",value);}});
     for(const event of ["hashchange","popstate","click"])window.addEventListener(event,()=>record(event),true);
     document.addEventListener("scroll",()=>record("scroll"),true);
     const mo=new MutationObserver(()=>record("main mutation"));mo.observe(document.querySelector("#app"),{childList:true});
     const timer=setInterval(()=>record("sample"),80);
     window.__backQaTrace=trace;
     window.__backQaTraceStop=()=>{clearInterval(timer);mo.disconnect();if(desc?.set&&desc.configurable)Object.defineProperty(Element.prototype,"scrollTop",desc);};
     record("departure");
    });
    await link.evaluate(el=>{
     window.__backQaDeparture=null;
     window.addEventListener("click",event=>{
      if(el.contains(event.target))window.__backQaDeparture=document.querySelector("main.decks-screen")?.scrollTop;
     },{capture:true,once:true});
    });
    await tap(link);
    await page.locator("#listmain").waitFor();
    const scroll=await page.evaluate(()=>window.__backQaDeparture);
    assert(Number.isFinite(scroll),"real deck-link click must capture departure before navigation");
    assert(Math.abs(before-scroll)<=2,engine+" Library Back "+width+"x"+height+" input moved pre-settled scroll "+before+" -> "+scroll);
    console.log(engine,"Library Back",width,height,"departing",scroll);
    await measure(back);
    assert.equal(await back.getAttribute("href"),"#/decks");
    const box=await back.boundingBox();
    await tap(back,{x:3,y:box.height/2}); // outside the glyph
    await library.waitFor();
    assert.equal(new URL(page.url()).hash,"#/decks");
    try{await page.waitForFunction(y=>Math.abs(document.querySelector("main.decks-screen").scrollTop-y)<=2,scroll);}
    catch(error){const actual=await library.evaluate(e=>({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));const trace=ctx===desktop?await page.evaluate(()=>window.__backQaTrace):null;throw Error(engine+" Library Back "+width+"x"+height+" expected "+scroll+" actual "+JSON.stringify(actual)+" trace "+JSON.stringify(trace),{cause:error});}
    finally{if(ctx===desktop)await page.evaluate(()=>window.__backQaTraceStop?.());}
   }
   if(ctx===mobile){
    await page.setViewportSize({width:390,height:844});
    const directRoutes=[
     ["#/settings/privacy","#/settings"],["#/profile/edit","#/profile"],
     ["#/scan","#/utilities"],["#/ask","#/utilities"],
     ["#/tools/scan","#/utilities"],["#/tools/ask","#/utilities"],
     ["#/help","#/home"],["#/cards/commanders","#/cards"]
    ];
    for(const [route,href] of directRoutes){
     await page.goto(server.base+route,{waitUntil:"domcontentloaded"});
     // Fragment goto can resolve before WebKit finishes mounting the route.
     // A generic Back selector could match the previous route's header.
     // Require the actual ordinary destination before input, not merely any Back.
     const routeBack=page.locator(backSelector+'[href="'+href+'"]');
     try{await measure(routeBack);}catch(error){const observed=await page.evaluate(()=>({hash:location.hash,heading:document.querySelector("#app h1,#app h2")?.textContent,backs:[...document.querySelectorAll("#app .bar-row>a[data-ec-context-back]")].map(a=>({href:a.getAttribute("href"),text:a.getAttribute("aria-label")}))}));throw Error(engine+" direct route "+route+" expected Back "+href+" actual "+JSON.stringify(observed),{cause:error});}
     assert.equal(await routeBack.getAttribute("href"),href);
     console.log(engine,"direct Back",route,"expected",href);
     if(route==="#/settings/privacy"){
      await routeBack.focus();await page.keyboard.press("Tab");await page.keyboard.press("Shift+Tab");
      assert(await routeBack.evaluate(e=>e===document.activeElement&&getComputedStyle(e).outlineStyle==="solid"),"keyboard focus remains visible");
     }
     await tap(routeBack,{x:3,y:22});
     try{await page.waitForFunction(hash=>location.hash===hash,href);}
     catch(error){throw Error(engine+" Back from "+route+" expected "+href+" actual "+new URL(page.url()).hash,{cause:error});}
    }
    await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
    await page.locator("#listmain").waitFor();
    const entry=page.locator('[data-a="adder"]').first();
    // The existing adder entry may be a compatibility button owned by the
    // decklist's quick-add row. Trigger its original callback, then exercise
    // the actual visible Back target in the real sheet.
    if(await entry.count()){
     await entry.evaluate(el=>el.click());const dialog=page.locator(".adder");
     await dialog.waitFor();const addBack=dialog.locator(".ad-back");
     await measure(addBack);await tap(addBack,{x:3,y:22});
     await dialog.waitFor({state:"detached"});await page.locator("#listmain").waitFor();
    }
   }
   await page.close();
  };
  await real(mobile,[[320,844],[375,844],[390,844],[430,844],[844,390]]);
  await real(desktop,[[1280,844]]);
  // The legacy hero overlay and mounted Social variants share actual CSS
  // hooks. This is a compatibility fixture, not authenticated device QA.
  const fixture=await desktop.newPage();
  await fixture.setViewportSize({width:390,height:844});
  const chevron='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
  await fixture.setContent('<link rel="stylesheet" href="'+server.base+'styles.css"><body class="chrome"><div id="app"><header class="bar over"><div class="bar-row"><a class="ib ec-floating-control" data-ec-context-back href="#/decks" aria-label="Decks">'+chevron+'</a></div></header><main class="screen deck-overview" style="background:white"></main></div></body>');
  const hero=fixture.locator(backSelector);
  await measure(hero,true);
  assert.equal(await hero.evaluate(e=>getComputedStyle(e.closest("header")).backgroundColor),"rgba(0, 0, 0, 0)","no separate opaque Overview header slab");
  await fixture.locator("main").evaluate(e=>e.style.background="black");
  const geometry=await measure(hero,true);
  await fixture.mouse.move(geometry.r.left+3,geometry.r.top+22);await fixture.mouse.down();
  const pressed=await measure(hero,true);
  near(pressed.r.x,geometry.r.x,"stationary pressed target");near(pressed.r.width,geometry.r.width,"stationary pressed width");
  await fixture.mouse.up();
  await fixture.setContent('<link rel="stylesheet" href="'+server.base+'styles.css"><body><div class="adder"><header class="ad-chrome"><div class="ad-top"><button class="ib ad-back ec-floating-control" type="button" data-a="closeadder" aria-label="Back to decklist">'+chevron+'</button><div class="ad-t">Add cards</div></div></header></div></body>');
  await measure(fixture.locator(".ad-back"));
  await fixture.setContent('<link rel="stylesheet" href="'+server.base+'styles.css"><link rel="stylesheet" href="'+server.base+'installed-social/installed-ui/friends.css"><link rel="stylesheet" href="'+server.base+'installed-social/installed-ui/conversation.css"><body><dialog open class="evercraft-social-screen" id="staging-friends"><div class="social-shell"><header class="social-header"><div class="social-header-inner"><button class="social-exit btn" data-social-exit aria-label="Back to Evercraft">'+chevron+'</button><div class="social-heading"><h2>Social</h2></div></div></header></div></dialog></body>');
  await measure(fixture.locator("[data-social-exit]"));
  await fixture.close();await mobile.close();await desktop.close();
  assert.deepEqual(errors,[],"no page errors");
  console.log(engine+" Back: actual library/deck routes, compact headers, intact hit targets, retained scroll and overlay/Social compatibility");
 }finally{await browser?.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
