import test from 'node:test';
import assert from 'node:assert/strict';
import {recordVerifiedDeviceTransfer,verifiedDeviceTransfer} from '../account-sync/installed-backup.mjs';
import {createGuestDeviceSource} from '../account-sync/guest-device-source.mjs';
const A={subject:'00000000-0000-4000-8000-000000000001',generation:1},B={subject:'00000000-0000-4000-8000-000000000002',generation:2};
const d={id:'a',name:'Private device deck',kind:'built',cards:{plains:99}};
const raw=JSON.stringify({decks:{a:d}}),map=()=>{const m=new Map([['ec5',raw]]);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
test('continuity receipt is private to the verified subject and exact retained device bytes',async()=>{
  const storage=map();assert.equal(await verifiedDeviceTransfer({storage,scope:A}),false);
  assert.equal(await recordVerifiedDeviceTransfer({storage,scope:A,raw,isCurrent:()=>true}),true);
  assert.equal(await verifiedDeviceTransfer({storage,scope:{...A,generation:9}}),true);
  assert.equal(await verifiedDeviceTransfer({storage,scope:B}),false);
  assert.equal(storage.getItem('ec5'),raw);
  storage.setItem('ec5',JSON.stringify({decks:{a:{...d,name:'Changed'}}}));
  assert.equal(await verifiedDeviceTransfer({storage,scope:A}),false);
});
test('changed account and changed device bytes cannot issue continuity receipt',async()=>{
  const storage=map();let calls=0;
  assert.equal(await recordVerifiedDeviceTransfer({storage,scope:A,raw,isCurrent:()=>++calls===1}),false);
  assert.equal(await verifiedDeviceTransfer({storage,scope:A}),false);
  storage.setItem('ec5','{}');
  assert.equal(await recordVerifiedDeviceTransfer({storage,scope:A,raw,isCurrent:()=>true}),false);
});
test('activation requires selection of every original eligible device deck, not a subset, hidden invalid or showcase data',()=>{
  const storage=map(),source=createGuestDeviceSource({storage});
  assert.equal(source.completeSelection(['a']),true);assert.equal(source.completeSelection([]),false);
  storage.setItem('ec5',JSON.stringify({decks:{a:d,b:{...d,id:'b'}}}));
  assert.equal(source.completeSelection(['a']),false);assert.equal(source.completeSelection(['a','b']),true);
  storage.setItem('ec5',JSON.stringify({decks:{a:d,b:{...d,id:'b',kind:'showcase'}}}));
  assert.equal(source.completeSelection(['a']),false);assert.equal(source.completeSelection(['a','b']),false);
});
