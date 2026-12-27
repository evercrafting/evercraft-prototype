// Isolated candidate preview, real DOM/image decoding; no live account or network.
const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
(async()=>{
 const html='<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="./installed-social/installed-ui/dm-shared-wallpaper.css"><link rel="stylesheet" href="./installed-social/installed-ui/conversation.css"></head><body><section id="staging-friends"><div id="thread" class="social-message-stack"></div></section></body></html>';
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?html:bytes});
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  for(const reducedMotion of ['no-preference','reduce']){
   const cx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},reducedMotion,serviceWorkers:'block'});
   try{
    await cx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    const page=await cx.newPage();page.setDefaultTimeout(12000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(host.base);
    await page.evaluate(async()=>{
     const {mountGroupMediaPreview}=await import('./installed-social/installed-ui/group-media-preview.mjs');
     const group='40000000-0000-4000-8000-000000000001';
     const meta={groupId:group,seq:12,type:'image/gif',width:1,height:1};
     const canvas=document.createElement('canvas');canvas.width=24;canvas.height=24;
     const drawing=canvas.getContext('2d');drawing.fillStyle='#80664a';drawing.fillRect(0,0,24,24);
     const thumb=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
     const gif=new Blob([Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='),c=>c.charCodeAt(0))],{type:'image/gif'});
     const life=new AbortController();const pending=[];
     const active=new Set();
     const realURL=URL;
     const env={matchMedia:matchMedia.bind(window),URL:{createObjectURL(blob){const url=realURL.createObjectURL(blob);active.add(url);return url;},revokeObjectURL(url){active.delete(url);realURL.revokeObjectURL(url);}}};
     const transport={
      readThumb:()=>Promise.resolve(thumb),
      read:(_group,_item,{reducedMotion})=>new Promise((resolve,reject)=>pending.push({resolve,reject,reducedMotion}))
     };
     const make=()=>mountGroupMediaPreview(document.querySelector('#thread'),{enabled:true,group,metadata:meta,transport,signal:life.signal,env});
     let view=make();
     window.mediaCase={confirm:()=>{const current=pending.shift();current.resolve({type:'image/gif',blob:current.reducedMotion?null:gif});},deny:()=>pending.shift().reject(Object.assign(new Error('Denied'),{status:403})),next:()=>{view.dispose();view=make();},close:()=>life.abort(),urlCount:()=>active.size};
    });
    const preview=page.locator('.group-media-preview');const img=preview.locator('img');
    await page.locator('.group-media-preview[data-state="preview"] img').waitFor();
    const before=await preview.boundingBox();assert(before.width>0&&before.height>0);
    await page.evaluate(()=>mediaCase.confirm());
    if(reducedMotion==='reduce'){
     await page.locator('.group-media-preview[data-still="true"] img').waitFor();
     assert.equal(await preview.getAttribute('data-state'),'preview');
    }else{
     await page.locator('.group-media-preview[data-state="ready"] img').waitFor();
    }
    assert.equal(await img.evaluate(e=>e.complete&&e.naturalWidth>0),true);
    assert.deepEqual(await preview.boundingBox(),before);
    assert.equal(await page.evaluate(()=>mediaCase.urlCount()),1);
    await page.evaluate(()=>mediaCase.next());
    await page.locator('.group-media-preview[data-state="preview"] img').waitFor();
    await page.evaluate(()=>mediaCase.deny());
    await page.locator('.group-media-preview[data-state="gone"]').waitFor();
    assert.equal(await img.count(),0);assert.equal(await page.evaluate(()=>mediaCase.urlCount()),0);
    await page.evaluate(()=>mediaCase.close());assert.equal(await preview.count(),0);
    assert.deepEqual(errors,[]);
   }finally{await cx.close();}
  }
  console.log(engine+': group media candidate decodes before swap, preserves geometry, honors motion, clears denied images PASS');
 }finally{await browser?.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
