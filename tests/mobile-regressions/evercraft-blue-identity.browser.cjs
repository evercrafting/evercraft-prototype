// Permanent owner identity guard. The ordinary app adopts exact #ADB1B5;
// Deck Edit retains its pre-identity palette even in body-mounted sheets.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine),'choose the actual mobile engine');
const brand='rgb(173, 177, 181)',white='rgb(19, 19, 19)';
const legacy='rgb(128, 179, 228)',off='rgb(37, 39, 42)';
const previousCss=process.env.EVERCRAFT_BLUE_PREVIOUS_CSS;
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const origin=new URL(host.base).origin;
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  async function visit(usePrevious=false){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   await useLocalLibrary(ctx,'EverCraft Silver White QA');
   await ctx.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin!==origin)return r.abort();
    if(usePrevious&&u.pathname.endsWith('/styles.css'))return r.fulfill({contentType:'text/css',body:fs.readFileSync(previousCss)});
    return r.continue();
   });
   const p=await ctx.newPage();
   p.setDefaultTimeout(20000);
   return {ctx,p};
  }
  const colors=l=>l.evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,image:s.backgroundImage,ink:s.color,border:s.borderTopColor,outline:s.outlineColor,shadow:s.boxShadow,width:s.width,height:s.height};});
  const vars=p=>p.evaluate(()=>{
   const s=getComputedStyle(document.body),root=getComputedStyle(document.documentElement);
   return {brand:root.getPropertyValue('--ec-brand-silver').trim(),info:s.getPropertyValue('--ec-state-info').trim(),neutral:s.getPropertyValue('--ec-state-neutral').trim(),focus:s.getPropertyValue('--ec-input-focus').trim(),chrome:s.getPropertyValue('--chrome-accent').trim(),data:root.getPropertyValue('--ec-data-series-blue').trim()};
  });
  const snapshot=async p=>{
   await p.goto(host.base+'#/list/gisa',{waitUntil:'domcontentloaded'});
   const list=p.locator('#listmain');await list.waitFor();
   const result={};
   for(const selector of ['#listmain','.decklist-find','.decklist-options','#jump button.on','#capnav a.on']){
    const l=p.locator(selector).first();await l.waitFor();result[selector]=await colors(l);
   }
   const options=p.getByRole('button',{name:'Decklist options',exact:true});
   await options.tap();
   const sheet=p.locator('.decklist-option-content').first();await sheet.waitFor();
   result.sheet=await colors(sheet);
   result.selected=await colors(sheet.locator('button[aria-pressed=true]').first());
   result.context=await vars(p);
   return result;
  };
  const {ctx,p}=await visit();
  try{
   await p.goto(host.base+'#/home',{waitUntil:'domcontentloaded'});
   const home=await vars(p);assert.equal(home.brand,'#adb1b5');assert.equal(home.info,'#adb1b5');
   assert.equal(home.focus,'#dedfe1');assert.equal(home.data,'#80b3e4');assert.equal(home.chrome,'#e8e2d7');
   const bell=p.locator('.notify-dot').first();await bell.waitFor({state:'attached'});
   assert.equal((await colors(bell)).background,legacy);
   await p.goto(host.base+'#/settings/deck');
   const budget=p.getByRole('radio',{name:'$20',exact:true});await budget.waitFor({state:'attached'});
   await budget.check();
   const segment=budget.locator('xpath=following-sibling::span');
   assert.equal((await colors(segment)).background,brand);assert.equal((await colors(segment)).image.replace("180deg, ",""),'linear-gradient(rgb(236, 236, 238), rgb(173, 177, 181))');assert.equal((await colors(segment)).ink,white);
   const toggle=p.getByRole('switch',{name:'Exclude infinite combos'});
   await toggle.check();assert.equal((await colors(toggle)).background,brand);assert.equal((await colors(toggle)).image.replace("180deg, ",""),'linear-gradient(rgb(236, 236, 238), rgb(173, 177, 181))');assert.equal(await toggle.evaluate(e=>getComputedStyle(e,'::before').backgroundColor),'rgb(19, 19, 19)');
   await toggle.uncheck();assert.equal((await colors(toggle)).background,off);
   assert.equal(await toggle.evaluate(e=>getComputedStyle(e,'::before').backgroundColor),'rgb(248, 244, 235)');
   const deck=await snapshot(p);
   assert.equal(deck.context.info,'#80b3e4','Deck Edit keeps legacy interaction color');
   assert.equal(deck.context.neutral,'#3d3d3d','Deck Edit keeps its exact inactive paint');
   assert.equal(deck.context.focus,'#8ec2e6','Deck Edit focus color unchanged');
   assert.equal(deck.context.chrome,home.chrome,'no Commander/champagne tint change');
   if(previousCss){
    const prior=await visit(true);
    try{
     const old=await snapshot(prior.p);
     const {context:before,...oldPaint}=old,{context:after,...newPaint}=deck;
     assert.deepEqual(newPaint,oldPaint,'real Deck Edit UI and portal computed paint and dimensions match exact verified baseline');
     assert.deepEqual([after.info,after.neutral,after.focus,after.chrome],[before.info,before.neutral,before.focus,before.chrome]);
    }finally{await prior.ctx.close();}
   }
   await p.goto(host.base+'#/settings/deck');
   await budget.waitFor({state:'attached'});assert.equal((await vars(p)).info,'#adb1b5','Deck Edit scope cannot leak outside route');assert.equal((await colors(segment)).background,brand);
   console.log(engine+': exact EverCraft Silver White, readable ink, actual switches/preferences and Deck Edit route/portal palette preserved'+(previousCss?' against exact previous CSS':'')+' PASS');
  }finally{await ctx.close()}
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
