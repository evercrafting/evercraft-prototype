// Analyze deck and Reanalyze remain usable when Commander policy data redraws
// Analysis during a press. Cancelled gestures must not start an analysis.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");
const {commanderBrowserFixture}=require("../support/commander-policy-browser.cjs");
const {directoryDetailFeed,installDirectoryDetailFixture}=require("../support/directory-detail-fixture.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
assert(["chromium","webkit"].includes(engine));
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,"../fixtures/mme221-library-state.json"),"utf8"));
// Use copies of the same valid deck for the additional initial-activation checks.
for(const deck of ["gisa","mdfc"])fixture.decks[deck]={...structuredClone(fixture.decks.gandalf),id:deck};

(async()=>{
 const host=await serveHomeScreen(()=>path.resolve(__dirname,"../.."),{transform:directoryDetailFeed});
 let browser,release=()=>{};
 try{
  browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const policies=[await commanderBrowserFixture(),await commanderBrowserFixture(),await commanderBrowserFixture()];
  let policy=policies[0],policyIndex=0;
  let gate=new Promise(resolve=>{release=resolve;});
  const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(context,"Analysis press test",fixture);
  await context.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.origin===new URL(host.base).origin)return route.continue();
   const payload=policy.routes.get(url.href);
   if(payload){
    await gate;
    return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
   }
   if(url.pathname.endsWith("/analysis-contributions"))
    return route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"POST, OPTIONS"}});
   return route.abort();
  });
  await context.addInitScript(()=>{
   window.__press={clicks:[],starts:0,pointer:null};
   document.addEventListener("click",event=>{
    const action=event.target.closest?.("[data-a='analyze']");
    if(action&&action.isConnected)window.__press.clicks.push(action.id);
   });
   window.addEventListener("pointerdown",event=>{
    window.__press.pointer={pointerId:event.pointerId,pointerType:event.pointerType};
   },true);
   let running=false;
   new MutationObserver(()=>{
    const now=!!document.querySelector(".deck-readiness-progress,#analysis-rerun[disabled]");
    if(now&&!running)window.__press.starts++;
    running=now;
   }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:["disabled"]});
  });
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(15000);
  page.on("pageerror",error=>errors.push(error.message));

  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(resolve,30)))));
  const reset=()=>page.evaluate(()=>{window.__press.clicks=[];window.__press.starts=0;});
  const state=()=>page.evaluate(()=>({clicks:window.__press.clicks,starts:window.__press.starts,focus:document.activeElement?.id||document.activeElement?.tagName}));
  let initial=true;
  async function arm(){
   if(initial)return;
   policyIndex=(policyIndex+1)%policies.length;
   policy=policies[policyIndex];
   gate=new Promise(resolve=>{release=resolve;});
   await page.evaluate(()=>{
    window.__press.screen=document.querySelector("main.analysis-screen");
    window.dispatchEvent(new Event("online"));
   });
  }
  async function redraw(){
   initial=false;
   release();
   await page.waitForFunction(()=>window.__press.screen&&!window.__press.screen.isConnected);
   await settle();
  }
  async function position(selector){
   const button=page.locator(selector);
   await button.waitFor({state:"visible"});
   await button.scrollIntoViewIfNeeded();
   await settle();
   const box=await button.boundingBox();
   assert.ok(box,engine+" "+selector+" is visible");
   return {x:box.x+box.width/2,y:box.y+box.height/2,box};
  }
  async function press(selector){
   await arm();
   const point=await position(selector);
   await page.evaluate(()=>{window.__press.screen=document.querySelector("main.analysis-screen");});
   await reset();
   await page.mouse.move(point.x,point.y);
   await page.mouse.down();
   return point;
  }
  async function finished(selector,label){
   await page.waitForFunction(()=>window.__press.starts>0);
   await page.waitForFunction(()=>!document.querySelector(".deck-readiness-progress,#analysis-rerun[disabled]")&&
    document.querySelector("#analysis-rerun")&&document.querySelector("#analysis-completion")?.textContent.trim()==="Analysis ready",
    null,{timeout:60000});
   await settle();
   const s=await state();
   assert.deepEqual(s.clicks,[selector.slice(1)],engine+" "+label+": exactly one activation");
   assert.equal(s.starts,1,engine+" "+label+": exactly one analysis starts");
  }
  async function cancelled(selector,label){
   await settle();
   const s=await state();
   assert.deepEqual(s.clicks,[],engine+" "+label+": no activation");
   assert.equal(s.starts,0,engine+" "+label+": no analysis starts");
   assert.equal(await page.locator(selector+":not([disabled])").count(),1,engine+" "+label+": control remains available");
  }

  await page.goto(host.base+"#/analysis/gandalf",{waitUntil:"domcontentloaded"});

  await press("#ovan");
  await redraw();
  await page.mouse.up();
  await finished("#ovan","initial Analyze deck across policy redraw");

  await press("#analysis-rerun");
  await redraw();
  await page.mouse.up();
  await finished("#analysis-rerun","Reanalyze across policy redraw");

  // Releasing away from either button cancels the press.
  await press("#analysis-rerun");
  await page.mouse.move(2,700);
  await redraw();
  assert.equal((await state()).focus,"analysis-rerun",engine+" Reanalyze keeps focus across the redraw");
  await page.mouse.up();
  await cancelled("#analysis-rerun","release outside Reanalyze");

  for(const type of ["pointercancel","contextmenu"]){
   const point=await press("#analysis-rerun");
   await redraw();
   await page.evaluate(({type,point})=>{
    const target=document.querySelector("#analysis-rerun");
    const options={bubbles:true,cancelable:true,clientX:point.x,clientY:point.y};
    target.dispatchEvent(type==="pointercancel"?
     new PointerEvent(type,{...options,...window.__press.pointer,isPrimary:true}):new MouseEvent(type,options));
   },{type,point});
   await page.mouse.up();
   await cancelled("#analysis-rerun",type);
  }

  // Scrolling while holding the button must not activate it, even if the
  // pointer remains over the same control.
  for(const gesture of ["wheel","touch movement"]){
   const point=await press("#analysis-rerun");
   await redraw();
   if(gesture==="wheel")await page.evaluate(()=>{
     document.querySelector("#analysis-rerun").dispatchEvent(new WheelEvent("wheel",{bubbles:true,deltaY:120}));
    });
   else await page.evaluate(point=>{
    document.querySelector("#analysis-rerun").dispatchEvent(new PointerEvent("pointermove",{
     bubbles:true,...window.__press.pointer,pointerType:"touch",isPrimary:true,clientX:point.x,clientY:point.y+16
    }));
   },point);
   await settle();
   await page.mouse.up();
   await cancelled("#analysis-rerun",gesture);
  }

  // A real touch swipe on Chromium scrolls instead of activating Reanalyze.
  if(engine==="chromium"){
   const cdp=await context.newCDPSession(page);
   try{
    await arm();
    let point=await position("#analysis-rerun");
    await page.evaluate(()=>{window.__press.screen=document.querySelector("main.analysis-screen");});
    await reset();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:point.x,y:point.y}]});
    await redraw();
    for(let i=1;i<=8;i++){
     await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:point.x,y:point.y+i*12}]});
     await page.waitForTimeout(20);
    }
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await cancelled("#analysis-rerun","touch swipe");

    await arm();
    point=await position("#analysis-rerun");
    await page.evaluate(()=>{window.__press.screen=document.querySelector("main.analysis-screen");});
    await reset();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:point.x,y:point.y}]});
    await redraw();
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await finished("#analysis-rerun","touch Reanalyze across policy redraw");
   }finally{await cdp.detach();}
  }

  // Keyboard focus persists even when the button itself is not being pressed.
  await arm();
  await position("#analysis-rerun");
  await page.locator("#analysis-rerun").focus();
  await page.evaluate(()=>{window.__press.screen=document.querySelector("main.analysis-screen");});
  await reset();
  await redraw();
  assert.equal((await state()).focus,"analysis-rerun",engine+" keyboard focus remains on Reanalyze");
  assert.deepEqual((await state()).clicks,[]);

  await reset();
  await page.locator("#analysis-rerun").focus();
  await page.keyboard.press("Enter");
  await finished("#analysis-rerun","Enter");

  await reset();
  await page.locator("#analysis-rerun").focus();
  await page.keyboard.press("Space");
  await finished("#analysis-rerun","Space");

  // Assistive technology activates the button through a native click without pointer events.
  await reset();
  await page.evaluate(()=>document.querySelector("#analysis-rerun").click());
  await finished("#analysis-rerun","assistive activation");

  await reset();
  await page.locator("#analysis-rerun").tap();
  await finished("#analysis-rerun","ordinary touch tap");

  // Initial Analyze deck: releasing outside also cancels.
  await page.evaluate(()=>{location.hash="#/analysis/gisa";});
  await page.locator('.deck-readiness[data-readiness-deck="gisa"] #ovan').waitFor({state:"visible"});
  await press("#ovan");
  await page.mouse.move(2,700);
  await redraw();
  assert.equal((await state()).focus,"ovan",engine+" Analyze deck keeps focus across the redraw");
  await page.mouse.up();
  await cancelled("#ovan","release outside Analyze deck");

  // Initial Analyze deck also supports keyboard and assistive activation.
  for(const [deck,activation] of [["gisa","Enter"],["mdfc","assistive"]]){
   await page.evaluate(deck=>{location.hash="#/analysis/"+deck;},deck);
   await page.locator('.deck-readiness[data-readiness-deck="'+deck+'"] #ovan').waitFor({state:"visible"});
   await reset();
   await page.locator("#ovan").focus();
   if(activation==="Enter")await page.keyboard.press("Enter");
   else await page.evaluate(()=>document.querySelector("#ovan").click());
   await finished("#ovan","initial "+activation);
  }

  // Role and score-breakdown rows use the same press recovery when Analysis redraws.
  await page.evaluate(()=>{location.hash="#/analysis/gandalf";});
  await page.locator("main.analysis-compact .analysis-compact-role").first().waitFor({state:"visible"});
  await page.evaluate(()=>{
   window.__press.rows=[];
   document.addEventListener("click",event=>{
    const row=event.target.closest?.('button.analysis-compact-role[data-a="composition-open"],button.analysis-compact-score-row[data-a="composition-open"]');
    if(row&&row.isConnected)window.__press.rows.push(row.dataset.metric);
   });
  });
  async function rowPress(selector){
   await arm();
   const point=await position(selector);
   await page.evaluate(()=>{window.__press.screen=document.querySelector("main.analysis-screen");window.__press.rows=[];});
   await page.mouse.move(point.x,point.y);
   await page.mouse.down();
   return point;
  }
  async function closeSheet(){
   const sheet=page.locator(".analysis-composition-sheet");
   if(await sheet.count()){
    await sheet.getByRole("button",{name:"Close breakdown"}).click();
    await sheet.waitFor({state:"detached"});
   }
  }
  const roleSel='button.analysis-compact-role[data-metric="0"]';
  const scoreSel='button.analysis-compact-score-row[data-metric="component-plan"]';
  for(const [selector,metric,label] of [[roleSel,"0","role"],[scoreSel,"component-plan","breakdown"]]){
   await rowPress(selector);
   await redraw();
   await page.mouse.up();
   await page.locator(".analysis-composition-sheet").waitFor();
   assert.deepEqual(await page.evaluate(()=>window.__press.rows),[metric],engine+" "+label+" row activates once across redraw");
   await closeSheet();

   await rowPress(selector);
   await page.mouse.move(2,700);
   await redraw();
   await page.mouse.up();
   await settle();
   assert.equal(await page.locator(".analysis-composition-sheet").count(),0,engine+" "+label+" release outside does not open");
   assert.deepEqual(await page.evaluate(()=>window.__press.rows),[],engine+" "+label+" release outside does not activate");
  }
  {
   const point=await rowPress(roleSel);
   await redraw();
   await page.evaluate(point=>{
    document.querySelector('button.analysis-compact-role[data-metric="0"]').dispatchEvent(new PointerEvent("pointermove",{
     bubbles:true,...window.__press.pointer,pointerType:"touch",isPrimary:true,clientX:point.x,clientY:point.y+16
    }));
   },point);
   await settle();
   await page.mouse.up();
   await settle();
   assert.equal(await page.locator(".analysis-composition-sheet").count(),0,engine+" role movement cancels the press");
  }

  // Leaving Analysis before releasing the pointer must not analyze anything.
  await press("#analysis-rerun");
  await page.evaluate(()=>{location.hash="#/home";});
  await page.waitForFunction(()=>!document.querySelector("main.analysis-screen"));
  release();
  await page.mouse.up();
  await settle();
  assert.deepEqual((await state()).clicks,[],engine+" navigation cancels the press");
  assert.equal((await state()).starts,0,engine+" navigation starts no analysis");
  assert.equal(new URL(page.url()).hash,"#/home");

  assert.deepEqual(errors,[]);

  // Commander Discovery replaces its "See commander" control when results
  // finish loading. A press that starts on the old control must still open
  // the card detail, and a release outside that control must not.
  const discovery=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:430,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
  try{
   await useLocalLibrary(discovery,"Detail QA");
   await installDirectoryDetailFixture(discovery,host.base);
   const catalog=await discovery.newPage();
   catalog.setDefaultTimeout(20000);
   const detailSel='button[data-a="commander-discover-detail"]';
   async function openCatalog(){
    await catalog.goto(host.base+"#/cards/commanders?view=catalog",{waitUntil:"domcontentloaded"});
    await catalog.waitForSelector(detailSel,{state:"attached",timeout:20000});
    await catalog.evaluate(sel=>document.querySelector(sel)?.scrollIntoView({block:"center"}),detailSel);
    await catalog.waitForTimeout(700);
    await catalog.evaluate(sel=>document.querySelector(sel)?.scrollIntoView({block:"center"}),detailSel);
   }
   async function catalogPoint(){
    return catalog.evaluate(sel=>{
     const button=document.querySelector(sel);
     const box=button.getBoundingClientRect();
     window.__discoveryPress=button;
     return {x:box.left+box.width/2,y:box.top+box.height/2};
    },detailSel);
   }
   async function replaceCatalog(){
    await catalog.evaluate(()=>{
     const results=document.querySelector("#cres");
     results.innerHTML=results.innerHTML;
     results.directoryMarkup=null;
    });
   }
   await openCatalog();
   let point=await catalogPoint();
   await catalog.mouse.move(point.x,point.y);
   await catalog.mouse.down();
   await replaceCatalog();
   assert.equal(await catalog.evaluate(()=>window.__discoveryPress.isConnected),false,engine+" discovery redraw detached the pressed control");
   await catalog.mouse.up();
   await catalog.locator(".directory-card-detail").waitFor({timeout:5000});

   const close=catalog.getByRole("button",{name:"Close card detail"});
   if(await close.count()) await close.click();
   await catalog.locator(".directory-card-detail").waitFor({state:"detached"});
   await openCatalog();
   point=await catalogPoint();
   await catalog.mouse.move(point.x,point.y);
   await catalog.mouse.down();
   await replaceCatalog();
   await catalog.mouse.move(8,8);
   await catalog.mouse.up();
   await catalog.waitForTimeout(300);
   assert.equal(await catalog.locator(".directory-card-detail").count(),0,engine+" discovery release outside does not open card detail");
  }finally{await discovery.close();}

  console.log(engine+" Analysis press, cancellation, focus and accessible activation checks passed");
 }finally{
  release();
  if(browser)await browser.close();
  await host.close();
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
