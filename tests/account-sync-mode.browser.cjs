// Exact ordinary installed bootstrap, broker replies only synthetic.
// Independent of legacy startup or Social fixture state; no live services.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const origin='https://joinevercraft.com',broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const A='60000000-0000-4000-8000-000000000001',D='60000000-0000-4000-8000-000000000099';
const ts='2026-12-01T12:00:00Z',name='Ordinary canonical fixture deck',root=process.cwd();
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 try{
  const device=process.env.EVERCRAFT_SIGNIN_DEVICE||'Pixel 7';
  const context=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
  let mode='legacy',verified=false,modeReads=0,canonicalReads=0,inventoryReads=0;
  await context.addInitScript(({origin,device})=>{
   if(location.origin!==origin||window.top!==window)return;
   if(device==='iPhone 13')Object.defineProperty(navigator,'standalone',{value:true});
   else{const old=matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:old(q);}
   if(!localStorage.getItem('fixture-mode-seeded')){
    localStorage.setItem('fixture-mode-seeded','1');
    localStorage.ec5=JSON.stringify({decks:{gandalf:{id:'gandalf',name:'Private device-only fixture',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:0,created:0,edited:0,notes:[],tests:[],target:4}}});
    localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),device:'d'.repeat(43),expires:Date.now()+600000}));
   }
  },{origin,device});
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===broker){
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-EverCraft-Device','Access-Control-Allow-Methods':'GET,POST','Cache-Control':'private, no-store'};
    const json=(status,data)=>route.fulfill({status,headers,json:data});
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(u.pathname==='/auth/providers')return json(200,{providers:['google','discord']});
    if(u.pathname!=='/account/social/action')return json(503,{});
    const params=req.postDataJSON(),action=params.action;
    if(action==='profile.read'){
      verified=true;return json(200,{data:[{relationship:'self',id:A,display_name:'Test player',handle:'fixture_handle',discoverable:true,accepts_requests:true}]});
    }
    if(action==='accountDecks.mode'){
     assert(verified);assert.deepEqual(params,{action,device:'d'.repeat(43)});modeReads++;
     return json(200,{data:{subject:A,data:{mode}}});
    }
    if(action.startsWith('accountDecks.')){
     assert.equal(mode,'canonical');assert(verified);canonicalReads++;
     if(action==='accountDecks.inventoryPage')inventoryReads++;
     const data=action==='accountDecks.inventoryPage'?{status:'ok',version:1,binders:[{id:'ordinary-collection',name:'Ordinary private binder'}],cards:[],next:null}:
      action==='accountDecks.list'?{decks:[{id:D,name,updated_at:ts}],next:null}:
      action==='accountDecks.deleted'?{tombstones:[],next:null}:
      action==='accountDecks.read'?{deck:{id:D,name,updated_at:ts,created_at:ts,notes:null,prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'a'.repeat(64)}:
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
  const page=await context.newPage();page.setDefaultTimeout(30000);
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.waitForFunction(()=>!!window.EvercraftAccount?.syncScope()&&window.EvercraftAccountLibraryAdmission?.()===true);
  await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  assert(modeReads>0);assert.equal(canonicalReads,0);assert.equal(inventoryReads,0);
  const guest=await page.evaluate(()=>localStorage.ec5);
  mode='canonical';
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('heading',{name,exact:true}).waitFor();
  assert(canonicalReads>0);
  assert.equal(await page.evaluate(()=>window.EvercraftAccountLibraryAdmission()),false);
  // Ordinary builds intentionally do not expose the developer-only __ec API.
  // Verify the real admission seal and exact preserved device bytes instead.
  assert.equal(await page.evaluate(()=>localStorage.ec5),guest);
  assert.equal(await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).count(),0);
  // Ordinary release must expose the same protected Collections route, not a fixture-only mount.
  await page.getByRole('button',{name:'Explore',exact:true}).click();
  await page.locator('#explore-layer').getByRole('link',{name:'Collections',exact:true}).click();
  const collection=page.locator('#collections-preview');
  await collection.getByRole('heading',{name:'Digital Binders',exact:true}).waitFor();
  await collection.getByRole('button',{name:'Ordinary private binder',exact:true}).waitFor();
  assert(inventoryReads>0);assert.equal(await page.evaluate(()=>localStorage.ec5),guest);
  await page.evaluate(()=>location.hash='#/decks');await collection.waitFor({state:'detached'});
  await page.getByRole('heading',{name,exact:true}).waitFor();
  await page.getByRole('button',{name:'Open menu',exact:true}).click();
  await page.locator('.drawer').getByRole('link',{name:'Collections',exact:true}).click();
  await collection.getByRole('button',{name:'Ordinary private binder',exact:true}).waitFor();
  console.log(device+' ordinary verified legacy-to-canonical transition and owner Collections routes PASS; exact device copy untouched.');
  await context.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
