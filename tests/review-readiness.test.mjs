import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewReadiness} from '../.github/release/review-readiness.mjs';
import {waitForOtherHeadChecks} from '../.github/release/head-checks.mjs';
const repo='evercrafting/evercraft-prototype',head='a'.repeat(40),base='b'.repeat(40),runId='12';
const check=(name,status='completed',conclusion='success',url='')=>({name,status,conclusion,details_url:url});
function fixture(){
 let currentHead=head,currentBase=base,open=true;const calls=[];
 const api=async path=>{
   calls.push(path);
   if(path.endsWith('/pulls/1'))return {state:open?'open':'closed',head:{sha:currentHead,repo:{full_name:repo}},base:{ref:'main'}};
   if(path.endsWith('/git/ref/heads/main'))return {object:{sha:currentBase}};
   throw Error('Unexpected request '+path);
 };
 return {calls,moveHead:()=>currentHead='c'.repeat(40),moveBase:()=>currentBase='c'.repeat(40),close:()=>open=false,
         args:{api,repo,pr:1,head,base,runId,wait:async()=>({ok:true}),verify:async()=>true}};
}
test('native review only when exact head, direct checks and prior live revision are ready',async()=>{
 const f=fixture();assert.deepEqual(await reviewReadiness(f.args),{ok:true});assert.equal(f.calls.length,4);
});
test('a failing standalone check does not trigger owner review',async()=>{
 const f=fixture();const outcome=await reviewReadiness({...f.args,wait:async()=>({ok:false,reason:'check failed: Pixel'}),verify:async()=>{throw Error('should stop')}});
 assert.deepEqual(outcome,{ok:false,reason:'check failed: Pixel'});
});
test('unverified previous live revision prevents premature owner review',async()=>{
 const f=fixture();assert.deepEqual(await reviewReadiness({...f.args,verify:async()=>false}),{ok:false,reason:'previous live revision not yet verified'});
});
test('moved or closed candidate cannot request approval',async()=>{
 for(const mutate of ['moveHead','moveBase','close']){
  const f=fixture();f[mutate]();assert.equal((await reviewReadiness({...f.args,wait:async()=>{throw Error('should stop')}})).ok,false);
 }
 const f=fixture();assert.equal((await reviewReadiness({...f.args,verify:async()=>{f.moveBase();return true;}})).ok,false);
});
test('reject unknown repo and malformed exact scope',async()=>{
 const f=fixture();for(const patch of [{repo:'other/repo'},{head:'main'},{base:'main'},{runId:'0x1'},{pr:0}])await assert.rejects(reviewReadiness({...f.args,...patch}),/Invalid native review scope/);
});
test('shared head check observer ignores only own run and existing action_required semantics',async()=>{
 const api=async()=>({check_runs:[check('self','in_progress',null,'https://github.com/x/y/actions/runs/12/job/11'),check('external trigger','completed','action_required'),check('Pixel'),check('iPhone')]});
 assert.deepEqual(await waitForOtherHeadChecks({api,repo,head,runId,log:()=>{}}),{ok:true});
});
test('shared observer preserves failure and never interprets running checks as success',async()=>{
 const api=async()=>({check_runs:[check('Pixel','completed','failure')]});
 assert.deepEqual(await waitForOtherHeadChecks({api,repo,head,runId,log:()=>{}}),{ok:false,reason:'check failed: Pixel'});
 let t=0,calls=0;
 const pending=async()=>{calls++;return {check_runs:[check('iPhone','in_progress',null)]}};
 const res=await waitForOtherHeadChecks({api:pending,repo,head,runId,now:()=>t,sleep:async()=>t+=20000,maxWaitMs:20000,log:()=>{}});
 assert.equal(res.ok,false);assert.equal(calls,2);
});
test('shared observer waits for changing checks and examines subsequent pages',async()=>{
 let call=0;const api=async path=>{
  assert.match(path,/check-runs\?per_page=100&page=1/);
  return {check_runs:[++call===1?check('Pixel','in_progress',null):check('Pixel')]};
 };
 assert.deepEqual(await waitForOtherHeadChecks({api,repo,head,runId,sleep:async()=>{},log:()=>{}}),{ok:true});
 const pageApi=async path=>({check_runs:path.endsWith('page=1')?Array.from({length:100},(_,i)=>check('test '+i)):[check('later failure','completed','cancelled')]});
 assert.deepEqual(await waitForOtherHeadChecks({api:pageApi,repo,head,runId,log:()=>{}}),{ok:false,reason:'check failed: later failure'});
 await assert.rejects(waitForOtherHeadChecks({api:async()=>({}),repo,head,runId,log:()=>{}}),/Invalid exact-head check results/);
});
