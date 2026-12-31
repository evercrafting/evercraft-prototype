// EverCraft-branded sign-in and return flow, with synthetic accounts and no provider requests.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const pw=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=process.cwd();
const canonical='https://joinevercraft.com/',legacy='https://evercrafting.github.io/evercraft-prototype/';
const broker='https://evercraft-owner-social.evercraft-app.workers.dev',alias='https://auth.joinevercraft.com';
const pendingKey='evercraft:installed-pilot:v1:pending',sessionKey='evercraft:installed-pilot:v1:session';
const saved=JSON.stringify({decks:{},customSavedMarker:'Keep the original'});
const mime={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.jpg':'image/jpeg'};
const shots=process.env.EVERCRAFT_SIGNIN_SCREENSHOTS;

async function checkAppearance(page,selector){
 const result=await page.locator(selector).evaluate(el=>{
  const issues=[];
  const shown=e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible';
  for(const e of [el,...el.querySelectorAll('*')]){
   if(!shown(e)||e.closest('svg'))continue;
   const c=getComputedStyle(e);
   const direct=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
   if(direct){
    if(!/^Inter\b/.test(c.fontFamily))issues.push('font '+e.className+': '+c.fontFamily);
    if(!['13px','15px','17px','20px','22px','28px','34px'].includes(c.fontSize))issues.push('size '+c.fontSize);
   }
   if(e.matches('button,a,.si-col')||(e.tagName==='MAIN'&&location.pathname.endsWith('account-social-callback.html'))){
    for(const side of ['Top','Right','Bottom','Left']){
     if(parseFloat(c['border'+side+'Width'])>0&&c['border'+side+'Style']!=='none'&&c['border'+side+'Color']!=='rgba(0, 0, 0, 0)')issues.push('border '+e.tagName+' '+e.className);
    }
    if(c.outlineStyle!=='none'&&!e.matches(':focus-visible'))issues.push('outline '+e.className);
   }
  }
  const panels=[...document.querySelectorAll(location.pathname.endsWith('account-social-callback.html')?'main':'.signin .si-col')];
  for(const panel of panels){
   const r=panel.getBoundingClientRect();
   if(r.left<0||r.right>innerWidth+.5)issues.push('panel outside viewport');
   for(const child of panel.querySelectorAll('button,a,img,h1')){
    if(!shown(child))continue;
    const b=child.getBoundingClientRect();
    if(b.left<r.left-.5||b.right>r.right+.5||b.top<r.top-.5||b.bottom>r.bottom+.5)issues.push('child outside panel '+child.tagName);
    if(child.matches('button[data-verified-auth]')){
    const span=child.querySelector('span');
    if(span&&span.getBoundingClientRect().height>30)issues.push('wrapped provider label '+span.textContent);
   }
   if(child.matches('button,a')&&b.height<44)issues.push('small touch target '+child.textContent);
   }
  }
  if(document.documentElement.scrollWidth>innerWidth+1)issues.push('horizontal overflow');
  return issues;
 });
 assert.deepEqual(result,[]);
}

async function run(name,engine,device,widths){
 const browser=await(engine==='webkit'?pw.webkit.launch():pw.chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  async function fixture(app=canonical,opts={}){
   const context=await browser.newContext({...(device?pw.devices[device]:{viewport:{width:1280,height:800}}),deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
   const requests={starts:[],api:[],redeems:[]};
   let approvedApp=app;
   await context.addInitScript(({origin,saved})=>{
    if(location.origin===origin&&!localStorage.getItem('ec5'))localStorage.setItem('ec5',saved);
   },{origin:new URL(app).origin,saved});
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===alias||(url.origin===broker&&url.pathname==='/auth/pages-social')){
     requests.starts.push({origin:url.origin,path:url.pathname,params:Object.fromEntries(url.searchParams)});
     return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Provider</title><p>Provider authorization</p>'});
    }
    if(url.origin===broker){
     requests.api.push(url.pathname);
     if(opts.unavailable)return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':new URL(approvedApp).origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-EverCraft-Device','Access-Control-Allow-Methods':'GET, POST, OPTIONS'},json:{}});
     const headers={'Access-Control-Allow-Origin':new URL(approvedApp).origin,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-EverCraft-Device','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Cache-Control':'private, no-store'};
     if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
     if(url.pathname==='/auth/providers')return opts.providersFail
       ?route.fulfill({status:503,headers,json:{}})
       :route.fulfill({status:200,headers,json:{providers:opts.googleOnly?['google']:['google','discord']}});
     if(url.pathname==='/account/social/redeem'){
      if(opts.hold)await opts.hold;
      requests.redeems.push(req.postDataJSON());
      return route.fulfill({status:200,headers,json:{access:'a'.repeat(43),expires:Date.now()+3600000,next:approvedApp+'#/home',device:'d'.repeat(43)}});
     }
     if(url.pathname==='/account/social/action'){
      let action;try{action=req.postDataJSON().action;}catch{}
      if(action==='profile.read'&&req.headers().authorization)return route.fulfill({status:200,headers,json:{data:[{id:'60000000-0000-4000-8000-000000000001',relationship:'self',handle:'fixture_handle',display_name:'Test player'}]}});
      if(req.headers().authorization)return route.fulfill({status:200,headers,json:{data:[]}});
      return route.fulfill({status:401,headers,json:{}});
     }
     return route.fulfill({status:401,headers,json:{}});
    }
    if(url.origin===new URL(approvedApp).origin){
     const prefix=new URL(approvedApp).pathname;
     let fileName=url.pathname.slice(prefix.length)||'index.html';
     const file=path.resolve(root,fileName);
     if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
     return route.fulfill({status:200,path:file,contentType:mime[path.extname(file)]||'application/octet-stream'});
    }
    return route.abort();
   });
   const page=await context.newPage();page.setDefaultTimeout(15000);
   if(opts.width)await page.setViewportSize({width:opts.width,height:opts.height||740});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   return {context,page,requests,errors,app};
  }
  async function openSignin(f){
   await f.page.goto(f.app+'#/signin',{waitUntil:'domcontentloaded'});
   await f.page.locator('.signin button[data-verified-auth]:not([data-oauth-provider]):enabled').waitFor();
  }
  async function shot(page,label){
   if(!shots)return;
   fs.mkdirSync(shots,{recursive:true});
   await page.screenshot({path:path.join(shots,name+'-'+label+'.png'),animations:'disabled'});
  }
  async function close(f){
   try{assert.deepEqual(f.errors,[],'uncaught page errors');}finally{await f.context.close();}
  }

  for(const width of widths){
   const f=await fixture(canonical,{width,height:width===320?568:width>=1280?800:844});
   try{
    await openSignin(f);
    const p=f.page;
    await p.getByRole('button',{name:'Continue with Discord'}).waitFor();
    assert.equal(await p.locator('.signin .ec-signin-brand').getAttribute('aria-label'),'EverCraft');
    assert.equal(await p.locator('.signin .si-col').evaluate(e=>getComputedStyle(e,'::after').content),'"joinevercraft.com"');
    for(const button of ['Continue with Google','Continue with Discord']){
     const style=await p.getByRole('button',{name:button}).evaluate(e=>{const c=getComputedStyle(e);return {bg:c.backgroundColor,size:c.fontSize,font:c.fontFamily,icon:getComputedStyle(e,'::before').backgroundImage};});
     assert.equal(style.bg,'rgb(58, 58, 62)');assert.equal(style.size,'17px');assert.match(style.font,/^Inter/);
     assert.match(style.icon,/data:image\/(png|svg\+xml);base64,/);
    }
    await checkAppearance(p,'.signin');
    await shot(p,'signin-'+width);
    const before=await p.locator('.signin .si-col').boundingBox();
    await p.locator('[data-auth-status]').evaluate(e=>e.textContent='Continuing to Google…');
    assert.deepEqual(await p.locator('.signin .si-col').boundingBox(),before,'status must not move the sign-in panel');
    await p.locator('[data-auth-status]').evaluate(e=>e.textContent='');
    assert.equal(await p.evaluate(()=>localStorage.ec5),saved);
    assert.equal(f.requests.starts.length,0);
   }finally{await close(f);}
  }

  for(const provider of ['google','discord']){
   const f=await fixture();
   try{
    await openSignin(f);
    const button=f.page.getByRole('button',{name:provider==='google'?'Continue with Google':'Continue with Discord'});
    await button.click();
    await f.page.waitForURL(u=>u.pathname==='/auth/pages-social');
    assert.equal(f.requests.starts.length,1);
    const start=f.requests.starts[0];
    assert.equal(start.origin,alias);
    assert.equal(start.params.provider,provider==='google'?undefined:'discord');
    assert.equal(start.params.view,'home');
    // Return through the existing app callback, as the branded broker does.
    const state=start.params.state;
    await f.page.goto(canonical+'account-social-callback.html#code='+'c'.repeat(43)+'&state='+state,{waitUntil:'commit'});
    await f.page.waitForURL(u=>u.origin===new URL(canonical).origin&&u.pathname==='/'&&u.hash==='#/home');
    assert.equal(f.requests.redeems.length,1);
    const redeem=f.requests.redeems[0];
    assert.equal(redeem.state,state);
    assert.equal(crypto.createHash('sha256').update(redeem.verifier).digest('base64url'),start.params.challenge);
    assert.equal(await f.page.evaluate(k=>JSON.parse(localStorage.getItem(k)).access,sessionKey),'a'.repeat(43));
    assert.equal(await f.page.evaluate(k=>localStorage.getItem(k),pendingKey),null);
    assert.equal(await f.page.evaluate(()=>localStorage.ec5),saved);
   }finally{await close(f);}
  }

  {
   let release;const hold=new Promise(r=>release=r);
   const f=await fixture(canonical,{hold});
   try{
    await openSignin(f);
    await f.page.evaluate(k=>localStorage.setItem(k,JSON.stringify({state:'s'.repeat(43),verifier:'v'.repeat(43),expires:Date.now()+60000})),pendingKey);
    await f.page.goto(canonical+'account-social-callback.html#code='+'c'.repeat(43)+'&state='+'s'.repeat(43),{waitUntil:'domcontentloaded'});
    await f.page.locator('h1').waitFor({state:'visible'});
    await checkAppearance(f.page,'main');
    assert.equal(await f.page.locator('.callback-brand img').count(),2);
    assert.equal(await f.page.getByRole('link',{name:'Back to sign-in'}).isVisible(),false);
    await shot(f.page,'callback');
    release();
    await f.page.waitForURL(u=>u.pathname==='/'&&u.hash==='#/home');
   }finally{release();await close(f);}
  }

  for(const app of [canonical,legacy]){
   const f=await fixture(app);
   try{
    await openSignin(f);
    await f.page.evaluate(k=>localStorage.setItem(k,JSON.stringify({state:'s'.repeat(43),verifier:'v'.repeat(43),expires:Date.now()+60000})),pendingKey);
    await f.page.goto(app+'account-social-callback.html#code='+'c'.repeat(43)+'&state='+'x'.repeat(43),{waitUntil:'domcontentloaded'});
    await f.page.getByRole('link',{name:'Back to sign-in'}).waitFor({state:'visible'});
    assert.match(await f.page.locator('[role=status]').innerText(),/EverCraft sign-in could not finish/);
    assert.equal(f.requests.redeems.length,0);
    assert.equal(await f.page.evaluate(k=>localStorage.getItem(k),sessionKey),null);
    assert.equal(new URL(f.page.url()).hash,'');
    await checkAppearance(f.page,'main');
    if(app===canonical)await shot(f.page,'callback-failed');
    await f.page.getByRole('link',{name:'Back to sign-in'}).click();
    await f.page.locator('.signin button[data-verified-auth]:not([data-oauth-provider]):enabled').waitFor();
    assert.equal(new URL(f.page.url()).origin,new URL(app).origin);
    assert.equal(await f.page.evaluate(()=>localStorage.ec5),saved);
    if(app===legacy){
     await f.page.getByRole('button',{name:'Continue with Discord'}).click();
     await f.page.waitForURL(u=>u.pathname==='/auth/pages-social');
     assert.equal(f.requests.starts[0].origin,broker);
    }
   }finally{await close(f);}
  }

  for(const opts of [{googleOnly:true},{providersFail:true}]){
   const f=await fixture(canonical,opts);
   try{
    await openSignin(f);
    assert.equal(await f.page.getByRole('button',{name:'Continue with Discord'}).isVisible(),false);
    await f.page.getByRole('button',{name:'Continue as guest'}).click();
    await f.page.waitForFunction(()=>location.hash==='#/home'||!document.querySelector('.signin')||!document.querySelector('.signin').getClientRects().length);
    assert.equal(await f.page.evaluate(()=>localStorage.ec5),saved);
    assert.equal(f.requests.starts.length,0);
   }finally{await close(f);}
  }

  {
   const f=await fixture(canonical,{unavailable:true,width:320,height:568});
   try{
    await openSignin(f);
    await f.page.evaluate(()=>{
      document.documentElement.dataset.evercraftAuth='unavailable';
      document.querySelector('[data-auth-status]').textContent='Account verification is unavailable. Your decks are still on this device.';
    });
    const retry=f.page.getByRole('button',{name:'Retry account check'});
    await retry.waitFor({state:'visible'});
    const a=await retry.boundingBox(),b=await f.page.locator('[data-auth-status]').boundingBox(),c=await f.page.locator('.signin .si-col').boundingBox();
    assert(a.y>=c.y+c.height,'retry must be below the panel');
    assert(b.y>=a.y+a.height,'status must not overlap retry');
    await checkAppearance(f.page,'.signin');
    await shot(f.page,'unavailable');
   }finally{await close(f);}
  }
  console.log(name+': branded Google/Discord sign-in, returns, cancellation recovery and guest access passed.');
 }finally{await browser.close();}
}

(async()=>{
 const all=[
  ['iphone','webkit','iPhone 13',[320,375,430]],
  ['android','chromium','Pixel 7',[320,375,430]],
  ['desktop','chromium',null,[1280]]
 ];
 const selected=process.env.EVERCRAFT_SIGNIN_PLATFORM;
 const runs=all.filter(r=>!selected||r[0]===selected);
 assert(runs.length,'Unknown sign-in test platform');
 await Promise.all(runs.map(r=>run(...r)));
})().catch(e=>{console.error(e);process.exitCode=1;});
