/* Installed shell journey for an animated shared profile picture (Dot #44 7610206417); dummy fixture, every
   account and Worker request is intercepted. The fixture plays the Worker: it answers uploaded_gif and serves the
   stored animation and a separate JPEG still, like the server-canonicalized pair. */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {blinking}=require('./synthetic-gif.cjs');
const HOME='https://evercrafting.github.io/evercraft-prototype/';
const BROKER='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session',root=process.cwd();
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),friend=id(2),stranger=id(3);
const names={[owner]:'Mira',[friend]:'Rowan',[stranger]:'Sable'};
const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const shot=async(page,name)=>{if(process.env.EVERCRAFT_AVATAR_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_AVATAR_SHOTS,name+'.png'),fullPage:false});};
const avatars={}, writes=[], renditions=[];
let serial=0, revoked=false, stillJpeg;
const localAvatar='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND','--disable-background-networking']});
 try{
  stillJpeg=Buffer.from(await (await browser.newPage()).evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;
    const g=c.getContext('2d');g.fillStyle='#c33';g.fillRect(0,0,64,64);return c.toDataURL('image/jpeg').split(',')[1];}),'base64');
  async function enter(viewer,device,{reduced=false,label=viewer}={}){
   const ctx=await browser.newContext({...devices[device],serviceWorkers:'block',...(reduced&&{reducedMotion:'reduce'})});
   const token=(viewer===owner?'a':'b').repeat(43);
   await ctx.addInitScript(({key,token,localAvatar})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({access:token,expires:Date.now()+3600000}));
    if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},profile:{avatar:localAvatar,avatarPoster:null}});
   },{key,token,localAvatar});
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===new URL(HOME).origin&&u.pathname.startsWith('/evercraft-prototype/')){
     const file=path.resolve(root,u.pathname.slice('/evercraft-prototype/'.length)||'index.html');
     if(!file.startsWith(root+path.sep))return route.abort();
     try{return route.fulfill({body:path.extname(file)==='.html'?(await fs.readFile(file,'utf8')).replace(/<link[^>]+rel="(?:preconnect|dns-prefetch)"[^>]*>/gi,''):await fs.readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}
     catch{return route.fulfill({status:404,body:'Fixture asset missing'});}
    }
    if(u.origin!==BROKER||!u.pathname.startsWith('/account/social/'))return route.abort();
    const headers={'Access-Control-Allow-Origin':new URL(HOME).origin,'Access-Control-Allow-Methods':'GET,HEAD,PUT,POST,DELETE,OPTIONS',
      'Access-Control-Allow-Headers':'Authorization,Content-Type,X-EverCraft-Device,X-EverCraft-Share-Avatar','Cache-Control':'private, no-store'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    assert.equal(req.headers().authorization,'Bearer '+token);
    if(u.pathname==='/account/social/peer-avatar'){
     assert.equal(req.headers()['x-evercraft-share-avatar'],'yes');
     writes.push({viewer,method:req.method(),type:req.headers()['content-type'],body:req.postDataBuffer()});
     if(req.method()==='PUT'){
      const gif=req.headers()['content-type']==='image/gif',bytes=req.postDataBuffer();
      avatars[viewer]={asset:id(100+(++serial)),bytes,kind:gif?'uploaded_gif':'photo'};
      return route.fulfill({headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({kind:avatars[viewer].kind,asset_ref:avatars[viewer].asset})});
     }
     assert.equal(req.method(),'DELETE');assert.equal(req.postDataBuffer(),null);
     delete avatars[viewer];return route.fulfill({status:204,headers});
    }
    const m=/^\/account\/social\/peer-avatar\/([0-9a-f-]{36})(?:\/([0-9a-f-]{36})\/(original|still))?$/.exec(u.pathname);
    if(m){
     const [,peer,asset,variant]=m;
     const allowed=peer===viewer||!revoked&&[owner,friend].includes(peer)&&[owner,friend].includes(viewer);
     const shared=allowed&&avatars[peer];
     if(!shared)return route.fulfill({status:404,headers});
     if(!asset)return route.fulfill({headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({kind:shared.kind,asset_ref:shared.asset})});
     if(asset!==shared.asset)return route.fulfill({status:404,headers});
     renditions.push({who:label,asset,variant});
     if(variant==='still')return shared.kind==='uploaded_gif'?route.fulfill({headers:{...headers,'Content-Type':'image/jpeg'},body:stillJpeg}):route.fulfill({status:404,headers});
     return route.fulfill({headers:{...headers,'Content-Type':shared.kind==='photo'?'image/jpeg':'image/gif'},body:shared.bytes});
    }
    if(u.pathname!=='/account/social/action')return route.fulfill({status:404,headers});
    const p=req.postDataJSON();
    const others=viewer===owner?[friend,stranger]:[owner];
    const person=peer=>({id:peer,display_name:names[peer],relationship:peer===stranger?'none':'friend',handle:names[peer].toLowerCase()});
    let data;
    switch(p.action){
    case 'profile.read':data=p.peer?[person(p.peer)]:[{id:viewer,display_name:names[viewer],relationship:'self',handle:names[viewer].toLowerCase(),bio:'',theme:'violet',discoverable:true,accepts_requests:true}];break;
    case 'friends.read':data=others.filter(x=>x!==stranger).map(person);break;
    case 'messages.list':data=others.filter(x=>x!==stranger).map(peer=>({peer,display_name:names[peer],body:'Hello from '+names[peer],sent_at:'2026-12-07T04:00:00.000Z'}));break;
    case 'messages.thread':data=[{id:id(90),sender:viewer===owner?friend:owner,body:'Incoming fixture message',sent_at:'2026-12-07T04:00:00.000Z',read_at:'2026-12-07T04:00:00.000Z'}];break;
    case 'messages.read':case 'inbox.read':data=p.action==='inbox.read'?[]:null;break;
    case 'group.list':case 'group.pending':data=[];break;
    default:return route.fulfill({status:400,headers,json:{data:null}});
    }
    return route.fulfill({status:200,headers,json:{data}});
   });
   const p=await ctx.newPage();p.setDefaultTimeout(12000);
   return {ctx,p};
  }
  const social=async(actor,section)=>{
   const p=await actor.ctx.newPage();p.setDefaultTimeout(12000);await p.goto(HOME+'#/home');
   await p.getByRole('button',{name:'Open menu'}).first().click();
   await p.getByRole('link',{name:'Social',exact:true}).click();
   const screen=p.locator('#staging-friends');
   await screen.getByRole('button',{name:section,exact:true}).click();
   return screen;
  };
  // Distinct rendered frames of one element over ~1.2 s (the fixture GIF alternates two colors every 200 ms).
  const frames=async(locator,n=12)=>{const seen=new Set();for(let i=0;i<n;i++){seen.add((await locator.screenshot({animations:'allow'})).toString('base64'));await locator.page().waitForTimeout(100);}return seen.size;};
  const openThread=async actor=>{
   const screen=await social(actor,'Messages');
   await screen.locator('[data-social-peer="'+friend+'"]').tap();
   await screen.getByText('Incoming fixture message',{exact:true}).waitFor();
   const header=screen.locator('.social-header-avatar img.peer-avatar-media'), bubble=screen.locator('.social-bubble-avatar img.peer-avatar-media').first();
   await header.waitFor();await bubble.waitFor();
   return {screen,header,bubble};
  };
  const noImage=async(locator,label)=>{
   await locator.locator('img').first().waitFor({state:'detached',timeout:12000}).catch(()=>{});
   assert.equal(await locator.locator('img').count(),0,label);
  };

  // 1. Rowan picks an animated GIF in Edit Profile: an animated preview, nothing sent until "Share with friends".
  const rowan=await enter(friend,'Pixel 7');
  await rowan.p.goto(HOME+'#/profile/edit');
  await rowan.p.getByRole('switch',{name:'Allow friend requests',exact:true}).waitFor();
  assert.equal(await rowan.p.getByText('Profile photo for friends',{exact:true}).count(),0);
  assert.equal(await rowan.p.getByRole('button',{name:'Share with friends',exact:true}).count(),0);
  await rowan.p.getByRole('button',{name:'Edit profile photo',exact:true}).tap();
  const share=rowan.p.getByRole('dialog',{name:'Profile photo',exact:true}).getByRole('region',{name:'Friend visibility'});
  await share.getByText('Not shared. Friends see your initials.',{exact:true}).waitFor();
  assert.equal(await share.locator('input[type=file]').count(),0,'friend visibility never creates a second picker');
  assert.equal(await rowan.p.locator('#avup').count(),1,'the existing top editor owns the single avatar input');
  assert.equal(await share.getByRole('button',{name:'Share with friends',exact:true}).count(),0,'saved or provider photos are not offered retrospectively');
  const preview=share.getByRole('img',{name:'Profile photo preview'});
  // Control: a one-frame GIF on the same surface measures exactly one frame, so a count above one means real animation.
  await rowan.p.locator('#avup').setInputFiles({name:'flat.gif',mimeType:'image/gif',buffer:blinking({edge:96,frames:1})});
  await preview.waitFor();
  assert.equal(await frames(preview),1,'control: a static GIF does not register as animated');
  const anim=blinking({edge:96});
  await rowan.p.locator('#avup').setInputFiles({name:'rowan.gif',mimeType:'image/gif',buffer:anim});
  await preview.waitFor();
  assert.ok(await frames(preview)>1,'the GIF preview animates');
  assert.equal(writes.length,0,'choosing and previewing send nothing');
  await preview.scrollIntoViewIfNeeded();await shot(rowan.p,'gif-1-preview');
  await share.getByRole('button',{name:'Share with friends',exact:true}).tap();
  await share.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  assert.deepEqual(writes.map(w=>[w.viewer,w.method,w.type]),[[friend,'PUT','image/gif']]);
  assert.ok(writes[0].body.equals(anim),'the picked GIF, never the device-local photo');

  // 2. Mira (his friend): the animation plays in his DM header and on his incoming bubble.
  const mira=await enter(owner,'iPhone 13',{label:'mira'});
  let t=await openThread(mira);
  assert.ok(await frames(t.header)>1,'the friend chat header animates');
  assert.ok(await frames(t.bubble)>1,'the incoming message avatar animates');
  await shot(t.screen.page(),'gif-2-thread');
  assert.ok(renditions.some(r=>r.who==='mira'&&r.variant==='original'));
  assert.equal(renditions.some(r=>r.who==='mira'&&r.variant==='still'),false);
  const screenF=await social(mira,'Friends');
  await screenF.locator('.social-avatar-small[data-friend-avatar-peer="'+friend+'"] img.peer-avatar-media').waitFor();

  // 3. Mira with Reduced Motion: only the server still is fetched, and it does not move.
  const calm=await enter(owner,'iPhone 13',{reduced:true,label:'calm'});
  const c=await openThread(calm);
  assert.equal(await frames(c.header,6),1,'Reduced Motion: the header shows the still');
  assert.equal(await frames(c.bubble,6),1,'Reduced Motion: the bubble shows the still');
  assert.ok(renditions.some(r=>r.who==='calm'&&r.variant==='still'));
  assert.equal(renditions.some(r=>r.who==='calm'&&r.variant==='original'),false,'the animation is never fetched under Reduced Motion');
  await shot(c.screen.page(),'gif-3-reduced');
  await calm.ctx.close();

  // 4. Stale-avatar refresh: Rowan replaces the GIF while Mira's thread stays open; the new asset replaces the old.
  const before=avatars[friend].asset;
  const second=blinking({edge:96,delay:30});
  await rowan.p.locator('#avup').setInputFiles({name:'rowan-2.gif',mimeType:'image/gif',buffer:second});
  await share.getByRole('button',{name:'Share with friends',exact:true}).tap();
  await share.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  const after=avatars[friend].asset;
  assert.notEqual(after,before);
  await t.screen.page().waitForFunction(()=>true);
  const deadline=Date.now()+15000;
  while(!renditions.some(r=>r.who==='mira'&&r.asset===after)&&Date.now()<deadline)await t.screen.page().waitForTimeout(250);
  assert.ok(renditions.some(r=>r.who==='mira'&&r.asset===after),'the open thread refreshes to the replaced animation');
  await t.header.waitFor();
  assert.ok(await frames(t.header)>1,'the replaced animation plays');

  // 5. Stop sharing while the thread is open: header and bubble return to initials on the thread's own refresh.
  await share.getByRole('button',{name:'Stop sharing',exact:true}).tap();
  await share.getByText('Stopped sharing. Friends see your initials.',{exact:true}).waitFor();
  await noImage(t.screen.locator('.social-header-avatar'),'stopped sharing: the open thread header returns to initials');
  await noImage(t.screen.locator('.social-bubble-avatar').first(),'stopped sharing: the incoming bubble returns to initials');
  // 6. Revocation: shared again, then the friendship ends while the thread is open.
  await rowan.p.locator('#avup').setInputFiles({name:'rowan.gif',mimeType:'image/gif',buffer:anim});
  await share.getByRole('button',{name:'Share with friends',exact:true}).tap();
  await share.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  t=await openThread(mira);
  revoked=true;
  await noImage(t.screen.locator('.social-header-avatar'),'revoked: the open thread header returns to initials');
  await noImage(t.screen.locator('.social-bubble-avatar').first(),'revoked: the incoming bubble returns to initials');
  // Control for the header and bubble: a one-frame GIF shared and seen in the open thread measures exactly one frame.
  revoked=false;
  await rowan.p.locator('#avup').setInputFiles({name:'flat.gif',mimeType:'image/gif',buffer:blinking({edge:96,frames:1})});
  await share.getByRole('button',{name:'Share with friends',exact:true}).tap();
  await share.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  t=await openThread(mira);
  assert.equal(await frames(t.header),1,'control: a static GIF in the header does not register as animated');
  assert.equal(await frames(t.bubble),1,'control: a static GIF on the bubble does not register as animated');
  console.log('Installed shell: a picked GIF previews animated and is sent unchanged only on Share; the friend\'s DM header and incoming bubble animate; Reduced Motion fetches and shows only the still; a replaced GIF refreshes in an open thread; Stop sharing and revocation return initials.');
  await rowan.ctx.close();await mira.ctx.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
