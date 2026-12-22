import test from 'node:test';
import assert from 'node:assert/strict';
import {createVerifiedDeckReader} from '../account-sync/verified-reader.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const subject=id(1),deck=id(2),ts='2026-12-20T08:00:00Z';
const scope={subject,generation:1};
const row=n=>({id:id(n),name:'Deck '+n,updated_at:ts});
const snapshot={deck:{id:deck,name:'Deck',created_at:ts,updated_at:ts,notes:'',prefs:{},organization:{},account_sync_details:{},
  visibility:'private',discover:false,friends:false},cards:[],versions:[],revision:'a'.repeat(64)};
function setup(data,overrides={}){
  let current=scope;const calls=[];
  const reader=createVerifiedDeckReader({enabled:true,currentScope:()=>current,action:async(...args)=>{calls.push(args);return {subject,data}},...overrides});
  return {reader,calls,switchTo:s=>current=s};
}
test('default off, exact owner receipt and request without a caller owner',async()=>{
  const empty={decks:[],next:null},off=setup(empty,{enabled:false});
  await assert.rejects(off.reader.listPage());assert.equal(off.calls.length,0);
  const a=setup(empty);assert.deepEqual(await a.reader.listPage(),{...scope,...empty});
  assert.deepEqual(a.calls,[['accountDecks.list',{}]]);
  const b=setup(snapshot);assert.deepEqual(await b.reader.readDeck(deck),{...scope,deckId:deck,snapshot});
  assert.deepEqual(b.calls,[['accountDecks.read',{deckId:deck}]]);
});
test('old or foreign broker receipt, even empty or null, is never consumed',async()=>{
  for(const result of [{decks:[],next:null},{subject:id(99),data:{decks:[],next:null}},{subject:id(99),data:null}]){
    const a=setup(null,{action:async()=>result});
    await assert.rejects(a.reader.listPage());
    await assert.rejects(a.reader.readDeck(deck));
  }
});
test('account switch or logout while read is in flight fences the response',async()=>{
  let finish;const a=setup(null,{action:()=>new Promise(r=>finish=r)});
  const p=a.reader.readDeck(deck);a.switchTo({...scope,generation:2});finish({subject,data:snapshot});await assert.rejects(p);
  const b=setup(null,{action:()=>new Promise(r=>finish=r)});
  const q=b.reader.listPage();b.switchTo(null);finish({subject,data:{decks:[],next:null}});await assert.rejects(q);
});
test('strict pagination, chronological fields and exact full snapshot',async()=>{
  const rows=Array.from({length:50},(_,i)=>row(i+3));
  const page={decks:rows,next:rows.at(-1).id};
  assert.deepEqual(await setup(page).reader.listPage(deck),{...scope,...page});
  for(const bad of [{decks:[row(4),row(3)],next:null},{decks:[row(2)],next:null},{decks:[row(3)],next:id(3)},{decks:[{...row(3),owner_id:subject}],next:null}]){
    await assert.rejects(setup(bad).reader.listPage(deck));
  }
  for(const bad of [{...snapshot,revision:'wrong'},{...snapshot,deck:{...snapshot.deck,id:id(5)}},{...snapshot,deck:{...snapshot.deck,owner_id:subject}},
    {...snapshot,cards:[{name:'bad'}]},{...snapshot,deck:{...snapshot.deck,created_at:'invalid'}}])await assert.rejects(setup(bad).reader.readDeck(deck));
  assert.deepEqual(await setup(null).reader.readDeck(deck),{...scope,deckId:deck,snapshot:null});
});

