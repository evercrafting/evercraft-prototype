import test from 'node:test';
import assert from 'node:assert/strict';
import {gateReceipt} from '../.github/release/gate-receipt.mjs';
import {sweep} from '../.github/release/sweep.mjs';

const repo='evercrafting/evercraft-prototype', old='a'.repeat(40), current='b'.repeat(40);
const head=n=>n.toString(16).padStart(40,'0');
const pr=n=>({number:n,state:'open',draft:false,base:{ref:'main'},head:{repo:{full_name:repo},ref:'work/'+n,sha:head(n)},user:{id:1},auto_merge:{}});
const receipt=(state='failure',base=old)=>({context:'evercraft/release-gate',state,description:gateReceipt(base,'standard checks did not pass on this exact head: std-mobile=failure'),creator:{login:'github-actions[bot]'},target_url:'https://github.com/'+repo+'/actions/runs/42'});

function fixture(numbers,statuses,{verified=true,runs=[]}={}){
  const dispatch=[];
  const api=async(path,opt={})=>{
    if(path.endsWith('/git/ref/heads/main'))return {object:{sha:current}};
    if(path.includes('/release-gate.yml/runs?'))return {workflow_runs:runs};
    if(path.includes('/pulls?'))return numbers.map(pr);
    if(path.endsWith('/status')){
      const match=/\/commits\/([a-f0-9]{40})\/status$/.exec(path);
      assert.ok(match);
      const status=statuses.get(Number.parseInt(match[1],16));
      return {statuses:status?[status]:[]};
    }
    if(path.includes('/compare/'))return {behind_by:1};
    if(path.endsWith('/dispatches')){
      assert.equal(opt.method,'POST');
      dispatch.push(Number(JSON.parse(opt.body).inputs.pr));return null;
    }
    throw Error('Unexpected API request '+path);
  };
  return {dispatch,tick:()=>sweep({api,repo,log:()=>{},verify:async()=>verified})};
}
test('a changed main never repeatedly puts prior failed heads ahead of independent new candidates',async()=>{
  const statuses=new Map([[1049,receipt()],[1050,receipt('error')]]);
  const f=fixture([1065,1049,1050,1064],statuses);
  await f.tick();assert.deepEqual(f.dispatch,[1064]);
});
test('an unchanged failed head remains stopped; an eligible retry is admitted if no independent work remains',async()=>{
  const f=fixture([1050,1049,1064],new Map([[1049,receipt('failure',current)],[1050,receipt('error')],[1064,receipt()]]));
  await f.tick();assert.deepEqual(f.dispatch,[1050]);
});
test('successful stale receipt retains ordinary queue order and freshly fixed heads return to normal order',async()=>{
  for(const statuses of [new Map([[1049,receipt('success')]]),new Map([[1050,receipt()]])]){
    const f=fixture([1064,1050,1049],statuses);await f.tick();assert.deepEqual(f.dispatch,[1049]);
  }
});
test('deferred retries never bypass prior-live verification or an in-flight gate',async()=>{
  for(const opts of [{verified:false},{runs:[{status:'in_progress',display_title:'Gate PR 1049'}]}]){
    const f=fixture([1049,1064],new Map([[1049,receipt()]]),opts);
    await f.tick();assert.deepEqual(f.dispatch,[]);
  }
});
