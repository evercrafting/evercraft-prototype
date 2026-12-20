const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('./support/local-home-screen.cjs');
const {localDenyProxy,stripNetworkHints}=require('./support/profile-deny-proxy.cjs');
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(n,b)=>n==='/index.html'?stripNetworkHints(b.toString()):b});
 const deny=await localDenyProxy(),proxy={...deny.proxy,bypass:'127.0.0.1,localhost'};
 let browser;
 try {
  browser=await(wk?webkit.launch({proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
  const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:wk?390:412,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(ctx,'Analysis history QA');
  await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  await page.goto(host.base+'#/analysis/gandalf');
  await page.getByRole('button',{name:'Analyze deck',exact:true}).click();
  await page.locator('#analysis-history').waitFor();
  await page.evaluate(()=>{
   const s=JSON.parse(localStorage.ec5),d=s.decks.gandalf;
   const run=d.runs.filter(x=>x.manual).at(-1);
   if(!run?.engine?.scoreEvidence?.version||run.incomplete)throw Error('Expected complete model-backed fixture');
   d.runs.splice(d.runs.lastIndexOf(run),0,{...run,at:run.at-60000,score:Math.max(0,run.score-3)});
   localStorage.ec5=JSON.stringify(s);
  });
  await page.reload();
  const history=page.locator('#analysis-history');
  await history.getByText('Latest analysis').waitFor();
  const detail=history.locator('.analysis-past-runs');
  const previous=detail.getByText(/^Latest:/);
  assert.equal(await previous.count(),1);
  assert.equal(await previous.isVisible(),false);
  assert.equal(await page.locator('#anrating').isVisible(),true);
  const summary=detail.locator('summary');
  await summary.focus();await page.keyboard.press('Space');
  await previous.waitFor();
  assert.equal(await detail.getAttribute('open'),'');
  assert.match(await previous.innerText(),/^Latest: \d+\.\d · Prior score: \d+\.\d$/);
  await history.scrollIntoViewIfNeeded();
  if(process.env.SHOTS)await history.screenshot({path:process.env.SHOTS+'/'+(wk?'webkit':'chromium')+'-history.png'});
  await page.keyboard.press('Space');
  assert.equal(await previous.isVisible(),false);
  const combo=page.locator('#combos .analysis-combo-summary');
  assert.match(await combo.innerText(),/No known combos detected/);
  console.log((wk?'WebKit':'Chromium')+' neutral latest and prior score, native keyboard disclosure and empty combo copy PASS');
 }finally{await browser?.close();await host.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
