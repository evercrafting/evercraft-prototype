// Exercise a cold discovery request while actual owned interactions finish first.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>{
  if(name==='/index.html')return bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,'');
  if(name!=='/synergy-intelligence.mjs')return bytes;
  // Hold the real discovery ranker at its entry point, not the owned ranker.
  const source=bytes.toString(),pattern=/(export async function rankDeckSynergies\([^\n]+\) \{)/;
  assert.match(source,pattern);
  const owned='export function rankOwnedDeckSynergies(';
  assert(source.includes(owned));
  return source.replace(pattern,'$1\n  if(!globalThis.__qaSynergyRankEntered){globalThis.__qaSynergyRankEntered=true;await new Promise(resolve=>{globalThis.__qaReleaseSynergyRanking=resolve})}')
   .replace(owned,'function qaRankOwnedDeckSynergies(')+
   '\nexport function rankOwnedDeckSynergies(...args){const rows=qaRankOwnedDeckSynergies(...args);globalThis.__qaOwnedCount=rows.length;return rows;}';
 }});
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const context=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   await useLocalLibrary(context,'Synergy no owned flash QA');
   const fixture=await commanderBrowserFixture();
   await context.route('**/*',route=>{
    const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
    if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
    if(url.origin===new URL(host.base).origin)return route.continue();
    return route.fulfill({status:404,json:{},headers:{'access-control-allow-origin':'*'}});
   });
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.addInitScript(()=>{
    window.__qaOwnedFlashes=0;
    const forbidden='.synergy-screen .synergy-owned-fallback,.synergy-screen [data-synergy-owned]';
    const scan=node=>{if(node.nodeType===1&&(node.matches?.(forbidden)||node.querySelector?.(forbidden)))window.__qaOwnedFlashes++};
    new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)scan(node);if(document.querySelector(forbidden))window.__qaOwnedFlashes++}).observe(document,{childList:true,subtree:true});
   });
   await page.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'Analyze deck',exact:true}).tap();
   await page.getByText('Analysis ready',{exact:false}).first().waitFor({timeout:60000});
   await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();
   const screen=page.locator('.synergy-screen');
   await screen.waitFor();
   await page.waitForFunction(()=>typeof window.__qaReleaseSynergyRanking==='function',{},{timeout:60000});
   // Wait for the owned ranker itself to settle. No result count or saved-deck
   // tile may ever mount while the external ranker is blocked.
   await page.waitForFunction(()=>window.__qaOwnedCount>0);
   assert.equal(await screen.locator('.synergy-owned-fallback,[data-synergy-owned],.synergy-result-count').count(),0);
   assert.match(await screen.locator('.synergy-catalog-status').innerText(),/Finding|Checking/);
   assert.equal(await page.evaluate(()=>window.__qaOwnedFlashes),0);
   await page.evaluate(()=>window.__qaReleaseSynergyRanking());
   await screen.locator('.synergy-results [data-synergy-name]').first().waitFor({timeout:60000});
   assert.equal(await page.evaluate(()=>window.__qaOwnedFlashes),0);
   assert.equal(await screen.locator('[data-synergy-owned]').count(),0);
   await page.locator('#capin').getByRole('link',{name:'Overview',exact:true}).tap();
   await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap();
   await screen.locator('.synergy-results [data-synergy-name]').first().waitFor();
   assert.equal(await page.evaluate(()=>window.__qaOwnedFlashes),0);
   assert.deepEqual(errors,[]);
  }finally{await context.close()}
 }finally{await browser.close();await host.close()}
 console.log('Synergy pending, real ranking, and tab return never mount the owned-card grid');
})().catch(error=>{console.error(error);process.exitCode=1});
