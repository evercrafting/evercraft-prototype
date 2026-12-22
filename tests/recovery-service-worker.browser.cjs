// Real service-worker install/reject/recover on a loopback origin. No production
// accounts or requests. Synthetic versions vary only in the shell label; the
// real app shell, worker, integrity checks and installed cache are exercised.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {createHash}=require('node:crypto');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
// The disposable CI runner launches this test in a network namespace with
// only loopback. Refuse to execute if it is not isolated, including SW fetches.
assert.equal(process.platform,'linux');
assert.deepEqual(fs.readFileSync('/proc/net/dev','utf8').split('\n').slice(2).filter(l=>l.includes(':')).map(l=>l.split(':')[0].trim()),['lo'],'Only namespace-local loopback is admitted');
const root=process.cwd(),original=fs.readFileSync(path.join(root,'sw.js'),'utf8'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const stable=/<meta name="evercraft-shell-version" content="([^"]+)"/.exec(html)[1];
assert(original.includes("var V='"+stable+"'"));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.bin':'application/octet-stream'};
const variant=(suffix,bad)=>{
 const version=stable+'-'+suffix;
 const index=html.replace('content="'+stable+'"','content="'+version+'"');
 const digest='sha256-'+createHash('sha256').update(index).digest('base64');
 const worker=original.replace("var V='"+stable+"'","var V='"+version+"'")
 .replace(/("(?:\.\/|index\.html)": ")sha256-[^"]+(")/g,(_,a,b)=>a+digest+b);
 return {version,index,worker,bad};
};
let served={version:stable,index:html,worker:original,bad:false};
let requests=0;const missing=new Set(),servedRequests=new Map();
const server=http.createServer((req,res)=>{
 requests++;const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const key=served.version+':'+p;servedRequests.set(key,(servedRequests.get(key)||0)+1);
 const file=path.resolve(root,'.'+p),headers={'Cache-Control':'no-cache','Content-Type':mime[path.extname(p)]||'application/octet-stream'};
 if(req.method!=='GET')return res.writeHead(405).end();
 if(p==='/'||p==='/index.html')return res.writeHead(200,{...headers,'Content-Type':'text/html'}).end(served.index);
 if(p==='/sw.js')return res.writeHead(200,headers).end(served.worker);
 if(p==='/app.js'&&served.bad)return res.writeHead(200,headers).end('/* intentionally corrupt app bytes; must fail SRI */');
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){missing.add(p);return res.writeHead(404).end();}
 res.writeHead(200,headers);fs.createReadStream(file).pipe(res);
});
const listen=s=>new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
const close=s=>new Promise(resolve=>s.close(resolve));
(async()=>{await listen(server);let browser;
 try{
  const url='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox','--disable-background-networking','--no-proxy-server']});
  const context=await browser.newContext({...devices['Pixel 7'],serviceWorkers:'allow',reducedMotion:'reduce'});
  // Kernel isolation is the network fence. Do not intercept browser requests:
  // service-worker installation must use native HTTP and native SRI checks.
  await context.addInitScript(({url})=>{if(location.origin!==url||window.top!==window)return;/* The production bootstrap is intentionally origin-bound; exercise only the local renderer on loopback. */window.__EC5_LOCAL_DECK_MODE=true;if(!localStorage.getItem('recovery-fixture')){localStorage.setItem('recovery-fixture','1');localStorage.ec5=JSON.stringify({decks:{gandalf:{id:'gandalf',name:'Recovery drill Gandalf',kind:'import',cmd:['gandalf-the-white'],cards:{'gandalf-the-white':1,plains:99},pr:{},cover:null,runs:[],plan:null,status:'complete',newAt:{},opened:1797897600000,created:1797897600000,edited:1797897600000,notes:[],tests:[],target:4}}});}},{url});
  let page=await context.newPage();page.setDefaultTimeout(90000);
  // Only synthetic fixture diagnostics; no external requests can leave this namespace.
  page.on('pageerror',e=>console.log('loopback page error:',e.message));
  page.on('response',r=>{if(r.status()>=400&&new URL(r.url()).origin===url)console.log('loopback HTTP',r.status(),new URL(r.url()).pathname);});
  await page.goto(url+'/#/decks');
  try{await page.getByRole('heading',{name:'Recovery drill Gandalf',exact:true}).waitFor()}catch(e){console.log('loopback state',await page.evaluate(()=>({route:location.hash,main:document.querySelector('main')?.className,hasDeck:localStorage.ec5?.includes('Recovery drill Gandalf'),headings:[...document.querySelectorAll('h1,h2,h3')].slice(0,8).map(x=>x.textContent)})));throw e}
  const version=()=>page.evaluate(()=>new Promise(resolve=>{const controller=navigator.serviceWorker.controller;if(!controller)return resolve(null);const c=new MessageChannel(),timer=setTimeout(()=>resolve(null),3000);c.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)};controller.postMessage({type:'shell-version'},[c.port2]);}));
  // Check the actual registration and worker state; no synthetic worker.
  const registered=await page.evaluate(async()=>{try{const r=await navigator.serviceWorker.register('sw.js',{updateViaCache:'none'});return {scope:r.scope,state:r.installing?.state||r.active?.state||r.waiting?.state||'none'}}catch(e){return {error:e.message}}});
  assert.equal(registered.scope,url+'/',JSON.stringify(registered));
  try{await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:90000})}catch(e){
   console.log('loopback SW diagnostic',JSON.stringify({requests,missing:[...missing],registration:await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return {installing:r?.installing?.state,waiting:r?.waiting?.state,active:r?.active?.state,caches:await caches.keys()}})}));throw e
  }assert.equal(await version(),stable);
  const data=await page.evaluate(()=>localStorage.ec5);assert(data.includes('Recovery drill Gandalf'));
  const broken=variant('qa-broken',true);served=broken;
  // Wait for the actual browser worker to reject installation, not a timer.
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;const result=new Promise((resolve,reject)=>{const deadline=setTimeout(()=>reject(Error('candidate install did not settle')),90000);const watch=w=>{if(!w)return;const done=()=>{if(['redundant','installed','activated'].includes(w.state)){clearTimeout(deadline);resolve(w.state)}};w.addEventListener('statechange',done);done()};r.addEventListener('updatefound',()=>watch(r.installing),{once:true});if(r.installing)watch(r.installing)});await r.update().catch(()=>{});if(await result!=='redundant')throw Error('corrupt candidate was admitted')});
  assert.equal(await version(),stable);assert.equal(await page.evaluate(v=>caches.has(v),broken.version),false);
  assert((servedRequests.get(broken.version+':/app.js')||0)>0,'corrupt asset was never requested');
  console.log('PASS candidate rejection: corrupt app.js requested, candidate discarded, old worker still active');
  await context.setOffline(true);await page.reload();await page.getByRole('heading',{name:'Recovery drill Gandalf',exact:true}).waitFor();assert.equal(await page.evaluate(()=>localStorage.ec5),data);
  console.log('PASS offline reopen: exact local storage bytes retained');
  // Change the served bytes BEFORE going online: the real app's online
  // listener may immediately check for updates, so never offer the broken
  // candidate during that race.
  const rescued=variant('qa-restored',false);served=rescued;
  await context.setOffline(false);
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update().catch(()=>{})});
  // A cache name can exist while installation is in progress. Require the
  // real worker's version handshake and an installed/activated state, never
  // count the old active worker or a partially populated cache as recovery.
  const received=async()=>{
   return page.evaluate(async()=>{
    const r=await navigator.serviceWorker.getRegistration();
    const ask=w=>new Promise(resolve=>{
     if(!w)return resolve(null);
     const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();resolve(null)},1000);
     ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data)};
     try{w.postMessage({type:'shell-version'},[ch.port2])}catch{clearTimeout(timer);resolve(null)}
    });
    return {active:await ask(r?.active),waiting:await ask(r?.waiting),installing:r?.installing?.state,
      activeState:r?.active?.state,waitingState:r?.waiting?.state,meta:document.querySelector('meta[name="evercraft-shell-version"]')?.content,caches:await caches.keys()};
   });
  };
  const until=async(predicate,label)=>{
   const end=Date.now()+90000;let last;
   while(Date.now()<end){
    try{last=await received();if(predicate(last))return last}catch(e){last={transient:e.message}}
    await new Promise(resolve=>setTimeout(resolve,400));
   }
   throw Error(label+': '+JSON.stringify({last,missing:[...missing],rescueWorkerRequests:servedRequests.get(rescued.version+':/sw.js'),rescueIndexRequests:servedRequests.get(rescued.version+':/index.html')}));
  };
  await until(s=>(s.waiting===rescued.version&&s.waitingState==='installed')||(s.active===rescued.version&&s.activeState==='activated'),'exact restored worker did not install');
  console.log('PASS verified rescue installed');
  // The recovery contract is a single cold reopen. Separately measure the
  // app's automatic in-place handshake (not a substitute for cold recovery);
  // this origin-bound fixture has no installed production authentication.
  // The last run confirmed the replacement was waiting after 90 seconds
  // without an in-place adoption. Do not claim that behavior is verified.
  const prior=await received();
  console.log('Before cold close:',JSON.stringify(prior));
  assert.equal(context.pages().length,1,'an extra controlled client could keep the previous worker alive');
  // A new navigation immediately after close can race the browser's native
  // activation task. Wait for the real replacement worker to report its own
  // version AND its native registration active/activated state with no waiting
  // worker. No skipWaiting, no unregister, no cache or user storage deletion.
  await page.close();
  let activeProof=null;
  for(let end=Date.now()+30000;Date.now()<end&&!activeProof;){
   for(const worker of context.serviceWorkers()){
    try{
     const state=await worker.evaluate(()=>({version:typeof V==='string'?V:null,
      active:self.registration.active?.state,waiting:self.registration.waiting?.state,installing:self.registration.installing?.state}));
     if(state.version===rescued.version&&state.active==='activated'&&!state.waiting&&!state.installing){activeProof=state;break}
    }catch{}
   }
   if(!activeProof)await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert(activeProof,'native browser did not activate the exact rescue after last app window closed');
  console.log('PASS exact rescue activated after one close',JSON.stringify(activeProof));
  page=await context.newPage();page.setDefaultTimeout(90000);await page.goto(url+'/#/decks');
  await page.waitForFunction(v=>document.querySelector('meta[name="evercraft-shell-version"]')?.content===v,rescued.version,{timeout:90000});
  await page.getByRole('heading',{name:'Recovery drill Gandalf',exact:true}).waitFor();assert.equal(await version(),rescued.version);assert.equal(await page.evaluate(()=>localStorage.ec5),data);
  console.log('PASS real Chromium service worker: corrupt candidate rejected, offline returning deck retained, verified rescue activated without clearing storage. Loopback fixture only.');
  await context.close();
 }finally{await browser?.close();await close(server);}
})().catch(e=>{console.error(e);process.exitCode=1});
