/* Both Chromium mobile profiles; installed flags and broker are synthetic. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd(), app='https://evercrafting.github.io/evercraft-prototype/';
const origin=new URL(app).origin, prefix=new URL(app).pathname;
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.webmanifest':'application/manifest+json','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const owner={id:'60000000-0000-4000-8000-000000000001',relationship:'self',handle:'fixture',display_name:'Fixture Person'};
const start=new URL(JSON.parse(fs.readFileSync('manifest.webmanifest')).start_url,app);
assert.equal(start.href,app+'#/home');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  for(const device of ['iPhone 13','Pixel 7']){
   let docSerial=0;
   const friendLookups=[];
   const ctx=await browser.newContext({...devices[device],serviceWorkers:'block'});
   await ctx.addInitScript(({device,origin})=>{
    if(location.origin!==origin)return;
    // Explicit fixture modes; a native Home Screen launch is not emulated.
    const mode=sessionStorage.getItem('fixtureMode')||'installed';
    if(mode==='installed'&&device==='iPhone 13')Object.defineProperty(navigator,'standalone',{value:true});
    if(mode==='installed'&&device==='Pixel 7'){
      const mq=matchMedia.bind(window);
      window.matchMedia=query=>query==='(display-mode: standalone)'?{matches:true}:mq(query);
    }
    const restore=sessionStorage.getItem('fixtureRestore');
    if(restore){
      sessionStorage.removeItem('fixtureRestore');
      history.replaceState(JSON.parse(restore),'',location.href);
    }
    if(!localStorage.getItem('fixture-initialized')){
      localStorage.setItem('fixture-initialized','1');
      localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),expires:Date.now()+600000}));
      localStorage.setItem('evercraft:installed-pilot:v1:resume','messages');
    }
    window.fixtureInitialHistoryLength=history.length;
    window.fixtureDocumentMarker=crypto.randomUUID();
   },{device,origin});
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===broker){
      const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'private,no-store'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(u.pathname==='/auth/providers')return route.fulfill({headers,json:{providers:['google','discord']}});
      if(u.pathname!=='/account/social/action')return route.fulfill({status:404,headers});
      const {action,q}=req.postDataJSON();
      if(action==='friends.find')friendLookups.push(q);
      const data=action==='profile.read'?[owner]:action==='friends.ownCode'?'AB12CD34EF56':[];
      return route.fulfill({headers,json:{data}});
    }
    if(u.origin===origin&&u.pathname.startsWith(prefix)){
      const file=path.resolve(root,u.pathname.slice(prefix.length)||'index.html');
      if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
      if(path.basename(file)==='index.html'&&req.isNavigationRequest())docSerial++;
      return route.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
    }
    return route.abort();
   });
   const page=await ctx.newPage(), dialog=page.locator('#staging-friends');
   page.setDefaultTimeout(12000);
   await page.goto(start.href);
   assert.equal(new URL(page.url()).hash,'#/home',device+' stale global Social preference overrides manifest Home');
   assert.equal(await dialog.isVisible(),false,device+' stale global Social preference must not open the dialog');
   await page.getByRole('button',{name:'Open menu'}).first().click();
   const drawer=page.locator('.drawer');
   const glass=()=>drawer.evaluate(el=>getComputedStyle(el).backdropFilter);
   const originalGlass=await glass();
   assert.match(originalGlass,/blur/);
   await page.getByRole('link',{name:'Social',exact:true}).click();
   await dialog.getByRole('heading',{name:/Your friends/}).waitFor();
   assert.equal(new URL(page.url()).hash,'#/account-friends');
   assert.equal(await glass(),'none','covered Home drawer still blurs');
   const before=docSerial, marker=await page.evaluate(()=>window.fixtureDocumentMarker);
   const other=await ctx.newPage();
   await other.goto('about:blank');await other.bringToFront();await page.bringToFront();await other.close();
   assert.equal(await page.evaluate(()=>window.fixtureDocumentMarker),marker);
   assert.equal(await dialog.isVisible(),true);
   await page.goBack();
   await page.waitForURL(app+'#/home');await dialog.waitFor({state:'hidden'});
   assert.equal(docSerial,before,'Back from real in-app Social uses the existing document');
   assert.equal(await glass(),originalGlass);
   // Exercise the animated return as well as browser Back. The drawer is
   // visible again during the slide, before the modal actually closes.
   await page.getByRole('link',{name:'Social',exact:true}).click();
   await dialog.getByRole('heading',{name:/Your friends/}).waitFor();
   assert.equal(await glass(),'none');
   const duringExit=await dialog.evaluate(el=>{
     el.querySelector('[data-social-exit]').click();
     return [el.open,el.hasAttribute('data-social-exit-motion'),
       getComputedStyle(document.querySelector('.drawer')).backdropFilter];
   });
   assert.deepEqual(duringExit,[true,true,originalGlass]);
   await dialog.waitFor({state:'hidden'});
   await page.waitForURL(app+'#/home');
   assert.equal(await glass(),originalGlass);
   const restored={evercraftSocialEntry:{back:'#/home'},evercraftFriendPanel:'add',fixtureState:'preserved'};
   await page.goto('about:blank');
   await page.goto(start.href);
   assert.equal(new URL(page.url()).hash,'#/home');
   assert.equal(await dialog.isVisible(),false);
   await page.goto('about:blank');
   await page.goto(app+'#/account-messages'); // intentional, has no internal state
   await dialog.getByRole('searchbox',{name:'Search conversations'}).waitFor();
   assert.equal(new URL(page.url()).hash,'#/account-messages');
   await page.goto('about:blank');
   await page.goto(app+'#/account-friends?friend=AB12CD34EF56');
   await dialog.getByRole('heading',{name:'Add a friend',exact:true}).waitFor();
   await dialog.getByText('No match. Check the username, code, or link and try again.',{exact:true}).waitFor();
   assert.deepEqual(friendLookups,['AB12CD34EF56']);
   await page.goto('about:blank');
   await page.goto(app+'#/account-messages/sign-in-failed'); // existing account return
   await dialog.getByRole('searchbox',{name:'Search conversations'}).waitFor();
   assert.equal(new URL(page.url()).hash,'#/account-messages/sign-in-failed');
   await page.goto('about:blank');
   await page.goto(app+'#/new?notification-test=opened'); // existing push landing
   assert.equal(new URL(page.url()).hash,'#/new?notification-test=opened');
   await page.evaluate(restored=>{
     sessionStorage.setItem('fixtureMode','browser');
     sessionStorage.setItem('fixtureRestore',JSON.stringify(restored));
     sessionStorage.removeItem('evercraft:installed-pilot:v1:pending-friend');
   },restored);
   await page.goto('about:blank');
   await page.goto(app+'#/account-friends');
   await dialog.getByRole('heading',{name:'Add a friend',exact:true}).waitFor();
   assert.equal(new URL(page.url()).hash,'#/account-friends');
   console.log(device+': manifest Home, stale preference, a new Home document, in-app entry and Back, retained document, exact link, invite, auth return, push, browser deep link passed');
   await ctx.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
