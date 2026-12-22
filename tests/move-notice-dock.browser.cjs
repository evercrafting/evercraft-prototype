// Intercepted disposable account; never reaches the production origin or broker.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {localDenyProxy,stripNetworkHints}=require('./support/profile-deny-proxy.cjs');
const wk=process.env.EVERCRAFT_QA_ENGINE==='webkit';
const legacy=process.env.EC_MOVE_ORIGIN==='legacy';
const origin=new URL(!legacy?'https://joinevercraft.com/':'https://evercrafting.github.io/evercraft-prototype/');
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
  for(const size of [[320,560],[390,664],[430,800]]){
   const route='#/cards';
   const ctx=await browser.newContext({...devices[wk?'iPhone 13':'Pixel 7'],viewport:{width:size[0],height:size[1]},serviceWorkers:'block',reducedMotion:'reduce'});
   try{
    await ctx.addInitScript(()=>{if(location.protocol!=='https:')return;
     const session='evercraft:installed-pilot:v1:session';
     if(!localStorage.getItem(session))localStorage.setItem(session,JSON.stringify({access:'a'.repeat(43),expires:Date.now()+3600000}));
     if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Dock fixture'}});
    });
    await ctx.route('**/*',async r=>{
     const req=r.request(),u=new URL(req.url());
     if(u.origin===origin.origin&&u.pathname.startsWith(origin.pathname)){
      const subpath=u.pathname.slice(origin.pathname.length);
      const file=path.resolve(base,subpath.endsWith('/')||!subpath?subpath+'index.html':subpath);
      if(!file.startsWith(base+path.sep))return r.abort();
      try{const bytes=await fs.readFile(file);return r.fulfill({body:file.endsWith('/index.html')?stripNetworkHints(bytes.toString()):bytes,contentType:formats[path.extname(file)]||'application/octet-stream'});}
      catch{return r.fulfill({status:404,body:''});}
     }
     if(legacy&&u.href==='https://joinevercraft.com/manifest.webmanifest')return r.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{name:'EverCraft'}});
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

    await page.getByRole('region',{name:'EverCraft address'}).waitFor();
    const notice=page.getByRole('region',{name:'EverCraft address'});
    const hit=await nav('home').evaluate(link=>{
     const notice=document.getElementById('ec-move-notice'),n=notice.getBoundingClientRect();
     const tabs=[...document.querySelectorAll('#capnav.tabs :is(a,button)')];
     return tabs.map(a=>{const r=a.getBoundingClientRect(),el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return {name:a.getAttribute('href'),hits:a.contains(el),gap:r.top-n.bottom};
     });
    });
    assert.equal(hit.length,5);for(const item of hit){assert(item.hits,JSON.stringify(item));assert(item.gap>=10,JSON.stringify(item));}
    await nav('home').tap();
    assert.equal(await current(),'#/home');
    assert(await notice.isVisible());
    const dismissalKey='evercraft:move:v1:notice-dismissed';
    const priorDismissal=await page.evaluate(key=>localStorage.getItem(key),dismissalKey);
    await page.evaluate(()=>location.hash='#/help');
    await view().filter({has:page.getByRole('button',{name:'Submit feedback',exact:true})}).waitFor();
    await notice.waitFor({state:'hidden'});
    const submit=page.getByRole('button',{name:'Submit feedback',exact:true});
    await submit.scrollIntoViewIfNeeded();
    assert(await submit.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }), 'The migration notice must not cover Help’s submit control');
    await page.evaluate(()=>location.hash='#/home');
    await notice.waitFor();
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),dismissalKey),priorDismissal);

    const destination=notice.getByRole('link',{name:legacy?'Move my decks':'Bring my decks'});
    assert.equal(await destination.getAttribute('href'),'move/');
    const transfer=await destination.boundingBox();
    assert(transfer.height>=44);
    if(size[0]===390){
      await Promise.all([page.waitForURL(new URL('move/',origin).href),destination.tap()]);
      assert.equal(new URL(page.url()).pathname,origin.pathname+'move/');
      await page.goBack({waitUntil:'domcontentloaded'});
      await notice.waitFor();
    }
    await notice.getByRole('button',{name:'Not now'}).tap();
    assert.equal(await notice.count(),0);
    // Age the genuine receipt as if this retained install had been reopened a
    // year later. Wait past delayed rendering (the previous immediate assertion
    // missed the seven-day snooze regression).
    assert(await page.evaluate(key=>Number(localStorage.getItem(key))>0,dismissalKey));
    await page.evaluate(key=>localStorage.setItem(key,String(Date.now()-365*864e5)),dismissalKey);
    const saved=await page.evaluate(key=>localStorage.getItem(key),dismissalKey);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForTimeout(3200);
    assert.equal(await notice.count(),0);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),dismissalKey),saved);
    console.log('PASS',wk?'WebKit':'Chromium',legacy?'legacy':'branded',size.join('x'),hit.map(x=>x.gap));
   }finally{await ctx.close();}
  }
 }finally{await browser?.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
