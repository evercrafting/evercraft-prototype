const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const deny=require('./support/profile-deny-proxy.cjs');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const engine=process.argv[2]==='webkit'?webkit:chromium;
const addresses=['https://joinevercraft.com/','https://evercrafting.github.io/evercraft-prototype/'];
const service='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session';
const token=['a','b','c'].map(n=>n.repeat(43));
const root=process.cwd();
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
(async()=>{
 const closed=await deny.localDenyProxy();
 const browser=await engine.launch({...engine===chromium&&{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']},proxy:closed.proxy});
 try{for(const base of addresses){
   const u=new URL(base), profile={
     relationship:'self',id:'60000000-0000-4000-8000-000000000001',display_name:'Disposable owner',
     bio:'',theme:'violet',handle:'fixture_owner',discoverable:false,accepts_requests:true
   }, outsider={...profile,id:'60000000-0000-4000-8000-000000000002',handle:'fixture_outsider',display_name:'Disposable outsider'};
   const writes=[], reads=[], denials=[];
   let rejected=false,temporarilyFail=false,omitPrivacy=false,pause=null;
   const session=async i=>{
     const ctx=await browser.newContext({...devices[engine===webkit?'iPhone 13':'Pixel 7'],serviceWorkers:'block',reducedMotion:'reduce'});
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
           reads.push(actor);
           return route.fulfill({headers,json:{data:[{...row}]}});
         }
         if(input.action==='profile.update'){
           assert.deepEqual(Object.keys(input).sort(),['action','bio','discoverable','handle','name','requests','theme']);
           assert.equal(input.handle,row.handle);
           assert.equal(typeof input.discoverable,'boolean');
           assert.equal(typeof input.requests,'boolean');
           if(temporarilyFail){temporarilyFail=false;return route.fulfill({status:503,headers,json:{error:'fixture busy'}});}
           if(actor===0&&rejected){
             denials.push(actor);return route.fulfill({status:401,headers,json:{error:'expired fixture session'}});
           }
           if(pause)await pause;
           if(!omitPrivacy)row.discoverable=input.discoverable;
           row.accepts_requests=input.requests;
           writes.push([actor,input.discoverable,input.requests]);
           return route.fulfill({headers,json:{data:[{...row}]}});
         }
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
   const saved=await session(0);
   const privacy=p=>p.getByRole('switch',{name:'Private profile',exact:true});
   const requests=p=>p.getByRole('switch',{name:'Allow friend requests',exact:true});
   const open=async p=>{
     if(!p.url().endsWith('#/profile/edit'))await p.getByRole('link',{name:'Edit Profile'}).click();
     await privacy(p).waitFor();
   };
   const apply=async(p,privateValue,requestValue)=>{
     // This protocol test exercises real controls with Click. The separate
     // mobile rendering regression exercises touch input and viewport geometry.
     if(await privacy(p).isChecked()!==privateValue){
       await privacy(p).click();
       if(!privateValue){
         const confirm=p.getByRole('dialog',{name:'Make your profile discoverable?'});
         await confirm.waitFor();
         const notice=p.getByRole('region',{name:'EverCraft address',exact:true,includeHidden:true});
         await notice.waitFor({state:'attached'});
         assert.equal(await notice.isVisible(),false,'address notice must not cover a Profile confirmation');
         await confirm.getByRole('button',{name:'Continue',exact:true}).click();
         // A dirty contextual Save bar owns this bottom area until editing ends.
         assert.equal(await notice.isVisible(),false);
       }
     }
     if(await requests(p).isChecked()!==requestValue)await requests(p).click();
     await p.getByRole('button',{name:'Save changes',exact:true}).click();
   };
   try{
     const p=saved.page;
     await open(p);
     const save=p.locator('[data-a="pfsave"]');
     const success=async page=>{
       await page.locator('#profile-save-status[data-tone=success]').getByText('All changes saved.').waitFor();
       assert.match(page.url(),/#\/profile\/edit$/);
     };
     assert.equal(await save.isDisabled(),true);
     assert.equal(await save.isVisible(),false);
     await p.getByRole('region',{name:'EverCraft address',exact:true}).waitFor();
     // The first save has a controlled server delay to prove no early success,
     // repeated clicks cannot write twice, and a saved confirmation expires in place.
     await requests(p).uncheck();
     let release;
     pause=new Promise(resolve=>release=resolve);
     try{
       await save.click();
       await save.getByText('Saving…').waitFor();
       assert.equal(await save.isDisabled(),true);
       assert.equal(await p.locator('#profile-save-status').textContent(),'');
       await save.evaluate(node=>{node.click();node.click();});
       assert.equal(writes.length,0);
     }finally{release();pause=null}
     await success(p);
     assert.equal(await save.textContent(),'Save changes');
     await save.waitFor({state:'hidden'});
     assert.equal(writes.length,1);
     assert.equal(await requests(p).isChecked(),false);
     await p.locator('#profile-save-status[data-tone=success]').waitFor({state:'detached',timeout:4500});
     assert.equal(await p.locator('#profile-save-status').textContent(),'');
     assert.equal(await save.isDisabled(),true);
     await p.getByRole('region',{name:'EverCraft address',exact:true}).waitFor({state:'visible'});
     for(const row of [[false,false],[true,true],[false,true]]){
       await apply(p,...row);
       await success(p);
       assert.deepEqual([await privacy(p).isChecked(),await requests(p).isChecked()],row);
       assert.deepEqual([profile.discoverable,profile.accepts_requests],[!row[0],row[1]]);
     }
     assert.equal(writes.length,4);
     // The existing persisted state remains unchanged on a temporary failure, while the draft stays intact.
     temporarilyFail=true;
     await requests(p).uncheck();
     assert.equal(await save.isEnabled(),true);
     await save.click();
     await p.getByText('We couldn’t confirm your account settings. Your edits are still here.',{exact:false}).waitFor();
     assert.equal(await requests(p).isChecked(),false);
     assert.equal(profile.accepts_requests,true);
     assert.equal(writes.length,4);
     assert.equal(await save.isEnabled(),true);
     // Another signed-in device changed the untouched privacy switch while this editor was open.
     profile.discoverable=false;
     await save.click();
     await success(p);
     assert.deepEqual([profile.discoverable,profile.accepts_requests],[false,false]);
     assert.deepEqual([await privacy(p).isChecked(),await requests(p).isChecked()],[false,false],'the in-place editor keeps the unchanged draft choice');
     assert.equal(await save.isDisabled(),true);
     await p.getByRole('link',{name:'Profile',exact:true}).click();
     await open(p);
     assert.deepEqual([await privacy(p).isChecked(),await requests(p).isChecked()],[true,false],'a new editor reflects the other session');
     await apply(p,false,true);
     await success(p);
     assert.equal(writes.length,6);
     // A partial server result cannot mint a success confirmation or reset the draft.
     omitPrivacy=true;
     await apply(p,true,false);
     await p.getByText('We couldn’t confirm your account settings. Your edits are still here.',{exact:false}).waitFor();
     assert.deepEqual([profile.discoverable,profile.accepts_requests],[true,false]);
     assert.deepEqual([await privacy(p).isChecked(),await requests(p).isChecked()],[true,false]);
     assert.equal(await save.isEnabled(),true);
     omitPrivacy=false;
     await save.click();
     await success(p);
     assert.deepEqual([profile.discoverable,profile.accepts_requests],[false,false]);
     await apply(p,false,true);
     await success(p);
     assert.equal(writes.length,9);
     const peer=await session(2),second=await session(1),guest=await session(3);
     try{
       await open(peer.page);
       assert.equal(await peer.page.getByRole('textbox',{name:/^Display name/}).inputValue(),'Disposable outsider');
       await open(second.page);
       assert.equal(await privacy(second.page).isChecked(),false);
       assert.equal(await requests(second.page).isChecked(),true);
       await guest.page.locator('main.signin').waitFor();
       assert.equal(await privacy(guest.page).count(),0);
       rejected=true;
       await apply(p,true,false);
       await p.waitForFunction(k=>!localStorage.getItem(k) && window.EvercraftAccount?.snapshot().state!=='signed-in',key);
       await p.locator('main.signin').waitFor();
       assert.equal(await privacy(p).count(),0);
       assert.deepEqual(denials,[0]);
       assert.deepEqual([profile.discoverable,profile.accepts_requests],[true,true]);
       assert.equal(writes.length,9);
       assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
       await apply(second.page,true,false);
       await success(second.page);
       await second.page.reload({waitUntil:'domcontentloaded'});
       await open(second.page);
       assert.deepEqual([await privacy(second.page).isChecked(),await requests(second.page).isChecked()],[true,false]);
       assert.equal(writes.length,10);
       assert.equal(reads.includes(2),true);
       console.log(engine.name(),u.origin,'actual candidate modules and routes, synthetic broker: four persisted combinations, own/guest/outsider separation, expired denial and healthy second session');
     }finally{for(const x of [peer,second,guest])await x.ctx.close();}
   }finally{await saved.ctx.close();}
 }}finally{await browser.close();await closed.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
