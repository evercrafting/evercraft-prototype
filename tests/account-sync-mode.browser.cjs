// Exact ordinary installed bootstrap, broker replies only synthetic.
// Independent of legacy startup or Social fixture state; no live services.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const origin='https://joinevercraft.com',broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const A='60000000-0000-4000-8000-000000000001',D='60000000-0000-4000-8000-000000000099';
const ts='2026-12-01T12:00:00Z',name='Ordinary canonical fixture deck',root=process.cwd();
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const engine=process.env.EVERCRAFT_ACCOUNT_QA_ENGINE||'chromium';
 assert(['chromium','webkit'].includes(engine));
 const browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 try{
  const device=process.env.EVERCRAFT_SIGNIN_DEVICE||'Pixel 7';
  let mode='legacy',verified=false,modeReads=0,canonicalReads=0;
  const remote=new Map([[D,{deck:{id:D,name,updated_at:ts,created_at:ts,notes:null,prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'a'.repeat(64)}]]);
  const receipts=new Map();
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
     const p=req.postDataJSON();assert.equal(p.subject,A);assert.equal(p.intent.kind,'save');
     if(receipts.has(p.mutationId))return json(200,receipts.get(p.mutationId));
     const old=remote.get(p.deckId),content=p.intent.snapshot;
     assert.equal(p.baseRevision,old?.revision??null);
     const revision=createHash('sha256').update(p.mutationId).digest('hex');
     remote.set(p.deckId,{deck:{id:p.deckId,name:content.name,updated_at:ts,created_at:ts,notes:content.notes,prefs:content.prefs,organization:content.organization,account_sync_details:content.details,visibility:'private',discover:false,friends:false},cards:content.cards,versions:content.versions,revision});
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
      action==='accountDecks.deleted'?{tombstones:[],next:null}:
      action==='accountDecks.read'?remote.get(params.deckId):
      action==='accountDecks.preferences'?{revision:'b'.repeat(64),preferences:{target:3,noInfinite:false,budget:20}}:
      action==='accountDecks.profile'?{revision:'c'.repeat(64),profile:{name:'Test player',handle:'fixture_handle',bio:'',theme:'violet',discoverable:true,acceptsRequests:true}}:null;
     assert(data,'unexpected account action '+action);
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
  let context=await setup();
  let page=await context.newPage();page.setDefaultTimeout(30000);
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.waitForFunction(()=>!!window.EvercraftAccount?.syncScope()&&window.EvercraftAccountLibraryAdmission?.()===true);
  await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  assert(modeReads>0);assert.equal(canonicalReads,0);
  const guest=await page.evaluate(()=>localStorage.ec5);
  const beforeCutoverModeReads=modeReads;
  mode='canonical';
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  // Regression for #185: the original test expected the local deck to
  // disappear. Wait for the new receipt, then prove the exact local library
  // stays visible on the real renderer, including a cold reopen.
  await page.waitForFunction(()=>window.EvercraftAccountLibraryAdmission?.()===true);
  await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  await page.close();page=await context.newPage();page.setDefaultTimeout(30000);
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.waitForFunction(()=>!!window.EvercraftAccount?.syncScope()&&window.EvercraftAccountLibraryAdmission?.()===true);
  await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  assert(modeReads>beforeCutoverModeReads,'no fresh canonical mode receipt after reopen');
  assert.equal(canonicalReads,0);
  assert.equal(await page.evaluate(()=>localStorage.ec5),guest);
  // Reproduce the owner's actual Home -> empty onboarding regression, not
  // just the Library count. A verified returning session must keep Home
  // populated, the normal dock and the original device deck accessible.
  await page.goto(origin+'/#/home');
  await page.getByRole('heading',{name:'Home',exact:true}).waitFor();
  await page.getByRole('link',{name:'Open Private device-only fixture',exact:true}).waitFor();
  assert.equal(await page.getByText('Start your first deck',{exact:true}).count(),0);
  await page.goto(origin+'/#/decks');
  await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  assert.equal(canonicalReads,0);
  assert.equal(await page.evaluate(()=>localStorage.ec5),guest);
  // Actual exact card inspector, navigation and original library after the
  // canonical mode has been verified. Reads from the retired writer must stay zero.
  await page.getByRole('link',{name:'Open Private device-only fixture',exact:true}).click();
  await page.waitForURL('**/#/list/gandalf');
   await page.locator('#listmain #sec-Commander').getByRole('button',{name:'Gandalf the White, open card detail',exact:true}).click();
  const viewer=page.getByRole('dialog',{name:'Card viewer'});
  await viewer.getByRole('heading',{name:'Gandalf the White',exact:true}).waitFor();
  await viewer.getByRole('button',{name:/Change printing LTR.*#19/}).waitFor();
  await viewer.getByRole('button',{name:'Close and return'}).click();
  await page.goto(origin+'/#/tools');
  await page.getByRole('heading',{name:'Forge',exact:true}).waitFor();
  await page.goto(origin+'/#/cards');
  await page.getByRole('heading',{name:'Sanctuary',exact:true}).waitFor();
  await page.goto(origin+'/#/home');
  await page.locator('nav.tabs button',{hasText:'Explore'}).first().click();
  await page.getByRole('button',{name:'Close Explore'}).waitFor();
  await page.getByRole('button',{name:'Close Explore'}).click();
  assert.equal(canonicalReads,0);
  // Existing device copy access is ordinary settings only, not a migration
  // popup or background network operation. Compare bytes around the actual
  // review/cancel interaction; preceding deck navigation legitimately updates recents.
  await page.goto(origin+'/#/settings/account');
  const review=page.getByRole('button',{name:'Review device decks',exact:true});
  await review.waitFor();const beforeReview=await page.evaluate(()=>localStorage.ec5);
  assert.equal(canonicalReads,0);
  await review.click();
  await page.getByRole('checkbox',{name:'Private device-only fixture',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Review selected decks',exact:true}).isDisabled(),true);
  assert.equal(canonicalReads,0);
  await page.getByRole('button',{name:'Cancel',exact:true}).last().click();
  assert.equal(await page.evaluate(()=>localStorage.ec5),beforeReview);
  assert.equal(canonicalReads,0);
  // Returning-device complete transfer, explicit ownership consent,
  // cloud readback, canonical reopen, then actual edit and second device.
  await context.close();context=await setup(false,true);verified=false;
  page=await context.newPage();page.setDefaultTimeout(30000);
  await page.goto(origin+'/#/settings/account',{waitUntil:'commit'});
  await page.getByRole('button',{name:'Review device decks',exact:true}).waitFor();
  await page.getByRole('button',{name:'Review device decks',exact:true}).click();
  await page.getByRole('checkbox',{name:'Private transfer fixture',exact:true}).check();
  await page.getByRole('button',{name:'Review selected decks',exact:true}).click();
  await page.getByRole('checkbox',{name:/These decks belong to me/}).check();
  const transferBytes=await page.evaluate(()=>localStorage.ec5);
  const reload=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
  await page.getByRole('button',{name:'Copy all and enable sync',exact:true}).click();
  await reload;
  await page.goto(origin+'/#/decks');
  await page.getByRole('heading',{name:'Private transfer fixture',exact:true}).waitFor();
  await page.waitForFunction(()=>window.EvercraftAccount?.syncScope()&&window.EvercraftAccountLibraryAdmission?.()===false);
  const copied=[...remote.values()].find(r=>r.deck.name==='Private transfer fixture');
  assert(copied);assert.equal(copied.deck.account_sync_details.native.notes[0].text,'retained note');
  assert.equal(receipts.size,1);
  assert.equal(await page.evaluate(()=>localStorage.ec5),transferBytes);
  // The retained device-only tile and the copied canonical tile display the
  // same name. Admission=false also covers the pending account transition.
  // Click the actual copied remote identity, not any outgoing same-name tile.
  assert.notEqual(copied.deck.id,'transfer','canonical copied deck needs its own identity');
  const more=page.getByRole('button',{name:'More for Private transfer fixture',exact:true})
   .and(page.locator('button[data-dmore="'+copied.deck.id+'"]'));
  try{
   await more.click();
   await page.getByRole('button',{name:'Rename deck',exact:true}).click();
  }catch(error){
   const state=await page.evaluate(()=>({hash:location.hash,admission:window.EvercraftAccountLibraryAdmission?.(),
    tiles:[...document.querySelectorAll('button[data-dmore]')].map(b=>({id:b.dataset.dmore,disabled:b.disabled,ariaDisabled:b.getAttribute('aria-disabled')})),
    sheet:[...document.querySelectorAll('.sheet:not([data-dismissing])')].map(s=>({title:s.querySelector('h3')?.textContent,rename:!!s.querySelector('[data-account-op=rename]')}))}));
   console.error('CANONICAL_TRANSFER_MENU_TRACE',JSON.stringify(state));throw error;
  }
  await page.getByLabel('Deck name').fill('Synchronized transfer fixture');
  const acknowledgment=page.waitForResponse(response=>response.url()===broker+'/account/decks/mutate'&&response.request().postDataJSON()?.deckId===copied.deck.id&&response.ok());
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.getByRole('heading',{name:'Synchronized transfer fixture',exact:true}).waitFor();
  // Observe actual broker acknowledgement, not the optimistic local title.
  await acknowledgment;
  assert.equal(remote.get(copied.deck.id).deck.name,'Synchronized transfer fixture');
  assert.equal(await page.evaluate(()=>localStorage.ec5),transferBytes);
  // A separate, truly empty device: never erase storage from a populated context.
  await context.close();context=await setup(true);verified=false;
  page=await context.newPage();page.setDefaultTimeout(30000);
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.getByRole('heading',{name,exact:true}).waitFor();
  assert(canonicalReads>0);
  await page.getByRole('heading',{name:'Synchronized transfer fixture',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.EvercraftAccountLibraryAdmission()),false);
  console.log(engine+' '+device+' device continuity and empty-device canonical transition PASS.');
  await context.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
