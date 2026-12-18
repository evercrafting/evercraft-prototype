const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const bundled=require('../feed5.json'),original=require('./fixtures/doomsdrop-exact-printing-feed.json');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/feed5.json'?JSON.stringify({...bundled,prints:[]}):bytes});
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],serviceWorkers:'block',reducedMotion:'reduce'});
  let value={schema:1,asOf:original.date,printingCoverageDays:45,previews:[],prints:original.prints};
  let calls=0;
  await useLocalLibrary(context,'Cache QA',{decks:{}});
  await context.route(url=>url.origin!==new URL(host.base).origin,r=>{
    const u=new URL(r.request().url());
    if(u.hostname==='raw.githubusercontent.com'&&u.pathname.endsWith('/card-data/releases.json')){
      calls++;
      if(value)return r.fulfill({json:value,headers:{'Access-Control-Allow-Origin':'*'}});
    }
    return r.abort();
  });
  await context.addInitScript(()=>{const open=CacheStorage.prototype.open;CacheStorage.prototype.open=async function(name){if(name==='ec5-shared-printings-v1')await new Promise(r=>setTimeout(r,300));return open.call(this,name);};});
  const page=await context.newPage();page.setDefaultTimeout(20000);
  await page.clock.setFixedTime(new Date('2026-12-16T18:30:00Z'));
  const goto=async()=>{await page.goto(host.base+'#/new/printings',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelectorAll('[data-magic-printing-exact]').length===17);};
  await goto();
  await page.waitForFunction(()=>new Promise(resolve=>{
    const open=indexedDB.open('ec5-shared-printings-v1',1);
    open.onerror=()=>resolve(false);
    open.onsuccess=()=>{
      const db=open.result;
      if(!db.objectStoreNames.contains('snapshots')){db.close();resolve(false);return;}
      const t=db.transaction('snapshots','readonly'),r=t.objectStore('snapshots').get('latest');
      t.oncomplete=()=>{db.close();resolve(r.result?.prints?.length===17);};
    };
  }));
  value={...value,prints:value.prints.slice(0,10)};
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelectorAll('[data-magic-printing-exact]').length===17);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-magic-printing-exact]').count(),17);
  assert(calls>=2);
  value=null;
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelectorAll('[data-magic-printing-exact]').length===17);
  const keys=await page.locator('[data-magic-printing-exact]').evaluateAll(list=>list.map(x=>x.dataset.magicPrintingExact).sort());
  assert.deepEqual(keys,original.prints.map(row=>row[8]).sort());
  console.log((wk?'WebKit':'Chromium')+' PASS: partial feed and outage across reload keep exact 17-record snapshot.');
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
