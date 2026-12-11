const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {syntheticGif,fill,blinking}=require('./synthetic-gif.cjs');
// Dummy fixture only: no real accounts, brokers or production writes.
const id=n=>'60000000-0000-4000-8000-'+String(n).padStart(12,'0');
const self=id(1),friendA=id(2),friendB=id(3);
const assetFor=n=>'70000000-0000-4000-8000-'+String(n).padStart(12,'0');
const priv={'Cache-Control':'private, no-store'};

async function serveModules(ctx,host,handler){
  await ctx.route(host+'/**',async route=>{
    const u=new URL(route.request().url());
    let handled=false;
    const reply=new Proxy(route,{get:(t,k)=>k==='fulfill'?(o=>{handled=true;return t.fulfill(o);}):(typeof t[k]==='function'?t[k].bind(t):t[k])});
    await handler(reply,u);
    if(handled)return;
    if(u.pathname.endsWith('.mjs'))return route.fulfill({contentType:'application/javascript',
      body:await fs.readFile(path.join(__dirname,'../installed-social/installed-ui',path.basename(u.pathname)),'utf8')});
    return route.fulfill({status:404});
  });
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  // 1. Edit Profile: Share with friends / Stop sharing.
  const frames=async(locator,n=10)=>{const seen=new Set();for(let i=0;i<n;i++){seen.add((await locator.screenshot()).toString('base64'));await locator.page().waitForTimeout(110);}return seen.size;};
  const stillJpeg=Buffer.from(await (await browser.newPage()).evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;
    const g=c.getContext('2d');g.fillStyle='#d22';g.fillRect(0,0,64,64);return c.toDataURL('image/jpeg').split(',')[1];}),'base64');
  const reads=[];
  const surface=async(reduced)=>{
  const ctx=await browser.newContext({...devices['iPhone 13'],...(reduced&&{reducedMotion:'reduce'})});
  let current=null,serial=0;const writes=[];
  await serveModules(ctx,'https://avatar-fixture.invalid',async(route,u)=>{
    const q=route.request();
    if(u.pathname==='/account/social/peer-avatar'){
      writes.push({method:q.method(),headers:q.headers(),body:q.postDataBuffer()});
      if(q.method()==='PUT'){const gif=q.headers()['content-type']==='image/gif';
        current={asset:assetFor(++serial),bytes:q.postDataBuffer(),kind:gif?'uploaded_gif':'photo'};
        return route.fulfill({status:200,headers:{...priv,'Content-Type':'application/json'},body:JSON.stringify({kind:current.kind,asset_ref:current.asset})});}
      current=null;return route.fulfill({status:204,headers:priv});
    }
    if(u.pathname==='/account/social/peer-avatar/'+self)
      return current?route.fulfill({headers:{...priv,'Content-Type':'application/json'},body:JSON.stringify({kind:current.kind,asset_ref:current.asset})}):route.fulfill({status:404,headers:priv});
    if(current&&u.pathname==='/account/social/peer-avatar/'+self+'/'+current.asset+'/original'){reads.push('original');
      return route.fulfill({headers:{...priv,'Content-Type':current.kind==='photo'?'image/jpeg':'image/gif'},body:current.bytes});}
    if(current?.kind==='uploaded_gif'&&u.pathname==='/account/social/peer-avatar/'+self+'/'+current.asset+'/still'){reads.push('still');
      return route.fulfill({headers:{...priv,'Content-Type':'image/jpeg'},body:stillJpeg});}
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<main><section data-evercraft-profile-account></section></main>
      <script type="module">
      import {mountPeerAvatarShare} from './peer-avatar-share.mjs';
      const call=(path,init={})=>fetch(path,{cache:'no-store',credentials:'omit',...init});
      window.lifetime=new AbortController();
      window.control=mountPeerAvatarShare({enabled:true,signal:lifetime.signal,
        container:document.querySelector('[data-evercraft-profile-account]'),
        request:({method,headers,body,signal})=>call('/account/social/peer-avatar',{method,headers,body,signal}),
        readOwn:async({signal})=>{const r=await call('/account/social/peer-avatar/${self}',{signal});return r.status===404?null:r.json();},
        ownPhoto:async(asset,{signal,still})=>(await call('/account/social/peer-avatar/${self}/'+asset+'/'+(still?'still':'original'),{signal})).blob()});
      </script>`});
  });
  const p=await ctx.newPage();await p.goto('https://avatar-fixture.invalid/');
  await p.getByText('Profile photo for friends',{exact:true}).waitFor();
  await p.getByText('Not shared. Friends see your initials.',{exact:true}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Stop sharing'}).isVisible(),false);
  assert.equal(await p.getByRole('button',{name:'Share with friends'}).isDisabled(),true);
  const png=Buffer.from(await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=2400;c.height=1600;const g=c.getContext('2d');
    const gr=g.createLinearGradient(0,0,2400,1600);gr.addColorStop(0,'teal');gr.addColorStop(1,'orange');
    g.fillStyle=gr;g.fillRect(0,0,2400,1600);return c.toDataURL('image/png').split(',')[1];
  }),'base64');
  await p.locator('input[type=file]').setInputFiles({name:'camera-private.png',mimeType:'image/png',buffer:png});
  const preview=p.getByRole('img',{name:'Profile photo preview'});
  await preview.waitFor();
  assert.deepEqual(await preview.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight];}),[512,512]);
  await p.getByText('Only you see this preview until you share it with friends.',{exact:true}).waitFor();
  assert.equal(writes.length,0,'choosing and previewing sends nothing');
  // Animated picture (Dot #44 7610206417): bounded on the phone, previewed, sent unchanged only on confirm.
  const tooBig=syntheticGif({width:600,height:40,palette:[[1,2,3],[4,5,6]],frames:[{pixels:fill(600,40,()=>0)}]});
  const tooLong=syntheticGif({width:16,height:16,palette:[[1,2,3],[4,5,6]],frames:Array.from({length:61},(_,k)=>({pixels:fill(16,16,()=>k&1)}))});
  // Within 512 × 512 and 60 frames but over the writer's 512 KiB source cap (and under the old 1 MiB one).
  let seed=12345;const noise=()=>{seed=(seed*1103515245+12345)>>>0;return (seed>>>16)&3;};
  const tooHeavy=syntheticGif({width:512,height:512,palette:[[1,2,3],[4,5,6],[7,8,9],[10,11,12]],frames:[0,1].map(()=>({pixels:fill(512,512,noise)}))});
  assert.ok(tooHeavy.length>512*1024&&tooHeavy.length<=1024*1024,'byte-bound fixture is between the new and the old cap');
  for(const buffer of [tooBig,tooLong,tooHeavy]){
    await p.locator('input[type=file]').setInputFiles({name:'party.gif',mimeType:'image/gif',buffer});
    await p.getByText('This GIF is too large. Use one up to 512 × 512 px, 60 frames and 512 KB.',{exact:true}).waitFor();
    assert.equal(await p.getByRole('button',{name:'Share with friends'}).isDisabled(),true);
  }
  await p.locator('input[type=file]').setInputFiles({name:'party.gif',mimeType:'image/gif',buffer:blinking().subarray(0,200)});
  await p.getByText('This GIF could not be read.',{exact:true}).waitFor();
  await p.locator('input[type=file]').setInputFiles({name:'flat.gif',mimeType:'image/gif',buffer:blinking({frames:1})});
  await preview.waitFor();
  assert.equal(await frames(preview),1,'control: a one-frame GIF does not register as animated');
  const anim=blinking();
  await p.locator('input[type=file]').setInputFiles({name:'party.gif',mimeType:'image/gif',buffer:anim});
  await preview.waitFor();
  await p.getByText('Only you see this preview until you share it with friends.',{exact:true}).waitFor();
  if(reduced)assert.equal(await frames(preview),1,'Reduced Motion: the GIF preview is a still');
  else assert.ok(await frames(preview)>1,'the GIF preview animates');
  assert.equal(writes.length,0,'choosing and previewing a GIF sends nothing');
  if(reduced){
    await p.getByRole('button',{name:'Share with friends'}).tap();
    await p.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
    assert.equal(writes[0].headers['content-type'],'image/gif');
    assert.ok(writes[0].body.equals(anim),'the picked GIF bytes are sent unchanged; the Worker canonicalizes them');
    const seenGif=p.getByRole('img',{name:'Photo your friends see'});await seenGif.waitFor();
    assert.equal(await frames(seenGif,4),1);
    assert.deepEqual(reads,['still'],'Reduced Motion reads only the server still');
    await p.getByRole('button',{name:'Stop sharing'}).tap();
    await p.getByText('Stopped sharing. Friends see your initials.',{exact:true}).waitFor();
    assert.equal(writes[1].method,'DELETE');
    await ctx.close();return;
  }
  await p.getByRole('button',{name:'Share with friends'}).tap();
  await p.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  assert.equal(writes.length,1);
  assert.equal(writes[0].headers['content-type'],'image/gif');
  assert.ok(writes[0].body.equals(anim));
  const seenGif=p.getByRole('img',{name:'Photo your friends see'});await seenGif.waitFor();
  assert.ok(await frames(seenGif)>1,'the shared animation plays for the owner too');
  assert.deepEqual(reads,['original']);
  writes.length=0;
  // Only a photo picked here can be shared; there is no path to the device-local profile photo.
  assert.equal(await p.getByRole('button',{name:'Use my profile photo'}).count(),0);
  await p.locator('input[type=file]').setInputFiles({name:'camera-private.png',mimeType:'image/png',buffer:png});
  await preview.waitFor();
  assert.equal(writes.length,0);
  await p.getByRole('button',{name:'Share with friends'}).tap();
  await p.getByText('Shared with friends. Only your friends can see it.',{exact:true}).waitFor();
  assert.equal(writes.length,1);
  assert.equal(writes[0].method,'PUT');
  assert.equal(writes[0].headers['x-evercraft-share-avatar'],'yes');
  assert.equal(writes[0].headers['content-type'],'image/jpeg');
  assert.equal(writes[0].body.readUInt16BE(0),0xffd8);
  assert.ok(writes[0].body.length<=512*1024);
  const seen=p.getByRole('img',{name:'Photo your friends see'});
  await seen.waitFor();
  assert.match(await seen.getAttribute('src'),/^blob:/);
  assert.equal(await p.getByRole('img',{name:'Profile photo preview'}).isVisible(),false);
  await p.getByRole('button',{name:'Stop sharing'}).tap();
  await p.getByText('Stopped sharing. Friends see your initials.',{exact:true}).waitFor();
  assert.equal(writes.length,2);
  assert.equal(writes[1].method,'DELETE');
  assert.equal(writes[1].headers['x-evercraft-share-avatar'],'yes');
  assert.equal(writes[1].body,null);
  assert.equal(await seen.isVisible(),false);
  await p.evaluate(()=>lifetime.abort());
  assert.equal(await p.locator('input[type=file]').count(),0);
  await ctx.close();
  };
  await surface(false);
  reads.length=0;
  await surface(true);

  // 2. Friends and Messages lists render a friend's shared avatar, keep initials otherwise.
  const lists=await browser.newContext({...devices['iPhone 13']});
  const grants={};
  const photo=Buffer.from(await (await browser.newPage()).evaluate(()=>{const c=document.createElement('canvas');c.width=64;c.height=64;c.getContext('2d').fillRect(0,0,64,64);return c.toDataURL('image/jpeg').split(',')[1];}),'base64');
  await serveModules(lists,'https://lists-fixture.invalid',async(route,u)=>{
    const m=/^\/account\/social\/peer-avatar\/([0-9a-f-]{36})(?:\/([0-9a-f-]{36})\/original)?$/.exec(u.pathname);
    if(m){
      if(!m[2])grants[m[1]]=(grants[m[1]]||0)+1;
      if(m[1]!==friendA)return route.fulfill({status:404,headers:priv});
      return m[2]?route.fulfill({headers:{...priv,'Content-Type':'image/jpeg'},body:photo})
        :route.fulfill({headers:{...priv,'Content-Type':'application/json'},body:JSON.stringify({kind:'photo',asset_ref:assetFor(9)})});
    }
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<div id="friends"></div><div id="inbox"></div>
      <script type="module">
      import {bindListAvatars} from './list-avatars.mjs';
      const get=async(url,signal)=>{const r=await fetch(url,{signal,cache:'no-store'});if(!r.ok)return null;return url.split('/').length>5?r.blob():r.json();};
      window.lifetime=new AbortController();
      const services={getGrant:(peer,{signal})=>get('/account/social/peer-avatar/'+peer,signal),
        fetchPhoto:(peer,asset,{signal})=>get('/account/social/peer-avatar/'+peer+'/'+asset+'/original',signal)};
      const row=(parent,peer,name,cls)=>{const s=document.createElement('span');s.className=cls;s.textContent=name;
        s.dataset.friendAvatar=name;s.dataset.friendAvatarPeer=peer;parent.append(s);return s;};
      window.render=()=>{for(const host of [friends,inbox])host.replaceChildren();
        row(friends,'${friendA}','AL','social-avatar social-avatar-small');row(friends,'${friendB}','BE','social-avatar social-avatar-small');
        row(inbox,'${friendA}','AL','social-avatar social-inbox-avatar');row(inbox,'not-a-peer','ZZ','social-avatar social-inbox-avatar');};
      render();
      window.bound=[bindListAvatars({root:friends,enabled:true,signal:lifetime.signal,...services}),bindListAvatars({root:inbox,enabled:true,signal:lifetime.signal,...services})];
      </script>`});
  });
  const l=await lists.newPage();await l.goto('https://lists-fixture.invalid/');
  await l.waitForFunction(()=>document.querySelectorAll('img.peer-avatar-media').length===2);
  const state=()=>l.evaluate(()=>[...document.querySelectorAll('[data-friend-avatar]')].map(s=>s.querySelector('img')?'img':s.textContent));
  assert.deepEqual(await state(),['img','BE','img','ZZ']);
  assert.deepEqual(grants,{[friendA]:2,[friendB]:1},'one grant read per peer per list; malformed ids are never requested');
  await l.evaluate(()=>render());
  await l.waitForFunction(()=>document.querySelectorAll('img.peer-avatar-media').length===2);
  assert.deepEqual(grants,{[friendA]:2,[friendB]:1},'re-rendering rows reuses the verified view');
  await l.evaluate(()=>lifetime.abort());
  assert.deepEqual(await state(),['AL','BE','AL','ZZ']);
  await lists.close();
  console.log('Dummy phone: choosing and previewing send nothing; Share with friends sends one confirmed JPEG or the picked GIF (animated preview, still under Reduced Motion, bounds refused); Stop sharing sends an empty DELETE; Friends and Messages rows show a shared friend avatar and fall back to initials.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
