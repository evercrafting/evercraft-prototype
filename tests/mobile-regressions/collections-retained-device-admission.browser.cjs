// Activation-only retained device boundary: even when the candidate enables
// Collections, a verified legacy or retained canonical device must not open
// inventory before explicit transfer. #1173 owns fresh canonical gate/read/write
// coverage. No live requests or real user credentials; original protected
// account-sync-mode test is untouched.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
const origin='https://joinevercraft.com',broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const subject='60000000-0000-4000-8000-000000000001',root=fs.realpathSync(process.cwd());
const access='a'.repeat(43),device='d'.repeat(43);
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const bootstrap=fs.readFileSync(path.join(root,'installed-social/auth/bootstrap.mjs'),'utf8');
assert.equal(bootstrap.split('const collectionsReleaseReady=true;').length,2,'requires exact activation candidate');
assert(!bootstrap.includes('const collectionsReleaseReady=false;'));
function localAsset(url){
 try{
  const parts=decodeURIComponent(url.pathname).split('/').filter(Boolean);
  if(parts.some(p=>p.startsWith('.')||p==='node_modules'||p.includes('\\')))return null;
  const f=fs.realpathSync(path.resolve(root,...(parts.length?parts:['index.html'])));
  return f.startsWith(root+path.sep)&&fs.statSync(f).isFile()&&mime[path.extname(f)]?f:null;
 }catch{return null;}
}
async function scenario(browser,viewport){
 const profile=engine==='webkit'?'iPhone 13':'Pixel 7';
 const context=await browser.newContext({...devices[profile],viewport,serviceWorkers:'block',reducedMotion:'reduce'});
 let activeMode='legacy',verified=false,modeReads=0,canonicalReads=0,inventoryReads=0,unexpected=false;
 const errors=[];
 try{
  await context.routeWebSocket('**/*',ws=>ws.close());
  await context.addInitScript(({origin,access,device,ios})=>{
   if(location.origin!==origin||window.top!==window)return;
   if(ios)Object.defineProperty(navigator,'standalone',{value:true});
   else{const old=matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:old(q);}
   if(localStorage.getItem('collection-fixture-seeded'))return;
   localStorage.setItem('collection-fixture-seeded','1');
   localStorage.ec5=JSON.stringify({decks:{retained:{id:'retained',name:'Private device-only fixture',kind:'import',cmd:['gandalf-the-white'],cards:{'gandalf-the-white':1,plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:1797897600000,created:1797897600000,edited:1797897600000,notes:[],tests:[],target:4}}});
   localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access,device,expires:Date.now()+600000}));
  },{origin,access,device,ios:profile==='iPhone 13'});
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin&&req.method()==='GET'){
    const file=localAsset(u);
    return file?route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]}):route.fulfill({status:404,body:''});
   }
   if(u.origin!==broker)return route.abort();
   const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-EverCraft-Device','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Cache-Control':'private, no-store'};
   const json=(status,data)=>route.fulfill({status,headers,json:data});
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(u.pathname==='/auth/providers'&&req.method()==='GET')return json(200,{providers:['google','discord']});
   if(u.pathname!=='/account/social/action'||req.method()!=='POST'||u.search){
    if(u.pathname.startsWith('/account/decks/')||u.pathname.startsWith('/account/inventory/'))unexpected=true;
    return json(503,{});
   }
   const h=await req.allHeaders();
   if(h.authorization!=='Bearer '+access){unexpected=true;return route.abort();}
   const params=req.postDataJSON(),action=params?.action;
   if(params?.device!==device){unexpected=true;return route.abort();}
   if(action==='profile.read'){
    verified=true;return json(200,{data:[{relationship:'self',id:subject,display_name:'Test player',handle:'fixture_handle',discoverable:true,accepts_requests:true}]});
   }
   if(action==='accountDecks.mode'){
    assert(verified);modeReads++;return json(200,{data:{subject,data:{mode:activeMode}}});
   }
   if(typeof action==='string'&&action.startsWith('accountDecks.')){
    canonicalReads++;
    if(action==='accountDecks.inventoryPage')inventoryReads++;
    unexpected=true;return route.abort();
   }
   // Existing read-only startup Social consumers are not acceptance subjects.
   if(typeof action==='string'&&(/\.(?:read|list)$/.test(action)||['friends.ownCode','friends.blocks','messages.thread'].includes(action)))return json(200,{data:action==='friends.ownCode'?'AB12CD34EF56':[]});
   // Unrelated writes are not emulated or forwarded.
   return json(503,{});
  });
  let page=await context.newPage();page.setDefaultTimeout(30000);
  page.on('pageerror',()=>errors.push(true));
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.waitForFunction(()=>!!window.EvercraftAccount?.syncScope()&&window.EvercraftAccountLibraryAdmission?.()===true);
  await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  assert(modeReads>0);assert.equal(canonicalReads,0);
  const deviceBytes=await page.evaluate(()=>localStorage.ec5);
  const collection=()=>page.locator('#collections-preview');
  const assertLocked=async()=>{
   await page.locator('nav.tabs button',{hasText:'Explore'}).first().click();
   const grimoire=page.locator('#explore-layer').getByRole('link',{name:'Grimoire',exact:true});
   await grimoire.waitFor();assert.equal(await grimoire.getAttribute('href'),null);assert.equal(await grimoire.getAttribute('aria-disabled'),'true');
   await page.getByRole('button',{name:'Close Explore'}).click();
   await page.getByRole('button',{name:'Open menu',exact:true}).click();
   await page.locator('.drawer').waitFor();
   assert.equal(await page.locator('.drawer').getByRole('link',{name:'Collections',exact:true}).count(),0);
   await page.keyboard.press('Escape');
   // Match the existing #1173 bounded route-observation window.
   await page.evaluate(()=>location.hash='#/collections');
   await page.waitForTimeout(800);
   assert.equal(await collection().count(),0,'direct retained device route must not mount inventory');
   assert.equal(inventoryReads,0);assert.equal(canonicalReads,0);
   await page.evaluate(()=>location.hash='#/decks');
   await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  };
  await assertLocked();
  // Verify the canonical receipt on a cold reopen of the same retained device.
  // Preserve the real transfer/consent contract; no automatic cloud adoption.
  const before=modeReads;activeMode='canonical';verified=false;
  await page.close();page=await context.newPage();page.setDefaultTimeout(30000);
  page.on('pageerror',()=>errors.push(true));
  await page.goto(origin+'/#/decks',{waitUntil:'commit'});
  await page.waitForFunction(()=>!!window.EvercraftAccount?.syncScope()&&window.EvercraftAccountLibraryAdmission?.()===true);
  await page.getByRole('heading',{name:'Private device-only fixture',exact:true}).waitFor();
  assert(modeReads>before,'no fresh canonical mode receipt after reopen');
  await assertLocked();
  assert.equal(await page.evaluate(()=>localStorage.ec5),deviceBytes);
  assert.equal(unexpected,false,'unexpected broker action');
  assert.deepEqual(errors,[],'page error');
  console.log(engine+' '+viewport.width+' retained device Collections admission PASS');
 }finally{await context.close();}
}
(async()=>{
 const browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}));
 try{
  // Each route has its own account/session and storage; no shared test state.
  const cases=[{width:320,height:844},{width:390,height:844},{width:430,height:844}];
  const results=await Promise.allSettled(cases.map(c=>scenario(browser,c)));
  const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
