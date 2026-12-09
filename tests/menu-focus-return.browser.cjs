/* Mobile Chromium fixture; all network intercepted. No real accounts or messages. */
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const home='https://evercrafting.github.io/evercraft-prototype/';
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
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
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
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===new URL(home).origin&&u.pathname.startsWith('/evercraft-prototype/')){
    const target=path.resolve(root,u.pathname.slice('/evercraft-prototype/'.length)||'index.html');
    if(!target.startsWith(root+path.sep))return route.abort();
    if(qrMotionTest&&u.pathname.endsWith('/vendor/qrcode.mjs'))await qrReady;
    try{return route.fulfill({body:await fs.readFile(target),contentType:types[path.extname(target)]||'application/octet-stream'});}
    catch{return route.fulfill({status:404,body:'Fixture asset not found'});}
   }
   if(u.origin===owner&&u.pathname==='/account/social/action'){
    const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type','Cache-Control':'private,no-store'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const packet=req.postDataJSON();calls.push(packet);let data;
    switch(packet.action){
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
  const page=await ctx.newPage();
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
  const drawer=page.getByRole('dialog',{name:'Menu'});
  const socialLink=drawer.getByRole('link',{name:'Social',exact:true});
  const screen=page.locator('#staging-friends');
  const exit=screen.getByRole('button',{name:'Back to Evercraft'});
  const menu=page.locator('.bar [data-a="drawer"]');
  const outline=()=>menu.evaluate(x=>({style:getComputedStyle(x).outlineStyle,
    width:getComputedStyle(x).outlineWidth, visible:x.matches(':focus-visible'), focused:document.activeElement===x}));
  const withoutRing=async()=>assert.equal((await outline()).style,'none');
  const openSocial=async()=>{
    if(!await drawer.isVisible())await menu.tap();
    await drawer.evaluate(node=>window.fixtureOriginalDrawer=node);
    await socialLink.tap();
    await exit.waitFor();
  };
  const returnedToDrawer=async()=>{
    await screen.waitFor({state:'hidden'});
    await page.waitForURL(/#\/home$/);
    await socialLink.waitFor();
    assert.equal(await drawer.evaluate(node=>node===window.fixtureOriginalDrawer),true,'return to the same drawer');
    await page.waitForFunction(()=>document.activeElement?.matches('.drawer [data-staging-social]'));
    await withoutRing();
  };
  const gesture=await ctx.newCDPSession(page);
  await openSocial();
  async function swipeBack(){
    await gesture.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:8,y:200}]});
    for(let x=28;x<=108;x+=20)await gesture.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:203}]});
    await gesture.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await swipeBack();
  await returnedToDrawer();
  await openSocial();
  await exit.tap();
  await returnedToDrawer();
  await swipeBack();
  await drawer.waitFor({state:'hidden'});
  await page.waitForURL(/#\/home$/);
  await withoutRing();

  // From an ordinary menu destination, system Back reveals the menu first.
  await menu.tap();
  await drawer.getByRole('link',{name:'New in Magic'}).tap();
  await page.waitForURL(/#\/new$/);
  await drawer.waitFor({state:'hidden'});
  await page.goBack();
  await page.waitForURL(/#\/home$/);
  await socialLink.waitFor();
  await page.goBack();
  await drawer.waitFor({state:'hidden'});
  await page.waitForURL(/#\/home$/);

  // A direct Social entry has no menu drawer to restore. Force the browser's
  // keyboard focus carryover before leaving this route by pointer.
  await page.goto(home+'#/account-friends');
  await exit.waitFor();
  await page.keyboard.press('Tab');
  await screen.evaluate(el=>{
    el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch'}));
    el.querySelector('[data-social-exit]').click();
  });
  await page.waitForFunction(()=>document.activeElement?.matches('.bar [data-a="drawer"]'));
  const carried=await outline();
  assert.equal(carried.focused,true);
  assert.equal(carried.visible,true,'exercise focus-visible carryover');
  assert.equal(carried.style,process.env.EVERCRAFT_EXPECT_MENU_RING==='1'?'solid':'none');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.equal((await outline()).focused,true);
  assert.equal((await outline()).style,'solid');
  assert.equal((await outline()).width,'2px');
  await page.keyboard.press('Enter');
  await drawer.waitFor();
  assert.equal(await stored(),deck);
  console.log(device+': touch focus carryover tested, keyboard ring kept, menu still operates, deck unchanged.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
