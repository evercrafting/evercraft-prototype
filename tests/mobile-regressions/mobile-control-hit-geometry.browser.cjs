// Exercise shipped controls, not test-mounted replicas. Keep the compact
// visual faces while ensuring their independently actionable targets fit.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine),'choose the actual mobile engine');
const near=(a,b,label)=>assert(Math.abs(a-b)<=1.1,label+': '+a+' vs '+b);
const target=(r,label)=>assert(r.width>=43.9&&r.height>=43.9,label+': '+JSON.stringify(r));
const centerY=r=>r.top+r.height/2;
const centerX=r=>r.left+r.width/2;
const separated=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1||
  Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=1;
const rects=(locator)=>locator.evaluate(el=>{
 const rect=n=>n.getBoundingClientRect().toJSON();
 const input=el.querySelector('input'),face=el.querySelector('span');
 return {target:rect(el),input:input&&rect(input),face:face&&rect(face)};
});

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch({executablePath:process.env.EVERCRAFT_QA_WEBKIT}):
    await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  const device=devices[engine==='webkit'?'iPhone 13':'Pixel 7'];
  const viewports=[
   {width:320,height:568},{width:375,height:667},{width:390,height:844},
   {width:430,height:932},{width:667,height:320},{width:1280,height:800,desktop:true}
  ];
  for(const {width,height,desktop} of viewports){
   const context=await browser.newContext({...(!desktop?device:{}),viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await useLocalLibrary(context,'Control Geometry QA');
    const origin=new URL(host.base).origin;
    await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const tap=(locator,position)=>desktop?locator.click(position?{position}:{}):locator.tap(position?{position}:{});
    const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const name=engine+' '+width+'x'+height;
    await page.goto(host.base+'#/cards');
    await page.locator('.directory-tabs').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const brand=page.getByRole('link',{name:'Evercraft home',exact:true});
    await brand.waitFor();
    const header=await brand.evaluate(el=>{
      const r=n=>n.getBoundingClientRect().toJSON(),bar=el.closest('.bar');
      return {hit:r(el),word:r(el.querySelector('.w')),bar:r(bar),
        peers:[...bar.querySelectorAll('button,a')].filter(n=>n!==el&&!el.contains(n)&&n.getBoundingClientRect().width>0).map(r)};
    });
    target(header.hit,name+' home wordmark');
    near(centerY(header.hit),centerY(header.word),name+' wordmark center');
    near(header.word.width,88,name+' visual wordmark unchanged');
    assert(header.hit.top>=header.bar.top-1&&header.hit.bottom<=header.bar.bottom+1,name+' brand within header');
    for(const peer of header.peers)assert(separated(header.hit,peer),name+' header action overlap');
    // A real pointer at the previously inactive upper edge must navigate.
    await tap(brand,{x:header.hit.width/2,y:2});
    await page.waitForURL('**/#/home');
    await page.goto(host.base+'#/cards');
    await page.getByRole('button',{name:/Advanced filters/}).waitFor();
    await tap(page.getByRole('button',{name:/Advanced filters/}));
    const form=page.locator('.directory-filter-form');
    await form.waitFor();
    await paint();
    const labels=form.locator('.directory-mode-choice,.directory-effect-choice,.directory-mana-choice');
    assert(await labels.count()>8,name+' actual filter choices rendered');
    const hits=[];
    for(let i=0;i<await labels.count();i++){
     const item=await rects(labels.nth(i));
     target(item.target,name+' filter label '+i);target(item.input,name+' actual filter input '+i);
     near(centerY(item.target),centerY(item.face),name+' centered filter face '+i);
     near(centerX(item.target),centerX(item.face),name+' centered filter face '+i);
     for(const other of hits)assert(separated(item.input,other),name+' neighboring filter input '+i+' overlap');
     assert(item.input.left>=-1&&item.input.right<=width+1,name+' control clipped horizontally');
     hits.push(item.input);
    }
    for(const selector of ['.directory-mode-choice input:not(:checked)','.directory-effect-choice input:not(:checked)']){
     const choice=form.locator(selector).first();
     const key=await choice.getAttribute('name'),value=await choice.getAttribute('value');
     const input=form.locator('input[name="'+key+'"][value="'+value+'"]');
     await input.scrollIntoViewIfNeeded();
     await paint();
     const r=await input.boundingBox();
     await tap(input,{x:r.width/2,y:2});
     assert(await input.isChecked(),name+' edge tap selected '+selector);
    }
    await page.goto(host.base+'#/list/gisa');
    const search=page.locator('#listmain .decklist-unified-search');
    const trigger=search.locator('#deck-search-mode-trigger');
    await trigger.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const mode=search.locator('#deck-search-mode');
    const geometry=await search.evaluate(el=>{
      const rect=n=>n.getBoundingClientRect().toJSON(),select=el.querySelector('select');
      const mode=el.querySelector('#deck-search-mode-trigger'),field=el.querySelector('input[type=search]');
      return {search:rect(el),face:rect(select),trigger:rect(mode),field:rect(field),
        font:getComputedStyle(select).fontFamily,bodyFont:getComputedStyle(field).fontFamily,
        size:getComputedStyle(select).fontSize,facePointer:getComputedStyle(select).pointerEvents};
    });
    target(geometry.trigger,name+' deck search mode');target(geometry.search,name+' search shell');
    assert.equal(geometry.font,geometry.bodyFont,name+' consistent search font');
    assert.match(geometry.font,/^["']?Inter/i,name+' EverCraft typeface');
    assert.equal(geometry.facePointer,'none',name+' only one active picker');
    near(centerY(geometry.face),centerY(geometry.trigger),name+' centered mode face');
    near(centerY(geometry.search),centerY(geometry.trigger),name+' centered mode target in search');
    assert(geometry.trigger.top>=geometry.search.top-1&&geometry.trigger.bottom<=geometry.search.bottom+1,name+' mode target inside shell');
    assert(separated(geometry.trigger,geometry.field),name+' search and mode targets overlap');
    if(await mode.inputValue()!=='add'){
     await tap(trigger);await tap(page.getByRole('menuitemradio',{name:'Add',exact:true}));
    }
    await tap(trigger,{x:geometry.trigger.width/2,y:1});
    await tap(page.getByRole('menuitemradio',{name:'In deck',exact:true}));
    assert.equal(await mode.inputValue(),'find',name+' mode edge tap and selection');
    await tap(trigger);await tap(page.getByRole('menuitemradio',{name:'Add',exact:true}));
    assert.equal(await mode.inputValue(),'add',name+' mode restores');
    // Directory active filter chips and Clear all: 44px effective targets around a compact 36px face.
    await page.goto(host.base+'#/cards');
    await page.locator('.directory-filter-button').first().waitFor();
    await tap(page.locator('.directory-filter-button').first());
    const effect=page.locator('.directory-filter-sheet label.directory-effect-choice').filter({hasText:/^Lifegain$/}).first();
    await effect.waitFor();
    await tap(effect);
    const apply=page.locator('.directory-filter-sheet button').filter({hasText:/Show|Apply|Done|results/i}).first();
    if(await apply.count())await tap(apply);else await page.keyboard.press('Escape');
    await page.locator('.directory-active-chip').first().waitFor();
    await page.locator('.directory-active-chips').first().scrollIntoViewIfNeeded();
    await paint();
    const active=await page.evaluate(()=>{
     const hit=(n,x,y)=>{const t=document.elementFromPoint(x,y);return !!t&&(t===n||n.contains(t));};
     const span=(n,vertical)=>{
      const r=n.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
      if(!hit(n,cx,cy))return 0;
      let a=vertical?cy:cx,b=a;
      const at=v=>vertical?hit(n,cx,v):hit(n,v,cy);
      const limit=vertical?innerHeight:innerWidth;
      while(a-0.5>=0&&at(a-0.5))a-=0.5;
      while(b+0.5<limit&&at(b+0.5))b+=0.5;
      return b-a+0.5;
     };
     const nodes=[...document.querySelectorAll('.directory-active-chip,.directory-clear-all-link')];
     if(nodes[0])nodes[0].scrollIntoView({block:'center'});
     return nodes.map((n,i)=>{
      const r=n.getBoundingClientRect(),cs=getComputedStyle(n),chip=n.classList.contains('directory-active-chip');
      const face=chip?r.height-parseFloat(cs.borderTopWidth)-parseFloat(cs.borderBottomWidth):r.height;
      const next=nodes[i+1],nr=next&&next.getBoundingClientRect();
      return {text:n.textContent.trim(),chip,face,height:r.height,top:r.top,bottom:r.bottom,hitH:span(n,true),
       gapNext:nr&&Math.abs(nr.top-r.top)<2?nr.left-r.right:null,center:cy(r)};
      function cy(r){return r.top+r.height/2}
     });
    });
    assert(active.some(a=>a.chip)&&active.some(a=>!a.chip),name+' active chip and Clear all render '+JSON.stringify(active));
    for(const a of active){
     assert(a.hitH>=43.9,name+' '+a.text+' effective target '+a.hitH.toFixed(1)+'px '+JSON.stringify(a));
     assert(a.face>=34&&a.face<=37.5,name+' '+a.text+' keeps its compact visible face '+a.face.toFixed(1)+'px');
     if(a.gapNext!==null)assert(a.gapNext>=7.9,name+' '+a.text+' stays separated from the next control '+a.gapNext);
    }
    for(const a of active)near(a.center,active[0].center,name+' active filter controls share one center line');
    // Real edge taps inside the extended target, outside the visible face.
    const chip=page.locator('.directory-active-chip').first();
    const cb=await chip.boundingBox();
    await tap(chip,{x:cb.width/2,y:2});
    await chip.waitFor({state:'detached'});
    assert.equal(await page.locator('.directory-active-chip').count(),0,name+' edge tap on the chip target removes the filter');
    // Directory Discover rail: equal segments wherever the labels fit (390px and up).
    await page.goto(host.base+'#/cards');
    const rail=page.locator('.directory-tabs.directory-category-rail').first();
    await rail.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const tabs=await rail.evaluate(el=>{
     const items=[...el.querySelectorAll(':scope>button')];
     return {scroll:el.scrollWidth,client:el.clientWidth,items:items.map(b=>{
      const r=b.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(b);
      const rects=[...range.getClientRects()];
      return {text:b.textContent.trim(),w:r.width,h:r.height,ink:Math.max(...rects.map(x=>x.width)),lines:rects.length,
       spill:b.scrollWidth>b.clientWidth+1,size:parseFloat(getComputedStyle(b).fontSize)};
     })};
    });
    assert.equal(tabs.items.length,3,name+' three Directory segments');
    for(const t of tabs.items){assert(t.h>=43.9,name+' segment target '+JSON.stringify(t));assert(!t.spill,name+' segment label spills '+JSON.stringify(t));}
    if(width>=390){
     for(const t of tabs.items){
      assert(Math.abs(t.w-tabs.items[0].w)<=1,name+' Directory segments share equal widths '+JSON.stringify(tabs.items.map(i=>+i.w.toFixed(1))));
      assert.equal(t.lines,1,name+' equal segment keeps its label on one line '+JSON.stringify(t));
      assert(t.ink<=t.w+0.5,name+' equal segment contains its label '+JSON.stringify(t));
     }
    }else{
     assert(tabs.items.every(t=>t.size>=13),name+' narrow segments keep their font size');
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' no horizontal page overflow');
    assert.deepEqual(errors,[],name+' page errors');
    console.log(name+' brand alignment and edge navigation; filter bounds, centering, nonoverlap and real edge selection; deck search typography, target and selection PASS');
   }finally{await context.close()}
  }
 }finally{if(browser)await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
