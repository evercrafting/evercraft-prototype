// Protected-mobile overlay interruption check. Real touch events in each engine;
// never a physical-phone FPS claim. All decks and artwork are disposable fixtures.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['webkit','chromium'].includes(engine),'Set the protected mobile engine explicitly');
const wk=engine==='webkit';
const picker='.ec-instant-picker-menu';
const shield='.ec-instant-picker-shield';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],serviceWorkers:'block',reducedMotion:'no-preference'});
  try{
   const now=Date.now(),deck={id:'gisa',name:'Overlay fixture',kind:'built',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1,swamp:24},pr:{},status:'draft',runs:[],notes:[],tests:[],newAt:{},created:now,edited:now,visibility:'private'};
   await useLocalLibrary(ctx,'Overlay QA',{decks:{gisa:deck}});
   await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
   const saved=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
   const openState=()=>p.evaluate(({picker,shield})=>({
    panels:document.querySelectorAll(picker).length,
    open:document.querySelectorAll(picker+'.is-open:not([inert])').length,
    shield:document.querySelectorAll(shield+':not([hidden])').length
   }),{picker,shield});
   const state=(trigger,expanded)=>trigger.getAttribute('aria-expanded').then(x=>assert.equal(x,String(expanded),'trigger state'));
   async function tapAt(trigger){
    const rect=await trigger.boundingBox();assert(rect,'visible picker trigger');
    await p.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
   }
   async function check(id,option,value){
    const trigger=p.locator(id+'-trigger'),select=p.locator(id);
    // Capture the initial enabled trigger and its geometry in one browser
    // task. A feed-driven initial render can replace the node between three
    // separate Playwright queries before any touch is even dispatched.
    const sample=await p.waitForFunction(selector=>{
     const el=document.querySelector(selector);
     if(!el||el.disabled||el.getAttribute('aria-disabled')==='true')return null;
     const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
     return rect.width&&rect.height&&style.visibility==='visible'&&style.display!=='none'
       ?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null;
    },id+'-trigger');
    const start=await sample.jsonValue();await sample.dispose();assert(start);
    // No animation-settled wait between close and the next opening touch.
    for(let n=0;n<8;n++){
     await tapAt(trigger);
     await state(trigger,true);assert.deepEqual(await openState(),{panels:1,open:1,shield:1});
     if(n%2)await tapAt(trigger);else await p.touchscreen.tap(8,8);
     await state(trigger,false);
     const closed=await openState();assert.equal(closed.open,0);assert.equal(closed.shield,0);assert(closed.panels<=1);
    }
    const end=await trigger.boundingBox();
    for(const k of ['x','y','width','height'])assert(Math.abs(start[k]-end[k])<=1,'stationary hit geometry '+id+' '+k);
    if(id==='#deck-search-mode'){
     // Deterministically simulate the same late art/price layout states in
     // one disposable fixture task. This never changes a saved deck or
     // waits for the optional remote art service to fail.
     const geometry=await p.locator('#listmain').evaluate(main=>{
      const art=main.querySelector('.decklist-commander-art'),caption=main.querySelector('#decklist-cover-rights'),price=main.querySelector('#deck-workspace-price');
      const probe=document.createElement('img');probe.setAttribute('data-commander-full-card','');probe.hidden=true;art.append(probe);
      const oldCaption=caption.innerHTML,oldPrice=price.textContent,rect=()=>{
       const r=main.querySelector('#deck-search-mode-trigger').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};
      };
      try{
       const before=rect();
       probe.hidden=false;caption.textContent='Selected printing · exact full card artwork; matching commander artwork unavailable';
       price.textContent='$999,999.99';
       return {before,after:rect()};
      }finally{probe.remove();caption.innerHTML=oldCaption;price.textContent=oldPrice}
     });
     for(const k of ['x','y','width','height'])assert(Math.abs(geometry.before[k]-geometry.after[k])<=1,'late art/price must not move Deck search '+k+' '+JSON.stringify(geometry));
    }
    // Reopen during exit, then wait for the PRESENT opening animation, not
    // the previous exit. A stale completion must never retire the new menu.
    await tapAt(trigger);await state(trigger,true);
    await p.touchscreen.tap(8,8);await state(trigger,false);
    await tapAt(trigger);await state(trigger,true);
    await p.locator(picker+'.is-open').evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
    assert.deepEqual(await openState(),{panels:1,open:1,shield:1});
    await p.getByRole('menuitemradio',{name:option,exact:true}).tap();
    assert.equal(await select.inputValue(),value);
    await state(trigger,false);
    // Preference changes while exiting must leave neither input shield nor
    // an inaccessible ghost behind, and the reduced-motion menu still works.
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.locator(picker).waitFor({state:'detached'});
    await tapAt(trigger);await state(trigger,true);
    await p.keyboard.press('Escape');await state(trigger,false);
    await p.locator(picker).waitFor({state:'detached'});
    assert(await trigger.evaluate(el=>el===document.activeElement),'opener focus restored');
    await p.emulateMedia({reducedMotion:'no-preference'});
    await tapAt(trigger);await state(trigger,true);
   }
   await p.goto(host.base+'#/decks');
   const original=await saved();
   await check('#dsort','Name','name');
   // Depart while the menu is open, rather than after a completed close.
   await p.evaluate(()=>location.hash='#/list/gisa');
   await p.locator('#deck-search-mode-trigger').waitFor();
   assert.deepEqual(await openState(),{panels:0,open:0,shield:0});
   await check('#deck-search-mode','In deck','find');
   assert.equal(await p.locator('#deck-quick-query').getAttribute('placeholder'),'Find in Deck');
   await p.evaluate(()=>location.hash='#/home');await p.locator('.home-masthead').waitFor();
   assert.deepEqual(await openState(),{panels:0,open:0,shield:0});
   assert.deepEqual(await saved(),original);
   assert.deepEqual(errors,[]);
   console.log(engine+': Library/Decklist eight immediate reopen cycles each, stale exit, option selection, reduced motion, focus, route cleanup and preserved deck PASS');
  }finally{await ctx.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
