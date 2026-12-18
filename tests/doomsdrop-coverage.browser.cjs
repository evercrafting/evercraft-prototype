const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const fixture=require('./fixtures/doomsdrop-exact-printing-feed.json');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const bundled=require('../feed5.json');
const older=fixture.prints.map((row,i)=>Object.assign(row.slice(),{
 3:String(9900+i),4:'2026-11-03',8:'b1111111-1111-4111-8111-'+String(i+1).padStart(12,'0')
}));
const feed={...bundled,prints:[...older,...fixture.prints].reverse()};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/feed5.json'?JSON.stringify(feed):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(context,'Doomsdrop QA',{prefs:{cxView:'printings'},decks:{}});
  const origin=new URL(host.base).origin;
  await context.route(url=>url.origin!==origin,r=>{
    const url=new URL(r.request().url());
    if(url.hostname==='cards.scryfall.io')return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="146" height="204"><rect width="146" height="204" fill="white"/></svg>'});
    return r.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(13000);
  await page.clock.setFixedTime(new Date('2026-12-16T18:30:00Z'));
  await page.goto(host.base+'#/new/printings',{waitUntil:'domcontentloaded'});
  const section=page.locator('.magic-printing-results');
  const attributes=async list=> (await list.locator('[data-magic-printing-exact]').evaluateAll(nodes=>nodes.map(n=>n.dataset.magicPrintingExact)));
  await section.locator('.directory-card').first().waitFor();
  const expected=fixture.prints.map(r=>r[8]).sort();
  const ids=await attributes(section);
  assert.deepEqual(ids.slice(0,17).sort(),expected);
  assert.equal(ids.length,18);
  const mode=page.getByRole('button',{name:'Fits my decks',exact:true});
  assert.equal(await mode.getAttribute('aria-pressed'),'false');
  await mode.click();
  await page.getByText('No matching new printings.',{exact:true}).waitFor();
  await mode.click();
  await section.locator('.directory-card').first().waitFor();
  const load=page.getByRole('button',{name:'Load more cards'});
  if(await load.count())await load.evaluate(button=>button.click());
  await page.waitForFunction(()=>document.querySelectorAll('.magic-printing-results [data-magic-printing-exact]').length===34);
  assert.equal(new Set(await attributes(section)).size,34);
  const exact=section.locator('[data-magic-printing-exact="'+fixture.prints[0][8]+'"]');
  await exact.evaluate(el=>el.click());
  await page.locator('.directory-card-detail').waitFor();
  assert.match(await page.locator('#cdfin').innerText(),/2583/);
  await page.goto(host.base+'#/cards',{waitUntil:'domcontentloaded'});
  const directory=page.locator('.directory-section .directory-results');
  await directory.locator('.directory-card').first().waitFor();
  assert.equal(await directory.locator('.directory-card').count(),12);
  await page.getByRole('button',{name:'See all',exact:true}).evaluate(el=>el.click());
  await page.waitForFunction(()=>document.querySelectorAll('.directory-section [data-directory-exact]').length===34);
  assert.deepEqual((await directory.locator('[data-directory-exact]').evaluateAll(nodes=>nodes.map(n=>n.dataset.directoryExact))).slice(0,17).sort(),expected);
  console.log((wk?'WebKit':'Chromium')+' PASS: 17 Doomsdrop newest, all 34 across pages, optional filter, exact #2583 viewer, both entry points');
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
