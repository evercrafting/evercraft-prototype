// Active group composer and private preview through isolated membership fixtures.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
(async()=>{
 const index=await fs.readFile('index.html','utf8');
 const links=[...index.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)]
   .map(m=>m[1]).filter(h=>h.startsWith('styles.css')||h.includes('installed-social/installed-ui/'));
 const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
 ${links.map(h=>'<link rel="stylesheet" href="'+h+'">').join('')}
 </head><body><dialog id="staging-friends" class="evercraft-social-screen" open aria-labelledby="heading">
 <div class="social-shell">
 <header class="social-header"><div class="social-header-inner"><button type="button" id="back" class="social-exit btn" aria-label="Back">Back</button><div class="social-heading"><h2 id="heading" tabindex="-1">Social</h2></div></div></header>
 <div class="social-scrollbox"><main class="social-reading-column"><div class="account-body"><section id="groups" class="social-group-pane group-premium"></section></div></main></div>
 </div></dialog></body></html>`;
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?html:bytes});
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  for(const reducedMotion of ['no-preference','reduce']){
   const cx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},reducedMotion,serviceWorkers:'block'});
   try{
    await cx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    const page=await cx.newPage();page.setDefaultTimeout(12000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(host.base);
    await page.evaluate(async()=>{
     const {mountGroupDmPane}=await import('./installed-social/installed-ui/group-hub.mjs?v=group-media1');
     const viewer='40000000-0000-4000-8000-000000000001',peer='40000000-0000-4000-8000-000000000002',group='40000000-0000-4000-8000-000000000003';
     const messages=[{seq:1,author:peer,body:'Ready?',sentAt:'2026-12-07T04:00:00.000Z'}];
     const attempts=[];let fail=true,finish,allow=true,textSends=0;
     const gif=new Blob([Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='),c=>c.charCodeAt(0))],{type:'image/gif'});
     const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
     const thumb=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
     const api={
      list:async()=>[{id:group,title:'Friday Pod',owner:viewer}],pending:async()=>[],
      members:async()=>[{id:viewer,name:'Mira'},{id:peer,name:'Rowan'}],
      read:async()=>{if(!allow)throw Object.assign(Error('Denied'),{status:403});return {messages:messages.slice(),more:false};},
      send:async()=>{textSends++;return 42;}
     };
     const media={
      send:async(id,draft,caption)=>{
       attempts.push({id,client:draft.clientId,caption,type:draft.type});
       if(fail){fail=false;throw Object.assign(Error('Unavailable'),{status:503});}
       await new Promise(resolve=>finish=resolve);
       messages.push({seq:2,author:viewer,body:caption,sentAt:'2026-12-07T04:01:00.000Z',media:{groupId:group,seq:2,type:'image/gif',width:1,height:1}});
       return 2;
      },
      readThumb:async()=>thumb,
      read:async(_id,_item,{reducedMotion})=>({type:'image/gif',blob:reducedMotion?null:gif}),
      revoke:async()=>{messages[1]={...messages[1],body:'Message removed',media:null};}
     };
     const life=new AbortController();
     const pane=mountGroupDmPane(document.querySelector('#groups'),{api,media,viewer,heading:document.querySelector('#heading'),back:document.querySelector('#back'),enabled:true,signal:life.signal,refreshMs:60000});
     window.groupMediaCase={attempts:()=>attempts,finish:()=>finish(),textSends:()=>textSends,deny:async()=>{allow=false;await pane.refresh().catch(()=>{});},close:()=>life.abort()};
    });
    await page.getByRole('button',{name:'Friday Pod',exact:true}).tap();
    const input=page.locator('.chat-group-compose input[type=file]');
    const send=page.getByRole('button',{name:'Send',exact:true});
    await input.setInputFiles({name:'fixture.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==','base64')});
    await page.getByRole('button',{name:'Remove attachment'}).waitFor();
    // Navigation must preserve the unsent prepared file, but no private image DOM.
    await page.getByRole('button',{name:'All group chats',exact:true}).tap();
    await page.getByRole('button',{name:'Friday Pod',exact:true}).tap();
    await page.getByRole('button',{name:'Remove attachment'}).waitFor();
    assert.equal(await send.isEnabled(),true);
    await send.tap();
    const unconfirmed=page.locator('li[data-pending="unconfirmed"]');
    await unconfirmed.waitFor();
    assert.equal(await page.evaluate(()=>groupMediaCase.attempts().length),1);
    assert.equal(await page.evaluate(()=>groupMediaCase.textSends()),0);
    await unconfirmed.getByRole('button',{name:'Retry'}).tap();
    await page.waitForFunction(()=>groupMediaCase.attempts().length===2);
    const requests=await page.evaluate(()=>groupMediaCase.attempts());
    assert.deepEqual(requests[0],requests[1]);
    await page.evaluate(()=>groupMediaCase.finish());
    const confirmed=page.locator('li[data-seq="2"]');await confirmed.waitFor();
    await confirmed.locator('.group-media-preview img').waitFor();
    assert.equal(await confirmed.locator('p').textContent(),'GIF');
    assert.equal(await page.locator('li[data-pending]').count(),0);
    await page.evaluate(()=>groupMediaCase.deny());
    await page.getByRole('button',{name:'Friday Pod',exact:true}).waitFor();
    assert.equal(await page.locator('.group-media-preview').count(),0);
    await page.evaluate(()=>groupMediaCase.close());
    assert.deepEqual(errors,[]);
   }finally{await cx.close();}
  }
  console.log(engine+': mounted group media composer, draft continuity, explicit same-ID retry, and membership-loss removal PASS');
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
