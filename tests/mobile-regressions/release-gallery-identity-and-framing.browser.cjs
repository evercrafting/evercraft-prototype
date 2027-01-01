const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const date=days=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const oid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const future=(i,set,title,day,lang='en',cn=String(i))=>[
  'Gallery fixture '+(i<=3?'Hero':'Card '+i),i<=3?oid:id(100+i),set,cn,date(day),['nonfoil'],i===2?['promo']:[],
  'https://scryfall.com/card/'+set+'/'+cn,id(i),id(i),lang,title,date(-7+i),true,'normal','Artifact',[],'{1}'];
const cards=[
  future(1,'tqa','Tide: Gallery Test',40),
  future(2,'tqc','Tide: Gallery Test Commander',40,'en','7'),
  future(3,'tqc','Tide: Gallery Test Commander',40,'ja','7'),
  future(4,'pwqa','Planeswalker Championship Promos Gallery Test',5),
  future(5,'pwqa','Planeswalker Championship Promos Gallery Test',15),
  future(6,'star','Star: Gallery Test',50)
];
const shared={schema:1,asOf:date(0),printingCoverageDays:45,previews:[],prints:[],previewPrints:cards};
const expansion=(code,title,days)=>({id:'expansion:'+code,title,released:date(days),set:{code,name:title},source:'https://magic.wizards.com/en/products/'+code});
const bundle={generated:new Date().toISOString(),previews:[],prints:[],precons:[],sl:[],fitsG:[],printsG:[],
 expansions:[expansion('tqa','Tide: Gallery Test',40),expansion('star','Star: Gallery Test',50)],
 sets:{tqa:{name:'Tide: Gallery Test'},tqc:{name:'Tide: Gallery Test Commander',parent_set_code:'tqa'}}};
