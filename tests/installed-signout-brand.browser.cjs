const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const byAddress={legacy:'https://evercrafting.github.io/evercraft-prototype/',branded:'https://joinevercraft.com/'};
const pageURL=byAddress[process.env.EVERCRAFT_SIGNIN_ADDRESS||'legacy'];
assert(pageURL,'Use legacy or branded test address');
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const app=new URL(pageURL), root=process.cwd(), key='evercraft:installed-pilot:v1:session';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 try{
  for(const device of process.env.EVERCRAFT_SIGNIN_DEVICE?[process.env.EVERCRAFT_SIGNIN_DEVICE]:['iPhone 13','Pixel 7']){
   const context=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
   const calls=[];
   let brandedImageRequests=0, callbackScriptRequests=0;
   await context.addInitScript(({device,key,origin})=>{
    if(location.origin!==origin)return;
    window.visibleSignInMissingMark=[];
    function watch(){
      const form=document.querySelector('.signin'),button=form?.querySelector('[data-verified-auth]');
      if(form?.getClientRects().length&&button?.getClientRects().length&&
         !form.querySelector('.ec-signin-brand[aria-label="EverCraft"] img[src$="evercraft-wordmark-ivory.svg"]'))window.visibleSignInMissingMark.push(location.hash);
      requestAnimationFrame(watch);
    }
    requestAnimationFrame(watch);
    if(device==='iPhone 13')Object.defineProperty(navigator,'standalone',{value:true});
    else{
      const old=matchMedia.bind(window);
      window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:old(q);
    }
    if(!localStorage.fixtureSignout){
      localStorage.fixtureSignout='1';
      localStorage.ec5=JSON.stringify({decks:{gandalf:{id:'gandalf',name:'Sign-out keeps this fixture',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:0,created:0,edited:0,notes:[],tests:[],target:4}}});
      localStorage.setItem(key,JSON.stringify({access:'a'.repeat(43),expires:Date.now()+120000}));
    }
   },{device,key,origin:app.origin});
   await context.route('**/*',async route=>{
    const request=route.request(),u=new URL(request.url());
    if(u.origin===broker){
     const headers={'Access-Control-Allow-Origin':app.origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST','Cache-Control':'private, no-store'};
     if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(u.pathname==='/auth/providers')return route.fulfill({status:200,headers,json:{providers:['google','discord']}});
     if(u.pathname==='/account/social/revoke'){calls.push('revoke');return route.fulfill({status:200,headers,json:{}});}
     if(u.pathname==='/account/social/action'){
       const action=request.postDataJSON().action;
       if(action==='profile.read')return route.fulfill({status:200,headers,json:{data:[{relationship:'self',id:'60000000-0000-4000-8000-000000000001',display_name:'Test player',handle:'fixture_handle',discoverable:true,accepts_requests:true}]}});
       return route.fulfill({status:200,headers,json:{data:[]}});
     }
     if(u.pathname.startsWith('/auth/'))calls.push('oauth');
     return route.fulfill({status:404,headers});
    }
    if(u.origin!==app.origin || !u.pathname.startsWith(app.pathname))return route.abort();
    if(u.pathname.endsWith('/installed-social/installed-ui/callback.mjs')){callbackScriptRequests++;return route.abort();}
    if(/(?:discord-mark|evercraft-logo-red)\.svg$|sign-in\.css$/.test(u.pathname)){brandedImageRequests++;return route.abort();}
    const file=path.resolve(root,u.pathname.slice(app.pathname.length)||'index.html');
    if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
    return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
   });
   const page=await context.newPage();page.setDefaultTimeout(16000);
   await page.goto(pageURL+'#/home',{waitUntil:'commit'});
   await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
   await page.waitForFunction(()=>document.querySelector('#home-greeting-name')?.textContent==='Test player');
   const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf);
   await page.locator('[data-a=drawer]').first().click();
   await page.getByRole('button',{name:/^sign out$/i}).click();
   await page.waitForURL(u=>u.hash==='#/signin');
   const google=page.getByRole('button',{name:'Continue with Google'});
   const discord=page.getByRole('button',{name:'Continue with Discord'});
   await google.waitFor();await discord.waitFor();
   assert.equal(await google.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(255, 255, 255)');
   assert.match(await google.evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/data:image\/png;base64,/);
   assert.equal(await discord.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(88, 101, 242)');
   assert.match(await discord.evaluate(e=>getComputedStyle(e,'::before').backgroundImage),/data:image\/svg\+xml;base64,/);
   const mark=page.locator('.signin .ec-signin-brand[role="img"][aria-label="EverCraft"]');
   const artwork=mark.locator('img');
   assert.equal(await artwork.count(),2);
   for(const [i,filename] of ['evercraft-icon-small-red.svg','evercraft-wordmark-ivory.svg'].entries()){
    assert.equal(await artwork.nth(i).evaluate(async img=>{
     await img.decode();
     return img.naturalWidth>0?new URL(img.currentSrc).pathname.split('/').at(-1):'';
    }),filename);
   }
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf),saved);
   assert.deepEqual(await page.evaluate(()=>window.visibleSignInMissingMark),[]);
   await page.reload({waitUntil:'commit'});
   await discord.waitFor();
   assert.equal(new URL(page.url()).hash,'#/signin');
   if(process.env.EVERCRAFT_SIGNIN_PREVIEW&&device==='iPhone 13')await page.screenshot({path:process.env.EVERCRAFT_SIGNIN_PREVIEW,animations:'disabled'});
   const guest=page.getByRole('button',{name:'Continue as guest',exact:true});
   assert.equal(await guest.evaluate(b=>{
     const divider=b.previousElementSibling;
     return divider.textContent==='OR' && divider.previousElementSibling.dataset.oauthProvider==='discord'
       && b.getBoundingClientRect().bottom<=innerHeight && b.offsetWidth===divider.previousElementSibling.offsetWidth;
   }),true);
   await guest.click();
   await page.waitForURL(u=>u.hash==='#/home');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.gandalf.name),'Sign-out keeps this fixture');
   assert.equal(calls.filter(x=>x==='revoke').length,1);
   assert.equal(calls.includes('oauth'),false);
   assert.equal(brandedImageRequests,0);
   assert.deepEqual(await page.evaluate(()=>window.visibleSignInMissingMark),[]);
   await page.locator('.home-masthead').waitFor();
   assert.equal(await page.evaluate(()=>window.EvercraftAccount.snapshot().state),'signed-out');
   assert.equal(await page.locator('#home-greeting-name').textContent(),'');
   const library=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
   const before=await library();
   // Simulate a successful provider return. No provider credentials or real account.
   await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({access:'b'.repeat(43),expires:Date.now()+120000})),key);
   for(let attempt=0;attempt<2;attempt++){
     await page.reload({waitUntil:'commit'});
     await page.waitForFunction(()=>window.EvercraftAccount?.snapshot().state==='signed-in');
     await page.locator('.home-masthead').waitFor();
     assert.deepEqual(await library(),before);
   }
   const callback=await context.newPage();
   await callback.goto(pageURL+'account-social-callback.html',{waitUntil:'domcontentloaded'});
   const heading=callback.locator('h1');
   await heading.waitFor({state:'attached'});
   const progress=await heading.evaluate(el=>{
     const visibility=()=>getComputedStyle(el).visibility;
     const timing=getComputedStyle(el).animationDelay;
     const animation=el.getAnimations()[0];
     if(!animation)return {timing};
     animation.pause();
     animation.currentTime=0;
     const before=visibility();
     animation.currentTime=800;
     return {timing,before,after:visibility()};
   });
   assert.deepEqual(progress,{timing:'0.7s',before:'hidden',after:'visible'});
   const failure=await callback.locator('[role=status]').evaluate(el=>{
     el.textContent='Fixture return failure';
     return el.getClientRects().length&&getComputedStyle(el).visibility==='visible';
   });
   assert.equal(failure,true,'errors should not wait for progress text');
   assert.equal(await callback.locator('html').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(16, 18, 20)');
   assert.equal(await callback.locator('body').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(16, 18, 20)');
   assert.equal(callbackScriptRequests,1,'callback should be dark even with its module blocked');
   await callback.close();
   console.log(device+': intentional sign-out opens the branded sign-in and local decks still work.');
   await context.close();
  }
 }finally{await browser.close()}
 // Account compatibility is part of the existing installed mobile check.
 // Use the same isolated synthetic-account fixture and the runner's browser;
 // no workflow permission, real account or production network is involved.
 const {spawnSync}=require('node:child_process');
 const account=spawnSync(process.execPath,[path.join(__dirname,'account-sync-classic-shell.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:240000,env:{...process.env,BROWSER:'chromium',
     CHROMIUM_PATH:process.env.EVERCRAFT_QA_CHROMIUM||process.env.CHROMIUM_PATH||''}
 });
 assert.equal(account.error,undefined,'account compatibility browser execution failed');
 assert.equal(account.status,0,'account compatibility browser regression failed');
 // Ordinary production bootstrap transition, not just the isolated mount.
 const mode=spawnSync(process.execPath,[path.join(__dirname,'auth-cold-start.browser.cjs')],{
   cwd:root,stdio:'inherit',timeout:120000,env:{...process.env,
     EVERCRAFT_STARTUP_DEVICE:process.env.EVERCRAFT_SIGNIN_DEVICE||'Pixel 7',
     EVERCRAFT_STARTUP_SCENARIO:'installed-renewal'}
 });
 assert.equal(mode.error,undefined,'ordinary release-mode browser execution failed');
 assert.equal(mode.status,0,'ordinary verified mode transition regression failed');
})().catch(e=>{console.error(e);process.exitCode=1});
