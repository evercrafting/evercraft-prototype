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
    window.invited=false; window.sends=[]; window.revoke=()=>{allowed=false;};
    const api=groupDmTransport({enabled:true,action:async(action,p)=>{
     if(!allowed&&action!=='group.list'&&action!=='group.pending')throw Object.assign(new Error('unavailable'),{status:404});
     if(action==='group.list')return created&&allowed?[{group_id:group,title:'Friday Pod',owner_id:account}]:[];
     if(action==='group.pending')return [];
     if(action==='group.create'){created=p.title==='Friday Pod';window.invited=JSON.stringify(p.peers)===JSON.stringify([peer]);return group;}
     if(action==='group.members')return [{user_id:account,display_name:'Mira'}];
     if(action==='group.invite'){window.invited=p.peer===peer;return ids(5);}
     if(action==='group.read')return rows;
     if(action==='group.send'){
      window.sends.push(p.client_id);
      if(window.sends.length===1)throw Error('offline');
      rows=[{author:account,body:p.body,seq:1,sent_at:'2026-12-07T04:00:00.000Z'}];return 1;
     }
     throw Error('unexpected fixture action');
    }});
    window.lifecycle=new AbortController();
    mountGroupDmPane(document.querySelector('#disabled'),{api,viewer:account});
    mountGroupDmPane(document.querySelector('#groups'),{api,viewer:account,enabled:true,friendChoices:[{id:peer,name:'Rowan'}],signal:lifecycle.signal,makeId:()=>client});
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
  const send=page.getByRole('button',{name:'Send',exact:true});
  await send.tap();
  await page.getByText('Couldn’t complete that. Try again.',{exact:true}).waitFor();
  await send.tap();
  await page.getByRole('list',{name:'Group messages'}).getByText(/See you Friday/).waitFor();
  const attempts=await page.evaluate(()=>sends);
  assert.equal(attempts.length,2);assert.equal(attempts[0],attempts[1]);
  await page.evaluate(()=>revoke());
  await page.getByRole('button',{name:'Refresh messages'}).tap();
  await page.getByText('This group is no longer available.',{exact:true}).waitFor();
  assert.equal(await page.getByText(/See you Friday/).count(),0);
  await page.evaluate(()=>lifecycle.abort());assert.equal(await page.locator('#groups *').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Phone-sized group pane fixture: disabled by default, create/invite, one idempotent retry, revoked history disappears, account teardown.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
