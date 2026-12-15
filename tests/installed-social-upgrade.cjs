const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
(async()=>{
 const original=process.env.EVERCRAFT_PREVIOUS_BUILD;
 assert(original);
 let root=original;
 const previousVersion=process.env.EVERCRAFT_PREVIOUS_VERSION || 'ec5.0.home-first-scene';
 const candidateVersion=process.env.EVERCRAFT_CANDIDATE_VERSION || 'ec5.0.home-first-scene-inline-social';
 const previouslyHadSocial=process.env.EVERCRAFT_PREVIOUS_SOCIAL==='1';
 const types={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
 const server=http.createServer(async(req,res)=>{
   const name=new URL(req.url,'http://localhost').pathname.slice('/evercraft-prototype/'.length)||'index.html';
   try{const body=await fs.readFile(path.join(root,name));res.writeHead(200,{'Content-Type':types[path.extname(name)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);}
   catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/evercraft-prototype/';
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
   const context=await browser.newContext({viewport:{width:390,height:844}});
   await context.route(url=>url.origin!==new URL(base).origin,r=>r.abort());
   await context.addInitScript(()=>{
     window.EvercraftAccount={localAccess:()=>true,snapshot:()=>({state:'signed-out'})};
     if(!localStorage.ec5) localStorage.ec5=JSON.stringify({
       session:{name:'Fixture'},
       decks:{fixture:{id:'fixture',name:'Upgrade test deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private'}}
     });
   });
   const page=await context.newPage();
   const deck=()=>page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.fixture));
   await page.goto(base+"#/home");
   await page.locator("#home-title").waitFor();
   const saved=await deck();assert(saved?.length>20);
   async function verify(key){
    await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');const r=await navigator.serviceWorker.ready;await r.update()});
    await page.waitForFunction(async k=>!!navigator.serviceWorker.controller&&(await caches.keys()).includes(k)&&
      (await (await (await caches.open(k)).match('index.html'))?.text())?.includes('app.js?v='+k.slice(2)),key,{timeout:30000});
    await page.waitForFunction(async expected=>{
     const channel=new MessageChannel();
     const version=new Promise(resolve=>{channel.port1.onmessage=e=>resolve('ec'+e.data===expected||e.data===expected);setTimeout(()=>resolve(false),300)});
     navigator.serviceWorker.controller.postMessage({type:'shell-version'},[channel.port2]);return version;
    },key,{timeout:30000});
    await page.reload();assert.equal(await deck(),saved);
   }
   await verify(previousVersion);
   root=process.cwd();await verify(candidateVersion);
   await page.goto(base+'#/home');await page.locator('[data-a=drawer]').first().click();
   await page.locator('[data-staging-social=friends]').waitFor();
   root=original;await verify(previousVersion);
   await page.goto(base+'#/home');await page.locator('[data-a=drawer]').first().click();
   assert.equal(await page.locator('[data-staging-social=friends]').count(),previouslyHadSocial ? 1 : 0);
   console.log('Installed baseline, candidate upgrade and rollback preserved the deck.');
 }finally{await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
