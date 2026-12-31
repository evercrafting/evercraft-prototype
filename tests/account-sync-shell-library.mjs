import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountSyncLifecycle} from '../account-sync/lifecycle.mjs';
import {createShellLibrary,openInstalledShellLibrary} from '../account-sync/shell-library.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),D=id(3),printing=id(4),ts='2026-12-20T09:00:00Z',rev='a'.repeat(64);
const row=(board,name='Sol Ring')=>({deck_id:D,board,name,qty:1,commander:false,
  printing_id:printing,set_code:'cmm',collector_number:'1',finish:'foil',tags:['keep'],role_add:['ramp'],role_remove:[],marks:[]});
const snapshot={deck:{id:D,name:'Cloud deck',created_at:ts,updated_at:ts,notes:'hosted notes',
  prefs:{opaque:['keep']},organization:{folder:'folder'},account_sync_details:{version:1,native:{runs:[{saved:1}],tests:[{saved:2}],pinned:true}},visibility:'private',discover:false,friends:false},
  cards:[row('main'),row('side','Hidden')],versions:[],revision:rev};
function fixture(creationVisibilityEnabled=false){
  let scope={subject:A,generation:1},fail=false,resolveHold=null,next=20;
  const rows=new Map([[A+D,{subject:A,deckId:D,revision:rev,cachedSnapshot:structuredClone(snapshot),remoteKnown:true,pending:null,next:null,conflict:null}]]);
  const writes=[];
  const storage={
    async change(s,d,fn){const k=s+d,change=fn(structuredClone(rows.get(k)??null));if(fail)throw Error('quota');rows.set(k,structuredClone(change));writes.push([s,d]);return structuredClone(change);},
    async read(s,d){return structuredClone(rows.get(s+d)??null);},async deckIds(s){return [...rows.values()].filter(r=>r.subject===s).map(r=>r.deckId);}
  };
  const client={action:async()=>{throw Error('offline');},accountDeckSender:()=>async()=>{throw Error('offline');}};
  const account={syncScope:()=>scope};
  const lifecycle=createAccountSyncLifecycle({enabled:true,analyzedPublicationEnabled:creationVisibilityEnabled,creationVisibilityEnabled,account,client,storage,newId:()=>id(next++)});
  const verified={slug:'sol-ring',name:'Sol Ring',printingId:printing,setCode:'cmm',collectorNumber:'1',finish:'foil'};
  const resolveRow=async()=>resolveHold?resolveHold():verified;
  const resolveCard=(slug,chosen)=>{assert.equal(slug,'sol-ring');return verified;};
  const shell=createShellLibrary({lifecycle,resolveRow,resolveCard,creationVisibilityEnabled,newId:()=>id(next++)});
  return {shell,lifecycle,storage,rows,writes,switch:s=>{scope=s;},fail:x=>fail=x,hold:x=>resolveHold=x,verified,
    another:()=>createShellLibrary({lifecycle,resolveRow,resolveCard,creationVisibilityEnabled,newId:()=>id(next++)})};
}
test('project canonical account deck and keep immutable hidden boards, archives, printing, hosted fields through native edit',async()=>{
  const f=fixture(),initial=await f.shell.snapshot(),entry=initial.entries[0];
  assert(f.shell.isCurrent(initial));assert(entry.editable);assert.equal(entry.projection.hiddenBoardCount,1);
  assert.equal(entry.projection.deck.kind,'built');assert.equal(entry.projection.deck.pr['sol-ring'].finish,'foil');
  assert.deepEqual(entry.projection.archived.runs,[{saved:1}]);assert(!Object.hasOwn(entry.projection.deck,'runs'));
  const edit=await f.shell.beginEdit(D);assert.deepEqual(edit.archived.runs,[{saved:1}]);assert(!Object.hasOwn(edit.deck,'runs'));edit.deck.name='Native edit';edit.deck.cards['sol-ring']=2;
  assert.equal((await f.shell.save(edit.handle,edit.deck,{pinned:false})).state,'queued');
  const content=(await f.lifecycle.getCached(D)).content;
  assert.equal(content.name,'Native edit');assert.equal(content.notes,'hosted notes');
  assert.deepEqual(content.cards.find(c=>c.board==='side'),snapshot.cards[1]);
  assert.deepEqual(content.cards.find(c=>c.board==='main'),{...snapshot.cards[0],qty:2});
  assert.deepEqual(content.organization,snapshot.deck.organization);
  assert.deepEqual(content.prefs.opaque,['keep']);assert.deepEqual(content.details.native.tests,[{saved:2}]);assert.equal(content.details.native.pinned,false);
  await assert.rejects(f.shell.save(edit.handle,edit.deck),/Reopen/);
});
test('transactional local CAS rejects stale another-tab edit at unchanged server revision',async()=>{
  const f=fixture();
  const a=await f.shell.beginEdit(D),other=f.another(),b=await other.beginEdit(D);
  a.deck.name='first';b.deck.name='stale overwrite';
  await f.shell.save(a.handle,a.deck);
  await assert.rejects(other.save(b.handle,b.deck),/Local deck changed/);
  assert.equal((await f.lifecycle.getCached(D)).content.name,'first');
  const latest=await other.beginEdit(D);latest.deck.name='latest';
  await other.save(latest.handle,latest.deck);
  const record=await f.storage.read(A,D);
  assert.equal(record.revision,rev);assert.equal(record.pending.intent.snapshot.name,'first');assert.equal(record.next.snapshot.name,'latest');
  await assert.rejects(other.remove(b.handle),/Local deck changed/);
});
test('quota failure is not acknowledged and same handle can retry; forged and switched handles rejected',async()=>{
  const f=fixture(),edit=await f.shell.beginEdit(D);edit.deck.name='retry';
  f.fail(true);await assert.rejects(f.shell.save(edit.handle,edit.deck),/quota/);assert.equal(f.writes.length,0);
  f.fail(false);await f.shell.save(edit.handle,edit.deck);
  const old=await f.shell.beginEdit(D),result=await f.shell.snapshot();
  f.switch({subject:B,generation:2});assert(!f.shell.isCurrent(result));assert.deepEqual((await f.shell.snapshot()).entries,[]);
  await assert.rejects(f.shell.save(old.handle,old.deck),/Account library changed/);
  await assert.rejects(f.shell.save({deckId:D},old.deck),/Reopen/);
});
test('projection with unverified printing remains unavailable rather than guessed; scope switch fences async catalog response',async()=>{
  const f=fixture();f.hold(async()=>({...f.verified,printingId:id(8)}));
  const initial=await f.shell.snapshot();assert.equal(initial.entries[0].state,'catalog-unavailable');assert.equal(initial.entries[0].projection,null);
  await assert.rejects(f.shell.beginEdit(D),/not currently editable/);
  let resolve,entered;const pending=new Promise(r=>entered=r);
  f.hold(()=>new Promise(r=>{resolve=r;entered();}));
  const view=f.shell.snapshot();await pending;
  f.switch({subject:B,generation:2});resolve(f.verified);
  await assert.rejects(view,/Account library changed/);
});
test('new account deck and queued deletion of unacknowledged create survive locally without deleting guest data',async()=>{
  const f=fixture(),fresh=f.shell.beginCreate(),deck=fresh.deck;deck.name='new account deck';
  assert.notEqual(deck.id,D);
  await f.shell.save(fresh.handle,deck);
  const read=await f.shell.beginEdit(deck.id);assert.equal(read.deck.name,deck.name);
  assert.equal((await f.shell.remove(read.handle)).state,'delete-pending');
  const record=await f.storage.read(A,deck.id);assert.equal(record.pending.intent.kind,'save');assert.equal(record.next.kind,'delete');
  const projected=(await f.shell.snapshot()).entries.find(e=>e.deckId===deck.id);assert.equal(projected.projection,null);
});
test('actual installed composition defaults dark and does not touch browser storage or listeners',async()=>{
  const denied=new Proxy({}, {get(){throw Error('unexpected port access');}});
  assert.equal(await openInstalledShellLibrary({account:denied,client:denied,indexedDB:denied,window:denied,document:denied}),null);
});
test('rename and pin preserve exact canonical payload without catalog preparation or history mutation',async()=>{
  const f=fixture(),edit=await f.shell.beginEdit(D),before=(await f.lifecycle.getCached(D)).content;
  // Metadata saves should not re-resolve or rewrite any printing.
  f.hold(()=>{throw Error('catalog should not be used for an acquired metadata handle');});
  await f.shell.rename(edit.handle,'Renamed account deck');
  const renamed=(await f.lifecycle.getCached(D)).content;
  assert.deepEqual(renamed,{...before,name:'Renamed account deck'});
  f.hold(null);
  const pin=await f.shell.beginEdit(D);
  f.hold(()=>{throw Error('catalog should not be used for an acquired metadata handle');});
  await f.shell.pin(pin.handle,false);
  const pinned=(await f.lifecycle.getCached(D)).content;
  assert.deepEqual(pinned,{...renamed,details:{version:1,native:{...renamed.details.native,pinned:false}}});
  await assert.rejects(f.shell.rename(pin.handle,'repeat'),/Reopen/);
});
test('metadata changes and delete share transactional CAS with concurrent writer',async()=>{
  const f=fixture(),first=await f.shell.beginEdit(D),other=f.another(),second=await other.beginEdit(D);
  await f.shell.rename(first.handle,'winner');
  await assert.rejects(other.pin(second.handle,false),/Local deck changed/);
  await assert.rejects(other.remove(second.handle),/Local deck changed/);
  assert.equal((await f.lifecycle.getCached(D)).content.name,'winner');
});

