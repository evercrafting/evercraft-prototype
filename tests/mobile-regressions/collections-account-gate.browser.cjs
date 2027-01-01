// Collections #119 client gate regression. Exact ordinary installed bootstrap,
// broker replies only synthetic. Proves the shipped flag keeps Collections and
// Digital Binders closed for signed-in canonical accounts, and that the same
// build opens the private account inventory from Explore and the sidebar once
// the one release constant is on (served only inside this test).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const origin='https://joinevercraft.com',broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const A='60000000-0000-4000-8000-000000000001',D='60000000-0000-4000-8000-000000000099';
const ts='2026-12-01T12:00:00Z',name='Ordinary canonical fixture deck',root=process.cwd();
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.jpg':'image/jpeg'};
const target=process.env.EVERCRAFT_COLLECTIONS_QA_TARGET||(process.env.EVERCRAFT_QA_ENGINE==='webkit'?'iphone13':'pixel7');
const shots=process.env.EVERCRAFT_COLLECTIONS_QA_SHOTS||'';
const bootstrap=fs.readFileSync(path.join(root,'installed-social/auth/bootstrap.mjs'),'utf8');
const flagOff='const collectionsReleaseReady=false;',flagOn='const collectionsReleaseReady=true;';
(async()=>{
 const engine=target==='iphone13'?'webkit':'chromium';
 const browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 const contextOptions=target==='desktop'?{viewport:{width:1440,height:900}}:{...devices[target==='iphone13'?'iPhone 13':'Pixel 7']};
 try{
  // The shipped bootstrap keeps the release constant off.
  assert.equal(bootstrap.split(flagOn).length,2,'shipped bootstrap must set collectionsReleaseReady=true exactly once');
  assert(!bootstrap.includes(flagOff));
  for(const released of [true,false]){
   let verified=false,inventoryReads=0,inventoryWrites=0;
   const inventory={version:1,binders:[{id:'ordinary-collection',name:'Ordinary private binder'},{id:'long-binder',name:'Commander staples and reserved list foils'}],cards:[]};
   const receipts=new Map();
   const remote=new Map([[D,{deck:{id:D,name,updated_at:ts,created_at:ts,notes:null,prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'a'.repeat(64)}]]);
   const context=await browser.newContext({...contextOptions,serviceWorkers:'block',reducedMotion:'reduce'});
   await context.addInitScript(({origin,target})=>{
    if(location.origin!==origin||window.top!==window)return;
    if(target==='iphone13')Object.defineProperty(navigator,'standalone',{value:true});
    else if(target==='pixel7'){const old=matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:old(q);}
    if(!localStorage.getItem('fixture-mode-seeded')){
     localStorage.setItem('fixture-mode-seeded','1');
     localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),device:'d'.repeat(43),expires:Date.now()+600000}));
    }
   },{origin,target});
   await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===broker){
     const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-EverCraft-Device','Access-Control-Allow-Methods':'GET,POST','Cache-Control':'private, no-store'};
     const json=(status,data)=>route.fulfill({status,headers,json:data});
     if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(u.pathname==='/auth/providers')return json(200,{providers:['google','discord']});
     if(u.pathname==='/account/inventory/mutate'){
      assert(released,'inventory write while Collections is closed');
      const p=req.postDataJSON();inventoryWrites++;
      if(receipts.has(p.operation))return json(200,{...receipts.get(p.operation),replayed:true});
      assert.equal(p.subject,A);assert.equal(p.command.type,'create-binder');
      if(p.version!==inventory.version)return json(200,{subject:A,operation:p.operation,status:'conflict',version:inventory.version,replayed:false});
      inventory.binders.push({id:p.command.binder,name:p.command.name});inventory.version++;
      const receipt={subject:A,operation:p.operation,status:'applied',version:inventory.version,replayed:false};
      receipts.set(p.operation,receipt);return json(200,receipt);
     }
     if(u.pathname!=='/account/social/action')return json(503,{});
     const params=req.postDataJSON(),action=params.action;
     if(action==='profile.read'){verified=true;return json(200,{data:[{relationship:'self',id:A,display_name:'Test player',handle:'fixture_handle',discoverable:true,accepts_requests:true}]});}
     if(action==='accountDecks.mode'){assert.equal((await req.allHeaders()).authorization,"Bearer "+"a".repeat(43));return json(200,{data:{subject:A,data:{mode:'canonical'}}});}
     if(action.startsWith('accountDecks.')){
      assert(verified);
      if(action==='accountDecks.inventoryPage'){
       inventoryReads++;
       assert(released,'inventory read while Collections is closed');
       return json(200,{data:{subject:A,data:{status:'ok',...structuredClone(inventory),next:null}}});
      }
      const data=action==='accountDecks.list'?{decks:[...remote.values()].map(s=>({id:s.deck.id,name:s.deck.name,updated_at:s.deck.updated_at})),next:null}:
       action==='accountDecks.deleted'?{tombstones:[],next:null}:
       action==='accountDecks.read'?remote.get(params.deckId):
       action==='accountDecks.preferences'?{revision:'b'.repeat(64),preferences:{target:3,noInfinite:false,budget:20}}:
       action==='accountDecks.profile'?{revision:'c'.repeat(64),profile:{name:'Test player',handle:'fixture_handle',bio:'',theme:'violet',discoverable:true,acceptsRequests:true}}:null;
      assert(data,'unexpected account action '+action);
      return json(200,{data:{subject:A,data}});
     }
     return json(200,{data:action==='friends.ownCode'?'AB12CD34EF56':[]});
    }
    if(u.origin!==origin)return route.abort();
    const file=path.resolve(root,u.pathname.slice(1)||'index.html');
    if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
    if(!released&&u.pathname==='/installed-social/auth/bootstrap.mjs')
     return route.fulfill({status:200,contentType:'text/javascript',body:bootstrap.replace(flagOn,flagOff)});
    return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
   });
   const page=await context.newPage();page.setDefaultTimeout(30000);
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(origin+'/#/decks',{waitUntil:'commit'});
   await page.getByRole('heading',{name,exact:true}).waitFor();
   await page.waitForFunction(()=>!!window.EvercraftAccount?.syncScope()&&window.EvercraftAccountLibraryAdmission?.()===false);
   const deviceBytes=await page.evaluate(()=>localStorage.ec5??null);
   await page.locator('nav.tabs button',{hasText:'Explore'}).first().click();
   const grimoire=page.locator('#explore-layer').getByRole('link',{name:'Grimoire',exact:true});
   await grimoire.waitFor();
   const collection=page.locator('#collections-preview');
   if(!released){
    assert.equal(await grimoire.getAttribute('href'),null);
    assert.equal(await grimoire.getAttribute('aria-disabled'),'true');
    await page.getByRole('button',{name:'Close Explore'}).click();
    await page.getByRole('button',{name:'Open menu',exact:true}).click();
    await page.locator('.drawer').waitFor();
    assert.equal(await page.locator('.drawer').getByRole('link',{name:'Collections',exact:true}).count(),0);
    await page.keyboard.press('Escape');
    await page.evaluate(()=>location.hash='#/collections');
    await page.waitForTimeout(800);
    assert.equal(await collection.count(),0,'direct #/collections must not mount while closed');
    assert.equal(inventoryReads,0);assert.equal(inventoryWrites,0);
    if(shots)await page.screenshot({path:shots+'/'+target+'-closed.png',scale:'css'});
   }else{
    assert.equal(await grimoire.getAttribute('href'),'#/collections');
    if(shots)await page.screenshot({path:shots+'/'+target+'-explore.png',scale:'css'});
    await grimoire.click();
    await collection.getByRole('heading',{name:'Digital Binders',exact:true}).waitFor();
    await collection.getByRole('button',{name:'Ordinary private binder',exact:true}).waitFor();
    assert(inventoryReads>0);
    if(shots)await page.screenshot({path:shots+'/'+target+'-collections.png',scale:'css'});
    // Long binder names wrap inside the row instead of running past the screen edge.
    const strip=await page.evaluate(()=>{
      const nav=document.querySelector('#collections-preview nav.collection-binder-nav'),nr=nav.getBoundingClientRect();
      return {navRight:nr.right,navLeft:nr.left,vw:innerWidth,buttons:[...nav.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {t:b.textContent,left:r.left,right:r.right,clipped:b.scrollWidth>b.clientWidth+1};})};
    });
    for(const b of strip.buttons){
      assert(b.right<=Math.min(strip.navRight,strip.vw)+0.5&&b.left>=strip.navLeft-0.5,'binder chip cut at the edge: '+b.t+' '+JSON.stringify(strip));
      assert(!b.clipped,'binder name clipped inside its chip: '+b.t);
    }
    await collection.getByRole('button',{name:'Commander staples and reserved list foils',exact:true}).click();
    await collection.getByRole('button',{name:'Ordinary private binder',exact:true}).click();
    // The binder page label must be fully above the bottom dock once scrolled into view.
    const pages=collection.locator('nav[aria-label="Binder pages"]');
    await pages.evaluate(el=>el.scrollIntoView({block:'center'}));
    await page.waitForTimeout(200);
    const label=await pages.locator('span').evaluate(el=>{const r=el.getBoundingClientRect();const dock=document.querySelector('nav.tabs').getBoundingClientRect();return {text:el.textContent,top:r.top,bottom:r.bottom,dockTop:dock.top};});
    assert.equal(label.text,'Page 1 of 1');
    assert(label.bottom<=label.dockTop,'binder page label sits behind the bottom dock '+JSON.stringify(label));
    assert.equal(await collection.locator('.collection-binder-heading').evaluate(el=>getComputedStyle(el).fontSize),'22px');
    if(shots)await page.screenshot({path:shots+'/'+target+'-page-label.png',scale:'css'});
    await page.evaluate(()=>{document.querySelector('main.screen').scrollTop=0;});
    await collection.getByLabel('Binder name',{exact:true}).fill('Weekend binder');
    await collection.getByRole('button',{name:'Create binder',exact:true}).click();
    await collection.getByRole('button',{name:'Weekend binder',exact:true}).waitFor();
    assert.equal(inventoryWrites,1);assert.equal(inventory.version,2);
    if(shots)await page.screenshot({path:shots+'/'+target+'-binder-created.png',scale:'css'});
    await page.evaluate(()=>location.hash='#/decks');
    await collection.waitFor({state:'detached'});
    await page.getByRole('heading',{name,exact:true}).waitFor();
    await page.getByRole('button',{name:'Open menu',exact:true}).click();
    await page.locator('.drawer').getByRole('link',{name:'Collections',exact:true}).click();
    await collection.getByRole('button',{name:'Weekend binder',exact:true}).waitFor();
    if(shots)await page.screenshot({path:shots+'/'+target+'-sidebar-route.png',scale:'css'});
   }
   assert.equal(await page.evaluate(()=>localStorage.ec5??null),deviceBytes,'Collections must not touch the device library');
   assert.deepEqual(errors,[],'page errors');
   console.log(engine+' '+target+' Collections '+(released?'released: Explore + sidebar routes, private binders, create binder':'closed: Grimoire locked, no sidebar entry, direct route inert, zero inventory calls')+' PASS');
   await context.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
