const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'no-preference'});
  await useLocalLibrary(ctx,'Synergy interaction QA');
  await ctx.route('**/*',route=>{
   const url=new URL(route.request().url());
   // Deliberately unavailable policy retains real mechanical matches and the
   // read-only card detail. Supply only a deterministic decoded artwork fixture.
   if(url.origin===new URL(host.base).origin)return route.continue();
   if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="488" height="680"><rect width="488" height="680" fill="#334455"/></svg>'});
   return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
  });
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
  await p.getByRole('button',{name:'Analyze deck',exact:true}).tap();
  await p.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:60000});
  await p.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();
  const tiles=p.locator('.synergy-provisional-results [data-synergy-name]'),screen=p.locator('main.synergy-screen');
  await tiles.first().waitFor({timeout:60000});
  const trigger=p.locator('#synergy-role-filter-trigger'),field=p.locator('#synergy-role-filter'),menu=p.locator('.ec-instant-picker-menu');
  assert.equal(await field.evaluate(el=>getComputedStyle(el).pointerEvents),'none','native select must not receive touch');
  for(let repeat=0;repeat<3;repeat++){
   const anchor=await trigger.boundingBox();
   await p.evaluate(()=>{
    window.pickerFirstPaint=null;
    const observer=new MutationObserver(()=>{
     const panel=document.querySelector('.ec-instant-picker-menu.is-open');
     if(!panel)return;
     observer.disconnect();
     window.pickerFirstPaint={left:parseFloat(panel.style.left),top:parseFloat(panel.style.top),width:panel.offsetWidth,height:panel.offsetHeight};
    });
    observer.observe(document.body,{childList:true,subtree:true});
   });
   await trigger.tap();await menu.waitFor();
   const pose=await p.waitForFunction(()=>window.pickerFirstPaint).then(h=>h.jsonValue());
   assert(pose.left>=7&&pose.top>=7&&pose.left+pose.width<=383&&pose.top+pose.height<=837,'first paint is entirely within the viewport');
   assert(pose.top>=anchor.y+anchor.height||pose.top+pose.height<=anchor.y,'first paint is anchored above or below, not at the screen corner');
   await p.touchscreen.tap(10,100);
   // The outline must be absent immediately, not only after the exit settles.
   assert.equal(await trigger.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
   await menu.waitFor({state:'detached'});
   assert.equal(await trigger.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
   assert.deepEqual(await trigger.boundingBox(),anchor);
  }
  await trigger.focus();await trigger.press('ArrowDown');await menu.waitFor();
  await p.keyboard.press('Escape');await menu.waitFor({state:'detached'});
  assert.equal(await trigger.evaluate(el=>el===document.activeElement),true,'keyboard focus returns to the trigger');
  assert.notEqual(await trigger.evaluate(el=>getComputedStyle(el).outlineStyle),'none','keyboard retains a visible focus indicator');
  const first=tiles.first(),name=await first.getAttribute('data-synergy-name');
  await first.locator('img').first().evaluate(img=>img.decode().catch(()=>{}));
  await first.scrollIntoViewIfNeeded();
  const y=await screen.evaluate(el=>el.scrollTop);
  await first.tap();
  const detail=p.locator('.viewer.synergy-card-viewer[data-synergy-standalone]');
  await detail.waitFor();
  assert(await detail.evaluate(el=>el.classList.contains('decklist-shared-viewer')),'reuse the shared Deck Edit detail presentation');
  assert.equal(await p.locator('.synergy-account-sheet').count(),0,'catalog readiness never switches the layout');
  assert.equal(await detail.locator('[data-inc],[data-dec],[data-print],[data-a=remove],[data-a=keepone],[data-a=card-quick-open]').count(),0,'provisional matches stay read-only');
  assert.doesNotMatch(await detail.innerText(),/read-only mechanical match|Why it fits/i,'Synergy viewer uses the clean Deck Edit layout without extra disclaimer text');
  const art=detail.locator('.slot:not(.side)[aria-hidden="false"] img.hi.on');
  await art.waitFor();
  await art.evaluate(img=>img.decode());
  const cardName=await art.getAttribute('alt');
  await detail.locator('.slot:not(.side)[aria-hidden="false"] .slide').tap();
  const full=p.locator('.lb[role=dialog]');
  await full.waitFor();
  assert.equal(await full.getAttribute('data-shared-decklist'),'','reuse the shared fullscreen artwork flight');
  assert.match(await full.getAttribute('aria-label'),/Enlarged card:/);
  await full.getByRole('button',{name:'Close enlarged card'}).tap();
  await full.waitFor({state:'detached'});
  assert(await detail.isVisible(),'close returns to the same read-only detail');
  assert.equal(await art.getAttribute('alt'),cardName);
  assert(await art.evaluate(img=>img.complete&&img.naturalWidth>0),'returned artwork already decoded');
  assert.equal(await p.locator('.lb,.discovery-shared-flight,.decklist-shared-flight').count(),0,'no fullscreen or transient raster survives close');
  await detail.getByRole('button',{name:'Close and return',exact:true}).tap();
  await detail.waitFor({state:'detached'});
  assert.equal(await first.getAttribute('data-synergy-name'),name);
  assert(Math.abs(await screen.evaluate(el=>el.scrollTop)-y)<4,'return to the same list offset');
  assert.deepEqual(errors,[]);
  await ctx.close();
 }finally{await browser.close();await host.close()}
 console.log('Synergy picker: first-paint anchor, pointer/keyboard focus, shared detail/artwork return PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
