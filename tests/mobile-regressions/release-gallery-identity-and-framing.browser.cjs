const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
// Match the publisher and the browser's Chicago calendar, including evenings
// when the UTC date has already advanced to the following day.
const chicagoToday=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const date=days=>new Date(Date.parse(chicagoToday+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const oid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const future=(i,set,title,day,lang='en',cn=String(i))=>[
  'Gallery fixture '+(i<=3?'Hero':'Card '+i),i<=3?oid:id(100+i),set,cn,date(day),['nonfoil'],i===2?['promo']:[],
  'https://scryfall.com/card/'+set+'/'+cn,id(i),id(i),lang,title,date(0),true,'normal','Artifact',[],'{1}'];
const cards=[
  future(1,'tqa','Tide: Gallery Test',40),
  future(2,'tqc','Tide: Gallery Test Commander',40,'en','7'),
  future(3,'tqc','Tide: Gallery Test Commander',40,'ja','7'),
  future(4,'pwqa','Planeswalker Championship Promos Gallery Test',5),
  future(5,'pwqa','Planeswalker Championship Promos Gallery Test',15),
  future(6,'star','Star: Gallery Test',50)
];
const shared={schema:1,asOf:date(0),printingCoverageDays:45,previews:[],prints:[],previewPrints:cards};
const bundle={generated:new Date().toISOString(),previews:[],prints:[],precons:[],sl:[],fitsG:[],printsG:[],sets:{}};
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
  for(const width of [320,390,430]){
   const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width,height:844},serviceWorkers:'block',timezoneId:'America/Chicago',reducedMotion:'reduce'});
   try{
    await useLocalLibrary(ctx,'Release gallery QA');
    const art=fs.readdirSync('img/upcoming').find(name=>name.endsWith('.webp'));
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,OPTIONS','access-control-allow-headers':'*'};
    await ctx.route(url=>url.origin!==new URL(host.base).origin,async route=>{
      const url=new URL(route.request().url());
      if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(url.pathname.endsWith('/card-data/releases.json'))return route.fulfill({json:shared,headers});
      if(url.hostname==='cards.scryfall.io')return route.fulfill({path:'img/upcoming/'+art,contentType:'image/webp',headers});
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
    const gallery=page.locator('.magic-preview-group');
    await page.locator('[data-magic-preview-exact="'+id(3)+'"]').waitFor();
    assert.equal(await page.getByRole('link',{name:'See all revealed cards'}).count(),0);
    assert.equal(await gallery.count(),3,'one release family including Commander cards, one grouped promo series, one independent set');
    const tide=gallery.filter({has:page.locator('.magic-preview-set-banner[data-set="tqa"]')});
    assert.equal(await tide.locator('[data-magic-preview-exact]').count(),3);
    assert.equal(await page.locator('.magic-preview-set-tab[data-set="tqc"]').count(),0);
    assert.equal(await gallery.locator('.magic-preview-set-banner[data-set="pwqa"]').count(),1);
    assert.match(await gallery.locator('.magic-preview-set-banner[data-set="pwqa"]').innerText(),/Multiple dates/);
    const sizes=await page.locator('.magic-preview-set-tab').evaluateAll(tabs=>tabs.map(tab=>({w:tab.offsetWidth,h:tab.offsetHeight,fit:tab.querySelector('img')?getComputedStyle(tab.querySelector('img')).objectFit:null})));
    assert.equal(sizes.length,4);
    assert.ok(sizes.every(s=>s.w===sizes[0].w&&s.h===sizes[0].h&&s.h>=44));
    assert.ok(sizes.every(s=>!s.fit||s.fit==='contain'));
    assert.ok(await gallery.locator('.magic-preview-set-banner img').evaluateAll(imgs=>imgs.length>0&&imgs.every(img=>getComputedStyle(img).objectFit==='contain')));
    const keys=await tide.locator('img[data-release-key]').evaluateAll(imgs=>imgs.map(img=>img.dataset.releaseKey));
    assert.equal(new Set(keys).size,3,'same collector number in another language is not the same physical print');
    for(const i of [2,3]){
      const tile=tide.locator('[data-magic-preview-exact="'+id(i)+'"]');
      await tile.tap();
      const detail=page.locator('body>.cdsheet');
      await detail.waitFor();
      await detail.locator('#cdstrip [data-cdp="'+id(1)+'"]').waitFor();
      const image=detail.locator('#cdimg img');
      assert.equal(await image.getAttribute('data-release-sid'),id(i));
      assert.match(await image.getAttribute('src'),new RegExp(id(i)));
      assert.match(await detail.locator('#cdset').innerText(),/TQC #7/i);
      await detail.getByRole('button',{name:'View full screen'}).tap();
      const lightbox=page.locator('.lb');await lightbox.waitFor();
      assert.match(await lightbox.locator('.lb-img').first().getAttribute('src'),new RegExp(id(i)));
      await lightbox.getByRole('button',{name:'Close enlarged card'}).tap();
      await lightbox.waitFor({state:'detached'});
      await detail.getByRole('button',{name:'Close card detail'}).tap();
      await detail.waitFor({state:'detached'});
    }
    assert.deepEqual(errors,[]);
    console.log(engine,width,'exact alternate/language, one product group, equal rail sizing, full-art framing PASS');
   }finally{await ctx.close()}
  }
 }finally{await browser?.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