test('only verified explicit tombstones enter deletion protocol; history is exact, paged, owner and deck fenced',async()=>{
  const tombstone={deck_id:deck,revision:'b'.repeat(64),deleted_at:'2026-12-20T08:00:00.123456Z'};
  const a=setup({tombstones:[tombstone],next:null});
  assert.deepEqual(await a.reader.listDeleted(),{...scope,tombstones:[tombstone],next:null});
  assert.deepEqual(a.calls,[['accountDecks.deleted',{}]]);
  await assert.rejects(setup({tombstones:[{...tombstone,owner_id:subject}],next:null}).reader.listDeleted());
  const history=[{revision:'a'.repeat(64),captured_at:'2026-12-20T08:00:00.123456Z',name:'first'},{revision:'b'.repeat(64),captured_at:'2026-12-20T08:00:00.123455Z',name:'prior'}];
  const cursor={beforeAt:'2026-12-20T08:00:00.123457Z',beforeRevision:'c'.repeat(64)};
  const b=setup({deckId:deck,versions:history,next:null});
  assert.deepEqual(await b.reader.listHistory(deck,cursor),{...scope,deckId:deck,versions:history,next:null});
  assert.deepEqual(b.calls,[['accountDecks.history',{deckId:deck,...cursor}]]);
  await assert.rejects(setup({deckId:id(9),versions:history,next:null}).reader.listHistory(deck));
  await assert.rejects(setup({deckId:deck,versions:[history[1],history[0]],next:null}).reader.listHistory(deck));
  await assert.rejects(setup({deckId:deck,versions:[{...history[0],snapshot:{notes:'secret'}}],next:null}).reader.listHistory(deck));
});

test('preferences use verified owner receipt and strict defaults; no guest or device settings',async()=>{
  const data={revision:null,preferences:{target:4,noInfinite:true,budget:null}};
  const f=setup(data);assert.deepEqual(await f.reader.readPreferences(),{...scope,...data});
  assert.deepEqual(f.calls,[['accountDecks.preferences',{}]]);
  const saved={revision:'b'.repeat(64),preferences:{target:2,noInfinite:false,budget:5}};
  assert.deepEqual(await setup(saved).reader.readPreferences(),{...scope,...saved});
  for(const bad of [null,{...data,preferences:{...data.preferences,target:3}},{...saved,preferences:{...saved.preferences,device:'x'}},
    {...saved,preferences:{...saved.preferences,budget:10}},{...saved,revision:'x'}])
    await assert.rejects(setup(bad).reader.readPreferences());
  let finish;const a=setup(null,{action:()=>new Promise(r=>finish=r)});
  const pending=a.reader.readPreferences();a.switchTo({...scope,generation:2});finish({subject,data});await assert.rejects(pending);
});

import {createVerifiedProfileReader} from '../account-sync/profile-panel.mjs';
import {pagesClient} from '../installed-social/pages-client.mjs';
const canonicalProfile={name:'Verified fixture',handle:'verified_fixture',
  bio:'<img src=x onerror=alert(1)>',theme:'teal',discoverable:false,acceptsRequests:true};
const selfProfile={subject,data:{revision:'c'.repeat(64),profile:canonicalProfile}};
test('profile reads require renewable self identity, exact revision and only canonical fields',async()=>{
  let current=scope,proof=true,calls=0;
  const client={verifiedAccountProfile:async()=>{++calls;return {data:selfProfile,isCurrent:()=>proof};}};
  const opts={client,currentScope:()=>current};
  await assert.rejects(createVerifiedProfileReader(opts)());assert.equal(calls,0);
  const read=createVerifiedProfileReader({...opts,enabled:true});
  const result=await read();
  assert.deepEqual(result.profile,canonicalProfile);
  assert.equal(result.revision,selfProfile.data.revision);
  assert.equal(result.isCurrent(),true);assert.deepEqual(Object.keys(result).sort(),['generation','isCurrent','profile','revision','subject']);
  result.profile.name='local untrusted edit';assert.equal(canonicalProfile.name,'Verified fixture');
  proof=false;assert.equal(result.isCurrent(),false);await assert.rejects(read());
  current=null;await assert.rejects(read());
});
test('profile read rejects duplicate/legacy, foreign actor, missing proof and malformed fields fail closed',async()=>{
  for(const data of [null,[],[selfProfile,selfProfile],{...selfProfile,subject:id(8)},{...selfProfile,email:'secret'},
    {...selfProfile,data:{...selfProfile.data,revision:null}},
    ...[{name:'provider@example.invalid'},{handle:'<script>'},{bio:'x'.repeat(281)},{discoverable:'false'},
      {acceptsRequests:null},{theme:'nope'},{email:'private@example.invalid'}].map(p=>({...selfProfile,data:{...selfProfile.data,profile:{...canonicalProfile,...p}}}))]){
    const read=createVerifiedProfileReader({enabled:true,currentScope:()=>scope,client:{verifiedAccountProfile:async()=>({data,isCurrent:()=>true})}});
    await assert.rejects(read());
  }
  const read=createVerifiedProfileReader({enabled:true,currentScope:()=>scope,client:{verifiedAccountProfile:async()=>({data:selfProfile})}});
  await assert.rejects(read());
});
test('late canonical profile response cannot enter a switched account, even for the same subject with a new grant',async()=>{
  for(const next of [null,{subject:id(8),generation:2},{subject,generation:2}]){
    let current=scope,finish;
    const read=createVerifiedProfileReader({enabled:true,currentScope:()=>current,client:{verifiedAccountProfile:()=>new Promise(r=>finish=r)}});
    const pending=read();current=next;finish({data:selfProfile,isCurrent:()=>true});await assert.rejects(pending);
  }
});
test('real Pages client canonical profile request carries the existing enrolled proof and drops it on withdrawal',async()=>{
  const storageKey='evercraft:installed-pilot:v1:session',access='a'.repeat(43),device='b'.repeat(43);
  const values=new Map([[storageKey,JSON.stringify({access,device,expires:900000})]]);
  const browser={location:{href:'https://example.test/'},localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}};
  const calls=[];
  const client=pagesClient({browser,appURL:'https://example.test/',brokerURL:'https://broker.test/',keys:{},now:()=>100,
    transport:async(...args)=>{calls.push(args);return Response.json({data:selfProfile});}});
  const read=createVerifiedProfileReader({enabled:true,currentScope:()=>scope,client});
  const result=await read();
  assert.equal(result.isCurrent(),true);
  assert.equal(calls[0][0].href,'https://broker.test/account/social/action');
  assert.deepEqual(JSON.parse(calls[0][1].body),{action:'accountDecks.profile',device});
  assert.equal(calls[0][1].headers.Authorization,'Bearer '+access);
  assert.equal(calls[0][1].credentials,'omit');
  values.set(storageKey,JSON.stringify({access:'c'.repeat(43),device:'d'.repeat(43),expires:900000}));
  assert.equal(result.isCurrent(),false);
  values.set(storageKey,JSON.stringify({access:'c'.repeat(43),expires:900000}));
  await assert.rejects(read());
});

