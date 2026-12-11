const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
// Dummy fixture only (#44 7610206417): Friends/Messages rows must never resurrect a stale friend picture.
// - a row that left the screen re-reads the grant before showing anything when it comes back;
// - a forgotten peer's queued and in-flight work is cancelled;
// - a recycled row (same element, different friend) needs a new grant;
// - an explicit authorization denial erases; a transient failure keeps the last verified picture.
const id=n=>'60000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(2),B=id(3),C=id(4);
const assetFor=n=>'70000000-0000-4000-8000-'+String(n).padStart(12,'0');
const priv={'Cache-Control':'private, no-store'};
const only=process.env.ONLY; // run one scenario (failing-before evidence)

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  const jpegOf=async color=>Buffer.from(await (await browser.newPage()).evaluate(c=>{const k=document.createElement('canvas');k.width=k.height=64;
    const g=k.getContext('2d');g.fillStyle=c;g.fillRect(0,0,64,64);return k.toDataURL('image/jpeg').split(',')[1];},color),'base64');
  const photos={[A]:await jpegOf('#c22'),[B]:await jpegOf('#22c'),[C]:await jpegOf('#2a2')};
  const fixture=async({concurrency=3}={})=>{
    const ctx=await browser.newContext({...devices['iPhone 13']});
    const server={share:{[A]:true,[B]:true,[C]:true},deny:{},hold:{},grants:{},images:{}};
    await ctx.route('https://reentry-fixture.invalid/**',async route=>{
      const u=new URL(route.request().url());
      const m=/^\/account\/social\/peer-avatar\/([0-9a-f-]{36})(?:\/([0-9a-f-]{36})\/original)?$/.exec(u.pathname);
      if(m){
        const [,peer,asset]=m;
        const bucket=asset?server.images:server.grants;bucket[peer]=(bucket[peer]||0)+1;
        if(!asset&&server.hold[peer])await server.hold[peer];
        if(server.deny[peer])return route.fulfill({status:server.deny[peer],headers:priv});
        if(!server.share[peer])return route.fulfill({status:404,headers:priv});
        return asset?route.fulfill({headers:{...priv,'Content-Type':'image/jpeg'},body:photos[peer]})
          :route.fulfill({headers:{...priv,'Content-Type':'application/json'},body:JSON.stringify({kind:'photo',asset_ref:assetFor(parseInt(peer.slice(-2),10))})});
      }
      if(u.pathname.endsWith('.mjs'))return route.fulfill({contentType:'application/javascript',
        body:await fs.readFile(path.join(__dirname,'../installed-social/installed-ui',path.basename(u.pathname)),'utf8')});
      if(u.pathname!=='/')return route.fulfill({status:404});
      return route.fulfill({contentType:'text/html',body:`<!doctype html><body style="margin:0">
        <div id="friends"></div>
        <script type="module">
        import {bindListAvatars} from './list-avatars.mjs';
        // Like the broker: 401/403 are thrown with their status; other failures are thrown too; 404 is no grant.
        const get=async(url,signal)=>{const r=await fetch(url,{signal,cache:'no-store'});
          if(r.status===404)return null;if(!r.ok)throw Object.assign(Error('avatar '+r.status),{status:r.status});
          return url.split('/').length>5?r.blob():r.json();};
        window.lifetime=new AbortController();
        const services={getGrant:(peer,{signal})=>get('/account/social/peer-avatar/'+peer,signal),
          fetchPhoto:(peer,asset,{signal})=>get('/account/social/peer-avatar/'+peer+'/'+asset+'/original',signal)};
        const row=(peer,name,top)=>{const s=document.createElement('span');s.className='social-avatar';s.textContent=name;
          s.style.cssText='display:block;width:40px;height:40px;position:absolute;left:0;top:'+top+'px';
          s.dataset.friendAvatar=name;s.dataset.friendAvatarPeer=peer;return s;};
        window.render=peers=>{const spacer=document.createElement('div');spacer.style.cssText='height:4000px';
          friends.replaceChildren(spacer,...peers.map(([peer,name,top])=>row(peer,name,top)));};
        render([['${A}','AL',0],['${B}','BE',3600],['${C}','CE',60]]);
        window.bound=bindListAvatars({root:friends,enabled:true,signal:lifetime.signal,concurrency:${concurrency},...services});
        </script>`});
    });
    const page=await ctx.newPage();await page.goto('https://reentry-fixture.invalid/');
    const slot=peer=>page.locator('[data-friend-avatar-peer="'+peer+'"]').first();
    const shows=async peer=>(await slot(peer).evaluate(s=>s.querySelector('img')?'img':s.textContent));
    const until=async(fn,what,ms=4000)=>{const end=Date.now()+ms;for(;;){if(await fn())return;if(Date.now()>end)assert.fail('timed out: '+what);await page.waitForTimeout(40);}};
    return {ctx,page,server,slot,shows,until};
  };

  // 1. Offscreen re-entry: scroll away, the other account stops sharing / unfriends, scroll back without reopening.
  if(!only||only==='1'){
    const {ctx,page,server,shows,until}=await fixture();
    await until(async()=>await shows(A)==='img'&&await shows(C)==='img','A and C shown');
    assert.equal(await shows(B),'BE','B is far below: never fetched yet');
    assert.equal(server.grants[B],undefined);
    await page.evaluate(()=>scrollTo(0,3300));
    await until(async()=>await shows(B)==='img','B shown after scrolling down');
    // While A is off screen its picture is no longer kept around to be resurrected.
    await until(async()=>await shows(A)==='AL','A erased while off screen');
    const before={...server.grants};
    server.share[A]=false;           // the other account stopped sharing (the server answers 404 for the grant)
    await page.evaluate(()=>scrollTo(0,0));
    // At no point after coming back may A show the old picture: watch the slot synchronously from now on.
    await page.evaluate(peer=>{window.flash=false;const s=document.querySelector('[data-friend-avatar-peer="'+peer+'"]');
      new MutationObserver(()=>{if(s.querySelector('img'))window.flash=true;}).observe(s,{childList:true,subtree:true});
      if(s.querySelector('img'))window.flash=true;},A);
    await until(async()=>(server.grants[A]||0)>(before[A]||0),'A grant re-read on re-entry');
    await page.waitForTimeout(300);
    assert.equal(await shows(A),'AL','stopped sharing while off screen: initials on return');
    assert.equal(await page.evaluate(()=>window.flash),false,'the stale picture never reappeared');
    // C (next to A) also left and came back: re-read too, still shared, so its picture returns.
    await until(async()=>await shows(C)==='img','C shown again after its new grant');
    assert.ok(server.grants[C]>before[C]);
    // A shares again while off screen: on return a new grant read and the new picture.
    await page.evaluate(()=>scrollTo(0,3300));await until(async()=>await shows(B)==='img','B again');
    server.share[A]=true;const imgs=server.images[A]||0;
    await page.evaluate(()=>scrollTo(0,0));
    await until(async()=>await shows(A)==='img','A shown again after a new grant');
    assert.ok((server.images[A]||0)>imgs);
    await ctx.close();
  }

  // 2. Explicit denial erases; transient failure keeps the verified picture (on-screen revalidate).
  if(!only||only==='2'){
    const {ctx,page,server,shows,until}=await fixture();
    await until(async()=>await shows(A)==='img'&&await shows(C)==='img','A and C shown');
    server.deny[C]=503;server.deny[A]=403;
    const g={...server.grants};
    await page.evaluate(()=>bound.revalidate());
    await until(async()=>server.grants[A]>g[A]&&server.grants[C]>g[C],'both revalidated');
    await page.waitForTimeout(300);
    assert.equal(await shows(A),'AL','403 thrown by the grant read erases');
    assert.equal(await shows(C),'img','503 is transient: keep the last verified picture');
    server.deny[C]=401;await page.evaluate(()=>bound.revalidate());
    await until(async()=>await shows(C)==='CE','401 thrown by the grant read erases');
    await ctx.close();
  }

  // 3. A forgotten peer's queued and in-flight work is cancelled (one at a time so A queues behind C).
  if(!only||only==='3'){
    const {ctx,page,server,shows,until}=await fixture({concurrency:1});
    await until(async()=>await shows(A)==='img'&&await shows(C)==='img','A and C shown');
    let releaseA,releaseC;
    server.hold[A]=new Promise(r=>releaseA=r);server.hold[C]=new Promise(r=>releaseC=r);
    // Fresh list: A in flight (held), C queued behind it.
    await page.evaluate(()=>bound.refresh());
    await until(async()=>server.grants[A]===2,'A grant in flight');
    const imgsA=server.images[A]||0,grantsC=server.grants[C];
    // Both leave the server's list before anything resolves.
    await page.evaluate(peer=>render([[peer,'BE',3600]]),B);
    releaseA();await page.waitForTimeout(400);
    assert.equal(server.grants[C],grantsC,'the queued read for a forgotten peer never starts');
    assert.equal(server.images[A]||0,imgsA,'an in-flight read for a forgotten peer fetches no picture');
    releaseC();
    // They come back: a fresh authorized read each.
    await page.evaluate(([a,c,b])=>render([[a,'AL',0],[b,'BE',3600],[c,'CE',60]]),[A,C,B]);
    await until(async()=>await shows(A)==='img'&&await shows(C)==='img','returned rows read afresh');
    await ctx.close();
  }

  // 4. A recycled row (same element now for another friend) needs a new grant; it never shows the old friend.
  if(!only||only==='4'){
    const {ctx,page,server,shows,until}=await fixture();
    await until(async()=>await shows(A)==='img'&&await shows(C)==='img','A and C shown');
    const gC=server.grants[C];
    server.share[C]=false;          // C stopped sharing; the cached C picture must not be reused in the recycled row
    await page.evaluate(([a,c])=>{const s=document.querySelector('[data-friend-avatar-peer="'+a+'"]');
      window.recycled=s;s.dataset.friendAvatar='CE';s.dataset.friendAvatarPeer=c;},[A,C]);
    await until(async()=>server.grants[C]>gC,'recycled row asks for a new grant');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(()=>recycled.querySelector('img')?'img':recycled.textContent),'CE','no old picture of A, no stale picture of C');
    await ctx.close();
  }
  console.log('Dummy rows: a row coming back on screen re-reads the grant before showing a picture; forgotten peers cancel queued and in-flight reads; recycled rows need a new grant; 401/403 erase, 503 keeps the verified picture.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
