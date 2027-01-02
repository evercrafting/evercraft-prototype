const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {pickerSelectionTarget}=require('./support/picker-selection-target.cjs');
const byAddress={legacy:'https://evercrafting.github.io/evercraft-prototype/',branded:'https://joinevercraft.com/'};
const pageURL=byAddress[process.env.EVERCRAFT_SIGNIN_ADDRESS||'legacy'];
assert(pageURL,'Use legacy or branded test address');
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const app=new URL(pageURL), root=process.cwd(), key='evercraft:installed-pilot:v1:session';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
// Sample actual raster pixels rather than only reading computed styles.
// Reuse the PNG decoder shipped with the pinned Playwright runner and its
// existing Chromium / WebKit installations, without adding dependencies.
async function verifyPickerRaster(engine){
  const pw=process.env.EVERCRAFT_PLAYWRIGHT||'playwright';
  const {chromium,webkit}=require(pw);
  const {PNG}=require('node:module').createRequire(require.resolve(pw))('playwright-core/lib/utilsBundle');
  const css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
  const browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'no-preference'});
    await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+
      '</style><style>#qa-underlay{position:fixed;inset:0;z-index:0;pointer-events:none}#qa-panel{left:90px;top:240px;width:230px;height:220px;transform-origin:0 0}'+
      '#qa-panel[data-original]{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'+
      '#qa-panel[data-original]::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;background:var(--ec-popup-sheen),rgba(43,44,47,.28);backdrop-filter:blur(var(--ec-popup-blur)) saturate(1.05);-webkit-backdrop-filter:blur(var(--ec-popup-blur)) saturate(1.05)}'+
      '</style><div id="qa-underlay"></div><div id="qa-panel" class="ec-instant-picker-menu is-open"></div>');
    const panel=page.locator('#qa-panel'),under=page.locator('#qa-underlay');
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const capture=async()=>{
      await settle();
      const img=PNG.sync.read(await page.screenshot({scale:'css'}));
      const columns=[],rgb=[0,0,0];let n=0;
      for(let x=150;x<265;x++){
        let sum=0;
        for(let y=310;y<384;y+=3){
          const pos=(y*img.width+x)*4;sum+=img.data[pos];
          for(let c=0;c<3;c++)rgb[c]+=img.data[pos+c];n++;
        }
        columns.push(sum/25);
      }
      const mean=columns.reduce((a,b)=>a+b,0)/columns.length;
      return {rgb:rgb.map(v=>v/n),contrast:Math.sqrt(columns.reduce((sum,v)=>sum+(v-mean)**2,0)/columns.length)};
    };
    for(const color of ['#cc6630','#3066cc']){
      await under.evaluate((e,c)=>e.style.background=c,color);
      const restored=await capture();
      await panel.evaluate(e=>e.dataset.original='');
      const original=await capture();
      await panel.evaluate(e=>delete e.dataset.original);
      assert(restored.rgb.every((v,c)=>Math.abs(v-original.rgb[c])<5),engine+' restored resting appearance must match the original glass: '+JSON.stringify({restored,original,color}));
      if(color==='#cc6630')await page.evaluate(rgb=>window.qaWarm=rgb,restored.rgb);
      else{
        const warm=await page.evaluate(()=>window.qaWarm);
        assert(Math.max(...warm.map((v,c)=>Math.abs(v-restored.rgb[c])))>=8,engine+' retained real translucency');
      }
    }
    const stripes='repeating-linear-gradient(90deg,#fff 0 5px,#000 5px 10px)';
    await under.evaluate((e,b)=>e.style.background=b,stripes);
    const noBlur=async disabled=>{
      await panel.evaluate((e,off)=>{
        for(const prop of ['backdrop-filter','-webkit-backdrop-filter']){
          if(off)e.style.setProperty(prop,'none','important');else e.style.removeProperty(prop);
        }
      },disabled);
    };
    const atRest=await capture();await noBlur(true);const sharpRest=await capture();await noBlur(false);
    assert(sharpRest.contrast>=7,engine+' sharp detail positive control');
    let limited=false;
    if(atRest.contrast>=sharpRest.contrast*.60&&engine==='webkit'){
      // The hosted WPE compositor may advertise a filter without rasterizing
      // it. Check an independent bare CSS reference; never waive Chromium or
      // an actual regression when WebKit can render that reference.
      const ref=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
      await ref.setContent('<body style="margin:0;background:'+stripes+'"><div style="position:fixed;left:90px;top:240px;width:230px;height:220px;background:rgba(43,44,47,.28);backdrop-filter:blur(16px)"></div></body>');
      const contrast=img=>{
        const values=[];for(let x=150;x<265;x++)values.push(img.data[(350*img.width+x)*4]);
        const m=values.reduce((a,b)=>a+b,0)/values.length;
        return Math.sqrt(values.reduce((s,v)=>s+(v-m)**2,0)/values.length);
      };
      const blurred=contrast(PNG.sync.read(await ref.screenshot({scale:'css'})));
      await ref.locator('div').evaluate(e=>e.style.backdropFilter='none');
      const sharp=contrast(PNG.sync.read(await ref.screenshot({scale:'css'})));
      await ref.close();await page.bringToFront();
      assert(sharp>=7&&blurred>=sharp*.60,engine+' independent WPE diffusion reference must explain limitation');
      limited=true;console.log('Picker WPE reference cannot rasterize blur; physical iOS visual acceptance remains separate.');
    }else assert(atRest.contrast<sharpRest.contrast*.60,engine+' original resting blur must actually diffuse detail');
    for(const [open,points] of [[true,[.5,.75,.95]],[false,[.025,.05]]]){
      for(const progress of points){
        const opacity=await panel.evaluate(async(e,{open,progress})=>{
          e.getAnimations().forEach(a=>a.cancel());
          const st=getComputedStyle(e),duration=parseFloat(st.getPropertyValue(open?'--ec-picker-enter':'--ec-picker-exit'));
          const collapsed='translate(110px, 0px) scale(.43, .22)',expanded='translate(0px, 0px) scale(1, 1)';
          const motion=e.animate([{opacity:open?0:1,transform:open?collapsed:expanded,borderRadius:open?'50%':'28px'},{opacity:open?1:0,transform:open?expanded:collapsed,borderRadius:open?'28px':'50%'}],
            {duration,easing:st.getPropertyValue('--ec-popup-curve').trim(),fill:'both'});
          motion.pause();await motion.ready;motion.currentTime=duration*progress;
          return Number(getComputedStyle(e).opacity);
        },{open,progress});
        assert(opacity>.74,engine+' inspect visibly present animated material');
        const blurred=await capture();await noBlur(true);const sharp=await capture();await noBlur(false);
        assert(sharp.contrast>=7,engine+' motion sharp-control contrast');
        if(!limited)assert(blurred.contrast<sharp.contrast*.86,
          engine+' popup blur cannot vanish mid-animation: '+JSON.stringify({open,progress,opacity,blurred,sharp}));
        console.log(engine,'picker raster',open?'entry':'exit',progress,blurred.contrast.toFixed(2),sharp.contrast.toFixed(2));
      }
    }
    await page.close();
  }finally{await browser.close()}
}

