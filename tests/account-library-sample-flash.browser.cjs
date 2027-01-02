// Signed-in Library startup and reload must not flash guest sample decks.
// and the account-library waiting screen must retain the application header.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {scryfallFixtureDrain}=require('./support/scryfall-fixture-drain.cjs');
const origin='https://joinevercraft.com',broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const A='60000000-0000-4000-8000-000000000001',D='60000000-0000-4000-8000-000000000099';
const ts='2026-12-01T12:00:00Z',name='Ordinary canonical fixture deck',root=process.cwd();
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const engine=process.env.EVERCRAFT_QA_ENGINE||process.env.EVERCRAFT_ACCOUNT_QA_ENGINE||'chromium';
 assert(['chromium','webkit'].includes(engine));
 const browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 try{
  const device=engine==='webkit'?'iPhone 13':'Pixel 7';
  let mode='canonical',verified=false,modeReads=0,canonicalReads=0;
  const remote=new Map([[D,{deck:{id:D,name,updated_at:ts,created_at:ts,notes:null,prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'a'.repeat(64)}]]);
  const receipts=new Map();
  const tombstones=[];
  let holding=false;
  const waiters=[];
  const release=()=>{holding=false;for(const resolve of waiters.splice(0))resolve();};
  const setup=async(empty=false,transfer=false)=>{
  const context=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
  // Preserve native rejection behavior and observe fetch/route settlement
  // before intentional document lifecycle boundaries in this fixture.
  const scryfall=scryfallFixtureDrain({observeExternal:true});
  await context.addInitScript(()=>{
    if(window!==window.top)return;
    // Observe all cross-origin fetch and body activity, including non-Scryfall data.
    const state={pending:0,activity:0};
    window.__viewerExternalRequests=state;
    const begin=()=>{state.pending++;state.activity++;};
    const end=()=>{state.pending--;state.activity++;};
    const observe=promise=>{
      begin();
      promise.then(end,end);
      return promise;
    };
    const external=new WeakSet();
    const nativeFetch=window.fetch;
    window.fetch=function(input,...rest){
      const promise=nativeFetch.call(this,input,...rest);
      let cross=false;
      try{cross=new URL(input?.url||input,location.href).origin!==location.origin;}catch{}
      if(!cross)return promise;
      promise.then(response=>external.add(response),()=>{});
      return observe(promise);
    };
    for(const method of ["json","text"]){
      const native=Response.prototype[method];
      Response.prototype[method]=function(...args){
        const promise=native.apply(this,args);
        return external.has(this)?observe(promise):promise;
      };
    }
  });
  await context.addInitScript(({origin,device,empty,transfer})=>{
   if(location.origin!==origin||window.top!==window)return;
   if(device==='iPhone 13')Object.defineProperty(navigator,'standalone',{value:true});
   else{const old=matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:old(q);}
   if(!localStorage.getItem('fixture-mode-seeded')){
    localStorage.setItem('fixture-mode-seeded','1');
    if(transfer)localStorage.ec5=JSON.stringify({decks:{transfer:{id:'transfer',name:'Private transfer fixture',kind:'built',cmd:[],cards:{},pr:{},notes:[{text:'retained note'}],target:3,opened:1797897600000,created:1797897600000,edited:1797897600000}}});
    else if(!empty)localStorage.ec5=JSON.stringify({decks:{gandalf:{id:'gandalf',name:'Private device-only fixture',kind:'import',cmd:['gandalf-the-white'],cards:{'gandalf-the-white':1,plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:1797897600000,created:1797897600000,edited:1797897600000,notes:[],tests:[],target:4}}});
    localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),device:'d'.repeat(43),expires:Date.now()+600000}));
   }
  },{origin,device,empty,transfer});
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===broker){
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-EverCraft-Device','Access-Control-Allow-Methods':'GET,POST','Cache-Control':'private, no-store'};
    const json=(status,data)=>route.fulfill({status,headers,json:data});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(u.pathname==='/auth/providers')return json(200,{providers:['google','discord']});
    if(u.pathname==='/account/decks/mutate'){
     assert.equal(mode,'canonical');assert(verified);
     const p=req.postDataJSON();assert.equal(p.subject,A);
     if(receipts.has(p.mutationId))return json(200,receipts.get(p.mutationId));
     if(holding)await new Promise(resolve=>waiters.push(resolve));
     const old=remote.get(p.deckId);
     assert.equal(p.baseRevision,old?.revision??null);
     const revision=createHash('sha256').update(p.mutationId).digest('hex');
     if(p.intent.kind==='delete'){
       remote.delete(p.deckId);
       tombstones.push({deck_id:p.deckId,revision,deleted_at:ts});
       tombstones.sort((x,y)=>x.deck_id.localeCompare(y.deck_id));
     }else{
       assert.equal(p.intent.kind,'save');
       const content=p.intent.snapshot;
       remote.set(p.deckId,{deck:{id:p.deckId,name:content.name,updated_at:ts,created_at:ts,notes:content.notes,prefs:content.prefs,organization:content.organization,account_sync_details:content.details,visibility:'private',discover:false,friends:false},cards:content.cards,versions:content.versions,revision});
     }
     const receipt={subject:A,deckId:p.deckId,mutationId:p.mutationId,status:'applied',revision};receipts.set(p.mutationId,receipt);return json(200,receipt);
    }
    if(u.pathname!=='/account/social/action')return json(503,{});
    const params=req.postDataJSON(),action=params.action;
    if(action==='profile.read'){
      verified=true;return json(200,{data:[{relationship:'self',id:A,display_name:'Test player',handle:'fixture_handle',discoverable:true,accepts_requests:true}]});
    }
    if(action==='accountDecks.mode'){
     assert.equal((await req.allHeaders()).authorization,"Bearer "+"a".repeat(43));assert.deepEqual(params,{action,device:'d'.repeat(43)});modeReads++;
     return json(200,{data:{subject:A,data:{mode}}});
    }
    if(action.startsWith('accountDecks.')){
     assert.equal(mode,'canonical');assert(verified);canonicalReads++;
     const data=action==='accountDecks.list'?{decks:[...remote.values()].map(s=>({id:s.deck.id,name:s.deck.name,updated_at:s.deck.updated_at})).sort((a,b)=>a.id.localeCompare(b.id)),next:null}:
      action==='accountDecks.deleted'?{tombstones,next:null}:
      action==='accountDecks.read'?remote.get(params.deckId):
      action==='accountDecks.preferences'?{revision:'b'.repeat(64),preferences:{target:3,noInfinite:false,budget:20}}:
      action==='accountDecks.profile'?{revision:'c'.repeat(64),profile:{name:'Test player',handle:'fixture_handle',bio:'',theme:'violet',discoverable:true,acceptsRequests:true}}:null;
     assert(data!==undefined&&data!==null,'unexpected account action '+action);
     return json(200,{data:{subject:A,data}});
    }
    // Presence, Social and notification behavior have independent existing
    // protected browser suites. Only ordinary verified storage is in scope.
    return json(200,{data:action==='friends.ownCode'?'AB12CD34EF56':[]});
   }
   if(u.href==='https://api.scryfall.com/cards/collection' && ['OPTIONS','POST'].includes(req.method()))return scryfall.fulfill(route,async route=>{
    const headers={
     'Access-Control-Allow-Origin':origin,
     'Access-Control-Allow-Methods':'POST, OPTIONS',
     'Access-Control-Allow-Headers':req.headers()['access-control-request-headers']||'content-type'
    };
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const {identifiers}=req.postDataJSON();
    assert(Array.isArray(identifiers),'expected a Scryfall collection lookup');
    return route.fulfill({status:200,headers,json:{object:'list',data:[],not_found:identifiers,has_more:false}});
   });
   if(u.origin!==origin)return route.abort();
   const file=path.resolve(root,u.pathname.slice(1)||'index.html');
   if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
   return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
  });
  return {context,scryfall};
  };


 let context=null,scryfall=null,phaseLabel='setup';
 const gates=new Map();
 function hold(action){
   let resolve;
   const gate={seen:false};
   gate.promise=new Promise(r=>resolve=r);
   gate.open=()=>{if(gates.get(action)===gate)gates.delete(action);resolve();};
   gates.set(action,gate);return gate;
 }
 const openAll=()=>{for(const gate of [...gates.values()])gate.open();};
 const errors=[];
 async function prepare(guest=false){
   const {context:ctx,scryfall:observer}=await setup(true);
   scryfall=observer;
   await ctx.addInitScript(({guest})=>{
     if(location.origin!=='https://joinevercraft.com'||window.top!==window)return;
     if(guest){
       localStorage.removeItem('evercraft:installed-pilot:v1:session');
       localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
     }
     window.__libraryFrames=[];
     let previous='';
     const record=()=>{
       const main=document.querySelector('#app > main.decks-screen');
       if(!main)return;
       const list=main.querySelector('#dlist');
       const frame={
         decks:[...(list?.querySelectorAll('.library-cover')||[])].map(e=>e.id),
         sample:(list?.textContent||'').includes('Gandalf'),
         waiting:(main.textContent||'').includes('Checking your account library…'),
         list:list?list.textContent.replace(/\s+/g,' ').trim():'',
         count:main.querySelector('.deck-library-count .cnt')?.textContent??'',
         results:main.querySelector('#library-results-count')?.textContent??''
       };
       const key=JSON.stringify(frame);
       if(key!==previous){previous=key;window.__libraryFrames.push(frame);}
     };
     new MutationObserver(record).observe(document,{subtree:true,childList:true,characterData:true,attributes:true});
   },{guest});
   await ctx.route('**/*',async route=>{
     const req=route.request(),u=new URL(req.url());
     if(u.origin===broker&&req.method()==='POST'){
       let action='';try{action=req.postDataJSON().action||'';}catch{}
       const gate=gates.get(action);
       if(gate){gate.seen=true;await gate.promise;}
     }
     return route.fallback();
   });
   const page=await ctx.newPage();page.setDefaultTimeout(15000);
   await observer.attach(page);
   page.on('pageerror',e=>{errors.push(e.message);console.error('Library pageerror during '+phaseLabel+':',e.stack||e.message);});
   return {ctx,page};
 }
 async function seen(gate){
   const deadline=Date.now()+15000;
   while(!gate.seen){if(Date.now()>deadline)throw Error('Expected account request was not held');await new Promise(r=>setTimeout(r,25));}
 }
 let page;
 const state=()=>page.evaluate(()=>{
   const main=document.querySelector('#app > main.decks-screen'),list=main?.querySelector('#dlist');
   return {text:(main?.innerText||'').replace(/\s+/g,' ').trim(),
     decks:[...(list?.querySelectorAll('.library-cover')||[])].map(e=>e.id),
     sample:(list?.textContent||'').includes('Gandalf'),
     list:list?list.textContent.replace(/\s+/g,' ').trim():'',
     count:main?.querySelector('.deck-library-count .cnt')?.textContent??'',
     results:main?.querySelector('#library-results-count')?.textContent??''};
 });
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 async function checkPending(label){
   await page.locator('#app > main.decks-screen').waitFor();
   await settle();
   const s=await state();
   assert.equal(s.sample,false,label+': sample decks must not appear before the account is known');
   assert.equal(s.count,'',label+': no device deck count before the account is known');
   assert.equal(s.results,'',label+': no device result count before the account is known');
   assert(s.text.includes('Checking your account library…'),label+': Library shows the account waiting state: '+JSON.stringify(s));
 }
 async function assertNoTransientSamples(label){
   const frames=await page.evaluate(()=>window.__libraryFrames);
   assert(frames.length>0,label+': Library frames were recorded');
   assert.deepEqual(frames.filter(f=>f.sample),[],label+': sample decks appeared during startup');
   assert.deepEqual(frames.filter(f=>f.decks.some(id=>id!=='dt-'+D)),[],label+': unexpected decks appeared');
 }
 const close=async()=>{openAll();await scryfall.drain(phaseLabel+': before context close');await context.close();context=null;scryfall=null;};
 try{
   let fixture=await prepare();context=fixture.ctx;page=fixture.page;
   for(const phase of ['initial','reload']){
     if(phase==='reload')await scryfall.drain('signed-in: before real reload');
     phaseLabel='signed-in '+phase;
     const auth=hold('profile.read');
     if(phase==='initial')await page.goto(origin+'/#/decks',{waitUntil:'commit'});
     else await page.reload({waitUntil:'commit'});
     await seen(auth);
     await page.locator('#app > main.decks-screen').waitFor();
     await settle();
     const pending=await state();
     const cached=pending.decks.length===1&&pending.decks[0]==='dt-'+D;
     if(!(phase==='reload'&&cached))await checkPending(phase+' authentication pending');
     if(!cached){
       await page.locator('#dq').fill('Gandalf');
       await settle();
       await checkPending(phase+' search pending');
       await page.locator('#dq').fill('');
       await page.locator('#dsort').selectOption('name');
       await settle();
       await checkPending(phase+' sort pending');
     }
     auth.open();
     await page.getByRole('heading',{name,exact:true}).waitFor();
     await page.waitForFunction(()=>document.querySelector('#app > header.bar .avbtn [data-account-sync]')?.dataset.accountSync==='synced');
     await settle();
     await assertNoTransientSamples('signed-in '+phase);
     assert.equal(await page.getByRole('heading',{name,exact:true}).count(),1);
   }
   await close();

   fixture=await prepare(true);context=fixture.ctx;page=fixture.page;
   for(const phase of ['initial','reload']){
     if(phase==='reload')await scryfall.drain('guest: before real reload');
     phaseLabel='guest '+phase;
     if(phase==='initial')await page.goto(origin+'/#/decks',{waitUntil:'commit'});
     else await page.reload({waitUntil:'commit'});
     await page.waitForFunction(()=>document.querySelector('#app > main.decks-screen #dlist')?.textContent.includes('Gandalf'));
     const s=await state();
     assert(s.decks.length>0,'guest Library still shows sample decks');
     assert.equal(await page.locator('[data-account-sync]').count(),0);
     await page.locator('#dq').fill('no matching deck fixture');
     await page.waitForFunction(()=>document.querySelector('#dlist')?.textContent.includes('No deck matches'));
     await page.locator('#dq').fill('');
     await page.waitForFunction(()=>document.querySelector('#dlist')?.textContent.includes('Gandalf'));
   }
   await close();

   remote.clear();
   phaseLabel='confirmed-empty account';
   fixture=await prepare();context=fixture.ctx;page=fixture.page;
   const auth=hold('profile.read');
   await page.goto(origin+'/#/decks',{waitUntil:'commit'});
   await seen(auth);
   await checkPending('empty account authentication pending');
   auth.open();
   await page.waitForFunction(()=>document.querySelector('#app > header.bar .avbtn [data-account-sync]')?.dataset.accountSync==='synced');
   await page.waitForFunction(()=>{
     const main=document.querySelector('#app > main.decks-screen');
     return main?.querySelector('#dlist')&&!main.textContent.includes('Checking your account library…');
   });
   await settle();
   const empty=await state();
   assert.equal(await page.locator('[data-library-account-hold],[data-library-account-loading]').count(),0,'confirmed-empty account is not held');
   assert.deepEqual({decks:empty.decks,list:empty.list,count:empty.count,results:empty.results},
     {decks:[],list:'No deck matches “”.',count:'0',results:'0 decks'},'confirmed-empty account keeps its existing Library');
   await page.locator('#dq').fill('no matching deck fixture');
   await page.waitForFunction(()=>document.querySelector('#library-results-count')?.textContent==='0 decks');
   assert.equal(await page.locator('[data-library-account-hold]').count(),0);
   await close();


   // A signed-in account using a device library gets its own device decks
   // once that storage mode is confirmed.
   mode='legacy';
   phaseLabel='device library';
   fixture=await prepare();context=fixture.ctx;page=fixture.page;
   const deviceAuth=hold('profile.read');
   await page.goto(origin+'/#/decks',{waitUntil:'commit'});
   await seen(deviceAuth);
   await checkPending('device library authentication pending');
   deviceAuth.open();
   await page.waitForFunction(()=>document.querySelector('#app > main.decks-screen #dlist')?.textContent.includes('Gandalf'));
   assert.equal(await page.locator('[data-library-account-hold],[data-library-account-loading]').count(),0,'confirmed device library is not held');
   await close();

   assert.deepEqual(errors,[]);
   console.log(engine+' signed-in Library startup and reload, guest samples and confirmed-empty account PASS');
 }finally{openAll();if(context)await context.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
