// Secure synthetic app/broker origins; no real account service or user data.
// Playwright intercepts every request. Actual browser fetch, localStorage,
// IndexedDB, app-account, pages-client and sync modules are exercised together.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const app='https://sync-app.example',broker='https://sync-broker.example';
const paths=['installed-social/pages-client.mjs','installed-social/device-renewal.mjs','installed-social/auth/app-account.mjs','installed-social/auth/settings.mjs',
  ...['canonical-codec','account-library','verified-reader','verified-transport','profile-contract','profile-sync','account-value-sync','preference-contract','preference-sync','outbox','lifecycle','guest-adoption','shell-library','native-catalog','guest-device-source','guest-consent-ui','installed-backup'].map(n=>'account-sync/'+n+'.mjs')];
const modules=new Map(paths.map(p=>['/'+p,readFileSync(resolve(__dirname,'../'+p),'utf8')]));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),D=id(3),ts='2026-12-20T09:00:00Z',rev=n=>String(n).repeat(64);
const token=c=>c.repeat(43),grants={a:{subject:A,access:token('a'),device:token('d'),keyId:'a'},b:{subject:B,access:token('b'),device:token('e'),keyId:'b'},a2:{subject:A,access:token('c'),device:token('f'),keyId:'c'}};
const snapshot=(name,revision=rev(1))=>({deck:{id:D,name,created_at:ts,updated_at:ts,notes:'private',prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision});
const remote=new Map([[A,snapshot('A cloud')],[B,snapshot('B cloud')]]),receipts=new Map(),mutations=[];
const defaultPrefs={target:4,noInfinite:true,budget:null},savedPrefs={target:3,noInfinite:false,budget:20};
const preferenceCloud=new Map(),preferenceReceipts=new Map(),preferenceMutations=[];
const preferenceRecord=subject=>preferenceCloud.get(subject)??{revision:null,preferences:defaultPrefs};
let offline=false,loseReceipt=false,losePreferenceReceipt=false;
const cors={'access-control-allow-origin':app,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type, x-evercraft-device','cache-control':'no-store'};
async function routeRequest(route){
  const request=route.request(),url=new URL(request.url());
  if(url.origin===app&&request.method()==='GET'){
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated verified lifecycle</title>'});
    if(modules.has(url.pathname))return route.fulfill({contentType:'text/javascript',body:modules.get(url.pathname)});
    return route.abort();
  }
  if(url.origin!==broker||!['/account/social/action','/account/decks/mutate'].includes(url.pathname))return route.abort();
  if(offline)return route.abort();
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(request.method()!=='POST')return route.abort();
  const json=data=>route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
  const headers=request.headers(),body=request.postDataJSON();
  const grant=Object.values(grants).find(g=>headers.authorization==='Bearer '+g.access);
  if(!grant)return route.fulfill({status:401,headers:cors});
  if(url.pathname==='/account/social/action'){
    assert.equal(body.device,grant.device);
    if(body.action==='profile.read')return json({data:[{id:grant.subject,relationship:'self',display_name:'Player',handle:'test',email:'same@example.test'}]});
    if(body.action==='accountDecks.preferences')return json({data:{subject:grant.subject,data:preferenceRecord(grant.subject)}});
    const s=remote.get(grant.subject);
    const data=body.action==='accountDecks.list'?{decks:[{id:D,name:s.deck.name,updated_at:ts}],next:null}:
      body.action==='accountDecks.deleted'?{tombstones:[],next:null}:body.action==='accountDecks.read'&&body.deckId===D?s:null;
    assert(data);return json({data:{subject:grant.subject,data}});
  }
  assert.equal(headers['x-evercraft-device'],grant.device);assert.equal(body.subject,grant.subject);
  if(Object.hasOwn(body,'preferences')){
    assert.deepEqual(Object.keys(body).sort(),['baseRevision','mutationId','preferences','subject']);
    preferenceMutations.push(body);
    const key=grant.subject+body.mutationId,prior=preferenceRecord(grant.subject);
    if(!preferenceReceipts.has(key)){
      const applied=body.baseRevision===prior.revision;
      const receipt={subject:grant.subject,mutationId:body.mutationId,status:applied?'applied':'conflict',
        revision:applied?(preferenceReceipts.size+1).toString(16).padStart(64,'0'):prior.revision};
      preferenceReceipts.set(key,receipt);
      if(applied)preferenceCloud.set(grant.subject,{revision:receipt.revision,preferences:body.preferences});
    }
    if(losePreferenceReceipt){losePreferenceReceipt=false;return route.abort();}
    return json(preferenceReceipts.get(key));
  }
  assert.equal(body.deckId,D);mutations.push(body);
  const key=grant.subject+body.mutationId;
  if(!receipts.has(key)){
    const s=remote.get(grant.subject);
    assert.equal(body.baseRevision,s.revision);
    const receipt={subject:grant.subject,deckId:D,mutationId:body.mutationId,status:'applied',revision:rev(2)};
    receipts.set(key,receipt);remote.set(grant.subject,snapshot(body.intent.snapshot.name,receipt.revision));
  }
  if(loseReceipt){loseReceipt=false;return route.abort();}
  return json(receipts.get(key));
}
async function init(page,grant){
  const {subject,...session}=grant??{};
  return page.evaluate(async ({session,app,broker})=>{
    const key='evercraft:installed-pilot:v1:session';
    if(session.access)localStorage.setItem(key,JSON.stringify({...session,expires:Date.now()+600000}));
    const {pagesClient}=await import('/installed-social/pages-client.mjs');
    const {createAppAccount}=await import('/installed-social/auth/app-account.mjs');
    const {openAccountOutbox}=await import('/account-sync/outbox.mjs');
    const {openInstalledShellLibrary}=await import('/account-sync/shell-library.mjs');
    const client=pagesClient({browser:window,appURL:app+'/',brokerURL:broker});
    const account=createAppAccount({client,storage:localStorage});
    const storage=await openAccountOutbox(indexedDB);
    const binding=await openInstalledShellLibrary({enabled:true,account,client,window,document,indexedDB,
      resolveRow:()=>{throw Error('fixture has no card rows');},resolveCard:()=>{throw Error('fixture has no card rows');}});
    const {lifecycle,shell}=binding;
    window.fixture={account,storage,lifecycle,shell,binding,key};
    await account.getStatus({force:true});
    return account.syncScope();
  },{session,app,broker});
}
(async()=>{
  let browser;
  try{
    const engine=process.env.BROWSER==='webkit'?webkit:chromium;
    browser=await engine.launch({headless:true,...process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}});
    const ctx=await browser.newContext(),second=await browser.newContext();
    for(const c of [ctx,second])await c.route('**/*',routeRequest);
    const page=await ctx.newPage();await page.goto(app);
    assert.equal((await init(page,grants.a)).subject,A);
    const loaded=await page.evaluate(async D=>{const l=fixture.lifecycle;return {state:(await l.wake()).state,name:(await l.getCached(D)).content.name};},D);
    assert.deepEqual(loaded,{state:'checked',name:'A cloud'});
    assert.deepEqual(await page.evaluate(async()=>{
      const p=fixture.lifecycle.preferences;await p.wake();window.prefEditor=await p.beginEdit();return prefEditor.preferences;
    }),defaultPrefs);
    // Two real pages share the same IDB but have distinct edit handles.
    const otherTab=await ctx.newPage();await otherTab.goto(app);
    assert.equal((await init(otherTab,grants.a)).subject,A);
    await otherTab.evaluate(async D=>{
      window.stale=await fixture.shell.beginEdit(D);
      await fixture.lifecycle.preferences.wake();window.stalePref=await fixture.lifecycle.preferences.beginEdit();
    },D);
    await page.evaluate(async D=>{window.editor=await fixture.shell.beginEdit(D);},D);
    offline=true;
    const localPrefs=await page.evaluate(async desired=>{
      const p=fixture.lifecycle.preferences,original=IDBObjectStore.prototype.put;
      let refused=false;
      IDBObjectStore.prototype.put=function(row,...rest){
        if(this.name==='preferences')throw new DOMException('fixture quota','QuotaExceededError');
        return original.call(this,row,...rest);
      };
      try{await p.save(prefEditor.handle,desired);}catch{refused=true;}
      finally{IDBObjectStore.prototype.put=original;}
      const before=await p.readCached(),saved=await p.save(prefEditor.handle,desired);await p.wake();
      return {refused,before:before.preferences,state:saved.state,preferences:saved.preferences};
    },savedPrefs);
    assert.deepEqual(localPrefs,{refused:true,before:defaultPrefs,state:'queued',preferences:savedPrefs});
    assert.equal(await otherTab.evaluate(async()=>{
      const p=fixture.lifecycle.preferences;
      try{await p.save(stalePref.handle,{target:5,noInfinite:true,budget:50});return false;}catch{return (await p.readCached()).preferences.target===3;}
    }),true);
    const pending=await page.evaluate(async ({A,D})=>{
      const {lifecycle:l,storage,shell}=fixture;
      editor.deck.name='offline browser edit';
      const saved=await shell.save(editor.handle,editor.deck);
      await l.wake();
      return {state:saved.state,id:(await storage.read(A,D)).pending.id};
    },{A,D});
    assert.equal(pending.state,'queued');
    const staleReject=await otherTab.evaluate(async D=>{
      const {shell}=fixture;stale.deck.name='must never overwrite';
      try{await shell.save(stale.handle,stale.deck);return false;}catch(e){
        const latest=await shell.snapshot();
        return /Local deck changed/.test(e.message)&&latest.entries.find(x=>x.deckId===D).projection.deck.name==='offline browser edit';
      }
    },D);
    assert(staleReject);await otherTab.evaluate(()=>{fixture.binding.close();fixture.storage.close();});await otherTab.close();

    await page.evaluate(()=>{fixture.binding.close();fixture.storage.close();});
    await page.reload();
    assert.equal(await init(page),null); // cold offline launch never invents a verified identity
    assert.equal(await page.evaluate(async ({A,D})=>{
      try{await fixture.lifecycle.getCached(D);return false;}catch{return (await fixture.storage.read(A,D)).pending.intent.snapshot.name==='offline browser edit';}
    },{A,D}),true);
    assert.equal(await page.evaluate(async A=>{
      const p=fixture.lifecycle.preferences;
      try{await p.readCached();return false;}catch{
        const {openAccountPreferenceStore}=await import('/account-sync/preference-sync.mjs'),storage=await openAccountPreferenceStore(indexedDB);
        try{return (await storage.read(A)).pending.preferences.target===3;}finally{storage.close();}
      }
    },A),true);
    offline=false;loseReceipt=true;losePreferenceReceipt=true;
    const retryProof=await page.evaluate(async ({A,D})=>{
      const {account,lifecycle:l,storage}=fixture;
      await account.getStatus({force:true});
      const first=(await l.wake()).state,id=(await storage.read(A,D)).pending.id;
      const second=(await l.wake()).state,deck=await l.getCached(D);
      return {first,id,second,name:deck.content.name,revision:deck.revision};
    },{A,D});
    assert.deepEqual(retryProof,{first:'pending',id:pending.id,second:'checked',name:'offline browser edit',revision:rev(2)});
    assert.equal(mutations.length,2);assert.deepEqual(mutations[0],mutations[1]);assert.equal(receipts.size,1);
    const prefProof=await page.evaluate(async()=>{
      const p=fixture.lifecycle.preferences,first=(await p.wake()).state,second=(await p.wake()).state;
      return {first,second,preferences:(await p.readCached()).preferences};
    });
    assert.deepEqual(prefProof,{first:'unavailable',second:'checked',preferences:savedPrefs});
    assert.equal(preferenceMutations.length,2);assert.deepEqual(preferenceMutations[0],preferenceMutations[1]);
    assert.equal(preferenceReceipts.size,1);
    const device=await second.newPage();await device.goto(app);assert.equal((await init(device,grants.a2)).subject,A);
    assert.equal(await device.evaluate(async D=>{await fixture.lifecycle.wake();return (await fixture.lifecycle.getCached(D)).content.name;},D),'offline browser edit');
    assert.deepEqual(await device.evaluate(async()=>{
      const p=fixture.lifecycle.preferences;await p.wake();return (await p.readCached()).preferences;
    }),savedPrefs);
    const {subject,...session}=grants.b;
    const switched=await page.evaluate(async ({session,D})=>{
      const {account,lifecycle:l,key}=fixture;
      localStorage.setItem(key,JSON.stringify({...session,expires:Date.now()+600000}));
      let denied=false;try{await l.getCached(D);}catch{denied=true;}
      const immediate=account.syncScope();
      await account.getStatus({force:true});
      const empty=(await l.listCached()).decks.length;await l.wake();
      return {denied,immediate,empty,name:(await l.getCached(D)).content.name,subject:account.syncScope().subject};
    },{session,D});
    assert.deepEqual(switched,{denied:true,immediate:null,empty:0,name:'B cloud',subject:B});
    const switchedPreferences=await page.evaluate(async()=>{
      const p=fixture.lifecycle.preferences;const before=await p.readCached();await p.wake();
      return {before:before.preferences,after:(await p.readCached()).preferences};
    });
    assert(switchedPreferences.before===null||switchedPreferences.before.target===4);
    assert.deepEqual(switchedPreferences.after,defaultPrefs);
    console.log('PASS owner preferences: real IDB quota rollback, stale second-tab rejection, offline reload, identical lost-receipt retry, other device and account isolation');
    // Exercise the actual installed Account settings entry with a real
    // guest ec5 snapshot and a verified account. Only the isolated catalog
    // and broker are synthetic; user controls and IDB are real browser APIs.
    offline=true;
    const guest=await page.evaluate(async ({B})=>{
      const {account,lifecycle,storage}=fixture;
      const {addAccountSettingsUI}=await import('/installed-social/auth/settings.mjs');
      const {createInstalledBackupPort}=await import('/account-sync/installed-backup.mjs');
      const card={s:'sol-ring',n:'Sol Ring',sid:'00000000-0000-4000-8000-000000000020',set:'CMM',cn:'1',fin:['nonfoil']};
      const deck={id:'guest-deck',kind:'built',name:'Private device fixture',cards:{'sol-ring':1},cmd:[],pr:{},notes:[],runs:[],tests:[]};
      const original=JSON.stringify({decks:{'guest-deck':deck},pins:['guest-deck'],cardDB:{'sol-ring':card},profile:{private:'must never upload'}});
      localStorage.setItem('ec5',original);
      let deviceReads=0;
      const accountBackup=createInstalledBackupPort({lifecycle,storage:{getItem(k){deviceReads++;return localStorage.getItem(k);}},
        readBundledCards:()=>({'sol-ring':card}),lookupExact:()=>{throw Error('unexpected remote catalog request');}});
      document.body.innerHTML='<section data-account-settings-section><div id="installed-account-settings" data-settings-mode="account"><div data-account-setting="controls" hidden><small data-account-setting="providers"></small></div><p data-account-setting="status" role="status"></p></div></section>';
      window.guestProof={accountBackup,original,reads:()=>deviceReads};
      addAccountSettingsUI({window,account,accountBackup,settings:{read:async()=>({providers:['google','discord'],friendRequests:true,directMessages:true,canRequestDeletion:false})}});
      return {before:await storage.deckIds(B),reads:deviceReads};
    },{B});
    assert.equal(guest.reads,0);assert.deepEqual(guest.before,[D]);
    await page.getByRole('button',{name:'Review device decks'}).click();
    await page.getByRole('checkbox',{name:'Private device fixture'}).check();
    await page.getByRole('button',{name:'Review selected decks'}).click();
    await page.getByText('Private device fixture · 1 card',{exact:true}).waitFor();
    assert(await page.getByRole('button',{name:'Copy privately'}).isDisabled());
    assert.deepEqual(await page.evaluate(B=>fixture.storage.deckIds(B),B),[D]);
    await page.getByRole('checkbox',{name:'These decks belong to me. Copy them privately to this signed-in account.'}).check();
    await page.getByRole('button',{name:'Copy privately'}).click();
    await page.getByText('Private device fixture — Saved on this device; waiting to sync',{exact:true}).waitFor();
    const copied=await page.evaluate(async ({B,D})=>{
      const ids=await fixture.storage.deckIds(B),row=await fixture.storage.read(B,ids.find(x=>x!==D));
      return {count:ids.length,original:localStorage.getItem('ec5')===guestProof.original,
        name:row.pending.intent.snapshot.name,printing:row.pending.intent.snapshot.cards[0].printing_id,private:!Object.hasOwn(row.pending.intent.snapshot,'profile')};
    },{B,D});
    assert.deepEqual(copied,{count:2,original:true,name:'Private device fixture',printing:'00000000-0000-4000-8000-000000000020',private:true});
    await page.evaluate(()=>{fixture.account.invalidate();window.dispatchEvent(new Event('evercraft:account-changed'));});
    assert.equal(await page.locator('[data-account-deck-copy]').count(),0);
    console.log('PASS installed Account settings consent: no auto-read/write, exact selected private copy, durable queue, unmodified device bytes, withdrawal');
    console.log('PASS actual installed account lifecycle: secure synthetic broker, offline/reload/reconnect, identical retry, separate device, immediate account isolation, exact shell edit, stale second-tab CAS rejection');
  }finally{await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
