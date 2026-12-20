// Isolated local browser only: no account service or real user data.
const http=require('node:http');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const modules=new Map(['outbox','canonical-codec','account-library','verified-reader','guest-adoption','preference-contract','preference-sync'].map(name=>['/'+name+'.mjs',readFileSync(resolve(__dirname,'../account-sync/'+name+'.mjs'))]));
const server=http.createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(modules.has(path)){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(modules.get(path));}
  else if(path==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Isolated account sync IDB</title>');}
  else {res.writeHead(404);res.end();}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const engine=process.env.BROWSER==='webkit'?webkit:chromium;
  let browser;
  try{
    browser=await engine.launch({headless:true,...process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:{}});
    const ctx=await browser.newContext();
    await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const page=await ctx.newPage(), other=await ctx.newPage();
    await page.goto(origin);await other.goto(origin);
    const seed=await page.evaluate(async()=>{
      const {openAccountOutbox,createAccountOutbox}=await import('/outbox.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const storage=await openAccountOutbox(indexedDB);
      const subject=id(1),deckId=id(3);
      const queue=createAccountOutbox({storage,currentSession:()=>({subject,generation:1}),send:async()=>{throw Error('offline');},newId:()=>id(10)});
      const saved=await queue.enqueue(deckId,'1'.repeat(64),{kind:'save',snapshot:{name:'private fixture',notes:null,prefs:{},organization:{},details:{},cards:[],versions:[]}});
      if((await queue.flush(deckId)).state!=='queued')throw Error('lost offline save');
      storage.close();return saved.pending.id;
    });
    await page.reload();
    const observed=await other.evaluate(async()=>{
      const {openAccountOutbox}=await import('/outbox.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const storage=await openAccountOutbox(indexedDB);
      const a=await storage.read(id(1),id(3)), b=await storage.read(id(2),id(3));
      // Throwing within the mutation aborts the native IDB transaction.
      let aborted=false;
      try{await storage.change(id(1),id(3),row=>{row.pending=null;throw Error('simulated quota/write failure');});}catch{aborted=true;}
      const unchanged=await storage.read(id(1),id(3));
      const ids=await storage.deckIds(id(1)),otherIds=await storage.deckIds(id(2));
      storage.close();return {id:a.pending.id,other:b,aborted,unchanged:unchanged.pending.id,ids,otherIds};
    });
    assert.deepEqual(observed,{id:seed,other:null,aborted:true,unchanged:seed,ids:['00000000-0000-4000-8000-000000000003'],otherIds:[]});
    const ack=await page.evaluate(async()=>{
      const {openAccountOutbox,createAccountOutbox}=await import('/outbox.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const storage=await openAccountOutbox(indexedDB);
      const subject=id(1),deckId=id(3);
      const queue=createAccountOutbox({storage,currentSession:()=>({subject,generation:1}),send:async input=>({subject,deckId,mutationId:input.mutation.id,status:'applied',revision:'2'.repeat(64)})});
      const status=await queue.flush(deckId);const row=await storage.read(subject,deckId);storage.close();
      return {status,row};
    });
    assert.equal(ack.status.state,'synced');assert.equal(ack.row.pending,null);assert.equal(ack.row.revision,'2'.repeat(64));
    // This uses the same physical IDB record as the queue; confirm the
    // durable library survives a closed connection and another tab.
    await page.evaluate(async()=>{
      const {openAccountOutbox,createAccountOutbox}=await import('/outbox.mjs');
      const {createAccountLibrary}=await import('/account-library.mjs');
      const {contentFromAccountSnapshot}=await import('/canonical-codec.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const subject=id(1),deckId=id(4),scope={subject,generation:1};
      const ts='2026-12-20T08:00:00Z';
      const snapshot={deck:{id:deckId,name:'cloud fixture',created_at:ts,updated_at:ts,notes:'private',prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'1'.repeat(64)};
      const storage=await openAccountOutbox(indexedDB);
      const reader={readDeck:async()=>({...scope,deckId,snapshot})};
      const lib=createAccountLibrary({enabled:true,storage,reader,currentScope:()=>scope});
      const q=createAccountOutbox({storage,currentSession:()=>scope,send:async input=>({subject,deckId,mutationId:input.mutation.id,status:'applied',revision:'2'.repeat(64)})});
      const remote=await lib.refreshDeck(deckId);
      if(remote.content.name!=='cloud fixture')throw Error('failed remote persistence');
      await q.enqueue(deckId,remote.revision,{kind:'save',snapshot:{...contentFromAccountSnapshot(snapshot,deckId),name:'offline accepted'}});
      if((await q.flush(deckId)).state!=='synced')throw Error('ack missing');
      storage.close();
    });
    await page.reload();
    const libProof=await other.evaluate(async()=>{
      const {openAccountOutbox}=await import('/outbox.mjs');
      const {createAccountLibrary}=await import('/account-library.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const storage=await openAccountOutbox(indexedDB);
      let scope={subject:id(1),generation:1};
      const lib=createAccountLibrary({enabled:true,storage,currentScope:()=>scope,reader:{readDeck:async()=>({...scope,deckId:id(4),snapshot:null})}});
      const restored=await lib.getCached(id(4));
      await lib.refreshDeck(id(4));const unavailable=await lib.getCached(id(4));
      scope={subject:id(2),generation:2};const other=await lib.listCached();
      scope=null;let denied=false;try{await lib.getCached(id(4));}catch{denied=true;}
      storage.close();
      return {name:restored.content.name,revision:restored.revision,state:restored.state,unavailable:unavailable.content.name,other:other.decks.length,denied};
    });
    assert.deepEqual(libProof,{name:'offline accepted',revision:'2'.repeat(64),state:'synced-awaiting-read',unavailable:'offline accepted',other:0,denied:true});
    // Both tabs explicitly review the same device deck, then consent at
    // once. The real IDB transaction admits only one immutable create.
    const prepareGuest=async tab=>tab.evaluate(async()=>{
      const {openAccountOutbox,createAccountOutbox}=await import('/outbox.mjs');
      const {createGuestAdoption}=await import('/guest-adoption.mjs');
      const subject='00000000-0000-4000-8000-000000000001',scope={subject,generation:1};
      const storage=await openAccountOutbox(indexedDB);
      const q=createAccountOutbox({storage,currentSession:()=>scope,send:async()=>{throw Error('offline');}});
      const controller=createGuestAdoption({currentScope:()=>scope,readGuestDeck:()=>({
        pinned:true,deck:{id:'guest-fixture',name:'Guest copy fixture',cmd:[],cards:{},pr:{},notes:[],visibility:'link'}
      }),resolveCard:()=>null,enqueueGuestCopy:q.enqueueGuestCopy});
      const before=(await storage.deckIds(subject)).length;
      const preview=await controller.prepare(['guest-fixture']);
      if((await storage.deckIds(subject)).length!==before)throw Error('guest preview wrote storage');
      window.guestFixture={storage,controller,preview};
      return preview;
    });
    await Promise.all([prepareGuest(page),prepareGuest(other)]);
    const consent=tab=>tab.evaluate(async()=>{
      const {storage,controller,preview}=window.guestFixture;
      const result=(await controller.confirm({confirmationId:preview.confirmationId,choice:'copy-privately'})).results[0];
      storage.close();return result;
    });
    const copies=await Promise.all([consent(page),consent(other)]);
    assert.equal(copies[0].deckId,copies[1].deckId);
    assert.deepEqual(copies.map(x=>x.state).sort(),['already-queued','queued']);
    const only=await page.evaluate(async deckId=>{
      const {openAccountOutbox}=await import('/outbox.mjs');const storage=await openAccountOutbox(indexedDB);
      const row=await storage.read('00000000-0000-4000-8000-000000000001',deckId);
      storage.close();return {name:row.pending.intent.snapshot.name,next:row.next,copy:!!row.adoptionFingerprint,sharing:Object.hasOwn(row.pending.intent.snapshot,'visibility')};
    },copies[0].deckId);
    assert.deepEqual(only,{name:'Guest copy fixture',next:null,copy:true,sharing:false});
    // Seed a real revision conflict and a second waiting change, then
    // race two independent reviewed plans in actual same-origin IDB.
    const prepareConflict=async(tab,seed)=>tab.evaluate(async seed=>{
      const {openAccountOutbox,createAccountOutbox}=await import('/outbox.mjs');
      const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
      const scope={subject:id(1),generation:1},deckId=id(60),revision='9'.repeat(64);
      const storage=await openAccountOutbox(indexedDB);
      const ts='2026-12-20T08:00:00Z';
      const queue=createAccountOutbox({storage,currentSession:()=>scope,
        send:async i=>({subject:scope.subject,deckId,mutationId:i.mutation.id,status:'conflict',revision}),
        readConflictDeck:async()=>({...scope,deckId,snapshot:{deck:{id:deckId,name:'remote newer',created_at:ts,updated_at:ts,notes:'cloud',prefs:{},organization:{},account_sync_details:{},visibility:'link',discover:false,friends:false},cards:[],versions:[],revision}})});
      const intent=name=>({kind:'save',snapshot:{name,notes:'local',prefs:{},organization:{},details:{},cards:[],versions:[]}});
      if(seed){await queue.enqueue(deckId,'1'.repeat(64),intent('offline first'));await queue.enqueue(deckId,'1'.repeat(64),intent('offline latest'));await queue.flush(deckId);}
      const before=await storage.read(scope.subject,deckId),plan=await queue.prepareConflict(deckId);
      window.conflictFixture={storage,queue,plan,scope,deckId,before};
      return plan.local.map(x=>x.name);
    },seed);
    assert.deepEqual(await prepareConflict(page,true),['offline first','offline latest']);
    assert.deepEqual(await prepareConflict(other,false),['offline first','offline latest']);
    const rollback=await page.evaluate(async()=>{
      const {storage,queue,plan,scope,deckId,before}=window.conflictFixture;
      const original=IDBObjectStore.prototype.put;let puts=0,failed=false;
      IDBObjectStore.prototype.put=function(row,...rest){
        if(this.name==='outbox'&&++puts===2)throw new DOMException('quota fixture','QuotaExceededError');
        return original.call(this,row,...rest);
      };
      const count=(await storage.deckIds(scope.subject)).length;
      try{await queue.confirmConflict(plan.handle,'preserve-private-copies');}catch{failed=true;}
      finally{IDBObjectStore.prototype.put=original;}
      return {failed,unchanged:JSON.stringify(await storage.read(scope.subject,deckId))===JSON.stringify(before),
        sameCount:(await storage.deckIds(scope.subject)).length===count};
    });
    assert.deepEqual(rollback,{failed:true,unchanged:true,sameCount:true});
    const resolveConflict=tab=>tab.evaluate(async()=>{
      const {queue,plan}=window.conflictFixture;
      try{return await queue.confirmConflict(plan.handle,'preserve-private-copies');}
      catch{return {state:'stale-review'};}
    });
    const resolutions=await Promise.all([resolveConflict(page),resolveConflict(other)]);
    assert.deepEqual(resolutions.map(x=>x.state).sort(),['resolved-locally','stale-review']);
    const winner=resolutions.find(x=>x.state==='resolved-locally');
    const verified=await other.evaluate(async copies=>{
      const {storage,scope,deckId}=window.conflictFixture;
      const original=await storage.read(scope.subject,deckId);
      const forks=await Promise.all(copies.map(id=>storage.read(scope.subject,id)));
      return {original:original.cachedSnapshot.deck.name,pending:original.pending,conflict:original.conflict,
        forks:forks.map(r=>({name:r.pending.intent.snapshot.name,base:r.pending.baseRevision,owner:r.subject})),
        other:(await storage.deckIds('00000000-0000-4000-8000-000000000002')).length};
    },winner.copies);
    assert.deepEqual(verified,{original:'remote newer',pending:null,conflict:null,
      forks:[{name:'offline first',base:null,owner:'00000000-0000-4000-8000-000000000001'},{name:'offline latest',base:null,owner:'00000000-0000-4000-8000-000000000001'}],other:0});
    await page.evaluate(()=>window.conflictFixture.storage.close());await other.evaluate(()=>window.conflictFixture.storage.close());
    console.log('PASS explicit conflict recovery: atomic quota rollback, two-tab CAS, both local edits preserved and cloud unchanged');
    console.log('PASS explicit guest copy: two consenting tabs, one durable private create, no preview writes');
    console.log('PASS persistent IDB: offline write, reload, second tab, account isolation, transaction rollback, acknowledgement and cached library');
  } finally {await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
