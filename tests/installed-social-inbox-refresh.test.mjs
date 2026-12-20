import test from 'node:test';
import assert from 'node:assert/strict';
import {watchInbox} from '../installed-social/installed-ui/inbox-refresh.mjs';
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function setup(read,valid=()=>true){
  const c=new AbortController(), env=new EventTarget(), doc=new EventTarget();
  doc.hidden=false;env.document=doc;
  let wake,unsub=0;
  const feed={connected:true,subscribe(fn){wake=fn;return()=>{unsub++;};}};
  const rows=[],errors=[];
  const stop=watchInbox({signal:c.signal,valid,feed,read,apply:r=>rows.push(r),failed:(e,d)=>errors.push([e.status,d]),env,delays:[60000,60000,60000]});
  return {c,env,doc,rows,errors,stop,wake:()=>wake('change'),unsub:()=>unsub};
}
test('wake uses fresh rows; a burst queues one read only; hidden and abort stop reads',async()=>{
  let n=0, release;
  const h=setup(async()=>{n++;return n===1?await new Promise(r=>release=r):[n];});
  h.wake();h.wake();h.wake();
  assert.equal(n,1);
  release([1]);await new Promise(r=>setTimeout(r,280));
  assert.deepEqual(h.rows,[[1],[2]]);assert.equal(n,2);
  h.doc.hidden=true;h.doc.dispatchEvent(new Event('visibilitychange'));h.wake();assert.equal(n,2);
  h.doc.hidden=false;h.doc.dispatchEvent(new Event('visibilitychange'));await tick();
  assert.equal(n,3);h.c.abort();h.wake();assert.equal(n,3);assert.equal(h.unsub(),1);
});
test('late rows are discarded on account switch and abort',async()=>{
  let valid=true,release;
  const h=setup(()=>new Promise(r=>release=r),()=>valid);
  h.wake();valid=false;h.c.abort();release([{body:'private'}]);await tick();
  assert.deepEqual(h.rows,[]);assert.equal(h.unsub(),1);
});
test('authorization failure terminates the subscription and cannot retain rows via apply',async()=>{
  const h=setup(async()=>{throw Object.assign(Error('denied'),{status:403});});
  h.wake();await tick();
  assert.deepEqual(h.errors,[[403,true]]);assert.deepEqual(h.rows,[]);assert.equal(h.unsub(),1);
  h.wake();await tick();assert.equal(h.errors.length,1);
});
test('transient failures are nonterminal; a later wake replaces rows',async()=>{
  let n=0;const h=setup(async()=>{if(!n++)throw Object.assign(Error('offline'),{status:503});return ['fresh'];});
  h.wake();await tick();assert.deepEqual(h.errors,[[503,false]]);
  h.wake();await tick();assert.deepEqual(h.rows,[['fresh']]);h.stop();
});
