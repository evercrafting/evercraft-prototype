// An isolated analyzed roster remains useful when the current catalog/rules
// receipt is inaccessible; restoring the real test transport unlocks discovery.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
(async()=>{
 const {rankOwnedDeckSynergies}=await import('../../synergy-intelligence.mjs');
 const card=(n,tl,ot)=>({n,tl,ot,oid:n});
 const commander=card('Test General','Legendary Creature — Human','Whenever you create one or more tokens, draw a card.');
 const maker=card('Maker','Creature — Human','When Maker enters, create two 1/1 white Soldier creature tokens.');
 const rows=rankOwnedDeckSynergies([{card:commander,commander:true},{card:maker}]);
 assert(rows.some(row=>row.name==='Maker'&&row.commanderFit&&row.evidence.every(e=>e.partner!==row.name)));
 assert.deepEqual(rankOwnedDeckSynergies([{card:maker}]),[],'a card cannot provide its own partner');
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(context,'Synergy continuity QA');
  const fixture=await commanderBrowserFixture();
  let ready=false;
  await context.route('**/*',route=>{
   const url=new URL(route.request().url()),payload=ready&&fixture.routes.get(url.href);
   if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
   if(url.origin===new URL(host.base).origin)return route.continue();
   return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Analyze deck',exact:true}).tap();
  await page.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:60000});
  await page.getByRole('link',{name:'Explore Synergy'}).tap();
  const fallback=page.locator('.synergy-owned-fallback [data-card]');
  await fallback.first().waitFor({timeout:30000});
  assert.equal(await page.getByText('How matches are found',{exact:true}).count(),0);
  assert.equal(await page.locator('.synergy-results [data-synergy-name]').count(),0,'no unverified catalog recommendations');
  const snapshot=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
  const names=await fallback.evaluateAll(els=>els.map(el=>el.dataset.card));
  assert(names.every(id=>snapshot.cards[id]>0),'fallback shows only saved deck cards');
  await page.getByRole('button',{name:'Commander',exact:true}).tap();
  await fallback.first().waitFor();
  await page.getByRole('button',{name:'Whole deck',exact:true}).tap();
  await page.getByRole('button',{name:'Switch to list view'}).tap();
  assert.match(await fallback.first().innerText(),/Provides|Benefits/);
  await page.getByText('Current card or rules data is unavailable.',{exact:false}).waitFor({timeout:20000});
  ready=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await page.locator('.synergy-results [data-synergy-name]').first().waitFor({timeout:60000});
  assert.equal(await fallback.count(),0,'verified discovery replaces the local fallback');
  const after=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa);
  assert.deepEqual(after.runs,snapshot.runs);assert.deepEqual(after.cards,snapshot.cards);
  assert.deepEqual(errors,[]);
  await context.close();
 }finally{await browser.close();await host.close()}
 console.log('Analyzed deck synergy fallback and verified recovery passed');
})().catch(error=>{console.error(error);process.exit(1)});
