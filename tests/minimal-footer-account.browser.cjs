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
 const browser=await engine.launch({...engine===chromium&&{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']},...engine===webkit&&{executablePath:process.env.WEBKIT_BIN},proxy:closed.proxy});
 try{for(const base of addresses){
   const u=new URL(base), profile={
     relationship:'self',id:'60000000-0000-4000-8000-000000000001',display_name:'Disposable owner',
     bio:'',theme:'violet',handle:'fixture_owner',discoverable:false,accepts_requests:true
   }, outsider={...profile,id:'60000000-0000-4000-8000-000000000002',handle:'fixture_outsider',display_name:'Disposable outsider'};
   const writes=[], reads=[];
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
           writes.push(actor);
           return route.fulfill({status:400,headers}); // this test must perform no save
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
   try{
     const p=saved.page;
     const footer=p.locator("#app > main > .evercraft-footer");
     const notice=p.locator("#app > main > .evercraft-page-notices");
     const editors=p.getByRole("switch",{name:"Private profile",exact:true});
     await editors.waitFor();
     assert.equal(await editors.isChecked(),true);
     assert.equal(await footer.count(),0);
     assert.equal(await notice.count(),0);
     await editors.tap();
     const confirm=p.getByRole("dialog",{name:"Make your profile discoverable?"});
     await confirm.waitFor();
     assert.equal(await confirm.locator(".evercraft-footer,.evercraft-page-notices").count(),0);
     assert.equal(await footer.count(),0);
     await confirm.getByRole("button",{name:"Cancel",exact:true}).tap();
     await confirm.waitFor({state:"hidden"});
     await p.goto(base+"#/profile");
     await footer.waitFor();
     assert.equal(await footer.getByRole("link",{name:"Legal & Credits"}).getAttribute("href"),"./privacy.html#artwork-credits");
     assert.equal(await footer.locator(".evercraft-footer-copyright").innerText(),"© 2026 EverCraft");
     assert.equal(await notice.count(),0);
     await p.goto(base+"#/settings");
     await footer.waitFor();
     assert.equal(await notice.count(),0);
     assert.equal(await footer.locator(".evercraft-footer-copyright").innerText(),"© 2026 EverCraft");
     assert.ok(reads.includes(0),"entered using the real client with a synthetic owner receipt");
     assert.deepEqual(writes,[]);
     console.log(engine===webkit?"WebKit":"Chromium",u.origin,"synthetic owner Profile/Settings compact, editor/confirmation footer absent; no mutation PASS");
   }finally{await saved.ctx.close();}
 }}finally{await browser.close();await closed.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
