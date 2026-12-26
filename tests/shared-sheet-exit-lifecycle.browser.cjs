const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width,height:844},reducedMotion:'no-preference',serviceWorkers:'block'});
   try{
    await useLocalLibrary(ctx,'Sheet interruption fixture',{decks:{gisa:{id:'gisa',name:'Local fixture',cmd:['ghoulcaller-gisa'],cards:{'ghoulcaller-gisa':1,'sol-ring':1,swamp:24},pr:{},status:'draft',runs:[],notes:[],tests:[],newAt:1}}});
    await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
    await p.goto(host.base+'#/decks');
    const sheet=p.locator('.deck-options-sheet'),trigger=p.locator('[data-dmore="gisa"]').first();
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
    const original=await saved();
    await trigger.tap();await sheet.waitFor();
    // Inject a compositor completion that never resolves, without preventing
    // the actual WAAPI visual exit. Start the scrim's previous entrance so
    // the shared close must sample and cancel it before taking ownership.
    const immediate=await sheet.evaluate(el=>{
      const scrim=el.previousElementSibling;
      const previous=scrim.animate([{opacity:.36},{opacity:1}],{duration:5000,fill:'both'});
      const animate=el.animate.bind(el);let invoked=false;
      el.animate=(frames,timing)=>{const real=animate(frames,timing);invoked=true;return {finished:new Promise(()=>{}),cancel:()=>real.cancel()}};
      el.querySelector('button[aria-label="Close"]').click();
      return {invoked,exiting:el.dataset.dismissing==='true',inert:el.inert,previousCancelled:previous.playState==='idle'};
    });
    assert.deepEqual(immediate,{invoked:true,exiting:true,inert:true,previousCancelled:true});
    await sheet.waitFor({state:'detached',timeout:1500});
    assert.equal(await p.locator('.sheet-bg').count(),0);
    assert.equal(await p.locator('.deck-options-sheet').count(),0);
    assert.deepEqual(await saved(),original);
    assert(await trigger.evaluate(el=>document.activeElement===el),'return focus to opener');
    // A fresh sheet remains usable and an OS preference switch during a
    // deliberately extended exit settles immediately instead of blocking it.
    await trigger.tap();await sheet.waitFor();
    await sheet.evaluate(el=>{const animate=el.animate.bind(el);el.animate=(frames,timing)=>animate(frames,{...timing,duration:2000});el.querySelector('button[aria-label="Close"]').click()});
    await p.emulateMedia({reducedMotion:'reduce'});
    await sheet.waitFor({state:'detached',timeout:1000});
    await trigger.tap();await sheet.waitFor();
    await sheet.getByRole('button',{name:'Close',exact:true}).tap();await sheet.waitFor({state:'detached'});
    assert.deepEqual(await saved(),original);assert.deepEqual(errors,[]);
    console.log(`${wk?'WebKit':'Chromium'} ${width} interrupted scrim, missing completion, focus, reduced-motion and preserved deck PASS`);
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
