// Actual isolated worker + Cache Storage, exact static app bytes. No credentials,
// deck data, live sign-in, deployment or external catalog calls.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,webkit}=require('playwright');
const root=path.resolve(__dirname,'..');
const fixture='/account-sync-static-proof.html';
const modulePath='/account-sync/profile-contract.mjs';
const unknown='/account-sync/unpinned-proof.mjs';
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
let corrupt=false,unknownRequests=0;const missing=[];
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  res.setHeader('Cache-Control','no-cache');
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  if(url.pathname===fixture){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><title>Isolated static shell proof</title>');}
  if(url.pathname===unknown){unknownRequests++;res.writeHead(200,{'Content-Type':'text/javascript'});return res.end('export const unexpected=true;');}
  if(corrupt&&url.pathname===modulePath){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end('export const tampered=true;');}
  const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){missing.push(url.pathname);res.writeHead(404);return res.end();}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':fs.statSync(file).size});
  fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const engine=process.env.BROWSER==='webkit'?webkit:chromium;
  let browser;
  try{
    browser=await engine.launch({headless:true});
    const ctx=await browser.newContext({serviceWorkers:'allow'});
    await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const page=await ctx.newPage();
    await page.goto(origin+fixture);
    await page.evaluate(()=>navigator.serviceWorker.register('/sw.js'));
    try{await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:90000});}
    catch(error){console.error('Isolated static shell missing paths',missing);throw error;}
    const modules=fs.readdirSync(path.join(root,'account-sync')).filter(n=>n.endsWith('.mjs')).sort().map(n=>'/account-sync/'+n);
    const cacheName=await page.evaluate(async modulePath=>{
      for(const key of await caches.keys())if(await (await caches.open(key)).match(modulePath))return key;
      return null;
    },modulePath);
    assert.ok(cacheName,'the actual worker installed the verified account module cache');
    const cached=await page.evaluate(async ({cacheName,modules})=>{
      const cache=await caches.open(cacheName);
      return Promise.all(modules.map(async name=>({name,present:(await cache.match(name))?.ok===true})));
    },{cacheName,modules});
    assert.deepEqual(cached,modules.map(name=>({name,present:true})));
    // Fresh page has never loaded either module graph. The actual worker,
    // not the HTTP/module cache, supplies the static offline dependencies.
    await ctx.setOffline(true);
    const imported=await page.evaluate(async()=>{
      const [{connectInstalledAccountSync},{pagesClient},{createVerifiedInventoryReader}]=await Promise.all([
        import('/account-sync/installed-shell-bootstrap.mjs'),
        import('/installed-social/pages-client.mjs?v=social-session-recovery1'),
        import('/account-sync/inventory-reader.mjs')
      ]);
      return typeof connectInstalledAccountSync==='function'&&typeof pagesClient==='function'&&typeof createVerifiedInventoryReader==='function';
    });
    assert.equal(imported,true);
    await ctx.setOffline(false);
    // Even a public 200 for an unpinned module must not pass the installed
    // shell's executable allowlist. Simulate a missing cache + corrupted
    // known executable and require integrity enforcement on network fallback.
    const refused=await page.evaluate(async url=>{try{return !(await fetch(url)).ok;}catch{return true;}},unknown);
    assert.equal(refused,true);assert.equal(unknownRequests,0);
    assert.equal(await page.evaluate(async ({cacheName,modulePath})=>(await caches.open(cacheName)).delete(modulePath),{cacheName,modulePath}),true);
    corrupt=true;
    assert.equal(await page.evaluate(async url=>{try{return !(await fetch(url)).ok;}catch{return true;}},modulePath),true);
    const empty=await page.evaluate(async ({cacheName,modulePath})=>!(await (await caches.open(cacheName)).match(modulePath)),{cacheName,modulePath});
    assert.equal(empty,true,'bad executable was not cached');
    corrupt=false;
    assert.equal(await page.evaluate(async url=>(await fetch(url)).ok,modulePath),true);
    await page.waitForFunction(async ({cacheName,modulePath})=>(await (await caches.open(cacheName)).match(modulePath))?.ok===true,{cacheName,modulePath});
    console.log('PASS actual offline shell module graph, unpinned executable denial, tampered fallback rejection and exact recovery');
    await ctx.close();
  } finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
