// Owner reference: Vincent's ordinary 116 CSS px card. Test actual Library
// rows with real saved analysis, realistic prices from the normal quote cache,
// long labels, status, image fallbacks, uniform pinned/ordinary rows and both engines.
// No renderer replacement, DOM-injected statistics, or network writes.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
const {loadVisualTargets}=require('../support/visual-targets.cjs');
const targets=loadVisualTargets('library-compact-density',{ordinaryPx:{type:'integer',min:112,max:120},pinnedPx:{type:'integer',min:112,max:120},narrowOrdinaryPx:{type:'integer',min:128,max:144},narrowPinnedPx:{type:'integer',min:128,max:144}});
assert.equal(targets.pinnedPx,targets.ordinaryPx);assert.equal(targets.narrowPinnedPx,targets.narrowOrdinaryPx);
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['webkit','chromium'].includes(engine));
const near=(a,b,msg)=>assert(Math.abs(a-b)<=1.5,msg+' '+a+' vs '+b);
const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
const roleIDs=['density-score','density-long-score','density-draft','density-long-draft','density-unscored','density-pinned-score','density-pinned-draft'];
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const fx=await commanderBrowserFixture(),origin=new URL(host.base).origin;
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:440,height:932},serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   await useLocalLibrary(ctx,'Compact density QA');
   await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url()),body=fx.routes.get(u.href);
    const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type,accept'};
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    if(body)return r.fulfill({body,contentType:u.pathname.endsWith('/index.html')?'text/html':'application/json',headers:cors});
    if(u.origin===origin)return r.continue();
    if(req.resourceType()==='image'&&u.hostname==='cards.scryfall.io')return r.fulfill({path:'img/ghoulcaller-gisa-art.webp',contentType:'image/webp',headers:cors});
    if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/collection'&&req.method()==='POST'){
     const ids=req.postDataJSON().identifiers;
     const data=ids.filter(x=>typeof x.id==='string').map(x=>({id:x.id,object:'card',games:['paper'],finishes:['nonfoil','foil','etched'],prices:{usd:'123.45',usd_foil:'234.56',usd_etched:'345.67'}}));
     return r.fulfill({json:{object:'list',data,not_found:ids.filter(x=>typeof x.id!=='string')},headers:cors});
    }
    return r.fulfill({status:404,contentType:'application/json',body:'{}',headers:cors});
   });
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(15000);
   await p.goto(host.base+'#/analysis/gisa',{waitUntil:'domcontentloaded'});
   await p.getByRole('button',{name:'Analyze deck',exact:true}).tap();
   await p.locator('main.analysis-compact').waitFor({timeout:60000});
   await p.evaluate(ids=>{
    const state=JSON.parse(localStorage.ec5),base=state.decks.gisa;
    if(!base||!base.runs.some(r=>r.manual&&Number.isFinite(r.score)))throw Error('Real saved analysis required');
    const draft=(commander=base.cmd)=>({kind:'built',status:'draft',cmd:commander,cards:{[commander[0]]:1},runs:[],pr:{}});
    const names=['Nahiri equivalent','Sephiroth: One Winged Angel with a very long name','Vincent, Fire of a Lion','A deliberately long draft title for narrower phones','Unscored completed deck','Featured scoring deck','Featured draft'];
    const variants=[{}, {}, draft(),draft(state.decks.kaalia?.cmd||base.cmd),{runs:[]},{},draft()];
    const now=Date.now();
    const decks=Object.fromEntries(ids.map((id,i)=>[id,{...base,...variants[i],id,name:names[i],opened:now-i*1000,created:i+1}]));
    localStorage.ec5=JSON.stringify({...state,decks,pins:ids.slice(-2)});
    // Seed normal public quote cache with plausible deterministic USD values,
    // including five-digit total prices. Exact keys and card identity remain
    // intact; the production renderer computes its own total and assessment.
    const cards={...(window.EC5?.cards||{}),...(state.cardDB||{})};
    const entries=new Map();
    const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    for(const [i,slug] of Object.keys(base.cards).entries()){
     const card=cards[slug]||{},pr=base.pr?.[slug];
     const raw=pr?.id||card.sid,set=String(pr?.set||card.set||'').toLowerCase(),cn=String(pr?.collector_number??pr?.cn??card.cn??''),lang=pr?.lang||card.lang||'en';
     const id=uuid.test(raw||'')?raw.toLowerCase():'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0');
     const key=uuid.test(raw||'')?id:(set&&cn?set+'/'+cn+'/'+lang:null);
     if(!key)continue;
     const quote={usd:123.45,eur:null,last:123.45,lastAt:now};
     entries.set(key,{id,oracle:pr?.oracle_id||card.oid,name:pr?.name||card.n,paper:true,checkedAt:now,usdAt:now,markets:{nonfoil:quote,foil:quote,etched:quote}});
    }
    localStorage.setItem('evercraft.public-price-quotes.v1',JSON.stringify([...entries]));
   },roleIDs);
   await p.goto(host.base+'?compact-density#/decks',{waitUntil:'domcontentloaded'});
   await p.getByRole('button',{name:'Gallery view',exact:true}).click();
   await p.locator('#dt-density-score [data-deck-score]').waitFor();
   const priced=p.locator('#dt-density-score [data-deck-cover-value]:not([data-cover-price-missing])');
   await priced.waitFor({timeout:30000});
   assert.match(await priced.textContent(),/\$[\d,]+\.\d\d/,'Actual computed market value must be visible');
   await p.getByRole('button',{name:'List view',exact:true}).click();
   for(const [w,h] of [[440,932],[430,932],[412,915],[390,844],[375,667],[360,800],[320,568],[667,320],[1280,800]]){
    await p.setViewportSize({width:w,height:h});
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const label=engine+' '+w+'x'+h;
    const rows=await p.locator('#dlist>.library-cover').evaluateAll(es=>es.map(el=>{
     const q=s=>el.querySelector(s),r=n=>n?.getBoundingClientRect().toJSON(),visible=n=>n&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&getComputedStyle(n).display!=='none'&&!n.hidden;
     const chips=[...el.querySelectorAll('.dt-meta>.chip')].filter(visible);
     return {id:el.id,card:r(el),art:r(q('.deck-tile-art')),copy:r(q('.dt-txt')),title:r(q('h2')),commander:r(q('.dt-commander')),meta:r(q('.dt-meta')),credit:r(q('.dt-cr')),menu:r(q('.dt-more')),
      visibleStats:[...el.querySelectorAll('.dt-meta>.chip:not(.dt-compact-count)')].filter(visible).length,pins:!!q('.pin-tag'),last:!!q('.lo-tag'),score:!!q('[data-deck-score]'),draft:!!q('.chip.draft'),price:!!q('[data-deck-cover-value]:not([data-cover-price-missing])'),
      flags:[...el.querySelectorAll('.dt-flags>*')].filter(visible).map(r),flagTextClipped:[...el.querySelectorAll('.dt-flags>.lo-tag')].filter(visible).some(n=>{const bounds=r(n),range=document.createRange();range.selectNodeContents(n);return [...range.getClientRects()].some(t=>t.left<bounds.left-1||t.right>bounds.right+1||t.top<bounds.top-2||t.bottom>bounds.bottom+2)||n.scrollWidth>n.clientWidth+1}),chips:chips.map(n=>({box:r(n),text:n.textContent})),fullName:q('h2').textContent,accessible:q('.dt-hit').getAttribute('aria-label'),overflow:el.scrollWidth>el.clientWidth+1,
      metaOverflow:q('.dt-meta').scrollWidth>q('.dt-meta').clientWidth+1};
    }));
    assert(roleIDs.every(id=>rows.some(r=>r.id==='dt-'+id)),label+' real fixture rows present');
    for(const row of rows){
     const msg=label+' '+row.id;
     const expected=w<=359?(row.pins?targets.narrowPinnedPx:targets.narrowOrdinaryPx):(row.pins?targets.pinnedPx:targets.ordinaryPx);
     near(row.card.height,expected,msg+' exact uniform height independent of content');
     assert.equal(row.visibleStats,0,msg+' compact excludes Gallery stats');
     assert.equal(row.chips.length,1,msg+' exactly one count chip');
     assert.match(row.chips[0].text,/^\d+ \/ 100(?: · Draft)?$/,msg+' actual count format');
     assert(!row.overflow&&!row.metaOverflow&&!row.flagTextClipped,msg+' no tile, metadata or status text overflow');
     assert(row.menu.width>=43.9&&row.menu.height>=43.9,msg+' menu target');
     const center=r=>(r.top+r.bottom)/2;
     near(center(row.card),center(row.art),msg+' art centered');near(center(row.card),center(row.menu),msg+' menu centered');
     const centerX=r=>(r.left+r.right)/2;
     for(const part of [row.title,row.meta,row.credit].filter(Boolean))near(centerX(row.copy),centerX(part),msg+' shared copy rail');
     for(const part of [row.art,row.copy,row.credit,row.menu,...row.flags,...row.chips.map(c=>c.box)].filter(Boolean)){
      assert(part.top>=row.card.top-1&&part.bottom<=row.card.bottom+1&&part.left>=row.card.left-1&&part.right<=row.card.right+1,msg+' content contained '+JSON.stringify(part));
     }
     for(const part of [row.copy,row.credit,row.menu].filter(Boolean))assert(!overlap(part,row.art),msg+' no artwork overlap');
     for(const flag of row.flags)for(const part of [row.copy,row.art,row.credit,row.menu].filter(Boolean))assert(!overlap(flag,part),msg+' status badge clear of content');
     for(let i=0;i<row.chips.length;i++){
      const a=row.chips[i].box;
      for(const b of [row.title,row.credit,row.menu,row.art,...row.chips.slice(i+1).map(c=>c.box)].filter(Boolean))assert(!overlap(a,b),msg+' stats clear and separated');
     }
     assert.equal(row.accessible,'Open '+row.fullName,msg+' full name accessible when visually ellipsized');
    }
    {
     const role=rows,ref=role[0];
     for(const row of role){
      near(row.title.top-row.card.top,ref.title.top-ref.card.top,label+' uniform title baseline');
      near(row.art.width,ref.art.width,label+' uniform art width');near(row.art.height,ref.art.height,label+' uniform art height');
      const menuX=row.menu.left-row.card.left,refMenuX=ref.menu.left-ref.card.left;
      const menuY=row.menu.top-row.card.top,refMenuY=ref.menu.top-ref.card.top;
      assert(Math.abs(menuX-refMenuX)<=.5&&Math.abs(menuY-refMenuY)<=.5,label+' '+row.id+' options button aligned across same role '+JSON.stringify({menuX,refMenuX,menuY,refMenuY}));
      if(row.credit&&ref.credit)near(row.credit.bottom-row.card.top,ref.credit.bottom-ref.card.top,label+' same role credit baseline');
      for(const key of ['copy','title','commander','meta','credit']){
       if(!row[key]||!ref[key])continue;
       for(const edge of ['left','right']){
        const actual=row[key][edge]-row.card.left,expected=ref[key][edge]-ref.card.left;
        assert(Math.abs(actual-expected)<=.5,label+' '+row.id+' '+key+' '+edge+' aligned across same role '+actual+' vs '+expected);
       }
      }
     }
    }
    for(const row of rows){
     const center=(row.menu.left+row.menu.right)/2-row.card.left;
     const reference=(rows[0].menu.left+rows[0].menu.right)/2-rows[0].card.left;
     assert(Math.abs(center-reference)<=.5,label+' '+row.id+' options button center aligned between pinned and ordinary rows '+center+' vs '+reference);
    }
    // Move the existing status element between roles without reloading; restore
    // the original element afterward so later viewports start unchanged.
    await p.evaluate(async()=>{
     const source=document.querySelector('#dlist>.library-cover>.dt-flags>.lo-tag');
     if(!source)throw Error('Last opened badge required for alignment check');
     const parent=source.parentElement,next=source.nextSibling;
     const snapshot=()=>[...document.querySelectorAll('#dlist>.library-cover')].map(el=>{
      const c=el.getBoundingClientRect();
      return {id:el.id,values:['.dt-txt','.dt-meta','.dt-cr','.dt-more'].map(sel=>{
       const n=el.querySelector(sel);if(!n)return null;const r=n.getBoundingClientRect();
       return [r.left-c.left,r.right-c.left,r.top-c.top].map(v=>Math.round(v*100)/100);
      })};
     });
     const baseline=snapshot(),errors=[];
     try{
      for(const id of ['dt-density-draft','dt-density-unscored','dt-density-long-score','dt-density-pinned-score','dt-density-pinned-draft','dt-mdfc']){
       const target=document.getElementById(id)?.querySelector(':scope>.dt-flags');
       if(!target)throw Error('Missing status container: '+id);
       target.prepend(source);
       await new Promise(r=>requestAnimationFrame(r));
       const moved=snapshot();
       for(let i=0;i<baseline.length;i++){
        const a=baseline[i],b=moved[i];
        if(a.id!==b.id){errors.push('row order changed');continue;}
        a.values.forEach((v,j)=>{
         const w=b.values[j];
         if(!v||!w){if(v!==w)errors.push(a.id+' missing rail');return;}
         v.forEach((n,k)=>{if(Math.abs(n-w[k])>.5)errors.push(a.id+' rail '+j+' shifted when Last opened moved to '+id+': '+JSON.stringify({before:v,after:w}));});
        });
       }
      }
     }finally{parent.insertBefore(source,next)}
     if(errors.length)throw Error(errors.join('\n'));
    }).catch(e=>{throw new Error(label+' moving Last opened preserves aligned rails: '+e.message)});
    const s=rows.find(r=>r.id==='dt-density-score'),d=rows.find(r=>r.id==='dt-density-draft');
    assert(s.score&&s.price&&d.draft,label+' genuine score/price retained vs draft');
    assert.equal(d.chips[0].text,'1 / 100 · Draft');
    assert.equal(s.chips[0].text,'100 / 100');
    near(s.card.height,d.card.height,label+' score and draft match');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' no page overflow');
    console.log(label+' compact row role geometry PASS '+rows.map(r=>r.id+':'+r.card.height).join(' '));
    if(process.env.EVERCRAFT_LIBRARY_DENSITY_SCREEN)await p.screenshot({path:process.env.EVERCRAFT_LIBRARY_DENSITY_SCREEN+'-'+engine+'-'+w+'.png',scale:'css'});
   }
   await p.getByRole('button',{name:'Gallery view',exact:true}).click();
   await priced.waitFor();
   await p.locator('#dt-density-score [data-deck-score]').waitFor();
   assert.equal(await p.locator('#dt-density-score .dt-compact-count').isVisible(),false,'Gallery remains unchanged');
   assert.deepEqual(errors,[]);
  }finally{await ctx.close()}
 }finally{if(browser)await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