const artURL=(i,size='normal')=>'https://cards.scryfall.io/'+size+'/front/0/0/'+id(i)+'.jpg';
const regular={id:id(1),oracle_id:oid,name:'Gallery fixture Hero',set:'tqa',set_name:'Tide: Gallery Test',
 collector_number:'1',lang:'en',games:['paper'],digital:false,finishes:['nonfoil'],layout:'normal',
 released_at:date(40),type_line:'Artifact',mana_cost:'{1}',rarity:'rare',promo:false,legalities:{commander:'not_legal'},
 prices:{usd:'1.00'},image_uris:{normal:artURL(1),large:artURL(1,'large'),small:artURL(1,'small')}};
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/feed5.json'?JSON.stringify(bundle):bytes});
 let browser;
 try{
  browser=await(engine==='webkit'?webkit.launch():chromium.launch({args:['--no-sandbox'],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
  for(const width of [320,360,390,430]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block',timezoneId:'America/Chicago',reducedMotion:'reduce'});
   try{
    await useLocalLibrary(ctx,'Release gallery QA');
    const art=fs.readdirSync('img/upcoming').find(name=>name.endsWith('.webp'));
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':'*'};
    await ctx.route(url=>url.origin!==new URL(host.base).origin,async route=>{
      const url=new URL(route.request().url());
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(url.pathname.endsWith('/card-data/releases.json'))return route.fulfill({json:shared,headers});
      if(url.hostname==='cards.scryfall.io'){
        if(url.pathname.startsWith('/png/'))return route.fulfill({path:'tests/fixtures/corner-scans/beb-png.png',contentType:'image/png',headers});
        if(url.pathname.startsWith('/large/'))return route.fulfill({path:'tests/fixtures/corner-scans/beb-large.jpg',contentType:'image/jpeg',headers});
        if(url.pathname.startsWith('/normal/'))return route.fulfill({path:'tests/fixtures/corner-scans/beb-normal.jpg',contentType:'image/jpeg',headers});
        return route.fulfill({path:'img/upcoming/'+art,contentType:'image/webp',headers});
      }
      // Simulate a successful Oracle lookup that omits both newly revealed variants.
      if(url.hostname==='api.scryfall.com'&&url.pathname==='/cards/search'&&url.searchParams.get('q')?.includes(oid)){
        await new Promise(resolve=>setTimeout(resolve,350));
        return route.fulfill({json:{object:'list',has_more:false,data:[regular]},headers});
      }
      return route.fulfill({status:404,json:{object:'error',code:'not_found'},headers});
    });
    const page=await ctx.newPage(),errors=[];page.setDefaultTimeout(20000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(host.base+'#/new/previews',{waitUntil:'domcontentloaded'});
    const gallery=page.locator('[data-release-group="previews"]');
    await page.locator('[data-magic-preview-exact="'+id(3)+'"]').waitFor();
    const tiles=()=>gallery.locator('[data-magic-preview-exact]').evaluateAll(nodes=>nodes.map(node=>node.dataset.magicPreviewExact));
    const tabs=page.getByRole('tablist',{name:'New Releases'}).getByRole('tab');
    assert.deepEqual(await tabs.allTextContents(),['Upcoming','Reveals','Precons','Secret Lair']);
    await page.evaluate(()=>document.fonts.ready);
    const assertTabGeometry=async()=>{
      const sizes=await tabs.evaluateAll(nodes=>nodes.map(tab=>{
        const r=tab.getBoundingClientRect(),style=getComputedStyle(tab),text=tab.firstChild;
        const words=Array.from(text.textContent.matchAll(/\S+/g),word=>{
          const range=document.createRange();range.setStart(text,word.index);range.setEnd(text,word.index+word[0].length);
          const rects=Array.from(range.getClientRects());
          return {word:word[0],lines:new Set(rects.map(b=>Math.round(b.top))).size,
            inside:rects.length>0&&rects.every(b=>b.left>=r.left-1&&b.right<=r.right+1&&b.top>=r.top-1&&b.bottom<=r.bottom+1)};
        });
        return {w:r.width,h:r.height,left:r.left,right:r.right,font:parseFloat(style.fontSize),words};
      }));
      assert.ok(sizes.every(s=>Math.abs(s.h-sizes[0].h)<=1&&s.h>=44&&s.font>=13&&s.left>=0&&s.right<=width+1),JSON.stringify(sizes));
      if(width>=360)assert.ok(sizes.every(s=>Math.abs(s.w-sizes[0].w)<=1),'wide tracks remain equal');
      assert.ok(sizes.every(s=>s.words.every(w=>w.lines===1&&w.inside)),'every tab word intact and contained '+JSON.stringify(sizes));
      assert.ok(sizes.every((s,i)=>i===0||s.left>=sizes[i-1].right-1),'no overlapping tabs');
      const rail=page.getByRole('tablist',{name:'New Releases'});
      assert.ok(await rail.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no overflowing or hidden tabs at supported viewport');
    };
    await assertTabGeometry();
    assert.match(await page.locator('.magic-expansion-feature h3').innerText(),/Tide: Gallery Test/);
    assert.deepEqual(await tiles(),[3,2,1].map(id),'Upcoming Sets contains only the parent and companion printings');
    await page.locator('.magic-expansion-row a[href*="expansion%3Astar"]').tap();
    await page.locator('[data-magic-preview-exact="'+id(6)+'"]').waitFor();
    assert.match(await page.locator('.magic-expansion-feature h3').innerText(),/Star: Gallery Test/);
    assert.deepEqual(await tiles(),[id(6)]);
    await page.locator('.magic-expansion-row a[href*="expansion%3Atqa"]').tap();
    await page.locator('[data-magic-preview-exact="'+id(3)+'"]').waitFor();
    assert.deepEqual(await tiles(),[3,2,1].map(id));
    await page.getByRole('tab',{name:'Recently Revealed'}).tap();
    await assertTabGeometry();
    await page.locator('[data-magic-preview-scope="all"] [data-magic-preview-exact="'+id(4)+'"]').waitFor();
    assert.equal(await gallery.count(),1,'flat reveal feed is a single gallery');
    assert.equal(await page.locator('.magic-preview-group,.magic-preview-set-tab,.magic-preview-set-banner,.magic-expansion-feature,.magic-expansion-schedule').count(),0,'no marketing headers or secondary navigation in Recently Revealed');
    assert.deepEqual(await tiles(),[6,5,4,3,2,1].map(id),'newest actual reveal dates first, regardless of release date');
    assert.equal(await page.getByRole('link',{name:'See all revealed cards'}).count(),0);
    const keys=await gallery.locator('img[data-release-key]').evaluateAll(imgs=>imgs.map(img=>img.dataset.releaseKey));
    assert.equal(new Set(keys).size,6,'same collector number in another language is not the same physical print');
    for(const i of [2,3]){
      const tile=gallery.locator('[data-magic-preview-exact="'+id(i)+'"]');
      await tile.tap();
      const detail=page.locator('body>.viewer.browse-card-viewer');
      await detail.waitFor();
      await detail.locator('#vprintbtn').waitFor();
      const image=detail.locator('#track .slot:nth-child(3) .slide img.hi.on').first();
      assert.equal(await image.getAttribute('data-release-sid'),id(i));
      assert.match(await image.getAttribute('src'),new RegExp(id(i)));
      assert.match(await detail.locator('#vprint').innerText(),/TQC #7/i);
      await detail.locator('#track .slot:nth-child(3) .slide').first().tap();
      const lightbox=page.locator('.lb');await lightbox.waitFor();
      assert.match(await lightbox.locator('.lb-img').first().getAttribute('src'),new RegExp(id(i)));
      await lightbox.getByRole('button',{name:'Close enlarged card'}).tap();
      await lightbox.waitFor({state:'detached'});
      await detail.locator('.v-close').tap();
      await detail.waitFor({state:'detached'});
    }
    assert.deepEqual(errors,[]);
    console.log(engine,width,'exact alternate/language, selected family, flat reveal order, four readable tabs, full-art framing PASS');
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
