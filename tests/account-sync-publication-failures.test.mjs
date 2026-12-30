import test from 'node:test';
import assert from 'node:assert/strict';
import {createRetainedCopyPublication} from '../account-sync/installed-backup.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A={subject:id(1),generation:1},revision='a'.repeat(64);
const ids=[id(2),id(3),id(4),id(5)];
test('partial publication reports only selected safe failure codes without exposing raw errors',async()=>{
  const outcomes=[],writes=[];
  const model=createRetainedCopyPublication({currentScope:()=>A,readCopies:async()=>ids.map(id=>({id,name:'Fixture',revision})),prepareOwner:async deck=>{
    if(deck===ids[0])return {active:true};
    if(deck===ids[1])throw Object.assign(Error('private internal data'),{code:'invalid_card'});
    if(deck===ids[2])throw Error('private internal data');
    return {active:false,publish:async()=>writes.push(deck)};
  }});
  const plan=await model.review();
  const result=await model.confirm({handle:plan.handle,selected:ids,confirmed:true,onFailure:x=>outcomes.push(x)});
  assert.deepEqual(result,{published:1,already:1,failed:2,profilePrivate:false,stopped:false});
  assert.deepEqual(outcomes,[{id:ids[1],code:'invalid_card'},{id:ids[2],code:'unavailable'}]);
  assert.deepEqual(writes,[ids[3]]);
});
test('account switch prevents failure disclosure and subsequent publication',async()=>{
  let scope=A;const outcomes=[],attempts=[];
  const model=createRetainedCopyPublication({currentScope:()=>scope,readCopies:async()=>ids.map(id=>({id,name:'Fixture',revision})),prepareOwner:async deck=>{
    attempts.push(deck);scope={subject:id(9),generation:2};throw Object.assign(Error('private'),{code:'invalid_card'});
  }});
  const plan=await model.review();
  assert.equal((await model.confirm({handle:plan.handle,selected:ids,confirmed:true,onFailure:x=>outcomes.push(x)})).stopped,true);
  assert.deepEqual(outcomes,[]);assert.deepEqual(attempts,[ids[0]]);
});
