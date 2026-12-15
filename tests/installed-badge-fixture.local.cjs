/* Mobile flags-off fixture. Browser requests use local responses or a loopback deny proxy; no real accounts. */
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const home=process.env.EVERCRAFT_SIGNIN_ADDRESS==='branded'?'https://joinevercraft.com/':'https://evercrafting.github.io/evercraft-prototype/';
const homePath=new URL(home).pathname;
const owner='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session';
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const who={id:id(1),display_name:'Fixture owner',relationship:'self',handle:null,accepts_requests:true,discoverable:false};
const peers=Array.from({length:36},(_,i)=>({id:id(i+2),display_name:'Fixture friend '+(i+1),relationship:'friend'}));
const incoming={id:id(60),display_name:'Fixture incoming friend',relationship:'incoming'};
const outgoing={id:id(62),display_name:'Fixture sent friend',relationship:'outgoing'};
const notifications=[
 {kind:'friend_request',subject_id:id(905),actor_id:incoming.id,actionable:true,title:'Fixture incoming request'},
 {kind:'message',subject_id:id(906),actor_id:peers[0].id,actionable:true,title:'Fixture eligible message'},
 {kind:'message',subject_id:id(907),actor_id:id(61),actionable:true,title:'Fixture stale message'}
];
const sentAt='2026-12-05T12:30:00.000Z';
const time=Date.parse(sentAt);
const types={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.webmanifest':'application/manifest+json','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const root=process.cwd();
const folder=process.env.EVERCRAFT_SOCIAL_SCREENS;
const results=[];
(async()=>{
 const http=require('node:http');
 const closed=http.createServer((_request,response)=>{response.writeHead(403);response.end('Local test denies network access');});
 closed.on('connect',(_request,socket)=>{socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');});
 await new Promise((resolve,reject)=>{closed.once('error',reject);closed.listen(0,'127.0.0.1',resolve);});
 const proxy={server:'http://127.0.0.1:'+closed.address().port};
 let browser;
 try{browser=await (process.env.EVERCRAFT_QA_ENGINE==='webkit'?webkit.launch({proxy}):
  chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking']}));
  const device=process.env.EVERCRAFT_SOCIAL_DEVICE||'iPhone 13';
  const size=devices[device].viewport;
  const ctx=await browser.newContext({...devices[device],serviceWorkers:'block'});
  const writes=[],calls=[];let releaseSend;const sendReady=new Promise(resolve=>{releaseSend=resolve;});let lastMessage,incomingPending=true,outgoingPending=true,ignoreNextProfileWrite=false;
  let delayProfileReads=false,staleProfile,staleReads=0;const arriving=[];
  let allowShareCode;
  const shareCodeReady=new Promise(resolve=>{allowShareCode=resolve;});
  const qrMotionTest=process.env.EVERCRAFT_QR_MOTION==='1';
  let releaseQr;
  const qrReady=new Promise(resolve=>{releaseQr=resolve;});
  const motionTest=process.env.EVERCRAFT_AVATAR_POSTER==='1';
  const qrGifFixture=qrMotionTest&&device==='Pixel 7';
  await ctx.addInitScript(({key,motionTest,qrGifFixture})=>{
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({access:'a'.repeat(43),expires:Date.now()+60*60*1000}));
   if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},profile:{avatar:motionTest||qrGifFixture?'data:image/gif;base64,R0lGODlhBQAFAIEAADl0cgAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAEgAAACwAAAAABQAFAAAICwABCBxIsKBBggEBACH5BAESAAEALAAAAAAFAAUAgda15gAAAAAAAAAAAAgLAAEIHEiwoEGCAQEAOw==':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=',...(motionTest&&{avatarPoster:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII='})},decks:{fixture:{id:'fixture',name:'Disposable saved deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private',audiences:{friends:false,pods:[],discover:false}}}});
   const originalDecode=HTMLImageElement.prototype.decode;
   HTMLImageElement.prototype.decode=function(){
     if(this.closest('.social-connect-qr-avatar')){
       window.fixtureQrDecodeWhileClosed=!!this.isConnected&&!this.closest('dialog.social-connect-qr')?.open;
     }
     return originalDecode.call(this);
   };
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{async writeText(value){if(window.fixtureClipboardDenied)throw new Error('fixture refuses clipboard');window.fixtureFriendClipboard=value;}}});
   Object.defineProperty(navigator,'mediaDevices',{value:{async getUserMedia(){throw new Error('fixture denies camera');}}});
  },{key,motionTest,qrGifFixture});
  const useBroker=process.env.EVERCRAFT_PRESENCE_BROKER==='1';
  const defaultOff=process.env.EVERCRAFT_PRESENCE_DEFAULT_OFF==='1';
  const retryCapability=process.env.EVERCRAFT_PRESENCE_RETRY==='1';
  let remainingCapabilityFailures=retryCapability?1:0;
  let ownPresence='online', peerPresence='online';
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===new URL(home).origin&&u.pathname.startsWith(homePath)){
    const target=path.resolve(root,u.pathname.slice(homePath.length)||'index.html');
    if(!target.startsWith(root+path.sep))return route.abort();
    if(qrMotionTest&&u.pathname.endsWith('/vendor/qrcode.mjs'))await qrReady;
    try{
     let body=await fs.readFile(target);
     if(target.endsWith('/index.html'))body=body.toString('utf8').replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch|prefetch|prerender)["'][^>]*>/gi,'');
     if(useBroker&&!defaultOff&&target.endsWith('/friends-conversation.mjs')){
      const source=body.toString('utf8');
      assert(source.includes('const installedPresenceReleased = false;'));
      body=source.replace('const installedPresenceReleased = false;', 'const installedPresenceReleased = true;');
     }
     return route.fulfill({body,contentType:types[path.extname(target)]||'application/octet-stream'});
    }
    catch{return route.fulfill({status:404,body:'Fixture asset not found'});}
   }
   if(u.origin===owner&&u.pathname==='/account/social/action'){
    const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'private,no-store'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const packet=req.postDataJSON();calls.push(packet);let data;
    switch(packet.action){
     case 'presence.capability':
      if(remainingCapabilityFailures>0){
       remainingCapabilityFailures--;
       return route.fulfill({status:503,headers,json:{}});
      }
      data=useBroker;break;
     case 'presence.heartbeat':data=useBroker;break;
     case 'presence.visible':
      assert(packet.peers.length<=64);
      data=peerPresence==='invisible'||!packet.peers.includes(peers[0].id)?[]:[{peer:peers[0].id,state:peerPresence}];
      break;
     case 'presence.self':data=ownPresence;break;
     case 'presence.set':ownPresence=packet.status;data='saved';break;
     case 'profile.read':
      data=packet.peer?peers.filter(x=>x.id===packet.peer):[staleReads>0?staleProfile:who];
      if(!packet.peer&&staleReads>0)staleReads--;
      break;
     case 'profile.update':if(ignoreNextProfileWrite){ignoreNextProfileWrite=false;data=null;break}if(packet.handle==='taken')return route.fulfill({status:409,headers,json:{}});data=null;
      if(delayProfileReads){delayProfileReads=false;staleProfile={...who};staleReads=2}
      Object.assign(who,{display_name:packet.name,bio:packet.bio,handle:packet.handle,theme:packet.theme,accepts_requests:packet.requests,discoverable:packet.discoverable});break;
     case 'friends.read':data=[...peers,...(incomingPending?[incoming]:[]),...(outgoingPending?[outgoing]:[])];break;
     case 'friends.change':
      if(packet.peer===outgoing.id){assert.equal(packet.verb,'cancel');outgoingPending=false;}
      else{assert.equal(packet.peer,incoming.id);assert.equal(packet.verb,'decline');incomingPending=false;}
      data=null;break;
     case 'friends.ownCode':await shareCodeReady;data='AB12CD34EF56';break;
     case 'friends.find':data=[{id:id(100),display_name:'Invite fixture',relationship:'none'}];break;
     case 'messages.list':data=peers.map((x,i)=>({peer:x.id,display_name:x.display_name,body:'Fixture message snippet',sent_at:sentAt,mine:i===2,unread_messages:i===1?2:0}));break;
     case 'messages.thread':{
      const rows=Array.from({length:25},(_,i)=>({id:id(300+i),sender:packet.peer,body:'Previously loaded message '+(i+1),sent_at:new Date(time-i*60000).toISOString(),read_at:sentAt}));
      data=[...arriving.slice().reverse(),...(lastMessage?[lastMessage]:[]),...rows];break;
     }
     case 'messages.send':await sendReady;lastMessage={id:id(901),client_id:packet.id,sender:who.id,body:packet.body,sent_at:new Date(time+60000).toISOString()};data=lastMessage.id;writes.push(packet);break;
     case 'messages.read':data=null;break;
     case 'inbox.read':data=notifications;break;
     case 'inbox.mark':for(const item of notifications)if(!packet.subject||item.subject_id===packet.subject)item.read_at=sentAt;data=null;break;
     default:return route.fulfill({status:400,headers,json:{}});
    }
    return route.fulfill({status:200,headers,json:{data}});
   }
   return route.abort();
  });
  if(!useBroker)await ctx.addInitScript(peer=>{
    const subscriptions=new Map();
    let preference='online', visible='online';
    function push(key,run){run({peer:key,status:key===peer?visible:'offline',allowed:key===peer,expiresAt:Date.now()+10_000})}
    window.evercraftIsolatedPresenceFixture={
      subscribe(key,run){subscriptions.set(run,key);push(key,run);return ()=>subscriptions.delete(run)},
      readSelf:async()=>preference,
      setSelf:async status=>{preference=status;return 'saved'},
      paint(status){visible=status;for(const [run,key] of subscriptions)push(key,run)}
    };
  },peers[0].id);
  const page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(12000);
  page.on("pageerror",error=>console.error(String(error)));
  if(motionTest)await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto(home+'#/home');
  const stored=async()=>page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.fixture));
  const deck=await stored();
  assert(deck?.length>10);
  const setup=page.getByRole('dialog',{name:'Choose your username'});
  await setup.waitFor();
  const setupName=setup.getByRole('textbox',{name:'Username'});
  await setupName.fill('TAKEN');
  assert.equal(await setupName.inputValue(),'taken');
  await setup.getByRole('button',{name:'Create profile'}).click();
  await setup.getByText('That username is taken. Try another one.').waitFor();
  await setupName.fill('Seto Jon Kaiba');
  await setup.getByText('Your handle is @seto_jon_kaiba').waitFor();
  const startPrivate=device==='Pixel 7';
  const privacy=setup.getByRole('checkbox',{name:/Private profile/});
  assert.equal(await privacy.isChecked(),false);
  if(startPrivate)await privacy.check();
  await setup.getByRole('button',{name:'Create profile'}).click();
  await setup.waitFor({state:'hidden'});
  assert.equal(who.handle,'seto_jon_kaiba');
  assert.equal(who.display_name,'Fixture owner');
  assert.equal(who.discoverable,!startPrivate);
  assert.equal(await stored(),deck);

  await page.goto(home+'#/home');
  const navigate=async()=>{
   await page.getByRole('button',{name:'Open menu'}).first().click();
   await page.getByRole('link',{name:'Social',exact:true}).click();
   await page.locator('#staging-friends[open]').waitFor();
  };
  await navigate();
  const screen=page.locator('#staging-friends');
  const exit=screen.getByRole('button',{name:'Back to Evercraft'});
  const tabs=screen.getByRole('navigation',{name:'Social sections'});
  const box=screen.locator('.social-scrollbox');
  const dimensions=await screen.boundingBox();
  assert(dimensions.width>=size.width-1&&dimensions.height>=size.height-1&&dimensions.x<=1&&dimensions.y<=1);
  assert(page.url().endsWith('#/account-friends'));
  await screen.getByRole('heading',{name:/Your friends/}).waitFor();
  if(defaultOff){
    await screen.getByRole('button',{name:'Fixture friend 1',exact:true}).waitFor();
    assert.equal(await screen.locator('.ec-presence-badge').count(),0);
    await page.goto(home+'#/profile/edit');
    await page.getByRole('switch',{name:'Private profile',exact:true}).waitFor();
    assert.equal(await page.getByLabel('Change status').count(),0);
    assert(!calls.some(call=>call.action.startsWith('presence.')));
    console.log(device+': flags-off avatar client made no presence requests.');
    return;
  }
  if(retryCapability){
    await exit.click();
    if(await page.getByRole('link',{name:'Social',exact:true}).isVisible()) await page.getByRole('link',{name:'Social',exact:true}).click();
    else await navigate();
    await screen.getByRole('heading',{name:/Your friends/}).waitFor();
  }
  await screen.locator('.social-contact-actions .ec-presence-badge').getByText('Online',{exact:true}).waitFor();
  if(retryCapability)assert.equal(calls.filter(call=>call.action==='presence.capability').length,2);
  assert.equal(await screen.locator('.ec-presence-badge').count(),1);
  await screen.getByRole('button',{name:'Fixture friend 1',exact:true}).click();
  await screen.locator('.social-profile .ec-presence-badge').getByText('Online',{exact:true}).waitFor();
  await exit.click();
  if(await page.getByRole('link',{name:'Social',exact:true}).isVisible()) await page.getByRole('link',{name:'Social',exact:true}).click();
  else await navigate();
  await tabs.getByRole('button',{name:'Messages',exact:true}).click();
  const row=screen.locator('.social-conversation-row').filter({hasText:'Fixture friend 1'}).first();
  await row.locator('.ec-presence-badge').waitFor();
  await row.click();
  await screen.locator('.social-heading .ec-presence-badge').waitFor();
  if(useBroker){
    peerPresence='idle';
    await screen.locator('.social-heading .ec-presence-badge').getByText('Idle',{exact:true}).waitFor();
    peerPresence='dnd';
    await screen.locator('.social-heading .ec-presence-badge').getByText('Do Not Disturb',{exact:true}).waitFor();
    peerPresence='invisible';
    await screen.locator('.social-heading .ec-presence-badge').waitFor({state:'detached'});
  }else await page.evaluate(()=>window.evercraftIsolatedPresenceFixture.paint('invisible'));
  assert.equal(await screen.locator('.ec-presence-badge').count(),0);
  await screen.getByRole('button',{name:'Back to Messages'}).click();
  await exit.click();
  await page.locator('#staging-friends[open]').waitFor({state:'hidden'});
  await page.waitForURL(url=>url.hash==='#/home');
  const closeMenu=page.getByRole('button',{name:'Close menu',exact:true});
  if(await closeMenu.isVisible())await closeMenu.click();
  await page.locator('.dr-bg.on').waitFor({state:'hidden'});
  await page.locator('a.avbtn').first().click();
  await page.waitForURL(url=>url.hash==='#/profile');
  await page.getByRole('link',{name:'Edit Profile'}).click();
  await page.waitForURL(url=>url.hash==='#/profile/edit');
  const picker=page.getByLabel('Change status');
  await picker.waitFor();
  await picker.selectOption('invisible');
  await page.getByRole('status').getByText('Status saved.').waitFor();
  assert.equal(await picker.inputValue(),'invisible');
  assert.equal(await stored(),deck);
  console.log(device+': real Pages controls exercised in Friends, profile, inbox, DM header, and Edit Profile with entirely synthetic data.');
 }finally{await browser.close();closed.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
