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
