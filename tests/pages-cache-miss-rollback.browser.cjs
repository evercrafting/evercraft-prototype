/* Old cached Pages clients meet the new deployment through cache misses, then the additive rollback. */
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const {chromium}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const previous=process.env.EVERCRAFT_PREVIOUS_BUILD, candidate=process.cwd();
const types={'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const skip=new Set(['.git','node_modules','tests','notes','.github']);
// Files a release may change in place: the navigation shell, the worker and docs. Everything else keeps its bytes.
const shellFiles=new Set(['index.html','sw.js']);
async function walk(dir,rel=''){
  const out=[];
  for(const entry of await fs.readdir(path.join(dir,rel),{withFileTypes:true})){
    if(skip.has(entry.name))continue;
    const name=path.posix.join(rel,entry.name);
    if(entry.isDirectory())out.push(...await walk(dir,name));
    else if(entry.isFile()&&!/\.md$/.test(name))out.push(name);
  }
  return out;
}
const shellList=src=>[...src.match(/SHELL=\[(.*?)\]/s)[1].matchAll(/'([^']*)'/g)].map(m=>m[1]);
const version=src=>src.match(/var V='([^']+)'/)[1];
// The Social module each navigation shell loads (friends.mjs, friends-messaging.mjs, friends-avatar.mjs, ...).
const friendsEntry=html=>html.match(/installed-ui\/(friends[\w-]*\.mjs)\?/)[1];
(async()=>{
  assert(previous,'Set EVERCRAFT_PREVIOUS_BUILD to the previous checkout');
  // 1. Pages ignores query strings, so every previously served path must keep its exact bytes.
  const before=await walk(previous), after=new Set(await walk(candidate));
  const changed=[];
  for(const file of before){
    if(shellFiles.has(file))continue;
    assert(after.has(file),'candidate removed a previously served path: '+file);
    if(!(await fs.readFile(path.join(previous,file))).equals(await fs.readFile(path.join(candidate,file))))changed.push(file);
  }
  assert.deepEqual(changed,[],'previously served paths changed bytes in place');
  const oldSw=await fs.readFile(path.join(previous,'sw.js'),'utf8'), newSw=await fs.readFile(path.join(candidate,'sw.js'),'utf8');
  const oldShell=shellList(oldSw), newShell=shellList(newSw);
  const oldFriends=friendsEntry(await fs.readFile(path.join(previous,'index.html'),'utf8'));
  const newFriends=friendsEntry(await fs.readFile(path.join(candidate,'index.html'),'utf8'));
  const extraStyle=process.env.EVERCRAFT_ROLLBACK_STYLE;
  if(extraStyle){
    assert.equal(oldFriends,newFriends,'a stylesheet-only release does not change the Social entry');
    assert(!oldShell.includes(extraStyle)&&newShell.includes(extraStyle),'the new stylesheet has its own physical path');
  }else{
    assert.notEqual(oldFriends,newFriends,'the candidate loads its Social changes from a new physical path');
  }
  assert.deepEqual(oldShell.filter(a=>!newShell.includes(a)),[],'the new worker keeps the previous shell entries');
  // Additive rollback: the previous index.html and sw.js over the candidate tree, so new paths stay served.
  const rollback=await fs.mkdtemp(path.join(os.tmpdir(),'evercraft-rollback-'));
  for(const file of after){
    const from=shellFiles.has(file)?previous:candidate;
    await fs.mkdir(path.dirname(path.join(rollback,file)),{recursive:true});
    await fs.copyFile(path.join(from,file),path.join(rollback,file));
  }
  let root=previous, workerUpdates=true, slowShell=false;
  const server=http.createServer(async(req,res)=>{
    const name=new URL(req.url,'http://localhost').pathname.slice('/evercraft-prototype/'.length)||'index.html';
    if(name==='sw.js'&&!workerUpdates)return res.writeHead(404).end();
    // A slow phone network: the worker's launch race serves its cached shell after 100 ms.
    if(name==='index.html'&&slowShell)await new Promise(r=>setTimeout(r,600));
    try{const body=await fs.readFile(path.join(root,decodeURIComponent(name)));res.writeHead(200,{'Content-Type':types[path.extname(name)]||'application/octet-stream','Cache-Control':'no-cache'}).end(body);}
    catch{res.writeHead(404).end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port+'/evercraft-prototype/';
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'evercraft-cache-miss-'));
  const pageErrors=[];
  let context,page;
  async function launch(){
    // A persistent profile: closing it is a real app close, and the next launch keeps the worker and caches.
    context=await chromium.launchPersistentContext(profile,{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox'],viewport:{width:390,height:844}});
    // New Releases displays remote artwork on Home. Keep the isolated
    // launch deterministic without hiding script, shell or asset failures.
    await context.route(url=>url.origin!==new URL(base).origin,route=>{
      const request=route.request(),url=new URL(request.url());
      // The active worker requests the same image as a credentialless fetch.
      const artwork=request.resourceType()==='image'||(request.serviceWorker()&&request.resourceType()==='fetch');
      if(request.method()==='GET'&&artwork&&
        url.origin==='https://cards.scryfall.io'&&/^\/(normal|large)\/front\/[a-f0-9]\/[a-f0-9]\/[a-f0-9-]+\.jpg$/i.test(url.pathname))
        return route.fulfill({path:path.join(candidate,'img/ghoulcaller-gisa.webp'),contentType:'image/webp',headers:{'Access-Control-Allow-Origin':new URL(base).origin}});
      return route.abort();
    });
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true,snapshot:()=>({state:'signed-out'})};
      window.__moduleFailures=[];
      addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='SCRIPT')__moduleFailures.push('load '+t.src);else __moduleFailures.push(String(e.message));},true);
      addEventListener('unhandledrejection',e=>__moduleFailures.push('rejection '+(e.reason&&e.reason.message||e.reason)));
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:'Fixture'},
        decks:{fixture:{id:'fixture',name:'Cache miss deck',kind:'sample',cmd:['gandalf-the-white'],cards:{plains:10},pr:{},runs:[],status:'complete',newAt:{},created:1,edited:1,opened:1,visibility:'private'}}});
    });
    // Chromium can restore the prior route before addInitScript runs.
    // Navigate a fresh tab in the same saved profile with the fixture installed.
    const restored=context.pages();
    page=await context.newPage();
    for(const tab of restored)await tab.close();
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>pageErrors.push(e.message));
    await page.goto(base+'#/home');
    await page.locator('#home-title').waitFor();
  }
  try{
    await launch();
    const deck=()=>page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.fixture));
    async function install(key){
      const deadline=Date.now()+30000;
      let last;
      while(Date.now()<deadline){
        last=await page.evaluate(async k=>{
          const r=await navigator.serviceWorker.register('./sw.js');
          await navigator.serviceWorker.ready;
          await r.update().catch(()=>{});
          const controller=navigator.serviceWorker.controller;
          if(!controller)return {ready:false,why:'no controller'};
          const channel=new MessageChannel();
          const active=await new Promise(resolve=>{channel.port1.onmessage=e=>resolve(e.data);setTimeout(()=>resolve(null),300);
            controller.postMessage({type:'shell-version'},[channel.port2]);});
          const named=(await caches.keys()).includes(k);
          const shell=named&&!!await (await caches.open(k)).match('index.html');
          return {ready:(active===k||'ec'+active===k)&&shell,active:String(active).slice(-24),named,shell,state:[r.installing?.state,r.waiting?.state,r.active?.state]};
        },key);
        if(last.ready)return;
        await page.waitForTimeout(200);
        if(last.state[1]==='installed'){await context.close();await launch();} // closing the app lets the waiting worker take over
      }
      assert.fail('worker '+key.slice(-24)+' did not take over: '+JSON.stringify(last));
    }
    async function evict(key,match){
      return page.evaluate(async({key,match})=>{
        const cache=await caches.open(key),gone=[];
        for(const request of await cache.keys())if(new RegExp(match).test(new URL(request.url).pathname)){await cache.delete(request);gone.push(request.url);}
        return gone;
      },{key,match});
    }
    async function healthy(label,saved,expectFriendsSrc){
      await page.reload();
      await page.locator('#home-title').waitFor();
      await page.locator('[data-a=drawer]').first().click();
      await page.locator('[data-staging-social=friends]').waitFor();
      const state=await page.evaluate(()=>({failures:__moduleFailures,
        friends:[...document.querySelectorAll('script[type=module]')].map(s=>new URL(s.src).pathname.split('/').pop()).filter(n=>n.startsWith('friends'))}));
      assert.deepEqual(state.failures,[],label+': module failures');
      assert.deepEqual(pageErrors,[],label+': page errors');
      assert.deepEqual(state.friends,[expectFriendsSrc],label+': navigation shell');
      assert.equal(await deck(),saved,label+': saved deck');
    }
    async function sameBytes(label,dir,urls){
      // Fetch through the controlling worker; misses go to the network, now the other deployment.
      const bodies=await page.evaluate(async list=>Promise.all(list.map(async u=>{const r=await fetch(u);return [u,r.status,await r.text()];})),urls);
      for(const [u,status,body] of bodies){
        assert.equal(status,200,label+': '+u);
        const file=new URL(u).pathname.slice('/evercraft-prototype/'.length);
        assert.equal(body,await fs.readFile(path.join(dir,file),'utf8'),label+': exact bytes for '+file);
      }
    }
    const saved=await deck(); assert(saved.length>20);
    const oldKey=version(oldSw), newKey=version(newSw);
    await install(oldKey);
    // 2. Old cached client after the new deployment, before its worker update lands: module cache misses.
    root=candidate; workerUpdates=false; slowShell=true;
    const missed=await evict(oldKey,'/installed-social/');
    assert(missed.length>=4,'evicted the cached Social modules');
    await sameBytes('old client miss',previous,missed);
    await healthy('old client, Social modules missed',saved,oldFriends);
    // 3. Same client also missing the navigation shell: the new index loads only new physical paths.
    slowShell=false;
    await evict(oldKey,'/index\\.html$|/evercraft-prototype/$');
    await healthy('old worker, navigation shell missed',saved,newFriends);
    // 4. The worker update lands and the new install takes over.
    workerUpdates=true; await install(newKey);
    await healthy('new install',saved,newFriends);
    if(extraStyle)await sameBytes('new install stylesheet',candidate,[base+extraStyle]);
    // 5. Additive rollback, before the rollback worker lands: the new client misses its new modules.
    root=rollback; workerUpdates=false; slowShell=true;
    const newMissed=await evict(newKey,'viewer-motion[.]mjs$|-hub[.]mjs$|hub-tools[.]mjs$|hub[.]css$|chat-local[.]mjs$|conversation-info[.]mjs$|pins-release[.]mjs$|conversation[.](mjs|css)$|conversation-tools[.]mjs$|-messaging\\.mjs$|-avatar\\.mjs$|/list-avatars|/peer-avatar-share|/group-dm-|/realtime-feed|/dm-|/avatar-view|/conversation-avatar|/catalog-client');
    assert(newMissed.length>=4,'evicted the new Social modules');
    if(extraStyle){
      const styleMiss=await evict(newKey,extraStyle.replaceAll('.','\\.')+'$');
      assert.deepEqual(styleMiss,[base+extraStyle]);
      newMissed.push(...styleMiss);
    }
    await sameBytes('new client miss after rollback',candidate,newMissed);
    await healthy('new client after rollback deploy',saved,newFriends);
    // 6. The rollback worker lands: the previous shell, exact previous Social modules.
    slowShell=false; workerUpdates=true; await install(oldKey);
    await healthy('rolled back',saved,oldFriends);
    if(extraStyle)assert.equal(await page.locator('link[rel=stylesheet][href="'+extraStyle+'"]').count(),0);
    await sameBytes('rolled back cache',previous,oldShell.filter(a=>a.startsWith('installed-social/')).map(a=>base+a));
    console.log('Old cached Pages, cache misses after the new install, and the additive rollback kept exact bytes, the shell and the deck.');
  }finally{await context?.close();await new Promise(r=>server.close(r));await fs.rm(rollback,{recursive:true,force:true});await fs.rm(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
