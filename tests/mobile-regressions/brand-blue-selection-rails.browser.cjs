// Owner-approved selected-state paint. Exercise actual routes and the real shared
// moving pill, at mobile sizes, without changing or contacting account services.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const blue='rgb(62, 106, 225)',white='rgb(255, 255, 255)',charcoal='rgb(42, 42, 42)';
const active=':scope > :is(a,button):is(.on,[aria-selected=true],[aria-pressed=true])';
const inactive=':scope > :is(a,button):not(.on,[aria-selected=true],[aria-pressed=true])';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  for(const [width,reducedMotion] of [[320,'no-preference'],[390,'reduce']]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},reducedMotion,serviceWorkers:'block'});
   try{
    await useLocalLibrary(ctx,'Selection QA');
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(host.base).origin?r.continue():r.abort());
    const page=await ctx.newPage();page.setDefaultTimeout(18000);
    const visit=async route=>page.goto(host.base+route,{waitUntil:'domcontentloaded'});
    const rail=async (selector,expected=blue)=>{
     const r=page.locator(selector).first();await r.waitFor();
     const pill=r.locator(':scope > .ec-seg-indicator[data-ready="1"]');await pill.waitFor();
     await page.waitForFunction(({selector,active,inactive})=>{
      const root=document.querySelector(selector),p=root?.querySelector(':scope > .ec-seg-indicator[data-ready="1"]'),a=root?.querySelector(active);
      const i=root?.querySelector(inactive);if(!p||!a||!i||getComputedStyle(a).color!=='rgb(255, 255, 255)'||getComputedStyle(i).color!=='rgb(143, 148, 160)')return false;const x=p.getBoundingClientRect(),y=a.getBoundingClientRect();return ['left','top','width','height'].every(k=>Math.abs(x[k]-y[k])<=1);
     },{selector,active,inactive});
     const paint=await r.evaluate((el,{active,inactive})=>{
      const p=el.querySelector(':scope > .ec-seg-indicator'),a=el.querySelector(active),i=el.querySelector(inactive),s=getComputedStyle(p);
      return {fill:s.backgroundColor,track:getComputedStyle(el).backgroundColor,ink:getComputedStyle(a).color,activeBg:getComputedStyle(a).backgroundColor,inactiveBg:getComputedStyle(i).backgroundColor,inactiveInk:getComputedStyle(i).color,opacity:s.opacity,transition:s.transitionDuration,pointer:s.pointerEvents};
     },{active,inactive});
     assert.equal(paint.fill,expected,selector+' selected pill');assert.equal(paint.track,'rgb(21, 21, 21)');
     assert.equal(paint.ink,white);assert.equal(paint.activeBg,'rgba(0, 0, 0, 0)');assert.equal(paint.inactiveBg,'rgba(0, 0, 0, 0)');
     assert.equal(paint.inactiveInk,'rgb(143, 148, 160)');assert.equal(paint.opacity,'1');assert.equal(paint.pointer,'none');
     if(reducedMotion==='reduce')assert(paint.transition.split(',').every(t=>parseFloat(t)===0));
     return r;
    };
    const choose=async (selector,expected=blue)=>{
     const r=await rail(selector,expected),target=r.locator(inactive).first();
     const key=el=>el.getAttribute('aria-label')||el.dataset.v||el.textContent.replace(/✓/g,'').trim();
     const label=await target.evaluate(key);
     await target.tap();await rail(selector,expected);
     const selected=r.locator(active);assert.equal(await selected.evaluate(key),label);
    };
    await visit('#/new/previews');await choose('.magic-tabs');
    await visit('#/cards');await choose('.directory-tabs');await choose('.directory-archive .directory-layout');
    await visit('#/decks');await choose('.library-layout-switch');await choose('.library-layout-switch');
    await visit('#/cards/commanders');await page.getByText('Browse all commanders',{exact:true}).first().tap();
    await rail('.commander-tabs');await choose('.directory-archive .directory-layout');
    await visit('#/list/gisa');await page.locator('#listmain').waitFor();
    await page.getByRole('button',{name:'Decklist options',exact:true}).tap();
    await choose('.decklist-option-view',charcoal);
    assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).getPropertyValue('--ec-state-info').trim()),'#80b3e4','Deck Edit interaction color unchanged');
    await visit('#/cards');await rail('.directory-tabs');
    console.log(`${engine} ${width}px ${reducedMotion}: blue browsing tabs and view controls; Deck Edit untouched PASS`);
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
