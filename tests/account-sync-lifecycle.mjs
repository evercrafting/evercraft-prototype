// Actual installed account state machine + pages-client + reader + writer +
// durable-library lifecycle. Only the broker and storage are synthetic here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pagesClient} from '../installed-social/pages-client.mjs';
import {createAppAccount} from '../installed-social/auth/app-account.mjs';
import {createAccountSyncLifecycle,bindAccountSyncLifecycle} from '../account-sync/lifecycle.mjs';
import {contentFromAccountSnapshot} from '../account-sync/canonical-codec.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),D=id(3),ts='2026-12-20T09:00:00Z';
const rev=n=>String(n).repeat(64);
const snapshot=(name,revision=rev(1))=>({deck:{id:D,name,created_at:ts,updated_at:ts,notes:'private',prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision});
const content=name=>contentFromAccountSnapshot(snapshot(name),D);
const key='evercraft:installed-pilot:v1:session';
const token=c=>c.repeat(43),sessions={a:{subject:A,access:token('a'),device:token('d'),keyId:'a'},b:{subject:B,access:token('b'),device:token('e'),keyId:'b'},a2:{subject:A,access:token('c'),device:token('f'),keyId:'c'}};
const clone=structuredClone;
function fixture(){
  const rows=new Map(),remote=new Map([[A,snapshot('A cloud')],[B,snapshot('B cloud')]]),receipts=new Map(),calls=[],events=[];
  const storage={async change(s,d,mutate){const k=s+d,value=mutate(clone(rows.get(k)??null));rows.set(k,clone(value));return clone(value);},
    async read(s,d){return clone(rows.get(s+d)??null);},async deckIds(s){return [...rows.values()].filter(r=>r.subject===s).map(r=>r.deckId);}};
  const cache=new Map(),localStorage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
  const browser={location:{href:'https://app.example/'},localStorage,navigator:{}};
  let offline=false,lost=false,hold=null,wrongActor=false,nextId=20;
  const transport=async(url,init)=>{
    const path=url.pathname,b=JSON.parse(init.body),bearer=init.headers.Authorization;
    const grant=Object.values(sessions).find(s=>'Bearer '+s.access===bearer);
    calls.push({path,b,bearer,device:init.headers['X-EverCraft-Device']});
    if(offline)throw Error('offline');
    if(!grant)return new Response(null,{status:401});
    const subject=grant.subject;
    if(path==='/account/social/action'){
      if(b.action==='profile.read')return Response.json({data:[{id:subject,relationship:'self',display_name:'Player',handle:'tester',email:'shared@example.test'}]});
      assert.equal(b.device,grant.device);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
      const snap=remote.get(subject);
      let data;
      if(b.action==='accountDecks.deleted')data={tombstones:[],next:null};
      else if(b.action==='accountDecks.list')data={decks:snap?[{id:D,name:snap.deck.name,updated_at:ts}]:[],next:null};
      else if(b.action==='accountDecks.read'){assert.equal(b.deckId,D);data=snap??null;}
      else throw Error('unexpected read');
      return Response.json({data:{subject:wrongActor?B:subject,data}});
    }
    assert.equal(path,'/account/decks/mutate');assert.equal(init.headers['X-EverCraft-Device'],grant.device);
    assert.equal(b.subject,subject);assert.equal(b.deckId,D);
    let receipt=receipts.get(subject+b.mutationId);
    if(!receipt){
      const snap=remote.get(subject);
      const applied=b.baseRevision===snap?.revision;
      receipt={subject,deckId:D,mutationId:b.mutationId,status:applied?'applied':'conflict',revision:applied?rev(2):snap.revision};
      if(applied)remote.set(subject,snapshot(b.intent.snapshot.name,receipt.revision));
      receipts.set(subject+b.mutationId,receipt);
    }
    if(hold)await hold();
    if(lost){lost=false;throw Error('response lost after commit');}
    return Response.json(receipt);
  };
  const client=pagesClient({browser,appURL:'https://app.example/',brokerURL:'https://broker.example',transport,keys:{remove:async()=>{}}});
  const account=createAppAccount({client,storage:localStorage,notify:x=>events.push(x)});
  const lifecycle=createAccountSyncLifecycle({enabled:true,account,client,storage,newId:()=>id(nextId++),notify:x=>events.push(x)});
  function install(s,device=true){const {subject,...session}=sessions[s];if(!device)delete session.device;
    localStorage.setItem(key,JSON.stringify({...session,expires:Date.now()+600000}));}
  return {storage,remote,receipts,calls,events,client,account,lifecycle,install,localStorage,
    offline:x=>offline=x,lost:()=>lost=true,hold:f=>hold=f,wrongActor:x=>wrongActor=x};
}
test('actual account scope only from a checked device-bound self profile; session switch withdraws before UI refresh',async()=>{
  const f=fixture();
  assert.equal((await f.account.getStatus()).state,'signed-out');assert.equal(f.account.syncScope(),null);
  f.install('a',false);await f.account.getStatus({force:true});
  assert.equal(f.account.snapshot().state,'signed-in');assert.equal(f.account.syncScope(),null);
  f.install('a');await f.account.getStatus({force:true});
  const first=f.account.syncScope();assert.equal(first.subject,A);assert.deepEqual(Object.keys(first).sort(),['generation','subject']);
  await f.account.getStatus({force:true});assert.deepEqual(f.account.syncScope(),first);
  assert(!Object.hasOwn(f.account.snapshot(),'subject'));
  f.install('a2');assert.equal(f.account.syncScope(),null);
  await f.account.getStatus({force:true});assert.equal(f.account.syncScope().subject,A);
  assert(f.account.syncScope().generation>first.generation);
  f.install('b');assert.equal(f.account.syncScope(),null);
  await f.account.getStatus({force:true});assert.equal(f.account.syncScope().subject,B);
  f.localStorage.removeItem(key);assert.equal(f.account.syncScope(),null);
  await assert.rejects(f.lifecycle.listCached());
});
test('default-dark lifecycle sends and reads nothing even after verified sign-in',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});
  const off=createAccountSyncLifecycle({account:f.account,client:f.client,storage:f.storage});
  const before=f.calls.length;assert.deepEqual(await off.wake(),{state:'unavailable'});
  await assert.rejects(off.listCached());await assert.rejects(off.save(D,rev(1),content('never')));
  assert.equal(f.calls.length,before);assert.equal(await f.storage.read(A,D),null);
});
test('actual ports hydrate, persist offline, retry identical receipt after lost response, and isolate another account',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});
  assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'A cloud');
  f.offline(true);
  assert.equal((await f.lifecycle.save(D,rev(1),content('offline edit'))).state,'queued');
  assert.equal((await f.lifecycle.wake()).state,'unavailable');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'offline edit');
  const pending=(await f.storage.read(A,D)).pending.id;
  f.offline(false);f.lost();
  assert.equal((await f.lifecycle.wake()).state,'pending');
  assert.equal(f.remote.get(A).deck.name,'offline edit');
  assert.equal((await f.storage.read(A,D)).pending.id,pending);
  assert.equal((await f.lifecycle.wake()).state,'checked');
  const mutations=f.calls.filter(c=>c.path==='/account/decks/mutate');
  assert.equal(mutations.length,2);assert.deepEqual(mutations[0].b,mutations[1].b);
  assert.equal(mutations[0].b.mutationId,pending);assert.equal(f.receipts.size,1);
  f.install('b');await assert.rejects(f.lifecycle.getCached(D));
  await f.account.getStatus({force:true});
  assert.deepEqual((await f.lifecycle.listCached()).decks,[]);
  assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'B cloud');
  f.install('a2');await f.account.getStatus({force:true});
  assert.equal((await f.lifecycle.getCached(D)).content.name,'offline edit');
});
test('wrong actor receipts and delayed old mutations cannot expose or acknowledge another account',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});
  f.wrongActor(true);assert.equal((await f.lifecycle.wake()).state,'unavailable');assert.equal(await f.storage.read(A,D),null);
  f.wrongActor(false);await f.lifecycle.wake();
  let release,entered;const wait=new Promise(r=>entered=r);
  f.hold(()=>new Promise(r=>{release=r;entered();}));
  await f.lifecycle.save(D,rev(1),content('late A'));await wait;
  const old=f.lifecycle.wake();
  f.install('b');await assert.rejects(f.lifecycle.getCached(D));
  await f.account.getStatus({force:true});assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'B cloud');
  release();assert.equal((await old).state,'account-changed');
  assert.equal((await f.storage.read(A,D)).pending.intent.snapshot.name,'late A');
  assert.equal((await f.storage.read(B,D)).cachedSnapshot.deck.name,'B cloud');
  f.hold(null);f.install('a2');await f.account.getStatus({force:true});
  assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'late A');
});
test('ordinary profile actions still return original payload and a disposed lifecycle withdraws cached scope',async()=>{
  const f=fixture();f.install('a');
  const profiles=await f.client.action('profile.read');assert.equal(profiles[0].id,A);
  await f.account.getStatus({force:true});await f.lifecycle.wake();f.lifecycle.dispose();
  assert.equal(f.lifecycle.currentScope(),null);await assert.rejects(f.lifecycle.listCached());
});

test('missing remote row is partial, never an inferred deletion; foreground binding only wakes and disposes',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});await f.lifecycle.wake();
  f.remote.delete(A);
  assert.equal((await f.lifecycle.wake()).state,'partial');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'A cloud');
  const win=new EventTarget(),doc=new EventTarget();doc.hidden=true;
  let wakes=0,disposed=false;
  const cleanup=bindAccountSyncLifecycle({window:win,document:doc,lifecycle:{wake(){wakes++;},dispose(){disposed=true;}}});
  assert.equal(wakes,1);
  win.dispatchEvent(new Event('online'));win.dispatchEvent(new Event('evercraft:account-changed'));
  doc.dispatchEvent(new Event('visibilitychange'));assert.equal(wakes,3);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(wakes,4);
  cleanup();win.dispatchEvent(new Event('pageshow'));assert.equal(wakes,4);assert(disposed);
});