test('canonical ownership read exposes only card coordinates for clean committed rows, never queued drafts at same revision',async()=>{
  const f=fixture(),entry=(await f.shell.snapshot()).entries[0],read=await f.shell.readCanonicalDeck(D);
  assert.deepEqual({deck:read.deck,revision:read.revision,cards:read.cards},entry.canonicalDeck);
  assert.equal(read.cards.length,2);
  assert.deepEqual(Object.keys(read.cards[0]).sort(),['board','collector_number','deck_id','finish','name','printing_id','qty','set_code']);
  assert(!JSON.stringify(read).includes('hosted notes'));
  const edit=await f.shell.beginEdit(D);edit.deck.cards['sol-ring']=3;
  await f.shell.save(edit.handle,edit.deck);
  assert.equal((await f.lifecycle.getCached(D)).revision,rev);
  assert.equal(await f.shell.readCanonicalDeck(D),null);
  assert(!Object.hasOwn((await f.shell.snapshot()).entries[0],'canonicalDeck'));
});

test('durable undo restores exact removed printing, tags, hidden boards and metadata, never a stale or forged token',async()=>{
  const f=fixture(),before=(await f.lifecycle.getCached(D)).content,edit=await f.shell.beginEdit(D);
  delete edit.deck.cards['sol-ring'];
  const receipt=await f.shell.save(edit.handle,edit.deck,{allowUndo:true,pinned:true});
  assert.equal(receipt.state,'queued');assert(receipt.undo);
  const changed=await f.shell.beginEdit(D);
  await assert.rejects(f.shell.undo(changed.handle,{}),/cannot undo safely/);
  await f.shell.undo(changed.handle,receipt.undo);
  assert.deepEqual((await f.lifecycle.getCached(D)).content,before);
  const restored=await f.shell.beginEdit(D);
  await assert.rejects(f.shell.undo(restored.handle,receipt.undo),/cannot undo safely/);
  restored.deck.cards['sol-ring']=2;
  const next=await f.shell.save(restored.handle,restored.deck,{allowUndo:true});
  const other=await f.shell.beginEdit(D);
  await f.shell.rename(other.handle,'Concurrent rename');
  const current=await f.shell.beginEdit(D);
  await assert.rejects(f.shell.undo(current.handle,next.undo),/cannot undo safely/);
  assert.equal((await f.lifecycle.getCached(D)).content.name,'Concurrent rename');
  f.switch({subject:B,generation:2});
  await assert.rejects(f.shell.undo(current.handle,next.undo),/Account library changed/);
});
test('manual account backup exports complete cached canonical boards/history without raw storage or credentials',async()=>{
  const f=fixture(),file=await f.shell.exportCachedDecks();
  const row=file.decks[0];
  assert.equal(row.deckId,D);assert.equal(row.revision,rev);
  assert.deepEqual(row.content.cards,snapshot.cards);
  assert.deepEqual(row.content.details.native.runs,[{saved:1}]);
  assert.deepEqual(Object.keys(row).sort(),['content','deckId','revision','state']);
  const edit=await f.shell.beginEdit(D);edit.deck.name='Offline backup edit';await f.shell.save(edit.handle,edit.deck);
  const queued=(await f.shell.exportCachedDecks()).decks[0];
  assert.equal(queued.content.name,'Offline backup edit');assert.equal(queued.state,'queued');
  f.switch({subject:B,generation:2});assert.deepEqual((await f.shell.exportCachedDecks()).decks,[]);
});

