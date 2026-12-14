/* Signed-in synthetic fixtures; do not send any production requests or mutations. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {blinking}=require('./synthetic-gif.cjs');
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const today=new Date();today.setUTCHours(15,0,0,0);
const origin='https://evercrafting.github.io',prefix='/evercraft-prototype/',home=origin+prefix;
const worker='https://evercraft-owner-social.evercraft-app.workers.dev';
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
async function verify(device,engine,options){
 const root=process.cwd(),browser=await engine.launch(options);
 try{
 const recordVideo=process.env.EVERCRAFT_NOTIFY_SHOTS?{dir:process.env.EVERCRAFT_NOTIFY_SHOTS,size:devices[device].viewport}:undefined;
 const ctx=await browser.newContext({recordVideo,...devices[device],serviceWorkers:'block',timezoneId:'UTC'});
 const peer={id:id(2),display_name:'Rowan Gale',relationship:'friend',handle:'rowan_gale'};
 const photo={id:id(3),display_name:'Mira Vale',relationship:'friend',handle:'mira_vale'};
 const pending={id:id(4),display_name:'Pending sender',relationship:'incoming'};
 const denied=id(8);
 const row=(subject,actor,kind,age,title)=>({subject_id:id(subject),actor_id:actor,kind,title,actionable:true,visible_at:new Date(today.getTime()-age*60000).toISOString()});
 const alerts=[row(91,peer.id,'message',2,'New message'),row(92,peer.id,'message',3,'New message'),
   row(93,pending.id,'friend_request',15,'Pending sender'),row(94,photo.id,'friend_accepted',25,'Mira accepted your friend request'),
   row(95,denied,'message',1500,'Unavailable conversation')];
 const calls=[],avatars=[];
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'private,no-store','Access-Control-Expose-Headers':'Cache-Control, Content-Type, Content-Length'};
 await ctx.addInitScript(({yesterday,ios})=>{
  if(ios){
   Object.defineProperty(navigator,'standalone',{value:true});
   document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--sat','47px'));
  }
  localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),expires:Date.now()+3600000}));
  // Keep this older inbox without alerts or tests. Home must render release reminders without discarding its saved notices.
  if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},profile:{avatar:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII='},decks:{fixture:{id:'fixture',name:'Disposable saved deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}},feed:{inboxReleases:{
    demo:{id:'release:demo',type:'Release',title:'Cards from yesterday',detail:'Scheduled release day is here.',date:yesterday}
  }}});
 },{yesterday:today.getTime()-86400000,ios:device==='iPhone 13'});
 await ctx.route(/^https?:\/\//,async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===origin&&u.pathname.startsWith(prefix)){
   const file=path.resolve(root,u.pathname.slice(prefix.length)||'index.html');
   if(!file.startsWith(root+path.sep))return route.abort();
   try{return route.fulfill({contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
   catch{return route.fulfill({status:404,body:'Not found'});}
  }
  if(u.origin!==worker)return route.abort();
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.startsWith('/account/social/peer-avatar/')){
   const [actor,asset,rendition]=u.pathname.split('/').slice(4);avatars.push([actor,asset,rendition]);
   const gif=actor===peer.id;
   if(!gif&&actor!==photo.id)return route.fulfill({status:403,headers});
   const assetRef=gif?id(75):id(76);
   if(!asset)return route.fulfill({headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({kind:gif?'uploaded_gif':'photo',asset_ref:assetRef})});
   if(asset!==assetRef)return route.fulfill({status:404,headers});
   const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=','base64');
   const animated=gif&&rendition==='original';
   return route.fulfill({headers:{...headers,'Content-Type':animated?'image/gif':'image/png'},body:animated?blinking({edge:64}):png});
  }
  if(u.pathname!=='/account/social/action')return route.abort();
  const p=req.postDataJSON();calls.push(p);
  let data;
  switch(p.action){
   case 'profile.read': data=p.peer?[peer,photo].filter(x=>x.id===p.peer):[{id:id(1),relationship:'self',display_name:'Fixture owner',handle:'fixture_owner'}];break;
   case 'friends.read':data=[peer,photo,pending];break;
   case 'messages.list': data=[{peer:peer.id,display_name:peer.display_name,unread_messages:7,sent_at:alerts[0].visible_at,body:'Test'}];break;
   case 'messages.thread': data=[{id:id(91),sender:p.peer,body:'Authorized test message',read_at:alerts[0].visible_at,sent_at:alerts[0].visible_at}];break;
   case 'inbox.read':data=alerts;break;
   case 'inbox.mark': for(const a of alerts)if(!p.subject||a.subject_id===p.subject)a.read_at=alerts[0].visible_at;data=null;break;
   case 'messages.read':data=null;break;
   case 'group.list':case 'group.pending':data=[];break;
   case 'friends.ownCode':data='AB12CD34EF56';break;
   default:return route.fulfill({status:400,headers,json:{data:null}});
  }
  return route.fulfill({headers,json:{data}});
 });
 const page=await ctx.newPage();page.setDefaultTimeout(36000);
 const exceptions=[];page.on('pageerror',e=>{exceptions.push(e.message);console.error(e.stack);});
 if(process.env.EVERCRAFT_NOTIFY_TRACE){page.on('response',async r=>{if(r.url().includes('peer-avatar'))console.error(r.url(),r.status(),await r.allHeaders());});page.on('requestfailed',r=>{if(r.url().includes('peer-avatar'))console.error(r.url(),r.failure());});}
 page.on('console',m=>{if(m.type()==='error'&&!/net::ERR_FAILED/.test(m.text()))console.error(m.text());});

 await page.goto(home+'#/home',{waitUntil:'domcontentloaded'});
 const bell=page.getByRole('button',{name:/^Notifications/}).first(),panel=page.getByRole('dialog',{name:'Notifications'});
 try{await bell.tap({force:true});}catch(e){console.error(await page.evaluate(()=>({url:location.href,content:document.body.innerText.slice(0,1400)})),calls);throw e;}
 const dm=panel.locator('.notify-row').filter({hasText:'Rowan Gale'});
 await dm.getByText('7 unread messages').waitFor();
 assert.equal(await dm.count(),1);
 assert.equal(await dm.locator('time').getAttribute('datetime'),alerts[0].visible_at);
 assert.equal(await dm.locator('xpath=ancestor::*[@data-note-group]').getAttribute('data-note-group'),'today');
 const reject=panel.locator('.notify-row').filter({hasText:'Unavailable conversation'});
 assert.equal(await reject.locator('xpath=ancestor::*[@data-note-group]').getAttribute('data-note-group'),'earlier');
 const animated=dm.locator('img.peer-avatar-media');
 try{await animated.waitFor({timeout:45000});}catch(e){console.error({avatars,markup:await dm.innerHTML(),bounds:await dm.boundingBox(),viewport:await page.evaluate(()=>[innerWidth,innerHeight]),reduced:await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)});await page.screenshot({path:'/tmp/ec-notify-webkit-fail.png'});throw e;}
 const photoRow=panel.locator('.notify-row').filter({hasText:'Mira accepted'});
 await photoRow.locator('img.peer-avatar-media').waitFor();
 // The test GIF alternates every 200 ms. A fixed capture interval plus
 // screenshot overhead can land on the same frame for every sample.
 // Check the rendered center against both fixture colors, so unrelated
 // motion or an outline cannot make a static avatar pass.
 const frames=new Set();
 for(const delay of [0,65,120,195,40,155,260,90,210,35,135,290]){
   if(delay)await page.waitForTimeout(delay);
   const shot=await animated.screenshot();
   const color=await page.evaluate(async data=>{
     const image=new Image();
     image.src='data:image/png;base64,'+data;
     await image.decode();
     const canvas=document.createElement('canvas');
     canvas.width=canvas.height=1;
     const ctx=canvas.getContext('2d');
     ctx.drawImage(image,Math.floor(image.width/2),Math.floor(image.height/2),1,1,0,0,1,1);
     return Array.from(ctx.getImageData(0,0,1,1).data);
   },shot.toString('base64'));
   for(const [name,rgb] of [['red',[220,40,40]],['blue',[40,90,220]]]){
     if(color[3]===255&&rgb.every((n,i)=>Math.abs(n-color[i])<=8))frames.add(name);
   }
   if(frames.size===2)break;
 }
 console.log(device,'rendered avatar frames',Array.from(frames));
 assert.equal(frames.size,2,'animated shared avatar renders both fixture colors');
 assert(!avatars.some(([actor])=>actor===pending.id||actor===denied),'never request media for pending or unavailable senders');
 const box=await dm.locator('.notify-row-icon').boundingBox();
 assert.equal(box.width,46);assert.equal(box.height,46);
 const layers=await panel.evaluate(el=>({glass:getComputedStyle(el,'::before').backdropFilter,wrapper:getComputedStyle(el).backdropFilter,opacity:getComputedStyle(el).opacity,hit:getComputedStyle(el,'::before').pointerEvents,fg:getComputedStyle(el.querySelector('.notify-row-copy')).filter,grip:getComputedStyle(el.querySelector('.grab')).filter,scroll:el.scrollWidth,width:el.clientWidth}));
 assert.match(layers.glass,/blur\(14px\)/);
 assert.equal(layers.wrapper,'none');assert.equal(layers.opacity,'1');assert.equal(layers.hit,'none');
 assert.equal(layers.fg,'none');assert.equal(layers.grip,'none');assert.equal(layers.scroll,layers.width);
 if(process.env.EVERCRAFT_NOTIFY_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_NOTIFY_SHOTS,'notify-'+device.replace(/ /g,'-')+'.png')});
 const mark=()=>calls.filter(p=>p.action==='inbox.mark');
 if(engine===chromium){
   // Native touch transfers implicit capture from the nested button to the list.
   const session=await ctx.newCDPSession(page);
   const box=await photoRow.locator('button').first().boundingBox();
   const x=box.x+box.width*.7,y=box.y+box.height/2;
   const send=(type,dx=0)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x:x-dx,y}]});
   for(const [moves,release] of [[[14,35],'touchEnd'],[[14,50,76],'touchCancel'],[[14,50,76,24],'touchEnd']]){
     await send('touchStart');
     for(const dx of moves)await send('touchMove',dx);
     await send(release);
     await page.waitForTimeout(190);
     assert(await photoRow.isVisible());
     assert.equal(await photoRow.evaluate(el=>el.style.transform),'');
     assert.equal(mark().length,0);
   }
   await send('touchStart');
   for(const dx of [12,24,40,58,75])await send('touchMove',dx);
   await page.waitForTimeout(100);
   const shift=await photoRow.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41);
   console.log('Native swipe',shift);
   if(process.env.EVERCRAFT_NOTIFY_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_NOTIFY_SHOTS,'swipe.png')});
   await send('touchEnd');
   await session.detach();
   assert(Math.abs(shift+75)<1,'the row tracks the native touch through capture transfer');
   await photoRow.waitFor({state:'hidden',timeout:2000});
   assert.equal(mark().length,0);
 }
 const touch=(target,moves)=>{
   const first=moves[0];
   const event=(name,pos)=>target.dispatchEvent(new PointerEvent(name,{bubbles:true,pointerType:'touch',isPrimary:true,pointerId:22,clientX:pos[0],clientY:pos[1]}));
   event('pointerdown',first);
   for(const pos of moves.slice(1))event('pointermove',pos);
   event('pointerup',moves.at(-1));
   // Consume only the compatibility click from this swipe.
   return !target.querySelector('button').dispatchEvent(
     new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));
 };
 assert(await reject.evaluate(touch,[[170,80],[125,81],[75,81]]));
 await reject.waitFor({state:'hidden'});
 assert.equal(mark().length,0);assert(!calls.some(p=>p.action==='messages.thread'));
 await panel.getByRole('button',{name:'Unread',exact:true}).tap();
 assert.equal(await panel.getByRole('button',{name:'Unread',exact:true}).getAttribute('aria-pressed'),'true');
 await panel.getByRole('button',{name:'Close notifications'}).tap();
 await panel.waitFor({state:'hidden'});
 await bell.tap({force:true});
 await reject.waitFor(); // Hiding was local to the view, not a read or delete.
 await dm.getByText('7 unread messages').waitFor();
 await dm.getByRole('button',{name:/Rowan Gale/}).tap();
 await page.getByText('Authorized test message').waitFor();
 assert.deepEqual(mark().map(p=>p.subject).sort(),[id(91),id(92)]);
 assert(calls.some(p=>p.action==='messages.thread'&&p.peer===peer.id));
 await page.getByRole('button',{name:'Back to Messages'}).tap();
 await page.getByRole('button',{name:'Back to Evercraft'}).tap();
 await page.locator('#staging-friends').waitFor({state:'hidden'});
 await bell.tap();
 await panel.getByRole('button',{name:'Mark all as read'}).tap();
 await panel.getByRole('button',{name:'Unread',exact:true}).tap();
 await panel.getByText('No unread notifications.').waitFor();
 assert.equal(mark().filter(p=>!p.subject).length,1);
 assert(!calls.some(p=>/delete|friends\.change|messages\.send/.test(p.action)));
 assert.deepEqual(exceptions,[]);
 await ctx.close();
 console.log(device+': grouped unread counts, animated + static shared avatars, isolated dismiss, authorized routing, mark all, crisp glass');
 }finally{await browser.close();}
}
(async()=>{
 const engine=process.env.EVERCRAFT_NOTIFY_ENGINE;
 if(engine!=='webkit')await verify('Pixel 7',chromium,{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 if(engine!=='chromium')await verify('iPhone 13',webkit,{});
})().catch(error=>{console.error(error);process.exitCode=1});
