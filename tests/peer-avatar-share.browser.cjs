const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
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
  const ctx=await browser.newContext({...devices['iPhone 13']});
  let current=null,serial=0;const writes=[];
  await serveModules(ctx,'https://avatar-fixture.invalid',async(route,u)=>{
    const q=route.request();
    if(u.pathname==='/account/social/peer-avatar'){
      writes.push({method:q.method(),headers:q.headers(),body:q.postDataBuffer()});
      if(q.method()==='PUT'){current={asset:assetFor(++serial),bytes:q.postDataBuffer()};
        return route.fulfill({status:200,headers:{...priv,'Content-Type':'application/json'},body:JSON.stringify({kind:'photo',asset_ref:current.asset})});}
      current=null;return route.fulfill({status:204,headers:priv});
    }
    if(u.pathname==='/account/social/peer-avatar/'+self)
      return current?route.fulfill({headers:{...priv,'Content-Type':'application/json'},body:JSON.stringify({kind:'photo',asset_ref:current.asset})}):route.fulfill({status:404,headers:priv});
    if(current&&u.pathname==='/account/social/peer-avatar/'+self+'/'+current.asset+'/original')
      return route.fulfill({headers:{...priv,'Content-Type':'image/jpeg'},body:current.bytes});
    if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:`<main><section data-evercraft-profile-account></section></main>
      <script type="module">
      import {mountPeerAvatarShare} from './peer-avatar-share.mjs';
      const call=(path,init={})=>fetch(path,{cache:'no-store',credentials:'omit',...init});
      window.lifetime=new AbortController();
      window.localProfilePhoto=null;
      window.control=mountPeerAvatarShare({enabled:true,signal:lifetime.signal,
        container:document.querySelector('[data-evercraft-profile-account]'),
        request:({method,headers,body,signal})=>call('/account/social/peer-avatar',{method,headers,body,signal}),
        readOwn:async({signal})=>{const r=await call('/account/social/peer-avatar/${self}',{signal});return r.status===404?null:r.json();},
        ownPhoto:async(asset,{signal})=>(await call('/account/social/peer-avatar/${self}/'+asset+'/original',{signal})).blob(),
        localPhoto:async()=>window.localProfilePhoto});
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
  const gif=Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==','base64');
  await p.locator('input[type=file]').setInputFiles({name:'party.gif',mimeType:'image/gif',buffer:gif});
  await p.getByText('Animated GIFs can’t be shared as your profile photo yet. Choose a still photo.',{exact:true}).waitFor();
  assert.equal(await p.getByRole('button',{name:'Share with friends'}).isDisabled(),true);
  // The photo already on this device's profile can be used, still only after confirm.
  await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=300;c.height=300;c.getContext('2d').fillRect(0,0,300,300);
    window.localProfilePhoto=await new Promise(r=>c.toBlob(r,'image/png'));});
  await p.getByRole('button',{name:'Use my profile photo'}).tap();
  await preview.waitFor();
  assert.deepEqual(await preview.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight];}),[300,300]);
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
  console.log('Dummy phone: choosing and previewing send nothing; Share with friends sends one confirmed static JPEG; Stop sharing sends an empty DELETE; Friends and Messages rows show a shared friend avatar and fall back to initials.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
