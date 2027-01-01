// Exact ordinary installed bootstrap with delayed successful cloud writes and deletions.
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

 let context=await setup(true);
 try{
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.getByRole('heading',{name,exact:true}).waitFor({timeout:30000});
  const banner=page.locator('[data-account-library-message]');
  async function expectBanner(expected){
    await page.waitForFunction(text=>document.querySelector('[data-account-library-message]')?.textContent===text,expected,{timeout:10000})
      .catch(async error=>{
        console.error('Banner mismatch',{expected,actual:await banner.allTextContents(),hash:new URL(page.url()).hash});
        throw error;
      });
    assert.equal((await banner.allTextContents()).length,1);
    assert.equal(await banner.textContent(),expected);
    // Deck detail headers use a back button instead of the profile avatar.
    if(expected===''&&await page.locator('#app > header.bar .avbtn').count()===0){
      assert.match(page.url(),/\/#\/list\//);
      return;
    }
    const expectedDot=expected.includes('cloud sync pending')?'pending':'synced';
    await page.waitForFunction(state=>{
      const dots=[...document.querySelectorAll('#app > header.bar .avbtn [data-account-sync]')];
      return dots.length===1&&dots[0].dataset.accountSync===state&&getComputedStyle(dots[0]).visibility==='visible';
    },expectedDot,{timeout:10000}).catch(async error=>{
      console.error('Avatar sync dot mismatch',{expected,actual:await page.locator('#app > header.bar .avbtn').evaluateAll(nodes=>nodes.map(n=>n.outerHTML))});
      throw error;
    });
  }
  holding=true;
  await page.getByRole('button',{name:'New Deck',exact:true}).click();
  await page.getByLabel('Deck name').fill('QA Test Sync 2');
  await page.getByRole('button',{name:'Create deck',exact:true}).click();
  await page.waitForTimeout(500);
  await page.evaluate(()=>location.hash='#/decks');
  await page.getByRole('button',{name:'More for QA Test Sync 2',exact:true}).waitFor({state:'attached'});
  await expectBanner('Saved on this device · cloud sync pending');
  release();
  await expectBanner('Saved to cloud');
  assert.equal([...remote.values()].filter(r=>r.deck.name==='QA Test Sync 2').length,1);

  await page.getByRole('link',{name:'Open Ordinary canonical fixture deck',exact:true}).click();
  await page.waitForURL(`**/#/list/${D}`);
  await expectBanner('');
  await page.evaluate(()=>location.hash='#/decks');
  await page.getByRole('button',{name:'More for QA Test Sync 2',exact:true}).waitFor({state:'attached'});

  holding=true;
  await page.getByRole('button',{name:'More for QA Test Sync 2',exact:true}).click();
  await page.getByRole('button',{name:'Delete deck',exact:true}).click();
  await page.getByRole('heading',{name:'Delete deck?'}).waitFor();
  await page.getByRole('button',{name:'Delete deck',exact:true}).click();
  await page.getByRole('heading',{name:'QA Test Sync 2',exact:true}).waitFor({state:'detached'});
  await expectBanner('Deletion saved on this device · cloud sync pending');
  release();
  await expectBanner('Deletion synced to cloud');
  assert.equal(tombstones.length,1);
  assert(![...remote.values()].some(r=>r.deck.name==='QA Test Sync 2'));
  assert(!(await page.locator('body').innerText()).includes('changes save to this device first'));
  assert.deepEqual(errors,[]);
  console.log(engine+' ordinary signed-in bootstrap: create, edit view and delete banners follow cloud sync PASS');
 }finally{release();await context.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
