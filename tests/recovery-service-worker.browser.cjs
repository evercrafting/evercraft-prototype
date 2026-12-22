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
let requests=0;const missing=new Set();
const server=http.createServer((req,res)=>{
 requests++;const p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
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
  await context.setOffline(true);await page.reload();await page.getByRole('heading',{name:'Recovery drill Gandalf',exact:true}).waitFor();assert.equal(await page.evaluate(()=>localStorage.ec5),data);await context.setOffline(false);
  const rescued=variant('qa-restored',false);served=rescued;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update()});
  // Let normal client activation occur, or close the outgoing window after the
  // verified rescue has fully installed. Neither path clears browser storage.
  await page.waitForFunction(v=>caches.has(v),rescued.version,{timeout:90000});
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return r.waiting?.state==='installed'||(!r.installing&&r.active?.state==='activated')},null,{timeout:90000});
  await page.close();page=await context.newPage();page.setDefaultTimeout(90000);await page.goto(url+'/#/decks');
  await page.waitForFunction(v=>document.querySelector('meta[name="evercraft-shell-version"]')?.content===v,rescued.version,{timeout:90000});
  await page.getByRole('heading',{name:'Recovery drill Gandalf',exact:true}).waitFor();assert.equal(await version(),rescued.version);assert.equal(await page.evaluate(()=>localStorage.ec5),data);
  console.log('PASS real Chromium service worker: corrupt candidate rejected, offline returning deck retained, verified rescue activated without clearing storage. Loopback fixture only.');
  await context.close();
 }finally{await browser?.close();await close(server);}
})().catch(e=>{console.error(e);process.exitCode=1});
