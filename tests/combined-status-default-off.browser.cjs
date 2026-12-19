/* Exact combined default-off fixture; all HTTP and WebSocket traffic isolated. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {blinking}=require(path.join(process.cwd(),'tests/synthetic-gif.cjs'));
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const today=new Date();today.setUTCHours(15,0,0,0);
const origin='https://evercrafting.github.io',prefix='/evercraft-prototype/',home=origin+prefix;
const worker='https://evercraft-owner-social.evercraft-app.workers.dev';
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
async function verify(device,engine,options){
 const root=process.cwd(),browser=await engine.launch(options);
 try{
 const ctx=await browser.newContext({...devices[device],serviceWorkers:'block',timezoneId:'UTC'});
 const peer={id:id(2),display_name:'Rowan Gale',relationship:'friend',handle:'rowan_gale'};
 const photo={id:id(3),display_name:'Mira Vale',relationship:'friend',handle:'mira_vale'};
 const pending={id:id(4),display_name:'Pending sender',relationship:'incoming'};
 const denied=id(8);
 const row=(subject,actor,kind,age,title)=>({subject_id:id(subject),actor_id:actor,kind,title,actionable:true,visible_at:new Date(today.getTime()-age*60000).toISOString()});
 const alerts=[row(91,peer.id,'message',2,'New message'),row(92,peer.id,'message',3,'New message'),
   row(93,pending.id,'friend_request',15,'Pending sender'),row(94,photo.id,'friend_accepted',25,'Mira accepted your friend request'),
   row(95,denied,'message',1500,'Unavailable conversation')];
 const calls=[],avatars=[],presence=[];
 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'private,no-store','Access-Control-Expose-Headers':'Cache-Control, Content-Type, Content-Length'};
 await ctx.addInitScript(({yesterday,ios})=>{
  if(ios){
   Object.defineProperty(navigator,'standalone',{value:true});
   document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--sat','47px'));
  }
  localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),expires:Date.now()+3600000}));
  if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},profile:{avatar:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII='},decks:{fixture:{id:'fixture',name:'Disposable saved deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}},feed:{alerts:{},inboxReleases:{
    demo:{id:'release:demo',type:'Release',title:'Cards from yesterday',detail:'Scheduled release day is here.',date:yesterday}
  }}});
 },{yesterday:today.getTime()-86400000,ios:device==='iPhone 13'});
 await ctx.routeWebSocket(/.*/,socket=>{if(/presence/i.test(socket.url()))presence.push(socket.url());socket.close();});
 await ctx.route(/^https?:\/\//,async route=>{
  const req=route.request(),u=new URL(req.url());
  if(/\/presence(?:\/|$)/i.test(u.pathname)){presence.push(u.pathname);return route.abort();}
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
  if(/^presence\b/i.test(p.action)){presence.push(p.action);return route.abort();}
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
   default:return route.fulfill({status:400,headers,json:{data:null}});
  }
  return route.fulfill({headers,json:{data}});
 });

 const page=await ctx.newPage();page.setDefaultTimeout(36000);
 const exceptions=[];page.on('pageerror',e=>{exceptions.push(e.message);console.error(e.stack);});
 const noStatus=async()=>{
   assert.equal(await page.locator('.ec-own-presence,.ec-peer-presence,[data-ec-presence-trigger],#ec-own-status-title').count(),0,'Status remains absent with feature held');
   assert.deepEqual(presence,[],'No presence HTTP or WebSocket requests');
 };
 await page.goto(home+'#/profile',{waitUntil:'domcontentloaded'});
 await page.locator('.profile-portrait').waitFor();
 await page.waitForFunction(()=>window.EvercraftAccount?.snapshot?.()?.state==='signed-in');
 await noStatus();
 // The regular router consumes raw hash changes before the Social listener;
 // use the shipped drawer click and tab handlers rather than synthetic deep links.
 const social=page.locator('#staging-friends');
 await page.evaluate(()=>location.hash='#/home');
 await page.getByRole('button',{name:/^Notifications/}).first().waitFor();
 await page.locator('.bar [data-a="drawer"]').first().tap();
 await page.locator('.drawer [data-staging-social="friends"]').tap();
 try {await social.getByRole('button',{name:'Rowan Gale',exact:true}).waitFor();}
 catch(e){console.error({hash:new URL(page.url()).hash,dialog:await social.evaluate(x=>({open:x.open,text:x.innerText.slice(0,2000)})),calls:calls.map(x=>x.action),exceptions});throw e;}
 assert(calls.some(p=>p.action==='friends.read'),'Fixture genuinely populated friends');
 await noStatus();
 await social.locator('button[data-view="messages"]').tap();
 await social.locator('.social-conversation-row').filter({hasText:'Rowan Gale'}).waitFor();
 assert(calls.some(p=>p.action==='messages.list'),'Fixture genuinely populated messages');
 await noStatus();
 await social.locator('.social-conversation-row').filter({hasText:'Rowan Gale'}).tap();
 await page.getByText('Authorized test message').waitFor();
 assert(calls.some(p=>p.action==='messages.thread'&&p.peer===peer.id));
 await noStatus();
 await page.getByRole('button',{name:'Back to Messages'}).tap();
 await page.getByRole('button',{name:'Back to Evercraft'}).tap();
 await page.locator('#staging-friends').waitFor({state:'hidden'});
 await page.evaluate(()=>location.hash='#/profile');
 await page.locator('.profile-portrait').waitFor();
 await noStatus();
 assert.deepEqual(exceptions,[]);
 await ctx.close();
 console.log(device+': exact combined runtime synthetic signed-in profile, populated friends, inbox and conversation remain default-off; zero presence traffic.');
 }finally{await browser.close();}
}
(async()=>{
 const engine=process.env.EVERCRAFT_NOTIFY_ENGINE;
 if(engine!=='webkit')await verify('Pixel 7',chromium,{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 if(engine!=='chromium')await verify('iPhone 13',webkit,{});
})().catch(error=>{console.error(error);process.exitCode=1});