test('only fresh opaque account creation handles may persist a disclosed default; existing, disabled and ordinary paths remain private',async()=>{
 const f=fixture(true),choice={visibility:'public',disclosure:'public-after-analysis-v1'};
 const existing=await f.shell.beginEdit(D);existing.deck.name='do not repurpose';
 await assert.rejects(f.shell.save(existing.handle,existing.deck,{creationVisibility:choice}),/Invalid disclosed creation/);
 assert.equal(f.writes.length,0);
 const fresh=f.shell.beginCreate();fresh.deck.name='New';
 await f.shell.save(fresh.handle,fresh.deck,{creationVisibility:choice});
 assert.deepEqual((await f.storage.read(A,fresh.deck.id)).pending.creationVisibility,choice);
 const reopened=await f.shell.beginEdit(fresh.deck.id);reopened.deck.name='Edited';
 await assert.rejects(f.shell.save(reopened.handle,reopened.deck,{creationVisibility:choice}),/Invalid disclosed creation/);
 await f.shell.save(reopened.handle,reopened.deck);
 assert(!Object.hasOwn((await f.storage.read(A,fresh.deck.id)).next,'creationVisibility'));
 const plain=f.shell.beginCreate();plain.deck.name='Private legacy create';
 await f.shell.save(plain.handle,plain.deck);
 assert(!Object.hasOwn((await f.storage.read(A,plain.deck.id)).pending,'creationVisibility'));
 const dark=fixture(),disabled=dark.shell.beginCreate();disabled.deck.name='Disabled';
 await assert.rejects(dark.shell.save(disabled.handle,disabled.deck,{creationVisibility:choice}),/Invalid disclosed creation/);
 assert.equal(dark.writes.length,0);
});
