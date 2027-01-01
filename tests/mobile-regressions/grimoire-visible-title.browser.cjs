// Actual retained-device Grimoire route: visible page and section headings,
// title not selectable, responsive containment and unchanged library bytes.
// All broker replies are synthetic; no live inventory writes.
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
 let activeMode='canonical',verified=false,modeReads=0,canonicalReads=0,inventoryReads=0,inventoryWrites=0,unexpected=false;
 const inventory={version:1,binders:[{id:'retained-account-binder',name:'Private account binder'}],cards:[]};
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
   if(u.pathname==='/account/inventory/mutate'){
    inventoryWrites++;unexpected=true;return json(503,{});
   }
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
    assert.equal((await req.allHeaders()).authorization,"Bearer "+"a".repeat(43));modeReads++;return json(200,{data:{subject,data:{mode:activeMode}}});
   }
   if(action==='accountDecks.inventoryPage'){
    assert.equal(activeMode,'canonical');assert(verified);inventoryReads++;
    return json(200,{data:{subject,data:{status:'ok',...structuredClone(inventory),next:null}}});
   }
   if(typeof action==='string'&&action.startsWith('accountDecks.')){
    canonicalReads++;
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
  await page.locator('nav.tabs button',{hasText:'Explore'}).first().click();
  const grimoire=page.locator('#explore-layer').getByRole('link',{name:'Grimoire',exact:true});
  await page.waitForFunction(()=>document.querySelector('#explore-layer [data-explore-grimoire]')?.getAttribute('href')==='#/collections');
  assert.equal(inventoryReads,0,'inventory is private until entry');
  await grimoire.click();
  await collection().getByRole('button',{name:'Private account binder',exact:true}).waitFor();
  assert(inventoryReads>0);
  const title=collection().getByRole('heading',{name:'Grimoire',exact:true});
  const inventoryHeading=collection().getByRole('heading',{name:'Collections',exact:true});
  const binderHeading=collection().getByRole('heading',{name:'Digital Binders',exact:true});
  for(const width of [320,375,390,430,1280]){
   await page.setViewportSize({width,height:844});
   await page.evaluate(async()=>{await document.fonts.ready;document.querySelector('main.screen').scrollTop=0;await new Promise(resolve=>requestAnimationFrame(resolve));});
   const bounds=await collection().evaluate(root=>{
    const title=root.querySelector('header h1'),inventory=root.querySelector('header h2.collection-inventory-heading'),binders=root.querySelector('.collection-binder-heading'),stats=root.querySelector('.collection-stats');
    const info=el=>{const r=el.getBoundingClientRect(),style=getComputedStyle(el);return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,font:style.fontSize,select:style.userSelect||style.webkitUserSelect||style.getPropertyValue('-webkit-user-select'),clip:style.clipPath,opacity:Number(style.opacity)}};
    return {title:info(title),inventory:info(inventory),stats:info(stats),binders:info(binders),vw:innerWidth};
   });
   assert.equal(bounds.title.font,'28px');assert.equal(bounds.inventory.font,'22px');assert.equal(bounds.binders.font,'22px');
   assert(bounds.title.w>100&&bounds.title.h>=28&&bounds.title.clip==='none'&&bounds.title.opacity===1,'Grimoire title is actually visible '+JSON.stringify(bounds));
   assert.equal(bounds.title.select,'none','title cannot acquire selection handles');
   assert(bounds.title.bottom<=bounds.inventory.y&&bounds.inventory.bottom<=bounds.stats.y&&bounds.stats.bottom<=bounds.binders.y,'page title, ownership and binder sections are distinct and ordered');
   for(const b of [bounds.title,bounds.inventory,bounds.stats,bounds.binders])assert(b.x>=0&&b.right<=bounds.vw+1&&b.h>0,'section stays on screen '+JSON.stringify(bounds));
   await title.waitFor();await inventoryHeading.waitFor();await binderHeading.waitFor();
  }
  await collection().getByRole('button',{name:'Private account binder',exact:true}).click();
  await collection().getByRole('button',{name:'Unfiled',exact:true}).click();
  await title.waitFor();assert.equal(await title.innerText(),'Grimoire');
  assert.equal(await page.evaluate(()=>localStorage.ec5),deviceBytes,'no deck mutation');
  assert.equal(inventoryWrites,0);assert.equal(canonicalReads,0);assert(!unexpected);
  assert.deepEqual(errors,[]);
  console.log(engine,'Grimoire visible title, Collections and Digital Binders responsive hierarchy, read-only scope PASS');
 }finally{await context.close();}
}
(async()=>{
 const browser=await(engine==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{await scenario(browser,{width:390,height:844});}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
