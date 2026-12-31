const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(context,'Synergy header QA');
  const fixture=await commanderBrowserFixture();
  await context.route('**/*',route=>{
   const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
   if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
   if(url.origin===new URL(host.base).origin)return route.continue();
   return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
  });
  const page=await context.newPage();
  await page.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Analyze deck',exact:true}).tap();
  await page.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:60000});
  await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();
  const screen=page.locator('main.synergy-screen'),bar=page.locator('#app > .bar'),glass=page.locator('#app > .primary-header-frost');
  const tiles=page.locator('.synergy-results [data-synergy-name]');
  await tiles.first().waitFor({timeout:60000});
  assert.equal(await page.locator('#synergy-role-filter').inputValue(),'');
  assert.equal(await page.getByRole('button',{name:'Combos',exact:true}).count(),0);
  assert.equal(await bar.getAttribute('data-shell-chrome'),'deck','retain compact deck safe-area geometry');
  assert.equal(await glass.count(),1,'reuse the single shared navigation paint plane');
  await glass.evaluate(el=>{window.synergyHeaderMaterial=el});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await screen.evaluate(el=>{el.scrollTop=0});
  const header=await bar.boundingBox();
  const grid=page.getByRole('button',{name:'Switch to grid view'});
  const controls=page.locator('.synergy-controls'),menu=page.locator('.ec-instant-picker-menu');
  const tile=await tiles.first().elementHandle(),toolbarBefore=await controls.boundingBox(),gridBefore=await grid.boundingBox();
  const probe=await grid.evaluate(button=>{
    button.click();
    const panel=document.querySelector('.ec-instant-picker-menu');
    const animation=panel?.getAnimations().find(a=>a.effect?.getKeyframes);
    return {open:button.getAttribute('aria-expanded'),origin:panel?.style.transformOrigin,frames:animation?.effect.getKeyframes()};
  });
  assert.equal(probe.open,'true','the picker accepts input immediately');
  assert.match(probe.origin,/right/,'animate from the nearby corner without stretching the menu');
  assert(probe.frames?.length>=2,'normal motion retains a real entrance');
  assert(probe.frames.every(f=>!('borderRadius' in f)&&!('width' in f)&&!('height' in f)),'the live glass radius and bounds never animate');
  await page.keyboard.press('Escape');
  await menu.waitFor({state:'detached'});
  for(let repeat=0;repeat<3;repeat++){
    await grid.tap();
    await menu.waitFor({state:'visible'});
    assert.equal(await grid.getAttribute('aria-expanded'),'true');
    assert.ok(await glass.evaluate(el=>el===window.synergyHeaderMaterial),'opening the compact picker preserves the mounted header material');
    // Tap outside while the menu is still opening or settled.
    await page.touchscreen.tap(10,100);
    await menu.waitFor({state:'detached'});
    assert.equal(await grid.getAttribute('aria-expanded'),'false');
    assert.ok(await glass.evaluate(el=>el===window.synergyHeaderMaterial),'closing the compact picker preserves the mounted header material');
    assert(await tile.evaluate(el=>el.isConnected),'opening and closing the picker cannot remount artwork');
    for(const [before,after] of [[toolbarBefore,await controls.boundingBox()],[gridBefore,await grid.boundingBox()]]){
      for(const key of ['x','y','width','height'])assert(Math.abs(before[key]-after[key])<=1,'stable picker control '+key);
    }
  }
  for(const [position,dismiss] of [[0,'button'],[3,'back']]){
   const tile=tiles.nth(position);
   await tile.scrollIntoViewIfNeeded();
   if(position===3){
    await screen.evaluate(el=>{if(el.scrollTop<5)el.scrollTop=160});
    await page.waitForFunction(()=>document.querySelector('#app>.bar')?.classList.contains('scrolled'));
    assert.equal(await glass.evaluate(el=>getComputedStyle(el).display),'block');
   }
   const scrollBefore=await screen.evaluate(el=>el.scrollTop);
   await tile.tap();
   const viewer=page.getByRole('dialog',{name:'Card viewer'});
   await viewer.waitFor();
   assert.ok(await glass.evaluate(el=>el===window.synergyHeaderMaterial),'opening preserves the same navigation material, not a solid-black replacement');
   if(dismiss==='button')await page.getByRole('button',{name:'Close and return'}).tap();else await page.goBack();
   await viewer.waitFor({state:'detached'});
   assert.ok(await glass.evaluate(el=>el===window.synergyHeaderMaterial),'dismissal must not remount or flash the navigation material');
   const current=await bar.boundingBox();
   for(const key of ['x','y','width','height'])assert.ok(Math.abs(header[key]-current[key])<=1,'stable header '+key);
   assert.ok(Math.abs(await screen.evaluate(el=>el.scrollTop)-scrollBefore)<4,'preserve exact scroll');
   assert.equal(await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).isVisible(),true);
  }
  await context.close();
 }finally{await browser.close();await host.close()}
 console.log('Synergy: single discovery feed, shared compact nav material, repeated card open/close and scroll restoration PASS');
})().catch(error=>{console.error(error);process.exit(1)});
