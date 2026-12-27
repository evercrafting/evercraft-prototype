// Combined group composer: isolated fixture, no live account or microphone.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const {serveHomeScreen}=require('../support/local-home-screen.cjs');
const engine=process.env.EVERCRAFT_QA_ENGINE;
assert(['chromium','webkit'].includes(engine));
(async()=>{
 const index=await fs.readFile('index.html','utf8');
 const links=[...index.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]).filter(h=>h.startsWith('styles.css')||h.includes('installed-social/installed-ui/'));
 const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">${links.map(h=>'<link rel="stylesheet" href="'+h+'">').join('')}<dialog id="staging-friends" class="evercraft-social-screen" open aria-labelledby="heading"><div class="social-shell"><header class="social-header"><div class="social-header-inner"><button type="button" id="back" class="social-exit btn" aria-label="Back">Back</button><div class="social-heading"><h2 id="heading" tabindex="-1">Social</h2></div></div></header><div class="social-scrollbox"><main class="social-reading-column"><div class="account-body"><section id="groups" class="social-group-pane group-premium"></section></div></main></div></div></dialog>`;
 const host=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==='/index.html'?html:bytes});
 let browser;
 try{
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
  for(const reducedMotion of ['no-preference','reduce']){
   const cx=await browser.newContext({...devices[engine==='webkit'?'iPhone 13':'Pixel 7'],viewport:{width:390,height:844},reducedMotion,serviceWorkers:'block'});
   try{
    await cx.route(u=>u.origin!==new URL(host.base).origin,r=>r.abort());
    const page=await cx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);await page.goto(host.base);
    await page.evaluate(async()=>{
     const {mountGroupDmPane}=await import('./installed-social/installed-ui/group-hub.mjs?v=group-media-voice1');
     const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
     const [viewer,peer,group,clip]=[1,2,3,4].map(id);
     const counts={mic:0,targets:[],voiceSends:0,photoSends:0};
     Object.defineProperty(window,'MediaRecorder',{configurable:true,value:class{static isTypeSupported(){return true;}}});
     Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:()=>{counts.mic++;return new Promise(()=>{});}}});
     const gif=new Blob([Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=='),c=>c.charCodeAt(0))],{type:'image/gif'});
     const canvas=document.createElement('canvas');canvas.width=2;canvas.height=2;
     const thumb=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));
     const metadata={groupId:group,seq:1,type:'image/gif',width:1,height:1};
     const messages=[{seq:1,author:peer,body:'Voice message',sentAt:'2026-12-07T04:00:00.000Z',media:metadata},{seq:2,author:peer,body:'Voice message',sentAt:'2026-12-07T04:01:00.000Z'}];
     const api={list:async()=>[{id:group,title:'Friday Pod',owner:viewer}],pending:async()=>[],members:async()=>[{id:viewer,name:'Mira'},{id:peer,name:'Rowan'}],read:async()=>({messages:messages.slice(),more:false}),send:async()=>{throw Error('unexpected text send');}};
     const media={send:async()=>{counts.photoSends++;throw Error('unexpected photo send');},readThumb:async()=>thumb,read:async()=>({type:'image/gif',blob:gif}),revoke:async()=>{}};
     const voiceTransport={metadata:async(_kind,_thread,targets)=>{counts.targets.push(...targets);return targets.map(target=>({target,id:clip,durationMs:250}));},read:async()=>{throw Error('unexpected voice read');},send:async()=>{counts.voiceSends++;throw Error('unexpected voice send');},revoke:async()=>{}};
     const life=new AbortController();
     mountGroupDmPane(document.querySelector('#groups'),{api,media,voiceTransport,viewer,heading:document.querySelector('#heading'),back:document.querySelector('#back'),enabled:true,signal:life.signal,refreshMs:60000});
     window.mixedCase={counts,close:()=>life.abort()};
    });
    await page.getByRole('button',{name:'Friday Pod',exact:true}).tap();
    const mic=page.getByRole('button',{name:'Record voice message'});
    const input=page.locator('.chat-group-compose input[type=file]');
    const file={name:'fixture.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==','base64')};
    await page.locator('li[data-seq="1"] .group-media-preview').waitFor();
    await page.locator('li[data-seq="2"] .ec-voice-clip').waitFor();
    assert.equal(await page.locator('li[data-seq="1"] .ec-voice-clip').count(),0);
    assert.deepEqual(await page.evaluate(()=>mixedCase.counts.targets),['2']);
    await input.setInputFiles(file);
    await page.getByRole('button',{name:'Remove attachment'}).waitFor();
    await mic.tap();
    await page.getByText('Finish the current reply or attachment first.').waitFor();
    assert.equal(await page.evaluate(()=>mixedCase.counts.mic),0);
    await page.getByRole('button',{name:'Remove attachment'}).tap();
    await mic.tap();
    await page.getByText('Waiting for microphone').waitFor();
    assert.equal(await page.evaluate(()=>mixedCase.counts.mic),1);
    await input.setInputFiles(file);
    await page.getByText('Finish or cancel the voice message first.').waitFor();
    assert.equal(await page.getByRole('button',{name:'Remove attachment'}).count(),0);
    await page.locator('.ec-voice-recorder').getByRole('button',{name:'Cancel'}).tap();
    await input.setInputFiles(file);
    await page.getByRole('button',{name:'Remove attachment'}).waitFor();
    const widths=await page.evaluate(()=>({form:document.querySelector('.chat-group-compose').scrollWidth,viewport:innerWidth}));
    assert(widths.form<=widths.viewport+1,JSON.stringify(widths));
    assert.deepEqual(await page.evaluate(()=>[mixedCase.counts.voiceSends,mixedCase.counts.photoSends]),[0,0]);
    await page.evaluate(()=>mixedCase.close());
    assert.equal(await page.locator('.ec-voice-recorder,.group-media-preview').count(),0);
    assert.deepEqual(errors,[]);
   }finally{await cx.close();}
  }
  console.log(engine+': mixed media/voice timeline isolation, mutually exclusive drafts, cancellation and narrow composer PASS');
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
