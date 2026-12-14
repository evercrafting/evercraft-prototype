/* Mobile Social fixture; all network intercepted. No real accounts or messages. */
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
const findPeopleWebKit=process.env.EVERCRAFT_FIND_PEOPLE_WEBKIT==='1';
const searchOnly=process.env.EVERCRAFT_SOCIAL_SEARCH_ONLY==='1';
const useWebKit=findPeopleWebKit||(searchOnly&&process.env.EVERCRAFT_QA_ENGINE==='webkit');
(async()=>{
 const browser=useWebKit
  ? await webkit.launch()
  : await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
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
  const suggestionTest=process.env.EVERCRAFT_FIND_PEOPLE_FIXTURE==='1';
  const qrGifFixture=qrMotionTest&&device==='Pixel 7';
  await ctx.addInitScript(({key,motionTest,qrGifFixture,suggestionTest})=>{
   if(suggestionTest){
     window.fixturePrefixes=[];
     window.fixtureSuggestPeople=async (prefix,{signal})=>{
       const read={prefix,aborted:false};
       window.fixturePrefixes.push(read);
       signal.addEventListener('abort',()=>{read.aborted=true;},{once:true});
       if(prefix==='old')await new Promise(resolve=>{window.fixtureReleaseOldPrefix=resolve;});
       if(prefix==='off')await new Promise(resolve=>{window.fixtureReleaseOfflinePrefix=resolve;});
       if(prefix==='limited')throw Object.assign(Error('fixture rate limit'),{status:429});
       return [prefix+'_player',prefix+'_two',prefix+'_three',prefix+'_four',prefix+'_five',prefix+'_six',prefix+'_player','unrelated','<invalid>'];
     };
   }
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
  },{key,motionTest,qrGifFixture,suggestionTest});
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===new URL(home).origin&&u.pathname.startsWith('/evercraft-prototype/')){
    const target=path.resolve(root,u.pathname.slice('/evercraft-prototype/'.length)||'index.html');
    if(!target.startsWith(root+path.sep))return route.abort();
    if(qrMotionTest&&u.pathname.endsWith('/vendor/qrcode.mjs'))await qrReady;
    if(suggestionTest&&u.pathname.endsWith('/installed-transport.mjs')){
     const source=await fs.readFile(target,'utf8');
     assert(source.includes('return {api,login,logout,coverage:available};'));
     return route.fulfill({contentType:types['.mjs'],body:source.replace('return {api,login,logout,coverage:available};','return {api,login,logout,coverage:available,suggestPeople:window.fixtureSuggestPeople};')});
    }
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
     case 'friends.find':data=packet.q==='@hidden_fixture'?[]:[{id:id(100),display_name:'Invite fixture',relationship:'none'}];break;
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
  if(!findPeopleWebKit&&!searchOnly){
   const headerGesture=await ctx.newCDPSession(page);
   await headerGesture.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:8,y:200}]});
   for(let x=28;x<=108;x+=20)await headerGesture.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:203}]});
   await headerGesture.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.locator('#staging-friends[open]').waitFor({state:'hidden'});
   await page.waitForURL(/#\/home$/);
   await page.locator('.drawer').getByRole('link',{name:'Social',exact:true}).waitFor();
   await navigate();
   await screen.getByRole('heading',{name:/Your friends/}).waitFor();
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
        width:box.width,height:box.height,matchedIcon:!icon||Math.abs((box.top+box.height/2)-(icon.top+icon.height/2))<1};
    },ownBorder);
    const before=await searchChrome();
    await input.tap();
    const after=await searchChrome();
    assert(after.active&&after.matchedIcon,"A tap activates the actual centered Social input");
    assert.equal(after.font,"16px");
    assert.equal(after.outline,"none");
    assert.deepEqual(after.skin.slice(0,4),["rgba(16, 18, 20, 0.76)","rgba(255, 255, 255, 0.13)","1px","14px"],
      "Social uses the historical search skin on all existing entry points");
    if(useWebKit){
      // WPE 26 reports the input text color for ::placeholder. Check the actual paint.
      const screenshot=await input.screenshot({animations:"disabled",caret:"hide"});
      const paintsPlaceholder=await input.evaluate(async (_,encoded)=>{
        const bytes=Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
        const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/png"}));
        const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
        const context=canvas.getContext("2d");
        context.drawImage(bitmap,0,0);
        const {data}=context.getImageData(0,0,canvas.width,canvas.height);
        bitmap.close();
        return data.some((red,index)=>index%4===0&&red===197&&data[index+1]===200&&data[index+2]===208);
      },screenshot.toString("base64"));
      assert(paintsPlaceholder,"Social paints the historical placeholder color");
    }else{
      assert.equal(after.skin[4],"rgb(197, 200, 208)","Social uses the historical placeholder color");
    }
    assert.deepEqual([before.width,before.height],[after.width,after.height]);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const keyboard=await searchChrome();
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
  const submitLookup=screen.getByRole('button',{name:'Find',exact:true});
  assert.equal(await submitLookup.count(),0);
  const friendLookup=screen.getByRole('textbox',{name:'Friend code, link, or @username'});
  if(searchOnly)await assertSearchField(friendLookup,true);
  const invitePreview=screen.getByText('Invite fixture',{exact:true});
  const exactLookups=()=>calls.filter(packet=>packet.action==='friends.find').map(packet=>packet.q);
  const expectedLookups=[];
  for(const [input,term] of [
    ['@invite_fixture','@invite_fixture'],
    ['AB12-CD34-EF56','AB12CD34EF56'],
    [home+'#/account-friends?friend=AB12CD34EF56','AB12CD34EF56'],
  ]){
    await friendLookup.fill(input);
    await invitePreview.waitFor({state:'hidden'});
    assert.deepEqual(exactLookups(),expectedLookups);
    await submitLookup.click();
    await invitePreview.waitFor();
    await screen.getByRole('button',{name:'Send request',exact:true}).waitFor();
    expectedLookups.push(term);
    assert.deepEqual(exactLookups(),expectedLookups);
    assert.equal(calls.filter(packet=>packet.action==='friends.change').length,0);
  }
  await friendLookup.fill('');
  await invitePreview.waitFor({state:'hidden'});
  if(suggestionTest){
    const suggestionList=screen.getByRole('group',{name:'Username suggestions',exact:true});
    const priorPrefixes=await page.evaluate(()=>window.fixturePrefixes.length);
    for(const input of ['@ol','AB12','AB12-CD34-EF56',home+'#/account-friends?friend=AB12CD34EF56']){
      await friendLookup.fill(input);
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(()=>window.fixturePrefixes.length),priorPrefixes);
    }
    await friendLookup.fill('@OLD');
    await page.waitForFunction(()=>window.fixturePrefixes.some(read=>read.prefix==='old'));
    await friendLookup.fill('@NEW');
    const first=suggestionList.getByRole('button',{name:'@new_player',exact:true});
    await first.waitFor();
    assert.equal(await suggestionList.getByRole('button').count(),5);
    assert((await first.boundingBox()).height>=44);
    await page.evaluate(()=>window.fixtureReleaseOldPrefix());
    assert.equal(await suggestionList.getByRole('button',{name:'@old_player',exact:true}).count(),0);
    assert.equal(await page.evaluate(()=>window.fixturePrefixes.find(read=>read.prefix==='old').aborted),true);
    assert.deepEqual(exactLookups(),expectedLookups);
    await first.focus();
    await first.press('Enter');
    await invitePreview.waitFor();
    await screen.getByRole('button',{name:'Send request',exact:true}).waitFor();
    assert.equal(exactLookups().at(-1),'@new_player');
    assert.equal(calls.filter(packet=>packet.action==='friends.change').length,0);
    assert.equal(await suggestionList.getByRole('button').count(),0);
    await friendLookup.fill('');
    await invitePreview.waitFor({state:'hidden'});
    await friendLookup.fill('@clos');
    const closeResult=suggestionList.getByRole('button',{name:'@clos_player',exact:true});
    await closeResult.focus();
    await closeResult.press('Escape');
    assert.equal(await suggestionList.getByRole('button').count(),0);
    assert.equal(await friendLookup.evaluate(input=>input===document.activeElement),true);
    assert.equal(await screen.isVisible(),true);
    await friendLookup.fill('@limited');
    await page.waitForFunction(()=>window.fixturePrefixes.some(read=>read.prefix==='limited'));
    assert.equal(await suggestionList.getByRole('button').count(),0);
    await submitLookup.click();
    await invitePreview.waitFor();
    assert.equal(exactLookups().at(-1),'@limited');
    await friendLookup.fill('@off');
    await page.waitForFunction(()=>window.fixturePrefixes.some(read=>read.prefix==='off'));
    await ctx.setOffline(true);
    await page.waitForFunction(()=>window.fixturePrefixes.find(read=>read.prefix==='off').aborted);
    await page.evaluate(()=>window.fixtureReleaseOfflinePrefix());
    await friendLookup.fill('@offline_typing');
    await page.waitForTimeout(300);
    assert.equal(await suggestionList.getByRole('button').count(),0);
    assert.equal(await page.evaluate(()=>window.fixturePrefixes.some(read=>read.prefix==='offline_typing')),false);
    await ctx.setOffline(false);
    await submitLookup.click();
    await invitePreview.waitFor();
    assert.equal(exactLookups().at(-1),'@offline_typing');
  }else{
    assert.equal(await screen.locator('.social-username-suggestions').count(),0);
  }
  const unrelatedReads=()=>calls.filter(packet=>packet.action==='messages.thread'||packet.action==='profile.read'&&packet.peer).length;
  const beforeHidden=unrelatedReads();
  await friendLookup.fill('@hidden_fixture');
  await submitLookup.click();
  await screen.getByText('No match. Check the username, code, or link and try again.',{exact:true}).waitFor();
  assert.equal(unrelatedReads(),beforeHidden);
  assert.equal(calls.filter(packet=>packet.action==='friends.change').length,0);
  await friendLookup.fill('');
  await invitePreview.waitFor({state:'hidden'});
  if(searchOnly){
    await screen.getByRole('button',{name:'Back to Friends',exact:true}).tap();
    await tabs.getByRole('button',{name:'Messages'}).tap();
    const filter=screen.getByRole('searchbox',{name:'Search conversations'});
    await assertSearchField(filter);
    await filter.fill('friend 24');
    assert.equal(await screen.locator('[data-social-peer]').count(),1);
    assert.equal(calls.filter(x=>x.action==='friends.change'||x.action==='messages.send').length,0);
    assert.equal(await stored(),deck);
    console.log(useWebKit?'WebKit':'Chromium',"synthetic Friends, Find People and Messages input focus, exact lookup and filtered results: PASS");
    return;
  }
  if(findPeopleWebKit){
    console.log(device+': WebKit Add a friend passed '+(suggestionTest?'with synthetic suggestions.':'with suggestions disconnected.'));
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
    assert.equal(dims.listColor,'rgb(41, 42, 50)');
    assert.equal(dims.clip,false);
  }
  await checkRequestDensity('accept','rgb(0, 131, 67)');
  await checkRequestDensity('decline','rgb(65, 67, 75)');

  assert.equal(await screen.getByRole('heading',{name:/Your friends/}).count(),0);
  const receivedTab=screen.getByRole('tab',{name:'Received',exact:true});
  const sentTab=screen.getByRole('tab',{name:'Sent',exact:true});
  assert.equal(await receivedTab.getAttribute('aria-selected'),'true');
  assert.equal(await sentTab.getAttribute('aria-selected'),'false');
  assert.equal(await sentTab.getByText('1',{exact:true}).count(),1);
  await sentTab.click();
  await screen.getByRole('button',{name:'Fixture sent friend',exact:true}).waitFor();
  assert.equal(await screen.getByRole('button',{name:'Accept Fixture incoming friend',exact:true}).count(),0);
  await checkRequestDensity('cancel','rgb(65, 67, 75)');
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
  await screen.locator('.chat-settings .social-self-avatar img').waitFor();
  if(motionTest)await page.waitForFunction(()=>{
   const img=document.querySelector('.chat-settings .social-self-avatar img');
   return img?.src.startsWith('data:image/gif;')&&img.currentSrc.startsWith('data:image/png;');
  });

  await screen.locator('.chat-sheet[open]').getByText('Done').click();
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
  assert.equal(await screen.locator('.social-thread li[data-sender=self] .social-self-bubble img').count(),1);
  assert(await screen.locator('.social-thread li[data-sender=self] .social-message-bubble').last().evaluate(bubble=>{
   const edge=bubble.closest('.social-thread').getBoundingClientRect().right;
   return edge-bubble.getBoundingClientRect().right<4;
  }),'own bubble aligns to the right edge on mobile');
  await page.evaluate(()=>{window.entryAnimations=0;document.addEventListener('animationstart',e=>{if(e.animationName==='ec-deliver')window.entryAnimations++});});
  arriving.push({id:id(931),sender:peers[23].id,body:'Reply while at the bottom',sent_at:new Date(time+120000).toISOString()});
  await screen.getByText('Reply while at the bottom',{exact:true}).waitFor({timeout:12000});
  assert(await originalBubble.evaluate(el=>el.isConnected),'existing message bubble must stay mounted');
  if(!motionTest) await page.waitForFunction(()=>window.entryAnimations>0);
  else assert.equal(await page.evaluate(()=>window.entryAnimations),0);

  await page.waitForFunction(()=>{const sc=document.querySelector('#staging-friends .social-scrollbox');return sc.scrollHeight-sc.scrollTop-sc.clientHeight<=36;});
  assert.equal(await send.inputValue(),'I am still typing this');
  await send.focus();
  const dock=screen.locator('.chat-dock');
  const bottom=await dock.boundingBox();
  const drag=await ctx.newCDPSession(page);
  await drag.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:150,y:210}]});
  for(let y=232;y<330;y+=22)await drag.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:150,y}]});
  await drag.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await drag.detach();
  await page.waitForFunction(()=>document.activeElement.tagName!=='TEXTAREA');
  // Let touch momentum settle before measuring whether an incoming message moves the reader.
  await page.waitForFunction(()=>{
   const scrollbox=document.querySelector('#staging-friends .social-scrollbox');
   const now=performance.now();
   if(window.fixtureChatScroll?.top!==scrollbox.scrollTop){
    window.fixtureChatScroll={top:scrollbox.scrollTop,since:now};
    return false;
   }
   return now-window.fixtureChatScroll.since>=150;
  });
  assert.equal((await dock.boundingBox()).y,bottom.y);
  assert.equal(await screen.locator('.chat-actions[open]').count(),0);
  const reading=await box.evaluate(e=>{e.scrollTop=Math.round((e.scrollHeight-e.clientHeight)*.26);return e.scrollTop});
  assert(await box.evaluate(e=>e.scrollHeight-e.clientHeight-e.scrollTop)>50);
  arriving.push({id:id(932),sender:peers[23].id,body:'Reply while reading history',sent_at:new Date(time+180000).toISOString()});
  const jump=screen.getByRole('button',{name:'1 new message ↓'});
  await jump.waitFor({timeout:12000});
  assert(Math.abs(await box.evaluate(e=>e.scrollTop)-reading)<=3);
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
  },{y,rowOffset});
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
   const title=document.querySelector('.profile-preference-copy > span').getBoundingClientRect();
   return {order:handle.top>display.bottom&&help.top>=handle.bottom&&bio.top>help.bottom,
     width:Math.abs(display.width-handle.width), alignment:Math.abs(checkbox.top-title.top)};
  });
  assert(fields.order&&fields.width<1&&fields.alignment<3,JSON.stringify(fields));
  assert.equal(await page.getByText('Email',{exact:true}).count(),0);
  assert.equal(await page.getByRole('combobox',{name:'Social accent'}).count(),0);
  await page.getByRole('textbox',{name:/^Display name/}).fill('Updated profile');
  await username.fill('UPDATED_Profile');
  assert.equal(await username.inputValue(),'updated_profile');
  await page.getByRole('checkbox',{name:/Private profile/}).check();
  await page.getByRole('checkbox',{name:'Allow friend requests'}).check();
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForURL(url=>url.hash==='#/profile');
  await page.getByText('Updated profile',{exact:true}).waitFor();
  await page.locator('.profile-handle').getByText('@updated_profile',{exact:true}).waitFor();
  assert(calls.some(packet=>packet.action==='profile.update'&&packet.name==='Updated profile'&&packet.handle==='updated_profile'&&packet.requests===true&&packet.discoverable===false));
  await page.goto(home+'#/decks');
  const library=page.getByRole('heading',{name:'Updated profile’s Library'});
  await library.waitFor();
  assert.equal(await library.locator('.deck-library-display-name').textContent(),'Updated profile’s');
  const layout=await library.evaluate(el=>{
   const name=el.querySelector('.deck-library-display-name'), label=el.querySelector('.deck-library-label');
   const art=el.closest('.library-original-art').getBoundingClientRect();
   const caption=el.getBoundingClientRect();
   return {
    nameAboveTitle:name.getBoundingClientRect().top<label.getBoundingClientRect().top,
    titleLarger:parseFloat(getComputedStyle(label).fontSize)>parseFloat(getComputedStyle(name).fontSize),
    insideArtwork:caption.top>=art.top&&caption.bottom<=art.bottom,
   };
  });
  assert.deepEqual(layout,{nameAboveTitle:true,titleLarger:true,insideArtwork:true});
  await page.goto(home+'#/profile');
  await page.getByRole('link',{name:'Edit Profile'}).click();
  await username.waitFor();
  assert.equal(await username.inputValue(),'updated_profile');
  const profilePrivacy=page.getByRole('checkbox',{name:/Private profile/});
  const allowRequests=page.getByRole('checkbox',{name:'Allow friend requests'});
  assert.equal(await profilePrivacy.isChecked(),true);
  await profilePrivacy.uncheck();
  await allowRequests.uncheck();
  await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
  assert.equal(await profilePrivacy.isChecked(),false);
  assert.equal(await allowRequests.isChecked(),false);
  ignoreNextProfileWrite=true;
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.locator('#profile-save-status').getByText(/We couldn’t confirm your account settings/).waitFor();
  assert.equal(await profilePrivacy.isChecked(),false);
  assert.equal(await allowRequests.isChecked(),false);
  assert.match(page.url(),/#\/profile\/edit$/);
  delayProfileReads=true;
  const writeCount=calls.filter(packet=>packet.action==='profile.update').length;
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await page.waitForURL(url=>url.hash==='#/profile');
  await page.getByRole('link',{name:'Edit Profile'}).click();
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
  results.push(device+': local Friends and DM search, delayed invite code, cancel focus, grouped chat, single profile editor and account save; full screen; restored focus; system Back; QR and denied-camera fallback; one DM; list scroll restored; regular bell friend/eligible DM links; stale DM rejected; old Inbox alias; ordinary news preserved; Decks route; original Profile avatar and Giphy banner controls still work.');
 }finally{await browser.close();}
 console.log(results.join('\n'));
})().catch(error=>{console.error(error);process.exitCode=1;});
