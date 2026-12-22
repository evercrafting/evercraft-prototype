import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeploymentLease,initialState,validateState} from './deployment-lease.mjs';
const memory=(state=initialState())=>{
 let n=1,revision='1'.padStart(40,'0'),current=structuredClone(state);
 return {read:async()=>({revision,state:structuredClone(current)}),
 compareAndSwap:async(expected,next)=>{
  if(expected!==revision)throw Error('CAS conflict');
  revision=(++n).toString(16).padStart(40,'0');current=structuredClone(next);
  return {revision,state:structuredClone(current)};
 }};
};
test('initial state cannot admit ordinary release',async()=>{
 const c=createDeploymentLease(memory());await assert.rejects(c.acquire('normal'),/frozen/);
});
test('recovery acquires and freezes atomically; release never resumes',async()=>{
 const store=memory({...initialState(),frozen:false}),c=createDeploymentLease(store);
 const l=await c.acquire('recovery');await c.freezePromotions(l);
 assert.equal((await store.read()).state.frozen,true);
 await assert.rejects(c.acquire('normal'),/progress/);
 await c.release(l);await assert.rejects(c.acquire('normal'),/frozen/);
});
test('concurrent ordinary vs recovery admission has exactly one winner',async()=>{
 const store=memory({...initialState(),frozen:false}),a=createDeploymentLease(store),b=createDeploymentLease(store);
 const result=await Promise.allSettled([a.acquire('normal'),b.acquire('recovery')]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(result.filter(x=>x.status==='rejected').length,1);
 assert.equal((await store.read()).state.fence,1);
});
test('stale lease is rejected even when another holder has same role',async()=>{
 const c=createDeploymentLease(memory({...initialState(),frozen:false}));
 const a=await c.acquire('normal');await c.release(a);const b=await c.acquire('normal');
 assert.equal(b.fence,a.fence+1);await assert.rejects(c.assertLease(a),/stale/);
 await assert.rejects(c.release(a),/stale/);await c.assertLease(b);
});
test('lost write acknowledgement fails closed and keeps holder',async()=>{
 const s=memory({...initialState(),frozen:false}),cas=s.compareAndSwap;
 s.compareAndSwap=async(...args)=>{await cas(...args);throw Error('connection lost')};
 const c=createDeploymentLease(s);await assert.rejects(c.acquire('recovery'),/connection lost/);
 await assert.rejects(c.acquire('normal'),/progress/);
 assert.equal((await s.read()).state.frozen,true);
});
test('invalid state cannot be admitted',async()=>{
 for(const state of [{...initialState(),fence:-1},{...initialState(),holder:{id:'fake',kind:'normal',fence:1}},{...initialState(),unexpected:true}]){
  assert.throws(()=>validateState(state));
  await assert.rejects(createDeploymentLease(memory(state)).acquire('recovery'));
 }
});
test('GitHub transport uses one immutable single-parent commit and non-force update',async()=>{
 const {githubLeaseStore}=await import('./deployment-lease.mjs');
 const base='a'.repeat(40),tree='b'.repeat(40),newTree='c'.repeat(40),next='d'.repeat(40);
 let head=base,state={...initialState(),frozen:false},proposed;
 const observed=[];
 const api=async(path,opt={})=>{
  const body=opt.body&&JSON.parse(opt.body);observed.push({path,method:opt.method,body});
  if(path.includes('/git/ref/heads/'))return {object:{sha:head}};
  if(path.includes('/contents/'))return {type:'file',encoding:'base64',content:Buffer.from(JSON.stringify(state)).toString('base64')};
  if(path.endsWith('/git/commits/'+base))return {sha:base,tree:{sha:tree}};
  if(path.endsWith('/git/trees')){assert.equal(body.base_tree,tree);proposed=JSON.parse(body.tree[0].content);return {sha:newTree}};
  if(path.endsWith('/git/commits')){assert.deepEqual(body.parents,[base]);assert.equal(body.tree,newTree);return {sha:next}};
  if(path.includes('/git/refs/heads/')){assert.deepEqual(body,{sha:next,force:false});head=next;state=proposed;return {object:{sha:head}}}
  throw Error('unexpected API '+path);
 };
 const c=createDeploymentLease(githubLeaseStore({api,repository:'test/fixture',branch:'drill/lease'}));
 const l=await c.acquire('recovery');assert.equal(state.frozen,true);assert.deepEqual(state.holder,l);
 assert(observed.filter(x=>x.method==='PATCH').length===1);
});
test('GitHub transport refuses unknown or malformed state before mutation',async()=>{
 const {githubLeaseStore}=await import('./deployment-lease.mjs');let writes=0;
 const api=async(path,opt={})=>{
  if(opt.method)writes++;
  if(path.includes('/git/ref/heads/'))return {object:{sha:'a'.repeat(40)}};
  return {type:'file',encoding:'base64',content:Buffer.from('{"version":1,"frozen":false}').toString('base64')};
 };
 const c=createDeploymentLease(githubLeaseStore({api,repository:'test/fixture',branch:'drill/lease'}));
 await assert.rejects(c.acquire('recovery'),/invalid coordinator state/);assert.equal(writes,0);
});
