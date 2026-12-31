// Owner-approved selected-state paint. Exercise actual routes and the real shared
// moving pill, at mobile sizes, without changing or contacting account services.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const blue='rgb(173, 177, 181)',white='rgb(19, 19, 19)',charcoal='rgb(42, 42, 42)';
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
     // Sample geometry and paint within one attached render. A refresh may
     // replace the rail between separate protocol calls (notably WebKit).
     const handle=await page.waitForFunction(({selector,active,inactive})=>{
      const el=document.querySelector(selector),p=el?.querySelector(':scope > .ec-seg-indicator[data-ready="1"]'),a=el?.querySelector(active),i=el?.querySelector(inactive);
      if(!p?.isConnected||!a||!i)return false;
      const x=p.getBoundingClientRect(),y=a.getBoundingClientRect(),s=getComputedStyle(p),ac=getComputedStyle(a),ic=getComputedStyle(i),track=getComputedStyle(el);
      if(x.width<=0||x.height<=0||!s.backgroundColor||!track.backgroundColor||ac.color!==(selector==='.decklist-option-view'?'rgb(255, 255, 255)':'rgb(19, 19, 19)')||ic.color!=='rgb(143, 148, 160)'||
         !['left','top','width','height'].every(k=>Math.abs(x[k]-y[k])<=1))return false;
      return {fill:s.backgroundColor,image:s.backgroundImage,track:track.backgroundColor,ink:ac.color,activeBg:ac.backgroundColor,inactiveBg:ic.backgroundColor,inactiveInk:ic.color,opacity:s.opacity,transition:s.transitionDuration,pointer:s.pointerEvents};
     },{selector,active,inactive});
     const paint=await handle.jsonValue();await handle.dispose();
     assert.equal(paint.fill,expected,selector+' selected pill');assert.equal(paint.image.replace("180deg, ",""),expected===charcoal?'none':'linear-gradient(rgb(236, 236, 238), rgb(173, 177, 181))',selector+' exact selected gradient');assert.equal(paint.track,'rgb(21, 21, 21)');
     assert.equal(paint.ink,expected===charcoal?"rgb(255, 255, 255)":white);assert.equal(paint.activeBg,'rgba(0, 0, 0, 0)');assert.equal(paint.inactiveBg,'rgba(0, 0, 0, 0)');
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
    await visit('#/cards/commanders?view=catalog');await page.getByText('Browse all commanders',{exact:true}).first().tap();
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
