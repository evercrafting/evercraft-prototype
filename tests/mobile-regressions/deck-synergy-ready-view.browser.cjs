// Protected ordinary mobile journey, separate from the existing ranking/viewer contract.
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
  await useLocalLibrary(context,'Synergy preload QA');
  const fixture=await commanderBrowserFixture();
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
    if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
    if(url.origin===new URL(host.base).origin)return route.continue();
    return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
  const preload=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith('/synergy-intelligence.mjs')&&response.ok(),{timeout:60000});
  await page.getByRole('button',{name:'Analyze deck',exact:true}).tap();
  await page.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:60000});
  await preload;
  assert.match(page.url(),/#\/analysis\/gisa/,'ranking module begins before Synergy is opened');
  await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();
  const tiles=page.locator('.synergy-results [data-synergy-name]');
  await tiles.first().waitFor({timeout:60000});
  assert.equal(await page.getByRole('button',{name:'Refresh synergies'}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Combos',exact:true}).count(),0);
  assert.equal(await page.locator('#synergy-role-filter').inputValue(),'');
  assert.match(await page.locator('.synergy-heading').innerText(),/Best Synergies/i);
  assert.match(await page.locator('#app > .bar').innerText(),/Ghoulcaller Gisa/i);
  const tile=await tiles.first().elementHandle();
  const grid=page.getByRole('button',{name:'Switch to grid view'});
  const screen=page.locator('main.synergy-screen');
  for(const [name,cols] of [['One column','1'],['Two columns','2'],['Compact grid','3']]){
    await grid.tap();
    await page.getByRole('menuitemradio',{name}).click();
    assert.equal(await screen.getAttribute('data-directory-grid-columns'),cols);
    assert.equal(await tile.evaluate(el=>el.isConnected),true,'density changes preserve mounted artwork/tiles');
    assert.equal(await screen.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  }
  await page.locator('#capin').getByRole('link',{name:'Analysis',exact:true}).tap();
  await page.locator('[data-a=analysis-deck-combos]').tap();
  await page.locator('.synergy-combo-results [data-combo-id]').first().waitFor();
   assert.match(await page.locator('.analysis-deck-combo-sheet .synergy-result-count').innerText(),/Reviewed setups in your deck/);
   assert.equal(await page.locator('.analysis-deck-combo-sheet').getByRole('button',{name:'Switch to list view'}).count(),0);
  assert.deepEqual(errors,[]);
  await context.close();
 }finally{await browser.close();await host.close()}
 console.log('Synergy pre-analysis navigation warmup and shared density controls passed');
})().catch(error=>{console.error(error);process.exit(1)});
