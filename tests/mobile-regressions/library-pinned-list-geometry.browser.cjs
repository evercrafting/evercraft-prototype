// Real application analysis produces the scored fixture. No DOM-injected
// metadata, no production renderer instrumentation, no external writes.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const near=(a,b,msg)=>assert(Math.abs(a-b)<=1.5,msg+' '+a+' vs '+b);
const mx=r=>(r.left+r.right)/2,my=r=>(r.top+r.bottom)/2;
const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
const IDs=['featured-score','featured-draft','ordinary-score','ordinary-draft'];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const fx=await commanderBrowserFixture();
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  const device=devices[engine==='webkit'?'iPhone 13':'Pixel 7'],origin=new URL(host.base).origin;
  async function context(options,seed){
   const ctx=await browser.newContext({...options,serviceWorkers:'block',reducedMotion:'reduce'});
   await useLocalLibrary(ctx,'Library sizing QA',seed);
   await ctx.route('**/*',r=>{
    const u=new URL(r.request().url()),body=fx.routes.get(u.href);
    if(body)return r.fulfill({body,contentType:u.pathname.endsWith('/index.html')?'text/html':'application/json',headers:{'access-control-allow-origin':'*'}});
    if(u.origin===origin)return r.continue();
    if(r.request().resourceType()==='image'&&u.hostname==='cards.scryfall.io')return r.fulfill({path:path.join(process.cwd(),'img/ghoulcaller-gisa-art.webp'),contentType:'image/webp'});
    return r.fulfill({status:404,contentType:'application/json',body:'{}',headers:{'access-control-allow-origin':'*'}});
   });
   return ctx;
  }
  const mobile=await context({...device,viewport:{width:390,height:844}});
  let seed;
  try{
   const page=await mobile.newPage();page.setDefaultTimeout(15000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'Analyze deck',exact:true}).tap();
   await page.locator('main.analysis-compact').waitFor({timeout:60000});
   seed=await page.evaluate(ids=>{
    const state=JSON.parse(localStorage.ec5),base=state.decks.gisa;
    if(!base||!base.runs.some(r=>r.manual&&Number.isFinite(r.score)))throw Error('Actual saved assessment missing');
    const decks=Object.fromEntries(ids.map((id,i)=>{
     const draft=i%2===1;
     return [id,{...base,id,name:['Pinned score','Pinned draft','Regular score','Regular draft'][i],
      opened:Date.now()-i*1000,created:i+1,...draft?{kind:'built',status:'draft',cards:{[base.cmd[0]]:1},runs:[]}:{} }];
    }));
    return {...state,decks,pins:ids.slice(0,2)};
   },IDs);
   await page.evaluate(state=>localStorage.ec5=JSON.stringify(state),seed);
   await page.goto(host.base+'?library-geometry#/decks',{waitUntil:'domcontentloaded'});
   await page.getByRole('button',{name:'List view',exact:true}).click();
   for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[440,932],[667,320]]){
    await page.setViewportSize({width:w,height:h});
    await inspect(page,w,h);
   }
   await page.setViewportSize({width:390,height:844});
   const ordinary=page.locator('#dt-ordinary-draft'),initial=await ordinary.locator('.deck-tile-art').boundingBox();
   await page.getByRole('button',{name:'More for Regular draft',exact:true}).click();
   await page.locator('.deck-options-sheet button[data-a=pin]').click();
   await ordinary.locator('.pin-tag').waitFor();const larger=await ordinary.locator('.deck-tile-art').boundingBox();
   near(larger.width,initial.width,'actual pin operation preserves the same art lane');
   near(larger.height,initial.height,'actual pin preserves the art height');
   await page.getByRole('button',{name:'More for Regular draft',exact:true}).click();
   await page.locator('.deck-options-sheet button[data-a=pin]').click();
   await ordinary.locator('.pin-tag').waitFor({state:'detached'});
   near((await ordinary.locator('.deck-tile-art').boundingBox()).width,initial.width,'unpin restores ordinary artwork lane');
   await inspect(page,390,844);
   assert.deepEqual(errors,[]);
  }finally{await mobile.close()}
  const desktop=await context({viewport:{width:1280,height:800}},seed);
  try{
   const page=await desktop.newPage();await page.goto(host.base+'#/decks');
   await page.getByRole('button',{name:'List view',exact:true}).click();await inspect(page,1280,800);
  }finally{await desktop.close()}
  async function inspect(page,w,h){
   await page.locator('#dt-featured-score [data-deck-score]').waitFor({state:'attached'});
   await page.locator('#dt-ordinary-score [data-deck-score]').waitFor({state:'attached'});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
   const rows=await page.locator('#dlist>.library-cover').evaluateAll(es=>es.map(el=>{
    const r=n=>n.getBoundingClientRect().toJSON(),q=s=>el.querySelector(s),visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&!n.hasAttribute('hidden');
    return {id:el.id,card:r(el),art:r(q('.deck-tile-art')),copy:r(q('.dt-txt')),meta:r(q('.dt-meta')),title:r(q('.dt-txt h2')),
      commander:r(q('.dt-commander')),credit:r(q('.dt-cr')),menu:r(q('.dt-more')),
      score:!!q('[data-deck-score]'),draft:!!q('.dt-meta .draft'),pinned:!!q('.pin-tag'),
      chips:[...el.querySelectorAll('.dt-meta>.chip')].filter(visible).map(r),visibleCount:q('.dt-compact-count').textContent,hiddenStats:[...el.querySelectorAll('.dt-meta>.chip:not(.dt-compact-count)')].every(n=>!visible(n)),
      flags:[...el.querySelectorAll('.dt-flags>*')].filter(visible).map(r),
      src:q('.deck-tile-art img:not([hidden])')?.getAttribute('src'),
      fallback:!!q('.deck-tile-art img[data-commander-full-card]:not([hidden])'),
      fit:getComputedStyle(q('.deck-tile-art img:not([hidden])')).objectFit};
   }));
   const label=engine+' '+w+'x'+h;
   // The app restores its built-in sample decks, so measure the four seeded fixture decks
   // for the mixed scored/draft states and check every rendered row's geometry.
   const fixture=rows.filter(r=>IDs.includes(r.id.replace(/^dt-/,'')));
   assert.equal(fixture.length,4,label+' actual mixed Library fixture');
   for(const row of rows){
    const msg=label+' '+row.id;
    if(fixture.includes(row)){assert(row.score!==row.draft,msg+' actual scored or draft state');assert.equal(row.visibleCount,row.draft?'1 / 100 · Draft':'100 / 100');}
    assert(row.hiddenStats&&row.chips.length===1,msg+' only count visible');
    assert(row.menu.width>=43.9&&row.menu.height>=43.9,msg+' independent menu');
    near(my(row.art),my(row.card),msg+' art centered vertically');
    near(row.card.bottom-row.menu.bottom,3,msg+' menu bottom inset');
    near(mx(row.copy),mx(row.meta),msg+' metadata shares copy rail');
    near(mx(row.copy),mx(row.title),msg+' title shares copy rail');
    near(mx(row.copy),mx(row.credit),msg+' credit shares copy rail');
    for(const part of [row.copy,row.credit,row.menu,...row.chips]){
     assert(!overlap(part,row.art),msg+' artwork overlap');assert(part.left>=row.card.left-1&&part.right<=row.card.right+1,msg+' outside card rail');
    }
    for(const chip of row.chips)assert(!overlap(chip,row.menu)&&!overlap(chip,row.title)&&!overlap(chip,row.credit),msg+' metadata collision');
    for(const flag of row.flags)assert(!overlap(flag,row.copy)&&!overlap(flag,row.art)&&!overlap(flag,row.menu),msg+' status collision');
    assert(row.src,msg+' art present');
    assert(row.art.left>=row.card.left-1&&row.art.right<=row.card.right+1&&row.art.top>=row.card.top-1&&row.art.bottom<=row.card.bottom+1,msg+' artwork contained');
    if(row.fallback){assert.equal(row.fit,'contain',msg+' portrait remains uncropped');near(row.art.width,row.art.height,msg+' fallback keeps the same square frame')}
    else near(row.art.width,row.art.height,msg+' square artwork');
   }
   for(const pinned of [true,false]){
    const [scored,draft]=fixture.filter(r=>r.pinned===pinned).sort((a,b)=>Number(b.score)-Number(a.score));
    near(scored.card.height,draft.card.height,label+' uniform role height despite metadata');
    near(scored.art.width,draft.art.width,label+' uniform role art lane');
    near(scored.title.top-scored.card.top,draft.title.top-draft.card.top,label+' stable title slot');
    near(scored.credit.bottom-scored.card.top,draft.credit.bottom-draft.card.top,label+' stable credit slot');
    near(scored.meta.top-scored.card.top,draft.meta.top-draft.card.top,label+' stable metadata slot');
   }
   const pinned=rows.find(r=>r.pinned),normal=rows.find(r=>!r.pinned);
   near(pinned.card.height,normal.card.height,label+' pins use identical height');
   near(pinned.art.width,normal.art.width,label+' pins use identical artwork width');
   near(pinned.title.top-pinned.card.top,normal.title.top-normal.card.top,label+' identical title slot');
   near(pinned.credit.bottom-pinned.card.top,normal.credit.bottom-normal.card.top,label+' identical artist credit slot');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' page overflow');
   console.log(label+' actual pinned/ordinary scored/draft geometry PASS');
  }
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
