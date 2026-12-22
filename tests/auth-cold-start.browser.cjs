const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd();
const app='https://evercrafting.github.io/evercraft-prototype/', broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const owner='60000000-0000-4000-8000-000000000001';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const patchedDeck={id:'gandalf',name:'Fixture existing deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:0,created:0,edited:0,notes:[],tests:[],target:4};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function guestAppearance(page){
 const read=loc=>loc.evaluate(e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return {bg:c.backgroundColor,edge:c.borderTopColor,radius:c.borderTopLeftRadius,h:r.height}});
 assert.deepEqual(await read(page.getByRole("button",{name:"Continue as guest"})),{bg:"rgb(41, 42, 44)",edge:"rgba(0, 0, 0, 0)",radius:"999px",h:50});
 assert.equal((await read(page.getByRole("button",{name:"Continue with Google"}))).bg,"rgb(255, 255, 255)");
 assert.equal((await read(page.getByRole("button",{name:"Continue with Discord"}))).bg,"rgb(88, 101, 242)");
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const device of process.env.EVERCRAFT_STARTUP_DEVICE?[process.env.EVERCRAFT_STARTUP_DEVICE]:['iPhone 13','Pixel 7']){
   for(const scenario of process.env.EVERCRAFT_STARTUP_SCENARIO?[process.env.EVERCRAFT_STARTUP_SCENARIO]:['valid','expired','network','signed-out','guest-offline','module-unavailable','installed-valid','installed-renewal','installed-expired','installed-signed-out','installed-offline','installed-module-unavailable']){
    const ctx=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
    const installed=scenario.startsWith('installed-');
    const good=['valid','installed-valid','installed-renewal'].includes(scenario);
    const renewable=scenario==='installed-renewal';
    const denied=['expired','installed-expired','signed-out','installed-signed-out'].includes(scenario);
    const seedToken=good||['expired','network','guest-offline','installed-expired','installed-offline'].includes(scenario);
    let release, inCheck=0, responses=0, starts=0, documentEpoch=0, resumeStatus;
    const profileVerified=new Set(), inboxReads=[];let friendsReads=0, renewals=0,releaseMode='legacy',modeReads=0;
    const waiting=new Promise(r=>release=r);
    await ctx.addInitScript(async ({scenario,deck,seedToken,installed,device})=>{
     if(location.origin!=='https://evercrafting.github.io')return;
     if(installed&&device==='iPhone 13')Object.defineProperty(navigator,'standalone',{value:true});
     if(installed&&device==='Pixel 7'){
      const original=matchMedia.bind(window);
      window.matchMedia=query=>query==='(display-mode: standalone)'?{matches:true}:original(query);
     }
     if(!localStorage.getItem('fixture-initialized')){
      localStorage.setItem('fixture-initialized','1');
      localStorage.setItem('ec5',JSON.stringify({decks:{gandalf:deck}}));
      if(scenario==='installed-renewal'){
       const {indexedDeviceKeys}=await import('/evercraft-prototype/installed-social/device-renewal.mjs');
       const {privateKey}=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
       await indexedDeviceKeys(window).put('qa-device',privateKey);
       localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),
        expires:Date.now()-1,device:'d'.repeat(43),keyId:'qa-device'}));
      }else if(seedToken)localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),expires:Date.now()+60000}));
      if(scenario==='guest-offline')localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
     }
     window.fixturePaints=[];
     function record(){
      const google=[...document.querySelectorAll('[data-verified-auth]')].some(b=>b.getClientRects().length>0);
      window.fixturePaints.push({google,hash:location.hash,protectedIdentity:document.body?.innerText?.includes('Private fixture display name')||false});
      if(window.fixturePaints.length<1200)requestAnimationFrame(record);
     }
     requestAnimationFrame(record);
    },{scenario,deck:patchedDeck,seedToken,installed,device});
    await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin===broker){
      if(url.pathname==='/auth/pages-social'){starts++;return route.fulfill({status:500});}
      const headers={'Access-Control-Allow-Origin':new URL(app).origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST','Cache-Control':'private, no-store'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(url.pathname==='/auth/providers')return route.fulfill({status:200,headers,json:{providers:['google','discord']}});
      if(renewable&&url.pathname==='/account/social/renewal/challenge'){
       assert.equal(req.postDataJSON().device,'d'.repeat(43));
       return route.fulfill({status:200,headers,json:{nonce:'n'.repeat(43),expires:Date.now()+60000}});
      }
      if(renewable&&url.pathname==='/account/social/renewal/renew'){
       assert.match(req.postDataJSON().signature,/^[A-Za-z0-9_-]{86}$/);
       renewals++;
       return route.fulfill({status:200,headers,json:{access:'r'.repeat(43),expires:Date.now()+3600000}});
      }
      if(url.pathname==='/account/social/peer-avatar/60000000-0000-4000-8000-000000000001'){
       assert(profileVerified.has(documentEpoch),'avatar before account verification');
       return route.fulfill({status:404,headers});
      }
      // This startup suite isolates account storage; presence is independently
      // covered by the same protected mobile gate. Model its unavailable response.
      if(/^\/account\/social\/presence\/(ticket|state|peers)$/.test(url.pathname))return route.fulfill({status:503,headers,json:{}});
      assert.equal(url.pathname,'/account/social/action');
      if(renewable)assert.equal(req.headers().authorization,'Bearer '+'r'.repeat(43));
      const action=req.postDataJSON().action, epoch=documentEpoch;
      if(action==='accountDecks.mode'){
       assert(profileVerified.has(epoch),'mode before verified account');
       assert.equal(req.postDataJSON().device,'d'.repeat(43));modeReads++;
       return route.fulfill({status:200,headers,json:{data:{subject:owner,data:{mode:releaseMode}}}});
      }
      if(action.startsWith('accountDecks.')){
       assert.equal(releaseMode,'canonical');assert(profileVerified.has(epoch));
       const id='60000000-0000-4000-8000-000000000099',ts='2026-12-01T12:00:00Z',name='Ordinary canonical fixture deck';
       const data=action==='accountDecks.list'?{decks:[{id,name,updated_at:ts}],next:null}:
        action==='accountDecks.deleted'?{tombstones:[],next:null}:
        action==='accountDecks.read'?{deck:{id,name,updated_at:ts,created_at:ts,notes:null,prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'a'.repeat(64)}:
        action==='accountDecks.preferences'?{revision:'b'.repeat(64),preferences:{target:3,noInfinite:false,budget:20}}:
        action==='accountDecks.profile'?{revision:'c'.repeat(64),profile:{name:'Private fixture display name',handle:'fixture_handle',bio:'',theme:'violet',discoverable:true,acceptsRequests:true}}:null;
       assert(data,'unexpected ordinary action '+action);
       return route.fulfill({status:200,headers,json:{data:{subject:owner,data}}});
      }
      if(action==='inbox.read'){
       const verified=good&&profileVerified.has(epoch);
       inboxReads.push({epoch,verified});
       return route.fulfill({status:verified?200:500,headers,json:verified?{data:[]}:{} });
      }
      if(action==='messages.list'){
       assert(profileVerified.has(epoch));
       return route.fulfill({status:200,headers,json:{data:[]}});
      }
      if(action==='friends.read'||action==='friends.ownCode'){
       assert(profileVerified.has(epoch),'private Friends loaded before verifying the account');
       if(action==='friends.read')friendsReads++;
       return route.fulfill({status:200,headers,json:{data:action==='friends.read'?[]:'AB12CD34EF56'}});
      }
      assert.equal(action,'profile.read');
      inCheck++;
      await waiting;
      let status=resumeStatus??(good?200:denied?401:503);
      responses++;
      if(status===200)profileVerified.add(epoch);
      return route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(status===200?{data:[{id:owner,relationship:'self',handle:'fixture_handle',display_name:'Private fixture display name'}]}:{})});
     }
     if(url.origin===new URL(app).origin){
      const name=url.pathname.slice(new URL(app).pathname.length)||'index.html';
      if(name==='index.html' && req.isNavigationRequest())documentEpoch++;
      if(name==='installed-social/auth/bootstrap.mjs'){
       if(scenario.endsWith('module-unavailable'))return route.abort();
       await delay(250); // static shell paints before the delayed module
      }
      const file=path.resolve(root,name);
      if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
      return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
     }
     return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(14000);
    const deck=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf);
    await page.goto(good?app:app+(scenario==='installed-signed-out'?'#/signin':'#/home'),{waitUntil:'commit'});
    if(seedToken){
      while(!inCheck)await delay(25);
      // Several frames pass with an actual pending verifier, not just a slow module.
      await delay(270);
      const samples=await page.evaluate(()=>window.fixturePaints.slice());
      assert(samples.length>1);
      assert(!samples.some(f=>f.google||f.hash==='#/signin'||f.protectedIdentity),device+' '+scenario+' prematurely painted');
      if(installed){
       await page.locator('.home-masthead').waitFor({timeout:6500});
       assert.equal(responses,0,'installed Home must be usable before private verification finishes');
       if((scenario==='installed-valid'||renewable)){
        await page.getByRole('button',{name:'Open menu'}).first().click();
        await page.getByRole('link',{name:'Social',exact:true}).click();
        await page.locator('#staging-friends[open]').waitFor();
        assert.equal(await page.getByRole('button',{name:'Sign in to Evercraft'}).count(),0);
        assert.equal(friendsReads,0,'private Friends must wait for verified account');
       }
      }
      release();
    }
    if(good){
     await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
     if((scenario==='installed-valid'||renewable)){
      await page.getByRole('heading',{name:/Your friends/}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Sign in to Evercraft'}).count(),0);
      if(renewable){
       await page.getByRole('button',{name:'Messages',exact:true}).click();
       await page.getByText('No conversations yet.',{exact:true}).waitFor();
       assert.equal(await page.getByRole('button',{name:'Sign in to Evercraft'}).count(),0);
      }
      await page.getByRole('button',{name:'Back to Evercraft'}).click();
      await page.waitForURL(u=>u.hash==='#/home');
      // Social returns to the menu that opened it.
      await page.getByRole('button',{name:'Close menu'}).click();
      await page.locator('a.avbtn').first().click();
      await page.getByRole('link',{name:'Edit Profile'}).click();
      await page.getByRole('textbox',{name:'Username'}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Sign in to Evercraft'}).count(),0);
      await page.evaluate(()=>sessionStorage.setItem('evercraft:installed-pilot:v1:account-settings-return',String(Date.now()+60000)));
      await page.goto(app+'#/account-profile');
      await page.waitForURL(u=>u.hash==='#/profile/edit');
      await page.getByRole('textbox',{name:'Username'}).waitFor();
      await page.goto(app+'#/home');
      await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
     }
     await page.locator('[data-a=drawer]').first().waitFor();
     assert.equal(new URL(page.url()).hash,'#/home');
     resumeStatus=503;
     const beforeResume=responses;
     await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
     await page.waitForFunction(()=>document.querySelector('.home-masthead'));
     while(responses<=beforeResume)await delay(25);
     const afterResume=await page.evaluate(async()=>await window.EvercraftAccount.getStatus({force:true}));
     assert.equal(afterResume.state,'signed-in');
     assert.equal(new URL(page.url()).hash,'#/home');
     resumeStatus=undefined;
     assert(!await page.evaluate(()=>window.fixturePaints.some(f=>f.google||f.hash==='#/signin')));
     await page.reload({waitUntil:'commit'});
     await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
     await page.locator('[data-a=drawer]').first().waitFor();
     assert(!await page.evaluate(()=>window.fixturePaints.some(f=>f.google||f.hash==='#/signin')));
    }else if(installed){
     const explicitSignIn=scenario==='installed-signed-out';
     if(explicitSignIn){
      await page.getByRole('button',{name:'Continue with Google'}).waitFor();
      await guestAppearance(page);
      await page.getByRole('button',{name:'Continue as guest'}).click();
     }
     await page.locator('.home-masthead').waitFor({timeout:6500});
     if(!scenario.endsWith('module-unavailable'))await page.waitForFunction(state=>window.EvercraftAccount?.snapshot().state===state,denied?'signed-out':'unavailable');
     assert.equal(await page.getByRole('button',{name:'Continue with Google'}).isVisible(),false);
     assert.equal(new URL(page.url()).hash,'#/home');
     assert(!await page.evaluate(explicit=>window.fixturePaints.some(f=>(f.google&&!explicit)||f.protectedIdentity),explicitSignIn));
     assert.equal(await page.evaluate(()=>!!localStorage.getItem('evercraft:installed-pilot:v1:session')),scenario==='installed-offline');
     await page.reload({waitUntil:'commit'});
     await page.locator('.home-masthead').waitFor({timeout:6500});
     assert.equal(await page.getByRole('button',{name:'Continue with Google'}).isVisible(),false);
    }else if(denied){
     await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-out');
     await page.getByRole('button',{name:'Continue with Google'}).waitFor();
      await guestAppearance(page);
     assert.equal(await page.evaluate(()=>localStorage.getItem('evercraft:installed-pilot:v1:session')),null);
    }else{
     await page.waitForFunction(()=>document.documentElement.dataset.evercraftAuth==='unavailable');
     assert.equal(await page.getByRole('button',{name:'Continue with Google'}).isVisible(),false);
     if(scenario!=='guest-offline'){
      await page.getByRole('button',{name:'Retry account check'}).waitFor();
      await page.getByRole('button',{name:'Continue as guest'}).click();
     }
     await page.locator('[data-a=drawer]').first().waitFor();
     assert.equal(new URL(page.url()).hash,'#/home');
     assert(!await page.evaluate(()=>window.fixturePaints.some(f=>f.protectedIdentity)));
     if(seedToken)assert(await page.evaluate(()=>!!localStorage.getItem('evercraft:installed-pilot:v1:session')));
    }
    if(good){
     // An authenticated shell may load activity after the first visual frame.
     const expires=Date.now()+2500;
     while(!inboxReads.some(read=>read.epoch===documentEpoch)&&Date.now()<expires)await delay(25);
     assert(inboxReads.some(read=>read.epoch===documentEpoch),device+' valid startup never loaded verified notifications');
     assert(inboxReads.every(read=>read.verified),device+' loaded private notifications before this document verified its account');
    }else{
     await delay(100); // Include post-paint callbacks: an unverified shell must never load private alerts.
     assert.deepEqual(inboxReads,[],device+' '+scenario+' attempted to load private notifications');
    }
    if(renewable){
     assert.equal(renewals,1);
     // Ordinary installed bootstrap, not a manually imported test mount:
     // a verified open legacy document consumes a live mode transition.
     await page.waitForFunction(()=>window.EvercraftAccountLibraryAdmission?.()===true);
     assert(modeReads>0);
     const guest=await page.evaluate(()=>localStorage.ec5);
     releaseMode='canonical';
     await page.evaluate(()=>{location.hash='#/decks';document.dispatchEvent(new Event('visibilitychange'));});
     await page.getByRole('heading',{name:'Ordinary canonical fixture deck',exact:true}).waitFor({timeout:30000});
     assert.equal(await page.evaluate(()=>window.EvercraftAccountLibraryAdmission()),false);
     assert.equal(await page.evaluate(()=>window.__ec.persistSafe()),false);
     assert.equal(await page.evaluate(()=>localStorage.ec5),guest);
     assert.equal(await page.getByText('Fixture existing deck',{exact:true}).count(),0);
     console.log(device+' ordinary verified legacy-to-canonical mode transition: exact device copy untouched.');
    }
    assert.equal(starts,0,'boot must not start OAuth');
    assert.deepEqual(await deck(),patchedDeck);
    if(seedToken)assert(responses>=1);
    await ctx.close();
    console.log(device+' '+scenario+': correct startup + exact saved deck.');
   }
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
