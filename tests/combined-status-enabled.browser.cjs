/* Synthetic enabled UI proof: all network intercepted; never a genuine production acceptance receipt. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {blinking}=require(path.join(process.cwd(),'tests/synthetic-gif.cjs'));
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const today=new Date();today.setUTCHours(15,0,0,0);
const origin='https://evercrafting.github.io',prefix='/evercraft-prototype/',home=origin+prefix;
const worker='https://evercraft-owner-social.evercraft-app.workers.dev';
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
async function verify(device,engine,options){
 // Test both supported origins across the two mobile engines; requests remain fully intercepted.
 const origin=device==='iPhone 13'?'https://joinevercraft.com':'https://evercrafting.github.io';
 const prefix=device==='iPhone 13'?'/':'/evercraft-prototype/',home=origin+prefix;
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
 const calls=[],avatars=[],presence=[],sockets=new Set();
 const ticket='A'.repeat(43), snapshot='B'.repeat(42)+'A';
 let mode='online', peerMode='online', projection='valid', denyAdmission=false;
 let ownEffective=null, holdRead, stateWrites=0, failRead=false;
 const emit=(socket,frame)=>socket.send(JSON.stringify(frame));
 const change=()=>{for(const w of sockets)if(w.ready){emit(w.socket,{kind:'changed',revision:++w.rev});}};
 const disconnect=()=>{for(const w of [...sockets])w.socket.close();sockets.clear();};

 const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'private,no-store','Access-Control-Expose-Headers':'Cache-Control, Content-Type, Content-Length'};
 await ctx.addInitScript(({yesterday,ios})=>{
  if(ios){
   Object.defineProperty(navigator,'standalone',{value:true});
   document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.setProperty('--sat','47px'));
  }
  localStorage.setItem('evercraft:installed-pilot:v1:session',JSON.stringify({access:'a'.repeat(43),device:'d'.repeat(43),expires:Date.now()+3600000}));
  if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},profile:{avatar:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII='},decks:{fixture:{id:'fixture',name:'Disposable saved deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}},feed:{alerts:{},inboxReleases:{
    demo:{id:'release:demo',type:'Release',title:'Cards from yesterday',detail:'Scheduled release day is here.',date:yesterday}
  }}});
 },{yesterday:today.getTime()-86400000,ios:device==='iPhone 13'});
 await ctx.routeWebSocket(/.*/,socket=>{
  if(!/\/account\/social\/presence$/.test(socket.url())){socket.close();return;}
  presence.push('ws');
  const w={socket,ready:false,rev:0};sockets.add(w);
  socket.onClose(()=>sockets.delete(w));
  socket.onMessage(raw=>{
   const m=JSON.parse(String(raw));
   if(m.t==='admit'){assert.equal(m.ticket,ticket);if(denyAdmission){socket.close({code:4401});return;}w.ready=true;emit(socket,{kind:'ready',revision:0});}
   else if(m.t==='beat'){if(m.proof){assert.equal(m.proof.snapshot,snapshot);emit(socket,{kind:'projection-current',...m.proof,maxAgeMs:20000});}else emit(socket,{kind:'alive',revision:w.rev});}
   else if(m.t==='activity'){assert(['active','idle'].includes(m.state));}
  });
 });
 await ctx.route(/^https?:\/\//,async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===worker && /\/account\/social\/presence\//.test(u.pathname)){
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const p=req.postDataJSON(),endpoint=u.pathname.split('/').at(-1);
   presence.push(endpoint);
   assert.equal((await req.allHeaders()).authorization,'Bearer '+'a'.repeat(43));assert.equal(p.device,'d'.repeat(43));
   if(endpoint==='ticket')return route.fulfill({headers,json:{ticket}});
   if(endpoint==='peers'){
    assert.equal(p.checked,true);
    const rows=peerMode===null?[]:[{peer:peer.id,state:peerMode}];
    return route.fulfill({headers,json:projection==='legacy'?rows:{rows,snapshot}});
   }
   if(endpoint==='state'){
    if(p.state){assert(['online','idle','dnd','invisible'].includes(p.state));stateWrites++;mode=p.state;ownEffective=null;change();return route.fulfill({headers,json:{confirmed:true}});}
    if(holdRead){const held=holdRead;holdRead=null;await held;}
    if(failRead){failRead=false;return route.fulfill({status:503,headers,json:{}});}
    return route.fulfill({headers,json:{state:mode,effective:ownEffective||mode}});
   }
   return route.fulfill({status:404,headers});
  }
  if(u.origin===origin&&u.pathname.startsWith(prefix)){
   const file=path.resolve(root,u.pathname.slice(prefix.length)||'index.html');
   if(!file.startsWith(root+path.sep))return route.abort();
   try{return route.fulfill({contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
   catch{if(/\.mjs$/.test(file))console.error('Synthetic module not found:',u.pathname);return route.fulfill({status:404,body:'Not found'});}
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
   case 'group.list':data=[{group_id:id(51),title:'QA group',owner_id:id(1)}];break;
   case 'group.pending':data=[];break;
   case 'group.members':data=[{user_id:id(1),display_name:'Fixture owner'},{user_id:peer.id,display_name:peer.display_name},{user_id:pending.id,display_name:pending.display_name}];break;
   case 'group.read':data=[{seq:1,author:peer.id,body:'Group fixture message',sent_at:alerts[0].visible_at}];break;
   case 'group.mark':data=null;break;
   default:return route.fulfill({status:400,headers,json:{data:null}});
  }
  return route.fulfill({headers,json:{data}});
 });

 const page=await ctx.newPage();page.setDefaultTimeout(36000);
 const exceptions=[];page.on('pageerror',e=>{exceptions.push(e.message);console.error(e.stack);});
 const own=page.locator('[data-ec-presence-trigger]');
 const header=page.locator('.bar .avbtn[href="#/profile"]');
 const headerMark=header.locator('[data-ec-header-presence]');
 const state=(container,mode)=>container.locator('.ec-peer-presence[data-state="'+mode+'"]');
 const shape=locator=>locator.evaluate(el=>{
   const r=el.getBoundingClientRect(),p=getComputedStyle(el,'::before');
   return {width:r.width,height:r.height,color:p.backgroundColor,mask:p.maskImage||p.webkitMaskImage};
 });
 async function checkHeader(value){
   await headerMark.waitFor();
   await page.waitForFunction(v=>document.querySelector('.bar [data-ec-header-presence]')?.dataset.state===v,value);
   const glyph=await shape(headerMark);assert.equal(glyph.width,10.5);assert.equal(glyph.height,10.5);assert.notEqual(glyph.mask,'none');
   const separator=await headerMark.evaluate(g=>{const st=getComputedStyle(g);return {paint:st.backgroundColor,shadow:st.boxShadow,bar:getComputedStyle(g.closest('.bar')).getPropertyValue('--bg').trim()};});
   assert(separator.shadow.includes('1.25px')&&separator.paint!=='rgba(0, 0, 0, 0)'&&separator.bar,'thin nontransparent separator');
   const h=await header.evaluate(link=>{
     const a=link.querySelector('.nav-avatar').getBoundingClientRect(),r=link.getBoundingClientRect(),g=link.querySelector('[data-ec-header-presence]').getBoundingClientRect();
     const hit=document.elementFromPoint(g.x+g.width/2,g.y+g.height/2);
     return {w:r.width,h:r.height,relative:g.x>a.x+a.width/2&&g.y>a.y+a.height/2&&Math.abs(g.right-a.right)<=8&&Math.abs(g.bottom-a.bottom)<=8,
       navigation:hit?.closest('a')===link,href:link.getAttribute('href'),buttons:link.querySelectorAll('button').length};
   });
   assert(h.w>=44&&h.h>=44&&h.relative&&h.navigation&&h.href==='#/profile'&&h.buttons===0,'decorative header badge preserves navigation hit target');
 }
 async function checkPeer(container,value){
   const badge=state(container,value).first();
   await badge.waitFor();
   const metrics=await badge.evaluate(el=>{
     const a=el.parentElement.querySelector('.social-avatar,.social-header-avatar'),r=el.getBoundingClientRect(),b=a?.getBoundingClientRect();
     return {wrapped:el.parentElement.classList.contains('ec-presence-avatar'),width:r.width,height:r.height,
       right:b&&Math.abs(r.right-b.right),bottom:b&&Math.abs(r.bottom-b.bottom)};
   });
   assert(metrics.wrapped,'peer badge anchored to actual avatar');
   assert.equal(metrics.width,12);assert.equal(metrics.height,12);
   assert(metrics.right<=1&&metrics.bottom<=1,'aligned at lower right of avatar');
 }
 async function setMode(value,label){
   await own.tap();
   const sheet=page.getByRole('heading',{name:'Set your status'});
   await sheet.waitFor();
   const choices=page.locator('[data-status-options] button');
   await choices.nth(3).waitFor();assert.equal(await choices.count(),4);
   const icons=await Promise.all(await choices.locator('.ec-presence-symbol').all().then(xs=>xs.map(shape)));
   assert(icons.every(i=>i.width===18&&i.height===18&&i.mask!=='none'),'menu icons have equal geometry and painted masks');
   assert.equal(new Set(icons.map(i=>i.mask)).size,4,'distinct icon shapes');
   const positions=await choices.evaluateAll(rows=>rows.map(r=>{
     const box=r.getBoundingClientRect(),icon=r.firstElementChild.getBoundingClientRect(),check=r.lastElementChild,cs=getComputedStyle(check),st=getComputedStyle(r);
     return {x:icon.x,h:box.height,center:Math.abs((icon.y+icon.height/2)-(box.y+box.height/2)),selected:r.getAttribute('aria-pressed')==='true',check:cs.visibility,checkWidth:check.getBoundingClientRect().width,paint:st.backgroundColor,border:st.borderTopColor,overflow:r.scrollWidth>r.clientWidth+1};
   }));
   assert(positions.every(p=>p.x===positions[0].x&&p.h>=48&&p.center<=1&&p.checkWidth===16&&!p.overflow),'aligned compact selection rows with accessible targets');
   const selected=positions.filter(p=>p.selected);
   assert.equal(selected.length,1,'exactly one confirmed selection');
   assert(selected[0].check==='visible'&&positions.filter(p=>!p.selected).every(p=>p.check==='hidden'&&p.paint!==selected[0].paint),'single quiet selected surface and check');
   await page.getByRole('button',{name:label,exact:true}).tap();
   await sheet.waitFor({state:'hidden'});
   await page.waitForFunction(v=>document.querySelector('[data-ec-presence-trigger]')?.dataset.state===v,value);
   const glyph=await shape(own.locator('.ec-presence-symbol'));
   assert.equal(glyph.width,16);assert.equal(glyph.height,16);
   const hit=await own.evaluate(el=>{
     const r=el.getBoundingClientRect(),a=el.parentElement.querySelector('.avatar').getBoundingClientRect(),g=el.firstElementChild.getBoundingClientRect();
     const s=getComputedStyle(el);
     return {w:r.width,h:r.height,background:s.backgroundColor,border:s.borderTopWidth,
       x:g.x-a.x,y:g.y-a.y,hit:document.elementFromPoint(r.left+18,r.top+8)===el};
   });
   assert.equal(hit.w,44);assert.equal(hit.h,44);assert.equal(hit.background,'rgba(0, 0, 0, 0)');assert.equal(hit.border,'0px');
   assert(hit.x>0&&hit.y>0&&hit.hit,'invisible touch area is interactive');
 }
 // Admit the real client but delay its authoritative own-state read.
 // A status glyph without a state must never paint the Invisible/Offline ring.
 let releaseStartup;
 holdRead=new Promise(resolve=>{releaseStartup=resolve;});
 await page.goto(home+'#/home',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.EvercraftAccount?.snapshot?.()?.state==='signed-in');
 await headerMark.waitFor({state:'attached'});
 await page.waitForFunction(()=>document.querySelector('.ec-header-presence')&&!document.querySelector('.ec-header-presence').dataset.state);
 assert.equal(await headerMark.evaluate(el=>getComputedStyle(el).visibility),'hidden');
 assert.equal(await header.getAttribute('aria-description'),null);
 releaseStartup();
 await checkHeader('online');
 const initialSockets=presence.filter(x=>x==='ws').length;
 await header.tap();
 await page.locator('.profile-portrait').waitFor();
 assert.equal(await page.getByRole('heading',{name:'Set your status'}).count(),0,'header tap opens Profile, not status picker');
 await own.waitFor();
 await page.waitForFunction(()=>document.querySelector('[data-ec-presence-trigger]')?.dataset.state==='online');
 // Automatic Idle paints amber while the saved menu choice remains Online.
 ownEffective='idle';change();await page.waitForFunction(()=>document.querySelector('[data-ec-presence-trigger]')?.dataset.state==='idle');
 let unblock;holdRead=new Promise(resolve=>{unblock=resolve;});
 await own.tap();
 const menu=page.locator('[data-status-options]');
 await menu.locator('button').nth(3).waitFor({timeout:2000});
 assert.equal(await menu.getByRole('button',{name:'Online',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('[data-status-issue]').textContent(),'','known state shows no loading flash');
 const beforeWrite=stateWrites;
 await menu.getByRole('button',{name:'Idle',exact:true}).tap();
 await page.waitForTimeout(100);
 assert.equal(stateWrites,beforeWrite,'no write before fresh read');
 unblock();
 await page.getByRole('heading',{name:'Set your status'}).waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.querySelector('[data-ec-presence-trigger]')?.dataset.state==='idle');
 assert.equal(stateWrites,beforeWrite+1);
 await setMode('dnd','Do Not Disturb');await setMode('invisible','Invisible');await setMode('online','Online');
 // Reopen with a failed fresh read: visible cache does not authorize changes.
 await page.waitForTimeout(150);failRead=true;await own.tap();await page.getByText('Status unavailable. Try again.').waitFor();
 assert(await menu.getByRole('button',{name:'Online',exact:true}).isDisabled());
 await page.getByRole('button',{name:'Close',exact:true}).tap();
 await setMode('online','Online');
 // A confirmed owner push updates a visible header immediately without
 // refresh, navigation or a second socket. Returning from profile selection
 // must paint the existing checked state on newly mounted headers.
 await page.evaluate(()=>location.hash='#/home');await checkHeader('online');
 for(const v of ['idle','dnd','invisible','online']){
   mode=v;change();await checkHeader(v);
 }
 ownEffective='idle';change();await checkHeader('idle');ownEffective=null;change();await checkHeader('online');
 for(const route of ['decks','tools','cards','home']){
   const previous=await header.elementHandle();
   await page.evaluate(route=>location.hash='#/'+route,route);
   await page.waitForFunction(link=>!link.isConnected,previous);
   await checkHeader('online');
 }
 assert.equal(presence.filter(x=>x==='ws').length,initialSockets,'header/profile route changes use the same presence connection');
 await header.tap();await own.waitFor();
 await setMode('dnd','Do Not Disturb');
 await page.evaluate(()=>location.hash='#/home');await checkHeader('dnd');
 await header.tap();await own.waitFor();await setMode('online','Online');
 const social=page.locator('#staging-friends');
 await page.evaluate(()=>location.hash='#/home');await checkHeader('online');
 await page.getByRole('button',{name:/^Notifications/}).first().waitFor();
 await page.locator('.bar [data-a="drawer"]').first().tap();
 await page.locator('.drawer [data-staging-social="friends"]').tap();
 await social.getByRole('button',{name:'Rowan Gale',exact:true}).waitFor();
 assert(calls.some(p=>p.action==='friends.read'));
 await checkPeer(social,'online');
 peerMode='idle';change();await checkPeer(social,'idle');
 peerMode='dnd';change();await checkPeer(social,'dnd');
 peerMode=null;change();await social.locator('.ec-peer-presence').waitFor({state:'hidden'});
 peerMode='online';change();await state(social,'online').first().waitFor();
 // The friend's full Social profile is a separate existing avatar surface.
 await social.getByRole('button',{name:'Rowan Gale',exact:true}).tap();
 const peerProfile=social.locator('.social-profile');
 await peerProfile.waitFor();await checkPeer(peerProfile,'online');
 for(const v of ['idle','dnd','online']){peerMode=v;change();await checkPeer(peerProfile,v);}
 peerMode=null;change();await peerProfile.locator('.ec-peer-presence').waitFor({state:'hidden'});
 peerMode='online';change();await checkPeer(peerProfile,'online');
 await social.getByRole('button',{name:'Back to Evercraft'}).tap();
 await social.waitFor({state:'hidden'});
 // Opening Social from its original drawer restores that drawer on exit.
 await page.locator('.drawer [data-staging-social="friends"]').tap();
 await social.getByRole('button',{name:'Rowan Gale',exact:true}).waitFor();
 await social.locator('button[data-view="messages"]').tap();
 await social.locator('.social-conversation-row').filter({hasText:'Rowan Gale'}).waitFor();
 const conversation=social.locator('.social-conversation-row').filter({hasText:'Rowan Gale'});
 await checkPeer(conversation,'online');
 for(const v of ['idle','dnd','online']){peerMode=v;change();await checkPeer(conversation,v);}
 peerMode=null;change();await conversation.locator('.ec-peer-presence').waitFor({state:'hidden'});
 peerMode='online';change();await checkPeer(conversation,'online');
 await conversation.tap();
 await page.getByText('Authorized test message').waitFor();
 await checkPeer(social,'online');
 for(const v of ['idle','dnd','online']){peerMode=v;change();await checkPeer(social,v);}
 peerMode='invisible';change();await social.locator('.ec-peer-presence').waitFor({state:'hidden'});
 assert.equal(await social.locator('.ec-peer-presence[data-state="invisible"]').count(),0);
 peerMode='online';await state(social,'online').first().waitFor();
 denyAdmission=true;disconnect();await social.locator('.ec-peer-presence').waitFor({state:'hidden'});
 denyAdmission=false;await state(social,'online').first().waitFor();
 projection='legacy';change();await social.locator('.ec-peer-presence').waitFor({state:'hidden'});
 projection='valid';await state(social,'online').first().waitFor();
 await page.getByRole('button',{name:'Back to Messages'}).tap();
 await social.getByRole('button',{name:'Group chats',exact:true}).tap();
 await social.locator('.social-group-pane').waitFor();
 peerMode='idle';change();
 await page.waitForTimeout(200);
 assert.equal(await social.locator('.ec-peer-presence').count(),0,'departed DM peer cannot repaint group list/header');
 peerMode='online';change();
 try{await social.locator('.social-group-pane button').filter({hasText:/^QA group$/}).tap({timeout:12000});}
 catch(e){
   console.error('Synthetic group diagnostics',JSON.stringify({dialog:await social.evaluate(x=>({open:x.open,text:x.innerText.slice(0,1500)})),calls:calls.map(x=>x.action).slice(-30),exceptions}));
   throw e;
 }
 await page.getByText('Group fixture message').waitFor();
 await page.getByRole('button',{name:'Conversation details for QA group'}).tap();
 const roster=page.getByRole('heading',{name:'Members · 3',exact:true}).locator('..');
 await roster.waitFor();
 const friend=roster.locator('p').filter({hasText:'Rowan Gale'}),nonfriend=roster.locator('p').filter({hasText:'Pending sender'});
 await state(friend,'online').waitFor();
 assert.equal(await nonfriend.locator('.ec-peer-presence').count(),0,'group membership is not presence permission');
 for(const v of ['idle','dnd','online']){
   peerMode=v;change();const mark=state(friend,v);await mark.waitFor();
   const glyph=await shape(mark);assert.equal(glyph.width,12);assert.equal(glyph.height,12);assert.notEqual(glyph.mask,'none');
   assert.equal(await nonfriend.locator('.ec-peer-presence').count(),0,'live group projection preserves permission');
 }
 peerMode=null;change();await friend.locator('.ec-peer-presence').waitFor({state:'hidden'});
 peerMode='online';change();await state(friend,'online').waitFor();
 await page.getByRole('dialog',{name:'Conversation details',exact:true}).getByRole('button',{name:'Done',exact:true}).tap();
 await page.getByRole('button',{name:'All group chats'}).tap();
 await page.getByRole('button',{name:'Back to Messages'}).tap();
 await page.getByRole('button',{name:'Back to Evercraft'}).tap();
 await page.locator('#staging-friends').waitFor({state:'hidden'});
 await page.evaluate(()=>location.hash='#/profile');
 await page.locator('.profile-portrait').waitFor();
 await own.waitFor();
 assert(presence.includes('ticket')&&presence.includes('peers')&&presence.includes('state')&&presence.includes('ws'));
  assert.deepEqual(exceptions,[]);
 await ctx.close();
 console.log(device+': synthetic signed-in status control, peer transitions, invisible withdrawal, reconnect and fail-closed invalid projection passed.');
 }finally{await browser.close();}
}
(async()=>{
 const engine=process.env.EVERCRAFT_NOTIFY_ENGINE;
 if(engine!=='webkit')await verify('Pixel 7',chromium,{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 if(engine!=='chromium')await verify('iPhone 13',webkit,{});
})().catch(error=>{console.error(error);process.exitCode=1});
