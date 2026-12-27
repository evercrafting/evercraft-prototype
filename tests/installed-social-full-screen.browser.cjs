/* Mobile Chromium fixture; all network intercepted. No real accounts or messages. */
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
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
const searchOnly=process.env.EVERCRAFT_SOCIAL_SEARCH_ONLY==='1';
const webkitSearch=searchOnly&&process.env.EVERCRAFT_QA_ENGINE==='webkit';
// Use the actual shared controller and styles before the full Social journey.
async function verifyPresenceStartup(ctx){
 const page=await ctx.newPage();
 try{
  await page.setContent('<header class="bar"><a class="avbtn" href="#/profile" aria-label="Profile: Fixture"><span class="nav-avatar"></span></a></header><div class="profile-portrait"></div>');
  await page.addStyleTag({content:await fs.readFile(path.join(root,'styles.css'),'utf8')});
  const moduleURL='data:text/javascript;base64,'+(await fs.readFile(path.join(root,'installed-social/installed-ui/presence-controls.mjs'))).toString('base64');
  await page.evaluate(async url=>{
   const {mountOwnPresence}=await import(url);
   const ctrl=new AbortController();
   let own=null,available=false,self=null;
   const ready=new Set(),states=new Set();
   const source={
    subscribeAvailability(fn){ready.add(fn);fn(available);return ()=>ready.delete(fn);},
    subscribeSelf(fn){states.add(fn);fn(self);return ()=>states.delete(fn);}
   };
   mountOwnPresence({document,statusSource:()=>own});
   window.presenceFixture={
    authenticate(){own={source,session:{signal:ctrl.signal,isCurrent:()=>!ctrl.signal.aborted}};
      window.dispatchEvent(new Event('evercraft:account-changed'));},
    available(on){available=on;if(!on)self=null;for(const fn of ready)fn(on);if(!on)for(const fn of states)fn(null);},
    state(mode){self=mode?{state:mode,effective:mode}:null;for(const fn of states)fn(self);},
    remount(){const link=document.querySelector('.avbtn'),next=link.cloneNode(false);link.replaceWith(next);},
    signOut(){ctrl.abort();own=null;window.dispatchEvent(new Event('evercraft:account-changed'));}
   };
  },moduleURL);
  const mark=page.locator('.ec-header-presence'),own=page.locator('.ec-own-presence'),glyph=own.locator('.ec-presence-symbol');
  const invoke=(name,arg)=>page.evaluate(([name,arg])=>window.presenceFixture[name](arg),[name,arg]);
  async function hidden(){
   await mark.waitFor({state:'attached'});await own.waitFor({state:'attached'});
   const frames=await page.evaluate(async()=>{
    const result=[];
    for(let i=0;i<3;i++){
     await new Promise(resolve=>requestAnimationFrame(resolve));
     result.push([...document.querySelectorAll('.ec-header-presence,.ec-own-presence,.ec-own-presence .ec-presence-symbol')].map(el=>[el.dataset.state??null,getComputedStyle(el).visibility]));
    }
    return result;
   });
   assert(frames.every(frame=>frame.length===3&&frame.every(([state,visibility])=>state===null&&visibility==='hidden')),
     'pending presence cannot paint the gray fallback or leave a hit target across frames');
  }
  async function shown(mode){
   await page.waitForFunction(mode=>[...document.querySelectorAll('.ec-header-presence,.ec-own-presence,.ec-own-presence .ec-presence-symbol')].every(el=>el.dataset.state===mode&&getComputedStyle(el).visibility==='visible'),mode);
   for(const [locator,width] of [[mark,10.5],[glyph,16]]){
    const box=await locator.evaluate(el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height}));
    assert.equal(Math.round(box.w*1024)/1024,width);assert.equal(Math.round(box.h*1024)/1024,width);
   }
   assert.equal(await page.locator('.avbtn').getAttribute('href'),'#/profile');
  }
  assert.equal(await mark.count(),0,'no indicator before authentication');
  await invoke('authenticate');await hidden();
  await invoke('available',true);await hidden(); // socket admitted, self read still pending
  await invoke('state','dnd');await shown('dnd');
  await invoke('remount');await mark.waitFor({state:'attached'});await shown('dnd');
  await invoke('available',false);await hidden();
  await invoke('available',true);await hidden();
  await invoke('state','invisible');await shown('invisible');
  await invoke('state',null);await hidden(); // failed or not-yet-confirmed read
  for(const mode of ['online','idle','dnd','invisible']){await invoke('state',mode);await shown(mode);}
  await invoke('signOut');await mark.waitFor({state:'detached'});await own.waitFor({state:'detached'});
  console.log('Shared presence startup, pending reconnect, navigation, all confirmed modes and sign-out PASS');
 }finally{await page.close();}
}
(async()=>{
 const browser=await (webkitSearch?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']}));
 try{
  const device=process.env.EVERCRAFT_SOCIAL_DEVICE||'iPhone 13';
  const size=devices[device].viewport;
  const ctx=await browser.newContext({...devices[device],serviceWorkers:'block'});
  await verifyPresenceStartup(ctx);
  const writes=[],calls=[];const groupId=id(810),groupTitle='Friday commander crew';let groupRows=[{seq:1,author:peers[0].id,body:'Group fixture message',sent_at:sentAt}];let inboxRevision=0,inboxUnread=2;let releaseSend;const sendReady=new Promise(resolve=>{releaseSend=resolve;});let lastMessage,incomingPending=true,outgoingPending=true,ignoreNextProfileWrite=false;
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
   // The ordinary broker event transport sends opaque invalidations only.
   if(u.origin===owner&&u.pathname==='/account/social/events'){
    const headers={'Access-Control-Allow-Origin':new URL(home).origin,'Access-Control-Allow-Methods':'GET,OPTIONS','Access-Control-Allow-Headers':'Authorization','Cache-Control':'private,no-store'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const cursor=u.searchParams.get('cursor');
    if(cursor!==null&&cursor===String(inboxRevision))await new Promise(resolve=>setTimeout(resolve,300));
    try{return await route.fulfill({status:200,headers,json:{cursor:String(inboxRevision),changed:cursor!==null&&cursor!==String(inboxRevision)}});}catch{return;}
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
     case 'friends.find':
      if(packet.q==='@stale_fixture'){
        await new Promise(resolve=>setTimeout(resolve,1250));
        data=[{id:id(101),display_name:'Stale fixture',relationship:'none'}];
      }else data=[{id:id(100),display_name:'Invite fixture',relationship:'none'}];
      break;
     case 'messages.list':data=peers.map((x,i)=>({peer:x.id,display_name:x.display_name,body:'Fixture message snippet',sent_at:sentAt,mine:i===2,unread_messages:i===1?inboxUnread:0}));break;
     case 'messages.thread':{
      const rows=Array.from({length:25},(_,i)=>({id:id(300+i),sender:packet.peer,body:'Previously loaded message '+(i+1),sent_at:new Date(time-i*60000).toISOString(),read_at:sentAt}));
      data=[...arriving.slice().reverse(),...(lastMessage?[lastMessage]:[]),...rows];break;
     }
     case 'messages.send':await sendReady;lastMessage={id:id(901),client_id:packet.id,sender:who.id,body:packet.body,sent_at:new Date(time+60000).toISOString()};data=lastMessage.id;writes.push(packet);break;
     case 'messages.read':data=null;break;
     case 'group.list':data=[{group_id:groupId,title:groupTitle,owner_id:who.id,unread:0}];break;
     case 'group.pending':data=[];break;
     case 'group.members':assert.equal(packet.group_id,groupId);data=[who,peers[0]].map(p=>({user_id:p.id,display_name:p.display_name}));break;
     case 'group.read':assert.equal(packet.group_id,groupId);data=groupRows.filter(row=>(packet.before===undefined||row.seq<packet.before)&&(packet.from===undefined||row.seq>=packet.from));break;
     case 'group.mark':assert.equal(packet.group_id,groupId);data=null;break;
     case 'group.send':assert.equal(packet.group_id,groupId);data=groupRows[0].seq+1;groupRows.unshift({seq:data,author:who.id,body:packet.body,sent_at:sentAt});break;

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
  const navigate=async()=>{
   if(!await page.locator('.drawer').isVisible())await page.getByRole('button',{name:'Open menu'}).first().click();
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
  const socialHeader=screen.locator('.social-header');
  assert.match((await socialHeader.innerText()).trim(),/^Social[\s\S]*Friends[\s\S]*Messages$/);
  assert.equal((await exit.innerText()).trim(),'');
  const headerStyle=await socialHeader.evaluate(el=>{
   const css=getComputedStyle(el);
   return {background:css.backgroundColor,filter:css.filter,backdrop:css.backdropFilter};
  });
  assert.deepEqual(headerStyle,{background:'rgb(16, 16, 17)',filter:'none',backdrop:'none'});
  // Social uses the already-approved Profile action token, not a separate
  // palette. No inherited/global chrome token is changed by opening Social.
  const palette=await screen.evaluate(root=>{
    const css=getComputedStyle(root),nav=root.querySelector('nav');
    const marker=getComputedStyle(nav,'::before');
    const global=getComputedStyle(document.documentElement);
    return {font:css.fontFamily,accent:css.getPropertyValue('--social-accent').trim(),
      info:global.getPropertyValue('--ec-state-info').trim(),
      chrome:global.getPropertyValue('--chrome-accent').trim(),
      marker:marker.backgroundColor,markerMotion:marker.transitionDuration,
      primary:getComputedStyle(root.querySelector('[data-social-action=add-friend]')).backgroundColor,
      primaryInk:getComputedStyle(root.querySelector('[data-social-action=add-friend]')).color,
      navWidth:nav.clientWidth,navScroll:nav.scrollWidth};
  });
  assert(palette.font.includes('Inter'),JSON.stringify(palette));
  assert.equal(palette.accent,palette.info);
  assert.equal(palette.info,'#3e6ae1');
  assert.equal(palette.chrome,'#e8e2d7');
  assert.equal(palette.marker,'rgb(62, 106, 225)');
  assert.equal(palette.primary,palette.marker);
  assert.equal(palette.primaryInk,"rgb(255, 255, 255)");
  assert(palette.navScroll<=palette.navWidth+1,JSON.stringify(palette));

  if(!searchOnly){
  const edgePointer={pointerType:'touch',isPrimary:true,pointerId:71,bubbles:true};
  await screen.dispatchEvent('pointerdown',{...edgePointer,clientX:20,clientY:200});
  for(let x=40;x<=120;x+=20)await screen.dispatchEvent('pointermove',{...edgePointer,clientX:x,clientY:203});
  await screen.dispatchEvent('pointerup',{...edgePointer,clientX:120,clientY:203});
  await page.locator('#staging-friends[open]').waitFor({state:'hidden'});
  await page.waitForURL(/#\/home$/);
  await page.locator('.drawer').getByRole('link',{name:'Social',exact:true}).waitFor();
  await navigate();
  }
  async function assertSearchField(input,ownBorder=false){
    await input.waitFor();
    const searchChrome=()=>input.evaluate((field,ownBorder)=>{
      const wrap=ownBorder?field:field.closest(".social-search-field");
      const box=field.getBoundingClientRect(),icon=wrap.querySelector("svg")?.getBoundingClientRect();
      const painted=getComputedStyle(wrap);
      return {active:field===document.activeElement,font:getComputedStyle(field).fontSize,
        skin:[painted.backgroundColor,painted.borderColor,painted.borderWidth,painted.borderRadius,
          getComputedStyle(field,"::placeholder").color],
        outline:getComputedStyle(wrap).outlineStyle,focus:getComputedStyle(wrap).outlineColor,
        innerBorder:getComputedStyle(field).borderTopWidth,innerFill:getComputedStyle(field).backgroundColor,
        innerRing:getComputedStyle(field).outlineStyle,width:box.width,height:box.height,matchedIcon:!icon||Math.abs((box.top+box.height/2)-(icon.top+icon.height/2))<1};
    },ownBorder);
    function checkSurface(style){
      if(!ownBorder)assert.deepEqual([style.innerBorder,style.innerFill,style.innerRing],
        ['0px','rgba(0, 0, 0, 0)','none'],'Only the wrapper should paint search chrome');
    }
    const before=await searchChrome();
    checkSurface(before);
    await input.tap();
    const after=await searchChrome();
    checkSurface(after);
    assert(after.active&&after.matchedIcon,"A tap activates the actual centered Social input");
    assert.equal(after.font,"16px");
    assert.equal(after.outline,"none");
    assert.deepEqual(after.skin,["rgb(31, 31, 31)","rgba(0, 0, 0, 0)","1px","14px","rgb(197, 200, 208)"],
      "Social uses the shared tonal search skin on all existing entry points");
    assert.deepEqual([before.width,before.height],[after.width,after.height]);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const keyboard=await searchChrome();
    checkSurface(keyboard);
    assert(keyboard.active&&keyboard.outline==="solid"&&keyboard.focus==="rgb(142, 194, 230)","Social keeps the shared keyboard navigation ring: "+JSON.stringify(keyboard));
  }
  await screen.getByRole('heading',{name:/Your friends/}).waitFor();
  assert.equal(await screen.getByRole('button',{name:'Show my QR'}).count(),0);
  const friendSearch=screen.getByRole('searchbox',{name:'Search friends'});
  if(searchOnly)await assertSearchField(friendSearch);
  await friendSearch.fill('friend 17');
  assert.equal(await screen.getByRole('button',{name:'Fixture friend 17',exact:true}).count(),1);
  assert.equal(await screen.getByRole('button',{name:'Fixture friend 16',exact:true}).count(),0);
  assert.equal(await screen.getByRole('button',{name:/Accept Fixture incoming friend/}).count(),0);
  assert.equal(calls.filter(x=>x.action==='friends.ownCode').length,1,'warm the private invite before opening Add a friend');
  const addFriend=screen.getByRole('button',{name:'Add a friend',exact:true});
  await addFriend.click();
  await screen.getByRole('heading',{name:'Add a friend'}).waitFor();
  assert.equal(await screen.getByRole('button',{name:'Find',exact:true}).count(),0);
  const friendLookup=screen.getByRole('textbox',{name:'Friend code, link, or @username'});
  if(searchOnly)await assertSearchField(friendLookup,true);
  // Exercise the actual input path without submitting a request to the user.
  const lookupCalls=()=>calls.filter(x=>x.action==='friends.find');
  const beforeLookup=lookupCalls().length;
  await friendLookup.fill('@ab');
  await page.waitForTimeout(750);
  assert.equal(lookupCalls().length,beforeLookup,'incomplete username never queried');
  await friendLookup.fill('AB12CD34EF56');
  await page.waitForTimeout(750);
  assert.equal(lookupCalls().length,beforeLookup,'friend codes require explicit submit');
  await friendLookup.fill('@stale_fixture');
  await expectLookup('@stale_fixture');
  await friendLookup.fill('@invite_fixture');
  await screen.getByText('Invite fixture',{exact:true}).waitFor();
  await page.waitForTimeout(1300);
  assert.equal(await screen.getByText('Stale fixture',{exact:true}).count(),0,'late result cannot replace current match');
  await screen.getByRole('button',{name:'Find',exact:true}).click();
  assert.equal(lookupCalls().filter(x=>x.q==='@invite_fixture').length,1,'explicit submit does not duplicate live lookup');
  await screen.getByRole('button',{name:'Send request',exact:true}).waitFor();
  assert.equal(await screen.getByRole('button',{name:'Send request',exact:true})
    .evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(62, 106, 225)');
  assert(await screen.locator('.social-connect-lookup').evaluate(e=>
    e.compareDocumentPosition(e.parentElement.querySelector('.social-connect-scan')) & Node.DOCUMENT_POSITION_FOLLOWING),
    'search precedes secondary camera action in visual and keyboard order');

  assert.equal(calls.filter(x=>x.action==='friends.change').length,0);
  await friendLookup.fill('');
  await screen.getByText('Invite fixture',{exact:true}).waitFor({state:'hidden'});
  async function expectLookup(q){
    const expiry=Date.now()+5000;
    while(!lookupCalls().some(x=>x.q===q)&&Date.now()<expiry)await page.waitForTimeout(25);
    assert(lookupCalls().some(x=>x.q===q),'expected a live lookup for '+q);
  }
  if(searchOnly){
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    await screen.getByRole('button',{name:/^Requests/}).tap();
    const received=screen.getByRole('tab',{name:'Received'});
    const sent=screen.getByRole('tab',{name:'Sent'});
    await received.waitFor();
    const requestTrack=screen.locator('.social-request-tabs');
    assert.equal(await requestTrack.evaluate(e=>getComputedStyle(e,'::before').backgroundColor),'rgb(62, 106, 225)');
    const accept=screen.getByRole('button',{name:'Accept Fixture incoming friend',exact:true});
    assert.equal(await accept.evaluate(e=>getComputedStyle(e,'::before').backgroundColor),'rgb(62, 106, 225)');
    const hit=await accept.boundingBox();
    assert(hit.width>=44&&hit.height>=44);
    await sent.tap();await received.tap();await sent.tap();
    await screen.getByRole('button',{name:'Cancel request Fixture sent friend',exact:true}).waitFor();
    assert.equal(await accept.count(),0);
    assert.equal(await sent.getAttribute('aria-selected'),'true');
    await page.waitForFunction(()=>new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.social-request-tabs'),'::before').transform).m41>0);
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await requestTrack.evaluate(e=>getComputedStyle(e,'::before').transitionDuration),'0s');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await screen.getByRole('button',{name:'Friend Request Settings',exact:true}).tap();
    const requestToggle=screen.locator('.social-friend-request-preference input');
    await requestToggle.waitFor();
    await page.waitForFunction(()=>document.querySelector('.social-friend-request-preference input')?.checked);
    assert.equal(await requestToggle.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(62, 106, 225)');
    await screen.getByRole('button',{name:'Back to Friend Requests',exact:true}).tap();
    await sent.waitFor();
    assert.equal(await sent.getAttribute('aria-selected'),'true');
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    await tabs.getByRole('button',{name:'Messages'}).tap();
    await page.waitForFunction(()=>new DOMMatrixReadOnly(getComputedStyle(document.querySelector('#staging-friends nav'),'::before').transform).m41>0);
    const unreadMark=screen.locator('.social-inbox-unread-dot').first();
    await unreadMark.waitFor();
    assert.equal(await unreadMark.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(62, 106, 225)');
    const filter=screen.getByRole('searchbox',{name:'Search conversations'});
    await assertSearchField(filter);
    await filter.fill('friend 24');
    await filter.tap();
    await page.keyboard.press('Enter');
    assert.equal(await filter.inputValue(),'friend 24');
    assert(await filter.evaluate(field=>field!==document.activeElement));
    assert.equal(await screen.locator('[data-social-peer]').count(),1);
    assert.equal(calls.filter(x=>x.action==='friends.change'||x.action==='messages.send').length,0);
    assert.equal(await stored(),deck);
    console.log(webkitSearch?'WebKit':'Chromium',"synthetic Friends, Find People and Messages input focus, exact lookup and filtered results: PASS");
    return;
  }

  assert.equal(await screen.getByRole('button',{name:'Show my QR'}).count(),0);
  assert.equal(await tabs.isVisible(),false);
  await page.waitForFunction(expected=>{
    const img=document.querySelector('.social-connect-qr-avatar img');
    return img?.complete && img.naturalWidth>0 && img.currentSrc.startsWith(expected) &&
      window.fixtureQrDecodeWhileClosed===true && !document.querySelector('dialog.social-connect-qr');
  },qrGifFixture&&!motionTest?'data:image/gif;':'data:image/png;');
  allowShareCode();
  const showQr=screen.getByRole('button',{name:'Show my QR'});
  const qr=screen.locator('dialog.social-connect-qr');
  await showQr.waitFor();
  await page.waitForFunction(()=>{
    const qr=document.querySelector('dialog.social-connect-qr');
    const avatar=qr?.querySelector('.social-connect-qr-avatar img');
    return !qr?.open && avatar?.complete && avatar.naturalWidth>0 && window.fixtureQrDecodeWhileClosed===true;
  });
  if(qrMotionTest){
    assert.equal(await showQr.isDisabled(),true,'the opening control waits for a decoded QR');
    assert.equal(await qr.evaluate(q=>q.open),false);
    releaseQr();
  }
  await page.waitForFunction(()=>document.querySelector('.social-connect-qr-frame img')?.naturalWidth>0);
  await showQr.click();
  await qr.getByRole('img',{name:'Your Evercraft friend invite QR code'}).waitFor();
  const frameBefore=await qr.evaluate(q=>q.querySelector('.social-connect-qr-frame').offsetHeight);
  assert.equal(frameBefore,200);
  await qr.getByRole('heading',{name:'@seto_jon_kaiba',exact:true}).waitFor();
  assert.equal(await qr.getByRole('heading',{name:'Fixture owner',exact:true}).count(),0);
  assert.equal(await qr.locator('.social-connect-qr-avatar img').isVisible(),true);
  assert.equal(await qr.getByRole('button',{name:'Close QR',exact:true}).evaluate(e=>document.activeElement===e),true);
  await page.keyboard.press('Escape');
  await qr.waitFor({state:'hidden'});
  await screen.getByRole('heading',{name:'Add a friend',exact:true}).waitFor();
  await page.waitForFunction(()=>document.activeElement?.textContent==='Show my QR');
  if(qrMotionTest){
    const show=screen.getByRole('button',{name:'Show my QR'});
    const close=qr.getByRole('button',{name:'Close QR'});
    const dims=await qr.evaluate(async q=>{
      const toggle=document.querySelector('[aria-controls="social-connect-own-qr"]');
      const close=q.querySelector('button');
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const card=q.querySelector('.social-connect-qr-card');
      const shade=q.querySelector('.social-connect-qr-shade');
      toggle.click();
      await frame(); await frame();
      const starting=card.getBoundingClientRect().top;
      const shadeStarting=+getComputedStyle(shade).opacity;
      await new Promise(resolve=>setTimeout(resolve,65));
      const opening=card.getBoundingClientRect().top;
      const shadeOpening=+getComputedStyle(shade).opacity;
      close.click();
      await frame();
      const reversal=card.getBoundingClientRect().top;
      toggle.click();
      await new Promise(resolve=>setTimeout(resolve,260));
      return {starting,opening,reversal,shadeStarting,shadeOpening,open:q.open,motion:q.dataset.motion,focused:document.activeElement===close};
    });
    assert(dims.starting>dims.opening+5,JSON.stringify(dims));
    assert(dims.shadeOpening>dims.shadeStarting&&dims.shadeOpening<1,JSON.stringify(dims));
    assert(Math.abs(dims.reversal-dims.opening)<55,JSON.stringify(dims));
    assert(dims.open&&dims.motion==='open'&&dims.focused,JSON.stringify(dims));
    console.log(device+': preloaded QR geometry (px) '+frameBefore+'; rapid-reopen motion '+JSON.stringify(dims));
    const begin=Date.now();
    await page.mouse.click(Math.floor(size.width/2),20);
    await qr.waitFor({state:'hidden'});
    assert(Date.now()-begin>=160);
    console.log(device+': backdrop click to dismissal (ms) '+(Date.now()-begin));
    await page.waitForFunction(()=>document.activeElement?.textContent==='Show my QR');
    await show.click();
    await page.waitForTimeout(240);
    await close.click();
    await qr.waitFor({state:'hidden'});
    await page.emulateMedia({reducedMotion:'reduce'});
    await show.click();
    assert.equal(await qr.evaluate(q=>getComputedStyle(q.querySelector('section')).transitionDuration),'0s');
    assert.equal(await close.evaluate(e=>{e.click();return !e.closest('dialog').open;}),true);
    await page.emulateMedia({reducedMotion:'no-preference'});
  }
  const copyCode=screen.getByRole('button',{name:'Copy code',exact:true});
  const copyLink=screen.getByRole('button',{name:'Copy link',exact:true});
  const anchorBefore=await copyCode.boundingBox();
  if(folder)await page.screenshot({path:path.join(folder,'social-add.png')});
  await copyCode.click();
  assert.equal(await page.evaluate(()=>window.fixtureFriendClipboard),'AB12CD34EF56');
  if(qrMotionTest){
    const pill=screen.locator('.social-connect-copy-pill');
    await pill.locator('xpath=self::*[contains(@class,"is-visible")]').waitFor();
    assert.equal(await pill.textContent(),'Friend code copied');
    assert.deepEqual(await copyCode.boundingBox(),anchorBefore);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.social-connect-copy-pill')).opacity==='1');
    const box=await pill.boundingBox();
    const viewport=await pill.evaluate(e=>({innerHeight,visualHeight:visualViewport.height,dialogBottom:e.closest('dialog').getBoundingClientRect().bottom,scrollY,offsetTop:visualViewport.offsetTop}));
    const visibleBottom=Math.min(viewport.dialogBottom,viewport.visualHeight+viewport.offsetTop);
    assert(Math.abs(box.x+box.width/2-size.width/2)<2&&visibleBottom-box.y-box.height>=15&&visibleBottom-box.y-box.height<=55,JSON.stringify({box,viewport,size}));
    assert.equal(await pill.evaluate(e=>getComputedStyle(e).pointerEvents),'none');
    console.log(device+': bottom confirmation gap (px) '+(visibleBottom-box.y-box.height));
  }
  await copyLink.click();
  assert.match(await page.evaluate(()=>window.fixtureFriendClipboard),/AB12CD34EF56/);
  if(qrMotionTest){
    const pill=screen.locator('.social-connect-copy-pill');
    assert.equal(await pill.textContent(),'Friend invite link copied');
    assert.deepEqual(await copyCode.boundingBox(),anchorBefore);
    await page.waitForFunction(()=>!document.querySelector('.social-connect-copy-pill').classList.contains('is-visible'),{},{timeout:2500});
    await page.evaluate(()=>{window.fixtureClipboardDenied=true;});
    await copyCode.click();
    const manual=screen.getByRole('textbox',{name:'Friend code',exact:true});
    assert.equal(await manual.evaluate(e=>e.value==='AB12CD34EF56'&&e.selectionEnd===e.value.length),true);
    assert.equal(await pill.textContent(),'');
    assert.equal(await screen.getByText('Copy the selected friend code.',{exact:true}).count(),1);
    await page.evaluate(()=>{window.fixtureClipboardDenied=false;});
    await copyCode.click();
    assert.equal(await manual.count(),0);
  }
  await screen.getByRole('button',{name:'Scan friend QR'}).click();
  await screen.getByText(/Camera unavailable or permission denied/).waitFor();
  await page.goBack();
  await screen.getByRole('heading',{name:/Your friends/}).waitFor();
  assert.equal(await friendSearch.inputValue(),'friend 17');
  await page.waitForFunction(()=>document.activeElement?.textContent==='Add a friend');
  const requests=screen.getByRole('button',{name:/^Requests/});
  await requests.click();
  await screen.getByRole('heading',{name:'Friend Requests',exact:true}).waitFor();
  await screen.getByRole('button',{name:'Accept Fixture incoming friend',exact:true}).waitFor();
  if(folder)await page.screenshot({path:path.join(folder,'social-requests.png')});
  async function checkRequestDensity(action,face) {
    const control=screen.locator('.social-request-icon[data-request-action='+action+']:visible').first();
    const dims=await control.evaluate(button=>{
      const row=button.closest('.social-request-row'), r=row.getBoundingClientRect(), hit=button.getBoundingClientRect();
      const face=getComputedStyle(button,'::before'), panel=row.closest('[role=tabpanel]');
      const avatar=row.querySelector('.social-avatar-small').getBoundingClientRect();
      return {row:r.height, hit:[hit.width,hit.height], face:hit.width-parseFloat(face.left)-parseFloat(face.right),
        color:face.backgroundColor,radius:parseFloat(face.borderRadius),avatar:avatar.width,
        listColor:getComputedStyle(row.parentElement).backgroundColor,clip:panel.scrollWidth>panel.clientWidth+1};
    });
    assert.equal(dims.row,50);
    assert.deepEqual(dims.hit,[44,44]);
    assert.equal(dims.face,30);
    assert.equal(dims.color,face);
    assert.equal(dims.radius,7);
    assert.equal(dims.avatar,29);
    assert.equal(dims.listColor,'rgb(42, 42, 42)');
    assert.equal(dims.clip,false);
  }
  await checkRequestDensity('accept','rgb(62, 106, 225)');
  await checkRequestDensity('decline','rgb(65, 65, 67)');

  assert.equal(await screen.getByRole('heading',{name:/Your friends/}).count(),0);
  const receivedTab=screen.getByRole('tab',{name:'Received',exact:true});
  const sentTab=screen.getByRole('tab',{name:'Sent',exact:true});
  assert.equal(await receivedTab.getAttribute('aria-selected'),'true');
  assert.equal(await sentTab.getAttribute('aria-selected'),'false');
  assert.equal(await sentTab.getByText('1',{exact:true}).count(),1);
  await sentTab.click();
  await screen.getByRole('button',{name:'Fixture sent friend',exact:true}).waitFor();
  assert.equal(await screen.getByRole('button',{name:'Accept Fixture incoming friend',exact:true}).count(),0);
  await checkRequestDensity('cancel','rgb(65, 65, 67)');
  await screen.getByRole('button',{name:'Cancel request Fixture sent friend',exact:true}).click();
  await screen.getByText('No pending sent requests.',{exact:true}).waitFor();
  assert.equal(await sentTab.getAttribute('aria-selected'),'true');
  assert.equal(await sentTab.getByText('0',{exact:true}).count(),1);
  await sentTab.press('ArrowLeft');
  await screen.getByRole('button',{name:'Accept Fixture incoming friend',exact:true}).waitFor();
  assert.equal(await receivedTab.getAttribute('aria-selected'),'true');
  await sentTab.click();
  await screen.getByRole('button',{name:'Friend Request Settings',exact:true}).click();
  await screen.getByRole('heading',{name:'Friend Request Settings',exact:true}).waitFor();
  const setting=screen.getByRole('switch',{name:'Allow friend requests',exact:true});
  await setting.waitFor();
  await page.waitForFunction(()=>document.querySelector('.social-friend-request-preference input')?.checked===true);
  if(folder)await page.screenshot({path:path.join(folder,'social-preferences.png')});
  await setting.click();
  await page.waitForFunction(()=>document.querySelector('.social-friend-request-preference input')?.checked===false);
  assert.equal(who.accepts_requests,false);
  await screen.getByRole('button',{name:'Back to Friend Requests',exact:true}).click();
  await sentTab.waitFor();
  assert.equal(await sentTab.getAttribute('aria-selected'),'true');
  await screen.getByRole('button',{name:'Friend Request Settings',exact:true}).click();
  await setting.waitFor();
  await page.waitForFunction(()=>{const c=document.querySelector('.social-friend-request-preference input');return c&&!c.disabled&&!c.checked;});
  await setting.click();
  await page.waitForFunction(()=>document.querySelector('.social-friend-request-preference input')?.checked===true);
  assert.equal(who.accepts_requests,true);
  await screen.getByRole('button',{name:'Back to Friend Requests',exact:true}).click();
  await sentTab.waitFor();
  await page.keyboard.press('Escape');
  await screen.getByRole('heading',{name:/Your friends/}).waitFor();
  await page.waitForFunction(()=>document.activeElement?.textContent?.startsWith('Requests'));
  await friendSearch.fill('');
  if(folder)await page.screenshot({path:path.join(folder,'social-friends.png')});
  await tabs.getByRole('button',{name:'Messages'}).click();
  await screen.getByText('Fixture friend 24',{exact:true}).waitFor();
  await screen.getByRole('heading',{name:'Messages',exact:true}).waitFor();
  if(folder)await page.screenshot({path:path.join(folder,'social-inbox.png')});
  const unreadRow=screen.getByRole('button',{name:/Fixture friend 2 .*2 unread/});
  assert.equal(await unreadRow.locator('.social-inbox-unread-dot').isVisible(),true);
  assert.equal(await unreadRow.locator('time').getAttribute('datetime'),sentAt);
  const unreadFilter=screen.getByRole('button',{name:/^Unread · 1$/});
  await unreadFilter.click();
  assert.equal(await unreadFilter.getAttribute('aria-pressed'),'true');
  assert.equal(await screen.locator('[data-social-peer]').count(),1);
  inboxUnread=0;inboxRevision++;
  await screen.getByText('No unread conversations.',{exact:true}).waitFor();
  inboxUnread=3;inboxRevision++;
  await screen.getByRole('button',{name:/Fixture friend 2 .*3 unread/}).waitFor();
  await unreadFilter.click();
  assert.equal(await unreadFilter.getAttribute('aria-pressed'),'false');

  const search=screen.getByRole('searchbox',{name:'Search conversations'});
  await search.fill('friend 24');
  assert.equal(await screen.locator('[data-social-peer]').count(),1);
  await search.fill('no such conversation');
  await screen.getByText('No matching conversations.').waitFor();
  assert.equal(await screen.getByRole('button',{name:'Start a conversation'}).count(),0);
  await search.fill('');
  const newMessage=screen.getByRole('button',{name:'New message',exact:true});
  const composeSize=await newMessage.boundingBox();
  assert(composeSize.width>=44&&composeSize.height>=44);
  await newMessage.click();
  await screen.getByRole('heading',{name:'New message',exact:true}).waitFor();
  assert.equal(await tabs.isVisible(),false);
  await screen.getByRole('searchbox',{name:'Find a friend'}).fill('friend 19');
  await screen.getByRole('button',{name:'Fixture friend 19',exact:true}).waitFor();
  assert.equal(await screen.getByRole('button',{name:'Fixture friend 18',exact:true}).count(),0);
  await screen.getByRole('button',{name:'Back to Messages'}).click();
  await newMessage.waitFor();
  await page.waitForFunction(()=>document.activeElement?.textContent==='New message');
  const target=screen.getByRole('button',{name:/Fixture friend 24/});
  await target.scrollIntoViewIfNeeded();
  const y=await box.evaluate(e=>e.scrollTop);
  const rowOffset=await target.evaluate(e=>e.getBoundingClientRect().top-e.closest('.social-scrollbox').getBoundingClientRect().top);
  assert(y>100);
  await target.click();
  await screen.getByRole('region',{name:'Message history'}).waitFor();
  assert.equal(await tabs.isVisible(),false);
  assert((await screen.locator('.social-thread li[data-grouped=true]').count())>0);
  await screen.locator('.social-day').waitFor();
  const send=screen.getByRole('textbox',{name:'Message',exact:true});
  await screen.getByRole('heading',{name:'Fixture friend 24',exact:true}).waitFor();
  const background=screen.getByLabel('Chat background',{exact:true});
  await background.click();
  await screen.getByText('Only you can see this photo, on this device.',{exact:true}).waitFor();
  await screen.locator('.social-wallpaper-menu > input[type=file]').setInputFiles({name:'test-wallpaper.png',mimeType:'image/png',
    buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=','base64')});
  await page.waitForFunction(()=>!!document.querySelector('.social-scrollbox')?.style.getPropertyValue('--dm-wallpaper'));
  assert.equal(writes.length,0);

  await box.evaluate(el=>el.scrollTop=120);
  await page.waitForTimeout(260);
  assert.equal(await box.evaluate(el=>el.scrollTop),120);
  await send.fill('Unsent draft for Fixture friend 24');
  assert.equal(await send.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
  assert.equal(await send.evaluate(el=>el.matches(':focus-visible')),true);
  assert.equal(await send.evaluate(el=>getComputedStyle(el.closest('.social-composer')).borderTopWidth),'0px');
  await send.press('x');
  assert.equal(await send.evaluate(el=>getComputedStyle(el.closest('.social-composer')).outlineStyle),'none');
  await send.press('Backspace');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await send.evaluate(el=>getComputedStyle(el.closest('.social-composer')).outlineStyle),'solid');
  await page.goBack();
  await target.waitFor();
  await target.click();
  await send.waitFor();
  assert.equal(await send.inputValue(),'Unsent draft for Fixture friend 24');
  await page.waitForTimeout(260);
  assert(Math.abs(await box.evaluate(el=>el.scrollTop)-120)<2,'return to the same DM reading position');
  await page.waitForFunction(()=>!!document.querySelector('.social-scrollbox')?.style.getPropertyValue('--dm-wallpaper'));
  await background.click();
  await screen.getByRole('button',{name:'Remove background',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('.social-scrollbox')?.style.getPropertyValue('--dm-wallpaper'));
  assert.equal(writes.length,0);

  await screen.locator('.chat-title').click();
  const conversationDetails=screen.locator('.chat-sheet[open]');
  await conversationDetails.getByRole('heading',{name:'Conversation details',exact:true}).waitFor();
  await conversationDetails.getByRole('button',{name:'More actions',exact:true}).click();
  await conversationDetails.getByRole('heading',{name:'Actions',exact:true}).waitFor();
  await screen.locator('.chat-settings .social-self-avatar img').waitFor();
  if(motionTest)await page.waitForFunction(()=>{
   const img=document.querySelector('.chat-settings .social-self-avatar img');
   return img?.src.startsWith('data:image/gif;')&&img.currentSrc.startsWith('data:image/png;');
  });

  await conversationDetails.getByRole('button',{name:'Back to details',exact:true}).click();
  await conversationDetails.getByRole('heading',{name:'Conversation details',exact:true}).waitFor();
  await conversationDetails.getByRole('button',{name:'Done',exact:true}).click();
  await conversationDetails.waitFor({state:'hidden'});
  const sendIcon=screen.getByRole('button',{name:'Send',exact:true});
  const originalDraft=await send.inputValue();
  assert.equal((await sendIcon.textContent()).trim(),'');
  assert.equal(await sendIcon.locator('svg').count(),1);
  const iconSize=await sendIcon.boundingBox();
  assert(iconSize.width>=44&&iconSize.height>=44);
  assert.equal(await send.evaluate(el=>getComputedStyle(el).fontSize),'16px');
  await send.fill('   ');
  assert(await sendIcon.isDisabled());
  const multiline='First line\nSecond line\nThird line';
  await send.fill(multiline);
  await send.evaluate(el=>el.setSelectionRange(5,12));
  await page.waitForFunction(()=>document.querySelector('.social-composer textarea').getBoundingClientRect().height>44);
  assert.equal(await send.inputValue(),multiline);
  assert.deepEqual(await send.evaluate(el=>[el.selectionStart,el.selectionEnd]),[5,12]);
  assert(await sendIcon.isEnabled());
  await send.fill(originalDraft);
  await send.focus();
  await page.setViewportSize({width:size.width,height:Math.round(size.height*.62)});
  await page.waitForFunction(()=>{
    const dialog=document.querySelector('#staging-friends');
    const composer=dialog.querySelector('.social-composer');
    return composer.getBoundingClientRect().bottom <= dialog.getBoundingClientRect().bottom+2;
  });
  await page.setViewportSize(size);
  await page.evaluate(()=>{window.sendEntries=0;document.addEventListener('animationstart',event=>{
    if(event.animationName==='ec-deliver'&&event.target.closest('[data-sender=self]'))window.sendEntries++;
  });});
  await send.fill('Fixture outgoing message');
  await screen.getByRole('button',{name:'Send',exact:true}).click();
  await screen.getByText('Fixture outgoing message',{exact:true}).waitFor();
  const pendingLine=await screen.getByText('Fixture outgoing message',{exact:true}).evaluateHandle(el=>el.closest('.social-message-line'));
  if(!motionTest)await page.waitForFunction(()=>window.sendEntries===1);
  releaseSend();
  await screen.locator('[data-message-id="'+id(901)+'"]').waitFor();
  assert(await pendingLine.evaluate(el=>el.isConnected&&el.closest('li').dataset.messageId),'send confirmation keeps the original animated line');
  assert.equal(await page.evaluate(()=>window.sendEntries),motionTest?0:1);

  await page.waitForFunction(()=>document.querySelectorAll('.social-thread li').length===26);
  assert.equal(writes.length,1);
  // A new reply arrives without a manual refresh; a draft stays intact.
  await send.fill('I am still typing this');
  const committed=screen.locator('[data-message-id="'+id(901)+'"]').getByText('Fixture outgoing message',{exact:true});
  await committed.waitFor();
  const originalBubble=await committed.elementHandle();
  assert.equal(await screen.locator('.social-header-avatar').textContent(),'FF');
  assert((await screen.locator('.social-header-inner').boundingBox()).height<=57);
  assert.equal(await screen.locator('.social-thread li[data-sender=self] .social-self-bubble img').count(),0);
  assert.equal(await screen.locator('.chat-settings .chat-owner img').count(),1);
  assert(await screen.locator('.social-thread li[data-sender=self] .social-message-bubble').last().evaluate(bubble=>{
   const edge=bubble.closest('.social-thread').getBoundingClientRect().right;
   return edge-bubble.getBoundingClientRect().right<4;
  }),'own bubble aligns to the right edge on mobile');
  await page.evaluate(()=>{window.entryAnimations=0;document.addEventListener('animationstart',e=>{if(e.animationName==='ec-deliver')window.entryAnimations++});});
  arriving.push({id:id(931),sender:peers[23].id,body:'Reply while at the bottom',sent_at:new Date(time+120000).toISOString()});inboxRevision++;
  await screen.getByText('Reply while at the bottom',{exact:true}).waitFor({timeout:12000});
  assert(await originalBubble.evaluate(el=>el.isConnected),'existing message bubble must stay mounted');
  if(!motionTest) await page.waitForFunction(()=>window.entryAnimations>0);
  else assert.equal(await page.evaluate(()=>window.entryAnimations),0);

  await page.waitForFunction(()=>{const sc=document.querySelector('#staging-friends .social-scrollbox');return sc.scrollHeight-sc.scrollTop-sc.clientHeight<=36;});
  assert.equal(await send.inputValue(),'I am still typing this');
  await send.focus();
  const dock=screen.locator('.chat-dock');
  const bottom=await dock.boundingBox();
  // A touch release can keep coasting beyond a fixed delay on a slow runner.
  // Finish the kinetic scroll before testing the separate stationary reader.
  await box.evaluate(el=>{
    window.historyDragFinished=false;
    el.addEventListener('scrollend',()=>{window.historyDragFinished=true;},{once:true});
  });
  const drag=await ctx.newCDPSession(page);
  await drag.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:150,y:210}]});
  for(let y=232;y<330;y+=22)await drag.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:150,y}]});
  await drag.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await drag.detach();
  await page.waitForFunction(()=>document.activeElement.tagName!=='TEXTAREA');
  await page.waitForFunction(()=>window.historyDragFinished,null,{timeout:5000});
  // scrollend can belong to a preceding focus/programmatic scroll, while a
  // touch fling still has native compositor momentum. Require sustained
  // stationary frames before setting the separate reading-test position.
  await box.evaluate(async el=>{
    let stable=0,previous=el.scrollTop;
    const deadline=performance.now()+5000;
    while(stable<12&&performance.now()<deadline){
      await new Promise(requestAnimationFrame);
      const next=el.scrollTop;
      stable=Math.abs(next-previous)<=0.25?stable+1:0;previous=next;
    }
    if(stable<12)throw Error('Native touch scroll did not settle');
  });
  assert.equal((await dock.boundingBox()).y,bottom.y);
  assert.equal(await screen.locator('.chat-actions[open]').count(),0);
  await box.evaluate(e=>{
    const trace=[],native=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');
    const state=()=>({top:native.get.call(e),height:e.clientHeight,extent:e.scrollHeight,active:document.activeElement?.tagName,now:Math.round(performance.now())});
    Object.defineProperty(e,'scrollTop',{configurable:true,get(){return native.get.call(e);},set(v){
      const before=state();native.set.call(e,v);
      trace.push({kind:'write',value:v,before,after:state(),stack:new Error().stack.split('\n').slice(2,7).join(' | ')});
    }});
    e.addEventListener('scroll',()=>trace.push({kind:'scroll',state:state()}),{passive:true});
    window.fixtureReadingTrace=trace;
  });
  const reading=await box.evaluate(e=>{e.scrollTop=Math.round((e.scrollHeight-e.clientHeight)*.26);return e.scrollTop});
  assert(await box.evaluate(e=>e.scrollHeight-e.clientHeight-e.scrollTop)>50);
  await box.evaluate(async (e,expected)=>{
    for(let i=0;i<8;i++){
      await new Promise(requestAnimationFrame);
      if(Math.abs(e.scrollTop-expected)>1)throw Error('Reading position was not stationary before incoming update');
    }
  },reading);
  arriving.push({id:id(932),sender:peers[23].id,body:'Reply while reading history',sent_at:new Date(time+180000).toISOString()});inboxRevision++;
  const jump=screen.getByRole('button',{name:'1 new message ↓'});
  await jump.waitFor({timeout:12000});
  const afterArrival=await box.evaluate(e=>e.scrollTop);
  if(Math.abs(afterArrival-reading)>3)console.error('Incoming scroll trace',JSON.stringify(await page.evaluate(()=>window.fixtureReadingTrace)));
  await box.evaluate(e=>delete e.scrollTop);
  assert(Math.abs(afterArrival-reading)<=3,'incoming reply moved reading position from '+reading+' to '+afterArrival);
  await jump.click();
  await jump.waitFor({state:'hidden'});
  assert.equal(await send.inputValue(),'I am still typing this');
  await page.waitForFunction(()=>{const sc=document.querySelector('#staging-friends .social-scrollbox');return sc.scrollHeight-sc.scrollTop-sc.clientHeight<=36;});
  assert.equal(writes.length,1);

  if(folder)await page.screenshot({path:path.join(folder,'social-thread.png')});
  await screen.getByRole('button',{name:'Back to Messages'}).click();
  await screen.getByText('Fixture friend 24',{exact:true}).waitFor();
  await page.waitForFunction(({rowOffset,y})=>{
   const box=document.querySelector('#staging-friends .social-scrollbox');
   const target=[...box.querySelectorAll('[data-social-peer]')].find(e=>e.querySelector('strong')?.textContent==='Fixture friend 24');
   return target && !box.querySelector('.account-body[aria-busy]') && Math.abs(box.scrollTop-y)<=2 && Math.abs(target.getBoundingClientRect().top-box.getBoundingClientRect().top-rowOffset)<=2;
  },{y,rowOffset}).catch(async error=>{
    const current=await target.evaluate(e=>{
      const box=e.closest('.social-scrollbox');
      return {scroll:box.scrollTop,offset:e.getBoundingClientRect().top-box.getBoundingClientRect().top,
        busy:!!box.querySelector('.account-body[aria-busy]'),height:box.clientHeight};
    });
    console.error('Inbox restoration',{y,rowOffset,current});
    throw error;
  });
  assert.equal(await target.evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(await tabs.getByRole('button').allTextContents(),['Friends','Messages']);
  await exit.click();
  await page.waitForURL(url=>url.hash==='#/home');
  await screen.waitFor({state:'hidden'});
  const drawerSocial=page.locator('.drawer').getByRole('link',{name:'Social',exact:true});
  await drawerSocial.waitFor();
  await drawerSocial.evaluate(link=>{if(document.activeElement!==link)throw Error('Social trigger did not regain focus')});
  assert.equal(await stored(),deck);
  await navigate();
  await page.goBack();
  await page.waitForURL(url=>url.hash==='#/home');
  await screen.waitFor({state:'hidden'});
  await drawerSocial.waitFor();
  await page.locator('.drawer button[data-a=closedrawer]').click();

  const bell=page.getByRole('button',{name:/^Notifications/}).first();
  const notificationsSheet=page.getByRole('dialog',{name:'Notifications'});
  await bell.click();
  const ordinary=notificationsSheet.getByRole('button',{name:/Notification center is here/});
  const alert=notificationsSheet.getByRole('button',{name:/Fixture incoming request/});
  await alert.waitFor();
  // Existing protected iPhone/Pixel journey, same synthetic account and broker.
  assert.equal(await notificationsSheet.locator('.notify-hide').count(),0);
  assert.equal(await notificationsSheet.getByRole('button',{name:'Mark all as read'}).count(),0);
  const options=notificationsSheet.getByRole('button',{name:'Notification options'});
  const closeNotifications=notificationsSheet.getByRole('button',{name:'Close notifications'});
  const row=ordinary.locator('..');
  const clear=row.getByRole('button',{name:'Clear notification from this view'});
  await ordinary.focus();
  await page.keyboard.press('Shift+F10');
  assert.equal(await clear.evaluate(el=>document.activeElement===el),true);
  assert.equal(await row.getAttribute('data-note-revealed'),'');
  await page.keyboard.press('Escape');
  assert.equal(await row.getAttribute('data-note-revealed'),null);
  assert.equal(await notificationsSheet.isVisible(),true);
  await ordinary.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width*.7,y=r.top+r.height*.5;
    for(const [type,dx] of [['pointerdown',0],['pointermove',-40],['pointerup',-40]])
      el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:127,isPrimary:true,clientX:x+dx,clientY:y}));
  });
  assert.equal(await row.getAttribute('data-note-revealed'),'');
  await row.evaluate(el=>Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished)));
  const aligned=await notificationsSheet.locator('.notify-row').evaluateAll(rows=>rows.map(el=>{
    const row=el.getBoundingClientRect(),title=el.querySelector('b').getBoundingClientRect(),date=el.querySelector('time').getBoundingClientRect();
    const offset=Number.parseFloat(el.style.getPropertyValue("--notify-offset"))||0;
    return {right:row.right-date.right-offset,top:date.top-title.top};
  }));
  assert(aligned.every(g=>Math.abs(g.right)<2&&Math.abs(g.top-2)<3),JSON.stringify(aligned));
  // The held row tracks beyond the old 85px cap, reverses continuously, and
  // does not move the row slot or adjacent notification while held.
  const motion=await ordinary.evaluate(el=>{
    const row=el.parentElement,r=row.getBoundingClientRect(),x=r.left+r.width*.7,y=r.top+r.height*.5;
    const event=(type,dx)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:128,isPrimary:true,clientX:x+dx,clientY:y}));
    event('pointerdown',0);event('pointermove',-110);
    const first=Number.parseFloat(row.style.getPropertyValue('--notify-offset'));
    const primary=new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
    const rail=row.querySelector('.notify-clear').getBoundingClientRect();
    event('pointermove',44);
    const reverse=Number.parseFloat(row.style.getPropertyValue('--notify-offset'));
    const slot=row.getBoundingClientRect();
    event('pointerup',44);
    return {first,reverse,primary,railGap:rail.left-(r.right-first),slotDelta:slot.top-r.top};
  });
  assert(motion.first>150&&motion.reverse<60&&Math.abs(motion.primary+motion.first)<1&&motion.slotDelta===0&&Math.abs(motion.railGap)<1,JSON.stringify(motion));
  // Reopen via the already-accessible contextual action, then clear.
  await ordinary.focus();await page.keyboard.press('Shift+F10');
  await clear.evaluate(button=>button.addEventListener('click',()=>{
    const row=button.parentElement;
    const collapse=row.getAnimations().map(a=>a.effect?.getKeyframes()).find(frames=>frames?.some(f=>f.height==='0px'));
    window.__notifyCollapse=collapse?.map(f=>f.height);
  },{once:true}));
  await clear.tap();
  assert(await page.evaluate(()=>parseFloat(window.__notifyCollapse?.[0])>=44&&window.__notifyCollapse?.at(-1)==='0px'),'actual row slot must collapse, not snap away');
  await ordinary.waitFor({state:'hidden'});
  assert.equal(calls.filter(x=>x.action==='inbox.mark').length,0);
  assert.equal(await alert.isVisible(),true);
  await options.tap();
  await notificationsSheet.getByRole('button',{name:'Clear all from this view'}).tap();
  await notificationsSheet.getByText('No notifications yet.').waitFor();
  assert.equal(calls.filter(x=>x.action==='inbox.mark').length,0);
  assert.equal(await stored(),deck);
  await closeNotifications.tap();
  await notificationsSheet.waitFor({state:'hidden'});
  await bell.tap();
  await alert.waitFor();
  await ordinary.waitFor();
  await ordinary.click();
  await page.waitForFunction(()=>JSON.parse(localStorage.ec5).feed.inboxRead['news:inbox']===true);
  assert.equal(calls.filter(x=>x.action==='inbox.mark').length,0);
  if(folder)await page.screenshot({path:path.join(folder,'notifications.png')});
  await alert.click();
  await page.waitForURL(url=>url.hash==='#/account-friends');
  await screen.getByRole('heading',{name:/Incoming requests/}).waitFor();
  await page.waitForFunction(()=>document.activeElement?.textContent==='Fixture incoming friend');
  await screen.getByRole('button',{name:'Accept Fixture incoming friend',exact:true}).waitFor();
  assert.deepEqual(calls.filter(x=>x.action==='friends.change').map(x=>x.verb),['cancel']);
  await screen.getByRole('button',{name:'Decline Fixture incoming friend',exact:true}).click();
  await screen.getByText('No incoming requests.',{exact:true}).waitFor();
  await screen.getByRole('button',{name:'Back to Friends'}).click();
  await exit.click();
  await page.waitForURL(url=>url.hash==='#/home');
  await notificationAlias();
  async function notificationAlias(){
   await page.goto(home+'#/account-inbox');
   await page.waitForURL(url=>url.hash==='#/home');
   await notificationsSheet.getByRole('button',{name:/Fixture stale message/}).waitFor();
   const threadCallsBefore=calls.filter(x=>x.action==='messages.thread').length;
   await notificationsSheet.getByRole('button',{name:/Fixture stale message/}).click();
   await notificationsSheet.getByText('This conversation is no longer available.').waitFor();
   assert.equal(calls.filter(x=>x.action==='messages.thread').length,threadCallsBefore);
   await notificationsSheet.getByRole('button',{name:/Fixture friend 1|Fixture eligible message/}).click();
   await screen.getByRole('region',{name:'Message history'}).waitFor();
   await page.waitForURL(url=>url.hash==='#/account-messages');
   assert(calls.some(x=>x.action==='messages.thread' && x.peer===peers[0].id));
   await screen.getByRole('button',{name:'Back to Messages'}).click();
   await exit.click();
   await page.waitForURL(url=>url.hash==='#/home');
  }
  assert.equal(await stored(),deck);
  await page.locator('a.avbtn').first().click();
  await page.waitForURL(url=>url.hash==='#/profile');
  await page.locator('.profile-banner').waitFor();
  assert.equal(await page.getByText('Manage player details',{exact:true}).count(),0);
  assert.equal(await page.getByRole('link',{name:'Account & Privacy'}).count(),0);
  await page.getByRole('link',{name:'Edit Profile'}).click();
  await page.waitForURL(url=>url.hash==='#/profile/edit');
  const username=page.getByRole('textbox',{name:'Username'});
  await username.waitFor();
  if(folder)await page.screenshot({path:path.join(folder,'social-edit.png')});
  const fields=await page.evaluate(()=>{
   const field=document.querySelector('[data-evercraft-profile-username] input');
   const display=document.querySelector('#pfname').getBoundingClientRect();
   const handle=field.getBoundingClientRect();
   const help=document.querySelector('#profile-username-help').getBoundingClientRect();
   const bio=document.querySelector('#pfbio').getBoundingClientRect();
   const checkbox=document.querySelector('.profile-requests input').getBoundingClientRect();
   const row=document.querySelector('.profile-requests').getBoundingClientRect();
   return {order:handle.top>display.bottom&&help.top>=handle.bottom&&bio.top>help.bottom,
     width:Math.abs(display.width-handle.width), alignment:Math.abs((checkbox.top+checkbox.height/2)-(row.top+row.height/2)), target:row.height};
  });
  assert(fields.order&&fields.width<1&&fields.alignment<3&&fields.target>=44,JSON.stringify(fields));
  assert.equal(await page.getByText('Email',{exact:true}).count(),0);
  assert.equal(await page.getByRole('combobox',{name:'Social accent'}).count(),0);
  await page.getByRole('textbox',{name:/^Display name/}).fill('Updated profile');
  await username.fill('UPDATED_Profile');
  assert.equal(await username.inputValue(),'updated_profile');
  await page.getByRole('switch',{name:/Private profile/}).check();
  await page.getByRole('switch',{name:'Allow friend requests'}).check();
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  await page.locator('#profile-save-status[data-tone=success]').getByText('Profile updated').waitFor();
  assert.match(page.url(),/#\/profile\/edit$/);
  await page.getByRole('link',{name:'Profile',exact:true}).click();
  await page.waitForURL(url=>url.hash==='#/profile');
  await page.getByText('Updated profile',{exact:true}).waitFor();
  await page.locator('.profile-handle').getByText('@updated_profile',{exact:true}).waitFor();
  assert(calls.some(packet=>packet.action==='profile.update'&&packet.name==='Updated profile'&&packet.handle==='updated_profile'&&packet.requests===true&&packet.discoverable===false));
  await page.goto(home+'#/decks');
  const library=page.getByRole('heading',{name:'Updated profile’s Library',exact:true});
  await library.waitFor();
  assert.equal(await library.locator('.deck-library-display-name').textContent(),'Updated profile’s');
  const layout=await library.evaluate(el=>{
   const name=el.querySelector('.deck-library-display-name'), label=el.querySelector('.deck-library-label');
   const size=node=>parseFloat(getComputedStyle(node).fontSize);
   return {stacked:label.getBoundingClientRect().top>=name.getBoundingClientRect().bottom,
     title:size(label),possessive:size(name),weight:Number(getComputedStyle(label).fontWeight)};
  });
  // #455 makes Library the primary caption and the account name its eyebrow.
  assert.equal(layout.stacked,true);
  assert(layout.title>=30&&layout.title<=32,JSON.stringify(layout));
  assert(layout.possessive>=15&&layout.possessive<=16,JSON.stringify(layout));
  assert.equal(layout.weight,680);
  await page.goto(home+'#/profile');
  await page.getByRole('link',{name:'Edit Profile'}).click();
  await username.waitFor();
  assert.equal(await username.inputValue(),'updated_profile');
  const profilePrivacy=page.getByRole('switch',{name:/Private profile/});
  const allowRequests=page.getByRole('switch',{name:'Allow friend requests'});
  assert.equal(await profilePrivacy.isChecked(),true);
  await profilePrivacy.click();
  await page.getByRole('dialog',{name:'Make your profile discoverable?'}).getByRole('button',{name:'Continue'}).click();
  await allowRequests.uncheck();
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.equal(await profilePrivacy.isChecked(),false);
  assert.equal(await allowRequests.isChecked(),false);
  ignoreNextProfileWrite=true;
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  await page.locator('#profile-save-status').getByText(/We couldn’t confirm your account settings/).waitFor();
  // Rejected/unconfirmed saves keep the unsaved choice without reporting success.
  assert.equal(await profilePrivacy.isChecked(),false);
  assert.equal(await allowRequests.isChecked(),false);
  assert.equal(who.discoverable,false);
  assert.equal(who.accepts_requests,true);
  assert.equal(await page.getByRole('button',{name:'Save changes',exact:true}).isEnabled(),true);
  assert.equal(await page.getByText('Profile updated',{exact:true}).count(),0);
  assert.match(page.url(),/#\/profile\/edit$/);
  delayProfileReads=true;
  const writeCount=calls.filter(packet=>packet.action==='profile.update').length;
  await page.getByRole('button',{name:'Save changes',exact:true}).click();
  await page.locator('#profile-save-status[data-tone=success]').getByText('Profile updated').waitFor();
  assert.match(page.url(),/#\/profile\/edit$/);
  await profilePrivacy.waitFor();
  assert.equal(await profilePrivacy.isChecked(),false);
  assert.equal(await allowRequests.isChecked(),false);
  assert.equal(who.discoverable,true);
  assert.equal(who.accepts_requests,false);
  assert.equal(staleReads,0);
  assert.equal(calls.filter(packet=>packet.action==='profile.update').length,writeCount+1);
  assert.equal(await screen.isVisible(),false);
  await page.getByRole('button',{name:'Edit banner'}).waitFor();
  await page.getByRole('button',{name:'Edit banner'}).click();
  await page.getByRole('button',{name:'Add from GIPHY'}).waitFor();
  assert.equal(await stored(),deck);
  await page.goto(home+'#/home');
  await page.getByRole('link',{name:'Decks',exact:true}).first().click();
  await page.waitForURL(url=>url.hash==='#/decks');
  assert.equal(await stored(),deck);
  // Exercise the actual hub's released group route, draft restoration and one confirmed send.
  await page.goto(home+'#/home');
  await navigate();
  await tabs.getByRole('button',{name:'Messages'}).click();
  await screen.getByRole('button',{name:'Group chats',exact:true}).click();
  const groupEntry=screen.getByRole('button',{name:groupTitle,exact:true});
  await groupEntry.click();
  await screen.getByText('Group fixture message',{exact:true}).waitFor();
  const groupComposer=screen.getByRole('textbox',{name:'Message',exact:true});
  await groupComposer.fill('Draft survives group navigation');
  await screen.getByRole('button',{name:'All group chats'}).click();
  await groupEntry.click();
  await groupComposer.waitFor();
  assert.equal(await groupComposer.inputValue(),'Draft survives group navigation');
  await screen.getByRole('button',{name:'Send',exact:true}).click();
  await screen.getByText('Draft survives group navigation',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.social-group-log li[data-seq="2"]')?.textContent.includes('Draft survives group navigation'));
  assert.equal(calls.filter(packet=>packet.action==='group.send').length,1);
  assert.equal(await groupComposer.inputValue(),'');
  assert.equal(await stored(),deck);
  if(folder)await page.screenshot({path:path.join(folder,'social-group-thread.png')});
  console.log(device+': group navigation, restored draft and confirmed fixture send PASS');
  results.push(device+': local Friends and DM search, delayed invite code, cancel focus, grouped chat, single profile editor and account save; full screen; restored focus; system Back; QR and denied-camera fallback; one DM; list scroll restored; regular bell friend/eligible DM links; stale DM rejected; old Inbox alias; ordinary news preserved; Decks route; original Profile avatar and Giphy banner controls still work.');
 }finally{await browser.close();}
 console.log(results.join('\n'));
 // Reuse this existing protected mobile browser entry point for the shared
 // fullscreen-card return contract; no additional workflow or login required.
 if(!searchOnly&&process.env.EVERCRAFT_SOCIAL_DEVICE){
  const {spawnSync}=require('node:child_process');
  const engine=process.env.EVERCRAFT_SOCIAL_DEVICE==='iPhone 13'?'webkit':'chromium';
  const probe=spawnSync(process.execPath,['tests/fullscreen-detail-roundtrip.browser.cjs'],{
    cwd:process.cwd(),stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:engine}
  });
  assert.ifError(probe.error);assert.equal(probe.status,0,'shared card fullscreen return regression');
  // Same protected dual-engine entry point; no workflow/policy changes.
  const density=spawnSync(process.execPath,['tests/card-browse-density.browser.cjs',engine],{
    cwd:process.cwd(),stdio:'inherit',timeout:120000,env:{...process.env,EVERCRAFT_QA_ENGINE:engine}
  });
  assert.ifError(density.error);assert.equal(density.status,0,'shared card browse density regression');
  // Existing protected dual-engine runner also exercises the authorized utility
  // sheet controller on real routes and the exact moving paint at phone widths.
  for(const name of ['non-card-sheet-pull','non-card-sheet-routes','deck-sheet-notifications-parity']){
    const result=spawnSync(process.execPath,['tests/'+name+'.browser.cjs'],{
      cwd:process.cwd(),stdio:'inherit',timeout:180000,env:{...process.env,EVERCRAFT_QA_ENGINE:engine}
    });
    assert.ifError(result.error);assert.equal(result.status,0,name+' utility sheet regression');
  }
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
