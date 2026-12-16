/* Installed shell journey for shared profile avatars; every account and Worker request is intercepted (dummy fixture). */
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const HOME='https://evercrafting.github.io/evercraft-prototype/';
const BROKER='https://evercraft-owner-social.evercraft-app.workers.dev';
const key='evercraft:installed-pilot:v1:session',root=process.cwd();
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),friend=id(2),stranger=id(3);
const names={[owner]:'Mira',[friend]:'Rowan',[stranger]:'Sable'};
const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const shot=async(page,name)=>{if(process.env.EVERCRAFT_AVATAR_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_AVATAR_SHOTS,name+'.png'),fullPage:false});};
const avatars={};            // peer -> {asset, bytes}; written only through the owner share route
const writes=[], grantReads={};
let serial=0, revoked=false;
// 1x1 red JPEG: the device-local profile photo.
const localAvatar='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND','--disable-background-networking']});
 try{
  async function enter(viewer,device){
   const ctx=await browser.newContext({...devices[device],serviceWorkers:'block'});
   const token=(viewer===owner?'a':'b').repeat(43);
   await ctx.addInitScript(({key,token,localAvatar})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({access:token,expires:Date.now()+3600000}));
    // A device-local profile photo that must never leave the phone.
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
     // Owner-only share route: the Worker binds the share to the verified caller, never a body field.
     assert.equal(req.headers()['x-evercraft-share-avatar'],'yes');
     writes.push({viewer,method:req.method(),type:req.headers()['content-type'],body:req.postDataBuffer()});
     if(req.method()==='PUT'){
      const bytes=req.postDataBuffer();assert.equal(bytes.readUInt16BE(0),0xffd8);assert(bytes.length<=512*1024);
      avatars[viewer]={asset:id(100+(++serial)),bytes};
      return route.fulfill({headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({kind:'photo',asset_ref:avatars[viewer].asset})});
     }
     assert.equal(req.method(),'DELETE');assert.equal(req.postDataBuffer(),null);
     delete avatars[viewer];return route.fulfill({status:204,headers});
    }
    const m=/^\/account\/social\/peer-avatar\/([0-9a-f-]{36})(?:\/([0-9a-f-]{36})\/(original|still))?$/.exec(u.pathname);
    if(m){
     assert.equal(req.method(),'GET');
     const [,peer,asset]=m;
     // Friend or self only; a stranger reads 404 like the real Worker.
     const allowed=peer===viewer||!revoked&&[owner,friend].includes(peer)&&[owner,friend].includes(viewer);
     if(!asset)grantReads[viewer+'>'+peer]=(grantReads[viewer+'>'+peer]||0)+1;
     const shared=allowed&&avatars[peer];
     if(!shared)return route.fulfill({status:404,headers});
     if(!asset)return route.fulfill({headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({kind:'photo',asset_ref:shared.asset})});
     if(asset!==shared.asset)return route.fulfill({status:404,headers});
     return route.fulfill({headers:{...headers,'Content-Type':'image/jpeg'},body:shared.bytes});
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
   // A fresh tab per visit, like reopening the installed app.
   const p=await actor.ctx.newPage();p.setDefaultTimeout(12000);await p.goto(HOME+'#/home');
   await p.getByRole('button',{name:'Open menu'}).first().click();
   await p.getByRole('link',{name:'Social',exact:true}).click();
   const screen=p.locator('#staging-friends');
   await screen.getByRole('button',{name:section,exact:true}).click();
   return screen;
  };
  // 1. Rowan shares a photo from Edit Profile: preview first, nothing sent until "Share with friends".
  const rowan=await enter(friend,'Pixel 7');
  await rowan.p.goto(HOME+'#/profile/edit');
  await rowan.p.getByRole('switch',{name:'Allow friend requests',exact:true}).waitFor();
  assert.equal(await rowan.p.locator('#profile-media .profile-portrait img').getAttribute('src'),localAvatar,'precondition: a device-local profile photo exists');
  assert.equal(await rowan.p.getByText('Profile photo for friends',{exact:true}).count(),0);
  assert.equal(await rowan.p.getByRole('button',{name:'Share with friends',exact:true}).count(),0);
  await rowan.p.getByRole('button',{name:'Edit profile photo',exact:true}).tap();
  const share=rowan.p.getByRole('dialog',{name:'Profile photo',exact:true}).getByRole('region',{name:'Friend visibility'});
  await share.getByText('Not shared. Friends see your initials.',{exact:true}).waitFor();
  assert.equal(await share.locator('input[type=file]').count(),0,'friend visibility never creates a second picker');
  assert.equal(await rowan.p.locator('#avup').count(),1,'the existing top editor owns the single avatar input');
  assert.equal(await share.getByRole('button',{name:'Share with friends',exact:true}).count(),0,'saved or provider photos are not offered retrospectively');
  assert.equal(await share.getByRole('button',{name:'Use my profile photo'}).count(),0,'the device-local photo is never offered for sharing');
  const png=Buffer.from(await rowan.p.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=1200;
    const g=c.getContext('2d');g.fillStyle='#2a7';g.fillRect(0,0,900,1200);return c.toDataURL('image/png').split(',')[1];}),'base64');
  await rowan.p.locator('#avup').setInputFiles({name:'rowan.png',mimeType:'image/png',buffer:png});
  await share.getByRole('img',{name:'Profile photo preview'}).waitFor();
  assert.equal(writes.length,0,'choosing and previewing send nothing');
  await share.getByRole('img',{name:'Profile photo preview'}).scrollIntoViewIfNeeded();await shot(rowan.p,'1-preview');
  await share.getByRole('button',{name:'Share with friends',exact:true}).tap();
  await share.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  assert.deepEqual(writes.map(w=>[w.viewer,w.method,w.type]),[[friend,'PUT','image/jpeg']]);
  assert(!writes[0].body.equals(Buffer.from(localAvatar.split(',')[1],'base64')),'the shared bytes are the picked photo, not the device-local one');
  await share.getByRole('img',{name:'Photo your friends see'}).waitFor();
  await shot(rowan.p,'2-shared');

  // 2. Mira (his friend) sees it in the Friends list, the Messages list and the open DM header.
  const mira=await enter(owner,'iPhone 13');
  let screen=await social(mira,'Friends');
  const friendRow=screen.locator('.social-avatar-small[data-friend-avatar-peer="'+friend+'"]');
  await friendRow.locator('img.peer-avatar-media').waitFor();
  await shot(friendRow.page(),'3-friends');
  // His friend profile card (opened from the Friends list) shows it too.
  await screen.getByRole('button',{name:'Rowan',exact:true}).tap();
  await screen.locator('.social-profile [data-friend-avatar-peer="'+friend+'"] img.peer-avatar-media').waitFor();
  screen=await social(mira,'Messages');
  const inboxRow=screen.locator('[data-social-peer="'+friend+'"] [data-friend-avatar-peer="'+friend+'"]');
  await inboxRow.locator('img.peer-avatar-media').waitFor();
  await shot(inboxRow.page(),'4-messages');
  await screen.locator('[data-social-peer="'+friend+'"]').tap();
  await screen.locator('.social-header-avatar img.peer-avatar-media').waitFor();
  assert.equal(grantReads[owner+'>'+stranger],undefined,'a non-friend row is never shown, so never requested');

  // 3. Stop sharing: Mira is back to initials on her next view.
  await share.getByRole('button',{name:'Stop sharing',exact:true}).tap();
  await share.getByText('Stopped sharing. Friends see your initials.',{exact:true}).waitFor();
  assert.deepEqual(writes.map(w=>[w.method,w.body]),[['PUT',writes[0].body],['DELETE',null]]);
  screen=await social(mira,'Friends');
  await screen.locator('.social-avatar-small[data-friend-avatar-peer="'+friend+'"]').waitFor();
  await screen.page().waitForTimeout(500);
  assert.equal(await screen.locator('[data-friend-avatar-peer="'+friend+'"] img').count(),0);
  assert.equal(await screen.locator('[data-friend-avatar-peer="'+friend+'"]').first().textContent(),'R');
  // 4. Cross-account revalidation (Dot #44 7610206417): the viewer stays put while access changes underneath.
  const reshare=async()=>{
   await rowan.p.locator('#avup').setInputFiles({name:'rowan.png',mimeType:'image/png',buffer:png});
   await share.getByRole('button',{name:'Share with friends',exact:true}).tap();
   await share.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  };
  const wake=page=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const noImage=async(locator,label)=>{
   await locator.locator('img').first().waitFor({state:'detached',timeout:12000}).catch(()=>{});
   assert.equal(await locator.locator('img').count(),0,label);
  };
  // 4a. Rowan stops sharing while Mira keeps the Messages list open: her row returns to initials, and a rerender
  //     (search typed and cleared) cannot bring the old picture back.
  await reshare();
  screen=await social(mira,'Messages');
  const row=screen.locator('[data-social-peer="'+friend+'"] [data-friend-avatar-peer="'+friend+'"]');
  await row.locator('img.peer-avatar-media').waitFor();
  await share.getByRole('button',{name:'Stop sharing',exact:true}).tap();
  await share.getByText('Stopped sharing. Friends see your initials.',{exact:true}).waitFor();
  await wake(screen.page());
  await noImage(row,'stopped sharing: the open inbox row returns to initials');
  const search=screen.getByRole('searchbox').or(screen.getByPlaceholder('Search conversations')).first();
  await search.fill('Row');await search.fill('');
  await screen.page().waitForTimeout(400);
  assert.equal(await screen.locator('[data-friend-avatar-peer="'+friend+'"] img').count(),0,'a rerender cannot restore the stale picture');
  // 4b. Friendship revoked while Mira keeps Rowan's thread open: the header and his incoming bubble return to initials
  //     on the thread's own refresh, without reopening or a visibility change.
  await reshare();
  screen=await social(mira,'Messages');
  await screen.locator('[data-social-peer="'+friend+'"]').tap();
  await screen.getByText('Incoming fixture message',{exact:true}).waitFor();
  await screen.locator('.social-header-avatar img.peer-avatar-media').waitFor();
  await screen.locator('.social-bubble-avatar img.peer-avatar-media').first().waitFor();
  revoked=true;
  await noImage(screen.locator('.social-header-avatar'),'revoked: the open thread header returns to initials');
  await noImage(screen.locator('.social-bubble-avatar').first(),'revoked: the incoming bubble returns to initials');
  // 4c. Same revocation on the Friends list: initials on the next foreground check, and a rerender keeps them.
  revoked=false;
  screen=await social(mira,'Friends');
  const fr=screen.locator('.social-avatar-small[data-friend-avatar-peer="'+friend+'"]');
  await fr.locator('img.peer-avatar-media').waitFor();
  revoked=true;
  await wake(screen.page());
  await noImage(fr,'revoked: the open Friends row returns to initials');
  const filter=screen.getByPlaceholder('Search friends');
  await filter.fill('Ro');await filter.fill('');
  await screen.page().waitForTimeout(400);
  assert.equal(await screen.locator('[data-friend-avatar-peer="'+friend+'"] img').count(),0,'a rerender cannot restore the stale picture');
  console.log('Installed shell: Edit Profile preview sends nothing; Share with friends reaches the friend in Friends, Messages and the DM header; Stop sharing returns initials; an open list or thread drops a stopped or revoked avatar and rerenders cannot restore it.');
  await rowan.ctx.close();await mira.ctx.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
