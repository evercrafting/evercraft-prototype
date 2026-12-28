import test from 'node:test';
import assert from 'node:assert/strict';
import {createCommunityPageWindow,createCommunityMutation} from '../installed-social/community-decks-state.mjs';
const row=id=>({id});
test('append-only community windows retain order and reject duplicate rows/cyclic cursors before mutation',()=>{
  const w=createCommunityPageWindow();
  assert.deepEqual(w.append(null,{items:[row('a'),row('a'),row('b')],next:'c'}),[row('a'),row('b')]);
  assert.throws(()=>w.append('c',{items:[row('x')],next:'c'}),{status:502});
  assert.deepEqual(w.items(),[row('a'),row('b')]);assert.equal(w.next,'c');
  assert.deepEqual(w.append('c',{items:[row('b'),row('d')],next:'d'}),[row('d')]);
  assert.throws(()=>w.append('d',{items:[row('z')],next:'c'}),{status:502});
  assert.deepEqual(w.append('d',{items:[row('e')],next:null}),[row('e')]);
  assert.throws(()=>w.append(null,{items:[],next:null}),{status:502});
  assert.deepEqual(w.items(),['a','b','d','e'].map(row));assert.equal(w.pages,3);
});
test('malformed/oversized pages cannot partially append and retry remains possible',()=>{
  const w=createCommunityPageWindow();
  assert.throws(()=>w.append(null,{items:[row('a'),{}],next:'n'}),{status:502});
  assert.equal(w.hasPage,false);
  assert.throws(()=>w.append(null,{items:Array.from({length:51},(_,i)=>row(String(i))),next:null}),{status:502});
  assert.equal(w.size,0);
  assert.deepEqual(w.append(null,{items:[row('a')],next:null}),[row('a')]);
});
test('an ambiguous comment or report delivery keeps one exact key, blocks altered payload and allows acknowledged next action',async()=>{
  let ids=0;const m=createCommunityMutation(()=>String(++ids)),calls=[];
  const operation=async p=>{calls.push(p);if(calls.length===1)throw Error('offline');return {id:'confirmed'};};
  await assert.rejects(m.send({text:'first'},operation));
  await assert.rejects(m.send({text:'changed'},operation),{status:409,code:'retry_previous'});
  assert.deepEqual(await m.send({text:'first'},operation),{id:'confirmed'});
  assert.equal(calls[0],calls[1]);
  await m.send({text:'changed'},operation);assert.equal(ids,2);assert.equal(calls[2].requestId,'2');
});
test('in-flight form resubmission cannot create a second request; definitive validation rejection permits change',async()=>{
  let release;const m=createCommunityMutation(()=>crypto.randomUUID());
  const request=m.send({text:'one'},()=>new Promise(resolve=>release=resolve));
  await assert.rejects(m.send({text:'one'},()=>{throw Error('duplicate network')}),{status:409});
  release({id:'one'});await request;
  await assert.rejects(m.send({text:'invalid'},async()=>{throw Object.assign(Error(),{status:400});}),{status:400});
  assert.deepEqual(await m.send({text:'fixed'},async()=>({id:'two'})),{id:'two'});
});
