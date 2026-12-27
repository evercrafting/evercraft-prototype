// Permanent whole-page zoom guard. Touch injection on Chromium exercises
// browser gesture recognition; synthetic Safari GestureEvents exercise the
// production WebKit cancellation path (not a substitute for a real iPhone).
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine),'choose the actual mobile engine');

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  const context=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await useLocalLibrary(context,'Viewport lock QA');
   const origin=new URL(host.base).origin;
   await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await context.newPage();
   page.setDefaultTimeout(15000);
   const cdp=engine==='chromium'?await context.newCDPSession(page):null;
   const snapshot=()=>page.evaluate(()=>({
    scale:visualViewport.scale,x:visualViewport.offsetLeft,y:visualViewport.offsetTop,
    layoutWidth:document.documentElement.clientWidth,visualWidth:visualViewport.width,
    horizontal:document.scrollingElement.scrollLeft
   }));
   const frame=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const check=async(label,target)=>{
    await target.waitFor({state:'visible'});
    const contract=await page.evaluate(()=>{
     const meta=[...document.querySelectorAll('meta[name=viewport]')];
     const values=Object.fromEntries(meta[0].content.split(',').map(s=>s.trim().split('=')));
     return {count:meta.length,values,action:getComputedStyle(document.documentElement).touchAction};
    });
    assert.equal(contract.count,1);
    for(const key of ['initial-scale','minimum-scale','maximum-scale'])assert.equal(contract.values[key],'1',label+' '+key);
    assert.equal(contract.values['user-scalable'],'no');
    assert.equal(contract.values['viewport-fit'],'cover');
    assert(contract.action.includes('pan-x')&&contract.action.includes('pan-y')&&!contract.action.includes('pinch-zoom'),contract.action);
    const before=await snapshot();
    assert.equal(before.scale,1,label+' initial scale');
    // Both zoom directions, and rotation, must have their browser default canceled
    // at the shared shell even inside a separate dialog/scroll container.
    const cancelled=await target.evaluate(el=>['gesturestart','gesturechange','gestureend'].map(name=>{
     const event=new Event(name,{bubbles:true,cancelable:true});
     return !el.dispatchEvent(event)&&event.defaultPrevented;
    }));
    assert.deepEqual(cancelled,[true,true,true],label+' WebKit native gesture fallback');
    if(cdp){
     for(const scaleFactor of [1.8,0.55]){
      await cdp.send('Input.synthesizePinchGesture',{x:195,y:350,scaleFactor,relativeSpeed:800,gestureSourceType:'touch'});
      await frame();
      assert.deepEqual(await snapshot(),before,label+' genuine Chromium touch pinch '+scaleFactor);
     }
    }
    assert.deepEqual(await snapshot(),before,label+' no page pan/zoom');
    console.log(engine+': '+label+' viewport scale and gesture guard PASS');
   };
   // Seed only the disposable local library so Home always has a genuinely
   // scrollable resume card and recent deck grid, even without providers.
   await page.goto(host.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
   await page.locator('#listmain').waitFor();
   await page.evaluate(()=>{
    const state=JSON.parse(localStorage.ec5),template=state.decks.gisa;
    if(!template)throw Error('Missing local starter deck fixture');
    for(let i=0;i<5;i++){
     const id='zoom-qa-'+i;
     state.decks[id]={...template,id,kind:'personal',name:'Viewport QA '+i,opened:Date.now()+i,created:i+1,runs:[]};
    }
    localStorage.ec5=JSON.stringify(state);
   });
   await page.goto(host.base+'?viewport-lock#/home',{waitUntil:'domcontentloaded'});
   await page.locator('#dt-zoom-qa-4').waitFor();
   const title=page.locator('#home-title');
   await check('Home',title);
   // A normal one-finger tap and modal close still work. Avoid adding a
   // global touchmove listener that would stall the main scrolling path.
   await page.getByRole('button',{name:'Open menu'}).tap();
   const menu=page.getByRole('dialog',{name:'Menu'});
   await check('Body-mounted menu',menu);
   await menu.getByRole('button',{name:'Close menu'}).tap();
   await menu.waitFor({state:'detached'});
   // Ordinary vertical panning should remain native and not change scale.
   // EverCraft's fixed shell owns a nested native route scrollport, not
   // document.scrollingElement. Require actual overflow and actual input
   // movement on Chromium. Mobile WebKit exposes only touchscreen taps,
   // not native swipe or wheel injection; verify its pan policy, uncanceled
   // touchmove and real scrollport movement without claiming a native swipe.
   const pane=page.locator('#app > main.screen.home-page');
   await pane.waitFor();
   await page.waitForFunction(()=>{
    const el=document.querySelector('#app > main.screen.home-page');
    return el&&el.scrollHeight-el.clientHeight>20;
   });
   const geometry=await pane.evaluate(el=>({
    range:el.scrollHeight-el.clientHeight,top:el.scrollTop,
    overflow:getComputedStyle(el).overflowY,rect:el.getBoundingClientRect().toJSON()
   }));
   assert(geometry.range-geometry.top>20&&['auto','scroll'].includes(geometry.overflow),
    'Home native scrollport must have room to scroll: '+JSON.stringify(geometry));
   const {rect}=geometry,x=Math.round(rect.left+rect.width/2);
   if(cdp){
    const y=Math.round(rect.top+rect.height*.75),dy=-Math.min(220,rect.height*.4);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    for(let step=1;step<=6;step++){
     await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*step/6,id:1}]});
     await page.waitForTimeout(20);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else{
    const policy=await pane.evaluate(el=>{
     const action=getComputedStyle(el).touchAction;
     // No touch contacts are fabricated on this WebKit port. This checks
     // cancellation of the event default, not native swipe recognition.
     const ev=new Event('touchmove',{bubbles:true,cancelable:true});
     const allowed=el.dispatchEvent(ev)&&!ev.defaultPrevented;
     el.scrollBy({top:Math.min(240,el.scrollHeight-el.clientHeight-el.scrollTop),behavior:'instant'});
     return {action,allowed};
    });
    assert(policy.action.includes('pan-y')&&!policy.action.includes('pinch-zoom'),policy.action);
    assert(policy.allowed,'ordinary WebKit touchmove remains uncanceled');
    console.log('webkit: vertical pan policy, uncanceled touchmove and scrollport movement (native swipe not exposed by Playwright)');
   }
   await page.waitForFunction(top=>document.querySelector('#app > main.screen.home-page').scrollTop>top+10,geometry.top);
   assert.equal((await snapshot()).scale,1);
   await page.goto(host.base+'#/decks',{waitUntil:'domcontentloaded'});
   await check('Decks',page.locator('#dsort-trigger'));
   await page.goto(host.base+'#/cards',{waitUntil:'domcontentloaded'});
   await check('Card Directory',page.getByRole('button',{name:/Advanced filters/}));
   await page.goto(host.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
   await check('Deck Edit',page.locator('#listmain'));
   // The currently mounted editor uses inline Quick Add and a native
   // options sheet. The legacy Add Cards/Advanced Search entry is retired.
   // Verify a body-mounted sheet AND a real editor search without invoking
   // an unreachable historical feature or injecting test-only production UI.
   await page.getByRole('button',{name:'Decklist options',exact:true}).tap();
   const options=page.locator('.sheet.decklist-option-sheet');
   await check('Decklist options overlay',options);
   await options.getByRole('button',{name:'Close',exact:true}).tap();
   await options.waitFor({state:'detached'});
   const mode=page.locator('#deck-search-mode');
   await mode.waitFor();
   if(await mode.inputValue()!=='add')await mode.selectOption('add');
   const search=page.getByRole('searchbox',{name:'Quick add cards',exact:true});
   await search.tap();
   await search.fill('Sol Ring');
   assert.equal(await search.inputValue(),'Sol Ring');
   assert(await search.evaluate(el=>document.activeElement===el),'input focus preserved');
   assert.equal((await snapshot()).scale,1);
   await search.blur();
   console.log(engine+': actual Deck Edit Quick Add text focus and scale PASS');
   await page.goto(host.base+'#/home',{waitUntil:'domcontentloaded'});
   await check('Home after navigation',title);
   console.log(engine+': locked shell, menu, Decks, Card Directory, Deck Edit options and Quick Add; scrollport, tap, text focus and navigation preserved');
  }finally{await context.close();}
 }finally{await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
