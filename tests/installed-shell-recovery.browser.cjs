// Isolated real-browser rollback rehearsal: two pinned immutable source trees,
// deliberate corruption of a single precache response, no real account or deck.
const assert=require('node:assert/strict');
const http=require('node:http');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {createHash}=require('node:crypto');
const {runInNewContext}=require('node:vm');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {localDenyProxy}=require('./support/profile-deny-proxy.cjs');
const scope='/evercraft-prototype/',proof=scope+'__recovery-proof.html';
const engine=process.env.EVERCRAFT_QA_ENGINE||'chromium';
const sha=body=>createHash('sha256').update(body).digest('hex');
const media={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
function snapshot(root){
  assert(root,'one pinned root is missing');
  const worker=readFileSync(resolve(root,'sw.js'));
  const {version,assets}=runInNewContext(worker.toString()+'\n;({version:V,assets:Array.from(SHELL)})',{self:{addEventListener(){}}});
  assert.match(version,/^ec5\.0\.release-/);
  const files=new Map([['sw.js',worker]]);
  for(const asset of assets){
    const path=new URL(asset,'http://fixture.invalid'+scope).pathname.slice(scope.length)||'index.html';
    assert(!path.includes('..')&&!path.startsWith('/'));
    if(!files.has(path))files.set(path,readFileSync(resolve(root,path)));
  }
  const app=assets.find(a=>a.startsWith('app.js?'));assert(app);
  return {version,files,assets:Array.from(assets),app,appHash:sha(files.get('app.js')),indexHash:sha(files.get('index.html'))};
}
async function main(){
  const old=snapshot(process.env.EC_RECOVERY_PRIOR_ROOT);
  const next=snapshot(process.env.EC_RECOVERY_NEXT_ROOT||process.cwd());
  assert.notEqual(old.version,next.version,'need distinct pinned worker revisions');
  let active=old,bad=false,corruptReads=0,server,browser,deny;
  const fixture=JSON.stringify({decks:{'qa-recovery':{id:'qa-recovery',name:'Disposable recovery deck',cards:{swamp:1},notes:[{text:'preserve this fixture'}],pr:{},cmd:[]},'qa-private-copy':{id:'qa-private-copy',name:'Disposable private restore',visibility:'private',restoreFingerprint:'synthetic-fingerprint',cards:{'gandalf-the-white':1,'sol-ring':1,plains:30},cmd:['gandalf-the-white'],pr:{'sol-ring':{id:'1abcafa9-0f27-482f-95a9-24520f0106b8',set:'fic',cn:'359',finish:'foil'}},restoredCoverMetadata:{s:'sol-ring',printingId:'22345678-1234-1234-1234-123456789012'},notes:[{text:'retain imported history'}]}}});
  try{
    server=http.createServer((req,res)=>{
      const url=new URL(req.url,'http://127.0.0.1');
      if(req.method!=='GET'||!url.pathname.startsWith(scope)){res.writeHead(404).end();return;}
      if(url.pathname===proof){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>Isolated recovery proof</title>');return;}
      const path=url.pathname.slice(scope.length)||'index.html';
      const bytes=active.files.get(path);
      if(!bytes){res.writeHead(404).end();return;}
      const body=bad&&path==='app.js'?(corruptReads++,Buffer.concat([bytes,Buffer.from('\n/* deliberate corrupted response */')])):bytes;
      const ext=path.slice(path.lastIndexOf('.'));
      res.writeHead(200,{'Content-Type':media[ext]||'application/octet-stream','Cache-Control':'no-cache','Content-Length':body.length});
      res.end(body);
    });
    await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
    const origin='http://127.0.0.1:'+server.address().port,base=origin+scope;
    deny=await localDenyProxy();deny.allowLoopback(origin);
    browser=await (engine==='webkit'?webkit.launch({proxy:deny.proxy,executablePath:process.env.WEBKIT_BIN}):chromium.launch({proxy:deny.proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}));
    const ctx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],serviceWorkers:'allow'});
    let page=await ctx.newPage();
    await page.goto(origin+proof);
    await page.evaluate(async({fixture})=>{
      localStorage.setItem('ec5',fixture);
      await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
      await navigator.serviceWorker.ready;
    },{fixture});
    async function version(wanted){
      await page.waitForFunction(async wanted=>{
        if(!navigator.serviceWorker.controller)return false;
        return await new Promise(ok=>{
          const channel=new MessageChannel(),timer=setTimeout(()=>ok(false),1500);
          channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();ok(e.data===wanted);};
          navigator.serviceWorker.controller.postMessage({type:'shell-version'},[channel.port2]);
        });
      },wanted,{timeout:30000});
    }
    async function verify(snapshot){
      const result=await page.evaluate(async({version,app,assets,base})=>{
        const cache=await caches.open(version),keys=new Set((await cache.keys()).map(r=>r.url));
        async function digest(path){
          const res=await cache.match(new URL(path,base).href);
          if(!res)return null;
          return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await res.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
        }
        return {all:assets.every(a=>keys.has(new URL(a,base).href)),app:await digest(app),index:await digest('index.html'),deck:localStorage.getItem('ec5')};
      },{version:snapshot.version,app:snapshot.app,assets:snapshot.assets,base});
      assert.deepEqual(result,{all:true,app:snapshot.appHash,index:snapshot.indexHash,deck:fixture});
    }
    async function update(){
      return page.evaluate(async()=>{
        const reg=await navigator.serviceWorker.getRegistration();
        return new Promise((done,fail)=>{
          const timer=setTimeout(()=>fail(Error('waiting for updated worker state')),30000);
          const watch=()=>{
            const sw=reg.installing||reg.waiting;
            if(!sw)return;
            const state=()=>{
              if(['installed','redundant','activated'].includes(sw.state)){
                clearTimeout(timer);done(sw.state);
              }
            };
            sw.addEventListener('statechange',state);state();
          };
          reg.addEventListener('updatefound',watch,{once:true});
          reg.update().then(watch).catch(e=>{clearTimeout(timer);fail(e)});
        });
      });
    }
    async function handoff(from,to,outgoing=null){
      // Actual waiting-worker handshake: single disposable client, explicit
      // readiness confirmation, then fresh navigation for exact new snapshot.
      await page.evaluate(async({from,to})=>{
        const reg=await navigator.serviceWorker.getRegistration();
        if(!reg.waiting)throw Error('no waiting verified worker');
        await new Promise((ok,fail)=>{
          const channel=new MessageChannel(),timer=setTimeout(()=>fail(Error('handoff timed out')),10000);
          channel.port1.onmessage=e=>{
            if(e.data?.type==='shell-update-confirm')channel.port1.postMessage({type:'shell-update-decision',ready:true});
            if(e.data?.type==='shell-update-finished'){clearTimeout(timer);ok();}
          };
          reg.waiting.postMessage({type:'shell-update-prepare',from,to},[channel.port2]);
        });
      },{from,to});
      await version(to);
      if(outgoing){
        const module='installed-social/pages-client-messaging.mjs';
        const bytes=outgoing.files.get(module);
        assert(bytes,'prior exact Social module missing from artifact');
        const observed=await page.evaluate(async module=>{
          const r=await fetch(module,{cache:'no-cache'});
          if(!r.ok)throw Error('pinned prior module unavailable');
          const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
          // The server serves the module path even for new query strings;
          // the outgoing client may not fetch an unpinned version of it.
          let denied=false;
          try{denied=!(await fetch(module+'?ec-recovery-unpinned=1',{cache:'no-cache'})).ok;}catch{denied=true;}
          return {hash,denied};
        },module);
        assert.deepEqual(observed,{hash:sha(bytes),denied:true},'old open client must stay on its exact module snapshot');
      }
      await page.reload({waitUntil:'domcontentloaded'});
      await version(to);
    }
    await version(old.version);await verify(old);
    console.log(engine+' prior exact artifact active; disposable deck retained');
    active=next;bad=true;
    assert.equal(await update(),'redundant','bad app bytes must reject the new shell');
    assert(corruptReads>0,'corruption must reach the browser');
    await page.waitForFunction(async v=>!await caches.has(v),next.version,{timeout:30000});
    await version(old.version);await verify(old);
    console.log(engine+' corrupted artifact rejected; prior active cache and deck retained');
    bad=false;
    assert.equal(await update(),'installed');
    await handoff(old.version,next.version,old);await verify(next);
    console.log(engine+' corrected exact artifact active; disposable deck retained');
    active=old;
    assert.equal(await update(),'installed');
    await handoff(next.version,old.version);await verify(old);
    console.log(engine+' exact prior artifact restored; full cached shell and deck retained');
  }finally{
    await browser?.close();
    await deny?.close();
    if(server)await new Promise(ok=>{server.close(ok);server.closeAllConnections()});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
