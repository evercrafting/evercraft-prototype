const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const pageURL='https://evercrafting.github.io/evercraft-prototype/',broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const app=new URL(pageURL), root=process.cwd(), key='evercraft:installed-pilot:v1:session';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']});
 try{
  for(const device of process.env.EVERCRAFT_SIGNIN_DEVICE?[process.env.EVERCRAFT_SIGNIN_DEVICE]:['iPhone 13','Pixel 7']){
   const context=await browser.newContext({...devices[device],serviceWorkers:'block',reducedMotion:'reduce'});
   const calls=[];
   let brandedImageRequests=0, callbackScriptRequests=0;
   await context.addInitScript(({device,key})=>{
    if(location.origin!=='https://evercrafting.github.io')return;
    window.visibleSignInMissingMark=[];
    function watch(){
      const form=document.querySelector('.signin'),button=form?.querySelector('[data-verified-auth]');
      if(form?.getClientRects().length&&button?.getClientRects().length&&
         !form.querySelector('svg.si-logo use[href="#evercraft-signin-art"]'))window.visibleSignInMissingMark.push(location.hash);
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
   },{device,key});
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
   await page.waitForFunction(()=>document.querySelector('.signin svg.si-logo use')?.getAttribute('href')==='#evercraft-signin-art');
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
   const library=()=>page.evaluate(()=>JSON.parse(localStorage.ec5).decks);
   const before=await library();
   await page.evaluate(()=>{
     window.shared=[];
     Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.shared.push(data)}});
   });
   await page.locator('[data-a=drawer]').first().click();
   await page.locator('[data-a=share-application]').click();
   await page.waitForFunction(()=>window.shared.length===1);
   assert.equal(await page.evaluate(()=>window.shared[0].url),'https://joinevercraft.com/join/');
   await page.locator('.drawer').waitFor({state:'detached'});
   await page.goto(pageURL+'#/decks');
   await page.locator('[data-dmore=gandalf]').first().click();
   await page.locator('[data-a=sharedeck]').click();
   await page.locator('[data-a=sharelist]').click();
   assert.match(await page.locator('#extext').inputValue(),/99 Plains/);
   await page.locator('[data-a=exshare]').click();
   const exported=await page.evaluate(()=>window.shared[1]);
   assert.match(exported.text,/99 Plains/);
   assert(!exported.url&&!/https:|Sign-out keeps this fixture/.test(exported.text));
   await page.goto(pageURL+'#/settings');
   for(const route of ['privacy','terms'])await page.locator('a[href="https://joinevercraft.com/'+route+'/"]').waitFor();
   await page.goto(pageURL+'#/home');
   await page.locator('.home-masthead').waitFor();
   assert.deepEqual(await library(),before);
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
})().catch(e=>{console.error(e);process.exitCode=1});
