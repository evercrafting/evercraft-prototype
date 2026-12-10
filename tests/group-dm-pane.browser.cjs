const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||'playwright');
const root=path.join(__dirname,'../installed-social/installed-ui');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:['--no-sandbox']});
 try{
  const page=await (await browser.newContext({...devices['iPhone 13']})).newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://groups-fixture.invalid/**',async route=>{
   const file=new URL(route.request().url()).pathname.slice(1);
   if(file)return route.fulfill({contentType:'application/javascript',body:await fs.readFile(path.join(root,file),'utf8')});
   return route.fulfill({contentType:'text/html',body:`<section id="disabled"></section><main id="groups"></main><script type="module">
    import {mountGroupDmPane} from './group-dm-pane.mjs';
    import {groupDmTransport} from './group-dm-transport.mjs';
    const ids=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
    const account=ids(1), peer=ids(2), group=ids(3), client=ids(4);
    let created=false,allowed=true, rows=[];
    window.invited=false; window.sends=[]; window.failReject=true; window.revoke=()=>{allowed=false;};
    const api=groupDmTransport({enabled:true,action:async(action,p)=>{
     if(!allowed&&action!=='group.list'&&action!=='group.pending')throw Object.assign(new Error('unavailable'),{status:404});
     if(action==='group.list')return created&&allowed?[{group_id:group,title:'Friday Pod',owner_id:account}]:[];
     if(action==='group.pending')return [];
     if(action==='group.create'){created=p.title==='Friday Pod';window.invited=JSON.stringify(p.peers)===JSON.stringify([peer]);return group;}
     if(action==='group.members')return [{user_id:account,display_name:'Mira'}];
     if(action==='group.invite'){window.invited=p.peer===peer;return ids(5);}
     if(action==='group.read')return [...rows].reverse();
     if(action==='group.send'){
      window.sends.push(p.client_id);
      if(window.sends.length===1)throw Error('offline');
      if(p.body==='reject me'&&window.failReject!==false){throw Object.assign(new Error('rejected'),{status:422});}
      const prior=rows.find(r=>r.client===p.client_id);if(prior)return prior.seq;
      const seq=rows.length+1;rows=[...rows,{author:account,body:p.body,seq,client:p.client_id,sent_at:'2026-12-07T04:00:0'+seq+'.000Z'}];return seq;
     }
     throw Error('unexpected fixture action');
    }});
    window.lifecycle=new AbortController();
    mountGroupDmPane(document.querySelector('#disabled'),{api,viewer:account});
    mountGroupDmPane(document.querySelector('#groups'),{api,viewer:account,enabled:true,friendChoices:[{id:peer,name:'Rowan'}],signal:lifecycle.signal,makeId:()=>crypto.randomUUID()});
   </script>`});
  });
  await page.goto('https://groups-fixture.invalid/');
  assert.equal(await page.locator('#disabled *').count(),0);
  await page.getByText('New group chat',{exact:true}).click();
  await page.getByLabel('Group name').fill('Friday Pod');
  await page.getByRole('checkbox',{name:'Rowan'}).check();
  await page.getByRole('button',{name:'Create group'}).tap();
  await page.getByRole('heading',{name:'Friday Pod'}).waitFor();
  await page.getByText('1 invitation sent.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>invited),true);
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('See you Friday.\n\nBring tokens!');
  const box=page.getByRole('textbox',{name:'Message',exact:true});
  const send=page.getByRole('button',{name:'Send',exact:true});
  const log=page.getByRole('list',{name:'Group messages'});
  const t0=Date.now();
  await send.tap();
  // Instant: the bubble is on screen and the composer is empty and usable before the (failing) first send settles.
  await log.getByText(/See you Friday/).waitFor();
  assert.ok(Date.now()-t0<400,'bubble shown at once');
  assert.equal(await box.inputValue(),'');
  assert.equal(await box.isEnabled(),true);
  assert.equal(await page.locator('li[data-pending]').count(),1);
  // The connection error is transient: the same message is retried quietly with the same id, no Retry button, no duplicate.
  await page.locator('li[data-pending]').waitFor({state:'detached',timeout:15000});
  assert.equal(await log.getByText(/See you Friday/).count(),1);
  const attempts=await page.evaluate(()=>sends);
  assert.equal(attempts.length,2);assert.equal(attempts[0],attempts[1]);
  // A real failure shows Retry; a second message typed meanwhile queues behind it and the order is preserved.
  await box.fill('reject me');await send.tap();
  await page.getByRole('button',{name:'Retry',exact:true}).waitFor();
  await box.fill('after the failure');await send.tap();
  await log.getByText('after the failure').waitFor();
  const order=await log.locator('li p').allTextContents();
  assert.deepEqual(order.map(x=>x.trim()),['See you Friday.\n\nBring tokens!','reject me','after the failure']);
  await page.evaluate(()=>{window.failReject=false;});
  await page.getByRole('button',{name:'Retry',exact:true}).tap();
  await page.locator('li[data-pending]').first().waitFor({state:'detached',timeout:15000});
  await page.waitForFunction(()=>document.querySelectorAll('li[data-pending]').length===0,null,{timeout:15000});
  assert.deepEqual((await log.locator('li p').allTextContents()).map(x=>x.trim()),['See you Friday.\n\nBring tokens!','reject me','after the failure']);
  const ids=await page.evaluate(()=>sends);
  assert.equal(ids.length,5);assert.equal(new Set(ids).size,3); // A,A (transient retry) B,B (manual Retry) C: same key per message
  await page.evaluate(()=>revoke());
  await page.getByRole('button',{name:'Refresh messages'}).tap();
  await page.getByText('This group is no longer available.',{exact:true}).waitFor();
  assert.equal(await page.getByText(/See you Friday/).count(),0);
  await page.evaluate(()=>lifecycle.abort());assert.equal(await page.locator('#groups *').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Phone-sized group pane fixture: disabled by default, create/invite, one idempotent retry, revoked history disappears, account teardown.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