import {createVerifiedInventoryReader} from '../account-sync/inventory-reader.mjs';
const invCard=n=>({rowId:id(100+n),printing:id(1000+n),finish:'etched',binder:'fixture',quantity:3,
  oracle:id(2000+n),set:'tst',collector:'42a',language:'ja',group:id(3000+n),condition:'lightly-played',note:'Private exact note 🔒'});
const inventoryPage=(cards,extra={})=>({status:'ok',version:7,binders:[{id:'fixture',name:'Private binder'}],cards,next:null,...extra});
function setupInventory(pages,{enabled=true,action}={}){
  let current=scope;const calls=[];
  const read=createVerifiedInventoryReader({enabled,currentScope:()=>current,client:{action:async(...args)=>{
    calls.push(args);return action?action(...args):{subject,data:pages[calls.length-1]};
  }}});
  return {read,calls,switchTo:s=>current=s};
}
test('inventory read returns only a complete owner-scoped version; no cursor IDs or caller owner',async()=>{
  const cards=Array.from({length:100},(_,i)=>invCard(i+1));
  const plain={...invCard(101),binder:null};delete plain.group;delete plain.condition;delete plain.note;
  const f=setupInventory([inventoryPage(cards,{next:id(200)}),inventoryPage([plain],{binders:[]})]);
  const result=await f.read({expectedScope:scope});
  assert.deepEqual(f.calls,[['accountDecks.inventoryPage',{}],['accountDecks.inventoryPage',{version:7,after:id(200)}]]);
  assert.deepEqual(result,{...scope,version:7,binders:[{id:'fixture',name:'Private binder'}],cards:[...cards,plain].map(({rowId,...c})=>c)});
  assert(!Object.hasOwn(result.cards[0],'rowId'));result.cards[0].note='Changed locally';assert.equal(cards[0].note,'Private exact note 🔒');
  const empty=setupInventory([inventoryPage([],{version:0,binders:[]})]);
  assert.deepEqual(await empty.read(),{...scope,version:0,binders:[],cards:[]});
});
test('inventory reader never returns a partial snapshot after conflict, incorrect recipient, scope change or abort',async()=>{
  const first=inventoryPage(Array.from({length:100},(_,i)=>invCard(i+1)),{next:id(200)});
  const conflict={status:'conflict',version:8,binders:[],cards:[],next:null};
  await assert.rejects(setupInventory([first,conflict]).read(),{code:'version-conflict'});
  const other=setupInventory([],{action:async()=>({subject:id(99),data:inventoryPage([],{version:0,binders:[]})})});
  await assert.rejects(other.read());
  const off=setupInventory([first],{enabled:false});await assert.rejects(off.read());assert.equal(off.calls.length,0);
  let finish;const switched=setupInventory([],{action:()=>new Promise(r=>finish=r)});
  const pending=switched.read();switched.switchTo({...scope,generation:2});finish({subject,data:first});
  await assert.rejects(pending,{code:'collection-account-changed'});assert.equal(switched.calls.length,1);
  const controller=new AbortController(),aborted=setupInventory([],{action:()=>new Promise(r=>finish=r)});
  const waiting=aborted.read({signal:controller.signal});controller.abort();finish({subject,data:first});
  await assert.rejects(waiting,{code:'collection-account-changed'});
  const wrong=setupInventory([first]);await assert.rejects(wrong.read({expectedScope:{...scope,generation:2}}));assert.equal(wrong.calls.length,0);
});
test('inventory full assembly detects duplicate locations and inconsistent group signatures ACROSS pages',async()=>{
  const cards=Array.from({length:100},(_,i)=>invCard(i+1)),first=inventoryPage(cards,{next:id(200)});
  const duplicate={...cards[0],rowId:id(201)};
  const inconsistent={...cards[0],rowId:id(201),binder:null,note:'Conflicting note'};
  const badBinder={...invCard(101),binder:'missing'};
  const repeatedCursor=inventoryPage([invCard(100)],{binders:[]});
  for(const p of [inventoryPage([duplicate],{binders:[]}),inventoryPage([inconsistent],{binders:[]}),inventoryPage([badBinder],{binders:[]}),
    repeatedCursor,inventoryPage([invCard(101)],{binders:[],version:8}),inventoryPage([invCard(101)],{binders:[],next:id(201)})]){
    await assert.rejects(setupInventory([first,p]).read());
  }
  // Same group/printing across two distinct binders is legitimate; sum copies,
  // don't fork/duplicate IDs or collapse distinct physical locations.
  const second={...cards[0],rowId:id(201),binder:null};
  const accepted=await setupInventory([first,inventoryPage([second],{binders:[]})]).read();
  assert.equal(accepted.cards.length,101);assert.equal(accepted.cards.at(-1).group,cards[0].group);
});

