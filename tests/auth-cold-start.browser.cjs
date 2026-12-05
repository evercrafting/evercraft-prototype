const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd();
const app='https://evercrafting.github.io/evercraft-prototype/', broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const owner='60000000-0000-4000-8000-000000000001';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const patchedDeck={id:'gandalf',name:'Fixture existing deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:0,created:0,edited:0,notes:[],tests:[],target:4};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const device of process.env.EVERCRAFT_STARTUP_DEVICE?[process.env.EVERCRAFT_STARTUP_DEVICE]:['iPhone 13','Pixel 7']){
   for(const scenario of process.env.EVERCRAFT_STARTUP_SCENARIO?[process.env.EVERCRAFT_STARTUP_SCENARIO]:['valid','expired','network','signed-out','guest-offline','module-unavailable']){
    const ctx=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
    const seedToken=['valid','expired','network','guest-offline'].includes(scenario);
    let release, inCheck=0, responses=0, starts=0, documentEpoch=0, resumeStatus;
    const profileVerified=new Set(), inboxReads=[];
    const waiting=new Promise(r=>release=r);
    await ctx.addInitScript(({scenario,deck,seedToken})=>{
     if(location.origin!=='https://evercrafting.github.io')return;
     if(!localStorage.getItem('fixture-initialized')){
      localStorage.setItem('fixture-initialized','1');
      localStorage.setItem('ec5',JSON.stringify({decks:{gandalf:deck}}));
      if(seedToken)localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),expires:Date.now()+60000}));
      if(scenario==='guest-offline')localStorage.setItem('evercraft:installed-pilot:v1:local-use','1');
     }
     window.fixturePaints=[];
     function record(){
      const google=[...document.querySelectorAll('[data-verified-auth]')].some(b=>b.getClientRects().length>0);
      window.fixturePaints.push({google,hash:location.hash,protectedIdentity:document.body?.innerText?.includes('Private fixture display name')||false});
      if(window.fixturePaints.length<1200)requestAnimationFrame(record);
     }
     requestAnimationFrame(record);
    },{scenario,deck:patchedDeck,seedToken});
    await ctx.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin===broker){
      if(url.pathname==='/auth/pages-social'){starts++;return route.fulfill({status:500});}
      const headers={'Access-Control-Allow-Origin':new URL(app).origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST','Cache-Control':'private, no-store'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      assert.equal(url.pathname,'/account/social/action');
      const action=req.postDataJSON().action, epoch=documentEpoch;
      if(action==='inbox.read'){
       const verified=scenario==='valid'&&profileVerified.has(epoch);
       inboxReads.push({epoch,verified});
       return route.fulfill({status:verified?200:500,headers,json:verified?{data:[]}:{} });
      }
      assert.equal(action,'profile.read');
      inCheck++;
      await waiting;
      let status=resumeStatus??(scenario==='valid'?200:scenario==='expired'?401:503);
      responses++;
      if(status===200)profileVerified.add(epoch);
      return route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(status===200?{data:[{id:owner,relationship:'self',display_name:'Private fixture display name'}]}:{})});
     }
     if(url.origin===new URL(app).origin){
      const name=url.pathname.slice(new URL(app).pathname.length)||'index.html';
      if(name==='index.html' && req.isNavigationRequest())documentEpoch++;
      if(name==='installed-social/auth/bootstrap.mjs'){
       if(scenario==='module-unavailable')return route.abort();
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
    await page.goto(scenario==='valid'?app:app+'#/home',{waitUntil:'commit'});
    if(seedToken){
      while(!inCheck)await delay(25);
      // Several frames pass with an actual pending verifier, not just a slow module.
      if(!['expired'].includes(scenario)){
       await page.locator(".home-masthead").waitFor();
       assert.equal(await page.locator("#evercraft-launch-check").isVisible(),false);
      }
      await delay(270);
      const samples=await page.evaluate(()=>window.fixturePaints.slice());
      assert(samples.length>1);
      assert(!samples.some(f=>f.google||f.hash==='#/signin'||f.protectedIdentity),device+' '+scenario+' prematurely painted');
      release();
    }
    if(scenario==='valid'){
     await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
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
    }else if(['expired','signed-out'].includes(scenario)){
     await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-out');
     await page.getByRole('button',{name:'Continue with Google'}).waitFor();
     assert.equal(await page.evaluate(()=>localStorage.getItem('evercraft:installed-pilot:v1:session')),null);
    }else{
     await page.waitForFunction(()=>document.documentElement.dataset.evercraftAuth==='unavailable');
     assert.equal(await page.getByRole('button',{name:'Continue with Google'}).isVisible(),false);
     if(!['guest-offline','network'].includes(scenario)){
      await page.getByRole('button',{name:'Retry account check'}).waitFor();
      await page.getByRole('button',{name:'Continue with local decks'}).click();
     }
     await page.locator('[data-a=drawer]').first().waitFor();
     assert.equal(new URL(page.url()).hash,'#/home');
     assert(!await page.evaluate(()=>window.fixturePaints.some(f=>f.protectedIdentity)));
     if(seedToken)assert(await page.evaluate(()=>!!localStorage.getItem('evercraft:installed-pilot:v1:session')));
    }
    if(scenario==='valid'){
     // An authenticated shell may load activity after the first visual frame.
     const expires=Date.now()+2500;
     while(!inboxReads.some(read=>read.epoch===documentEpoch)&&Date.now()<expires)await delay(25);
     assert(inboxReads.some(read=>read.epoch===documentEpoch),device+' valid startup never loaded verified notifications');
     assert(inboxReads.every(read=>read.verified),device+' loaded private notifications before this document verified its account');
    }else{
     await delay(100); // Include post-paint callbacks: an unverified shell must never load private alerts.
     assert.deepEqual(inboxReads,[],device+' '+scenario+' attempted to load private notifications');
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