async function exerciseInstantPicker(page,selector,option,expected){
  const trigger=page.locator(selector+'-trigger'),select=page.locator(selector);
  await trigger.waitFor();assert(await trigger.isEnabled(),selector+' trigger enabled');
  const box=await trigger.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  const snapshot=()=>trigger.evaluate(el=>({expanded:el.getAttribute('aria-expanded'),
    open:!!document.querySelector('.ec-instant-picker-menu.is-open'),
    shield:!!document.querySelector('.ec-instant-picker-shield:not([hidden])')}));
  // Inspect the shipped menu through both directions. The approved tint, blur
  // and timing must remain on the actual backdrop root in every motion phase.
  const material=await trigger.evaluate(el=>{
    el.click();
    const panel=document.querySelector('.ec-instant-picker-menu');
    function samples(expectedDuration){
      const motion=panel.getAnimations()[0];
      if(!motion)throw Error('picker motion missing');
      const timing=motion.effect.getTiming();
      if(timing.duration!==expectedDuration)throw Error('approved picker duration changed');
      motion.pause();
      const frames=[0,.25,.5,.75,1].map(progress=>{
        motion.currentTime=timing.duration*progress;
        const style=getComputedStyle(panel),pseudo=getComputedStyle(panel,'::before'),b=panel.getBoundingClientRect();
        const selected=panel.querySelector('[aria-checked=true]').getBoundingClientRect();
        return {rect:[b.x,b.y,b.width,b.height],selectedY:selected.y+selected.height/2,radius:style.borderRadius,background:style.backgroundColor,sheen:style.backgroundImage,
          filter:style.backdropFilter||style.webkitBackdropFilter||'none',
          pseudo:pseudo.content};
      });
      motion.finish();
      return frames;
    }
    const entry=samples(220);el.click();
    return [...entry,...samples(180)];
  });
  for(const frame of material){
    assert.equal(frame.background,'rgba(43, 44, 47, 0.28)',selector+' original lightweight translucent glass');
    assert.match(frame.sheen,/linear-gradient/,selector+' original sheen');
    assert.match(frame.filter,/blur\(16px\) saturate\(1\.05\)/,selector+' original blur throughout');
    assert.match(frame.pseudo,/^(?:none|normal)$/,selector+' no descendant backdrop root');
  }
  // The first/last frames must physically connect to the actual tapped pill.
  const sameRect=(r,b)=>r.every((v,i)=>Math.abs(v-[b.x,b.y,b.width,b.height][i])<1.6);
  assert(sameRect(material[0].rect,box),selector+' opening originates from the trigger '+JSON.stringify({from:material[0].rect,box}));
  assert(sameRect(material.at(-1).rect,box),selector+' closing returns to trigger');
  assert(material[4].rect[2]>=Math.min(248,await page.evaluate(()=>innerWidth-16))-.5,selector+' original full glass width');
  assert(Math.abs(material[4].selectedY-y)<3,selector+' selected option aligns to pressed control');
  assert.match(material[4].radius,/^(?:28px|calc\(0% \+ 28px\))$/,selector+' settled rounded glass');
  const originalValue=await select.inputValue();
  // Real touchscreen events, with no sleep or animation-settled expectation.
  for(let i=0;i<8;i++){
    await page.touchscreen.tap(x,y);
    assert.deepEqual(await snapshot(),{expanded:'true',open:true,shield:true},selector+' opens on tap '+i);
    assert.equal(await trigger.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
    await page.touchscreen.tap(i%2===0?8:x,i%2===0?8:y);
    assert.deepEqual(await snapshot(),{expanded:'false',open:false,shield:false},selector+' releases hit area on dismissal '+i);
    assert.equal(await select.inputValue(),originalValue,selector+' rapid toggle never selects a different row');
  }
  assert.deepEqual(await trigger.boundingBox(),box,selector+' stable hit geometry');
  await page.touchscreen.tap(x,y);
  const optionRow=page.getByRole('menuitemradio',{name:option,exact:true});
  const optionHandle=await optionRow.elementHandle();
  try{
    // An option tap must address the actual distinct row, not the original
    // trigger's intentionally reserved repeat-tap dismissal area. Keep the
    // eight immediate open/close cycles above unchanged; only this real
    // selection action waits for its own non-overlapping, hittable geometry.
    await page.waitForFunction(pickerSelectionTarget,{row:optionHandle,anchor:box},{timeout:5000});
  }finally{await optionHandle.dispose();}
  await optionRow.tap();
  assert.equal(await select.inputValue(),expected,selector+' original select changes');
  // The new selected row must also align to the same trigger and remain immediately dismissible.
  const newBox=await trigger.boundingBox(),newX=newBox.x+newBox.width/2,newY=newBox.y+newBox.height/2;
  await page.touchscreen.tap(newX,newY);assert.deepEqual(await snapshot(),{expanded:'true',open:true,shield:true});
  await page.touchscreen.tap(newX,newY);assert.deepEqual(await snapshot(),{expanded:'false',open:false,shield:false});
  assert.equal(await select.inputValue(),expected,selector+' rapid dismissal preserves the new selection');
  await trigger.focus();await page.keyboard.press('ArrowDown');
  assert.deepEqual(await snapshot(),{expanded:'true',open:true,shield:true});
  await page.keyboard.press('Escape');assert.deepEqual(await snapshot(),{expanded:'false',open:false,shield:false});
  assert(await trigger.evaluate(el=>document.activeElement===el),selector+' keyboard focus restored');
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 try{
  for(const device of process.env.EVERCRAFT_SIGNIN_DEVICE?[process.env.EVERCRAFT_SIGNIN_DEVICE]:['iPhone 13','Pixel 7']){
   const context=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
   const calls=[];
   let brandedImageRequests=0, callbackScriptRequests=0;
   await context.addInitScript(({device,key,origin})=>{
    if(location.origin!==origin)return;
    window.visibleSignInMissingMark=[];
    function watch(){
      const form=document.querySelector('.signin'),button=form?.querySelector('[data-verified-auth]');
      if(form?.getClientRects().length&&button?.getClientRects().length&&
         !form.querySelector('.ec-signin-brand[aria-label="EverCraft"] img[src$="evercraft-wordmark-ivory.svg"]'))window.visibleSignInMissingMark.push(location.hash);
      requestAnimationFrame(watch);
    }
    requestAnimationFrame(watch);
    if(device==='iPhone 13')Object.defineProperty(navigator,'standalone',{value:true});
    else{
      const old=matchMedia.bind(window);
      window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:old(q);
    }
    if(!localStorage.fixtureSignout){
      localStorage.fixtureSignout='1';
      localStorage.ec5=JSON.stringify({decks:{gandalf:{id:'gandalf',name:'Sign-out keeps this fixture',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:0,created:0,edited:0,notes:[],tests:[],target:4}}});
      localStorage.setItem(key,JSON.stringify({access:'a'.repeat(43),expires:Date.now()+120000}));
    }
   },{device,key,origin:app.origin});
   await context.route('**/*',async route=>{
    const request=route.request(),u=new URL(request.url());
    if(u.origin===broker){
     const headers={'Access-Control-Allow-Origin':app.origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST','Cache-Control':'private, no-store'};
     if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(u.pathname==='/auth/providers')return route.fulfill({status:200,headers,json:{providers:['google','discord']}});
     if(u.pathname==='/account/social/revoke'){calls.push('revoke');return route.fulfill({status:200,headers,json:{}});}
     if(u.pathname==='/account/social/action'){
       const action=request.postDataJSON().action;
       if(action==='profile.read')return route.fulfill({status:200,headers,json:{data:[{relationship:'self',id:'60000000-0000-4000-8000-000000000001',display_name:'Test player',handle:'fixture_handle',discoverable:true,accepts_requests:true}]}});
       return route.fulfill({status:200,headers,json:{data:[]}});
     }
     if(u.pathname.startsWith('/auth/'))calls.push('oauth');
     return route.fulfill({status:404,headers});
    }
    if(u.origin!==app.origin || !u.pathname.startsWith(app.pathname))return route.abort();
    if(u.pathname.endsWith('/installed-social/installed-ui/callback.mjs')){callbackScriptRequests++;return route.abort();}
    if(/(?:discord-mark|evercraft-logo-red)\.svg$|sign-in\.css$/.test(u.pathname)){brandedImageRequests++;return route.abort();}
    const file=path.resolve(root,u.pathname.slice(app.pathname.length)||'index.html');
    if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
    return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
   });
   const page=await context.newPage();page.setDefaultTimeout(16000);
   await page.goto(pageURL+'#/home',{waitUntil:'commit'});
   await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
   await page.waitForFunction(()=>document.querySelector('#home-greeting-name')?.textContent==='Test player');
   const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf);
   await page.locator('[data-a=drawer]').first().click();
   await page.getByRole('button',{name:/^sign out$/i}).click();
   await page.waitForURL(u=>u.hash==='#/signin');
   const google=page.getByRole('button',{name:'Continue with Google'});
   const discord=page.getByRole('button',{name:'Continue with Discord'});
   await google.waitFor();await discord.waitFor();
   assert.equal(await google.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(58, 58, 62)');
   assert.match(await google.evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/data:image\/png;base64,/);
   assert.equal(await discord.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(58, 58, 62)');
   assert.match(await discord.evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/data:image\/svg\+xml;base64,/);
   const mark=page.locator('.signin .ec-signin-brand[role="img"][aria-label="EverCraft"]');
   const artwork=mark.locator('img');
   assert.equal(await artwork.count(),2);
   for(const [i,filename] of ['evercraft-icon-small-red.svg','evercraft-wordmark-ivory.svg'].entries()){
    assert.equal(await artwork.nth(i).evaluate(async img=>{
     await img.decode();
     return img.naturalWidth>0?new URL(img.currentSrc).pathname.split('/').at(-1):'';
    }),filename);
   }
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf),saved);
   assert.deepEqual(await page.evaluate(()=>window.visibleSignInMissingMark),[]);
   await page.reload({waitUntil:'commit'});
   await discord.waitFor();
   assert.equal(new URL(page.url()).hash,'#/signin');
   if(process.env.EVERCRAFT_SIGNIN_PREVIEW&&device==='iPhone 13')await page.screenshot({path:process.env.EVERCRAFT_SIGNIN_PREVIEW,animations:'disabled'});
   const guest=page.getByRole('button',{name:'Continue as guest',exact:true});
   assert.equal(await guest.evaluate(b=>{
     const divider=b.previousElementSibling;
     return divider.textContent==='OR' && divider.previousElementSibling.dataset.oauthProvider==='discord'
       && b.getBoundingClientRect().bottom<=innerHeight && b.offsetWidth===divider.previousElementSibling.offsetWidth;
   }),true);
   await guest.click();
   await page.waitForURL(u=>u.hash==='#/home');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.name),'Sign-out keeps this fixture');
   assert.equal(calls.filter(x=>x==='revoke').length,1);
   assert.equal(calls.includes('oauth'),false);
   assert.equal(brandedImageRequests,0);
   assert.deepEqual(await page.evaluate(()=>window.visibleSignInMissingMark),[]);
   await page.locator('.home-masthead').waitFor();
   assert.equal(await page.evaluate(()=>window.EvercraftAccount.snapshot().state),'signed-out');
   assert.equal(await page.locator('#home-greeting-name').textContent(),'');
   const library=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
   const before=await library();
   await page.emulateMedia({reducedMotion:'no-preference'});
   // Exercise the real installed guest screens before the provider fixture returns.
   await page.evaluate(()=>location.hash='#/decks');
   await exerciseInstantPicker(page,'#dsort','Name','name');
   await page.evaluate(()=>location.hash='#/list/gandalf');
   await exerciseInstantPicker(page,'#deck-search-mode','In deck','find');
   assert.equal(await page.locator('#deck-quick-query').getAttribute('placeholder'),'Find in Deck');
   await page.locator('#deck-quick-query').blur();
   await page.evaluate(()=>location.hash='#/home');
   await page.locator('.home-masthead').waitFor();
   // Route departure must retire the previous picker; no card mutation.
   assert.equal(await page.locator('.ec-instant-picker-menu.is-open,.ec-instant-picker-shield:not([hidden])').count(),0);
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.cards),before.gandalf.cards);
   await page.emulateMedia({reducedMotion:'reduce'});
   const afterPicker=await library();
   console.log(device+': both picker menus reopened on eight immediate touchscreen cycles; selection and keyboard Escape passed.');
   // Simulate a successful provider return. No provider credentials or real account.
   await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({access:'b'.repeat(43),expires:Date.now()+120000})),key);
   for(let attempt=0;attempt<2;attempt++){
     await page.reload({waitUntil:'commit'});
     await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
     await page.locator('.home-masthead').waitFor();
     assert.deepEqual(await library(),afterPicker);
   }
   const callback=await context.newPage();
   await callback.goto(pageURL+'account-social-callback.html',{waitUntil:'domcontentloaded'});
   const heading=callback.locator('h1');
   await heading.waitFor({state:'attached'});
   const progress=await heading.evaluate(el=>{
     const visibility=()=>getComputedStyle(el).visibility;
     // The panel shares the progress delay; advance it alongside the heading.
     const panelAnimation=el.closest('main').getAnimations()[0];
     const timing=getComputedStyle(el).animationDelay;
     const animation=el.getAnimations()[0];
     if(!animation)return {timing};
     animation.pause();
     animation.currentTime=0;
     if(panelAnimation){panelAnimation.pause();panelAnimation.currentTime=0;}
     const before=visibility();
     animation.currentTime=800;
     if(panelAnimation)panelAnimation.finish();
     return {timing,before,after:visibility()};
   });
   assert.deepEqual(progress,{timing:'0.7s',before:'hidden',after:'visible'});
   const failure=await callback.locator('[role=status]').evaluate(el=>{
     el.textContent='Fixture return failure';
     return el.getClientRects().length&&getComputedStyle(el).visibility==='visible';
   });
   assert.equal(failure,true,'errors should not wait for progress text');
   assert.equal(await callback.locator('html').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(16, 16, 16)');
   assert.equal(await callback.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(16, 16, 16)');
   assert.equal(callbackScriptRequests,1,'callback should be dark even with its module blocked');
   await callback.close();
   console.log(device+': intentional sign-out opens the branded sign-in and local decks still work.');
   await context.close();
  }
 }finally{await browser.close()}
 // Account compatibility is part of the existing installed mobile check.
 // Use the same isolated synthetic-account fixture and the runner's browser;
 // no workflow permission, real account or production network is involved.
 const {spawnSync}=require('node:child_process');
 const account=spawnSync(process.execPath,[path.join(__dirname,'account-sync-classic-shell.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:240000,env:{...process.env,BROWSER:'chromium',
     CHROMIUM_PATH:process.env.EVERCRAFT_QA_CHROMIUM||process.env.CHROMIUM_PATH||''}
 });
 assert.equal(account.error,undefined,'account compatibility browser execution failed');
 assert.equal(account.status,0,'account compatibility browser regression failed');
 // Verify the exact ordinary bootstrap with independent synthetic broker
 // replies, not a manually imported mount or stale startup fixture.
 const mode=spawnSync(process.execPath,[path.join(__dirname,'account-sync-mode.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:90000,env:process.env
 });
 assert.equal(mode.error,undefined,'ordinary release-mode browser execution failed');
 assert.equal(mode.status,0,'ordinary verified mode transition regression failed');
 const banner=spawnSync(process.execPath,[path.join(__dirname,'account-sync-real-banner.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:
     process.env.EVERCRAFT_ACCOUNT_QA_ENGINE||(process.env.EVERCRAFT_SIGNIN_DEVICE==='iPhone 13'?'webkit':'chromium')}
 });
 assert.equal(banner.error,undefined,'signed-in sync banner browser execution failed');
 assert.equal(banner.status,0,'signed-in sync banner browser regression failed');
 const startup=spawnSync(process.execPath,[path.join(__dirname,'account-startup-home-shell.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:
     process.env.EVERCRAFT_ACCOUNT_QA_ENGINE||(process.env.EVERCRAFT_SIGNIN_DEVICE==='iPhone 13'?'webkit':'chromium')}
 });
 assert.equal(startup.error,undefined,'signed-in startup browser execution failed');
 assert.equal(startup.status,0,'signed-in startup browser regression failed');
 const reloadReads=spawnSync(process.execPath,[path.join(__dirname,'account-reload-parallel-reads.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:
     process.env.EVERCRAFT_ACCOUNT_QA_ENGINE||(process.env.EVERCRAFT_SIGNIN_DEVICE==='iPhone 13'?'webkit':'chromium')}
 });
 assert.equal(reloadReads.error,undefined,'signed-in reload reads browser execution failed');
 assert.equal(reloadReads.status,0,'signed-in reload parallel reads regression failed');
 const libraryFlash=spawnSync(process.execPath,[path.join(__dirname,'account-library-sample-flash.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:
     process.env.EVERCRAFT_ACCOUNT_QA_ENGINE||(process.env.EVERCRAFT_SIGNIN_DEVICE==='iPhone 13'?'webkit':'chromium')}
 });
 assert.equal(libraryFlash.error,undefined,'signed-in Library sample flash browser execution failed');
 assert.equal(libraryFlash.status,0,'signed-in Library sample flash regression failed');
 // Mandatory cross-engine overlay behavior, using the browser already installed
 // by the existing mobile job. No new workflow, schedule, account, or release gate.
 const engine=process.env.EVERCRAFT_ACCOUNT_QA_ENGINE||
   (process.env.EVERCRAFT_SIGNIN_DEVICE==='iPhone 13'?'webkit':'chromium');
 assert(['webkit','chromium'].includes(engine),'invalid protected overlay engine');
 // Home layout acceptance uses the same already-installed mobile engines.
 // These are isolated guest fixtures; no new workflow or service is needed.
 // Run before the other independent journeys so their failures do not hide
 // a Home regression. The existing overlay, motion and Library suites below
 // keep their original invocations and acceptance thresholds.
 const homeChecks=[
   {suite:'home-responsive.browser.cjs',width:engine==='webkit'?'320':'390'},
   {suite:'home-responsive.browser.cjs',width:engine==='webkit'?'390':'430'},
   {suite:'home-responsive.browser.cjs',width:engine==='webkit'?'430':'768'}
 ];
 for(const {suite,width} of homeChecks){
   const result=spawnSync(process.execPath,[path.join(__dirname,suite)],{
     cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:engine,EVERCRAFT_QA_WIDTH:width}
   });
   assert.equal(result.error,undefined,suite+' Home execution failed at '+width);
   assert.equal(result.status,0,suite+' Home regression failed on '+engine+' at '+width);
 }
 await verifyPickerRaster(engine);
 for(const suite of ['home-expansion-link.browser.cjs','overlay-interruption.browser.cjs','shared-sheet-exit-lifecycle.browser.cjs','viewer-shared-transition.browser.cjs','decklist-viewer-backdrop.browser.cjs','interaction-scroll-pacing.browser.cjs','scroll-indicator-work.browser.cjs','static-browse-rim.browser.cjs','static-library-material.browser.cjs','library-responsive.browser.cjs','artwork-profile-readiness.browser.cjs']){
   const result=spawnSync(process.execPath,[path.join(__dirname,suite)],{
     cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:engine,...(suite==='library-responsive.browser.cjs'?{EVERCRAFT_QA_WIDTH:engine==='webkit'?'320':'390'}:{})}
   });
   assert.equal(result.error,undefined,suite+' execution failed');
   assert.equal(result.status,0,suite+' regression failed on '+engine);
 }
 // Default/legacy callers still run every registered case here. Only the
 // protected reusable workflow passes this explicit mode, and its existing
 // mobile aggregate then requires the separate exact-ref registry job.
 // The workflow change's own PR is tested both ways: old trusted main runs
 // the full legacy invocation, candidate-YAML validation runs the new join.
 if(!(process.argv.length===3&&process.argv[2]==='--required-registry-shard')){
   const additions=spawnSync(process.execPath,[path.join(root,'.github/release/run-mobile-regressions.mjs')],{
     cwd:root,stdio:'inherit',timeout:engine==='webkit'?720000:360000,env:{...process.env,EVERCRAFT_QA_ENGINE:engine}
   });
   assert.equal(additions.error,undefined,'append-only mobile regression execution failed');
   assert.equal(additions.status,0,'append-only mobile regression failed on '+engine);
 }else console.log('Registry runs in separate mandatory exact-ref mobile job; this result alone is not mobile acceptance.');
})().catch(e=>{console.error(e);process.exitCode=1});