import {createAppAccount} from '../installed-social/auth/app-account.mjs';
test('inventory reader uses actual enrolled Pages client and live account scope, not a local profile or legacy grant',async()=>{
  const storageKey='evercraft:installed-pilot:v1:session',access='a'.repeat(43),device='b'.repeat(43);
  const values=new Map([[storageKey,JSON.stringify({access,device,expires:900000})]]);
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const browser={location:{href:'https://example.test/'},localStorage:storage};
  const calls=[];
  const client=pagesClient({browser,appURL:'https://example.test/',brokerURL:'https://broker.test/',keys:{},now:()=>100,
    transport:async(url,init)=>{
      const request=JSON.parse(init.body);calls.push({url:url.href,request,init});
      if(request.action==='profile.read')return Response.json({data:[{id:subject,relationship:'self',display_name:'QA player',handle:'qa_player'}]});
      return Response.json({data:{subject,data:inventoryPage([invCard(1)])}});
    }});
  const account=createAppAccount({client,storage});
  await account.getStatus();assert.equal(account.syncScope().subject,subject);
  const read=createVerifiedInventoryReader({enabled:true,client,currentScope:()=>account.syncScope()});
  const result=await read();assert.equal(result.cards[0].printing,id(1001));
  assert.equal(calls[1].url,'https://broker.test/account/social/action');
  assert.deepEqual(calls[1].request,{action:'accountDecks.inventoryPage',device});
  assert.equal(calls[1].init.headers.Authorization,'Bearer '+access);assert.equal(calls[1].init.credentials,'omit');
  // Old visible profile cannot authorize a request with a different or
  // legacy grant even before the next asynchronous profile refresh.
  values.set(storageKey,JSON.stringify({access:'c'.repeat(43),expires:900000}));
  assert.equal(account.syncScope(),null);await assert.rejects(read());assert.equal(calls.length,2);
  await account.getStatus({force:true});assert.equal(account.syncScope(),null);await assert.rejects(read());
  assert.equal(calls.length,3);
});
