// Real Synergy ranking, provisional and verified routes, not illustrative DOM.
// The updated list is intentionally different from the existing gallery:
// title, paired role/price, reason and metadata keep fixed shared rails.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const {commanderBrowserFixture}=require('../support/commander-policy-browser.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['webkit','chromium'].includes(engine));
const near=(a,b,label)=>assert(Math.abs(a-b)<=1.5,label+' '+a+' vs '+b);
const within=(a,b)=>a.left>=b.left-1.5&&a.right<=b.right+1.5&&a.top>=b.top-1.5&&a.bottom<=b.bottom+1.5;
const clash=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
const target=r=>r.width>=43.9&&r.height>=43.9;
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,''):bytes});
 const fixture=await commanderBrowserFixture();
 const browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const verified of [false,true]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:440,height:932},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    await useLocalLibrary(ctx,'Synergy list rails QA');
    const origin=new URL(host.base).origin;
    await ctx.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url());
     if(u.origin===origin)return r.continue();
     const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':req.headers()['access-control-request-headers']||'content-type,accept'};
     if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
     const payload=verified&&fixture.routes.get(u.href);
     if(payload)return r.fulfill({body:payload,contentType:u.pathname.endsWith('/index.html')?'text/html':'application/json',headers});
     if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/collection')
      return r.fulfill({json:{object:'list',data:[],not_found:req.postDataJSON()?.identifiers||[],has_more:false},headers});
     // Stable unavailable remote images exercise the real placeholder path.
     // Locally bundled exact artwork remains readable, without network fakes.
     return r.fulfill({status:404,contentType:'application/json',body:'{}',headers});
    });
    const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
    await p.goto(host.base+'#/synergy/gisa',{waitUntil:'domcontentloaded'});
    await p.getByRole('button',{name:'Analyze deck',exact:true}).tap();
    const screen=p.locator('main.synergy-screen');
    await screen.waitFor({timeout:60000});
    const selector=verified?'.synergy-results':'.synergy-provisional-results';
    const tiles=p.locator(selector+' [data-synergy-name]');
    await tiles.first().waitFor({timeout:60000});
    if(!verified)assert.match(await screen.locator('.synergy-catalog-status').innerText(),/legality check pending/i);
    await p.getByRole('button',{name:'Switch to list view'}).tap();
    await p.locator(selector+'.directory-list').waitFor();
    for(const [width,height] of [[440,932],[430,932],[412,915],[390,844],[375,667],[360,800],[320,568],[667,320],[1280,800]]){
     await p.setViewportSize({width,height});
     await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
     const label=engine+' '+width+'x'+height+' '+(verified?'verified':'pending');
     const data=await screen.evaluate(el=>{
      const b=n=>n.getBoundingClientRect().toJSON();
      const search=el.querySelector('.synergy-search'),role=el.querySelector('#synergy-role-filter'),trigger=el.querySelector('#synergy-role-filter-trigger'),layout=el.querySelector('.directory-density-layout');
      const rows=[...el.querySelectorAll('.directory-list .directory-card[data-synergy-name]')].map(n=>{
       const q=s=>n.querySelector(s),title=q('.synergy-list-copy>b'),facts=q('.synergy-list-facts'),reason=q('.up-browse-summary'),meta=q('.synergy-list-printing'),price=q('.directory-price'),role=q('.synergy-card-role'),art=q('.directory-card-art'),im=art.querySelector('img');
       const range=document.createRange();range.selectNodeContents(price);
       const priceText=[...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>r.toJSON());
       return {row:b(n),copy:b(q('.synergy-list-copy')),title:b(title),facts:b(facts),role:b(role),reason:b(reason),meta:b(meta),price:b(price),art:b(art),priceText,
        label:n.getAttribute('aria-label'),name:n.dataset.synergyName,legality:q('.synergy-list-legality').textContent,
        titleFont:parseFloat(getComputedStyle(title).fontSize),descriptionFont:parseFloat(getComputedStyle(reason).fontSize),
        overflow:n.scrollWidth>n.clientWidth+1||price.scrollHeight>price.clientHeight+1,
        source:im?.getAttribute('src'),decoded:!!im&&im.complete&&im.naturalWidth>0&&!im.hidden,natural:im?.naturalWidth||0,
        priceLabel:price.textContent.trim(),roleFont:parseFloat(getComputedStyle(role).fontSize),metaFont:parseFloat(getComputedStyle(meta).fontSize),priceFont:parseFloat(getComputedStyle(price).fontSize),
        placeholder:(()=>{const n=art.querySelector('.magic-preview-art-placeholder');return !n||n.hidden||getComputedStyle(n).display==='none'?null:b(n)})()};
      });
      return {heading:b(el.querySelector('.synergy-heading')),search:b(search),role:b(role),trigger:b(trigger),layout:b(layout),buttons:[...layout.querySelectorAll('button')].map(b),rows,screen:b(el),overflow:el.scrollWidth>el.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1,dpr:devicePixelRatio};
     });
     assert(data.rows.length>=3,label+' real ranked rows');
     assert(data.search.top-data.heading.bottom>=8,label+' search separated from heading');
     assert(!data.overflow,label+' no page overflow');
     for(const control of [data.search,data.role,data.layout])assert(control.left>=-1&&control.right<=width+1,label+' toolbar within viewport');
     assert(target(data.search)&&target(data.trigger)&&data.buttons.every(target),label+' full usable controls');
     near(data.role.top,data.layout.top,label+' sort and view top edges');
     near(data.role.bottom,data.layout.bottom,label+' sort and view bottom edges');
     near(data.search.left,data.role.left,label+' consistent search/sort left rail');
     near(data.search.right,data.layout.right,label+' consistent search/view right rail');
     const ref=data.rows[0];
     for(const row of data.rows){
      const m=label+' '+row.name;
      assert(!row.overflow&&target(row.row),m+' usable row with no overflow');
      near(row.row.height,ref.row.height,m+' same role height');
      near(row.art.width,width<390?60:68,m+' appropriate scan width');
      near(row.art.height/row.art.width,680/488,m+' original scan ratio');
      near(row.title.left,ref.title.left,m+' title rail');
      near(row.role.left,row.reason.left,m+' aligned text rail');
      near(row.role.top,row.price.top,m+' price aligned to synergy label');
      near(row.price.right,ref.price.right,m+' consistent right price rail');
      for(const child of [row.copy,row.title,row.facts,row.role,row.reason,row.meta,row.price,row.art])assert(within(child,row.row),m+' contained child');
      assert(!clash(row.art,row.copy)&&!clash(row.role,row.price)&&!clash(row.facts,row.reason)&&!clash(row.reason,row.meta),m+' distinct content tracks');
      for(const text of row.priceText)assert(within(text,row.price),m+' price amount/status readable');
      if(row.priceLabel==='Price unavailable')assert(row.price.height<=19&&row.priceText.every(t=>Math.abs(t.top-row.priceText[0].top)<=2),m+' unavailable price stays on one line');
      assert.equal(row.titleFont,17,m+' main type');
      assert.equal(row.descriptionFont,15,m+' readable list description');
      assert.equal(row.roleFont,15,m+' secondary role type');
      assert(row.metaFont>=13&&row.priceFont>=13,m+' minimum caption type');
      if(row.placeholder)assert(within(row.placeholder,row.art),m+' unavailable artwork contained');
      for(const child of [row.title,row.facts,row.reason,row.meta])assert(within(child,row.copy),m+' text contained in copy');
      assert.equal(row.label,'Open '+row.name,m+' exact accessible card name');
      assert(row.legality&&!verified?row.legality==='Rules check pending':!!row.legality,m+' actual legality retained');
      if(row.decoded){
       assert(row.natural>=row.art.width*data.dpr-1,m+' adequate decoded scan at device density');
       if(row.art.width*data.dpr>146)assert(!/\/small\/|\/img\/t\//.test(row.source||''),m+' no undersized rendition');
      }
     }
     console.log(label+' controls, '+data.rows.length+' equal-density rows, art, title, price/status rails PASS');
     if(process.env.EVERCRAFT_SYNERGY_LIST_SCREEN)await p.screenshot({path:process.env.EVERCRAFT_SYNERGY_LIST_SCREEN+'-'+engine+'-'+(verified?'verified':'pending')+'-'+width+'.png',scale:'css'});
    }
    // Exercise a long card name at the narrowest and standard phone widths.
    for(const width of [320,390]){
     await p.setViewportSize({width,height:844});
     const result=await tiles.first().evaluate(async n=>{
      const title=n.querySelector('.synergy-list-copy>b'),original=title.textContent;
      const before=n.getBoundingClientRect().height;
      title.textContent='Yarok, the Desecrated and Other Extremely Long Legendary Card Names';
      await new Promise(r=>requestAnimationFrame(r));
      const st=getComputedStyle(title);
      const value={truncated:title.scrollWidth>title.clientWidth,ellipsis:st.textOverflow,whiteSpace:st.whiteSpace,height:title.getBoundingClientRect().height,before,after:n.getBoundingClientRect().height};
      title.textContent=original;
      return value;
     });
     assert(result.truncated&&result.ellipsis==='ellipsis'&&result.whiteSpace==='nowrap',engine+' '+width+' long card name uses ellipsis');
     near(result.height,22,engine+' '+width+' long card name remains one line');
     near(result.after,result.before,engine+' '+width+' long card name preserves row height');
    }
    // Switching density does not leak list-only markup into the established grid.
    await p.setViewportSize({width:390,height:844});
    const name=await tiles.first().getAttribute('data-synergy-name');
    await p.locator('#deck-synergy-query').fill(name);
    await tiles.first().waitFor();
    await p.getByRole('button',{name:'Switch to grid view'}).tap();
    await p.locator(selector+'.directory-grid').waitFor();
    assert.equal(await tiles.first().locator('.synergy-list-copy').count(),0);
    await p.getByRole('button',{name:'Switch to list view'}).tap();
    await p.locator(selector+'.directory-list').waitFor();
    assert.equal(await tiles.first().getAttribute('data-synergy-name'),name);
    assert.deepEqual(errors,[],engine+' '+verified+' route errors');
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
