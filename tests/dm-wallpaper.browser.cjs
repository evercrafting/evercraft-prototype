
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const owner='ac000000-0000-4000-8000-000000000001';
const another='ac000000-0000-4000-8000-000000000002';
const peer='ac000000-0000-4000-8000-000000000051';
const secondPeer='ac000000-0000-4000-8000-000000000052';
const sample='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block'});
  const mod=await fs.readFile(path.join(__dirname,'../installed-social/installed-ui/dm-wallpaper-messaging.mjs'),'utf8');
  const seen=[];
  await c.route('**/*',route=>{
   const u=new URL(route.request().url());seen.push(u.origin+u.pathname);
   if(u.origin!=='https://fixture.invalid')return route.abort();
   if(u.pathname==='/wall.mjs')return route.fulfill({contentType:'application/javascript',body:mod});
   return route.fulfill({contentType:'text/html',body:`<div id="scroll"></div>
   <script type="module">
     import {mountDmWallpaper,normalizeDmWallpaper} from '/wall.mjs';
     const bytes=Uint8Array.from(atob('${sample}'),x=>x.charCodeAt(0));
     const photo=new File([bytes],'portrait.png',{type:'image/png'});
     const node=document.querySelector('#scroll');
     const make=(ownerId,peerId)=>mountDmWallpaper(node,{ownerId,peerId});
     window.api={node,photo,make,normalizeDmWallpaper,mountDmWallpaper};
   </script>`});
  });
  const page=await c.newPage();
  const result=async(step,...args)=>page.evaluate(([step,args])=>(new Function('api','args',step))(api,args),[step,args]);
  const reset=async()=>{
   await page.goto('https://fixture.invalid/');
   await page.waitForFunction(()=>!!window.api);
  };
  await reset();
  assert.equal(await result("window.wall=api.make(...args);return wall.ready;",owner,peer),false);
  assert.equal(await result("return wall.choose(api.photo);"),true);
  const value=await result("return api.node.style.getPropertyValue('--dm-wallpaper');");
  assert(value.startsWith('url("blob:https://fixture.invalid/'));
  assert.equal(await result("wall.close();return api.node.style.getPropertyValue('--dm-wallpaper');"),'');
  await reset();
  assert.equal(await result("window.wall=api.make(...args);return wall.ready;",another,peer),false);
  assert.equal(await result("wall.close();window.wall=api.make(...args);return wall.ready;",owner,secondPeer),false);
  assert.equal(await result("wall.close();window.wall=api.make(...args);return wall.ready;",owner,peer),true);
  assert.equal(await result("return wall.clear();"),false);
  assert.equal(await result("return api.node.style.getPropertyValue('--dm-wallpaper');"),'');
  await reset();
  assert.equal(await result("window.wall=api.make(...args);return wall.ready;",owner,peer),false);
  assert.equal(await result("return api.normalizeDmWallpaper(new File([new Uint8Array(13*1024*1024)],'big.jpg')).then(()=>false,e=>e instanceof TypeError);"),true);
  assert.equal(await result("return api.normalizeDmWallpaper(new File(['<svg></svg>'],'no.svg')).then(()=>false,e=>e instanceof TypeError);"),true);
  assert.equal(await result("try{api.make('fixture-owner',args[0]);return false;}catch(e){return e instanceof TypeError;}",peer),true);
  assert.equal(await result(`return (async()=>{
    wall.close();const flow=new AbortController();
    const next=api.mountDmWallpaper(api.node,{ownerId:args[0],peerId:args[1],signal:flow.signal});
    await next.ready;
    const choose=next.choose(api.photo);
    flow.abort();
    return (await choose.then(()=>false,e=>e.name))==='AbortError' && !api.node.style.getPropertyValue('--dm-wallpaper');
  })();`,owner,peer),true);
  assert(seen.every(u=>['https://fixture.invalid/','https://fixture.invalid/wall.mjs','https://fixture.invalid/favicon.ico'].includes(u)));
  console.log('DM wallpaper: normalized and restored a real PNG; owner and thread isolation, reset, abort, and no network transfer.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
