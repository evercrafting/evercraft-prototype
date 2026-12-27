// Actual active group timeline with deliberately delayed transport; no live account.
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
     const {mountGroupDmPane}=await import('./installed-social/installed-ui/group-hub.mjs?v=group-premium2');
     const viewer='40000000-0000-4000-8000-000000000001',peer='40000000-0000-4000-8000-000000000002',group='40000000-0000-4000-8000-000000000003';
     const rows=[{seq:1,author:peer,body:'Ready?',sentAt:'2026-12-07T04:00:00.000Z'}];
     let ack,readGate,hold=false,sendCount=0;
     window.deliveryCase={ack:()=>ack(),read:()=>{hold=false;readGate();}};
     const api={
      list:async()=>[{id:group,title:'Friday Pod',owner:viewer}],
      pending:async()=>[],
      members:async()=>[{id:viewer,name:'Mira'},{id:peer,name:'Rowan'}],
      read:async()=>{if(hold)await new Promise(r=>readGate=r);return {messages:rows.slice(),more:false};},
      send:async(id,clientId,body)=>{
       ++sendCount;await new Promise(r=>ack=r);
       const seq=rows.length+1;
       rows.push({seq,author:viewer,body:sendCount===2?'Authoritative server text':body,sentAt:'2026-12-07T04:01:00.000Z'});
       hold=true;return seq;
      }
     };
     const life=new AbortController();deliveryCase.close=()=>life.abort();
     mountGroupDmPane(document.querySelector('#groups'),{api,viewer,heading:document.querySelector('#heading'),back:document.querySelector('#back'),enabled:true,signal:life.signal,refreshMs:60000});
    });
    await page.getByRole('button',{name:'Friday Pod',exact:true}).tap();
    const composer=page.getByRole('textbox',{name:'Message',exact:true});
    const send=page.getByRole('button',{name:'Send',exact:true});
    try{await composer.fill('Bring tokens!');}catch(error){
      const diagnostic=await page.evaluate(()=>({
        title:document.querySelector('#heading')?.textContent,
        thread:document.querySelector('#staging-friends')?.dataset.thread,
        statuses:[...document.querySelectorAll('#groups [role=status]')].map(el=>el.textContent),
        composers:[...document.querySelectorAll('.chat-group-compose textarea')].map(el=>({label:el.getAttribute('aria-label'),rect:el.getBoundingClientRect().toJSON(),visibility:getComputedStyle(el).visibility})),
        rows:document.querySelectorAll('.social-group-log li').length,
      }));
      assert.fail('Verified group composer not reachable: '+JSON.stringify({diagnostic,errors,reason:error.message}));
    }
    await send.tap();
    const pending=page.locator('li[data-pending="pending"]');
    await pending.waitFor();
    await pending.evaluate(row=>{window.originalRow=row;window.originalBubble=row.querySelector('p')});
    assert.equal(await pending.getAttribute('data-arrival'),'true');
    assert.equal(await composer.inputValue(),'');
    await page.evaluate(()=>deliveryCase.ack());
    const sent=page.locator('li[data-pending="sent"]');await sent.waitFor();
    assert(await sent.evaluate(row=>row===originalRow&&row.querySelector('p')===originalBubble));
    await page.evaluate(()=>deliveryCase.read());
    const confirmed=page.locator('li[data-seq="2"]');await confirmed.waitFor();
    assert(await confirmed.evaluate(row=>row===originalRow&&row.querySelector('p')===originalBubble));
    assert.equal(await confirmed.getAttribute('data-arrival'),'true');
    assert.equal(await confirmed.locator('.hub-delivery').count(),0);
    assert.equal(await page.getByText('Bring tokens!',{exact:true}).count(),1);
    assert.equal(await confirmed.locator('p').getAttribute('data-actions'),'true');
    // If the authorized server echo differs, display it rather than guessing
    // that a local bubble with the same sequence contains the same message.
    await composer.fill('Unconfirmed local text');await send.tap();await pending.waitFor();
    await pending.evaluate(row=>{window.mismatchedRow=row;});
    await page.evaluate(()=>deliveryCase.ack());await sent.waitFor();
    await page.evaluate(()=>deliveryCase.read());
    const mismatch=page.locator('li[data-seq="3"]');await mismatch.waitFor();
    assert(await mismatch.evaluate(row=>row!==mismatchedRow&&!mismatchedRow.isConnected));
    assert.equal(await page.getByText('Unconfirmed local text',{exact:true}).count(),0);
    await page.getByText('Authoritative server text',{exact:true}).waitFor();
    await page.evaluate(()=>deliveryCase.close());assert.equal(await page.locator('#groups *').count(),0);
    assert.deepEqual(errors,[]);
   }finally{await cx.close();}
  }
  console.log(engine+': group send/acknowledge retains bubble identity and confirms authoritative text PASS');
 }finally{await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
