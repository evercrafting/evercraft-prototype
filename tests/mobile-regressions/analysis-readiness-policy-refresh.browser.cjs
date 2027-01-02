const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 let release=()=>{};
 try{
  const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],serviceWorkers:'block'});
  await useLocalLibrary(ctx,'Analysis policy refresh QA');
  const fixture=await commanderBrowserFixture();
  const policy=()=>{let open;const wait=new Promise(r=>open=r);release=open;return wait;};
  let gate=policy();
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
   if(url.origin===new URL(host.base).origin){
    if(url.pathname==='/commander-policy/v1/pages-commander-runtime-v1.mjs')await gate;
    return route.continue();
   }
   if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
   return route.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
  });
  const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(e.message));
  const button=()=>p.getByRole('button',{name:'Analyze deck',exact:true});

  await p.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
  await button().waitFor();
  const first=await button().elementHandle();
  assert.equal(await p.locator('[data-commander-target-panel]').count(),0,'policy has not rendered yet');
  await p.evaluate(()=>{
  window.qaPolicyRedraw=false;
  const main=document.querySelector('main.analysis-screen.deck-readiness-screen');
  const observer=new MutationObserver(()=>{
   if(!main.isConnected&&document.querySelector('main.analysis-screen.deck-readiness-screen')){
    window.qaPolicyRedraw=true;observer.disconnect();
   }
  });
  observer.observe(main.parentElement,{childList:true});
 });
 release();
  await p.waitForFunction(()=>window.qaPolicyRedraw===true);
 assert.equal(await p.locator('[data-commander-target-panel]').count(),0,'locked Analysis stays clear of extra panels');
  assert.equal(await first.evaluate(el=>el.isConnected&&el===document.querySelector('#ovan')),true,
   'late Commander policy keeps the unchanged Analyze deck button');
  assert.equal(await p.locator('#ovan').count(),1);
  await button().tap();
  await p.locator('#analysis-completion').getByText('Analysis ready').waitFor({state:'attached',timeout:60000});
  assert.equal(await first.evaluate(el=>el.isConnected),false,'completed analysis removes the initial action');

  // A different deck's direct route must still render its own readiness screen.
  gate=policy();
  await p.goto(host.base+'?second#/analysis/kaalia',{waitUntil:'domcontentloaded'});
  await p.locator('.deck-readiness[data-readiness-deck="kaalia"]').waitFor();
  await p.evaluate(()=>{
  window.qaPolicyRedraw=false;
  const main=document.querySelector('main.analysis-screen.deck-readiness-screen');
  const observer=new MutationObserver(()=>{
   if(!main.isConnected&&document.querySelector('main.analysis-screen.deck-readiness-screen')){
    window.qaPolicyRedraw=true;observer.disconnect();
   }
  });
  observer.observe(main.parentElement,{childList:true});
 });
 release();
  await p.waitForFunction(()=>window.qaPolicyRedraw===true);
 assert.equal(await p.locator('[data-commander-target-panel]').count(),0,'locked Analysis stays clear of extra panels');
  assert.equal(await p.locator('.deck-readiness').getAttribute('data-readiness-deck'),'kaalia');

  await p.evaluate(()=>{location.hash='#/analysis/gisa';});
  await p.locator('main.analysis-screen.analysis-compact').waitFor();
  assert.equal(await button().count(),0,'saved analysis does not restore the old initial action');
  assert.deepEqual(errors,[]);
  console.log('PASS Analysis readiness keeps unchanged Analyze action across delayed Commander policy');
 }finally{release();await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
