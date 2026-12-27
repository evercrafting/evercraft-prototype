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
  await page.getByRole('link',{name:'Explore Synergy'}).tap();
  const screen=page.locator('main.synergy-screen'),bar=page.locator('#app > .bar'),glass=page.locator('#app > .primary-header-frost');
  const tiles=page.locator('.synergy-results [data-synergy-name]');
  await tiles.first().waitFor({timeout:60000});
  assert.equal((await page.getByRole('button',{name:'Whole deck',exact:true}).innerText()).trim(),'Deck');
  assert.equal((await page.getByRole('button',{name:'Commander',exact:true}).innerText()).trim(),'Commander');
  assert.equal(await bar.getAttribute('data-shell-chrome'),'deck','retain compact deck safe-area geometry');
  assert.equal(await glass.count(),1,'reuse the single shared navigation paint plane');
  await glass.evaluate(el=>{window.synergyHeaderMaterial=el});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await screen.evaluate(el=>{el.scrollTop=0});
  const header=await bar.boundingBox();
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
 console.log('Synergy: Deck label, shared compact nav material, repeated card open/close and scroll restoration PASS');
})().catch(error=>{console.error(error);process.exit(1)});
