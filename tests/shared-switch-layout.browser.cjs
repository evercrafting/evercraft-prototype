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
const root=process.env.EVERCRAFT_SWITCH_ROOT||process.cwd();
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
     const ctx=await browser.newContext({...(process.env.EVERCRAFT_TEST_WIDTH>1000?{}:devices[engine===webkit?'iPhone 13':'Pixel 7']),viewport:{width:+process.env.EVERCRAFT_TEST_WIDTH||320,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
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
         if(input.action==='settings.read')return route.fulfill({headers,json:{data:{providers:['google'],friendRequests:false,directMessages:true,canRequestDeletion:false}}});
         if(input.action==='profile.update'||input.action==='settings.saveAlerts'){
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
     const p=saved.page, baseWidth=+process.env.EVERCRAFT_TEST_WIDTH||320;
     const byName=name=>p.getByRole("switch",{name,exact:true});
     const privateRow=byName("Private profile"), requestRow=byName("Allow friend requests");
     const names=["Privacy changes are applied when you tap Save.","Only friends can view your profile. You’ll stay out of search.","Let other players send you friend requests."];
     const inspect=async locator=>{
       await locator.waitFor();
       return locator.evaluate(input=>{
         const row=input.parentElement,copy=row.querySelector(":scope > span"),ink=copy.querySelector("span,b")||copy;
         const range=document.createRange();range.selectNodeContents(ink);
         const bounds=e=>{const b=e.getBoundingClientRect();return {x:b.x,r:b.right,y:b.y,b:b.bottom,w:b.width,h:b.height,cy:(b.y+b.bottom)/2}};
         const r=bounds(row),t=bounds(copy),s=bounds(input);
         const tops=new Set([...range.getClientRects()].filter(b=>b.width>0).map(b=>Math.round(b.top)));
         const parent=row.parentElement, pc=getComputedStyle(parent), rc=getComputedStyle(row);
         const contentWidth=parent.clientWidth-parseFloat(pc.paddingLeft)-parseFloat(pc.paddingRight);
         const center=r.cy+(parseFloat(rc.paddingTop)+parseFloat(rc.borderTopWidth)-parseFloat(rc.paddingBottom)-parseFloat(rc.borderBottomWidth))/2;
         return {r,t,s,lines:tops.size,columns:getComputedStyle(row).gridTemplateColumns,align:getComputedStyle(row).alignItems,
           outline:getComputedStyle(input).outlineStyle,border:getComputedStyle(row).borderTopWidth,
           thumb:getComputedStyle(input,"::before").width,thumbBorder:getComputedStyle(input,"::before").borderTopWidth,
           track:getComputedStyle(input).backgroundColor,rowBorder:rc.borderTopColor,container:contentWidth,center};
       });
     };
     const first=await inspect(privateRow),second=await inspect(requestRow);
     if(process.env.EVERCRAFT_SWITCH_BASELINE==="1"){
       for(const m of [first,second])assert.equal(m.t.w,20);
       for(const label of names)assert.ok(await p.locator("[data-evercraft-profile-account]").getByText(label,{exact:true}).isVisible());
       console.log(engine===webkit?"WebKit":"Chromium",baseWidth,u.origin,"baseline measured CSS override:",first.columns,"label width",first.t.w);
       continue;
     }
     function geometry(m,{single=false}={}){
       assert.ok(m.r.h>=56&&m.r.w>=m.container-1,JSON.stringify(m));
       assert.equal(m.align,"center");
       assert.ok(Math.abs(m.s.cy-m.center)<1&&Math.abs(m.s.cy-m.t.cy)<1,JSON.stringify(m));
       assert.equal(m.s.w,48);assert.equal(m.s.h,28);
       assert.equal(m.thumb,"22px");assert.equal(m.thumbBorder,"0px");
       assert.ok(m.t.w>m.r.w-75&&m.t.r<=m.s.x&&m.r.r-m.s.r<=3,JSON.stringify(m));
       if(single)assert.equal(m.lines,1,JSON.stringify(m));
     }
     for(const m of [first,second]){
       geometry(m,{single:true});assert.equal(m.border,"1px");
       assert.equal(m.rowBorder,"rgb(51, 61, 71)");
     }
     const account=p.locator("[data-evercraft-profile-account]");
     assert.equal(await account.getByRole("heading",{name:"Privacy",exact:true}).count(),1);
     assert.equal(await account.getByRole("switch").count(),2);
     for(const label of names)assert.equal(await account.getByText(label,{exact:true}).count(),0);
     await p.keyboard.press("Tab");
     await requestRow.focus();
     await p.keyboard.press("Space");
     assert.ok(!(await requestRow.isChecked()));
     assert.equal((await inspect(requestRow)).outline,"solid");
     await p.keyboard.press("Space");
     assert.ok(await requestRow.isChecked());
     await privateRow.locator("..").locator(".profile-preference-copy").click();
     const confirmation=p.getByRole("dialog",{name:"Make your profile discoverable?"});
     await confirmation.waitFor();
     await confirmation.getByRole("button",{name:"Cancel",exact:true}).click();
     await confirmation.waitFor({state:"hidden"});
     assert.ok(await privateRow.isChecked(),"unchanged Cancel behavior");
     const zoom=await p.addStyleTag({content:".ec-switch-row > span{font-size:2rem!important;line-height:1.35!important}"});
     const enlarged=await inspect(requestRow);
     geometry(enlarged);
     if(baseWidth===320)assert.ok(enlarged.lines>=2,"large text wraps");
     await zoom.evaluate(e=>e.remove());
     await p.goto(base+"#/settings/notifications");
     for(const label of ["Friend request alerts","Direct message alerts","Magic release reminders"]){
       const row=byName(label);
       geometry(await inspect(row));
       assert.ok((await row.locator("..").locator("small").textContent()).trim().length);
     }
     await p.goto(base+"#/settings/privacy");
     assert.equal(await p.getByRole("link",{name:/Privacy policy/i}).getAttribute("href"),"privacy.html");
     await p.goto(base+"#/settings/deck");
     geometry(await inspect(byName("Exclude infinite combos")));
     await p.goto(base+"#/new/previews");
     await p.locator("details").filter({has:p.getByText("Release reminders",{exact:true})}).locator("summary").click();
     geometry(await inspect(byName("Magic release reminders")));
     assert.deepEqual(writes,[]);
     assert.ok(reads.includes(0));
     console.log(engine===webkit?"WebKit":"Chromium",u.origin,baseWidth,"Profile label columns",first.t.w,second.t.w,"px; one-line Privacy labels, wide Settings/reminders, keyboard+cancel, natural 200% wrap PASS");
   }finally{await saved.ctx.close();}
 }}finally{await browser.close();await closed.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
