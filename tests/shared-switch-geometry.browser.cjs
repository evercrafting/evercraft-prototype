const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const deny=require('./support/profile-deny-proxy.cjs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.argv[2]==='webkit'?webkit:chromium;
const addresses=['https://joinevercraft.com/'];
const desktop=process.argv[2]==='desktop';
const service='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session';
const token=['a','b','c'].map(n=>n.repeat(43));
const root=process.cwd();
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
(async()=>{
 const closed=await deny.localDenyProxy();
 const browser=await engine.launch({...engine===chromium&&{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking'],ignoreDefaultArgs:['--disable-dev-shm-usage']},proxy:closed.proxy});
 try{for(const base of addresses){
   const u=new URL(base), profile={
     relationship:'self',id:'60000000-0000-4000-8000-000000000001',display_name:'Disposable owner',
     bio:'',theme:'violet',handle:'fixture_owner',discoverable:false,accepts_requests:true
   }, outsider={...profile,id:'60000000-0000-4000-8000-000000000002',handle:'fixture_outsider',display_name:'Disposable outsider'};
   const writes=[];
   const session=async i=>{
     const ctx=await browser.newContext({...devices[desktop?'Desktop Chrome':engine===webkit?'iPhone 13':'Pixel 7'],serviceWorkers:'block',reducedMotion:desktop?'no-preference':'reduce'});
     await ctx.addInitScript(({origin,key,value})=>{
       if(location.origin===origin&&!sessionStorage.seed){
         sessionStorage.seed="1";
         if(value)localStorage.setItem(key,JSON.stringify({access:value,expires:Date.now()+600000}));
       }
     },{origin:u.origin,key,value:token[i]});
     await ctx.route('**/*',async route=>{
       const req=route.request(), url=new URL(req.url());
       if(url.origin===service){
         const headers={'Access-Control-Allow-Origin':u.origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'GET,POST','Cache-Control':'private, no-store'};
         if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
         if(url.pathname==='/auth/providers')return route.fulfill({headers,json:{providers:['google','discord']}});
         if(url.pathname!=='/account/social/action')return route.fulfill({status:404,headers});
         const actor=token.indexOf(req.headers().authorization?.split(' ')[1]);
         const input=req.postDataJSON();
         assert.equal(req.headers().origin,u.origin);
         assert.equal(req.headers().cookie,undefined);
         if(actor<0)return route.fulfill({status:401,headers});
         const row=actor===2?outsider:profile;
         if(input.action==='profile.read'){
           assert.deepEqual(Object.keys(input),['action']);
           return route.fulfill({headers,json:{data:[{...row}]}});
         }
         if(input.action==='settings.read')return route.fulfill({headers,json:{data:{providers:['google'],friendRequests:true,directMessages:false,canRequestDeletion:true}}});
         if(input.action==='profile.update'){writes.push(input);throw Error('Unexpected Profile network write in style fixture');}
         return route.fulfill({headers,json:{data:[]}});
       }
       if(u.origin!==new URL(addresses[0]).origin&&url.href===addresses[0]+'manifest.webmanifest'){
         return route.fulfill({headers:{'Access-Control-Allow-Origin':u.origin},path:path.join(root,'manifest.webmanifest'),contentType:'application/manifest+json'});
       }
       if(url.origin!==u.origin||!url.pathname.startsWith(u.pathname))return route.abort();
       const file=path.resolve(root,url.pathname.slice(u.pathname.length)||'index.html');
       if(!file.startsWith(root+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404});
       if(file.endsWith('/index.html'))return route.fulfill({body:deny.stripNetworkHints(fs.readFileSync(file,'utf8')),contentType:'text/html'});
       return route.fulfill({path:file,contentType:types[path.extname(file)]??'application/octet-stream'});
     });
     const page=await ctx.newPage();page.setDefaultTimeout(10000);
     await page.goto(base+'#/profile/edit',{waitUntil:'domcontentloaded'});
     return {ctx,page};
   };

   const {ctx,page:p}=await session(0);
   const find=name=>p.getByRole('switch',{name,exact:true});
   async function paint(input,on){
     await input.waitFor();
     assert.equal(await input.isChecked(),on);
     await input.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
     const state=await input.evaluate(el=>{
       const track=getComputedStyle(el),thumb=getComputedStyle(el,'::before');
       return {size:[el.offsetWidth,el.offsetHeight],thumb:[thumb.width,thumb.height,thumb.insetInlineStart,thumb.insetBlockStart],
         track:track.backgroundColor,ink:thumb.backgroundColor,border:track.borderTopWidth,shadow:thumb.boxShadow,
         travel:thumb.transform,motion:track.transitionDuration,thumbMotion:thumb.transitionDuration,
         row:[el.closest('label').offsetWidth,el.closest('label').offsetHeight]};
     });
     assert.deepEqual(state.size,[48,28]);
     assert.deepEqual(state.thumb,['22px','22px','3px','3px']);
     assert.equal(state.track,on?'rgb(173, 177, 181)':'rgb(37, 39, 42)');
     assert.equal(state.ink,on?'rgb(19, 19, 19)':'rgb(248, 244, 235)');
     assert.deepEqual([state.border,state.shadow],['0px','none']);
     assert.equal(state.travel,on?'matrix(1, 0, 0, 1, 20, 0)':'none');
     assert.equal(state.motion,desktop?'0.18s':'0s');
     assert.equal(state.thumbMotion,desktop?'0.18s':'0s');
     assert(state.row.every(x=>x>=44),'entire native label meets minimum touch geometry');
   }
   try{
     await paint(find('Private profile'),true);
     await paint(find('Allow friend requests'),true);
     await find('Allow friend requests').locator('..').locator('span').first().click();
     await paint(find('Allow friend requests'),false);
     assert.equal(writes.length,0,'switch changes remain a Profile draft until Save');
     await find('Allow friend requests').locator('..').locator('span').first().click();
     await paint(find('Allow friend requests'),true);
     await p.goto(base+'#/settings/notifications',{waitUntil:'domcontentloaded'});
     await paint(find('Friend request alerts'),true).catch(async error=>{
       console.error(p.url(),await p.locator('[data-account-setting="status"]').allTextContents());
       throw error;
     });
     await paint(find('Direct message alerts'),false);
     const local=find('Magic release reminders');
     await paint(local,true);
     await local.locator('..').locator('span').first().click();
     await paint(local,false);
     await p.reload({waitUntil:'domcontentloaded'});
     await paint(local,false);
     await p.goto(base+'#/settings/deck',{waitUntil:'domcontentloaded'});
     const deck=find('Exclude infinite combos');
     await deck.waitFor();
     const old=await deck.isChecked();
     await paint(deck,old);
     await p.keyboard.press('Tab');
     await deck.focus();
     assert.equal(await deck.evaluate(el=>getComputedStyle(el).outlineWidth),'2px','keyboard focus remains visible');
     await p.keyboard.press('Space');
     await paint(deck,!old);
     await deck.evaluate(el=>el.closest('label').dir='rtl');
     if(old)await p.keyboard.press('Space');
     await deck.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
     assert.equal(await deck.evaluate(el=>getComputedStyle(el,'::before').transform),'matrix(1, 0, 0, 1, -20, 0)');
     const radio=p.getByRole('radio',{name:'$20',exact:true});
     assert.equal(await radio.evaluate(el=>getComputedStyle(el,'::before').content),'none','budget choices are not switches');
     console.log(desktop?'Desktop Chromium':engine===webkit?'iPhone WebKit':'Android Chromium',
       'profile, account alert, local reminder and deck switches: geometry, exact colors, no thumb rings, native label/keyboard/RTL and motion PASS');
   }finally{await ctx.close()}
  }
 }finally{await browser.close();await closed.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
