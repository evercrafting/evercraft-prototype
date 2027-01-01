// Signed-in reload starts independent account reads together. Ordinary installed bootstrap with delayed successful cloud writes and deletions.
// Independent of legacy startup or Social fixture state; no live services.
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


 const delay=Number(process.env.DELAY||700);
 const X='60000000-0000-4000-8000-000000000077',gone='Deleted elsewhere fixture deck';
 // A deck deleted on another device: still listed by a stale list reply, but tombstoned.
 remote.set(X,{deck:{id:X,name:gone,updated_at:ts,created_at:ts,notes:null,prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'e'.repeat(64)});
 const context=await setup(true);
 const events=[];
 await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===broker){
    let action=u.pathname;
    if(req.method()==='POST'){try{action=req.postDataJSON().action||action;}catch{}}
    const ev={action,method:req.method(),start:Date.now(),end:null};events.push(ev);
    if(req.method()!=='OPTIONS')await new Promise(r=>setTimeout(r,delay));
    ev.end=Date.now();
   }
   return route.fallback();
 });
 await context.addInitScript(()=>{
   window.__seenGone=false;window.__seenSample=false;
   const snap=()=>{const t=document.querySelector('#app > main')?.textContent||'';if(t.includes('Deleted elsewhere fixture deck'))window.__seenGone=true;if(t.includes('Gandalf the White'))window.__seenSample=true;};
   new MutationObserver(snap).observe(document,{subtree:true,childList:true,characterData:true});
 });
 try{
  const page=await context.newPage();page.setDefaultTimeout(30000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.getByRole('heading',{name,exact:true}).waitFor({timeout:45000});
  await page.getByRole('heading',{name:gone,exact:true}).waitFor({timeout:45000});
  // The deck is deleted on another device while this one is closed.
  remote.delete(X);tombstones.push({deck_id:X,revision:'f'.repeat(64),deleted_at:ts});
  events.length=0;
  await page.reload({waitUntil:'commit'});
  await page.getByRole('heading',{name,exact:true}).waitFor({timeout:45000});
  const t0=Math.min(...events.map(e=>e.start));console.log('EVENTS',JSON.stringify(events.filter(e=>e.method!=='OPTIONS').map(e=>[e.action,e.start-t0,e.end&&e.end-t0])));
  await page.waitForTimeout(delay*4);
  const find=a=>events.find(e=>e.action===a&&e.method!=='OPTIONS');
  const profile=find('profile.read'),mode=find('accountDecks.mode'),admission=events.find(e=>e.action==='communityDecks.admission'&&e.method!=='OPTIONS');
  const deleted=find('accountDecks.deleted'),list=find('accountDecks.list');
  assert(profile&&mode&&deleted&&list,'reload did not make the expected account reads');
  // Independent reads start together instead of waiting for the previous reply.
  assert(mode.start<profile.end-delay/2,'storage mode read waited for the profile read: mode '+mode.start+' profile end '+profile.end);
  if(admission)assert(admission.start<profile.end,'community admission waited for the profile read');
  assert(list.start<deleted.end-delay/2,'deck list read waited for the tombstone read: list '+list.start+' deleted end '+deleted.end);
  // Revalidation has finished; check the deleted deck never shows.
  const seen=await page.evaluate(()=>({gone:window.__seenGone,sample:window.__seenSample}));
  assert.equal(await page.getByRole('heading',{name:gone,exact:true}).count(),0,'deck deleted elsewhere is shown after reload');
  // The cached copy can paint before the tombstone reply on base too; after
  // revalidation the deck deleted elsewhere must be gone and stay gone.
  await page.waitForTimeout(delay*2);
  assert.equal(await page.getByRole('heading',{name:gone,exact:true}).count(),0,'deck deleted elsewhere returned after reload');
  assert.equal(await page.getByRole('heading',{name,exact:true}).count(),1);
  assert.deepEqual(errors,[]);
  console.log(engine+' signed-in reload starts independent account reads together and keeps remotely deleted decks hidden PASS');
 }finally{release();await context.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
