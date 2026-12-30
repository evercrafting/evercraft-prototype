const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const root=path.resolve(__dirname,"../..");
const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
const css=fs.readFileSync(path.join(root,"styles.css"),"utf8");
const start=app.indexOf("const sharedTapControl=");
const end=app.indexOf('document.addEventListener("keydown",event=>{\n  if(event.key==="Tab")',start);
const markup=app.match(/function overviewActions\(deck\)\{[\s\S]*?\n\}/)?.[0];
assert(start>=0&&end>start&&markup,"shared controller and actual Overview action markup");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const fixture='<main id="app"><section class="deck-overview">'+
  new Function("o","m",markup+';return overviewActions({id:"qa"});')(encodeURIComponent,{grid:"<svg></svg>",dice:"<svg></svg>"})+
  '<button id="primary" class="btn ec-action--primary">Primary</button>'+
  '<button id="legacy" class="btn pri">Save</button>'+
  '<button id="ordinary" class="btn">Ordinary</button>'+
  '<button class="btn" id="disabled" disabled>Disabled</button></section></main>';
(async()=>{
 const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const origin="http://127.0.0.1:17893";
  const material=el=>{const s=getComputedStyle(el);return {image:s.backgroundImage,fill:s.backgroundColor,color:s.color,border:s.borderTopColor};};
  async function fixturePage(context){
   const page=await context.newPage();
   await page.route("**/*",r=>r.request().url()===origin+"/"?r.fulfill({contentType:"text/html",body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>'+fixture+"</body></html>"}):r.abort());
   await page.goto(origin+"/");
   await page.addStyleTag({content:css});
   await page.addStyleTag({content:"#app{position:relative;display:block;width:100%;max-width:none;margin:0;overflow:visible} #app section{position:relative;padding:16px;display:grid;gap:12px} .overview-actions{display:flex} #primary,#legacy,#ordinary,#disabled{width:180px}"});
   await page.addScriptTag({content:'document.addEventListener("pointerdown",e=>document.documentElement.dataset.ecInputPointer=e.pointerType,{capture:true,passive:true});\n'+app.slice(start,end)});
   return page;
  }
  for(const width of [320,390,430]){
   // A touch-emulated WebKit context does not implement a desktop mouse
   // contact as persistent :active. Test the actual native CSS state using a
   // non-touch pointer at exactly the same narrow layout widths.
   const pointerContext=await browser.newContext({viewport:{width,height:844},isMobile:false,hasTouch:false,reducedMotion:"no-preference",serviceWorkers:"block"});
   try{
    const page=await fixturePage(pointerContext);
    assert(await page.evaluate(()=>matchMedia("(pointer:fine)").matches&&!matchMedia("(pointer:coarse)").matches),"native fine-pointer fixture");
    const edit=page.getByRole("link",{name:"Edit deck",exact:true});
    const play=page.getByRole("link",{name:"Playtest",exact:true});
    for(const [name,action] of [["Edit deck",edit],["Playtest",play],["primary",page.locator("#primary")],["legacy",page.locator("#legacy")],["ordinary",page.locator("#ordinary")]]){
     const rest=await action.evaluate(material);
     if(name==="Edit deck")assert.match(rest.image,/linear-gradient/,"actual silver Overview material");
     const transition=await action.evaluate(el=>getComputedStyle(el).transitionProperty.split(",").map(s=>s.trim()));
     assert(!transition.includes("background")&&!transition.includes("all"),name+" may not transition the entire material");
     await action.scrollIntoViewIfNeeded();
     const box=await action.boundingBox();assert(box&&box.height>=44);
     const point={x:box.x+box.width/2,y:box.y+box.height/2};
     assert(await action.evaluate((el,p)=>el.contains(document.elementFromPoint(p.x,p.y)),point),name+" native pointer target obstructed");
     await page.mouse.move(point.x,point.y);
     await page.mouse.down();
     // Native mouse :active on the mobile-sized control, including the first
     // painted frame and intermediate transition frames, not only the endpoint.
     const held=await action.evaluate(async el=>{
      const frames=[];
      const until=performance.now()+200;
      do{
       const s=getComputedStyle(el);
       frames.push({active:el.matches(":active"),image:s.backgroundImage,fill:s.backgroundColor,color:s.color,border:s.borderTopColor});
       await new Promise(requestAnimationFrame);
      }while(performance.now()<until);
      return frames;
     });
     assert(held.length>=2&&held.every(f=>f.active),name+" native pressed state not exercised");
     for(const {active,...paint} of held)assert.deepEqual(paint,rest,name+" changed paint during contact");
     await page.mouse.move(width-2,830);await page.mouse.up();
     const released=await action.evaluate(async el=>{
      const frames=[];
      const until=performance.now()+200;
      do{
       const s=getComputedStyle(el);
       frames.push({image:s.backgroundImage,fill:s.backgroundColor,color:s.color,border:s.borderTopColor});
       await new Promise(requestAnimationFrame);
      }while(performance.now()<until);
      return frames;
     });
     for(const paint of released)assert.deepEqual(paint,rest,name+" changed paint during return");
    }
   }finally{await pointerContext.close();}
   // Separately use real mobile touch input in each original device profile,
   // preserving the deterministic delegated-motion assertions.
   const profile=devices[engine==="webkit"?"iPhone 13":"Pixel 7"];
   assert.equal(profile.hasTouch,true,"Playwright touchscreen device profile");
   const context=await browser.newContext({...profile,viewport:{width,height:844},reducedMotion:"no-preference",serviceWorkers:"block"});
   try{
    const page=await fixturePage(context);
    const edit=page.getByRole("link",{name:"Edit deck",exact:true});
    // Playwright’s configured mobile touchscreen is authoritative for this
    // digital test; Linux WebKit may report zero hardware touch points.
    // Deterministically sample the real delegated touch effect at maximum
    // compression, then release before navigation snapshots can retain it.
    const touch=await edit.evaluate(el=>{
     const read=()=>{const s=getComputedStyle(el);return [s.backgroundImage,s.backgroundColor,s.color,s.borderTopColor]};
     const base=read(),width=el.getBoundingClientRect().width;
     const send=type=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,isPrimary:true,pointerType:"touch",pointerId:41,button:0,clientX:50,clientY:50}));
     send("pointerdown");
     const effect=el.getAnimations().find(a=>a.id==="evercraft-shared-tap-feedback");
     if(!effect)throw Error("Edit deck missing whole-control touch feedback");
     effect.pause();effect.currentTime=80;
     const pressed=read(),ratio=el.getBoundingClientRect().width/width;
     send("pointerup");
     return {base,pressed,ratio,released:read(),finished:effect.playState==="finished"};
    });
    assert.deepEqual(touch.pressed,touch.base);assert.deepEqual(touch.released,touch.base);
    assert(Math.abs(touch.ratio-.97)<.012&&touch.finished,JSON.stringify(touch));
    // Observe all native contact/activation events on real touchscreen taps,
    // including the event-time material prior to the route callback.
    await edit.evaluate(el=>{
     window.__pressPaint=[];
     for(const type of ["pointerdown","touchstart","pointerup","touchend","click"]){
      el.addEventListener(type,event=>{
       const s=getComputedStyle(el);
       window.__pressPaint.push({type:event.type,pointerType:event.pointerType??null,trusted:event.isTrusted,paint:[s.backgroundImage,s.backgroundColor,s.color,s.borderTopColor]});
      },{capture:true,passive:true});
     }
    });
    for(let i=0;i<3;i++){
     await page.evaluate(()=>{window.__pressPaint=[];});
     await edit.tap();await page.waitForURL("**/#/list/qa");
     const events=await page.evaluate(()=>window.__pressPaint);
     // locator.tap() uses the configured touchscreen, but some WebKit ports
     // expose the activation as a compatibility click instead of a touchstart.
     // Require an actual trusted activation; check every emitted contact frame.
     assert(events.some(e=>e.trusted&&e.type==="click"),"trusted native activation from touchscreen tap required");
     for(const event of events)assert.deepEqual(event.paint,touch.base,"material changed at "+event.type);
     await page.goBack();await page.waitForURL(origin+"/");
     assert.deepEqual(await edit.evaluate(material),{image:touch.base[0],fill:touch.base[1],color:touch.base[2],border:touch.base[3]});
     assert.equal(await edit.evaluate(el=>el.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")),false);
    }
    await page.emulateMedia({reducedMotion:"reduce"});
    await edit.tap();await page.waitForURL("**/#/list/qa");
    assert.equal(await edit.evaluate(el=>el.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")),false);
    assert(await page.locator("#disabled").isDisabled());
    console.log(engine+" "+width+"px: primary material continuity, native press frames, touch compression, route return and reduced motion PASS");
   }finally{await context.close();}
  }
  // Exercise the mounted Pages shell, not just the isolated paint fixture.
  // Existing isolated guest data and offline response pattern; no account or live writes.
  const {serveHomeScreen,useLocalLibrary}=require(path.join(root,"tests/support/local-home-screen.cjs"));
  const host=await serveHomeScreen(()=>root);
  try{
   const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},reducedMotion:"no-preference",serviceWorkers:"block"});
   try{
    const now=Date.now(),cards={"ghoulcaller-gisa":1,"sol-ring":1,swamp:24};
    await useLocalLibrary(context,"Button material fixture",{decks:{gisa:{id:"gisa",name:"Button fixture",kind:"built",cmd:["ghoulcaller-gisa"],cards,pr:{},status:"draft",runs:[],notes:[],tests:[],created:now,edited:now,visibility:"private"}}});
    await context.route("**/*",r=>{
     const req=r.request(),u=new URL(req.url()),headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"*"};
     if(u.origin===new URL(host.base).origin)return r.continue();
     if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
     if(u.hostname==="cards.scryfall.io")return r.fulfill({path:path.join(root,"img/sol-ring.webp"),contentType:"image/webp",headers});
     if(u.pathname.endsWith("/commander-artwork.json"))return r.fulfill({path:path.join(root,"data/commander-artwork.json"),contentType:"application/json",headers});
     if(u.hostname==="api.scryfall.com"&&u.pathname==="/cards/collection")return r.fulfill({json:{object:"list",data:[],not_found:req.postDataJSON()?.identifiers||[]},headers});
     return r.fulfill({status:503,body:"{}",headers});
    });
    const page=await context.newPage();
    await page.goto(host.base+"#/deck/gisa",{waitUntil:"domcontentloaded"});
    const edit=page.locator("#sec-Commander button.dsec-h");
    await edit.waitFor({state:"visible"});
    // Startup can replace the Deck section after the locator resolves it.
    // Resolve and measure the current section in one browser task: a detached
    // element has an empty computed background. Keep the material assertions.
    const readPaint=async()=>{
     await edit.waitFor({state:"visible"});
     return await edit.evaluateAll(nodes=>{
      if(nodes.length!==1||!nodes[0].isConnected)throw Error("Expected one connected Commander section; found "+JSON.stringify(nodes.map(n=>({connected:n.isConnected}))));
      const s=getComputedStyle(nodes[0]);
      return [s.backgroundImage,s.backgroundColor,s.color,s.borderTopColor];
     });
    };
    const resting=await readPaint();
    assert.match(resting[0],/linear-gradient/,"actual Decklist section uses the EverCraft glass sheen");
    const bounds=await edit.boundingBox();
    assert(await edit.evaluate(el=>parseFloat(getComputedStyle(el).borderRadius)>=8),"rounded glass bar");
    assert.equal(await edit.evaluate(el=>el.getBoundingClientRect().height>=44),true);
    for(let i=0;i<3;i++){
     await edit.scrollIntoViewIfNeeded();
     await edit.tap();await page.locator("#sec-Commander.closed").waitFor();
     assert.equal(await edit.getAttribute("aria-expanded"),"false");
     await edit.tap();await page.locator("#sec-Commander:not(.closed)").waitFor();
     assert.equal(await edit.getAttribute("aria-expanded"),"true");
     await edit.waitFor({state:"visible"});
     assert.deepEqual(await readPaint(),resting);
     const next=await edit.boundingBox();assert.equal(next.width,bounds.width);assert.equal(next.height,bounds.height);
     assert.equal(await edit.evaluate(el=>el.getAnimations().some(a=>a.id==="evercraft-shared-tap-feedback")),false);
    }
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards),cards);
    console.log(engine+" real Decklist glass section: material, single-tap collapse/expand and saved-deck preservation PASS");
   }finally{await context.close();}
  }finally{await host.close();}
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
