// Disposable actual-route fixture. Assert current catalog assignments, not old
// hard-coded holds or a particular historical Home tile layout.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen,useLocalLibrary}=require(path.join(process.cwd(),'tests/support/local-home-screen.cjs'));
const {stripNetworkHints,localDenyProxy}=require(path.join(process.cwd(),'tests/support/profile-deny-proxy.cjs'));
const raw=JSON.parse(fs.readFileSync('data/commander-artwork.json','utf8'));
const publisher='https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json';
const now=Date.now(),published=structuredClone(raw);
published.source={kind:'scryfall-default-cards',updatedAt:new Date(Math.max(now,Date.parse(raw.source.updatedAt)+1000)).toISOString()};
const records=[
 ['reviewed','ghoulcaller-gisa','bbd9aba4-6db6-417b-8515-5617f0acdc9b','c14','23'],
 ['alias','ghoulcaller-gisa','44d7906e-8a89-4644-acb5-46fbe97ab39f','cmm','161'],
 ['brimaz','brimaz-king-of-oreskos','f54eb705-6326-4bac-bf0e-68d42db7a270','bng','5'],
 ['licensed','gandalf-the-white','61741337-1f9d-42f2-8e79-c7bae436ec59','ltr','442'],
 ['unavailable','ghoulcaller-gisa','b4a2c10f-c210-4984-9225-4d2eddb69051','qa','1']
];
const url=(kind,id)=>'https://cards.scryfall.io/'+kind+'/front/'+id[0]+'/'+id[1]+'/'+id+'.jpg';
const decks=Object.fromEntries(records.map(([id,slug,printing,set,cn],i)=>[id,{id,name:'Artwork QA '+id,kind:'built',cmd:[slug],cards:{[slug]:1,swamp:98,'sol-ring':1},pr:{[slug]:{id:printing,set,cn,lang:'en',artist:'Untrusted saved credit',art:url('art_crop',printing),normal:url('normal',printing),large:url('large',printing),finish:'nonfoil'}},created:1,edited:1,opened:now-i*1000,status:'draft',visibility:'private',runs:[],notes:[],tests:[],newAt:{}}]));
const expected=Object.fromEntries(records.map(([deck,slug,id])=>{const asset=raw.assets[raw.printings[id]],fallback=raw.providerFallbacks?.[id];return [deck,{source:asset?.url||fallback?.url||null,artist:asset?.artist||fallback?.artist||null,licensed:!!fallback?.licensed,printing:id}]}));
assert(expected.reviewed.source&&expected.alias.source===expected.reviewed.source&&expected.brimaz.source&&expected.licensed.source&&!expected.unavailable.source,'live exact data must include these fixture roles');
(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
 const browser=await(wk?webkit.launch():chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']}));
 const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?stripNetworkHints(bytes.toString('utf8')):bytes});
 try{
  const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await useLocalLibrary(ctx,'Current catalog test',{decks});let refreshes=0;
  await ctx.addInitScript(()=>{window.__pageArtworkWrites=0;window.__pageArtworkReads=0;const nativeFetch=window.fetch;window.fetch=function(input,...args){const url=new URL(input?.url||input,location.href);if(/\/commander-artwork(?:-rights)?\.json$/.test(url.pathname))window.__pageArtworkReads++;return nativeFetch.call(this,input,...args)};const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(args[1]==='ec5-commander-artwork-v1')window.__pageArtworkWrites++;return put.apply(this,args)}});
  await ctx.route('**/*',async r=>{
    if(new URL(r.request().url()).origin===new URL(server.base).origin)return r.continue();
    const u=r.request().url();const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'*','Cache-Control':'no-store'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    if(u===publisher){refreshes++;return r.fulfill({json:published,headers});}
    if(u.startsWith('https://cards.scryfall.io/'))return r.fulfill({path:path.join(process.cwd(),'img/sol-ring.webp'),contentType:'image/webp',headers});
    if(u.includes('/commander-artwork-rights.json'))return r.fulfill({path:path.join(process.cwd(),'data/commander-artwork-rights.json'),contentType:'application/json',headers});
    if(u.includes('/commander-artwork.json'))return r.fulfill({json:raw,headers});
    if(u.includes('api.scryfall.com/cards/collection'))return r.fulfill({json:{object:'list',data:[],not_found:r.request().postDataJSON()?.identifiers||[]},headers});
    return r.fulfill({status:503,body:'{}',headers});
  });
  const p=await ctx.newPage(),errors=[];await p.bringToFront();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);
  async function goto(route){await p.goto(server.base+'#/'+route,{waitUntil:'domcontentloaded'});}
  async function check(id,surface){
    const e=expected[id],layer=p.locator('[data-commander-cover-deck="'+id+'"][data-commander-cover-surface="'+surface+'"]').first();
    await layer.waitFor({state:'attached'});
    await p.waitForFunction(({id,surface,e})=>{
      const n=document.querySelector('[data-commander-cover-deck="'+id+'"][data-commander-cover-surface="'+surface+'"]');
      if(!n||!n.dataset.commanderCoverPresentation?.endsWith('|ready'))return false;
      const image=n.querySelector('img[data-commander-rights-image]');
      return e.source?image?.src===e.source:!image;
    },{id,surface,e});
    const a=await layer.evaluate(n=>({source:n.querySelector('img[data-commander-rights-image]')?.src||null,marker:n.dataset.commanderCoverPresentation,full:n.querySelector('img[data-commander-full-card]')?.src||null,overviewFallback:n.hasAttribute('data-overview-full-card')}));
    assert.equal(a.source,e.source);
    if(e.source){const owner=surface==='overview'?p.locator('.lay'):surface==='decklist'?p.locator('.list-chrome'):p.locator('#dt-'+id);const credit=owner.locator('[data-commander-rights]').first();
      await credit.waitFor({state:'attached'});assert.equal(await credit.textContent(),'Art by '+e.artist);
      const line=await credit.getAttribute('data-full-attribution');assert(line.includes(e.artist));if(e.licensed)assert(line.includes('respective rights holders'));
    }else if(surface==='overview'){assert(a.overviewFallback&&a.marker.includes(e.printing),'overview exact fallback marker');}else assert(a.full?.includes(e.printing),'full-card fallback must keep exact printing');
    console.log('ART_ROUTE_OK',id,surface);
  }
  await goto('home');await p.getByRole('heading',{name:'Home',exact:true}).waitFor().catch(async e=>{console.log('ART_BOOT_FAIL',await p.evaluate(()=>({route:location.hash,body:document.body.innerText.slice(0,500),scripts:[...document.scripts].map(s=>s.src.split('/').at(-1)).filter(Boolean),local:!!localStorage.ec5})),errors);throw e});await goto('decks');await p.locator('main.decks-screen').waitFor();
  const original=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks);
  for(const [id] of records)await check(id,'tile');
  for(const id of ['reviewed','alias','licensed','unavailable']){
    await goto('deck/'+id);await check(id,'overview');
    await goto('list/'+id);
    await p.locator('#listmain').waitFor();await check(id,'decklist');
  }
  await p.waitForFunction(async expected=>{
    try{
      const result=await new Promise(resolve=>{const req=indexedDB.open('ec5-shared-printings-v1',1);req.onerror=()=>resolve(null);req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('snapshots'),get=tx.objectStore('snapshots').get('ec5-commander-artwork-v1');get.onsuccess=()=>{db.close();resolve(get.result)};get.onerror=()=>{db.close();resolve(null)}}catch{db.close();resolve(null)}}});
      const hit=result||await (await caches.open('ec5-commander-artwork-v1')).match('https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json').then(r=>r?.json());
      return hit?.source?.updatedAt===expected.updatedAt&&hit?.printings?.['44d7906e-8a89-4644-acb5-46fbe97ab39f']===expected.alias;
    }catch{return false}
  },{updatedAt:published.source.updatedAt,alias:raw.printings['44d7906e-8a89-4644-acb5-46fbe97ab39f']},{timeout:25000});
  assert(refreshes>0);const saved=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks);for(const [id] of records){assert.deepEqual(saved[id].pr,original[id].pr);assert.deepEqual(saved[id].cards,original[id].cards)}
  assert.deepEqual(errors,[]);const pageWrites=await p.evaluate(()=>window.__pageArtworkWrites);if(process.env.EC_EXPECT_ARTWORK_WORKER_STORE==='1')assert.equal(pageWrites,0,'validated public record should persist off the page thread');const pageReads=await p.evaluate(()=>window.__pageArtworkReads);if(process.env.EC_EXPECT_ARTWORK_WORKER_READ==='1')assert.equal(pageReads,0,'bounded public catalog reads should run off the page thread');console.log('ART_CURRENT_ROUTE_PASS',wk?'webkit':'chromium',refreshes,'pageArtworkWrites',pageWrites,'pageArtworkReads',pageReads);
  await ctx.close();
 }finally{await browser.close();await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
