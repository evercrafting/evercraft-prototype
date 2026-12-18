// Intercepted disposable account; never reaches the production origin or broker.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {localDenyProxy,stripNetworkHints}=require('./support/profile-deny-proxy.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const origin=new URL(wk?'https://joinevercraft.com/':'https://evercrafting.github.io/evercraft-prototype/');
const broker='https://evercraft-owner-social.evercraft-app.workers.dev';
const base=process.cwd();
const formats={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const owner='40000000-0000-4000-8000-000000000001',friend='40000000-0000-4000-8000-000000000002';
(async()=>{
 const deny=await localDenyProxy();
 let browser;
 try{
  browser=await(wk?webkit.launch({proxy:deny.proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy:deny.proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,
    args:['--no-sandbox','--disable-gpu','--disable-background-networking'],ignoreDefaultArgs:['--disable-dev-shm-usage']}));
  for(const route of ['#/account-friends','#/account-messages','#/former-route']){
   const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    await ctx.addInitScript(()=>{if(location.protocol!=='https:')return;
     localStorage.setItem('evercraft:move:v1:notice-dismissed',String(Date.now()));
     const session='evercraft:installed-pilot:v1:session';
     if(!localStorage.getItem(session))localStorage.setItem(session,JSON.stringify({access:'a'.repeat(43),expires:Date.now()+3600000}));
     if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Dock fixture'}});
    });
    await ctx.route('**/*',async r=>{
     const req=r.request(),u=new URL(req.url());
     if(u.origin===origin.origin&&u.pathname.startsWith(origin.pathname)){
      const file=path.resolve(base,u.pathname.slice(origin.pathname.length)||'index.html');
      if(!file.startsWith(base+path.sep))return r.abort();
      try{const bytes=await fs.readFile(file);return r.fulfill({body:file.endsWith('/index.html')?stripNetworkHints(bytes.toString()):bytes,contentType:formats[path.extname(file)]||'application/octet-stream'});}
      catch{return r.fulfill({status:404,body:''});}
     }
     if(u.origin!==broker||u.pathname!=='/account/social/action')return r.abort();
     const headers={'Access-Control-Allow-Origin':origin.origin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'private,no-store'};
     if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
     const {action,peer}=req.postDataJSON();
     const person={id:friend,display_name:'Reader fixture',relationship:'friend',handle:'reader-fixture'};
     const me={id:owner,display_name:'Dock fixture',relationship:'self',handle:'dock-fixture'};
     const data=action==='profile.read'?[peer?person:me]:action==='friends.read'?[person]:[];
     if(!['profile.read','friends.read','messages.list','inbox.read','group.list','group.pending'].includes(action))return r.fulfill({status:400,headers,json:{data:null}});
     return r.fulfill({headers,json:{data}});
    });
    const page=await ctx.newPage();page.setDefaultTimeout(10000);
    const nav=key=>page.locator('#capnav.tabs a[href="#/'+key+'"]');
    const view=()=>page.locator('#app>main.screen');
    const modal=page.locator('#staging-friends[open]');
    const current=()=>page.evaluate(()=>location.hash);
    await page.goto(origin.href+route,{waitUntil:'domcontentloaded'});
    if(route.startsWith('#/account-')){
     await modal.waitFor();
     await modal.getByRole('button',{name:'Back to Evercraft'}).tap();
     await modal.waitFor({state:'hidden'});
    }
    await nav('cards').tap();
    await page.locator('.directory-page').waitFor();
    const before=await page.evaluate(()=>history.length);
    await nav('home').tap();
    await page.locator('#home-title').waitFor();
    assert.equal(await current(),'#/home','fallback URL must not become the Home tab bookmark');
    assert.equal(await modal.count(),0,'Home must not re-open Social');
    assert.equal(await page.evaluate(()=>history.length),before,'explicit Home tap does not add an entry');
    const bookmark=await view().evaluate(node=>{node.scrollTop=190;return node.scrollTop;});
    assert.ok(bookmark>80,'fixture has actual Home scroll space');
    await nav('decks').tap();
    await page.locator('.decks-screen').waitFor();
    await nav('home').focus();await page.keyboard.press('Enter');
    await page.locator('#home-title').waitFor();
    assert.equal(await view().evaluate(n=>n.scrollTop),bookmark,'genuine Home remembers its scroll');
    await nav('home').tap();
    await page.waitForFunction(()=>document.querySelector('#app>main.screen')?.scrollTop===0);
    assert.equal(await current(),'#/home');
    console.log((wk?'WebKit':'Chromium')+' '+route+' -> real Home, keyboard scroll return, touch reselect and no history growth PASS');
   }finally{await ctx.close();}
  }
 }finally{await browser?.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
