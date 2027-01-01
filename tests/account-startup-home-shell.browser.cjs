// Ordinary signed-in startup: Home must not present unknown account data as empty,
// and the account-library waiting screen must retain the application header.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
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
   if(u.origin!==origin)return route.abort();
   const file=path.resolve(root,u.pathname.slice(1)||'index.html');
   if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
   return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
  });
  return context;
  };

 let context=null;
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
   const ctx=await setup(true);
   await ctx.addInitScript(({guest})=>{
     if(location.origin!=='https://joinevercraft.com'||window.top!==window)return;
     if(guest){
       localStorage.removeItem('evercraft:installed-pilot:v1:session');
       localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
     }
     window.__startupFrames=[];
     let previous='';
     const record=()=>{
       const home=document.querySelector('#app > main.home-page');
       const greet=document.getElementById('greet');
       const loading=[...document.querySelectorAll('#app > main.decks-screen:not(.primary-five) [role=status]')].some(e=>e.textContent==='Checking your account library…');
       const header=document.querySelector('#app > header.bar');
       const frame={home:!!home,empty:!!document.getElementById('home-empty-title'),
         greeting:greet?greet.textContent.trim():'',
         greetingVisible:!!greet&&getComputedStyle(greet).visibility!=='hidden'&&getComputedStyle(greet).display!=='none',
         name:document.getElementById('home-greeting-name')?.textContent||'',
         libraryLoading:loading,
         header:!!header&&header.getBoundingClientRect().height>0&&!!header.querySelector('.brand')};
       const key=JSON.stringify(frame);
       if(key!==previous){previous=key;window.__startupFrames.push(frame);}
     };
     new MutationObserver(record).observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-hidden']});
     const open=IDBFactory.prototype.open;
     IDBFactory.prototype.open=function(name,...args){
       const request=open.call(this,name,...args);
       if(name==='evercraft-account-sync-v1'&&localStorage.getItem('fixture-hold-account-db')==='1'){
         let handler=null;
         Object.defineProperty(request,'onsuccess',{configurable:true,get:()=>handler,set:fn=>{handler=fn;}});
         request.addEventListener('success',event=>{
           if(localStorage.getItem('fixture-hold-account-db')==='1'){
             window.__releaseAccountDB=()=>{localStorage.removeItem('fixture-hold-account-db');handler.call(request,event);};
           }else handler.call(request,event);
         });
       }
       return request;
     };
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
   page.on('pageerror',e=>errors.push(e.message));
   return {ctx,page};
 }
 async function seen(gate){
   const deadline=Date.now()+15000;
   while(!gate.seen){if(Date.now()>deadline)throw Error('Expected account request was not held');await new Promise(r=>setTimeout(r,25));}
 }
 const savedDeck=[...remote.values()];
 let page;
 const checkHeld=async label=>{
   const state=await page.evaluate(()=>{
     const g=document.getElementById('greet');
     return {empty:!!document.getElementById('home-empty-title'),
       greetingVisible:!!g&&getComputedStyle(g).visibility!=='hidden'&&getComputedStyle(g).display!=='none',
       greeting:g?.textContent.trim()||''};
   });
   assert.equal(state.empty,false,label+': no first-deck panel before the account library is known');
   assert.equal(state.greetingVisible,false,label+': greeting waits for the account library');
 };
 try{
   const auth=hold('profile.read'),library=hold('accountDecks.list');
   let fixture=await prepare();context=fixture.ctx;page=fixture.page;
   await page.goto(origin+'/#/home',{waitUntil:'commit'});
   await seen(auth);
   await page.locator('#app > main.home-page').waitFor();
   await checkHeld('authentication pending');
   auth.open();
   await seen(library);
   await page.locator('#app > main.home-page').waitFor();
   await checkHeld('cloud library pending');
   library.open();
   await page.waitForFunction(()=>{
     const g=document.getElementById('greet');
     return g&&getComputedStyle(g).visibility==='visible'&&document.getElementById('home-greeting-name')?.textContent==='Test player'&&
       !document.querySelector('[data-home-account-loading]');
   });
   const frames=await page.evaluate(()=>window.__startupFrames);
   assert.deepEqual(frames.filter(f=>f.home&&(f.empty||f.greetingVisible&&f.name!=='Test player')),[],
     'No transient empty state or nameless greeting during signed-in startup');
   assert.deepEqual(frames.filter(f=>f.libraryLoading&&!f.header),[],
     'Every account-library waiting screen has the app header');

   await page.evaluate(()=>{localStorage.setItem('fixture-hold-account-db','1');history.replaceState(null,'','/#/decks');});
   await page.reload({waitUntil:'commit'});
   await page.waitForFunction(()=>typeof window.__releaseAccountDB==='function');
   await page.locator('#app > main.decks-screen').getByText('Checking your account library…',{exact:true}).waitFor();
   assert.equal(await page.locator('#app > header.bar').isVisible(),true,'app header remains visible while Library waits');
   assert.equal(await page.locator('#app > header.bar .brand').isVisible(),true);
   assert.equal(await page.locator('#app > header.bar .avbtn').getAttribute('aria-disabled'),'true','waiting header controls remain restricted');
   if(process.env.EVERCRAFT_STARTUP_SCREENSHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_STARTUP_SCREENSHOTS,engine+'-waiting.png')});
   await page.evaluate(()=>window.__releaseAccountDB());
   await page.getByRole('heading',{name,exact:true}).waitFor();

   // The dot is correct even before a local save produces a Library banner.
   const dot=page.locator('#app > header.bar .avbtn [data-account-sync]');
   await dot.waitFor({state:'visible'});
   await page.waitForFunction(()=>document.querySelector('#app > header.bar .avbtn [data-account-sync]')?.dataset.accountSync==='synced');
   assert.equal(await dot.getAttribute('aria-label'),'Saved to cloud');
   assert.equal(await page.locator('#app > header.bar .avbtn > .ec-header-presence:not(.ec-header-sync):visible').count(),0,'only one avatar status dot is displayed');

   await page.evaluate(()=>location.hash='#/home');
   await page.locator('#app > main.home-page').waitFor();
   assert.equal(await page.locator('#home-empty-title').count(),0);
   await context.close();context=null;

   // A signed-in account confirmed to be empty still receives first-use actions.
   remote.clear();
   const emptyLibrary=hold('accountDecks.list');
   fixture=await prepare();context=fixture.ctx;page=fixture.page;
   await page.goto(origin+'/#/home',{waitUntil:'commit'});
   await seen(emptyLibrary);
   await page.locator('#app > main.home-page').waitFor();
   await checkHeld('empty account library pending');
   emptyLibrary.open();
   await page.locator('#home-empty-title').waitFor({state:'visible'});
   await page.waitForFunction(()=>document.getElementById('home-greeting-name')?.textContent==='Test player'&&getComputedStyle(document.getElementById('greet')).visibility==='visible');
   await context.close();context=null;
   for(const row of savedDeck)remote.set(row.deck.id,row);

   // Guest Home keeps its immediate first-use behavior.
   fixture=await prepare(true);context=fixture.ctx;page=fixture.page;
   await page.goto(origin+'/#/home',{waitUntil:'commit'});
   await page.locator('#home-empty-title').waitFor({state:'visible'});
   assert.equal(await page.locator('#greet').isVisible(),true);
   assert.equal(await page.locator('[data-account-sync]').count(),0);
   await context.close();context=null;

   assert.deepEqual(errors,[]);
   console.log(engine+' signed-in Home startup, confirmed-empty account, guest Home and Library waiting header PASS');
 }finally{openAll();release();if(context)await context.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
